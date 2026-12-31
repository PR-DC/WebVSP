/**
 * @file Verifies propeller section editing, modeling controls, and blade curves.
 * @license LGPL-3.0-or-later
 */
import { exerciseCurveCanvas } from './curve-tests.js';

export const propellerTests = [
  ['Prop import reads OpenVSP sections, supports review and restores the complete edit in one undo', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    gui.enter('#design-thickness', 0.003);
    gui.tab('mass');
    gui.enter('#mass-density', 1250);
    gui.tab('design');
    gui.enter('#prop-rotate', 11);
    const state = () => gui.app.commands.getSnapshot().geometries[id];
    const before = state();
    const initial = (await gui.validMesh(id)).getAttribute('position').array.slice();
    const input = [
      '...BEM Propeller...', 'Num_Sections: 2', 'Num_Blade: 4', 'Diameter: 2.25',
      'Beta 3/4 (deg): 13', 'Feather (deg): 3', 'Pre_Cone (deg): 2', 'Center: 5, 6, 7', 'Normal: -1, 0, 0',
      'Radius/R, Chord/R, Twist (deg), Rake/R, Skew/R, Sweep, t/c, CLi, Axial, Tangential',
      '0.25, .22, 20, .02, .01, 2, .14, .4, .03, .05', '1, .08, 5, .01, .03, 4, .1, .2, .02, .01',
      'Section 0 X, Y', '1, 0', '.5, .08', '0, 0', '.5, -.06', '1, 0',
      'Section 1 X, Y', '1, 0', '.5, 5e-2', '0, 0', '.5, -.05', '1, 0'
    ].join('\r\n');
    const choose = async (source) => {
      gui.upload('#prop-import-open', '#prop-import-file', new File([source], 'rotor.bem'));
      await gui.wait(() => document.querySelector('#prop-import').open, 'BEM preview');
    };
    gui.upload('#prop-import-open', '#prop-import-file', new File([input.replace('1, .08, 5', '0.25, .08, 5')], 'rotor.bem'));
    await gui.wait(() => gui.find('#prop-import-open')?.getAttribute('aria-invalid') === 'true', 'Invalid BEM marked');
    gui.notifications.expect('propImport.title', 'propImport.stations');
    gui.assertHidden('#prop-import-apply');
    await choose(input);
    gui.equal(gui.control('#prop-import-diameter').valueAsNumber, 2.25, 'Model-unit BEM diameter');
    gui.equal(gui.control('#prop-import-blades').valueAsNumber, 4, 'BEM blade count');
    gui.click('#prop-import-cancel');
    gui.equal(JSON.stringify(state()), JSON.stringify(before), 'Invalid and cancelled imports preserve the propeller');
    await choose(input);
    gui.enter('#prop-import-diameter', 3.5);
    gui.enter('#prop-import-blades', 2);
    gui.click('#prop-import-apply');
    const saved = state();
    const { design, curves, sections } = saved.prop;
    gui.equal(design.diameter, 3.5, 'Rescaled diameter');
    gui.equal(design.numBlades, 2, 'Overridden blade count');
    gui.equal(design.rotate, 11, 'Existing clocking');
    gui.equal(design.precone, 2, 'Precone');
    gui.closeTo(design.beta34, 13, 'Feather applied once');
    gui.equal(design.feather, 3, 'BEM collective');
    gui.equal(JSON.stringify(saved.xform), JSON.stringify(before.xform), 'Target placement');
    gui.equal(saved.massProps.density, 1250, 'Target density');
    gui.equal(saved.massProps.shellThickness, 0.003, 'Target skin thickness');
    gui.ok(saved.massProps.area !== before.massProps.area && saved.massProps.mass > 0 &&
      saved.massProps.mass !== before.massProps.mass, 'Recalculated blade area and mass');
    gui.equal(sections.sections.length, 2, 'BEM sections');
    gui.equal(sections.sections[1].airfoil.filePoints[1].z, 0.05, 'Embedded airfoil');
    for(const [key, value] of Object.entries({
      chord: .22, twist: 20, rake: .02, skew: .01, sweep: 2, thickness: .14, cli: .4, axial: .03, tangential: .05
    })) {
      gui.equal(curves[key].points[0].value, value, key + ' source ordinate');
    }
    const mesh = (await gui.validMesh(id)).getAttribute('position').array;
    gui.ok(mesh.length !== initial.length || mesh.some((v, i) => v !== initial[i]), 'Imported blade mesh changed');
    gui.app.commands.undo();
    gui.equal(JSON.stringify(state().prop), JSON.stringify(before.prop), 'Single undo restores the previous blades');
    gui.app.commands.redo();
    gui.equal(JSON.stringify(state().prop), JSON.stringify(saved.prop), 'Redo restores the imported profiles');
    await gui.validMesh(id);
  }],

  ['Prop import resolves QBlade profiles, local axes and source diameter', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    const blade = [
      'HAWT ROTORTYPE - horizontal', '3 NUMBLADES - count',
      'POS [m] CHORD [m] TWIST [deg] OFFSET_X [m] OFFSET_Y [m] TAXIS [-] POLAR_FILE',
      '0.1 .1 30 0 0 .5 root.plr', '0.5 .05 15 .01 -.02 .25 profiles/tip.plr'
    ];
    gui.upload('#prop-import-open', '#prop-import-file', new File([blade.join('\n')], 'blade.bld'));
    await gui.wait(() => document.querySelector('#prop-import').open, 'Standalone QBlade preview');
    gui.ok(gui.control('#prop-import-source').title.includes('10%'), 'Reports assumed thickness');
    gui.click('#prop-import-cancel');
    gui.upload('#prop-import-open', '#prop-import-file', [
      new File(['20 THICKNESS'], 'root.plr'),
      new File([blade.join('\n')], 'blade.bld'),
      new File(['FoilA FOILNAME\n14 THICKNESS'], 'tip.plr'),
      new File(['FoilA\n1 0\n.6 .09\n0 0\n.6 -.05\n1 0'], 'FoilA.afl')
    ]);
    await gui.wait(() => document.querySelector('#prop-import').open, 'QBlade preview');
    gui.equal(gui.control('#prop-import-diameter').valueAsNumber, 1, 'QBlade source diameter');
    gui.ok(gui.control('#prop-import-source').title.includes('1/2'), 'Reports missing profile');
    gui.click('#prop-import-apply');
    const snapshot = gui.app.commands.getSnapshot();
    gui.app.commands.applySnapshot(snapshot);
    const { design, sections, curves } = gui.app.commands.getSnapshot().geometries[id].prop;
    gui.equal(design.numBlades, 3, 'QBlade count');
    gui.equal(design.feather, 0, 'No default collective');
    gui.equal(sections.sections[0].radiusFrac, 0.2, 'QBlade root cutout');
    gui.equal(sections.sections[1].airfoil.fileName, 'FoilA.afl', 'Polar links to local coordinates');
    gui.closeTo(curves.thickness.points[0].value, 0.2, 'Polar thickness percent');
    gui.closeTo(curves.thickness.points[1].value, 0.14, 'Profile thickness ratio');
    gui.closeTo(curves.tangential.points[1].value, 0.02, 'In-plane offset');
    gui.closeTo(curves.axial.points[1].value, -0.04, 'Out-of-plane offset');
    gui.closeTo(curves.skew.points[1].value, 0.025, 'Chordwise axis correction');
    await gui.validMesh(id);
  }],

  ['Prop import uses the APC twist, leading edge offsets and hub boundary', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    const data = [
      'STATION CHORD PITCH PITCH PITCH SWEEP(Y) RAKE(Z) THICKNESS TWIST MAX-THICK',
      '(IN) (IN) (QUOTED) (LE-TE) (PRATHER) (IN) (IN) RATIO (DEG) (IN)',
      '0 .8 5 4 3 .4 0 .3 0 .24', '1 .6 5 4 3 .3 .12 .2 28 .12', '5 .2 5 4 3 -.1 -.08 .1 9 .02',
      'RADIUS: 5.00', 'HUBRAD: 0.50', 'BLADES: 2', 'TOTAL WEIGHT (Kg) = 0.04'
    ];
    gui.upload('#prop-import-open', '#prop-import-file', new File([data.join('\n')], 'example.PE0'));
    await gui.wait(() => document.querySelector('#prop-import').open, 'APC preview');
    gui.click('#prop-import-apply');
    const { design, curves } = gui.app.commands.getSnapshot().geometries[id].prop;
    gui.equal(design.diameter, 10, 'APC source diameter');
    gui.equal(design.numBlades, 2, 'APC blade count');
    gui.equal(design.construct, 0, 'Leading edge reference');
    gui.closeTo(curves.chord.points[0].r, 0.1, 'Hub boundary');
    gui.closeTo(curves.chord.points[0].value, 0.14, 'Interpolated chord/R');
    gui.equal(curves.twist.points[1].value, 28, 'Twist column');
    gui.equal(curves.thickness.points[1].value, 0.2, 'Thickness ratio');
    gui.closeTo(curves.tangential.points[1].value, -0.06, 'Sweep displacement');
    gui.closeTo(curves.axial.points[1].value, -0.024, 'Rake displacement');
    await gui.validMesh(id);
  }],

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
