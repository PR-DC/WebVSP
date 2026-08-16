/**
 * @file WebVSP tester GUI test module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/**
 * Electron renderer tester that exercises WebVSP through its public app and GUI surfaces.
 */
export class WEBVSP_GUI_TESTER {

  constructor(app) {
    this.app = app;
    this.results = [];
    this.cleanups = [];
  }

  async run() {
    localStorage.setItem('webvsp.tutorial.seen', 'true');
    const tests = [
      ['Global app graph', () => this.testAppGraph()],
      ['JSON IPC live app evaluation', () => this.testJsonIpc()],
      ['Geometry GUI add and delete', () => this.testGeometryGui()],
      ['Geometry tree GUI editing', () => this.testGeometryTreeGui()],
      ['Wing editor GUI inputs', () => this.testWingEditorGui()],
      ['Panel and language GUI', () => this.testPanelLanguageGui()],
      ['Settings GUI boundary routing', () => this.testSettingsGui()],
      ['View GUI and keyboard routing', () => this.testViewGui()],
      ['File and export GUI routing', () => this.testFileGui()],
      ['History keyboard routing', () => this.testHistoryGui()],
      ['AI command boundary routing', () => this.testCommands()]
    ];

    for(const [name, execute] of tests) {
      await this.runTest(name, execute);
    }

    const failed = this.results.filter((result) => !result.passed).length;
    const result = {
      passed: this.results.length - failed,
      failed,
      tests: this.results
    };
    console.log('WEBVSP GUI tests', result);
    this.app.bridge.test.complete(result);
  }

  async runTest(name, execute) {
    try {
      await execute();
      this.results.push({ name, passed: true });
    } catch(error) {
      console.error(`WebVSP GUI test failed: ${name}`, error);
      this.results.push({ name, passed: false, error: String(error) });
    } finally {
      while(this.cleanups.length > 0) {
        this.cleanups.pop()();
      }
    }
  }

  testAppGraph() {
    this.equal(window.app, this.app, 'window.app must be the running app instance.');
    this.equal(this.app.status, 'ready', 'App must be ready before tests start.');
    [
      'modules',
      'bridge',
      'state',
      'i18n',
      'session',
      'commands',
      'json_ipc',
      'scene_manager',
      'scene',
      'scene_modules',
      'geometry',
      'geometry_modules',
      'ui',
      'ui_modules',
      'edit_panel',
      'editors',
      'settings',
      'geometry_browser',
      'history',
      'session_auto_save',
      'tutorial',
      'wasm',
      'splash'
    ].forEach((key) => this.ok(this.app[key], `Missing app graph module: ${key}`));

    [
      this.app.bridge,
      this.app.state,
      this.app.i18n,
      this.app.session,
      this.app.commands,
      this.app.json_ipc,
      this.app.scene_manager,
      this.app.scene,
      this.app.geometry,
      this.app.ui,
      this.app.tutorial,
      this.app.wasm,
      this.app.splash
    ].forEach((module) => this.equal(module.app, this.app, 'Module has an invalid app reference.'));

    [
      'core',
      'grid',
      'visibility',
      'camera',
      'outline',
      'viewHelper',
      'activeSection',
      'selection',
      'materials',
      'geometry',
      'view',
      'theme',
      'picking',
      'sceneStats',
      'frame',
      'exporters'
    ].forEach((key) => this.ok(this.app.scene_modules[key], `Missing scene module: ${key}`));
    ['state', 'mesh', 'serialization'].forEach((key) =>
      this.ok(this.app.geometry_modules[key], `Missing geometry module: ${key}`)
    );
    ['editPanel', 'settings', 'geometryManager', 'geometryBrowser', 'tree', 'history', 'sessionAutoSave'].forEach(
      (key) => this.ok(this.app.ui_modules[key], `Missing UI module: ${key}`)
    );
    [
      'layoutUi',
      'genUi',
      'planUi',
      'xformUi',
      'designUi',
      'propDesignUi',
      'airfoilUi',
      'sectionsUi',
      'propSectionsUi',
      'propBladeUi',
      'propMoreUi',
      'xsecUi',
      'skinningUi',
      'imageUi',
      'anthroUi',
      'poseUi'
    ].forEach((key) => this.ok(this.app.editors[key], `Missing editor module: ${key}`));
  }

