/**
 * @file Verifies project and mesh file workflows through the visible I/O panel.
 * @license LGPL-3.0-or-later
 */

export const fileTests = [
  ['Save a project and reopen it through the I/O panel', async (gui) => {
    const { id } = await gui.add('box');
    gui.tab('design');
    gui.enter('#design-box-length', 11);
    const original = await gui.mesh(id);
    original.computeBoundingBox();
    gui.closeTo(original.boundingBox.max.x, 11, 'Length in scene before saving');

    await gui.panel('io');
    gui.click('#save-wvsp');
    const snapshot = JSON.parse(new TextDecoder().decode(await gui.artifact('wvsp')));
    gui.equal(snapshot.version, 1, 'Saved project version');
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

  ...['stl', 'glb'].map((kind) => ['Export and import ' + kind.toUpperCase(), async (gui) => {
    const { id } = await gui.add('box');
    const box = await gui.mesh(id);
    const expectedTriangles = box.getIndex().count / 3;
    box.computeBoundingBox();
    const expectedBounds = box.boundingBox.clone();

    await gui.panel('io');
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
