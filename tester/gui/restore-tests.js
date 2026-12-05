/**
 * @file Tests session recovery by reloading with a project created in the editor.
 * @license LGPL-3.0-or-later
 */

export const restoreTests = ['confirm', 'discard', 'close'].map((action) => [
  'Session restore dialog ' + action,
  async (gui, stage) => {
    if(stage !== 'after-reload') {
      const { id } = await gui.add('box');
      gui.tab('design');
      gui.enter('#design-box-length', 12);
      const mesh = await gui.validMesh(id);
      mesh.computeBoundingBox();
      gui.closeTo(mesh.boundingBox.max.x, 12, 'Edited model before reloading');
      return { reload: 'after-reload' };
    }

    await gui.wait(() => gui.find('#restore-dialog.open'), 'session restore dialog');
    gui.click('#restore-' + action);
    await gui.wait(() => !gui.find('#restore-dialog.open'), 'dismissed session restore dialog');
    if(action === 'confirm') {
      const { id } = await gui.wait(() => gui.children().find((node) => node.type === 'box'), 'restored box');
      const mesh = await gui.validMesh(id);
      mesh.computeBoundingBox();
      gui.closeTo(mesh.boundingBox.max.x, 12, 'Restored model length');
    } else {
      gui.equal(gui.children().length, 0, 'Rejected snapshot stays out of the model');
    }
  }
]);
