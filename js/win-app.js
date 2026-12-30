/**
 * @file WebVSP win app module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_APP_STATE } from './state.js';

/** @typedef {import('./state.js').AppState} AppState */
import { WEBVSP_I18N } from './i18n.js';
import { WEBVSP_SESSION } from './session.js';
import { WEBVSP_SCENE_MANAGER } from './scene/scene-manager.js';

/** @typedef {import('./scene/scene-manager.js').SceneManagerOptions} SceneManagerOptions */
import { WEBVSP_GEOMETRY } from './geometry/geometry.js';
import { WEBVSP_UI } from './ui/ui.js';

/** @typedef {import('./ui/ui.js').InitUiOptions} InitUiOptions */
import { WEBVSP_TUTORIAL } from './ui/tutorial.js';
import { WEBVSP_WASM } from './wasm.js';
import { WEBVSP_SPLASH } from './splash.js';
import { WEBVSP_APP_COMMANDS } from './app-commands.js';
import { WEBVSP_JSON_IPC } from './renderer-json-ipc.js';
import { WEBVSP_BRIDGE } from './bridge.js';
import { WEBVSP_POST_PROCESSOR } from './scene/post-processor.js';

/**
 * @typedef {'created' | 'initializing' | 'ready' | 'failed'} WebVspAppStatus
 */

/**
 * Overridable module factory used by the app and by external-boundary tests.
 */
export class WEBVSP_APP_MODULES {

  /**
   * Publishes the complete application graph on the window.
   * @param {WEBVSP_APP} app Global application instance.
   * @returns {void}
   */
  publish(app) {
    window.app = app;
  }

  /**
   * Announces that application initialization has completed.
   * @param {WEBVSP_APP} app Initialized global application.
   * @returns {void}
   */
  notifyReady(app) {
    window.dispatchEvent(new CustomEvent('webvsp:ready', { detail: app }));
  }

  /**
   * Finds a document element by identifier.
   * @param {string} id Element identifier.
   * @returns Matching element or null.
   */
  getElementById(id) {
    return document.getElementById(id);
  }

  /**
   * Returns the preload bridge exposed to the renderer.
   * @returns Preload bridge when available.
   */
  getBridge() {
    return window.webvsp;
  }

  /**
   * Creates the application bridge controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Bridge controller.
   */
  createBridge(app) {
    return new WEBVSP_BRIDGE(app, this.getBridge());
  }

  /**
   * Creates the mutable application state.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns {AppState} Application state.
   */
  createState(app) {
    return new WEBVSP_APP_STATE(app);
  }

  /**
   * Creates the internationalization controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Internationalization controller.
   */
  createI18n(app) {
    return new WEBVSP_I18N(app);
  }

  /**
   * Creates the session persistence controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Session controller.
   */
  createSession(app) {
    return new WEBVSP_SESSION(app);
  }

  /**
   * Creates the scene lifecycle controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @param {SceneManagerOptions} options Scene initialization options.
   * @returns Scene manager.
   */
  createSceneManager(app, options) {
    return new WEBVSP_SCENE_MANAGER(app, options);
  }

  /**
   * Creates the geometry controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Geometry controller.
   */
  createGeometry(app) {
    return new WEBVSP_GEOMETRY(app);
  }

  /**
   * Creates the user-interface controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @param {InitUiOptions} options Interface initialization options.
   * @returns User-interface controller.
   */
  createUi(app, options) {
    return new WEBVSP_UI(app, options);
  }

  /**
   * Creates the tutorial controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Tutorial controller.
   */
  createTutorial(app) {
    return new WEBVSP_TUTORIAL(app);
  }

  /**
   * Creates the WebAssembly lifecycle controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns WebAssembly controller.
   */
  createWasm(app) {
    return new WEBVSP_WASM(app);
  }

  /**
   * Creates the splash-screen controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Splash-screen controller.
   */
  createSplash(app) {
    return new WEBVSP_SPLASH(app);
  }

  /**
   * Creates the public command surface.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns Application command controller.
   */
  createCommands(app) {
    return new WEBVSP_APP_COMMANDS(app);
  }

  /**
   * Creates the renderer-side JSON IPC controller.
   * @param {WEBVSP_APP} app Owning global application.
   * @returns JSON IPC controller.
   */
  createJsonIpc(app) {
    return new WEBVSP_JSON_IPC(app);
  }
}

/**
 * Global renderer composition root. Every stateful subsystem is retained here.
 */
export class WEBVSP_APP {

  /**
   * Application subsystem references.
   * @type {WEBVSP_APP_MODULES}
   */
  modules;

  /**
   * Host bridge for native file operations, window controls, and automation.
   * @type {WEBVSP_BRIDGE}
   */
  bridge;

