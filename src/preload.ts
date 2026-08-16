/**
 * @file WebVSP preload process module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { contextBridge, ipcRenderer } from 'electron';

/**
 * Preload-process controller that owns the complete renderer bridge.
 */
export class WEBVSP_PRELOAD {

  readonly api = {
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    windowControls: {
      minimize: () => ipcRenderer.send('window:minimize'),
      maximize: () => ipcRenderer.send('window:maximize'),
      close: () => ipcRenderer.send('window:close')
    },
    file: {
      saveWvsp: (data: string) => ipcRenderer.invoke('file:save-wvsp', data),
      loadWvsp: () => ipcRenderer.invoke('file:load-wvsp'),
      exportStl: (data: ArrayBuffer) => ipcRenderer.invoke('file:export-stl', data),
      exportGlb: (data: ArrayBuffer) => ipcRenderer.invoke('file:export-glb', data)
    },
    getAppInfo: () => ipcRenderer.invoke('app:get-info'),
    openExternal: (url: string) => ipcRenderer.invoke('open:external', url),
    jsonIpc: {
      getInfo: () => ipcRenderer.invoke('json-ipc:get-info'),
      onEvaluate: (callback: (request: { id: string; code: string }) => void) => {
        const listener = (_event: Electron.IpcRendererEvent, request: { id: string; code: string }) => {
          callback(request);
        };
        ipcRenderer.on('json-ipc:evaluate', listener);
        return () => ipcRenderer.removeListener('json-ipc:evaluate', listener);
      },
      respond: (result: unknown) => ipcRenderer.send('json-ipc:result', result)
    },
    test: {
      enabled: process.argv.includes('--webvsp-test-app'),
      complete: (result: unknown) => ipcRenderer.send('tester:complete', result)
    }
  };

  /**
   * Publishes the restricted renderer API through Electron's context bridge.
   */
  expose() {
    contextBridge.exposeInMainWorld('webvsp', this.api);
  }
}

const preload = new WEBVSP_PRELOAD();
preload.expose();
