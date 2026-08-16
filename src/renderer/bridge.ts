/**
 * @file WebVSP preload bridge controller module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { WEBVSP_APP } from './win-app.js';

/**
 * Class for mutable, overridable access to the isolated Electron preload API.
 */
export class WEBVSP_BRIDGE {

  readonly app: WEBVSP_APP;
  readonly source: Window['webvsp'];
  readonly electronVersion: string;
  readonly nodeVersion: string;
  windowControls?: NonNullable<Window['webvsp']>['windowControls'];
  file?: NonNullable<Window['webvsp']>['file'];
  getAppInfo?: NonNullable<Window['webvsp']>['getAppInfo'];
  openExternal?: NonNullable<Window['webvsp']>['openExternal'];
  jsonIpc?: NonNullable<Window['webvsp']>['jsonIpc'];
  test?: NonNullable<Window['webvsp']>['test'];

  /**
   * Wraps the frozen preload API in app-owned overridable boundaries.
   * @param app Renderer application context.
   * @param source Isolated preload API.
   */
  constructor(app: WEBVSP_APP, source: Window['webvsp']) {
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
        saveWvsp: (data) => file.saveWvsp(data),
        loadWvsp: () => file.loadWvsp(),
        exportStl: (data) => file.exportStl(data),
        exportGlb: (data) => file.exportGlb(data)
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
        complete: (result) => source.test?.complete(result)
      };
    }
  }
}
