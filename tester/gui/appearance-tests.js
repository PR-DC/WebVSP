/**
 * @file Verifies the editor's appearance and viewport controls through the live scene.
 * @license LGPL-3.0-or-later
 */

import { Color, Vector3 } from 'three';

const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];

/**
 * Measures camera motion and screen-space clearance for appearance workflows.
 */
class WEBVSP_APPEARANCE_TESTS {

  /**
   * Waits for the camera to settle before testing projected coordinates.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {object} controls
   * @returns {Promise<void>}
   */
  static async settleCamera(gui, controls) {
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
  }

  /**
   * Projects the scene point.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {object} point
   * @returns {object}
   */
  static projectScenePoint(gui, point) {
    const renderer = gui.app.scene.renderer;
    const rect = renderer.domElement.getBoundingClientRect();
    const projected = point.clone().project(gui.app.scene.controls.object);
    return {
      x: rect.left + (projected.x + 1) * rect.width * 0.5,
      y: rect.top + (1 - projected.y) * rect.height * 0.5
    };
  }

  /**
   * Checks that the fitted geometry remains clear of the right-hand dialog.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {string} label
   * @returns {void}
   */
  static assertRightDialogClearance(gui, label) {
    const toolbar = document.querySelector('.viewport-toolbar').getBoundingClientRect();
    document.querySelectorAll('.geom-editor:not(.hidden), .cross-section-panel:not(.hidden)').forEach((dialog) => {
      gui.ok(dialog.getBoundingClientRect().bottom <= toolbar.top + 0.5,
        label + ' overlaps the viewport navigation toolbar');
    });
  }
}

const { settleCamera, projectScenePoint, assertRightDialogClearance } = WEBVSP_APPEARANCE_TESTS;

