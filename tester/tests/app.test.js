/**
 * @file WebVSP app.test tests
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import assert from 'node:assert/strict';
import test from 'node:test';
import { WEBVSP_APP, WEBVSP_APP_MODULES } from '../../dist/renderer/win-app.js';

/**
 * Class for overridable WebVSP application test modules.
 */
class WEBVSP_TEST_MODULES extends WEBVSP_APP_MODULES {

  events = [];
  published = null;
  sceneOptions = null;
  selected = [];
  appliedSessions = [];
  actionCalls = [];
  snapshot = null;

  publish(app) {
    this.published = app;
    this.events.push('publish');
  }

  notifyReady() {
    this.events.push('ready');
  }

  getElementById(id) {
    return { id };
  }

  getBridge() {
    return undefined;
  }

  createState() {
    this.events.push('state');
    return {
      geometryById: new Map(),
      activeGeometryId: null,
      activeNodeId: null,
      wasmApi: null,
      displayMode: 'solid',
      cameraMode: 'perspective',
      lastTabByNode: new Map(),
      lastSectionIndex: null
    };
  }

  createI18n() {
    this.events.push('i18n');
    return {
      init: async () => {
        this.events.push('i18n:init');
      },
      t: (key) => key,
      applyLanguage: (language) => this.actionCalls.push(['setLanguage', language])
    };
  }

  createSession() {
    this.events.push('session');
    return {
      loadSnapshot: () => this.snapshot,
      hasGeometry: () => true,
      scheduleRestore: (snapshot, apply) => {
        this.events.push(`session:restore:${snapshot.savedAt}`);
        apply();
      }
    };
  }

  createSceneManager(_app, options) {
    this.events.push('scene');
    this.sceneOptions = options;
    return {
      scene: {
        modules: {},
        resetView: () => this.actionCalls.push(['resetView']),
        fitToVisible: () => this.actionCalls.push(['fitToVisible']),
        centerToVisible: () => this.actionCalls.push(['centerToVisible']),
        setViewAxis: (axis) => this.actionCalls.push(['setViewAxis', axis]),
        exportStlBinary: () => null,
        exportGlb: async () => null
      }
    };
  }

  createGeometry() {
    this.events.push('geometry');
    return {
      modules: {},
      buildWvspData: (tree, collect) => {
        this.actionCalls.push(['buildWvspData', tree, collect]);
        return { version: 1, tree };
      },
      setDisplayMode: (mode) => this.actionCalls.push(['setDisplayMode', mode])
    };
  }

  createUi() {
    this.events.push('ui');
    const treeState = { root: { id: 'root', children: [] }, selectedId: 'root' };
    const geometryBrowser = {
      addGeometry: (...args) => {
        this.actionCalls.push(['addGeometry', ...args]);
        return { id: 'wing-1' };
      },
      removeGeometry: (...args) => this.actionCalls.push(['removeGeometry', ...args]),
      renameGeometry: (...args) => this.actionCalls.push(['renameGeometry', ...args]),
      setGeometryVisible: (...args) => this.actionCalls.push(['setGeometryVisible', ...args]),
      selectGeometry: (...args) => this.actionCalls.push(['selectGeometry', ...args]),
      getState: () => treeState
    };
    const editPanel = {};
    const tree = { getGeometryState: () => treeState };
    const geometryManager = { collectGeometryNodes: () => [] };
    const history = {
      undo: () => this.actionCalls.push(['undo']),
      redo: () => this.actionCalls.push(['redo']),
      commitNow: () => this.actionCalls.push(['commitHistory']),
      scheduleCommit: () => this.actionCalls.push(['scheduleHistoryCommit'])
    };
    const settings = {
      themeUi: {
        applyTheme: (theme) => this.actionCalls.push(['setTheme', theme]),
        applyCameraMode: (mode) => this.actionCalls.push(['setCameraMode', mode])
      },
      setGridVisible: (visible) => this.actionCalls.push(['setGridVisible', visible]),
      setOriginVisible: (visible) => this.actionCalls.push(['setOriginVisible', visible])
    };
    const sessionAutoSave = {};
    return {
      editPanel,
      tree,
      geometryManager,
      geometryBrowser,
      history,
      settings,
      sessionAutoSave,
      modules: {
        editPanel,
        settings,
        geometryManager,
        geometryBrowser,
        tree,
        history,
        sessionAutoSave
      },
      selectGeometryFromScene: (id, label) => this.selected.push([id, label]),
      applySession: (snapshot) => this.appliedSessions.push(snapshot)
    };
  }

