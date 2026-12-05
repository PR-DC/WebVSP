/**
 * @file Hidden Electron host for rendering and exporting a WebVSP project.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { BrowserWindow } from 'electron';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/** Uses the editor scene to produce a PNG or GLB in an isolated renderer. */
export class WEBVSP_PREVIEW_HOST {

  /**
   * Loads a validated project and writes the binary output produced by the renderer.
   * @param {import('electron').App} app Electron application.
   * @param {import('./renderer/types.js').WvspFile} snapshot Project to render.
   * @param {{format: 'png' | 'glb', width?: number, height?: number, axis?: string | null, out: string}} options Output format and path, and optional preview camera and dimensions.
   */
  static async render(app, snapshot, { format, width = 800, height = 600, axis = null, out }) {
    const profile = await mkdtemp(path.join(app.getPath('temp'), 'webvsp-preview-'));
    let win;
    let timer;
    try {
      app.setPath('userData', profile);
      app.setPath('sessionData', profile);
      await app.whenReady();
      win = new BrowserWindow({
        show: false,
        width,
        height,
        useContentSize: true,
        webPreferences: {
          backgroundThrottling: false,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          partition: 'webvsp-preview'
        }
      });
      const bytes = await Promise.race([
        win.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'), { hash: 'preview' })
          .then(() => win.webContents.executeJavaScript(
            `window.webvspProjectOutput(JSON.parse(${JSON.stringify(JSON.stringify(snapshot))}), ${JSON.stringify({ format, width, height, axis })})`
          )),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`WebVSP ${format.toUpperCase()} output timed out.`)), 30000);
          win.webContents.once('render-process-gone', (_event, details) => {
            reject(new Error(`WebVSP renderer stopped (${details.reason}).`));
          });
        })
      ]);
      if(!(bytes instanceof ArrayBuffer) || bytes.byteLength === 0) {
        throw new Error(`WebVSP could not produce ${format.toUpperCase()} output.`);
      }
      await writeFile(out, Buffer.from(bytes));
    } finally {
      clearTimeout(timer);
      if(win && !win.isDestroyed()) {
        // Let the CLI return its exit status after Electron closes the hidden window.
        app.once('window-all-closed', () => {});
        win.destroy();
      }
      await rm(profile, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
