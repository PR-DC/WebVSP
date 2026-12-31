/**
 * @file Exercises construction history through the actual editor and WASM kernels.
 * @license LGPL-3.0-or-later
 */

export const booleanTests = [
  ['Boolean errors name the failed operation and clear on correction', async (gui) => {
    const a = await gui.add('box');
    await gui.add('box');
    gui.click('#boolean-open');
    gui.click('#boolean-tool');
    gui.click(gui.row(a.id));
    gui.click('#boolean-apply');
    gui.notifications.expect('boolean.failed', 'boolean.removedAll');
    gui.equal(gui.control('#notifications-list .notification:first-child strong').textContent, 'Subtract failed', 'Failed operation named');
    gui.ok(gui.control('#notifications-list .notification:first-child span').textContent.includes('entire target'), 'Empty subtraction explained');
    gui.ok(!gui.control('#notifications-panel').closest('dialog'), 'Error is outside the editor');
    gui.equal(gui.children().length, 2, 'Rejected operation keeps both boxes');
    gui.choose('#boolean-kind', 'intersect');
    gui.ok(!gui.find('#notifications-panel'), 'Changing the operation clears the warning');
    gui.click('#boolean-apply');
    const inner = gui.children()[0];
    const outer = await gui.add('sphere');
    gui.click('#boolean-open');
    gui.choose('#boolean-kind', 'union');
    gui.click('#boolean-tool');
    gui.click(gui.row(inner.id));
    gui.click('#boolean-apply');
    gui.equal(gui.children()[0].children[0].id, outer.id, 'Intersection is a nested operand');
    gui.click(gui.row(a.id));
    gui.tab('xform');
    gui.enter('#xform-xloc', 20);
    gui.notifications.expect('boolean.failed', 'boolean.noOverlap');
    gui.equal(gui.app.geometry.booleans.errors.size, 2, 'Both dependent operations are invalid');
    gui.equal(gui.control('#notifications-list .notification:first-child strong').textContent, inner.label + ' failed', 'Only the cause is reported');
    gui.ok(gui.control('#notifications-list .notification:first-child span').textContent.includes('overlap'), 'Explains how to recover');
    gui.click('#notifications-close');
    gui.enter('#xform-xloc', 21);
    gui.ok(!gui.find('#notifications-panel'), 'The same failure stays dismissed during edits');
    gui.enter('#xform-xloc', 0);
    gui.enter('#xform-xloc', 20);
    gui.notifications.expect('boolean.failed', 'boolean.noOverlap');
    gui.ok(gui.find('#notifications-panel'), 'Reports a new failure after recovery');
    gui.enter('#xform-xloc', 0);
    gui.ok(!gui.find('#notifications-panel') && !gui.app.geometry.booleans.errors.size, 'Recovery clears the error');
  }],

  ['Boolean fields pick from the viewport and tree without changing the editor', async (gui) => {
    const { scene, state } = gui.app;
    const target = await gui.add('box');
    const tool = await gui.add('box');
    gui.tab('xform');
    gui.enter('#xform-yloc', 12);
    gui.click('#view-fit');
    scene.renderFrame();
    gui.click('#boolean-open');
    gui.click('#boolean-target');
    gui.click('#boolean-close');
    gui.ok(!scene.modules.selection.hasOperands(), 'Closing during a pick removes highlights');
    gui.click('#boolean-open');
    gui.choose('#boolean-kind', 'union');
    gui.click('#boolean-target');
    const mesh = scene.getGeometryRender(target.id).mesh;
    mesh.geometry.computeBoundingBox();
    const point = mesh.geometry.boundingBox.getCenter(mesh.position.clone());
    point.applyMatrix4(mesh.matrixWorld).project(scene.controls.object);
    const rect = scene.renderer.domElement.getBoundingClientRect();
    scene.pickNodeId({
      clientX: rect.left + (1 + point.x) * rect.width / 2,
      clientY: rect.top + (1 - point.y) * rect.height / 2
    });
    gui.equal(gui.control('#boolean-target').dataset.id, target.id, 'Ray selects the target');
    gui.click('#boolean-tool');
    gui.click(gui.row(tool.id));
    gui.equal(gui.control('#boolean-tool').value, tool.label, 'Tree selects the tool');
    gui.equal(state.activeGeometryId, tool.id, 'Component selection is unchanged');
    gui.choose('#boolean-kind', 'cap');
    gui.ok(!gui.find('#boolean-tool') && !gui.control(gui.row(tool.id)).dataset.operand, 'Unary operation hides the tool');
    gui.choose('#boolean-kind', 'subtract');
    gui.equal(gui.control(gui.row(tool.id)).dataset.operand, 'tool', 'Returning to a two-input operation restores the tool');
    gui.click('#boolean-cancel');
    gui.ok(gui.find('#xform-yloc') && !scene.modules.selection.hasOperands(), 'Cancel restores the previous editor');
    gui.ok(!gui.find('.tree-item[data-operand]'), 'Cancel clears tree highlights');
    for(const field of document.querySelectorAll('#boolean-target, #boolean-tool')) {
      gui.ok(!field.value && !field.dataset.id && field.dataset.i18nTitle === 'boolean.pickHint', 'Cancel releases picker labels');
    }
  }],

  ['Boolean solids update mass, source faces, export and nested history', async (gui) => {
    const { commands } = gui.app;
    const a = await gui.add('box');
    const b = await gui.add('box');
    gui.tab('xform');
    gui.enter('#xform-xloc', 2);
    gui.click('#boolean-open');
    gui.equal(gui.control('#boolean-target').value, b.label, 'Starts with the active component');
    gui.ok(gui.find('#boolean-apply').disabled, 'Tool must be picked explicitly');
    gui.click('#boolean-target');
    gui.click(gui.row(a.id));
    gui.click('#boolean-tool');
    gui.click(gui.row(a.id));
    gui.notifications.expect('boolean.failed', 'boolean.inputs');
    gui.ok(gui.find('#boolean-apply').disabled, 'Cannot use the same input twice');
    gui.ok(gui.control('#notifications-list .notification:first-child span').textContent.includes('distinct'), 'Explains the rejected pick');
    gui.click(gui.row(b.id));
    gui.ok(!gui.find('#notifications-panel'), 'Valid pick clears the message');
    gui.equal(gui.app.state.activeGeometryId, b.id, 'Picking does not open a component editor');
    gui.equal(gui.control(gui.row(a.id)).dataset.operand, 'target', 'Tree shows the target');
    gui.equal(gui.control(gui.row(b.id)).dataset.operand, 'tool', 'Tree shows the tool');
    gui.ok(gui.app.scene.modules.selection.hasOperands(), 'Viewport highlights are active');
    gui.choose('#boolean-kind', 'subtract');
    gui.ok(!gui.control('#boolean-dialog').querySelector('#boolean-density'), 'No mass controls in the operation dialog');
    gui.click('#boolean-apply');
    gui.enter('#boolean-density', 2.5);
    gui.ok(!gui.app.scene.modules.selection.hasOperands(), 'Apply clears the viewport highlights');
    const report = () => commands.analyzeMassProperties({ scale: 1, includeHidden: true });
    const result = gui.children()[0];
    gui.equal(result.type, 'boolean', 'Result in browser');
    gui.equal(result.label, 'Subtract 1', 'Operation-specific default name');
    gui.ok(!gui.control(gui.row(result.id)).querySelector('.boolean-status'), 'No duplicate operation badge');
    gui.equal(result.children.length, 2, 'Construction order');
    const shape = await gui.validMesh(result.id);
    const ids = new Set();
    for(let i = 0; i < shape.index.count / 3; i += 1) {
      ids.add(commands.getFaceSource(result.id, i)?.id);
    }
    gui.ok(ids.has(a.id) && ids.has(b.id), 'Cut and remaining faces identify original components');
    gui.equal(report().components.length, 1, 'Sources excluded even when including hidden components');
    gui.closeTo(report().total.volume, 42, 'Difference volume');
    gui.closeTo(report().total.mass, 105, 'Design density applies only to the result');
    gui.equal(commands.getComponentMassSettings(a.id).density, 1, 'Target keeps its original material');
    gui.equal(commands.getComponentMassSettings(b.id).density, 1, 'Tool keeps its original material');
    const moment = report().total.inertiaAtCenterOfMass.ixx;
    gui.tab('mass');
    gui.equal(gui.control('#mass-density').valueAsNumber, 2.5, 'Mass tab shares the override');
    gui.enter('#mass-density', 5);
    gui.closeTo(report().total.inertiaAtCenterOfMass.ixx, 2 * moment, 'Inertia follows density');
    gui.closeTo(report().total.centerOfMass[0], 1, 'Difference center');
    gui.equal(gui.app.scene.buildExportGroup().children.length, 1, 'Only result exported');
    gui.tab('design');
    gui.ok(!document.querySelector('#boolean-suppress'), 'No suppress checkbox');
    for(const [op, volume] of [['intersect', 63], ['union', 147]]) {
      gui.equal(gui.control('#boolean-density').valueAsNumber, 5, 'Design remembers the Mass tab density');
      gui.click('#boolean-edit');
      gui.choose('#boolean-kind', op);
      gui.click('#boolean-apply');
      gui.closeTo(report().total.volume, volume, op + ' volume');
      gui.equal(gui.children()[0].label, op === 'union' ? 'Union 1' : 'Intersect 1', 'Default follows the operation');
    }
    gui.click(gui.row(b.id));
    gui.tab('xform');
    gui.enter('#xform-xloc', 3);
    gui.closeTo(report().total.volume, 168, 'Regenerated after moving operand');
    const c = await gui.add('cylinder');
    gui.tab('design');
    gui.enter('#design-cylinder-diameter', 1);
    gui.click(gui.row(result.id));
    gui.click('#boolean-open');
    gui.click('#boolean-target');
    gui.click(gui.row(c.id));
    gui.click('#boolean-tool');
    gui.click(gui.row(result.id));
    gui.click('#boolean-target');
    gui.click(gui.row(result.id));
    gui.equal(gui.control('#boolean-tool').dataset.id, c.id, 'Reversing a pair keeps both operands');
    gui.click('#boolean-apply');
    gui.equal(gui.control('#boolean-density').valueAsNumber, 5, 'New operation starts at target density');
    gui.enter('#boolean-density', 3);
    const outer = gui.children()[0];
    gui.equal(outer.children[0].id, result.id, 'Nested target');
    gui.equal(outer.children[1].id, c.id, 'Nested tool');
    const snapshot = commands.getSnapshot();
    const volume = report().total.volume;
    gui.ok(volume > 164 && volume < 165 && report().total.mesh.watertight, 'Nested through bore');
    gui.ok(!snapshot.geometries[outer.id].external, 'Recipe saved without baked geometry');
    commands.undo();
    gui.equal(commands.getComponentMassSettings(outer.id).density, 5, 'Undo the density override independently');
    commands.undo();
    gui.equal(gui.children().length, 2, 'Undo restores both sources');
    commands.redo();
    commands.redo();
    gui.closeTo(report().total.volume, volume, 'Redo re-evaluates recipes');
    commands.applySnapshot(snapshot);
    gui.closeTo(report().total.volume, volume, 'Reload preserves construction');
    gui.closeTo(report().total.mass, volume * 3, 'Reload preserves outer density');
    gui.click(gui.row(result.id));
    gui.tab('design');
    gui.enter('#boolean-density', 0);
    gui.equal(commands.getComponentMassSettings(result.id).density, 0, 'Zero is an explicit density');
    gui.closeTo(report().total.mass, volume * 3, 'Nested override leaves parent density alone');
    commands.undo();
    gui.equal(commands.getComponentMassSettings(result.id).density, 5, 'Undo restores the nested density');
    commands.redo();
    gui.equal(commands.getComponentMassSettings(result.id).density, 0, 'Redo restores zero');
    gui.click(gui.row(a.id));
    gui.tab('design');
    gui.enter('#design-box-height', 4);
    gui.ok(report().total.volume > volume + 34, 'Nested child edit regenerated both parents');
    gui.click(gui.row(outer.id));
    gui.tab('design');
    gui.click('#boolean-remove');
    gui.equal(gui.children().length, 2, 'Releasing the result restores its inputs');
    gui.equal(report().components.length, 2, 'Released sources count again');
    const zero = report().components.find((row) => row.id === result.id);
    gui.equal(zero.mass, 0, 'Zero-density result has no distributed mass after release');
    gui.equal(zero.centerOfMass, null, 'Zero mass has no center of mass');
    gui.click(gui.row(result.id));
    gui.tab('mass');
    gui.enter('#mass-density', 5);
    gui.click(gui.row(b.id));
    gui.tab('xform');
    gui.enter('#xform-yloc', 12);
    gui.click('#sym-xz');
    const mirrored = commands.analyzeMassProperties({ componentIds: [result.id], scale: 1 });
    gui.closeTo(mirrored.total.volume, 350, 'Union includes both disjoint mirrored input instances');
    gui.closeTo(mirrored.total.centerOfMass[1], 0, 'Reflected instance retains positive signed volume');
    const mesh = await gui.validMesh(result.id);
    const instances = new Set();
    for(let i = 0; i < mesh.index.count / 3; i += 1) {
      const source = commands.getFaceSource(result.id, i);
      if(source.id === b.id) {
        instances.add(source.instance);
      }
    }
    gui.equal(instances.size, 2, 'Face history distinguishes the mirrored input');
  }],

  ['Boolean inputs can be inspected independently without double counting', async (gui) => {
    const { commands, scene } = gui.app;
    const a = await gui.add('wing');
    gui.tab('design');
    gui.choose('#design-surface-type', 'solid');
    const b = await gui.add('wing');
    gui.tab('design');
    gui.choose('#design-surface-type', 'solid');
    gui.tab('xform');
    gui.enter('#xform-xloc', 1);
    gui.click('#boolean-open');
    gui.click('#boolean-tool');
    gui.click(gui.row(a.id));
    gui.click('#boolean-apply');
    const result = gui.children()[0];
    gui.equal(result.label, 'Subtract 1', 'Wing subtraction');
    const eye = (id) => gui.click(gui.row(id) + ' .tree-visibility');
    const shown = (id) => scene.getGeometryRender(id).mesh.visible;
    gui.ok(shown(result.id) && !shown(a.id) && !shown(b.id), 'Show the result initially');
    eye(result.id);
    eye(b.id);
    gui.ok(shown(b.id) && !shown(a.id) && !shown(result.id), 'Show just the tool or target');
    eye(a.id);
    gui.ok(shown(b.id) && shown(a.id) && !shown(result.id), 'Both originals shown with result hidden');
    const saved = commands.getSnapshot();
    commands.applySnapshot(saved);
    gui.ok(shown(b.id) && shown(a.id) && !shown(result.id), 'Independent eyes survive reload');
    eye(result.id);
    gui.equal(scene.buildExportGroup().children.length, 1, 'Inspection does not export extra wings');
    gui.equal(commands.analyzeMassProperties({ scale: 1 }).components.length, 1, 'Only the result contributes mass');
    gui.click(gui.row(result.id));
    gui.tab('design');
    gui.click('#boolean-edit');
    gui.click('#boolean-apply');
    gui.ok(shown(a.id) && shown(b.id), 'Operation edits preserve the input eyes');
    eye(a.id);
    gui.click('#boolean-remove');
    gui.ok(shown(a.id) && shown(b.id) && !scene.getGeometryRender(result.id), 'Removing the operation restores the originals');
  }],

  ['Boolean tools trim open skins, produce walls and cap propeller blades', async (gui) => {
    const { commands } = gui.app;
    const plane = await gui.add('plane');
    const box = await gui.add('box');
    gui.tab('design');
    gui.enter('#design-box-height', 5);
    gui.click(gui.row(plane.id));
    gui.click('#boolean-open');
    gui.click('#boolean-tool');
    gui.click(gui.row(box.id));
    gui.click('#boolean-apply');
    gui.notifications.expect('boolean.failed', 'boolean.open');
    gui.ok(gui.control('#boolean-kind').getAttribute('aria-invalid') === 'true', 'Solid operation rejected open input');
    gui.ok(gui.control('#notifications-list .notification:first-child span').textContent.includes('open'), 'Explains the open input');
    gui.click('#boolean-cancel');
    gui.ok(!gui.find('#notifications-panel'), 'Cancel clears the warning');
    gui.equal(gui.children().length, 2, 'Rejected operation did not consume sources');
    gui.click('#boolean-open');
    gui.choose('#boolean-kind', 'trim');
    gui.click('#boolean-tool');
    gui.click(gui.row(box.id));
    gui.click('#boolean-apply');
    gui.enter('#boolean-density', 6);
    const report = () => commands.analyzeMassProperties({ scale: 1, includeHidden: true }).total;
    gui.closeTo(report().surfaceArea, 7.5, 'Outside trimmed sheet');
    gui.tab('design');
    gui.click('#boolean-edit');
    gui.choose('#boolean-kind', 'trimInside');
    gui.click('#boolean-apply');
    gui.closeTo(report().surfaceArea, 7.5, 'Inside trimmed sheet');
    gui.ok(report().bounds.minimum[0] >= 0, 'Inside trim retained the correct half');
    gui.click('#boolean-open');
    gui.choose('#boolean-kind', 'thicken');
    gui.enter('#boolean-thickness', 0.1);
    gui.click('#boolean-apply');
    gui.closeTo(report().volume, 0.75, 'Physical wall volume', 1e-5);
    gui.closeTo(report().mass, 4.5, 'Thickened wall starts at the trimmed surface density', 1e-5);
    gui.ok(report().mesh.watertight, 'Rim closes the physical wall');
    gui.ok(!gui.app.geometry.booleans.errors.size, 'No errors after construction');
    gui.click('#boolean-remove');
    gui.click(gui.row(gui.children()[0].id));
    gui.tab('design');
    gui.click('#boolean-remove');
    gui.ok(gui.children().some((node) => node.id === box.id), 'Tool restored after release');
    await gui.clear();
    const blades = await gui.add('prop');
    gui.click('#boolean-open');
    gui.click('#boolean-target');
    gui.click(gui.row(blades.id));
    gui.choose('#boolean-kind', 'cap');
    gui.click('#boolean-apply');
    gui.ok(report().mesh.watertight && report().volume > 0, 'Blade ends closed as a physical solid');
    gui.click('#boolean-edit');
    gui.choose('#boolean-kind', 'thicken');
    gui.enter('#boolean-thickness', 0.0001);
    gui.click('#boolean-apply');
    gui.ok(report().mesh.watertight && report().volume > 0 && report().volume < 0.1, 'Thin blade wall is closed');
  }],

  ['Boolean invalid edits clear stale results and recover after moving the tool', async (gui) => {
    const a = await gui.add('box');
    const b = await gui.add('sphere');
    const { commands } = gui.app;
    const result = commands.setBoolean([a.id, b.id], { operation: 'intersect', thickness: 0, suppressed: false });
    const initial = commands.analyzeMassProperties().total.volume;
    gui.ok(initial > 0, 'Initial intersection');
    gui.tab('xform');
    gui.enter('#xform-xloc', 4);
    gui.click(gui.row(b.id));
    gui.tab('xform');
    const { scene } = gui.app;
    scene.setGeometryGizmoEnabled(true);
    try {
      const gizmo = scene.modules.transformGizmo;
      gui.ok(gizmo.isVisible(), 'Consumed inputs remain editable with the gizmo');
      gui.closeTo(gizmo.getHandles().position.x, 4, 'Cutter gizmo includes result transform');
    } finally {
      scene.setGeometryGizmoEnabled(false);
    }
    gui.enter('#xform-xloc', 12);
    gui.notifications.expect('boolean.failed', 'boolean.noOverlap');
    gui.equal(gui.app.geometry.booleans.errors.get(result.id), 'empty', 'Empty result diagnostic');
    gui.ok(!commands.analyzeMassProperties({ includeHidden: true }).total.complete, 'Invalid geometry is not counted');
    let rejected = false;
    try {
      gui.app.scene.exportStlBinary();
    } catch {
      rejected = true;
    }
    gui.ok(rejected, 'Invalid result blocks partial STL export');
    gui.enter('#xform-xloc', 0);
    gui.closeTo(commands.analyzeMassProperties().total.volume, initial, 'Intersection recovered');
    gui.equal(commands.removeGeometry(b.id), null, 'An active operand cannot be deleted separately');
    gui.ok(gui.app.scene.exportStlBinary().byteLength > 84, 'Recovered result exports');
  }]
];
