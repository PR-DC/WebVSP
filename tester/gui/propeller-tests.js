/**
 * @file Verifies propeller section editing, modeling controls, and blade curves.
 * @license LGPL-3.0-or-later
 */
import { exerciseCurveCanvas } from './curve-tests.js';

export const propellerTests = [
  ['Propeller design, pitch and fold controls modify the real blades', async (gui) => {
    const { id } = await gui.add('prop');
    const initial = (await gui.validMesh(id)).getAttribute('position').array.slice();
    const design = () => gui.app.geometry.getPropDesignParams(id);
    const fold = () => gui.app.geometry.getPropMoreParams(id);
    gui.tab('design');
    for(const [idSuffix, key] of [['cylindrical', 'cylindricalSections'], ['reverse', 'reverse']]) {
      const before = design()[key];
      gui.click('#prop-' + idSuffix);
      gui.equal(design()[key], !before, key);
    }
    for(const [field, key] of [
      ['rotate', 'rotate'], ['precone', 'precone'], ['construct', 'construct'],
      ['feather-axis', 'featherAxis'], ['feather-offset', 'featherOffset'], ['af-limit', 'afLimit']
    ]) {
      await gui.varyPair('#prop-' + field, () => design()[key]);
    }
    for(const useBeta of [true, false]) {
      if(design().useBeta34 !== useBeta) {
        gui.click('#prop-use-beta34');
      }
      gui.equal(design().useBeta34, useBeta, 'Pitch control mode');
      gui.assertDisabled(useBeta ? '#prop-feather' : '#prop-beta34');
      const [field, key] = useBeta ? ['beta34', 'beta34'] : ['feather', 'feather'];
      await gui.editPair('#prop-' + field, 18, 24, () => design()[key]);
    }
    gui.tab('more');
    for(const [field, key, typed, slid] of [
      ['angle', 'foldAngle', 20, 30], ['radial', 'radFoldAxis', 0.2, 0.3],
      ['axial', 'axialFoldAxis', 0.1, 0.2], ['offset', 'offsetFoldAxis', 0.1, 0.15],
      ['azimuth', 'azimuthFoldDir', 15, 20], ['elevation', 'elevationFoldDir', 10, 15]
    ]) {
      await gui.editPair('#prop-fold-' + field, typed, slid, () => fold()[key]);
    }
    const final = (await gui.validMesh(id)).getAttribute('position').array;
    gui.ok(final.length !== initial.length || final.some((value, i) => value !== initial[i]),
      'Propeller modeling changes left the rendered blades unchanged');
  }],

  ['Propeller cross-section and transform controls edit the selected station', async (gui) => {
    const { id } = await gui.add('prop');
    const state = () => gui.app.geometry.getPropSectionState(id);
    const active = () => state().sections[state().activeIndex];
    gui.tab('xsec');
    await gui.editPair('#propsec-index', 3, 2, () => state().activeIndex + 1);
    gui.choose('#propsec-airfoil-type', 'ellipse');
    gui.assertHidden('#propsec-airfoil-thickness');
    gui.assertHidden('#propsec-airfoil-thickness-range');
    gui.enter('#propsec-name', 'Mid-blade station');
    gui.equal(active().name, 'Mid-blade station', 'Station name');
    await gui.editPair('#propsec-radius', 0.45, 0.55, () => active().radiusFrac);
    await gui.editPair('#propsec-utess', 9, 13, () => active().sectUTess);
    const original = state().sections.length;
    gui.click('#propsec-copy');
    gui.equal(state().clipboard.name, 'Mid-blade station', 'Copied station');
    gui.click('#propsec-insert');
    gui.equal(state().sections.length, original + 1, 'Inserted propeller station count');
    const inserted = active().id;
    gui.click('#propsec-paste');
    gui.ok(active().id !== inserted, 'Pasting replaced the station with a new identity');
    gui.equal(active().radiusFrac, state().clipboard.radiusFrac, 'Pasted station radius');
    gui.click('#propsec-cut');
    gui.equal(state().sections.length, original, 'Cut propeller station count');

    gui.tab('modify');
    for(const [field, key, typed, slid] of [
      ['delta-x', 'deltaX', 0.1, 0.2], ['delta-y', 'deltaY', -0.1, -0.2],
      ['theta', 'theta', 5, 10], ['scale', 'scale', 1.15, 1.3],
      ['shift-le', 'shiftLE', 0.15, 0.25]
    ]) {
      await gui.editPair('#propsec-' + field, typed, slid, () => active().transform[key]);
    }
    await gui.validMesh(id);
  }],

  ['Propeller blade curve types, knot editing, approximation and reset', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('blade');
    const curves = () => gui.app.geometry.getPropCurves(id);
    for(const key of gui.options('#prop-curve-select')) {
      gui.choose('#prop-curve-select', key);
      for(const type of gui.options('#prop-curve-type')) {
        gui.choose('#prop-curve-type', type);
        gui.equal(curves()[key].type, type, key + ' curve type');
      }
    }
    gui.choose('#prop-curve-select', 'chord');
    gui.choose('#prop-curve-type', 'linear');
    const editor = '#prop-curve-editor';
    const panel = editor + ' + .curve-editor-points';
    const count = curves().chord.points.length;
    gui.click(panel + ' .prop-curve-add button');
    gui.equal(curves().chord.points.length, count + 1, 'Added chord knot count');
    const row = panel + ' .prop-curve-row:nth-child(3)';
    const points = curves().chord.points;
    const radius = Number(((points[0].r + points[1].r) / 2).toFixed(6));
    gui.enter(row + ' input:nth-of-type(1)', radius);
    gui.closeTo(curves().chord.points[1].r, radius, 'Updated knot radius');
    gui.enter(row + ' input:nth-of-type(2)', 0.14);
    gui.closeTo(curves().chord.points[1].value, 0.14, 'Updated knot ordinate');
    gui.click(row + ' .curve-remove-button');
    gui.equal(curves().chord.points.length, count, 'Removed chord knot count');
    await exerciseCurveCanvas(gui, editor, () => curves().chord.points, 'propeller blade');
    gui.click('#prop-curve-approx');
    gui.ok(Object.values(curves()).every(({ type }) => type === 'approx_cedit'), 'Approximation converted every blade curve');
    gui.click('#prop-curve-reset-thick');
    gui.equal(curves().thickness.type, 'pchip', 'Reset thickness interpolation');
    gui.equal(curves().thickness.points.length, gui.app.geometry.getPropSectionState(id).sections.length,
      'Reset thickness anchors match the propeller sections');
    await gui.validMesh(id);
  }]
];
