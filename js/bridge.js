/**
 * @file WebVSP preload bridge controller module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { t } from './i18n.js';

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/** @typedef {import('./preload.js').WebVspPreloadApi} WebVspPreloadApi */

/**
 * Class for mutable, overridable access to the isolated Electron preload API.
 */
export class WEBVSP_BRIDGE {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Native preload bridge when running in Electron.
   * @type {WebVspPreloadApi | undefined}
   */
  source;

  /**
   * Electron runtime version or an empty string in the browser.
   * @type {string}
   */
  electronVersion;

  /**
   * Node.js runtime version or an empty string in the browser.
   * @type {string}
   */
  nodeVersion;

  /**
   * Desktop window operations made available by the host.
   * @type {WebVspPreloadApi['windowControls']}
   */
  windowControls;

  /**
   * Native project dialogs and export operations.
   * @type {WebVspPreloadApi['file']}
   */
  file;

  /**
   * Requests the desktop application name and version.
   * @type {WebVspPreloadApi['getAppInfo']}
   */
  getAppInfo;

  /**
   * Opens an approved external URL through the desktop host.
   * @type {WebVspPreloadApi['openExternal']}
   */
  openExternal;

  /**
   * JSON IPC automation controller.
   * @type {WebVspPreloadApi['jsonIpc']}
   */
  jsonIpc;

  /**
   * Optional GUI test harness bridge.
   * @type {WebVspPreloadApi['test']}
   */
  test;

  /**
   * Wraps the frozen preload API in app-owned overridable boundaries.
   * @param {WEBVSP_APP} app Renderer application context.
   * @param {WebVspPreloadApi | undefined} source Isolated preload API.
   */
  constructor(app, source) {
    this.app = app;
    this.source = source;
    this.electronVersion = source?.electronVersion ?? '';
    this.nodeVersion = source?.nodeVersion ?? '';
    const windowControls = source?.windowControls;
    if(windowControls) {
      this.windowControls = {
        minimize: () => windowControls.minimize(),
        maximize: () => windowControls.maximize(),
        close: () => windowControls.close()
      };
    }
    const file = source?.file;
    if(file) {
      this.file = {
        saveWvsp: (data) => file.saveWvsp(data, t('io.saveProject')),
        loadWvsp: () => file.loadWvsp(t('io.openProject')),
        exportStl: (data) => file.exportStl(data, t('io.exportStl')),
        exportZip: (data) => file.exportZip(data, t('render.batch')),
        exportApng: (data) => file.exportApng(data, t('render.turntable')),
        exportPng: (data) => file.exportPng(data, t('render.save')),
        exportMass: (data) => file.exportMass(data, t('io.exportMass')),
        exportGlb: (data) => file.exportGlb(data, t('io.exportGlb'))
      };
    }
    if(source?.getAppInfo) {
      this.getAppInfo = () => source.getAppInfo?.() ?? Promise.resolve({ name: 'WebVSP', version: '' });
    }
    if(source?.openExternal) {
      this.openExternal = (url) => source.openExternal?.(url) ?? Promise.resolve();
    }
    if(source?.jsonIpc) {
      this.jsonIpc = {
        getInfo: () =>
          source.jsonIpc?.getInfo() ??
          Promise.resolve({
            enabled: false,
            host: '127.0.0.1',
            port: null,
            protocol: 'webvsp-json-ipc'
          }),
        onEvaluate: (callback) => source.jsonIpc?.onEvaluate(callback) ?? (() => undefined),
        respond: (result) => source.jsonIpc?.respond(result)
      };
    }
    if(source?.test) {
      this.test = {
        enabled: source.test.enabled,
        filter: source.test.filter,
        readArtifact: source.test.readArtifact,
        openFixture: source.test.openFixture,
        readExternalLinks: source.test.readExternalLinks,
        windowState: source.test.windowState,
        restoreWindow: source.test.restoreWindow,
        capturePage: source.test.capturePage,
        pointer: source.test.pointer,
        finishThroughClose: source.test.finishThroughClose,
        complete: (result) => source.test?.complete(result)
      };
    }
  }
}
