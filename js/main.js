/**
 * @file WebVSP main process module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { app as electronApp, BrowserWindow, ipcMain, dialog, shell } from 'electron';

/** @typedef {import('electron').IpcMainInvokeEvent} IpcMainInvokeEvent */
import Store from 'electron-store';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { WEBVSP_MASS_CSV } from './geometry/mass-csv.js';
import { WEBVSP_CLI } from './cli.js';
import { WEBVSP_PREVIEW_HOST } from './preview.js';
import { WEBVSP_JSON_IPC_SERVER } from './json-ipc.js';

/** @typedef {import('./json-ipc.js').JsonIpcEvaluationResult} JsonIpcEvaluationResult */

/**
 * @typedef {object} WindowState
 * @property {Electron.Rectangle} bounds
 * @property {boolean} isMaximized
 */

/**
 * @typedef {object} FileResult
 * @property {boolean} canceled
 * @property {string} [path]
 * @property {string} [data]
 * @property {string} [error]
 */

/**
 * Electron main-process composition root.
 */
export class WEBVSP_MAIN {

  /**
   * Electron application lifecycle and platform services.
   */
  electron = electronApp;

  /**
   * Whether to start with the GUI regression harness enabled.
   */
  test_mode = process.argv.includes('--test-app');

  /**
   * Persistent desktop window placement settings.
   * @type {Store<{ windowState: WindowState }>}
   */
  store;

  /**
   * JSON IPC automation controller.
   * @type {WEBVSP_JSON_IPC_SERVER}
   */
  json_ipc;

  /**
   * Primary Electron browser window, or null before creation.
   * @type {BrowserWindow | null}
   */
  win = null;

  /**
   * Shared initialization promise, or null before startup.
   * @type {Promise<WEBVSP_MAIN> | null}
   */
  ready = null;

  /**
   * Watchdog timer for the GUI regression harness.
   * @type {NodeJS.Timeout | null}
   */
  test_timeout = null;

  /**
   * Renderer errors recorded across reloads during the current GUI test run.
   * @type {Set<string>}
   */
  test_renderer_errors = new Set();

  /**
   * Test summary held until the GUI Close button has closed the native window.
   * @type {{ passed: number, failed: number, tests?: Array<{name: string, passed: boolean, error?: string}> } | null}
   */
  test_close_result = null;

  /**
   * Whether the renderer's real window:close event initiated closing during the test.
   */
  test_close_requested = false;

  /**
   * Native file picker. The GUI harness supplies deterministic picker results in its isolated profile.
   */
  file_dialog = dialog;

  /**
   * Writes project saves and mesh exports to their selected paths.
   */
  write_project_file = writeFile;

  /**
   * Platform service for opening web links outside the application.
   */
  external_links = shell;

  /**
   * Initializes the Electron main-process services.
   */
  constructor() {
    if(this.test_mode) {
      this.electron.setPath('userData', process.env.WEBVSP_GUI_PROFILE
        ?? path.join(this.electron.getPath('temp'), 'WebVSP-test'));
    }
    this.store = new Store();
    this.json_ipc = new WEBVSP_JSON_IPC_SERVER(this);
  }

