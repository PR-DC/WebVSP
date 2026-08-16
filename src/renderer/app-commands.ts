/**
 * @file WebVSP app commands module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { CameraMode, DisplayMode, ThemeName, WvspFile } from './types.js';
import type { GeometryType } from './geometry/geometry-types.js';
import type { WEBVSP_APP } from './win-app.js';

/**
 * Stable control surface for debugging, automation, and AI clients.
 */
export class WEBVSP_APP_COMMANDS {

  readonly app: WEBVSP_APP;

  constructor(app: WEBVSP_APP) {
    this.app = app;
  }

  getSnapshot() {
    const ui = this.requireUi();
    return this.app.geometry.buildWvspData(ui.tree.getGeometryState(), ui.geometryManager.collectGeometryNodes);
  }

  applySnapshot(snapshot: WvspFile) {
    this.requireUi().applySession(snapshot);
  }

  getGeometryState() {
    return this.requireUi().geometryBrowser.getState();
  }

  getGeometry(id: string) {
    this.requireReady();
    return this.app.geometry.getGeometryEntry(id);
  }

  addGeometry(type: GeometryType, parentId = 'root', label?: string) {
    return this.requireUi().geometryBrowser.addGeometry(type, parentId, label);
  }

  removeGeometry(id: string) {
    return this.requireUi().geometryBrowser.removeGeometry(id);
  }

  renameGeometry(id: string, label: string) {
    return this.requireUi().geometryBrowser.renameGeometry(id, label);
  }

  setGeometryVisible(id: string, visible: boolean) {
    return this.requireUi().geometryBrowser.setGeometryVisible(id, visible);
  }

  selectGeometry(id: string) {
    return this.requireUi().geometryBrowser.selectGeometry(id);
  }

  setDisplayMode(mode: DisplayMode) {
    this.requireReady();
    this.app.geometry.setDisplayMode(mode);
  }

  setTheme(theme: ThemeName) {
    this.requireUi().settings.themeUi.applyTheme(theme);
  }

  setCameraMode(mode: CameraMode) {
    this.requireUi().settings.themeUi.applyCameraMode(mode);
  }

  setGridVisible(visible: boolean) {
    this.requireUi().settings.setGridVisible(visible);
  }

  setOriginVisible(visible: boolean) {
    this.requireUi().settings.setOriginVisible(visible);
  }

  setLanguage(language: Parameters<WEBVSP_APP['i18n']['applyLanguage']>[0]) {
    return this.app.i18n.applyLanguage(language);
  }

  startTutorial() {
    this.requireReady();
    this.app.tutorial.start();
  }

  resetView() {
    this.requireReady();
    this.app.scene.resetView();
  }

  fitToVisible() {
    this.requireReady();
    this.app.scene.fitToVisible();
  }

  centerToVisible() {
    this.requireReady();
    this.app.scene.centerToVisible();
  }

  setViewAxis(axis: 'x' | 'y' | 'z' | '-x' | '-y' | '-z') {
    this.requireReady();
    this.app.scene.setViewAxis(axis);
  }

  undo() {
    this.requireUi().history?.undo();
  }

  redo() {
    this.requireUi().history?.redo();
  }

  commitHistory() {
    this.requireUi().history?.commitNow();
  }

  scheduleHistoryCommit() {
    this.requireUi().history?.scheduleCommit();
  }

  exportStl() {
    this.requireReady();
    const data = this.app.scene.exportStlBinary();
    if(!data || !this.app.bridge?.file) {
      return Promise.resolve(data);
    }
    return this.app.bridge.file.exportStl(data);
  }

  async exportGlb() {
    this.requireReady();
    const data = await this.app.scene.exportGlb();
    if(!data || !this.app.bridge?.file) {
      return data;
    }
    return this.app.bridge.file.exportGlb(data);
  }

  async saveSnapshot() {
    const snapshot = this.getSnapshot();
    const payload = JSON.stringify(snapshot, null, 2);
    if(!this.app.bridge?.file) {
      return { canceled: false, data: payload };
    }
    const result = await this.app.bridge.file.saveWvsp(payload);
    if(!result.canceled && !result.error) {
      this.app.session.setLastSavedSnapshot(snapshot);
      this.app.session.clearSnapshot();
    }
    return result;
  }

  async loadSnapshot() {
    if(!this.app.bridge?.file) {
      throw new Error('The file bridge is not available.');
    }
    const result = await this.app.bridge.file.loadWvsp();
    if(result.canceled || result.error || !result.data) {
      return result;
    }
    const snapshot = JSON.parse(result.data) as WvspFile;
    if(!snapshot || snapshot.version !== 1) {
      throw new Error('Unsupported .wvsp file version.');
    }
    this.applySnapshot(snapshot);
    return result;
  }

  openExternal(url: string) {
    if(!this.app.bridge?.openExternal) {
      throw new Error('The external-link bridge is not available.');
    }
    return this.app.bridge.openExternal(url);
  }

  private requireReady() {
    if(!this.app.scene || !this.app.geometry) {
      throw new Error('WebVSP app is not ready.');
    }
  }

  private requireUi() {
    this.requireReady();
    if(!this.app.ui) {
      throw new Error('WebVSP UI is not ready.');
    }
    return this.app.ui;
  }
}
