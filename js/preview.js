/**
 * @file Hidden Electron host for rendering and exporting a WebVSP project.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { BrowserWindow } from 'electron';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Uses the editor scene to produce a PNG, STL/GLB, property report, or buildability report.
 */
export class WEBVSP_PREVIEW_HOST {

  /**
   * Loads a validated project and writes the binary output produced by the renderer.
   * @param {import('electron').App} app Electron application.
   * @param {import('./types.js').WvspFile} snapshot Project to render.
   * @param {{format: 'png' | 'stl' | 'glb' | 'report' | 'buildability', width?: number, height?: number,
   *   axis?: string | null, scale?: number, targetMass?: number | null, componentIds?: string[] | null,
   *   policy?: object, csv?: boolean, decimalComma?: boolean, includeHidden?: boolean, out?: string}} options Output request.
   * @returns {Promise<unknown>}
   */
  static async render(app, snapshot, options) {
    const { format, width = 800, height = 600, axis = null, out } = options;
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
      const output = await Promise.race([
        win.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html'), { hash: 'preview' })
          .then(() => win.webContents.executeJavaScript(
            `window.webvspProjectOutput(JSON.parse(${JSON.stringify(JSON.stringify(snapshot))}), ${JSON.stringify({
              format, width, height, axis, scale: options.scale, targetMass: options.targetMass,
              csv: options.csv, decimalComma: options.decimalComma, includeHidden: options.includeHidden,
              componentIds: options.componentIds, policy: options.policy
            })})`
          )),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`WebVSP ${format.toUpperCase()} output timed out.`)), 30000);
          win.webContents.once('render-process-gone', (_event, details) => {
            reject(new Error(`WebVSP renderer stopped (${details.reason}).`));
          });
        })
      ]);
      if(format === 'report' || format === 'buildability') {
        if(!output || typeof output !== (options.csv ? 'string' : 'object')) {
          throw new Error(`WebVSP could not produce a ${format} report.`);
        }
        if(out) {
          await writeFile(out, options.csv ? output : JSON.stringify(output, null, 2) + '\n');
        }
        return output;
      }
      if(!(output instanceof ArrayBuffer) || output.byteLength === 0) {
        throw new Error(`WebVSP could not produce ${format.toUpperCase()} output.`);
      }
      await writeFile(out, Buffer.from(output));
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
