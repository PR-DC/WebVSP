/**
 * @file Exercises geometry creation and primitive design controls through the editor.
 * @license LGPL-3.0-or-later
 */

const primitiveInputs = {
  box: [['design-box-length', 8, 9], ['design-box-breadth', 9, 10], ['design-box-height', 4, 5]],
  cone: [['design-cone-height', 6, 7], ['design-cone-diameter', 3, 4]],
  disk: [['design-disk-diameter', 4, 5]],
  ellipsoid: [['design-ellipsoid-a', 2, 3], ['design-ellipsoid-b', 2, 3], ['design-ellipsoid-c', 2, 3]],
  pod: [['design-pod-length', 12, 13], ['design-pod-fine-ratio', 6, 7]],
  duct: [
    ['duct-spine-width', 4, 5], ['duct-spine-height', 3, 4], ['duct-spine-shape', 0.2, 0.4],
    ['duct-airfoil-chord', 3, 4], ['duct-airfoil-thickness', 0.23, 0.3],
    ['duct-airfoil-camber', 0.03, 0.04], ['duct-airfoil-camber-loc', 0.5, 0.6]
  ]
};

const positions = (geometry) => [...geometry.getAttribute('position').array];

export const geometryTests = [
  ['The geometry selector exposes every component', async (gui) => {
    await gui.panel('geom');
    const types = [...gui.control('#add-geometry-type').options].map(({ value }) => value);
    gui.equal(types.join(','), 'wing,fuselage,box,cone,disk,ellipsoid,pod,duct,prop,bor,human,image', 'Addable components');
  }],
  ...['wing', 'fuselage', 'box', 'cone', 'disk', 'ellipsoid', 'pod', 'duct', 'prop', 'bor', 'human', 'image']
    .map((type) => ['Add and render ' + type, async (gui) => {
      const node = await gui.add(type);
      gui.equal(node.type, type, 'Component type');
      gui.ok(gui.find(gui.row(node.id)), 'Component is missing from the tree');
      if(type === 'image') {
        gui.tab('image');
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 4;
        const context = canvas.getContext('2d');
        context.fillStyle = 'orange';
        context.fillRect(0, 0, canvas.width, canvas.height);
        const png = await new Promise((resolve) => canvas.toBlob(resolve));
        gui.upload('label[for="image-file"]', '#image-file', new File([png], 'reference.png', { type: 'image/png' }));
        await gui.wait(() => gui.find('#image-file-name')?.textContent === 'reference.png', 'imported image name');
        const read = () => gui.app.geometry.getImageParams(node.id);
        gui.closeTo(read().imageAspect, 2, 'Imported image aspect ratio');
        await gui.editPair('#image-width', 12, 14, () => read().width);
        gui.closeTo(read().height, 7, 'Image height with aspect lock');
        gui.click('#image-keep-aspect');
        gui.equal(read().keepAspect, false, 'Image aspect lock disabled');
        await gui.editPair('#image-height', 8, 9, () => read().height);
        gui.closeTo(read().width, 14, 'Independent image width');
      }
      await gui.validMesh(node.id, type);
    }]),
  ...Object.entries(primitiveInputs).map(([type, fields]) => ['Edit ' + type + ' with number and range controls', async (gui) => {
    const { id } = await gui.add(type);
    gui.click(gui.row(id));
    gui.tab('design');
    let before = positions(await gui.mesh(id));
    for(const [field, typed, slid] of fields) {
      await gui.editPair('#' + field, typed, slid, null, async () => {
        const geometry = await gui.validMesh(id, type);
        const after = positions(geometry);
        gui.ok(after.length !== before.length || after.some((position, i) => position !== before[i]), field + ' left the rendered mesh unchanged');
        before = after;
      });
    }
    if(type === 'duct') {
      gui.click('#duct-airfoil-invert');
      const after = positions(await gui.mesh(id));
      gui.ok(after.some((position, i) => position !== before[i]), 'Duct inversion left the rendered mesh unchanged');
    }
  }])
];