  /**
   * Starts Electron and creates the main window and IPC services once.
   * @returns Promise that resolves to the initialized main-process controller.
   */
  start() {
    if(!this.ready) {
      this.ready = this.electron.whenReady().then(async () => {
        this.electron.setAppUserModelId?.('com.webvsp.app');
        if(this.test_mode) {
          const testerPath = '../../tester/gui/native-dialogs.js';
          const { WEBVSP_TEST_DIALOGS } = await import(testerPath);
          const testDialogs = new WEBVSP_TEST_DIALOGS(this.electron.getPath('userData'));
          this.file_dialog = testDialogs;
          this.write_project_file = (filename, data, options) => testDialogs.writeArtifact(filename, data, options);
          this.external_links = testDialogs;
          ipcMain.handle('tester:read-artifact', (_event, kind) => testDialogs.readArtifact(kind));
          ipcMain.handle('tester:open-fixture', (_event, name) => testDialogs.selectProjectFixture(name));
          ipcMain.handle('tester:external-links', () => testDialogs.externalLinks);
          ipcMain.handle('tester:window-state', () => ({
            minimized: this.win?.isMinimized() ?? false,
            maximized: this.win?.isMaximized() ?? false
          }));
          ipcMain.handle('tester:restore-window', () => this.win?.restore());
          ipcMain.handle('tester:capture-page', async (event, filename) => {
            if(event.sender !== this.win?.webContents) return null;
            const image = await this.win.capturePage();
            const safeName = String(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
            const target = path.join(this.electron.getAppPath(), 'dist', safeName);
            await writeFile(target, image.toPNG());
            return target;
          });
          ipcMain.handle('tester:pointer', (event, { nativeRange, ...input }) => {
            if(event.sender !== this.win?.webContents) {
              return;
            }
            if(nativeRange) {
              // The Chromium input dispatcher preserves native range-thumb capture across moves.
              const client = this.win.webContents.debugger;
              if(!client.isAttached()) {
                client.attach();
              }
              const { type, x, y, button = 'none', clickCount, modifiers } = input;
              return client.sendCommand('Input.dispatchMouseEvent', {
                type: { mouseMove: 'mouseMoved', mouseDown: 'mousePressed', mouseUp: 'mouseReleased' }[type],
                x, y, button, clickCount, buttons: modifiers?.includes('leftButtonDown') ? 1 : 0
              });
            }
            this.win.webContents.sendInputEvent(input);
          });
          ipcMain.handle('tester:finish-through-close', (event, result) => {
            if(event.sender !== this.win?.webContents) {
              return false;
            }
            this.test_close_result = result;
            return true;
          });
        }
        this.registerIpc();
        this.createWindow();
        void this.json_ipc.start().catch((error) => {
          console.error('WebVSP JSON IPC failed to start', error);
        });
        if(this.test_mode) {
          this.test_timeout = setTimeout(() => {
            void this.completeTest({ passed: 0, failed: 1, tests: [
              { name: 'Desktop GUI watchdog', passed: false, error: 'WebVSP GUI tester timed out.' }
            ] });
          }, 600000);
        }
        this.electron.on('activate', () => {
          if(BrowserWindow.getAllWindows().length === 0) {
            this.createWindow();
          }
        });
        return this;
      });

      this.electron.on('window-all-closed', () => {
        if(process.platform !== 'darwin' && !this.test_close_result) {
          this.electron.quit();
        }
      });
      this.electron.on('before-quit', () => this.json_ipc.close());
    }
    return this.ready;
  }

  /**
   * Creates and configures the primary application window.
   * @returns Configured Electron browser window.
   */
  createWindow() {
    const priorState = this.loadWindowState();
    const win = new BrowserWindow({
      width: priorState?.bounds.width ?? 1200,
      height: priorState?.bounds.height ?? 800,
      x: priorState?.bounds.x,
      y: priorState?.bounds.y,
      frame: false,
      icon: path.join(this.electron.getAppPath(), 'assets', 'icons',
        process.platform === 'linux' ? 'icon.png' : 'icon.ico'),
      webPreferences: {
        preload: path.join(this.electron.getAppPath(), 'dist', 'main', 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        backgroundThrottling: !this.test_mode,
        additionalArguments: this.test_mode ? [
          '--webvsp-test-app',
          '--webvsp-test-filter=' + (process.env.WEBVSP_GUI_FILTER ?? '')
        ] : []
      }
    });
    this.win = win;
    this.json_ipc.setRendererReady(false);
    win.webContents.on('did-finish-load', () => this.json_ipc.setRendererReady(true));

    if(this.test_mode) {
      win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
        const details = `${message} (${sourceId}:${line})`;
        console.log(`WEBVSP_RENDERER[${level}] ${details}`);
        if(level === 3) {
          this.test_renderer_errors.add(details);
        }
      });
      win.webContents.on('did-fail-load', (_event, code, description, url, isMainFrame) => {
        if(code === -3) {
          return; // Chromium cancels a pending load when the test reloads or closes the window.
        }
        const failure = `WEBVSP_LOAD_FAILED ${code} ${description} ${url}`;
        console.error(failure);
        this.test_renderer_errors.add(failure);
        if(isMainFrame) {
          void this.completeTest({ passed: 0, failed: 0, tests: [] });
        }
      });
      win.webContents.on('render-process-gone', (_event, details) => {
        const failure = `WEBVSP_RENDERER_GONE ${JSON.stringify(details)}`;
        console.error(failure);
        this.test_renderer_errors.add(failure);
        void this.completeTest({ passed: 0, failed: 0, tests: [] });
      });
    }

    if(priorState?.isMaximized ?? true) {
      win.maximize();
    }
    win.on('close', () => this.saveWindowState(win));
    win.on('closed', () => {
      if(this.test_close_result && this.test_close_requested) {
        void this.completeTest(this.test_close_result);
      }
    });
    void win.loadFile(path.join(this.electron.getAppPath(), 'dist', 'renderer', 'index.html'));
    win.webContents.on('before-input-event', (event, input) => {
      if(input.type === 'keyDown' && input.key === 'F12') {
        event.preventDefault();
        win.webContents.toggleDevTools();
      }
    });
    return win;
  }

