/**
 * @file Verifies project and mesh file workflows through the visible I/O panel.
 * @license LGPL-3.0-or-later
 */

export const fileTests = [
  ['Complete snapshot API applies geometry, transform, material, mass, and project edits', async (gui) => {
    const { id } = await gui.add('box');
    const snapshot = gui.app.commands.getSnapshot();
    snapshot.exportScale = 0.25;
    snapshot.tree.root.children[0].label = 'API edited box';
    snapshot.geometries[id].box.design.length = 9;
    snapshot.geometries[id].xform.xLoc = 3;
    snapshot.geometries[id].appearance.material.name = 'API material';
    snapshot.geometries[id].appearance.material.diffuse.r = 0.25;
    snapshot.geometries[id].massProps.density = 2.5;
    snapshot.geometries[id].massProps.shell = false;
    gui.app.commands.applySnapshot(snapshot);

    const applied = gui.app.commands.getSnapshot();
    gui.closeTo(applied.exportScale, 0.25, 'API export scale');
    gui.equal(applied.tree.root.children[0].label, 'API edited box', 'API component label');
    gui.closeTo(applied.geometries[id].box.design.length, 9, 'API geometry parameter');
    gui.closeTo(applied.geometries[id].xform.xLoc, 3, 'API transform');
    gui.equal(applied.geometries[id].appearance.material.name, 'API material', 'API material');
    gui.closeTo(applied.geometries[id].massProps.density, 2.5, 'API density');
    await gui.mesh(id);
    const mesh = gui.app.scene.modules.visibility.getVisibleMeshes()
      .find((object) => object.userData.nodeId === id && !object.userData.symmetry);
    mesh.geometry.computeBoundingBox();
    mesh.updateMatrixWorld(true);
    const minimum = mesh.localToWorld(mesh.geometry.boundingBox.min.clone());
    const maximum = mesh.localToWorld(mesh.geometry.boundingBox.max.clone());
    gui.closeTo(minimum.x, 3, 'API transformed mesh minimum');
    gui.closeTo(maximum.x, 12, 'API transformed mesh maximum');
  }],

  ['Save a project and reopen it through the I/O panel', async (gui) => {
    const { id } = await gui.add('box');
    gui.tab('design');
    gui.enter('#design-box-length', 11);
    const original = await gui.mesh(id);
    original.computeBoundingBox();
    gui.closeTo(original.boundingBox.max.x, 11, 'Length in scene before saving');

    await gui.panel('io');
    gui.enter('#export-scale', 0.01);
    gui.click('#save-wvsp');
    const snapshot = JSON.parse(new TextDecoder().decode(await gui.artifact('wvsp')));
    gui.equal(snapshot.version, 1, 'Saved project version');
    gui.equal(snapshot.exportScale, 0.01, 'Saved output-units-per-model-unit scale');
    gui.equal(snapshot.tree.root.children[0].id, id, 'Saved geometry identity');
    gui.equal(snapshot.geometries[id].box.design.length, 11, 'Saved box length');

    await gui.clear();
    await gui.panel('io');
    gui.click('#load-wvsp');
    await gui.panel('geom');
    await gui.wait(() => gui.find(gui.row(id)), 'loaded model in the tree');
    gui.click(gui.row(id));
    gui.tab('design');
    gui.equal(Number(gui.find('#design-box-length').value), 11, 'Loaded length in the editor');
    const restored = await gui.mesh(id);
    restored.computeBoundingBox();
    gui.closeTo(restored.boundingBox.max.x, 11, 'Loaded length in the scene');
  }],

  ['Drop a project file to open it', async (gui) => {
    const { id } = await gui.add('box');
    gui.tab('design');
    gui.enter('#design-box-length', 13);
    const source = JSON.stringify(gui.app.commands.getSnapshot());
    await gui.add('ellipsoid');
    gui.equal(gui.children().length, 2, 'Geometry count before dropped project');

    const transfer = new DataTransfer();
    transfer.items.add(new File([source], 'dropped-project.wvsp', { type: 'application/json' }));
    const dragover = new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer
    });
    gui.ok(!document.dispatchEvent(dragover), 'Project dragover accepts the file');
    const drop = new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer: transfer
    });
    gui.ok(!document.dispatchEvent(drop), 'Project drop prevents browser navigation');

    await gui.wait(() => gui.children().length === 1 && gui.children()[0].id === id,
      'dropped project replaces the current model');
    gui.click(gui.row(id));
    gui.tab('design');
    gui.equal(Number(gui.find('#design-box-length').value), 13, 'Dropped project geometry value');
  }],

  ['Save and reopen a rocket-body design and profile', async (gui) => {
    const { id } = await gui.add('rocket-body');
    gui.tab('design');
    gui.choose('#rocket-nose-profile', 'ogive');
    gui.enter('#rocket-nose-length', 0.35);
    gui.tab('xsec');
    gui.enter('#rocket-station-index', 2);
    gui.enter('#rocket-station-radius', 1.6);
    gui.enter('#rocket-station-thickness', 0.2);
    gui.tab('design');
    gui.choose('#rocket-end-cap', 'open');
    const original = await gui.mesh(id);
    original.computeBoundingBox();
    const originalProfile = gui.app.geometry.getRocketBodyProfile(id);
    await gui.panel('io');
    gui.click('#save-wvsp');
    const snapshot = JSON.parse(new TextDecoder().decode(await gui.artifact('wvsp')));
    gui.equal(snapshot.geometries[id].rocketBody.design.noseProfile, 'ogive',
      'Saved rocket nose profile');
    gui.closeTo(snapshot.geometries[id].rocketBody.design.noseLengthFrac, 0.35,
      'Saved rocket nose length');
    gui.equal(snapshot.geometries[id].rocketBody.profile.endCap, 'open', 'Saved rocket aft end');
    gui.closeTo(snapshot.geometries[id].rocketBody.profile.stations[1].radius, 1.6,
      'Saved rocket aft station radius');

    await gui.clear();
    await gui.panel('io');
    gui.click('#load-wvsp');
    await gui.panel('geom');
    await gui.wait(() => gui.find(gui.row(id)), 'loaded rocket-body in the tree');
    gui.click(gui.row(id));
    gui.tab('design');
    gui.equal(gui.find('#rocket-nose-profile').value, 'ogive', 'Loaded rocket nose profile');
    gui.closeTo(Number(gui.find('#rocket-nose-length').value), 0.35, 'Loaded rocket nose length');
    gui.equal(gui.find('#rocket-end-cap').value, 'open', 'Loaded rocket aft end');
    const restoredProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.closeTo(restoredProfile.stations[1].radius, originalProfile.stations[1].radius,
      'Loaded rocket aft station radius');
    const restored = await gui.mesh(id);
    restored.computeBoundingBox();
    for(const axis of ['x', 'y', 'z']) {
      gui.closeTo(restored.boundingBox.min[axis], original.boundingBox.min[axis],
        'Loaded rocket minimum ' + axis);
      gui.closeTo(restored.boundingBox.max[axis], original.boundingBox.max[axis],
        'Loaded rocket maximum ' + axis);
    }
  }],

  ['Target mass persists density and the report uses output scale, components, and inertia', async (gui) => {
    const { id } = await gui.add('box');
    const scale = 0.01;
    const mass = 1.35;
    const assignment = gui.app.commands.setTargetMass(mass, { componentIds: [id] });
    gui.closeTo(assignment.densityMassPerModelUnitCubed, mass / (5 * 7 * 3),
      'Saved target-mass density', 1.0e-8);
    gui.equal(assignment.componentIds.join(','), id, 'Target-mass component identity');
    gui.closeTo(assignment.report.total.mass, mass, 'Saved target mass');
    gui.closeTo(gui.app.commands.getSnapshot().geometries[id].massProps.density,
      assignment.densityMassPerModelUnitCubed, 'Target-mass density in snapshot', 1.0e-8);
    const report = gui.app.commands.analyzeMassProperties({ scale, componentIds: [id] });
    gui.equal(report.schema, 'webvsp-physical-properties-1', 'Physical-property report schema');
    gui.closeTo(report.scaleOutputUnitsPerModelUnit, scale, 'Report scale');
    gui.closeTo(report.total.mass, mass, 'Report saved mass');
    gui.closeTo(report.total.volume, 5 * 7 * 3 * scale ** 3, 'Scaled box volume', 1.0e-8);
    gui.closeTo(report.total.centerOfMass[0], 2.5 * scale, 'Box center of mass X', 1.0e-8);
    gui.closeTo(report.total.centerOfMass[1], 0, 'Box center of mass Y', 1.0e-8);
    gui.closeTo(report.total.inertiaAtCenterOfMass.ixx,
      mass * ((7 * scale) ** 2 + (3 * scale) ** 2) / 12, 'Box Ixx', 1.0e-8);
    gui.equal(report.components.length, 1, 'Report component count');
    gui.equal(report.components[0].id, id, 'Report component identity');
    gui.equal(report.components[0].instances.length, 1, 'Report instance count');
    gui.ok(report.total.mesh.watertight, 'Report detects closed mesh');
  }],

  ['Buildability policy checks solid fit, clearance, and not-inside relationships', async (gui) => {
    const { id: containerId } = await gui.add('box');
    const { id: subjectId } = await gui.add('box');
    const snapshot = gui.app.commands.getSnapshot();
    // Clearances below are in model units, independent of previous I/O tests.
    snapshot.exportScale = 1;
    snapshot.geometries[subjectId].box.design.length = 1;
    snapshot.geometries[subjectId].box.design.breadth = 1;
    snapshot.geometries[subjectId].box.design.height = 1;
    snapshot.geometries[subjectId].xform.xLoc = 2;
    gui.app.commands.applySnapshot(snapshot);
    await gui.mesh(containerId);
    await gui.mesh(subjectId);

    const policy = (relation, clearance = 0) => ({
      schema: 'webvsp-buildability-policy-1',
      requirements: [{
        id: 'box-fit', relation, subject: subjectId, container: containerId,
        region: 'solid', clearance
      }]
    });
    const passing = gui.app.commands.checkBuildability(policy('inside', 0.9));
    gui.equal(passing.schema, 'webvsp-buildability-1', 'Buildability report schema');
    gui.ok(passing.summary.passed, 'Contained box with adequate clearance passes');
    gui.equal(passing.requirements[0].subjects[0].containers[0].insideRegion, true,
      'Solid containment evidence');
    gui.ok(!gui.app.commands.checkBuildability(policy('not-inside')).summary.passed,
      'Contained box fails not-inside');

    const tooTight = gui.app.commands.checkBuildability(policy('inside', 1.1));
    gui.ok(!tooTight.summary.passed, 'Insufficient box clearance fails');
    gui.ok(tooTight.requirements[0].subjects[0].containers[0].failures.includes('insufficient-clearance'),
      'Clearance failure evidence');

    const outside = gui.app.commands.getSnapshot();
    outside.geometries[subjectId].xform.xLoc = 10;
    gui.app.commands.applySnapshot(outside);
    await gui.mesh(subjectId);
    gui.ok(gui.app.commands.checkBuildability(policy('not-inside')).summary.passed,
      'Separated box passes not-inside');
  }],

  ['Buildability cavity region keeps a component inside a tube envelope and off its wall', async (gui) => {
    const { id: tubeId } = await gui.add('duct');
    const { id: subjectId } = await gui.add('box');
    const snapshot = gui.app.commands.getSnapshot();
    snapshot.exportScale = 1;
    snapshot.geometries[subjectId].box.design.length = 0.1;
    snapshot.geometries[subjectId].box.design.breadth = 0.1;
    snapshot.geometries[subjectId].box.design.height = 0.1;
    snapshot.geometries[subjectId].xform.xLoc = -0.05;
    gui.app.commands.applySnapshot(snapshot);
    await gui.mesh(tubeId);
    await gui.mesh(subjectId);

    const report = gui.app.commands.checkBuildability({
      schema: 'webvsp-buildability-policy-1',
      requirements: [{
        id: 'duct-cavity-fit',
        relation: 'inside',
        subject: subjectId,
        container: tubeId,
        region: 'cavity',
        clearance: 0.1
      }]
    });
    gui.ok(report.summary.passed, 'Component fits the duct cavity');
    const evidence = report.requirements[0].subjects[0].containers[0];
    gui.equal(evidence.insideRegion, true, 'Cavity containment evidence');
    gui.ok(!evidence.surfaceContact, 'Cavity fit does not touch the duct wall');
    gui.ok(evidence.clearance.passed, 'Cavity fit has the requested wall clearance');

    const touching = gui.app.commands.getSnapshot();
    touching.geometries[subjectId].xform.yLoc = 0.45;
    gui.app.commands.applySnapshot(touching);
    await gui.mesh(subjectId);
    gui.ok(!gui.app.commands.checkBuildability(report.policy).summary.passed,
      'Component intersecting the duct wall fails the cavity fit');
  }],

  ['Small cylinder clearance is independent of output units', async (gui) => {
    const { id: container } = await gui.add('box');
    gui.tab('design');
    for(const field of ['length', 'breadth', 'height']) {
      gui.enter('#design-box-' + field, 0.004);
    }
    const { id: subject } = await gui.add('cylinder');
    gui.tab('design');
    gui.enter('#design-cylinder-length', 0.002);
    gui.enter('#design-cylinder-diameter', 0.001);
    gui.tab('xform');
    gui.enter('#xform-xloc', 0.001);
    for(const scale of [1, 1e-8, 1000]) {
      for(const clearance of [0.0009, 0.0011]) {
        const report = gui.app.commands.checkBuildability({
          requirements: [{ id: 'pin', subject, container, relation: 'inside', clearance: clearance * scale }]
        }, { scale });
        gui.ok(report.components.every(({ instances }) => instances[0].mesh.watertight),
          'Closed parts at output scale ' + scale);
        gui.equal(report.summary.passed, clearance < 0.001, 'Pin clearance at output scale ' + scale);
      }
    }
  }],

  ...['stl', 'glb'].map((kind) => ['Export and import ' + kind.toUpperCase(), async (gui) => {
    const { id } = await gui.add('box');
    const box = await gui.mesh(id);
    const expectedTriangles = box.getIndex().count / 3;
    box.computeBoundingBox();
    const expectedBounds = box.boundingBox.clone();
    const exportScale = 0.01;
    expectedBounds.min.multiplyScalar(exportScale);
    expectedBounds.max.multiplyScalar(exportScale);

    await gui.panel('io');
    gui.enter('#export-scale', exportScale);
    gui.click('#export-' + kind);
    const binary = await gui.artifact(kind);
    const header = new DataView(binary.buffer, binary.byteOffset, binary.byteLength);
    if(kind === 'stl') {
      gui.equal(header.getUint32(80, true), expectedTriangles, 'STL triangle count');
      gui.equal(binary.byteLength, 84 + 50 * expectedTriangles, 'STL byte count');
    } else {
      gui.equal(header.getUint32(0, true), 0x46546c67, 'GLB signature');
      gui.equal(header.getUint32(4, true), 2, 'GLB specification version');
      gui.equal(header.getUint32(8, true), binary.byteLength, 'GLB byte count');
    }

    await gui.clear();
    await gui.panel('io');
    const input = '#import-' + kind;
    gui.upload('label[for="import-' + kind + '"]', input, new File([binary], 'round-trip.' + kind));
    const imported = await gui.wait(() => gui.children().find((node) => node.type === 'external'), 'imported ' + kind + ' component');
    gui.equal(imported.label, 'round-trip', 'Imported component name');
    const mesh = await gui.mesh(imported.id);
    gui.equal(mesh.getIndex().count / 3, expectedTriangles, 'Imported triangle count');
    mesh.computeBoundingBox();
    for(const axis of ['x', 'y', 'z']) {
      gui.closeTo(mesh.boundingBox.min[axis], expectedBounds.min[axis], 'Imported minimum ' + axis);
      gui.closeTo(mesh.boundingBox.max[axis], expectedBounds.max[axis], 'Imported maximum ' + axis);
    }
  }])
];
