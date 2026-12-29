/**
 * @file Verifies browser-only controls in Chromium without the Electron preload.
 * @license LGPL-3.0-or-later
 */

import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';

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
    }, 30000);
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

      if(await win.webContents.executeJavaScript('!!document.querySelector(".driver-popover-close-btn")')) {
        await click('.driver-popover-close-btn');
      }
      await click('#btn-fullscreen');
      await waitFor('document.fullscreenElement === document.documentElement', 'fullscreen mode');
      await click('#btn-fullscreen');
      await waitFor('document.fullscreenElement === null', 'fullscreen exit');
      tests.push({ name: 'Browser fullscreen button enters and exits fullscreen', passed: true });

      await click('#add-geometry');
      await waitFor('window.app.scene.modules.visibility.getVisibleMeshes().some(mesh => mesh.geometry.getIndex()?.count > 0)',
        'indexed geometry generated through the browser editor');
      tests.push({ name: 'Browser Add button renders indexed geometry with WebAssembly', passed: true });

      await win.webContents.executeJavaScript(`
        document.getElementById('mass-thickness').value = '0.002';
        document.getElementById('mass-thickness').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      `);
      await click('#cog-toggle');
      await waitFor(`window.app.scene.modules.cog.overlay.children.length === 1 &&
        document.querySelectorAll('#cog-results output').length === 4 &&
        document.getElementById('geom-editor').getBoundingClientRect().bottom <=
        document.getElementById('cog-panel').getBoundingClientRect().top`, 'CoG marker and editor clearance');
      const csv = (await downloadFrom('#cog-export', 'browser-model.csv')).toString('utf8');
      if(!csv.startsWith('\uFEFFrow_type,') || !csv.includes('\r\nMODEL,') || csv.includes('PARTIAL')) {
        throw new Error('Browser mass CSV is incomplete');
      }
      await click('#cog-close');
      await waitFor('window.app.scene.modules.cog.overlay.children.length === 0', 'CoG marker removal');
      tests.push({ name: 'Browser CoG tool displays and removes a center without covering the editor', passed: true });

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
      tests.push({ name: 'Browser Save downloads and Open restores a project', passed: true });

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
      tests.push({ name: 'Browser dropped WVSP file opens the project', passed: true });

      await click('.sidebar-button[data-panel="io"]');
      const stl = await downloadFrom('#export-stl', 'browser-model.stl');
      const triangles = stl.readUInt32LE(80);
      assert.ok(triangles > 0);
      assert.equal(stl.length, 84 + triangles * 50);
      const glb = await downloadFrom('#export-glb', 'browser-model.glb');
      assert.equal(glb.toString('ascii', 0, 4), 'glTF');
      assert.equal(glb.readUInt32LE(8), glb.length);
      tests.push({ name: 'Browser export buttons download valid STL and GLB headers', passed: true });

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
      tests.push({ name: 'Browser adds, fits and saves a small sphere with an adaptive grid', passed: true });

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
      tests.push({ name: 'Browser converts a sphere to an editable plane and saves its dimensions', passed: true });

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
      tests.push({ name: 'Browser imports a deck and its punch together from Import', passed: true });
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