  /**
   * Registers window, file, automation, and test IPC handlers.
   * @returns {void}
   */
  registerIpc() {
    ipcMain.on('window:minimize', () => this.win?.minimize());
    ipcMain.on('window:maximize', () => {
      if(this.win?.isMaximized()) {
        this.win.unmaximize();
      } else {
        this.win?.maximize();
      }
    });
    ipcMain.on('window:close', (event) => {
      if(this.test_mode && event.sender === this.win?.webContents) {
        this.test_close_requested = true;
      }
      this.win?.close();
    });
    ipcMain.handle('file:save-wvsp', (event, payload, title) => this.saveWvsp(event, payload, title));
    ipcMain.handle('file:load-wvsp', (event, title) => this.loadWvsp(event, title));
    ipcMain.handle('file:export-stl', (event, payload, title) => this.exportBinary(event, payload, 'STL', 'stl', title));
    ipcMain.handle('file:export-zip', (event, payload, title) => this.exportBinary(event, payload, 'ZIP', 'zip', title));
    ipcMain.handle('file:export-apng', (event, payload, title) => this.exportBinary(event, payload, 'APNG', 'apng', title));
    ipcMain.handle('file:export-png', (event, payload, title) => this.exportBinary(event, payload, 'PNG', 'png', title));
    ipcMain.handle('file:export-mass', (_event, report, title) => this.exportMass(report, title));
    ipcMain.handle('file:export-glb', (event, payload, title) => this.exportBinary(event, payload, 'GLB', 'glb', title));
    ipcMain.handle('app:get-info', () => ({
      name: this.electron.getName(),
      version: this.electron.getVersion()
    }));
    ipcMain.handle('open:external', async (_event, url) => {
      await this.external_links.openExternal(url);
    });
    ipcMain.handle('json-ipc:get-info', async () => {
      await this.json_ipc.start();
      return this.json_ipc.getInfo();
    });
    ipcMain.on('json-ipc:result', (_event, result) => {
      this.json_ipc.completeEvaluation(result);
    });
    ipcMain.on('tester:complete', (_event, result) => {
      if(!this.test_mode) {
        return;
      }
      void this.completeTest(result);
    });
  }

  /**
   * Persists the GUI-test result and exits with its matching status code.
   * @param {{ passed: number, failed: number, tests?: Array<{name: string, passed: boolean, error?: string}> }} result GUI-test completion summary.
   * @returns {Promise<void>}
   */
  async completeTest(result) {
    if(!this.test_timeout) {
      return;
    }
    clearTimeout(this.test_timeout);
    this.test_timeout = null;
    const errors = [...this.test_renderer_errors];
    const summary = errors.length ? {
      ...result,
      failed: result.failed + 1,
      runtimeErrors: errors,
      tests: [...(result.tests ?? []), { name: 'Desktop renderer runtime errors', passed: false, error: errors.join('\n') }]
    } : result;
    const exitCode = summary.failed === 0 ? 0 : 1;
    const serialized = JSON.stringify(summary);
    await writeFile(path.join(this.electron.getAppPath(), 'dist', 'test-result.json'), serialized, 'utf8');
    setTimeout(() => this.electron.exit(exitCode), 100);
  }

  /**
   * Loads the last valid main-window state.
   * @returns Persisted window state or null when it is unavailable.
   */
  loadWindowState() {
    const state = this.store.get('windowState');
    if(!state?.bounds || typeof state.isMaximized !== 'boolean') {
      return null;
    }
    return state;
  }

  /**
   * Saves the current main-window bounds and maximized state.
   * @param {BrowserWindow} win Main window to persist.
   * @returns {void}
   */
  saveWindowState(win) {
    this.store.set('windowState', {
      bounds: win.isMaximized() ? win.getNormalBounds() : win.getBounds(),
      isMaximized: win.isMaximized()
    });
  }