  /**
   * Mutable project and view state shared by renderer controllers.
   * @type {AppState}
   */
  state;

  /**
   * Translation and language preference controller.
   * @type {WEBVSP_I18N}
   */
  i18n;

  /**
   * Project autosave and session recovery controller.
   * @type {WEBVSP_SESSION}
   */
  session;

  /**
   * Public commands shared by the GUI and automation clients.
   * @type {WEBVSP_APP_COMMANDS}
   */
  commands;

  /**
   * JSON IPC automation controller.
   * @type {WEBVSP_JSON_IPC}
   */
  json_ipc;

  /**
   * Scene lifecycle and animation controller.
   * @type {WEBVSP_SCENE_MANAGER}
   */
  scene_manager;

  /**
   * Three.js scene facade and its camera, rendering, and picking operations.
   * @type {WEBVSP_SCENE_MANAGER['scene']}
   */
  scene;

  /**
   * Scene subsystems exposed for inspection and automation.
   * @type {WEBVSP_SCENE_MANAGER['scene']['modules']}
   */
  scene_modules;

  /**
   * Geometry operations, state updates, and mesh generation.
   * @type {WEBVSP_GEOMETRY}
   */
  geometry;

  /**
   * Geometry subsystems exposed for inspection and automation.
   * @type {WEBVSP_GEOMETRY['modules']}
   */
  geometry_modules;

  /**
   * Editor user-interface controller.
   * @type {WEBVSP_UI}
   */
  ui;

  /**
   * Independent solver inspection workspace.
   * @type {WEBVSP_POST_PROCESSOR}
   */
  post;

  /**
   * User-interface subsystems exposed for inspection and automation.
   * @type {WEBVSP_UI['modules']}
   */
  ui_modules;

  /**
   * Active component parameter editor.
   * @type {WEBVSP_UI['editPanel']}
   */
  edit_panel;

  /**
   * Renderer settings and viewport preferences.
   * @type {WEBVSP_UI['settings']}
   */
  settings;

  /**
   * Geometry tree and selection controller.
   * @type {WEBVSP_UI['geometryBrowser']}
   */
  geometry_browser;

  /**
   * Undo and redo controller.
   * @type {WEBVSP_UI['history']}
   */
  history;

  /**
   * Schedules project snapshot persistence after edits.
   * @type {WEBVSP_UI['sessionAutoSave']}
   */
  session_auto_save;

  /**
   * Parameter editor accessed through the application graph.
   * @type {WEBVSP_UI['editPanel']}
   */
  editors;

  /**
   * GUI regression test controller when started in test mode.
   * @type {unknown}
   */
  tester = null;

  /**
   * Interactive editor tutorial.
   * @type {WEBVSP_TUTORIAL}
   */
  tutorial;

  /**
   * WebAssembly initialization controller.
   * @type {WEBVSP_WASM}
   */
  wasm;

  /**
   * Startup overlay controller.
   * @type {WEBVSP_SPLASH}
   */
  splash;

  /**
   * Current application startup phase.
   * @type {WebVspAppStatus}
   */
  status = 'created';

  /**
   * Startup failure retained for inspection.
   * @type {unknown}
   */
  error = null;

  /**
   * Shared initialization promise, or null before startup.
   * @type {Promise<WEBVSP_APP> | null}
   */
  ready = null;

  /**
   * Creates and publishes the global application graph.
   * @param modules Overridable module factory.
   */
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

  /**
   * Starts application initialization once.
   * @returns Shared application initialization promise.
   */
  start() {
    if(!this.ready) {
      this.ready = this.initialize();
    }
    return this.ready;
  }

  /**
   * Initializes every application subsystem in dependency order.
   * @returns Initialized global application.
   */
  async initialize() {
    this.status = 'initializing';
    try {
      await this.i18n.init();
      const storedSession = this.session.loadSnapshot();
      const restoreCandidate = storedSession && this.session.hasGeometry(storedSession.file) ? storedSession : null;

      this.scene_manager = this.modules.createSceneManager(this, {
        viewport: this.modules.getElementById('viewport'),
        statsEl: this.modules.getElementById('scene-stats'),
        onPickGeometry: (nodeId, label) => {
          if(!this.scene_manager.cogPanel.pick(nodeId)) this.ui?.selectGeometryFromScene(nodeId, label);
        },
        onTransformGizmoOpen: () => {
          this.ui?.openTransformEditor?.();
        }
      });
      this.scene = this.scene_manager.scene;
      this.scene_modules = this.scene.modules;
      this.geometry = this.modules.createGeometry(this);
      this.geometry_modules = this.geometry.modules;
      this.ui = this.modules.createUi(this, { initialSession: null });
      this.post = new WEBVSP_POST_PROCESSOR(this);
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
