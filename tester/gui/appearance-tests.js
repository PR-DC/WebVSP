/**
 * @file Verifies the editor's appearance and viewport controls through the live scene.
 * @license LGPL-3.0-or-later
 */

import { Color, Vector3 } from 'three';

const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];

const settleCamera = async (gui, controls) => {
  const previousTarget = controls.target.clone();
  const previousEye = controls.object.position.clone();
  let stableSamples = 0;
  await gui.wait(() => {
    const movement = previousTarget.distanceTo(controls.target) + previousEye.distanceTo(controls.object.position);
    previousTarget.copy(controls.target);
    previousEye.copy(controls.object.position);
    stableSamples = movement < 1e-6 ? stableSamples + 1 : 0;
    return stableSamples >= 3;
  }, 'camera settles after viewport movement');
};

export const appearanceTests = [
  ['Viewport pointer actions pick geometry, orbit, pan, and zoom', async (gui) => {
    const { id } = await gui.add('box');
    await gui.validMesh(id);
    await gui.panel('settings');
    const settings = ['#toggle-grid', '#toggle-origin'];
    const original = settings.map((selector) => gui.find(selector).checked);
    const originalCamera = gui.find('#camera-select').value;
    gui.choose('#camera-select', 'perspective');
    settings.forEach((selector, i) => {
      if(original[i]) {
        gui.click(selector);
      }
    });
    await gui.panel('geom');
    gui.click(gui.row('root'));
    gui.click('.panel-close[data-panel="geom"]');
    if(gui.find('#editor-close')) {
      gui.click('#editor-close');
    }

    try {
      gui.key('f');
      const { controls } = gui.app.scene;
      const canvas = gui.control('#viewport canvas');
      const rect = canvas.getBoundingClientRect();
      const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      await gui.clickAt(canvas, point);
      await gui.wait(() => gui.app.geometry_browser.getState().selectedId === id, 'picked box in the geometry tree');
      gui.click('#editor-close');

      const eye = () => controls.object.position.clone();
      const distance = () => controls.object.position.distanceTo(controls.target);
      const center = controls.target.clone();
      const orbitStart = eye();
      await gui.drag(point, { x: point.x + 40, y: point.y + 25 });
      await gui.wait(() => eye().distanceTo(orbitStart) > 0.02, 'orbited camera');
      gui.closeTo(controls.target.distanceTo(center), 0, 'Orbit preserves the viewport target');
      await gui.drag(point, { x: point.x + 28, y: point.y - 18 }, 'right');
      await gui.wait(() => controls.target.distanceTo(center) > 0.02, 'panned viewport target');
      const zoomStart = distance();
      let observedWheel;
      canvas.addEventListener('wheel', (event) => { observedWheel = event; }, { once: true });
      await gui.pointer('mouseMove', point);
      await gui.pointer('mouseWheel', point, { deltaY: -120, deltaX: 0 });
      const wheel = await gui.wait(() => observedWheel, 'viewport wheel event');
      await gui.wait(() => (distance() - zoomStart) * wheel.deltaY > 0.0001, 'wheel zoom changes the camera distance');

      gui.key('f');
      gui.key('r');
      const beforeTarget = controls.target.clone();
      await gui.pointer('mouseDown', point, { button: 'left', clickCount: 1 });
      await gui.pointer('mouseUp', point, { button: 'left', clickCount: 1 });
      await gui.wait(() => controls.target.distanceTo(beforeTarget) > 0.02, 'picked a rotation center on the box');
    } finally {
      await gui.panel('settings');
      gui.choose('#camera-select', originalCamera);
      settings.forEach((selector, i) => {
        if(gui.find(selector).checked !== original[i]) {
          gui.click(selector);
        }
      });
    }
  }],

  ['General editor choices change the wing name, display, tessellation, and material', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('gen');
    gui.enter('#gen-name', 'Rendered wing');
    gui.equal(gui.find(gui.row(id) + ' .tree-label').textContent, 'Rendered wing', 'General editor name');
    const appearance = () => gui.app.geometry.getAppearance(id);
    for(const mode of gui.options('#display-mode')) {
      gui.choose('#display-mode', mode);
      gui.equal(gui.children().find((node) => node.id === id).displayMode, mode, 'Geometry display mode');
    }
    gui.choose('#display-mode', 'solid');
    const prior = (await gui.validMesh(id)).getIndex().count;
    await gui.editPair('#gen-tess-chord', 24, 41, () => gui.app.geometry.getChordDivisions(id));
    gui.ok((await gui.validMesh(id)).getIndex().count !== prior, 'Chord tessellation did not change mesh resolution');

    for(const material of gui.options('#material-select')) {
      gui.choose('#material-select', material);
      gui.equal(appearance().material.name, material, 'Applied material preset');
    }
    gui.enter('#gen-wire-color', '#148acd');
    gui.equal(appearance().wireColor, '#148acd', 'Wire color');
    for(const field of ['ambient', 'diffuse', 'specular', 'emissive']) {
      gui.enter('#mat-' + field, '#2468ac');
      const color = appearance().material[field];
      for(const [component, code] of [['r', 0x24], ['g', 0x68], ['b', 0xac]]) {
        gui.closeTo(color[component], code / 255, 'Material ' + field + ' ' + component);
      }
    }
    await gui.editPair('#mat-alpha', 0.45, 0.7, () => appearance().material.alpha);
    await gui.editPair('#mat-shininess', 24, 48, () => appearance().material.shininess);
    const render = gui.app.scene.modules.visibility.getVisibleMeshes().find((mesh) => mesh.userData.nodeId === id);
    gui.closeTo(render.material.opacity, 0.7, 'Rendered material opacity');
    gui.closeTo(render.material.shininess, 48, 'Rendered material shininess');
  }],

  ['Color picker pointer drags update and save every appearance swatch', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('gen');
    const appearance = () => gui.app.geometry.getAppearance(id);
    for(const [selector, field] of [['#gen-wire-color', null], ...['ambient', 'diffuse', 'specular', 'emissive']
      .map((field) => ['#mat-' + field, field])]) {
      gui.enter(selector, '#2468ac');
      const input = gui.find(selector);
      const trigger = gui.control('.color-control:has(' + selector + ') .pcr-button');
      trigger.scrollIntoView({ block: 'center', behavior: 'instant' });
      const swatch = await gui.wait(() => {
        const rect = trigger.getBoundingClientRect();
        const point = { x: Math.round(rect.left + rect.width / 2), y: Math.round(rect.top + rect.height / 2) };
        return trigger.contains(document.elementFromPoint(point.x, point.y)) && point;
      }, selector + ' swatch reachable');
      await gui.clickAt(trigger, swatch);
      const palette = await gui.wait(() => gui.find('.pcr-app.visible .pcr-color-palette'), selector + ' palette');
      const rect = palette.getBoundingClientRect();
      const from = { x: rect.left + 0.25 * rect.width, y: rect.top + 0.35 * rect.height };
      const to = { x: rect.left + 0.75 * rect.width, y: rect.top + 0.62 * rect.height };
      gui.checkPointerTarget(palette, from);
      gui.checkPointerTarget(palette, to);
      await gui.pointer('mouseMove', from);
      await gui.pointer('mouseDown', from, { button: 'left', clickCount: 1 });
      let hex;
      try {
        const beforeDrag = await gui.wait(() => input.value !== '#2468ac' && input.value, selector + ' palette press');
        await gui.pointer('mouseMove', to, { modifiers: ['leftButtonDown'] });
        hex = await gui.wait(() => input.value !== beforeDrag && input.value, selector + ' palette drag');
      } finally {
        await gui.pointer('mouseUp', to, { button: 'left', clickCount: 1 });
      }
      gui.ok(/^#[0-9a-f]{6}$/i.test(hex), selector + ' picker returns a hex color');
      const save = await gui.wait(() => gui.find('.pcr-app.visible .pcr-save'), selector + ' Save button after dragging');
      const button = save.getBoundingClientRect();
      await gui.clickAt(save, { x: button.left + button.width / 2, y: button.top + button.height / 2 });
      const saved = save.closest('.pcr-app').querySelector('.pcr-last-color');
      await gui.wait(() => '#' + new Color(saved.style.getPropertyValue('--pcr-color')).getHexString() === hex,
        selector + ' saved preview matches ' + hex);
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
      const picker = palette.closest('.pcr-app');
      await gui.wait(() => getComputedStyle(picker).visibility === 'hidden', selector + ' picker dismissed');
      gui.equal(input.value, hex, selector + ' keeps the dragged color');
      if(field) {
        for(const [index, channel] of ['r', 'g', 'b'].entries()) {
          gui.closeTo(appearance().material[field][channel], parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255,
            selector + ' committed ' + channel + ' channel');
        }
      } else {
        gui.equal(appearance().wireColor, hex, 'Committed wire color');
      }
    }
  }],

  ['Slider thumb drags synchronize the editor and update the rendered wing', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('gen');
    const before = (await gui.validMesh(id)).getIndex().count;
    const chord = await gui.dragSlider('#gen-tess-chord-range');
    gui.equal(Number(gui.find('#gen-tess-chord').value), chord, 'Paired chord input');
    gui.equal(gui.app.geometry.getChordDivisions(id), chord, 'Committed chord tessellation');
    gui.ok((await gui.validMesh(id)).getIndex().count !== before, 'Chord thumb drag changes mesh resolution');

    const alpha = await gui.dragSlider('#mat-alpha-range');
    gui.closeTo(Number(gui.find('#mat-alpha').value), alpha, 'Paired opacity input');
    gui.closeTo(gui.app.geometry.getAppearance(id).material.alpha, alpha, 'Committed opacity');
    const render = gui.app.scene.modules.visibility.getVisibleMeshes().find((mesh) => mesh.userData.nodeId === id);
    gui.closeTo(render.material.opacity, alpha, 'Rendered material opacity after dragging');
  }],

  ['Orientation gizmo pointer clicks select all six signed axes', async (gui) => {
    await gui.add('box');
    await gui.panel('settings');
    const original = gui.find('#camera-select').value;
    const { controls, modules } = gui.app.scene;
    const canvas = gui.control('#viewport canvas');
    try {
      for(const projection of ['perspective', 'orthographic']) {
        await gui.panel('settings');
        gui.choose('#camera-select', projection);
        gui.click('.panel-close[data-panel="settings"]');
        for(const axis of axes) {
          gui.click('#view-reset');
          await settleCamera(gui, controls);
          const center = controls.target.clone();
          const expected = new Vector3(...axis);
          const marker = expected.clone().applyQuaternion(controls.object.quaternion.clone().invert());
          const rect = canvas.getBoundingClientRect();
          // Three.js ViewHelper draws a 128px square with orthographic bounds ±2.
          const point = {
            x: rect.right - 16 - 64 + marker.x * 32,
            y: rect.bottom - 48 - 64 - marker.y * 32
          };
          await gui.clickAt(canvas, point);
          await gui.wait(() => {
            const offset = controls.object.position.clone().sub(controls.target).normalize();
            return !modules.viewHelper.isAnimating() && offset.distanceTo(expected) < 0.011;
          }, projection + ' gizmo reached axis ' + axis.join(','));
          gui.closeTo(controls.target.distanceTo(center), 0, 'Gizmo preserves the viewport target');
        }
      }
    } finally {
      await gui.panel('settings');
      gui.choose('#camera-select', original);
      gui.click('.panel-close[data-panel="settings"]');
      gui.click('#view-reset');
    }
  }],

  ['Viewport settings and keyboard views apply to the active scene', async (gui) => {
    await gui.add('box');
    await gui.panel('settings');
    const { controls, modules } = gui.app.scene;
    for(const [selector, getObject] of [['#toggle-grid', 'getGridObject'], ['#toggle-origin', 'getOriginObject']]) {
      const helper = modules.grid[getObject]();
      const original = helper.visible;
      gui.click(selector);
      gui.equal(helper.visible, !original, selector + ' visibility toggled');
      gui.click(selector);
      gui.equal(helper.visible, original, selector + ' visibility restored');
    }
    const themeBefore = gui.find('#theme-select').value;
    for(const theme of gui.options('#theme-select')) {
      gui.choose('#theme-select', theme);
      gui.equal(document.body.dataset.theme, theme, 'Applied theme');
    }
    gui.choose('#theme-select', themeBefore);
    for(const mode of gui.options('#camera-select')) {
      gui.choose('#camera-select', mode);
      gui.equal(Boolean(controls.object.isOrthographicCamera), mode === 'orthographic', 'Camera projection');
    }
    gui.choose('#camera-select', 'perspective');
    gui.click('.panel-close[data-panel="settings"]');
    await settleCamera(gui, controls);
    gui.click('#view-reset');
    const resetOffset = controls.object.position.clone().sub(controls.target).normalize();
    for(const [index, xyz] of axes.entries()) {
      const number = String(index + 1);
      gui.key(number);
      const direction = controls.object.position.clone().sub(controls.target).normalize().toArray();
      xyz.forEach((value, index) => gui.closeTo(direction[index], value, 'View axis ' + number, 0.011));
    }
    await settleCamera(gui, controls);
    gui.key('c');
    const center = modules.visibility.getVisibleBounds().getCenter(controls.target.clone());
    gui.closeTo(controls.target.distanceTo(center), 0, 'Center keyboard shortcut');
    gui.key('f');
    gui.ok(controls.object.position.distanceTo(controls.target) > 0, 'Fit keeps the camera away from its target');
    await settleCamera(gui, controls);
    gui.click('#view-reset');
    const restored = controls.object.position.clone().sub(controls.target).normalize();
    gui.closeTo(restored.distanceTo(resetOffset), 0, 'Reset view restores camera orientation');
  }]
];
