/** @file Solver import through real browser File objects and rendered controls. */
export const solverTests = [
  ['PostNastran and PostMystran contours', async (gui) => {
    await gui.panel('io');
    const post = gui.app.post;
    const change = (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const upload = async (name, text) => {
      if(post.dialog.open) {
        gui.click('#solver [name="close"]');
      }
      gui.upload('label[for="import-solver"]', '#import-solver', new File([text], name));
      await gui.wait(() => !post.worker, name + ' import');
    };
    try {
      const deck = ['GRID,1,,0.,0.,0.', 'GRID,2,,1.+1,0.,0.', 'GRID,3,,0.,10.,0.',
        'GRID,4,,10.,10.,0.', 'MAT1,10,70000.,,0.3', 'MAT8,11,147000.,10300.,0.27',
        'PSHELL,5,10,1.', 'PCOMP,4', '+,11,.5,0.,YES,11,.5,45.,YES',
        'CTRIA3,7,4,1,2,3', 'CTRIA3,8,5,2,4,3'].join('\n');
      await upload('model.bdf', deck);
      gui.ok(post.scene.children[0]?.geometry.attributes.position.count === 6, post.status.textContent);
      gui.ok(post.controls.property.textContent.includes('MAT1 10') &&
        post.controls.property.textContent.includes('MAT8 11'), 'Shell and laminate materials');
      const row = (id, ...values) => id.padEnd(18) + values.map((v) => String(v).padStart(18)).join('');
      const punch = ['$DISPLACEMENT OUTPUT', '$REAL OUTPUT', '$SUBCASE ID = 3',
        row('         1       G', 3, 4, 0), row('-CONT-', 1, 0, 0),
        row('         2       G', 0, 0, 0), row('-CONT-', 0, 0, 0),
        row('         3       G', 0, 0, 10), row('-CONT-', 0, 0, 0),
        '$ELEMENT STRESSES', '$SUBCASE ID = 3', '$ELEMENT TYPE = 97',
        row('         7', 2, -21, 9), row('-CONT-', 8, 7, 6), row('-CONT-', 5, 4, 3), row('-CONT-', 2),
        '$ELEMENT STRESSES', '$ELEMENT TYPE = 74', row('         8', -0.5, 12, 7),
        row('-CONT-', 1, 0, 13), row('-CONT-', 6, 10, 0.5), row('-CONT-', -15, 4, 1),
        row('-CONT-', 0, 4, -15), row('-CONT-', 17)];
      await upload('results.pch', punch.join('\r\n'));
      gui.ok(post.values.get(1) === 5, post.status.textContent);
      const ticks = [...document.querySelectorAll('.solver-legend span')].map((tick) => tick.textContent);
      gui.equal(ticks.join(','), '0,2.5,5,7.5,10', 'Displacement colorbar');
      change(post.controls.component, '1');
      gui.ok(post.values.get(1) === 3, 'TX');
      change(post.controls.table, '2');
      gui.ok(post.values.get(8) === 12, 'PSHELL first face XX');
      change(post.controls.table, '3');
      gui.ok(post.values.get(8) === -15, 'PSHELL second face XX');
      change(post.controls.table, '1');
      gui.ok(post.values.get(7) === -21, 'Ply 2 stress');
      gui.ok(gui.find('.solver-legend.constant')?.textContent.includes('-21'), 'Constant colorbar');
      change(post.controls.scale, '2');
      gui.ok(post.scene.children[0].geometry.attributes.position.getX(0) === 6, 'Deformed grid');
      gui.click('#solver [name="edges"]');
      gui.ok(post.scene.children.length === 1, 'Hidden edges');
      change(post.controls.property, '4');
      gui.click('#solver [name="fit"]');
      await upload('partial.pch', '$DISPLACEMENTS\n' + row('         1       G', 1, 2, 3));
      gui.notifications.expect('solver.error', 'notice.import');
      gui.ok(post.status.textContent.includes('-CONT-') && post.values.get(7) === -21, 'Reject partial records');
      gui.click('#solver [name="close"]');
      gui.click('#solver-open');
      gui.ok(post.values.get(7) === -21, 'Reopen results');
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([punch.join('\n')], 'paired.PCH'));
      dataTransfer.items.add(new File([deck], 'paired.DAT'));
      post.dialog.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
      await gui.wait(() => post.status.textContent.includes('paired.PCH'), 'Paired file drop');
      gui.ok(post.values.get(1) === 5, 'Paired displacement');
    } finally {
      gui.click('#solver [name="close"]');
    }
  }]
];