  createTutorial() {
    this.events.push('tutorial');
    return {
      init: () => this.events.push('tutorial:init'),
      start: () => this.actionCalls.push(['startTutorial'])
    };
  }

  createWasm() {
    this.events.push('wasm');
    return {
      ready: null,
      init: () => {
        this.events.push('wasm:init');
        return Promise.resolve();
      }
    };
  }

  createSplash() {
    this.events.push('splash');
    return { start: () => this.events.push('splash:start') };
  }
}

test('global app retains the complete runtime graph', async () => {
  const modules = new WEBVSP_TEST_MODULES();
  const app = new WEBVSP_APP(modules);

  assert.equal(modules.published, app);
  assert.equal(app.status, 'created');
  assert.equal(app.state.geometryById instanceof Map, true);
  assert.equal(app.commands.app, app);

  const firstStart = app.start();
  assert.equal(app.start(), firstStart);
  await firstStart;

  assert.equal(app.status, 'ready');
  assert.equal(app.scene, app.scene_manager.scene);
  assert.ok(app.geometry);
  assert.ok(app.ui);
  assert.equal(app.ui_modules, app.ui.modules);
  assert.equal(app.edit_panel, app.ui.editPanel);
  assert.equal(app.settings, app.ui.settings);
  assert.equal(app.geometry_browser, app.ui.geometryBrowser);
  assert.equal(app.history, app.ui.history);
  assert.equal(app.session_auto_save, app.ui.sessionAutoSave);
  assert.ok(app.tutorial);
  assert.ok(app.wasm);
  assert.ok(app.splash);
  assert.deepEqual(modules.events, [
    'state',
    'i18n',
    'session',
    'publish',
    'i18n:init',
    'scene',
    'geometry',
    'ui',
    'tutorial',
    'tutorial:init',
    'wasm',
    'wasm:init',
    'splash',
    'splash:start',
    'ready'
  ]);

  modules.sceneOptions.onPickGeometry('wing-1', 'Main wing');
  assert.deepEqual(modules.selected, [['wing-1', 'Main wing']]);
});

test('session recovery crosses only the session and UI boundaries', async () => {
  const modules = new WEBVSP_TEST_MODULES();
  modules.snapshot = {
    savedAt: 1234,
    file: { version: 1, geometries: {}, tree: null }
  };
  const app = new WEBVSP_APP(modules);

  await app.start();

  assert.deepEqual(modules.appliedSessions, [modules.snapshot.file]);
  assert.ok(modules.events.includes('session:restore:1234'));
});

test('AI commands use the same public managers as GUI actions', async () => {
  const modules = new WEBVSP_TEST_MODULES();
  const app = new WEBVSP_APP(modules);
  await app.start();

  assert.deepEqual(app.commands.getSnapshot(), {
    version: 1,
    tree: { root: { id: 'root', children: [] }, selectedId: 'root' }
  });
  app.commands.addGeometry('wing', 'root', 'Main wing');
  app.commands.removeGeometry('wing-1');
  app.commands.renameGeometry('wing-1', 'Renamed wing');
  app.commands.setGeometryVisible('wing-1', false);
  app.commands.selectGeometry('wing-1');
  app.commands.setDisplayMode('wire');
  app.commands.setTheme('light');
  app.commands.setCameraMode('orthographic');
  app.commands.setGridVisible(false);
  app.commands.setOriginVisible(false);
  app.commands.setLanguage('sr-Latn');
  app.commands.startTutorial();
  app.commands.resetView();
  app.commands.fitToVisible();
  app.commands.centerToVisible();
  app.commands.setViewAxis('-z');
  app.commands.undo();
  app.commands.redo();
  app.commands.commitHistory();
  app.commands.scheduleHistoryCommit();

  assert.deepEqual(
    modules.actionCalls.map((entry) => entry[0]),
    [
      'buildWvspData',
      'addGeometry',
      'removeGeometry',
      'renameGeometry',
      'setGeometryVisible',
      'selectGeometry',
      'setDisplayMode',
      'setTheme',
      'setCameraMode',
      'setGridVisible',
      'setOriginVisible',
      'setLanguage',
      'startTutorial',
      'resetView',
      'fitToVisible',
      'centerToVisible',
      'setViewAxis',
      'undo',
      'redo',
      'commitHistory',
      'scheduleHistoryCommit'
    ]
  );
});
