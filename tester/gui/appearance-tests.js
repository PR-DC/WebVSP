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
  ['CoG shell equivalence, legacy mass per area and physical versus output scaling', async (gui) => {
    const { commands } = gui.app;
    const row = (id, scale = 1) => commands.analyzeMassProperties({ componentIds: [id], scale }).components[0];
    const match = (sheet, solid) => {
      gui.closeTo(sheet.mass, solid.mass, 'Matching material volume', 1e-7);
      const values = Object.values(solid.inertiaAtCenterOfMass);
      Object.values(sheet.inertiaAtCenterOfMass).forEach((v, i) => gui.closeTo(v, values[i], 'Matching inertia ' + i, 1e-6));
    };
    const disk = await gui.add('disk');
    gui.tab('design');
    gui.enter('#design-disk-diameter', 2);
    gui.tab('mass');
    gui.enter('#mass-thickness', 0.125);
    const cylinder = await gui.add('cylinder');
    gui.tab('design');
    gui.enter('#design-cylinder-diameter', 2);
    gui.enter('#design-cylinder-length', 0.125);
    match(row(disk.id), row(cylinder.id));
    const box = await gui.add('box');
    gui.tab('design');
    gui.enter('#design-box-length', 2);
    gui.enter('#design-box-breadth', 0.125);
    gui.enter('#design-box-height', 1);
    const { id } = await gui.add('plane');
    gui.tab('design');
    gui.enter('#design-plane-width', 2);
    gui.enter('#design-plane-height', 1);
    gui.tab('mass');
    gui.enter('#mass-thickness', 0.125);
    const first = row(id);
    match(first, row(box.id));
    gui.tab('xform');
    gui.enter('#xform-scale', 2);
    gui.closeTo(row(id).mass, first.mass * 8, 'Volume density scales as length cubed');
    gui.closeTo(row(id).inertiaAtCenterOfMass.ixx, first.inertiaAtCenterOfMass.ixx * 32, 'Physical scaling of inertia');
    gui.closeTo(row(id, 0.5).mass, first.mass * 8, 'Output conversion keeps mass fixed');
    gui.closeTo(row(id, 0.5).inertiaAtCenterOfMass.ixx, first.inertiaAtCenterOfMass.ixx * 8, 'Output conversion of inertia');
    gui.enter('#xform-zrot', 90);
    gui.closeTo(row(id).inertiaAtCenterOfMass.iyy, first.inertiaAtCenterOfMass.ixx * 32, 'Rotated tensor');
    gui.enter('#xform-yloc', 5);
    gui.click('#sym-xz');
    gui.closeTo(row(id).centerOfMass[1], 0, 'Mirror center');
    gui.closeTo(row(id).mass, first.mass * 16, 'Mirrored material');
    const old = commands.getSnapshot();
    const props = old.geometries[id].massProps;
    delete old.massSettings;
    delete props.construction;
    delete props.shellThickness;
    delete props.massSource;
    props.shell = true;
    props.massArea = 3;
    commands.applySnapshot(old);
    gui.closeTo(row(id).mass, 48, 'Legacy area rate persists across symmetry and scale');
    gui.ok(row(id).issues.includes('thickness'), 'Surface-only inertia remains partial');
    commands.setComponentMassSettings(id, { shellThickness: 0.1 });
    gui.ok(row(id).complete && row(id).mass === 48, 'Giving the old skin a gauge preserves mass');
    commands.setComponentMassSettings(id, { massSource: 'assigned', assignedMass: 8 });
    gui.closeTo(row(id).mass, 8, 'Assignment shared across mirrored copies');
  }],
  ['CoG finite plate, a separate load and CSV parallel-axis terms', async (gui) => {
    const { commands, scene } = gui.app;
    const { id } = await gui.add('plane');
    gui.tab('design');
    gui.enter('#design-plane-width', 2);
    gui.enter('#design-plane-height', 1);
    gui.tab('mass');
    const plate = () => commands.analyzeMassProperties({ componentIds: [id], scale: 1 }).components[0];
    gui.ok(!plate().complete && plate().centerOfMass === null, 'Zero default leaves unassigned skins unresolved');
    gui.click('#cog-toggle');
    try {
      gui.click('#cog-export');
      const partial = new TextDecoder().decode(await gui.artifact('csv'));
      gui.equal(partial.match(/PARTIAL/g)?.length, 2, 'Component and total both flagged');
      gui.click('#cog-issues button');
      gui.click('[data-panel="mass"] details.mass-details summary');
      for(const unit of ['model', 'cm', 'in', 'ft', 'mm', 'm']) gui.choose('#mass-length-unit', unit);
      for(const unit of ['model', 'g', 'lbm', 'kg']) gui.choose('#mass-mass-unit', unit);
      gui.enter('#mass-material', 'Al');
      gui.enter('#mass-project-density', 2700);
      gui.enter('#mass-project-thickness', 0.002);
      gui.equal(plate().mass, 0, 'A project preset never applies implicitly');
      gui.click('#mass-preset');
      gui.closeTo(plate().mass, 10.8, 'Density times area times thickness');
      gui.closeTo(plate().inertiaAtCenterOfMass.ixx, 0.9000036, 'Through-thickness term', 1e-9);
      gui.choose('#mass-length-unit', 'mm');
      gui.closeTo(plate().mass, 10.8e-9, 'Preset SI density conversion', 1e-16);
      gui.choose('#mass-length-unit', 'm');
      gui.click('#mass-preset');
      gui.enter('#mass-density', 2700);
      gui.enter('#mass-thickness', 0.002);
      for(const ref of ['outer', 'inner']) {
        gui.choose('#mass-reference', ref);
        const y = plate().centerOfMass[1];
        gui.closeTo(Math.abs(y), 0.001, 'Offset by half the gauge', 1e-9);
        gui.click('#mass-flip');
        gui.closeTo(plate().centerOfMass[1], -y, 'Flip local normal', 1e-9);
      }
      gui.choose('#mass-reference', 'mid');
      for(const axis of ['y', 'z', 'x']) gui.choose('#mass-taper', axis);
      gui.enter('#mass-end', 0.004);
      gui.closeTo(plate().mass, 16.2, 'Linearly varying gauge');
      gui.closeTo(plate().centerOfMass[0], 1 / 9, 'Tapered centroid');
      gui.choose('#mass-taper', 'none');
      gui.choose('#mass-source', 'assigned');
      gui.enter('#mass-assigned', 11);
      gui.closeTo(plate().mass, 11, 'Fixed distributed mass');
      gui.choose('#mass-source', 'density');
      gui.choose('#mass-construction', 'excluded');
      gui.equal(plate().mass, 0, 'Explicit exclusion');
      gui.choose('#mass-construction', 'solid');
      gui.ok(plate().issues.includes('closure'), 'Open sheet cannot be a filled solid');
      gui.choose('#mass-construction', 'auto');
      gui.click('#cog-load');
      gui.enter('#mass-point', 1.2);
      gui.enter('#mass-cg-x', 2);
      gui.enter('#mass-cg-y', 1);
      gui.enter('#mass-cg-z', 0.5);
      gui.enter('#mass-ixx', 1);
      gui.ok(!commands.analyzeMassProperties().total.complete, 'Nonphysical tensor flagged');
      gui.enter('#mass-ixx', 0);
      const snapshot = commands.getSnapshot();
      commands.applySnapshot(snapshot);
      scene.renderFrame();
      const report = commands.analyzeMassProperties({ scale: 1, includeHidden: true });
      gui.ok(report.total.complete, 'Complete after reload');
      gui.closeTo(report.total.mass, 12, 'Total mass');
      const expected = [2.2500036, 9.09, 9.0000036, -2.16, -1.08, -0.54];
      Object.values(report.total.inertiaAtCenterOfMass).forEach((v, i) => gui.closeTo(v, expected[i], 'Tensor ' + i, 1e-8));
      gui.closeTo(scene.modules.cog.overlay.children[0].position.x, 0.2, 'Transformed point and plate CoG');
      gui.click('#cog-export');
      const rows = new TextDecoder().decode(await gui.artifact('csv')).trim().split('\r\n').map((line) => line.split(','));
      gui.ok(rows.every((row) => row.length === 47), 'Stable CSV columns');
      gui.equal(rows[3][0], 'MODEL', 'Complete-model row');
      gui.equal(rows[0][23], 'at_model_cg_I_xx_kg_m2', 'Unit and reference');
      for(const [i, column] of [23, 24, 25, 32, 33, 34].entries()) {
        gui.closeTo(Number(rows[3][column]), expected[i], 'Combined CSV tensor ' + column, 1e-8);
      }
      gui.choose('#cog-scope', 'individual');
      for(const row of report.components) {
        gui.choose('#cog-component', row.id);
        gui.closeTo(Number(gui.find('#cog-results output').value), row.mass, 'Individual load or plate');
      }
      gui.choose('#cog-scope', 'selected');
      if(!gui.find('#cog-selection input[value="' + id + '"]').checked) {
        gui.click('#cog-selection input[value="' + id + '"]');
      }
      gui.enter('#cog-thickness', 0.003);
      gui.click('#cog-apply');
      gui.closeTo(plate().mass, 16.2, 'Bulk thickness');
      commands.undo();
      gui.closeTo(plate().mass, 10.8, 'Undo restores previous gauge');
      commands.redo();
      gui.closeTo(plate().mass, 16.2, 'Redo restores bulk thickness');
      scene.renderFrame();
      gui.click('#cog-comma');
      gui.click('#cog-export-selection');
      const selected = new TextDecoder().decode(await gui.artifact('csv'));
      gui.ok(selected.includes('SELECTION;') && selected.includes('16,2'), 'Selection CSV with decimal commas');
      gui.click('#cog-comma');
      gui.choose('#cog-scope', 'model');
    } finally {
      gui.click('#cog-close');
    }
  }],
  ['CoG wall material, blade-only area and independent wing control skins', async (gui) => {
    const { commands } = gui.app;
    const row = (id) => commands.analyzeMassProperties({ componentIds: [id], scale: 1 }).components[0];
    const rocket = await gui.add('rocket-body');
    const closed = row(rocket.id);
    gui.tab('design');
    gui.choose('#rocket-end-cap', 'open');
    const open = row(rocket.id);
    gui.ok(closed.enclosedVolume > closed.materialVolume, 'Rocket distinguishes envelope from wall material');
    gui.ok(closed.complete && open.complete && closed.mass > open.mass && open.mass > 0, 'Closed material volumes');
    const body = await gui.add('fuselage');
    gui.tab('design');
    gui.choose('#fuselage-surface-type', 'thin');
    gui.equal(row(body.id).mass, 0, 'Unset station thickness is never a solid');
    gui.tab('mass');
    gui.enter('#mass-stations', 0.01);
    gui.click('#mass-apply-stations');
    gui.ok(row(body.id).complete && row(body.id).mass > 0 && row(body.id).mass < 3, 'Use true wall volume');
    const prop = await gui.add('prop');
    gui.tab('mass');
    gui.enter('#mass-thickness', 0.02);
    const blades = row(prop.id);
    gui.tab('design');
    gui.choose('#prop-mode', 'both');
    gui.closeTo(row(prop.id).mass, blades.mass, 'Display disk excluded');
    gui.choose('#prop-mode', 'disk');
    gui.equal(row(prop.id).mass, 0, 'Proxy only');
    const wing = await gui.add('wing');
    gui.tab('plan');
    gui.click('#plan-solid');
    gui.tab('control');
    gui.click('#control-surface-add');
    gui.ok(row(wing.id).mesh.watertight, 'Solid wing and cut faces close independently');
    gui.tab('mass');
    gui.choose('#mass-construction', 'shell');
    gui.enter('#mass-thickness', 0.01);
    const uniform = row(wing.id);
    gui.tab('control');
    gui.enter('#control-thickness', 0.02);
    const heavier = row(wing.id);
    gui.ok(heavier.mass > uniform.mass && heavier.thickness === null, 'Moving surface skin override');
    gui.enter('#control-deflection', 25);
    gui.closeTo(row(wing.id).mass, heavier.mass, 'Deflection preserves mass', 1e-5);
    gui.ok(Math.abs(row(wing.id).centerOfMass[2] - heavier.centerOfMass[2]) > 1e-5, 'Deflected material follows its part');
    gui.enter('#control-thickness', 0);
    gui.tab('mass');
    gui.choose('#mass-taper', 'x');
    gui.enter('#mass-end', 0.03);
    const tapered = row(wing.id);
    gui.tab('control');
    gui.enter('#control-deflection', 0);
    gui.closeTo(row(wing.id).mass, tapered.mass, 'Tapered gauge moves with the flap', 1e-5);
  }],
  ['CoG toolbar shows individual, checked and complete model centers in both projections', async (gui) => {
    const { scene, commands } = gui.app;
    const markers = scene.modules.cog.overlay.children;
    const original = scene.controls.object.isPerspectiveCamera ? 'perspective' : 'orthographic';
    const checkCenter = (mass, x) => {
      scene.renderFrame();
      gui.equal(markers.length, 1, 'One combined marker');
      gui.closeTo(markers[0].position.x, x, 'Marker X');
      const values = [...document.querySelectorAll('#cog-results output')].map((output) => Number(output.value));
      gui.closeTo(values[0], mass, 'Displayed mass');
      gui.closeTo(values[1], x, 'Displayed X');
    };
    gui.click('#cog-toggle');
    try {
      gui.equal(markers.length, 0, 'Empty scene has no marker');
      const a = await gui.add('box');
      const b = await gui.add('box');
      gui.tab('xform');
      gui.enter('#xform-xloc', 10);
      gui.tab('mass');
      gui.enter('#mass-density', 3);
      checkCenter(420, 10);
      const c = await gui.add('box');
      gui.tab('xform');
      gui.enter('#xform-xloc', 30);
      gui.click(gui.row(c.id) + ' .tree-visibility');
      checkCenter(525, 14.5);
      gui.closeTo(commands.analyzeMassProperties({ scale: 1 }).total.mass, 420, 'Visible-only report');
      gui.click(gui.row(b.id));
      gui.choose('#cog-scope', 'selected');
      checkCenter(315, 12.5);
      const check = (id) => gui.click('#cog-selection input[value="' + CSS.escape(id) + '"]');
      check(a.id);
      checkCenter(420, 10);
      check(b.id);
      checkCenter(105, 2.5);
      check(a.id);
      gui.equal(markers.length, 0, 'Clearing the checklist does not show a whole-model marker');
      gui.choose('#cog-scope', 'individual');
      gui.choose('#cog-component', '');
      gui.equal(markers.length, 3, 'One center per component');
      for(const [index, component] of [a, b, c].entries()) {
        gui.choose('#cog-component', component.id);
        checkCenter([105, 315, 105][index], [2.5, 12.5, 32.5][index]);
      }
      gui.choose('#cog-scope', 'model');
      for(const mode of ['perspective', 'orthographic']) {
        commands.setCameraMode(mode);
        gui.click('#view-fit');
        checkCenter(525, 14.5);
        const camera = scene.controls.object;
        const marker = markers[0];
        const depth = camera.isPerspectiveCamera ? -marker.position.clone().applyMatrix4(camera.matrixWorldInverse).z : 1;
        const radius = marker.scale.x * camera.projectionMatrix.elements[5] * scene.renderer.domElement.clientHeight / (2 * depth);
        gui.closeTo(radius, 7, mode + ' marker radius in CSS pixels');
        gui.closeTo(marker.quaternion.angleTo(camera.quaternion), 0, 'Marker faces the camera');
      }
      gui.click('#cog-close');
      gui.equal(markers.length, 0, 'Close removes all annotations');
      gui.equal(gui.find('#cog-toggle').getAttribute('aria-pressed'), 'false', 'Toggle is released');
    } finally {
      if(gui.find('#cog-panel')) gui.click('#cog-close');
      commands.setCameraMode(original);
      gui.click('#view-reset');
    }
  }],

  ['CoG follows shell density, symmetry and a single transformed point mass', async (gui) => {
    const { scene, commands } = gui.app;
    const { id } = await gui.add('box');
    gui.tab('xform');
    gui.enter('#xform-yloc', 4);
    gui.click('#sym-xz');
    gui.tab('mass');
    gui.click('#cog-toggle');
    try {
      gui.choose('#cog-scope', 'model');
      const markers = scene.modules.cog.overlay.children;
      gui.closeTo(markers[0].position.y, 0, 'Symmetric distributed mass');
      gui.enter('#mass-density', 0);
      scene.renderFrame();
      gui.equal(markers.length, 0, 'Zero mass has no defined center');
      gui.enter('#mass-point', 2);
      gui.enter('#mass-cg-x', 1);
      gui.tab('xform');
      gui.enter('#xform-zrot', 90);
      scene.renderFrame();
      gui.closeTo(markers[0].position.y, 5, 'Point follows component rotation and translation');
      gui.tab('mass');
      gui.choose('#mass-construction', 'shell');
      gui.choose('#mass-source', 'area');
      gui.enter('#mass-area', 0.5);
      scene.renderFrame();
      const mass = 2 * (5 * 7 + 5 * 3 + 7 * 3) + 2;
      gui.closeTo(markers[0].position.y, 10 / mass, 'Shell and single point center');
      const report = commands.analyzeMassProperties({ componentIds: [id], scale: 0.01 });
      gui.closeTo(report.total.mass, mass, 'Symmetry does not duplicate the point');
      gui.closeTo(report.total.centerOfMass[1], 0.1 / mass, 'Scaled analysis agrees with marker');
      gui.closeTo(Number(gui.find('#mass-output').value), mass, 'Mass tab agrees with marker');
      await gui.clear();
      scene.renderFrame();
      gui.equal(markers.length, 0, 'Deleting the component clears the display');
    } finally {
      gui.click('#cog-toggle');
    }
  }],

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
