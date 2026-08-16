/**
 * @file WebVSP main process module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { app as electronApp, BrowserWindow, ipcMain, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import Store from 'electron-store';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PRDC_JSON_IPC, type JsonIpcEvaluationResult } from './json-ipc.js';

type WindowState = {
  bounds: Electron.Rectangle;
  isMaximized: boolean;
};

type FileResult = {
  canceled: boolean;
  path?: string;
  data?: string;
  error?: string;
};

/**
 * Electron main-process composition root.
 */
export class WEBVSP_MAIN {

  readonly electron = electronApp;
  readonly test_mode = process.argv.includes('--test-app');
  readonly store: Store<{ windowState: WindowState }>;
  readonly json_ipc: PRDC_JSON_IPC;
  win: BrowserWindow | null = null;
  ready: Promise<WEBVSP_MAIN> | null = null;
  test_timeout: NodeJS.Timeout | null = null;

  constructor() {
    if(this.test_mode) {
      this.electron.setPath('userData', path.join(this.electron.getPath('temp'), 'WebVSP-test'));
    }
    this.store = new Store<{ windowState: WindowState }>();
    this.json_ipc = new PRDC_JSON_IPC(this);
  }

  start() {
    if(!this.ready) {
      this.ready = this.electron.whenReady().then(() => {
        this.registerIpc();
        this.createWindow();
        void this.json_ipc.start().catch((error) => {
          console.error('WebVSP JSON IPC failed to start', error);
        });
        if(this.test_mode) {
          this.test_timeout = setTimeout(() => {
            console.error('WebVSP GUI tester timed out.');
            this.electron.exit(1);
          }, 60000);
        }
        this.electron.on('activate', () => {
          if(BrowserWindow.getAllWindows().length === 0) {
            this.createWindow();
          }
        });
        return this;
      });

      this.electron.on('window-all-closed', () => {
        if(process.platform !== 'darwin') {
          this.electron.quit();
        }
      });
      this.electron.on('before-quit', () => this.json_ipc.close());
    }
    return this.ready;
  }

  createWindow() {
    const priorState = this.loadWindowState();
    const win = new BrowserWindow({
      width: priorState?.bounds.width ?? 1200,
      height: priorState?.bounds.height ?? 800,
      x: priorState?.bounds.x,
      y: priorState?.bounds.y,
      frame: false,
      icon: path.join(this.electron.getAppPath(), 'icons', process.platform === 'linux' ? 'icon.png' : 'icon.ico'),
      webPreferences: {
        preload: path.join(this.electron.getAppPath(), 'dist', 'main', 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        additionalArguments: this.test_mode ? ['--webvsp-test-app'] : []
      }
    });
    this.win = win;
    this.json_ipc.setRendererReady(false);
    win.webContents.on('did-finish-load', () => this.json_ipc.setRendererReady(true));

    if(this.test_mode) {
      win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
        console.log(`WEBVSP_RENDERER[${level}] ${message} (${sourceId}:${line})`);
      });
      win.webContents.on('did-fail-load', (_event, code, description, url) => {
        console.error(`WEBVSP_LOAD_FAILED ${code} ${description} ${url}`);
      });
      win.webContents.on('render-process-gone', (_event, details) => {
        console.error(`WEBVSP_RENDERER_GONE ${JSON.stringify(details)}`);
      });
    }