  /**
   * Prompts for a project path and writes a WebVSP snapshot.
   * @param {IpcMainInvokeEvent} _event Electron IPC invocation event.
   * @param {string} payload Serialized WebVSP project.
   * @param {string} title Localized native dialog title supplied by the renderer.
   * @returns {Promise<FileResult>} File-operation result.
   */
  async saveWvsp(_event, payload, title) {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await this.file_dialog.showSaveDialog(this.win, {
      title,
      defaultPath: 'model.wvsp',
      filters: [{ name: 'WebVSP', extensions: ['wvsp'] }]
    });
    if(result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith('.wvsp') ? result.filePath : `${result.filePath}.wvsp`;
    try {
      await this.write_project_file(outPath, payload, 'utf8');
      return { canceled: false, path: outPath };
    } catch(error) {
      return { canceled: false, path: outPath, error: String(error) };
    }
  }

  /**
   * Prompts for a WebVSP project and reads its serialized contents.
   * @param {IpcMainInvokeEvent} _event Electron IPC invocation event.
   * @param {string} title Localized native dialog title supplied by the renderer.
   * @returns {Promise<FileResult>} File-operation result containing loaded data when successful.
   */
  async loadWvsp(_event, title) {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await this.file_dialog.showOpenDialog(this.win, {
      title,
      filters: [{ name: 'WebVSP', extensions: ['wvsp'] }],
      properties: ['openFile']
    });
    if(result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    try {
      const data = await readFile(filePath, 'utf8');
      return { canceled: false, path: filePath, data };
    } catch(error) {
      return { canceled: false, path: filePath, error: String(error) };
    }
  }

  /**
   * Saves the active mass report in the format chosen by the filename.
   * @param {object} report Combined result and component calculations.
   * @param {string} title Localized native dialog title supplied by the renderer.
   * @returns {Promise<FileResult>} Save result, including cancellation.
   */
  async exportMass(report, title) {
    if(!this.win) return { canceled: false, error: 'Main window is not available.' };
    const result = await this.file_dialog.showSaveDialog(this.win, {
      title,
      defaultPath: Array.isArray(report.selection) ? 'selection.csv' : 'model.csv',
      filters: [{ name: 'CSV, JSON', extensions: ['csv', 'json'] }]
    });
    if(result.canceled || !result.filePath) return { canceled: true };
    const outPath = path.extname(result.filePath) ? result.filePath : result.filePath + '.csv';
    try {
      await this.write_project_file(outPath, WEBVSP_MASS_CSV.serialize(report, outPath), 'utf8');
      return { canceled: false, path: outPath };
    } catch(error) {
      return { canceled: false, path: outPath, error: String(error) };
    }
  }

  /**
   * Prompts for an export path and writes geometry or image data.
   * @param {IpcMainInvokeEvent} _event Electron IPC invocation event.
   * @param {ArrayBuffer} payload Binary export contents.
   * @param {'STL' | 'GLB' | 'PNG' | 'APNG' | 'ZIP'} format Display name for the export format.
   * @param {'stl' | 'glb' | 'png' | 'apng' | 'zip'} extension File extension for the export format.
   * @param {string} title Localized native dialog title supplied by the renderer.
   * @returns {Promise<FileResult>} File-operation result.
   */
  async exportBinary(
    _event,
    payload,
    format,
    extension,
    title
  ) {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await this.file_dialog.showSaveDialog(this.win, {
      title,
      defaultPath: `model.${extension}`,
      filters: [{ name: format, extensions: [extension] }]
    });
    if(result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith(`.${extension}`)
      ? result.filePath
      : `${result.filePath}.${extension}`;
    try {
      await this.write_project_file(outPath, Buffer.from(payload));
      return { canceled: false, path: outPath };
    } catch(error) {
      return { canceled: false, path: outPath, error: String(error) };
    }
  }
}

const args = process.argv.slice(process.defaultApp ? 2 : 1);
if(WEBVSP_CLI.handles(args[0])) {
  void WEBVSP_CLI.run(args, (snapshot, options) => WEBVSP_PREVIEW_HOST.render(electronApp, snapshot, options))
    .then((code) => electronApp.exit(code));
} else {
  globalThis.app = new WEBVSP_MAIN();
  void globalThis.app.start();
}