export const appearanceTests = [
  ['Small part zoom follows the pointer and the grid adapts in both projections', async (gui) => {
    await gui.add('box');
    const { id } = await gui.add('sphere');
    gui.tab('design');
    gui.enter('#design-sphere-radius', 1e-6);
    gui.tab('xform');
    gui.enter('#xform-xloc', 12);
    gui.find('#xform-xloc').blur();
    const { scene, commands } = gui.app;
    const { camera, grid, visibility } = scene.modules;
    const canvas = gui.control('#viewport canvas');
    const rect = canvas.getBoundingClientRect();
    const originalMode = scene.controls.object.isPerspectiveCamera ? 'perspective' : 'orthographic';
    const showGrid = grid.getGridObject().visible;
    const target = new Vector3(12.000001, 0, 0);
    const pointer = { clientX: rect.left + 0.55 * rect.width, clientY: rect.top + rect.height / 2 };
    try {
      commands.setGridVisible(true);
      for(const mode of ['perspective', 'orthographic']) {
        commands.setCameraMode(mode);
        gui.click('#view-fit');
        scene.renderFrame();
        const overallSpacing = grid.getSpacing();
        gui.ok(camera.getViewHeight() > 10, 'Fit includes the large component');
        if(mode === 'perspective') {
          gui.key('F', { shiftKey: true });
        } else {
          gui.control('#view-fit').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
        }
        scene.renderFrame();
        gui.closeTo(scene.controls.target.distanceTo(target), 0, mode + ' fits the selected sphere', 1e-11);
        const height = camera.getViewHeight();
        gui.ok(height > 2e-6 && height < 6e-6, mode + ' fits the tiny component');
        const spacing = grid.getSpacing();
        gui.ok(spacing > 0 && spacing < overallSpacing / 1e6, 'Grid spacing follows the selected part');
        const pixels = rect.height * spacing / height;
        gui.ok(pixels >= 35 && pixels <= 111, 'Readable grid spacing');
        const gridX = grid.getGridObject().position.x;
        gui.ok(Math.abs(gridX - target.x) < spacing * 3, 'Grid follows translated part');
        gui.closeTo(gridX / spacing, Math.round(gridX / spacing), 'Grid stays world aligned', 1e-6);
        const picked = scene.pickRotationCenter(pointer);
        gui.ok(picked && picked.distanceTo(target) < 1.01e-6, 'Wheel is over the small sphere');
        for(let index = 0; index < 8; index += 1) {
          canvas.dispatchEvent(new WheelEvent('wheel', { ...pointer, bubbles: true, cancelable: true, deltaY: -120 }));
          scene.renderFrame();
        }
        const zoomHeight = camera.getViewHeight();
        gui.ok(zoomHeight < height * 0.4 && grid.getSpacing() < spacing, 'Wheel zoom refines the grid');
        const projected = projectScenePoint(gui, picked);
        gui.closeTo(projected.x, pointer.clientX, 'Zoom holds the picked detail under the pointer', 2);
        gui.closeTo(projected.y, pointer.clientY, 'Zoom preserves vertical alignment', 2);
        gui.ok(Math.abs(picked.clone().project(camera.getCamera()).z) < 1, 'Zoomed detail stays between clipping planes');
        commands.setCameraMode(mode === 'perspective' ? 'orthographic' : 'perspective');
        scene.renderFrame();
        gui.closeTo(camera.getViewHeight(), zoomHeight, 'Changing projection preserves framing', zoomHeight * 1e-6);
        gui.ok(visibility.getVisibleBounds(id).containsPoint(target), 'Model remains in world coordinates');
        canvas.dispatchEvent(new WheelEvent('wheel', { ...pointer, bubbles: true, cancelable: true, deltaY: 120 }));
        scene.renderFrame();
        gui.ok(camera.getViewHeight() > zoomHeight, 'Wheel zoom reverses after a projection switch');
        gui.click('#view-reset');
        gui.ok(camera.getViewHeight() > 10, 'Reset clears magnification');
      }
      commands.fitToVisible(id);
      scene.renderFrame();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      await gui.app.bridge.test.capturePage('small-part-grid.png');
    } finally {
      commands.setGridVisible(showGrid);
      commands.setCameraMode(originalMode);
      gui.click('#view-reset');
    }
  }],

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
    gui.contextMenu('#gen-wire-color');
    gui.click('#input-context-reset');
    gui.equal(appearance().wireColor, '#4f9dff', 'Shared color reset');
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

  ['Display mode updates every axial symmetry instance', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('xform');
    if(gui.find('#sym-xz').checked) {
      gui.click('#sym-xz');
    }
    gui.click('#sym-axial-x');
    await gui.editPair('#sym-axial-n', 5, 6,
      () => gui.app.geometry.getXform(id).symmetry.axialCount);
    const rendered = () => gui.app.scene.modules.visibility.getVisibleMeshes()
      .filter((mesh) => mesh.userData.nodeId === id);
    await gui.wait(() => rendered().length === 6, 'six axial wing instances');

    gui.tab('gen');
    for(const mode of ['wireframe', 'shaded-wire', 'solid']) {
      gui.choose('#display-mode', mode);
      const meshes = rendered();
      gui.equal(meshes.length, 6, mode + ' symmetry instance count');
      gui.equal(new Set(meshes.map((mesh) => mesh.material)).size, 1,
        mode + ' uses one material on every symmetry instance');
      meshes.forEach((mesh, index) => {
        gui.equal(mesh.material.wireframe, mode === 'wireframe',
          mode + ' material on symmetry instance ' + index);
      });
    }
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
    const white = gui.control('#solver-white');
    const originalWhite = white.checked;
    gui.click('#solver-white');
    gui.equal(getComputedStyle(document.querySelector('#solver section')).backgroundColor,
      originalWhite ? 'rgb(17, 28, 41)' : 'rgb(255, 255, 255)', 'Solver presentation background');
    gui.click('#solver-white');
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

  ['Reusable transform gizmo moves geometry and rotates the cross-section plane', async (gui) => {
    const { id } = await gui.add('box');
    await gui.validMesh(id);
    const { scene } = gui.app;
    const gizmo = scene.modules.transformGizmo;
    assertRightDialogClearance(gui, 'Geometry dialog');
    gui.click('#editor-close');
    const transformButton = gui.control('#transform-gizmo-toggle');
    const transformButtonRect = transformButton.getBoundingClientRect();
    await gui.clickAt(transformButton, {
      x: transformButtonRect.left + transformButtonRect.width * 0.5,
      y: transformButtonRect.top + transformButtonRect.height * 0.5
    });
    await gui.wait(() => gizmo.isVisible(), 'geometry transform gizmo');
    gui.equal(document.body.dataset.editorOpen, 'true', 'Transform gizmo closed the geometry editor');
    gui.equal(document.body.dataset.activeEditorTab, 'xform',
      'Transform gizmo did not open the Transform tab');
    const handles = gizmo.getHandles();
    const canvas = gui.control('#viewport canvas');
    let leakedViewportRelease = 0;
    const recordViewportRelease = () => { leakedViewportRelease += 1; };
    canvas.addEventListener('pointerup', recordViewportRelease);
    const moveDirection = new Vector3(1, 0, 0).applyQuaternion(handles.quaternion);
    const moveFrom = projectScenePoint(gui,
      handles.position.clone().addScaledVector(moveDirection, handles.scale.x * 0.65));
    const moveTo = projectScenePoint(gui,
      handles.position.clone().addScaledVector(moveDirection, handles.scale.x * 0.65 + 1));
    await gui.drag(moveFrom, moveTo);
    gui.equal(leakedViewportRelease, 0, 'Gizmo release leaked into the 3D view');
    canvas.removeEventListener('pointerup', recordViewportRelease);
    await gui.wait(() => gui.app.geometry.getXform(id).xLoc > 0.2, 'geometry gizmo translation');
    gui.ok(gui.app.geometry.getXform(id).xLoc > 0.2, 'Geometry gizmo did not update x location');
    gizmo.sync();
    const geometryRotationBefore = { ...gui.app.geometry.getXform(id) };
    let previousGeometryRotationPoint;
    await gui.wait(() => {
      gizmo.sync();
      const ball = gizmo.getHandles().getObjectByName('rotate-x');
      const point = projectScenePoint(gui, ball.getWorldPosition(new Vector3()));
      const stable = previousGeometryRotationPoint && Math.hypot(point.x - previousGeometryRotationPoint.x,
        point.y - previousGeometryRotationPoint.y) < 0.5;
      previousGeometryRotationPoint = point;
      return stable;
    }, 'geometry transform gizmo settles');
    gui.ok(!gizmo.isDragging(), 'Geometry gizmo still had an active drag before rotation');
    const geometryRotateBall = gizmo.getHandles().getObjectByName('rotate-x');
    const geometryRotateFrom = projectScenePoint(gui, geometryRotateBall.getWorldPosition(new Vector3()));
    const geometryRotateTo = { x: geometryRotateFrom.x + 35, y: geometryRotateFrom.y + 20 };
    await gui.pointer('mouseDown', geometryRotateFrom, { button: 'left', clickCount: 1 });
    gui.ok(gizmo.isDragging(), 'Geometry rotation handle did not capture the pointer');
    await gui.pointer('mouseMove', geometryRotateTo, { modifiers: ['leftButtonDown'] });
    await gui.pointer('mouseUp', geometryRotateTo, { button: 'left', clickCount: 1 });
    const geometryRotationAfter = gui.app.geometry.getXform(id);
    gui.ok(Math.abs(geometryRotationAfter.xRot - geometryRotationBefore.xRot)
      + Math.abs(geometryRotationAfter.yRot - geometryRotationBefore.yRot)
      + Math.abs(geometryRotationAfter.zRot - geometryRotationBefore.zRot) > 0.1,
    'Geometry gizmo did not update rotation');

    gui.click('#cross-section-toggle');
    await gui.wait(() => scene.crossSection.getState().active && gizmo.isVisible(), 'section transform gizmo');
    assertRightDialogClearance(gui, 'Cross-section dialog');
    let previousRotationPoint;
    await gui.wait(() => {
      gizmo.sync();
      const ball = gizmo.getHandles().getObjectByName('rotate-x');
      const point = projectScenePoint(gui, ball.getWorldPosition(new Vector3()));
      const stable = previousRotationPoint && Math.hypot(point.x - previousRotationPoint.x,
        point.y - previousRotationPoint.y) < 0.5;
      previousRotationPoint = point;
      return stable;
    }, 'section transform gizmo settles');
    const sectionBefore = scene.crossSection.getState().rotation;
    const panelLeft = document.getElementById('cross-section-panel').getBoundingClientRect().left;
    const rotateBall = ['x', 'y', 'z'].map((axis) => gizmo.getHandles().getObjectByName('rotate-' + axis))
      .map((ball) => ({ ball, point: projectScenePoint(gui, ball.getWorldPosition(new Vector3())) }))
      .find(({ point }) => point.x < panelLeft - 8)?.ball;
    gui.ok(rotateBall, 'Section rotation handles are hidden behind the editor panel');
    const rotateFrom = projectScenePoint(gui, rotateBall.getWorldPosition(new Vector3()));
    const rotateTo = { x: rotateFrom.x + 35, y: rotateFrom.y + 20 };
    await gui.pointer('mouseDown', rotateFrom, { button: 'left', clickCount: 1 });
    gui.ok(gizmo.isDragging(), 'Section rotation handle did not capture the pointer');
    await gui.pointer('mouseMove', rotateTo, { modifiers: ['leftButtonDown'] });
    await gui.pointer('mouseUp', rotateTo, { button: 'left', clickCount: 1 });
    const sectionAfter = scene.crossSection.getState().rotation;
    gui.ok(Math.abs(sectionAfter.x - sectionBefore.x) + Math.abs(sectionAfter.y - sectionBefore.y)
      + Math.abs(sectionAfter.z - sectionBefore.z) > 0.1,
    'Section gizmo did not update rotation');
    gui.click('#cross-section-close');
    transformButton.click();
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
    const scrollbarColors = new Map();
    for(const theme of gui.options('#theme-select')) {
      gui.choose('#theme-select', theme);
      gui.equal(document.body.dataset.theme, theme, 'Applied theme');
      const scrollbarColor = getComputedStyle(document.body)
        .getPropertyValue('--color-scrollbar-thumb').trim();
      gui.ok(scrollbarColor.length > 0, 'Scrollbar color token exists for ' + theme + ' theme');
      scrollbarColors.set(theme, scrollbarColor);
    }
    gui.ok(scrollbarColors.get('dark') !== scrollbarColors.get('light'),
      'Scrollbar thumb colors differ between themes');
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
