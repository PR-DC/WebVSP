/**
 * @file Verifies browser-only controls in Chromium without the Electron preload.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { WEBVSP_NOTIFICATION_CHECKS } from './notification-checks.js';

const dist = path.resolve('dist');
const profile = process.env.WEBVSP_GUI_PROFILE;
app.setPath('userData', profile);
const tests = [];
const runtimeErrors = new Set();
let win;

/**
 * Drives the browser distribution through Chromium without the desktop preload.
 */
class WEBVSP_WEB_GUI {

  /**
   * Poll Chromium for observable GUI or scene state.
   * @param {string} expression
   * @param {string} description
   * @returns {Promise<unknown>}
   */
  static async waitFor(expression, description) {
    const deadline = Date.now() + 5000;
    while(Date.now() < deadline) {
      const result = await win.webContents.executeJavaScript(expression);
      if(result) {
        return result;
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error('Timed out waiting for ' + description);
  }

  /**
   * Clicks a browser button with Electron's native pointer events.
   * @param {string} selector
   * @returns {Promise<void>}
   */
  static async click(selector) {
    const location = await waitFor(`(() => {
    const control = document.querySelector(${JSON.stringify(selector)});
    if(!control?.getClientRects().length || control.disabled) return false;
    control.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const { x, y, width, height } = control.getBoundingClientRect();
    return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
  })()`, selector);
    for(const type of ['mouseDown', 'mouseUp']) {
      win.webContents.sendInputEvent({ type, button: 'left', clickCount: 1, ...location });
    }
  }

  /**
   * Clicks a browser file action and reads the actual download after Chromium completes it.
   * @param {string} selector
   * @param {string} filename
   * @returns {Promise<unknown>}
   */
  static async downloadFrom(selector, filename) {
    const destination = path.join(profile, filename);
    const download = new Promise((resolve, reject) => {
      win.webContents.session.once('will-download', (_event, item) => {
        item.setSavePath(destination);
        item.once('done', (_doneEvent, state) => state === 'completed' ? resolve() : reject(new Error('Browser download ' + state)));
      });
    });
    await Promise.all([click(selector), download]);
    return readFile(destination);
  }

  /**
   * Runs the browser workflows and emits a result from the native driver.
   * @returns {Promise<void>}
   */
  static async run() {
    const watchdog = setTimeout(() => {
      console.error('Browser GUI tester timed out');
      app.exit(1);
    }, 60000);
    try {
      await app.whenReady();
      win = new BrowserWindow({
        width: 1200,
        height: 800,
        // The splash waits for two animation frames even when the test window is occluded.
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
      });
      win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
        if(level === 3) {
          runtimeErrors.add(`${message} (${sourceId}:${line})`);
        }
      });
      win.webContents.on('render-process-gone', (_event, details) => {
        runtimeErrors.add(`Browser renderer exited with reason ${details.reason} (code ${details.exitCode})`);
      });
      await win.loadFile(path.join(dist, 'web', 'index.html'));
      await waitFor('window.app?.status === "ready" && !document.getElementById("splash")', 'browser editor startup');
      assert.equal(await win.webContents.executeJavaScript('typeof window.webvsp'), 'undefined');
      const header = await win.webContents.executeJavaScript(`(() => {
        const background = (selector) => getComputedStyle(document.querySelector(selector)).backgroundColor;
        return [background('.titlebar'), background('.left-sidebar'), document.getElementById('workspace-analysis').textContent.trim()];
      })()`);
      assert.equal(header[0], header[1]);
      assert.equal(header[2], 'Analysis');
      await win.webContents.executeJavaScript(`
        window.testNotifications = new (${WEBVSP_NOTIFICATION_CHECKS})(window.app.ui.notifications);
        void 0;
      `);
      const pass = async (name, ...expected) => {
        // Electron masks exceptions that cross executeJavaScript. Return the editor's diagnostic intact.
        const notices = await win.webContents.executeJavaScript(`(() => {
          try {
            const expected = ${JSON.stringify(expected)};
            if(expected.length) window.testNotifications.expect(...expected);
            return window.testNotifications.verify();
          } catch(error) {
            return { error: String(error) };
          }
        })()`);
        assert.ok(!notices.error, name + '\n' + notices.error);
        tests.push({ name, passed: true, ...notices });
      };

      if(await win.webContents.executeJavaScript('!!document.querySelector(".driver-popover-close-btn")')) {
        await click('.driver-popover-close-btn');
      }
      await click('#btn-fullscreen');
      await waitFor('document.fullscreenElement === document.documentElement', 'fullscreen mode');
      await click('#btn-fullscreen');
      await waitFor('document.fullscreenElement === null', 'fullscreen exit');
      await pass('Browser fullscreen button enters and exits fullscreen');

      const sidebar = await win.webContents.executeJavaScript(`[...document.querySelectorAll('.sidebar-section > button')].filter(button => button.offsetWidth)
        .map((button) => [button.dataset.panel || button.id, button.offsetWidth, button.offsetHeight])`);
      assert.deepEqual(sidebar.map(([id]) => id), ['geom', 'notifications-button', 'help-button', 'io', 'settings']);
      assert.ok(sidebar.every(([, width, height]) => width === sidebar[0][1] && height === sidebar[0][2]));
      await click('#help-button');
      await click('#add-geometry');
      await waitFor(`!document.getElementById('help-panel').hidden &&
        document.getElementById('help-text').textContent.includes('component') &&
        document.getElementById('help-details').textContent.includes('Rename a wing') &&
        window.app.commands.describeTool('boolean').commands.includes('setBoolean') &&
        window.app.commands.describeField('wing.plan.span').default === 9 &&
        !window.app.geometry_browser.getState().root.children.length`, 'Help prevents accidental component creation');
      await click('#view-fit');
      await waitFor(`(() => {
        const fit = document.getElementById('view-fit').getBoundingClientRect();
        const popup = document.getElementById('help-panel').getBoundingClientRect();
        return document.getElementById('help-button').getAttribute('aria-pressed') === 'true' &&
          document.getElementById('help-shortcut').textContent === 'F' &&
          popup.bottom <= fit.top && popup.top >= 0 && popup.right <= innerWidth &&
          getComputedStyle(document.getElementById('help-panel')).pointerEvents === 'none';
      })()`, 'Bottom tool keeps the tooltip inside the viewport');
      await click('#add-geometry-type');
      await waitFor(`(() => {
        const field = document.getElementById('add-geometry-type').getBoundingClientRect();
        const popup = document.getElementById('help-panel').getBoundingClientRect();
        return Math.abs(popup.top - field.bottom - 7) < 1 && Math.abs(popup.left - field.left) < 1;
      })()`, 'Next click moves the explanation below the new field');
      await click('#help-button');
      await pass('Info stays on across tools and pins descriptions next to each control');

      await click('#workspace-render');
      await click('#render-add');
      await waitFor('window.app.scene.modules.renderSetup.shot', 'Camera in an empty scene');
      for(const mode of ['perspective', 'orthographic']) {
        const result = await win.webContents.executeJavaScript(`(() => {
          const { scene, commands } = window.app;
          const { camera, grid, renderSetup } = scene.modules;
          commands.setCameraMode('${mode}');
          scene.fitToVisible();
          scene.renderFrame();
          const eye = camera.getCamera();
          const canvas = scene.renderer.domElement;
          const rect = canvas.getBoundingClientRect();
          const origin = grid.getOriginObject();
          const plane = grid.getGridObject();
          const start = origin.position.clone().project(eye);
          const before = grid.getSpacing();
          for(let i = 0; i < 40; i++) {
            canvas.dispatchEvent(new WheelEvent('wheel', {
              clientX: rect.left + (1 + start.x) * rect.width / 2,
              clientY: rect.top + (1 - start.y) * rect.height / 2,
              deltaY: -120, bubbles: true, cancelable: true
            }));
            scene.renderFrame();
          }
          const end = origin.position.clone().project(eye);
          const spacing = grid.getSpacing();
          const inside = (point) => point.toArray().every((value) => Math.abs(value) < 1);
          return {
            visible: inside(start) && inside(end) && origin.visible && plane.visible,
            drift: Math.hypot(start.x - end.x, start.y - end.y),
            refined: spacing < before / 100,
            covered: Math.max(Math.abs(plane.position.x), Math.abs(plane.position.y)) < 50 * spacing,
            offscreen: !inside(eye.position.clone().fromArray(renderSetup.shot.position).project(eye))
          };
        })()`);
        assert.ok(result.visible && result.refined && result.covered && result.drift < 0.001 && result.offscreen,
          mode + ' camera-only zoom ' + JSON.stringify(result));
        await click('#render-camera .tree-item.selected');
        await waitFor(`(() => {
          const { camera, renderSetup } = window.app.scene.modules;
          const eye = camera.getCamera();
          return eye.position.clone().fromArray(renderSetup.shot.position).project(eye)
            .toArray().every(value => Math.abs(value) < 1);
        })()`, 'Return to the offscreen camera from the Scene tree');
      }
      await click('#render-delete');
      await click('#workspace-design');
      await pass('Camera-only scenes keep the origin and grid in view during deep zoom');

      await click('#add-geometry');
      await waitFor('window.app.scene.modules.visibility.getVisibleMeshes().some(mesh => mesh.geometry.getIndex()?.count > 0)',
        'indexed geometry generated through the browser editor');
      await pass('Browser Add button renders indexed geometry with WebAssembly');

      await click('#workspace-render');
      await waitFor('window.app.scene.modules.renderView.active && !document.getElementById("render-panel").hidden', 'Render workspace');
      const renderSidebar = await win.webContents.executeJavaScript(`[...document.querySelectorAll('.sidebar-section > button')].filter(button => button.offsetWidth)
        .map((button) => [button.dataset.panel || button.id, button.offsetWidth, button.offsetHeight])`);
      assert.equal(await win.webContents.executeJavaScript('document.querySelector("#geom-browser .geom-header span").textContent'), 'Scene');
      assert.deepEqual(renderSidebar, sidebar, 'The same sidebar buttons remain available across workspaces');
      await click('#render-tab-output');
      await win.webContents.executeJavaScript(`
        document.getElementById('render-name').value = 'Three quarter';
        for(const [id, value] of [['render-resolution', 'hd'], ['render-samples', '2']]) {
          const field = document.getElementById(id);
          field.value = value;
          field.dispatchEvent(new Event('change', { bubbles: true }));
        }
      `);
      await click('#render-tab-camera');
      await click('#render-add');
      await waitFor('window.app.commands.getSnapshot().renderCameras?.[0].name === "Three quarter"', 'Browser camera added');
      await waitFor('document.querySelector(".viewport-toolbar #render-look") && document.getElementById("render-preview").hidden',
        'Camera overlay starts hidden');
      await click('#render-tab-light');
      await click('#render-create-light');
      await waitFor('window.app.scene.modules.renderSetup.guides.markers.size === 2 && window.app.commands.getSnapshot().renderLights?.length === 1',
        'Scene setup shows the new area light');
      await click('#render-camera .tree-item[data-name="Three quarter"]');
      await waitFor('document.querySelector("#render-camera .selected") && !document.getElementById("render-page-camera").hidden',
        'Scene tree selects a camera');
      await click('#render-source .tree-item');
      await waitFor('document.querySelector("#render-source .selected") && !document.getElementById("render-page-light").hidden',
        'Scene tree selects a light');
      await click('#render-action');
      await waitFor('window.app.scene.modules.renderView.status === "done"', 'Fast render without path tracer compilation');
      await waitFor('!document.getElementById("render-preview").hidden && window.app.scene.modules.transformGizmo.isVisible()',
        'Rendering keeps the editable scene behind the camera view');
      await click('#render-look');
      await waitFor('document.getElementById("render-preview").hidden', 'Camera view toggles independently');
      const png = await downloadFrom('#render-save', 'model.png');
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.equal(png.readUInt32BE(16), 1280);
      assert.equal(png.readUInt32BE(20), 720);
      await click('#render-tab-output');
      const zip = await downloadFrom('#render-batch', 'cameras.zip');
      assert.equal(zip.readUInt32LE(0), 0x04034b50);
      assert.ok(zip.includes('001-Three quarter.png'));
      await win.webContents.executeJavaScript(`
        for(const [key, value] of [['resolution', 'custom'], ['pixels-x', '96'], ['pixels-y', '64'], ['frames', '3']]) {
          const field = document.getElementById('render-' + key);
          field.value = value;
          field.dispatchEvent(new Event('change', { bubbles: true }));
        }
      `);
      const turntable = await downloadFrom('#render-turntable', 'turntable.apng');
      assert.equal(turntable.readUInt32BE(16), 96);
      assert.equal(turntable.readUInt32BE(20), 64);
      assert.equal(turntable.readUInt32BE(41), 3);
      await click('#workspace-design');
      await waitFor('!window.app.scene.modules.renderView.active && document.getElementById("geom-editor").getClientRects().length',
        'Design editor restored');
      assert.equal(await win.webContents.executeJavaScript('document.querySelector("#geom-browser .geom-header span").textContent'), 'Model');
      await pass('Browser switches workspaces and downloads the current render without editing the model');

      await click('.editor-tab[data-tab="design"]');
      await win.webContents.executeJavaScript(`
        document.getElementById('design-thickness').value = '0.002';
        document.getElementById('design-thickness').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      `);
      const modelTools = await win.webContents.executeJavaScript(`(() => {
        const toolbar = document.querySelector('#geom-browser .model-tools[role="toolbar"]');
        const buttons = [...toolbar.querySelectorAll('button')];
        const type = document.getElementById('add-geometry-type').getBoundingClientRect();
        const rect = toolbar.getBoundingClientRect();
        buttons[0].focus();
        buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
        return {
          ids: buttons.map((button) => button.title && button.getAttribute('aria-label') &&
            !button.textContent.trim() && button.offsetWidth === button.offsetHeight ? button.id : null),
          leftAligned: Math.abs(rect.left - type.left) < 1,
          compact: rect.height < document.querySelector('.viewport-toolbar').offsetHeight,
          focused: document.activeElement.id,
          tabs: buttons.filter((button) => button.tabIndex === 0).length
        };
      })()`);
      assert.deepEqual(modelTools.ids, ['transform-gizmo-toggle', 'cog-toggle', 'boolean-open']);
      assert.ok(modelTools.leftAligned && modelTools.compact && modelTools.tabs === 1 && modelTools.focused === 'cog-toggle');
      const editorBounds = await win.webContents.executeJavaScript(`(() => {
        const rect = document.getElementById('geom-editor').getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      })()`);
      await click('#boolean-open');
      await waitFor('document.getElementById("boolean-dialog").open', 'Boolean tool opened from the model');
      const booleanBounds = await win.webContents.executeJavaScript(`(() => {
        const rect = document.getElementById('boolean-dialog').getBoundingClientRect();
        if(document.getElementById('geom-editor').getClientRects().length) throw new Error('Overlapping editors');
        return [rect.x, rect.y, rect.width, rect.height];
      })()`);
      assert.deepEqual(booleanBounds.slice(0, 3), editorBounds.slice(0, 3));
      assert.ok(booleanBounds[3] < editorBounds[3] && booleanBounds[3] < 340);
      await win.webContents.executeJavaScript('document.getElementById("boolean-thickness").value = "-1"');
      await click('#boolean-apply');
      await waitFor(`document.querySelector('#notifications-panel:not([hidden]) [role="alert"]') &&
        document.getElementById('boolean-thickness').getAttribute('aria-invalid') === 'true' &&
        document.querySelector('#notifications-list .notification:first-child span').textContent.includes('thickness')`, 'Invalid wall thickness explained');
      await click('#notifications-close');
      await waitFor(`document.getElementById('notifications-panel').hidden && document.getElementById('boolean-dialog').open &&
        document.getElementById('boolean-target').value`, 'Dismissal preserves the selected target');
      await pass('Boolean errors are dismissible without leaving the operation', 'boolean.failed', 'boolean.thickness');
      await click('#notifications-button');
      await waitFor(`!document.getElementById('notifications-panel').hidden &&
        document.querySelector('.notification-count').textContent === '1'`, 'Bell restores history');
      assert.ok(await win.webContents.executeJavaScript(`document.getElementById('notifications-panel').getBoundingClientRect().left >=
        document.getElementById('left-sidebar').getBoundingClientRect().right && document.getElementById('boolean-dialog').open`));
      await click('#notifications-clear');
      await waitFor(`document.querySelector('.notification-count').hidden &&
        !document.getElementById('notifications-empty').hidden`, 'Cleared history');
      await click('#notifications-close');
      await click('#boolean-cancel');
      await waitFor('document.getElementById("geom-editor").getClientRects().length', 'Cancel restores the wing editor');
      await click('#cog-toggle');
      await waitFor(`!document.getElementById('boolean-dialog').open &&
        window.app.scene.modules.cog.overlay.children.length === 1 &&
        document.querySelectorAll('#cog-results output').length === 4 &&
        !document.getElementById('geom-editor').getClientRects().length`, 'CoG marker and mass editor');
      const massBounds = await win.webContents.executeJavaScript(`(() => {
        const rect = document.getElementById('cog-panel').getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      })()`);
      assert.deepEqual(massBounds.slice(0, 3), editorBounds.slice(0, 3));
      assert.ok(massBounds[3] <= editorBounds[3]);
      await win.webContents.executeJavaScript(`
        window.showSaveFilePicker = undefined;
        if(document.querySelector('#cog-panel details, #mass-tensor details, #design-skin details')) {
          throw new Error('Unexpected collapsible property group');
        }
        if(!document.querySelector('#cog-tensors .principal-axes output')?.getClientRects().length) {
          throw new Error('Principal moments must use visible fields');
        }
        if(!document.querySelector('#cog-tensors .field output.field-output')) throw new Error('Missing inertia rows');
      `);
      await click('#cog-export');
      await waitFor('document.getElementById("mass-save").open', 'Browser uses a filename dialog');
      const csv = (await downloadFrom('#mass-save button[value="save"]', 'browser-model.csv')).toString('utf8');
      if(!csv.startsWith('\uFEFFrow_type,') || !csv.includes('\r\nMODEL,') || csv.includes('PARTIAL')) {
        throw new Error('Browser mass CSV is incomplete');
      }
      await click('#cog-export');
      await waitFor('document.getElementById("mass-save").open', 'Filename dialog ready for the JSON export');
      await win.webContents.executeJavaScript('document.getElementById("mass-filename").value = "aircraft.JSON"');
      const json = JSON.parse(await downloadFrom('#mass-save button[value="save"]', 'browser-model.json'));
      assert.ok(json.total.mass > 0 && json.total.complete && json.components.length === 1);
      await click('#cog-close');
      await waitFor('window.app.scene.modules.cog.overlay.children.length === 0', 'CoG marker removal');
      await pass('Browser CoG tool shares the editor location and removes the center on close');

      await click('.sidebar-button[data-panel="io"]');
      await win.webContents.executeJavaScript(`
      document.getElementById('export-scale').value = '0.01';
      document.getElementById('export-scale').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('export-scale').dispatchEvent(new Event('change', { bubbles: true }));
    `);
      const source = (await downloadFrom('#save-wvsp', 'browser-model.wvsp')).toString('utf8');
      const saved = JSON.parse(source);
      assert.equal(saved.version, 1);
      assert.equal(saved.exportScale, 0.01);
      assert.equal(saved.renderCameras[0].name, 'Three quarter');
      assert.equal(saved.renderCameras[0].resolution, 'hd');
      assert.equal(saved.renderLights[0].intensity, 12);
      assert.equal(saved.tree.root.children.length, 1);
      await click('.sidebar-button[data-panel="geom"]');
      await click('#add-geometry');
      await waitFor('window.app.geometry_browser.getState().root.children.length === 2', 'two components before browser Open');

      await win.webContents.executeJavaScript(`
      document.addEventListener('click', (event) => {
        if(!(event.target instanceof HTMLInputElement) || event.target.type !== 'file') return;
        event.preventDefault();
        const selection = new DataTransfer();
        selection.items.add(new File([${JSON.stringify(source)}], 'browser-model.wvsp', { type: 'application/json' }));
        event.target.files = selection.files;
        event.target.dispatchEvent(new Event('change', { bubbles: true }));
      }, { capture: true, once: false });
    `);
      await click('.sidebar-button[data-panel="io"]');
      await click('#load-wvsp');
      await waitFor('window.app.geometry_browser.getState().root.children.length === 1',
        'browser Open restored the downloaded project');
      await pass('Browser Save downloads and Open restores a project');

      await click('.sidebar-button[data-panel="geom"]');
      await click('#add-geometry');
      await waitFor('window.app.geometry_browser.getState().root.children.length === 2',
        'two components before browser project drop');
      const dropResult = await win.webContents.executeJavaScript(`(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(source)}], 'browser-drop.wvsp', { type: 'application/json' }));
      const dragover = new DragEvent('dragover', {
        bubbles: true, cancelable: true, dataTransfer: transfer
      });
      const drop = new DragEvent('drop', {
        bubbles: true, cancelable: true, dataTransfer: transfer
      });
      return {
        dragoverCanceled: !document.dispatchEvent(dragover),
        dropCanceled: !document.dispatchEvent(drop)
      };
    })()`);
      assert.deepEqual(dropResult, { dragoverCanceled: true, dropCanceled: true });
      await waitFor('window.app.geometry_browser.getState().root.children.length === 1',
        'browser dropped project restored the downloaded project');
      await pass('Browser dropped WVSP file opens the project');

      await click('.sidebar-button[data-panel="io"]');
      const stl = await downloadFrom('#export-stl', 'browser-model.stl');
      const triangles = stl.readUInt32LE(80);
      assert.ok(triangles > 0);
      assert.equal(stl.length, 84 + triangles * 50);
      const glb = await downloadFrom('#export-glb', 'browser-model.glb');
      assert.equal(glb.toString('ascii', 0, 4), 'glTF');
      assert.equal(glb.readUInt32LE(8), glb.length);
      await pass('Browser export buttons download valid STL and GLB headers');

      await click('.sidebar-button[data-panel="geom"]');
      await waitFor('document.getElementById("add-geometry-type").getClientRects().length', 'geometry panel open');
      await win.webContents.executeJavaScript(`(() => {
      const type = document.getElementById('add-geometry-type');
      type.value = 'primitive';
      type.dispatchEvent(new Event('change', { bubbles: true }));
      const shape = document.getElementById('add-primitive-shape');
      if(!shape.getClientRects().length) throw new Error('Missing primitive shape selector');
      shape.value = 'sphere';
      shape.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
      await click('#add-geometry');
      await click('.editor-tab[data-tab="design"]');
      await waitFor('document.getElementById("design-sphere-radius").getClientRects().length', 'sphere radius control');
      await win.webContents.executeJavaScript(`(() => {
      const radius = document.getElementById('design-sphere-radius');
      radius.focus();
      radius.value = '0.0003';
      radius.dispatchEvent(new InputEvent('input', { bubbles: true }));
      radius.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      radius.blur();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', shiftKey: true, bubbles: true }));
    })()`);
      await waitFor(`(() => {
      const { camera, grid } = window.app.scene.modules;
      const height = camera.getViewHeight();
      const spacing = grid.getSpacing();
      return height > 0.0006 && height < 0.002 && spacing > 0 && spacing < 0.0003;
    })()`, 'fitted sphere and scaled grid in the browser');
      await click('.sidebar-button[data-panel="io"]');
      const model = JSON.parse(await downloadFrom('#save-wvsp', 'sphere.wvsp'));
      const sphere = model.tree.root.children.find((node) => node.type === 'sphere');
      assert.equal(model.geometries[sphere.id].sphere.design.radius, 0.0003);
      await pass('Browser adds, fits and saves a small sphere with an adaptive grid');

      await click('.sidebar-button[data-panel="geom"]');
      await click('.tree-item[data-id="' + sphere.id + '"]');
      await click('.editor-tab[data-tab="design"]');
      const plane = await win.webContents.executeJavaScript(`(() => {
      const shape = document.getElementById('design-primitive-shape');
      shape.value = 'plane';
      shape.dispatchEvent(new Event('change', { bubbles: true }));
      const width = document.getElementById('design-plane-width');
      if(!width.getClientRects().length) throw new Error('Missing plane width');
      width.focus();
      width.value = '0.000001';
      width.dispatchEvent(new InputEvent('input', { bubbles: true }));
      width.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      width.blur();
      const mesh = window.app.scene.modules.visibility.getVisibleMeshes()
        .find((item) => item.userData.nodeId === ${JSON.stringify(sphere.id)});
      mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox;
      return [max.x - min.x, max.y - min.y, max.z - min.z];
    })()`);
      assert.ok(Math.abs(plane[0] - 1e-6) < 1e-12 && plane[1] === 0 && Math.abs(plane[2] - 0.0006) < 1e-10);
      await click('.sidebar-button[data-panel="io"]');
      const sheet = JSON.parse(await downloadFrom('#save-wvsp', 'plane.wvsp')).geometries[sphere.id];
      assert.equal(sheet.type, 'plane');
      assert.deepEqual(sheet.plane.design, { width: 0.000001, height: 0.0006 });
      assert.ok(!sheet.image && !sheet.sphere);
      await pass('Browser converts a sphere to an editable plane and saves its dimensions');

      await click('.sidebar-button[data-panel="geom"]');
      await win.webContents.executeJavaScript(`(() => {
        const type = document.getElementById('add-geometry-type');
        type.value = 'prop';
        type.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await click('#add-geometry');
      await click('.editor-tab[data-tab="design"]');
      await win.webContents.executeJavaScript(`(() => {
        const input = document.getElementById('prop-import-file');
        const files = new DataTransfer();
        const legacy = ['STATION CHORD PITCH PITCH PITCH SWEEP THICKNESS TWIST MAX-THICK',
          '.5 .6 5 5 5 .3 .16 30 .096', '4 .1 5 5 5 0 .11 8 .011', 'RADIUS: 4', 'BLADES: 2'];
        files.items.add(new File([legacy.join('\\n')], 'legacy.PE0'));
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await waitFor('document.getElementById("prop-import").open', 'propeller import review');
      await click('#prop-import-apply');
      await click('.sidebar-button[data-panel="io"]');
      const imported = JSON.parse(await downloadFrom('#save-wvsp', 'propeller.wvsp'));
      const prop = Object.values(imported.geometries).find((entry) => entry.prop).prop;
      assert.equal(prop.design.diameter, 8);
      assert.equal(prop.design.numBlades, 2);
      assert.equal(prop.curves.twist.points[1].value, 8);
      assert.equal(prop.curves.thickness.points[0].value, 0.16);
      assert.equal(prop.curves.axial.points[0].value, 0);
      await pass('Browser imports a legacy APC table without rake and saves editable blades');

      await click('.sidebar-button[data-panel="geom"]');
      const bladeId = Object.keys(imported.geometries).find((key) => imported.geometries[key].prop);
      await click('.tree-item[data-id="' + bladeId + '"]');
      await click('#cog-toggle');
      await click('#boolean-open');
      await waitFor(`!document.getElementById('cog-panel').open &&
        document.getElementById('boolean-dialog').open`, 'Boolean replaces the mass editor');
      await win.webContents.executeJavaScript(`
        const operation = document.getElementById('boolean-kind');
        operation.value = 'cap';
        operation.dispatchEvent(new Event('change', { bubbles: true }));`);
      await click('#boolean-apply');
      await waitFor('!document.getElementById("boolean-dialog").open', 'blade openings capped');
      await win.webContents.executeJavaScript(`
        const override = document.querySelector('[data-panel="design"] #boolean-density');
        if(!override.getClientRects().length) throw new Error('Missing Boolean density in Design');
        override.value = '3.25';
        override.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      `);
      await click('.sidebar-button[data-panel="io"]');
      const history = JSON.parse(await downloadFrom('#save-wvsp', 'capped.wvsp'));
      const capped = history.tree.root.children.find((item) => item.type === 'boolean');
      assert.equal(capped.children[0].id, bladeId);
      assert.equal(history.geometries[capped.id].boolean.operation, 'cap');
      assert.equal(history.geometries[capped.id].massProps.density, 3.25);
      assert.ok(!Object.hasOwn(history.geometries[capped.id].boolean, 'density'));
      assert.ok(!history.geometries[capped.id].external);
      const result = await win.webContents.executeJavaScript(`window.app.commands.analyzeMassProperties({includeHidden:true, scale:1})
        .components.find((row) => row.id === ${JSON.stringify(capped.id)})`);
      assert.ok(result.mesh.watertight && result.volume > 0);
      assert.ok(Math.abs(result.mass - 3.25 * result.volume) < 1e-5);
      await pass('Browser closes imported propeller blades and downloads the construction history');

      await win.webContents.executeJavaScript(`(() => {
      const input = document.getElementById('import-solver');
      if(!input.multiple || !input.labels[0].getClientRects().length) throw new Error('Solver import unavailable');
      const files = new DataTransfer();
      const fields = '1'.padStart(10) + 'G'.padStart(8) + [3, 4, 0].map(n => String(n).padStart(18)).join('');
      const punch = ['$DISPLACEMENTS', '$SUBCASE ID = 1', fields, '-CONT-'.padEnd(18) + fields.slice(18)];
      files.items.add(new File([punch.join('\\n')], 'wing.pch'));
      const deck = ['GRID,1,,0,0,0', 'GRID,2,,2,0,0', 'GRID,3,,0,1,0', 'CTRIA3,1,2,1,2,3'];
      files.items.add(new File([deck.join('\\n')], 'wing.dat'));
      input.files = files.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
      await waitFor('window.app.post.dialog.open && window.app.post.values?.get(1) === 5', 'paired DAT and PCH import');
      await click('#solver [name="close"]');
      await pass('Browser imports a deck and its punch together from Import');

      await click('.sidebar-button[data-panel="settings"]');
      await win.webContents.executeJavaScript(`(() => {
        const language = document.querySelector('#language-select');
        language.value = 'fr';
        language.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await waitFor('document.documentElement.lang === "fr"', 'French interface');
      await click('#help-button');
      await click('#view-fit');
      const localized = await win.webContents.executeJavaScript(`(async () => {
        const { fr } = await import('./i18n/fr.js');
        const post = window.app.post;
        const selected = post.controls.table.selectedOptions[0];
        return !document.querySelector('#help-panel').hidden &&
          document.querySelector('#help-text').textContent === fr['tip.view-fit'] &&
          selected.text.includes(fr['solver.displacement']) &&
          document.querySelector('.solver-legend').textContent.includes(fr['solver.displacement']) &&
          post.values.get(1) === 5;
      })()`);
      assert.ok(localized, 'Changing language updates Info and the loaded solver without changing its results');
      await click('#help-button');
      await pass('Browser updates Info and retained solver results on language change');
    } catch(error) {
      tests.push({ name: 'Browser GUI', passed: false, error: String(error) });
      console.error(error);
    } finally {
      clearTimeout(watchdog);
      const errors = [...runtimeErrors];
      if(errors.length) {
        tests.push({ name: 'Browser renderer runtime errors', passed: false, error: errors.join('\n') });
      }
      if(win && !win.isDestroyed()) {
        app.on('window-all-closed', () => {});
        win.destroy();
      }
      const failed = tests.filter((test) => !test.passed).length;
      await writeFile(path.join(dist, 'web-test-result.json'), JSON.stringify({
        passed: tests.length - failed, failed, tests, ...(errors.length ? { runtimeErrors: errors } : {})
      }));
      app.exit(failed ? 1 : 0);
    }
  }
}

const { waitFor, click, downloadFrom, run } = WEBVSP_WEB_GUI;

void run().catch((error) => {
  console.error(error);
  app.exit(1);
});