  async testJsonIpc() {
    await this.app.json_ipc.ready;
    this.equal(this.app.json_ipc.enabled, true, 'JSON IPC must always be enabled in Electron.');
    this.ok(Number(this.app.json_ipc.port) >= 4000, 'JSON IPC did not expose a FlightControl-compatible port.');
    this.ok(Number(this.app.json_ipc.port) <= 4999, 'JSON IPC used a port outside the FlightControl range.');

    const result = await this.app.json_ipc.evaluate(
      'app.tester.json_ipc_probe = 41; app.tester.json_ipc_probe + 1',
      'gui-eval'
    );
    this.deepEqual(
      result,
      { id: 'gui-eval', ok: true, value: 42 },
      'JSON IPC evaluation could not control and read the live app graph.'
    );
    const error = await this.app.json_ipc.evaluate("throw new Error('JSON IPC test error')", 'gui-error');
    this.equal(error.ok, false, 'JSON IPC did not return evaluation errors.');
    this.ok(error.error.includes('JSON IPC test error'), 'JSON IPC returned the wrong evaluation error.');
    await this.app.json_ipc.evaluate('delete app.tester.json_ipc_probe', 'gui-cleanup');
  }

  async testGeometryGui() {
    const calls = [];
    this.installGeometryBoundaryOverrides(calls);

    const typeSelect = this.element('add-geometry-type');
    const addableTypes = Array.from(typeSelect.options, (option) => option.value);
    this.deepEqual(
      addableTypes,
      ['wing', 'fuselage', 'box', 'cone', 'disk', 'ellipsoid', 'pod', 'duct', 'prop', 'bor', 'human', 'image'],
      'Geometry selector does not expose every addable geometry type.'
    );

    for(const type of addableTypes) {
      typeSelect.value = type;
      this.element('add-geometry').click();
      await this.waitFor(() => this.app.geometry_browser.getState().root.children.length === 1);

      const node = this.app.geometry_browser.getState().root.children[0];
      this.equal(node.type, type, `GUI did not add geometry type ${type}.`);
      this.ok(this.app.state.geometryById.has(node.id), `GUI geometry type ${type} is missing from app state.`);
      this.ok(
        calls.some((call) => call[0] === 'mesh' && call[1] === node.id),
        `GUI add for ${type} did not route through geometry mesh update.`
      );

      const treeItem = document.querySelector(`[data-id="${node.id}"]`);
      this.ok(treeItem, `Added geometry type ${type} is missing from the rendered tree.`);
      treeItem.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: 20,
          clientY: 20
        })
      );
      this.element('menu-delete').click();
      await this.waitFor(() => this.app.geometry_browser.getState().root.children.length === 0);
      this.ok(!this.app.state.geometryById.has(node.id), `GUI delete left geometry type ${type} in app state.`);
      this.ok(
        calls.some((call) => call[0] === 'remove' && call[1] === node.id),
        `GUI delete for ${type} did not route through scene removal.`
      );
    }
  }

  async testGeometryTreeGui() {
    const calls = [];
    this.installGeometryBoundaryOverrides(calls);
    const node = await this.addGeometryThroughGui('wing');

    this.openGeometryContextMenu(node.id);
    this.element('menu-rename').click();
    this.ok(
      this.element('rename-dialog').classList.contains('open'),
      'Rename dialog did not open from the geometry context menu.'
    );
    const renameInput = this.element('rename-input');
    renameInput.value = 'GUI renamed wing';
    this.element('rename-confirm').click();
    this.equal(
      this.app.geometry_browser.getGeometry(node.id).label,
      'GUI renamed wing',
      'Rename dialog did not update geometry state.'
    );
    this.ok(
      calls.some((call) => call[0] === 'label' && call[1] === node.id && call[2] === 'GUI renamed wing'),
      'Rename dialog bypassed the scene label boundary.'
    );

    this.geometryVisibilityButton(node.id).click();
    this.equal(
      this.app.geometry_browser.getGeometry(node.id).visible,
      false,
      'Visibility button did not hide geometry.'
    );
    this.geometryVisibilityButton(node.id).click();
    this.equal(
      this.app.geometry_browser.getGeometry(node.id).visible,
      true,
      'Visibility button did not restore geometry visibility.'
    );

    this.geometryTreeItem(node.id).click();
    this.equal(this.app.state.activeGeometryId, node.id, 'Tree selection did not activate the geometry editor.');
    const displayMode = this.element('display-mode');
    displayMode.value = 'wireframe';
    displayMode.dispatchEvent(new Event('change', { bubbles: true }));
    this.equal(
      this.app.geometry_browser.getGeometry(node.id).displayMode,
      'wireframe',
      'Display mode control did not update the geometry node.'
    );
    this.ok(
      calls.some((call) => call[0] === 'display' && call[1] === node.id && call[2] === 'wireframe'),
      'Display mode control bypassed the scene display boundary.'
    );

    this.openGeometryContextMenu(node.id);
    this.element('menu-delete').click();
    await this.waitFor(() => !this.app.state.geometryById.has(node.id));
  }

  async testWingEditorGui() {
    const calls = [];
    this.installGeometryBoundaryOverrides(calls);
    this.override(this.app.geometry, 'applyXformToRender', (id) => calls.push(['xform', id]));
    const node = await this.addGeometryThroughGui('wing');

    const xLocation = this.element('xform-xloc');
    this.commitNumberInput(xLocation, '2.5');
    this.equal(this.app.geometry.getXform(node.id).xLoc, 2.5, 'XForm number input did not update geometry parameters.');
    this.ok(
      calls.some((call) => call[0] === 'xform' && call[1] === node.id),
      'XForm input bypassed the render boundary.'
    );

    const density = this.element('mass-density');
    this.commitNumberInput(density, '1.25');
    this.equal(
      this.app.geometry.getMassProps(node.id).density,
      1.25,
      'Mass density input did not update geometry mass properties.'
    );

    document.querySelector('.editor-tab[data-tab="sect"]').click();
    const sectionState = this.app.geometry.getWingSectionState(node.id);
    const initialCount = sectionState.sections.length;
    this.element('sect-split').click();
    this.equal(sectionState.sections.length, initialCount + 1, 'Wing section split did not add a section.');
    this.element('sect-copy').click();
    this.ok(sectionState.clipboard, 'Wing section copy did not populate the clipboard.');
    this.element('sect-insert').click();
    this.equal(sectionState.sections.length, initialCount + 2, 'Wing section insert did not add a section.');
    this.element('sect-paste').click();
    this.element('sect-cut').click();
    this.equal(sectionState.sections.length, initialCount + 1, 'Wing section cut did not remove the active section.');
    this.ok(
      calls.filter((call) => call[0] === 'mesh' && call[1] === node.id).length >= 4,
      'Wing section GUI actions bypassed geometry mesh updates.'
    );

    this.element('editor-close').click();
    this.ok(this.element('geom-editor').classList.contains('hidden'), 'Editor close button did not hide the editor.');
  }

  async testPanelLanguageGui() {
    const panels = ['geom', 'io', 'settings', 'info'];
    for(const panel of panels) {
      const button = document.querySelector(`.sidebar-button[data-panel="${panel}"]`);
      this.ok(button, `Missing sidebar button for ${panel}.`);
      button.click();
      this.ok(
        !document.querySelector(`.panel-window[data-panel="${panel}"]`).classList.contains('hidden'),
        `Sidebar did not open ${panel}.`
      );
    }

    const language = this.element('language-select');
    language.value = 'sr-Latn';
    language.dispatchEvent(new Event('change', { bubbles: true }));
    await this.waitFor(() => document.documentElement.lang === 'sr-Latn');
    this.equal(language.value, 'sr-Latn', 'Language GUI did not apply Serbian Latin.');
    language.value = 'en';
    language.dispatchEvent(new Event('change', { bubbles: true }));
    await this.waitFor(() => document.documentElement.lang === 'en');

    const close = document.querySelector('.panel-close[data-panel="info"]');
    close.click();
    this.ok(this.element('info-panel').classList.contains('hidden'), 'Panel close button did not hide the Info panel.');
  }

  testSettingsGui() {
    const calls = [];
    this.override(this.app.scene, 'setGridVisible', (visible) => calls.push(['grid', visible]));
    this.override(this.app.scene, 'setOriginVisible', (visible) => calls.push(['origin', visible]));
    this.override(this.app.settings.themeUi, 'applyTheme', (theme) => calls.push(['theme', theme]));
    this.override(this.app.settings.themeUi, 'applyCameraMode', (mode) => calls.push(['camera', mode]));

    const grid = this.element('toggle-grid');
    grid.checked = false;
    grid.dispatchEvent(new Event('change', { bubbles: true }));
    const origin = this.element('toggle-origin');
    origin.checked = false;
    origin.dispatchEvent(new Event('change', { bubbles: true }));
    const theme = this.element('theme-select');
    theme.value = 'light';
    theme.dispatchEvent(new Event('change', { bubbles: true }));
    const camera = this.element('camera-select');
    camera.value = 'orthographic';
    camera.dispatchEvent(new Event('change', { bubbles: true }));

    this.deepEqual(
      calls,
      [
        ['grid', false],
        ['origin', false],
        ['theme', 'light'],
        ['camera', 'orthographic']
      ],
      'Settings GUI bypassed its public app modules.'
    );
  }

  testViewGui() {
    const calls = [];
    this.override(this.app.scene, 'resetView', () => calls.push(['reset']));
    this.override(this.app.scene, 'fitToVisible', () => calls.push(['fit']));
    this.override(this.app.scene, 'centerToVisible', () => calls.push(['center']));
    this.override(this.app.scene, 'setViewAxis', (axis) => calls.push(['axis', axis]));

    this.element('view-reset').click();
    ['f', 'c', '1', '2', '3', '4', '5', '6'].forEach((key) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    });

    this.deepEqual(
      calls,
      [
        ['reset'],
        ['fit'],
        ['center'],
        ['axis', 'x'],
        ['axis', 'y'],
        ['axis', 'z'],
        ['axis', '-x'],
        ['axis', '-y'],
        ['axis', '-z']
      ],
      'View GUI and keyboard controls bypassed scene boundaries.'
    );
  }

  async testFileGui() {
    const calls = [];
    const snapshot = {
      version: 1,
      geometries: {},
      tree: { root: { id: 'root', children: [] }, selectedId: 'root' }
    };
    const stl = new ArrayBuffer(8);
    const glb = new ArrayBuffer(16);
    this.override(this.app.geometry, 'buildWvspData', () => snapshot);
    this.override(this.app.geometry, 'applyWvspData', (data) => calls.push(['apply', data.version]));
    this.override(this.app.history, 'reset', () => calls.push(['history-reset']));
    this.override(this.app.scene, 'exportStlBinary', () => stl);
    this.override(this.app.scene, 'exportGlb', async () => glb);
    this.override(this.app.bridge.file, 'saveWvsp', async (payload) => {
      calls.push(['save', JSON.parse(payload).version]);
      return { canceled: false, path: 'test.wvsp' };
    });
    this.override(this.app.bridge.file, 'loadWvsp', async () => ({
      canceled: false,
      path: 'test.wvsp',
      data: JSON.stringify(snapshot)
    }));
    this.override(this.app.bridge.file, 'exportStl', async (data) => {
      calls.push(['stl', data.byteLength]);
      return { canceled: false, path: 'test.stl' };
    });
    this.override(this.app.bridge.file, 'exportGlb', async (data) => {
      calls.push(['glb', data.byteLength]);
      return { canceled: false, path: 'test.glb' };
    });

    document.querySelector('.sidebar-button[data-panel="io"]').click();
    this.element('save-wvsp').click();
    await this.waitFor(() => calls.some((call) => call[0] === 'save'));
    this.element('load-wvsp').click();
    await this.waitFor(() => calls.some((call) => call[0] === 'history-reset'));
    this.element('export-stl').click();
    await this.waitFor(() => calls.some((call) => call[0] === 'stl'));
    this.element('export-glb').click();
    await this.waitFor(() => calls.some((call) => call[0] === 'glb'));

    this.deepEqual(
      calls,
      [['save', 1], ['apply', 1], ['history-reset'], ['stl', 8], ['glb', 16]],
      'File and export GUI controls bypassed public boundaries.'
    );
  }

  testHistoryGui() {
    let revision = 0;
    const applied = [];
    this.cleanups.push(() => this.app.history.reset());
    this.override(this.app.geometry, 'buildWvspData', () => ({
      version: 1,
      revision,
      geometries: {},
      tree: null
    }));
    this.override(this.app.geometry, 'applyWvspData', (snapshot) => {
      applied.push(snapshot.revision);
    });

    this.app.history.reset();
    revision = 1;
    this.app.history.commitNow();
    this.dispatchHistoryKey('z');
    this.dispatchHistoryKey('z', true);
    this.dispatchHistoryKey('z');
    this.dispatchHistoryKey('y');
    this.deepEqual(applied, [0, 1, 0, 1], 'History keyboard shortcuts bypassed the history manager.');
  }

  testCommands() {
    const calls = [];
    this.override(this.app.geometry_browser, 'addGeometry', (...args) => {
      calls.push(['add', ...args]);
      return { id: 'wing-test' };
    });
    this.override(this.app.settings, 'setGridVisible', (visible) => calls.push(['grid', visible]));
    this.override(this.app.scene, 'fitToVisible', () => calls.push(['fit']));

    this.app.commands.addGeometry('wing', 'root', 'Tester wing');
    this.app.commands.setGridVisible(true);
    this.app.commands.fitToVisible();
    this.deepEqual(
      calls,
      [['add', 'wing', 'root', 'Tester wing'], ['grid', true], ['fit']],
      'AI commands did not route through the same public managers as the GUI.'
    );
  }

  override(target, key, replacement) {
    const original = target[key];
    target[key] = replacement;
    this.cleanups.push(() => {
      target[key] = original;
    });
  }

  installGeometryBoundaryOverrides(calls) {
    this.clearGeometry();
    this.override(this.app.state, 'wasmApi', {
      evaluate_curve_value: (_type, points, radius) => this.evaluateCurve(points, radius),
      evaluate_curve_deriv: () => 0
    });
    this.override(this.app.geometry, 'updateGeometryMesh', (id) => calls.push(['mesh', id]));
    this.override(this.app.scene, 'setGeometryLabel', (id, label) => calls.push(['label', id, label]));
    this.override(this.app.scene, 'setGeometryVisible', (id, visible) => calls.push(['visible', id, visible]));
    this.override(this.app.scene, 'setGeometryDisplayMode', (id, mode) => calls.push(['display', id, mode]));
    this.override(this.app.scene, 'setSelection', (id) => calls.push(['selection', id]));
    this.override(this.app.scene, 'removeGeometry', (id) => calls.push(['remove', id]));
    this.cleanups.push(() => this.clearGeometry());
  }

  clearGeometry() {
    const children = this.app.geometry_browser.getState().root.children;
    children.forEach((node) => this.app.geometry_browser.removeGeometry(node.id));
  }

  async addGeometryThroughGui(type) {
    const typeSelect = this.element('add-geometry-type');
    typeSelect.value = type;
    this.element('add-geometry').click();
    await this.waitFor(() => this.app.geometry_browser.getState().root.children.length === 1);
    return this.app.geometry_browser.getState().root.children[0];
  }

  geometryTreeItem(id) {
    const item = document.querySelector(`[data-id="${id}"]`);
    this.ok(item, `Missing geometry tree item: ${id}`);
    return item;
  }

  geometryVisibilityButton(id) {
    const button = this.geometryTreeItem(id).querySelector('.tree-visibility');
    this.ok(button, `Missing geometry visibility button: ${id}`);
    return button;
  }

  openGeometryContextMenu(id) {
    this.geometryTreeItem(id).dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 20,
        clientY: 20
      })
    );
  }

  commitNumberInput(input, value) {
    input.focus();
    input.value = value;
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true
      })
    );
  }

  dispatchHistoryKey(key, shiftKey = false) {
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        ctrlKey: true,
        shiftKey,
        bubbles: true,
        cancelable: true
      })
    );
  }

  evaluateCurve(points, radius) {
    if(points.length < 2) {
      return 0;
    }
    const pairs = [];
    for(let index = 0; index + 1 < points.length; index += 2) {
      pairs.push([points[index], points[index + 1]]);
    }
    pairs.sort((left, right) => left[0] - right[0]);
    if(radius <= pairs[0][0]) {
      return pairs[0][1];
    }
    for(let index = 1; index < pairs.length; index += 1) {
      if(radius <= pairs[index][0]) {
        const left = pairs[index - 1];
        const right = pairs[index];
        const width = right[0] - left[0];
        const ratio = width === 0 ? 0 : (radius - left[0]) / width;
        return left[1] + (right[1] - left[1]) * ratio;
      }
    }
    return pairs[pairs.length - 1][1];
  }

  element(id) {
    const element = document.getElementById(id);
    this.ok(element, `Missing GUI element: ${id}`);
    return element;
  }

  async waitFor(predicate, timeout = 3000) {
    const started = performance.now();
    while(!predicate()) {
      if(performance.now() - started > timeout) {
        throw new Error('Timed out while waiting for GUI state.');
      }
      await new Promise((resolve) => window.setTimeout(resolve, 10));
    }
  }

  ok(value, message) {
    if(!value) {
      throw new Error(message);
    }
  }

  equal(actual, expected, message) {
    if(actual !== expected) {
      throw new Error(`${message} Expected ${String(expected)}, received ${String(actual)}.`);
    }
  }

  deepEqual(actual, expected, message) {
    const actualValue = JSON.stringify(actual);
    const expectedValue = JSON.stringify(expected);
    if(actualValue !== expectedValue) {
      throw new Error(`${message} Expected ${expectedValue}, received ${actualValue}.`);
    }
  }
}
