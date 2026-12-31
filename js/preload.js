/**
 * @file WebVSP preload process module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

const { contextBridge, ipcRenderer } = require('electron');
const testMode = process.argv.includes('--webvsp-test-app');

/** @typedef {WEBVSP_PRELOAD['api']} WebVspPreloadApi */

/**
 * Preload-process controller that owns the complete renderer bridge.
 */
class WEBVSP_PRELOAD {

  /**
   * Restricted native services exposed to the isolated renderer.
   */
  api = {
    electronVersion: process.versions.electron,
    nodeVersion: process.versions.node,
    windowControls: {
      minimize: () => ipcRenderer.send('window:minimize'),
      maximize: () => ipcRenderer.send('window:maximize'),
      close: () => ipcRenderer.send('window:close')
    },
    file: {
      saveWvsp: (data, title) => ipcRenderer.invoke('file:save-wvsp', data, title),
      loadWvsp: (title) => ipcRenderer.invoke('file:load-wvsp', title),
      exportStl: (data, title) => ipcRenderer.invoke('file:export-stl', data, title),
      exportZip: (data, title) => ipcRenderer.invoke('file:export-zip', data, title),
      exportApng: (data, title) => ipcRenderer.invoke('file:export-apng', data, title),
      exportPng: (data, title) => ipcRenderer.invoke('file:export-png', data, title),
      exportMass: (data, title) => ipcRenderer.invoke('file:export-mass', data, title),
      exportGlb: (data, title) => ipcRenderer.invoke('file:export-glb', data, title)
    },
    getAppInfo: () => ipcRenderer.invoke('app:get-info'),
    openExternal: (url) => ipcRenderer.invoke('open:external', url),
    jsonIpc: {
      getInfo: () => ipcRenderer.invoke('json-ipc:get-info'),
      onEvaluate: (callback) => {

        /**
         * @param {Electron.IpcRendererEvent} _event
         * @param {{ id: string; code: string }} request
         */
        const listener = (_event, request) => {
          callback(request);
        };
        ipcRenderer.on('json-ipc:evaluate', listener);
        return () => ipcRenderer.removeListener('json-ipc:evaluate', listener);
      },
      respond: (result) => ipcRenderer.send('json-ipc:result', result)
    },
    test: {
      enabled: testMode,
      ...(testMode ? {
        filter: process.argv.find((arg) => arg.startsWith('--webvsp-test-filter='))?.slice('--webvsp-test-filter='.length),
        readArtifact: (kind) => ipcRenderer.invoke('tester:read-artifact', kind),
        openFixture: (name) => ipcRenderer.invoke('tester:open-fixture', name),
        readExternalLinks: () => ipcRenderer.invoke('tester:external-links'),
        windowState: () => ipcRenderer.invoke('tester:window-state'),
        restoreWindow: () => ipcRenderer.invoke('tester:restore-window'),
        capturePage: (filename) => ipcRenderer.invoke('tester:capture-page', filename),
        pointer: (input) => ipcRenderer.invoke('tester:pointer', input),
        finishThroughClose: (result) => ipcRenderer.invoke('tester:finish-through-close', result)
      } : {}),
      complete: (result) => ipcRenderer.send('tester:complete', result)
    }
  };

  /**
   * Publishes the restricted renderer API through Electron's context bridge.
   * @returns {void}
   */
  expose() {
    contextBridge.exposeInMainWorld('webvsp', this.api);
  }
}

const preload = new WEBVSP_PRELOAD();
preload.expose();
