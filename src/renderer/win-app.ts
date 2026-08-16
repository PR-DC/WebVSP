/**
 * @file WebVSP win app module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_APP_STATE, type AppState } from './state.js';
import { WEBVSP_I18N } from './i18n.js';
import { WEBVSP_SESSION } from './session.js';
import { WEBVSP_SCENE_MANAGER, type SceneManagerOptions } from './scene/scene-manager.js';
import { WEBVSP_GEOMETRY } from './geometry/geometry.js';
import { WEBVSP_UI, type InitUiOptions } from './ui/ui.js';
import { WEBVSP_TUTORIAL } from './ui/tutorial.js';
import { WEBVSP_WASM } from './wasm.js';
import { WEBVSP_SPLASH } from './splash.js';
import { WEBVSP_APP_COMMANDS } from './app-commands.js';
import { WEBVSP_JSON_IPC } from './json-ipc.js';
import { WEBVSP_BRIDGE } from './bridge.js';

export type WebVspAppStatus = 'created' | 'initializing' | 'ready' | 'failed';

/**
 * Overridable module factory used by the app and by external-boundary tests.
 */
export class WEBVSP_APP_MODULES {

  publish(app: WEBVSP_APP) {
    window.app = app;
  }

  notifyReady(app: WEBVSP_APP) {
    window.dispatchEvent(new CustomEvent('webvsp:ready', { detail: app }));
  }

  getElementById(id: string) {
    return document.getElementById(id);
  }

  getBridge() {
    return window.webvsp;
  }

  createBridge(app: WEBVSP_APP) {
    return new WEBVSP_BRIDGE(app, this.getBridge());
  }

  createState(app: WEBVSP_APP): AppState {
    return new WEBVSP_APP_STATE(app);
  }

  createI18n(app: WEBVSP_APP) {
    return new WEBVSP_I18N(app);
  }

  createSession(app: WEBVSP_APP) {
    return new WEBVSP_SESSION(app);
  }

  createSceneManager(app: WEBVSP_APP, options: SceneManagerOptions) {
    return new WEBVSP_SCENE_MANAGER(app, options);
  }

  createGeometry(app: WEBVSP_APP) {
    return new WEBVSP_GEOMETRY(app);
  }

  createUi(app: WEBVSP_APP, options: InitUiOptions) {
    return new WEBVSP_UI(app, options);
  }

  createTutorial(app: WEBVSP_APP) {
    return new WEBVSP_TUTORIAL(app);
  }

  createWasm(app: WEBVSP_APP) {
    return new WEBVSP_WASM(app);
  }

  createSplash(app: WEBVSP_APP) {
    return new WEBVSP_SPLASH(app);
  }

  createCommands(app: WEBVSP_APP) {
    return new WEBVSP_APP_COMMANDS(app);
  }

  createJsonIpc(app: WEBVSP_APP) {
    return new WEBVSP_JSON_IPC(app);
  }
}

/**
 * Global renderer composition root. Every stateful subsystem is retained here.
 */
export class WEBVSP_APP {

  readonly modules: WEBVSP_APP_MODULES;
  readonly bridge: WEBVSP_BRIDGE;
  readonly state: AppState;
  readonly i18n: WEBVSP_I18N;
  readonly session: WEBVSP_SESSION;
  readonly commands: WEBVSP_APP_COMMANDS;
  readonly json_ipc: WEBVSP_JSON_IPC;
  scene_manager!: WEBVSP_SCENE_MANAGER;
  scene!: WEBVSP_SCENE_MANAGER['scene'];
  scene_modules!: WEBVSP_SCENE_MANAGER['scene']['modules'];
  geometry!: WEBVSP_GEOMETRY;
  geometry_modules!: WEBVSP_GEOMETRY['modules'];
  ui!: WEBVSP_UI;
  ui_modules!: WEBVSP_UI['modules'];
  edit_panel!: WEBVSP_UI['editPanel'];
  settings!: WEBVSP_UI['settings'];
  geometry_browser!: WEBVSP_UI['geometryBrowser'];
  history!: WEBVSP_UI['history'];
  session_auto_save!: WEBVSP_UI['sessionAutoSave'];
  editors!: WEBVSP_UI['editPanel'];
  tester: unknown = null;
  tutorial!: WEBVSP_TUTORIAL;
  wasm!: WEBVSP_WASM;
  splash!: WEBVSP_SPLASH;
  status: WebVspAppStatus = 'created';
  error: unknown = null;
  ready: Promise<WEBVSP_APP> | null = null;

  constructor(modules = new WEBVSP_APP_MODULES()) {
    this.modules = modules;
    this.bridge = modules.createBridge(this);
    this.state = modules.createState(this);
    this.i18n = modules.createI18n(this);
    this.session = modules.createSession(this);
    this.commands = modules.createCommands(this);
    this.json_ipc = modules.createJsonIpc(this);
    void this.json_ipc.init();
    modules.publish(this);
  }

  start() {
    if(!this.ready) {
      this.ready = this.initialize();
    }
    return this.ready;
  }

  private async initialize() {
    this.status = 'initializing';
    try {
      await this.i18n.init();
      const storedSession = this.session.loadSnapshot();
      const restoreCandidate = storedSession && this.session.hasGeometry(storedSession.file) ? storedSession : null;

      this.scene_manager = this.modules.createSceneManager(this, {
        viewport: this.modules.getElementById('viewport'),
        statsEl: this.modules.getElementById('scene-stats'),
        onPickGeometry: (nodeId, label) => {
          this.ui?.selectGeometryFromScene(nodeId, label);
        }
      });
      this.scene = this.scene_manager.scene;
      this.scene_modules = this.scene.modules;
      this.geometry = this.modules.createGeometry(this);
      this.geometry_modules = this.geometry.modules;
      this.ui = this.modules.createUi(this, { initialSession: null });
      this.ui_modules = this.ui.modules;
      this.edit_panel = this.ui.editPanel;
      this.settings = this.ui.settings;
      this.geometry_browser = this.ui.geometryBrowser;
      this.history = this.ui.history;
      this.session_auto_save = this.ui.sessionAutoSave;
      this.editors = this.ui.editPanel;
      this.tutorial = this.modules.createTutorial(this);
      this.tutorial.init();
      this.wasm = this.modules.createWasm(this);
      const wasmReady = this.wasm.init();

      if(restoreCandidate) {
        this.session.scheduleRestore(restoreCandidate, () => {
          this.ui.applySession(restoreCandidate.file);
        });
      }

      this.splash = this.modules.createSplash(this);
      this.splash.start(wasmReady);
      this.status = 'ready';
      this.modules.notifyReady(this);
      return this;
    } catch(error) {
      this.error = error;
      this.status = 'failed';
      throw error;
    }
  }
}