    if(priorState?.isMaximized ?? true) {
      win.maximize();
    }
    win.on('close', () => this.saveWindowState(win));
    void win.loadFile(path.join(this.electron.getAppPath(), 'dist', 'renderer', 'index.html'));
    win.webContents.on('before-input-event', (event, input) => {
      if(input.type === 'keyDown' && input.key === 'F12') {
        event.preventDefault();
        win.webContents.toggleDevTools();
      }
    });
    return win;
  }

  registerIpc() {
    ipcMain.on('window:minimize', () => this.win?.minimize());
    ipcMain.on('window:maximize', () => {
      if(this.win?.isMaximized()) {
        this.win.unmaximize();
      } else {
        this.win?.maximize();
      }
    });
    ipcMain.on('window:close', () => this.win?.close());
    ipcMain.handle('file:save-wvsp', (event, payload: string) => this.saveWvsp(event, payload));
    ipcMain.handle('file:load-wvsp', (event) => this.loadWvsp(event));
    ipcMain.handle('file:export-stl', (event, payload: ArrayBuffer) => this.exportBinary(event, payload, 'STL', 'stl'));
    ipcMain.handle('file:export-glb', (event, payload: ArrayBuffer) => this.exportBinary(event, payload, 'GLB', 'glb'));
    ipcMain.handle('app:get-info', () => ({
      name: this.electron.getName(),
      version: this.electron.getVersion()
    }));
    ipcMain.handle('open:external', async (_event, url: string) => {
      await shell.openExternal(url);
    });
    ipcMain.handle('json-ipc:get-info', async () => {
      await this.json_ipc.start();
      return this.json_ipc.getInfo();
    });
    ipcMain.on('json-ipc:result', (_event, result: JsonIpcEvaluationResult) => {
      this.json_ipc.completeEvaluation(result);
    });
    ipcMain.on('tester:complete', (_event, result: { failed?: number }) => {
      if(!this.test_mode) {
        return;
      }
      void this.completeTest(result);
    });
  }

  async completeTest(result: { failed?: number }) {
    if(this.test_timeout) {
      clearTimeout(this.test_timeout);
      this.test_timeout = null;
    }
    const exitCode = Number(result.failed ?? 1) === 0 ? 0 : 1;
    const serialized = JSON.stringify(result);
    await writeFile(path.join(this.electron.getAppPath(), 'dist', 'test-result.json'), serialized, 'utf8');
    console.log(`WEBVSP_TEST_RESULT ${serialized}`);
    setTimeout(() => this.electron.exit(exitCode), 100);
  }

  loadWindowState() {
    const state = this.store.get('windowState');
    if(!state?.bounds || typeof state.isMaximized !== 'boolean') {
      return null;
    }
    return state;
  }

  saveWindowState(win: BrowserWindow) {
    this.store.set('windowState', {
      bounds: win.isMaximized() ? win.getNormalBounds() : win.getBounds(),
      isMaximized: win.isMaximized()
    });
  }

  async saveWvsp(_event: IpcMainInvokeEvent, payload: string): Promise<FileResult> {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await dialog.showSaveDialog(this.win, {
      title: 'Save WebVSP File',
      defaultPath: 'model.wvsp',
      filters: [{ name: 'WebVSP', extensions: ['wvsp'] }]
    });
    if(result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith('.wvsp') ? result.filePath : `${result.filePath}.wvsp`;
    try {
      await writeFile(outPath, payload, 'utf8');
      return { canceled: false, path: outPath };
    } catch(error) {
      return { canceled: false, path: outPath, error: String(error) };
    }
  }

  async loadWvsp(_event: IpcMainInvokeEvent): Promise<FileResult> {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await dialog.showOpenDialog(this.win, {
      title: 'Open WebVSP File',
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

  async exportBinary(
    _event: IpcMainInvokeEvent,
    payload: ArrayBuffer,
    format: 'STL' | 'GLB',
    extension: 'stl' | 'glb'
  ): Promise<FileResult> {
    if(!this.win) {
      return { canceled: false, error: 'Main window is not available.' };
    }
    const result = await dialog.showSaveDialog(this.win, {
      title: `Export ${format}`,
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
      await writeFile(outPath, Buffer.from(payload));
      return { canceled: false, path: outPath };
    } catch(error) {
      return { canceled: false, path: outPath, error: String(error) };
    }
  }
}

const globalMain = globalThis as typeof globalThis & { app: WEBVSP_MAIN };
globalMain.app = new WEBVSP_MAIN();
void globalMain.app.start();
