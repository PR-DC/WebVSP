/**
 * @file Exercises common dialogs, selection, panel settings, and editor navigation.
 * @license LGPL-3.0-or-later
 */

export const editorTests = [
  ['Undo and redo shortcuts restore GUI edits and rendered geometry', async (gui) => {
    const { id, label } = await gui.add('box');
    const row = gui.row(id);
    const name = () => gui.find(row + ' .tree-label')?.textContent;
    gui.contextMenu(row);
    gui.click('#menu-rename');
    gui.enter('#rename-input', 'History box');
    gui.equal(name(), 'History box', 'Renamed box');
    gui.key('z', { ctrlKey: true });
    await gui.wait(() => name() === label, 'Undo rename');
    await gui.validMesh(id);
    gui.key('z', { ctrlKey: true, shiftKey: true });
    await gui.wait(() => name() === 'History box', 'Shift+Ctrl+Z redo');
    gui.key('z', { ctrlKey: true });
    await gui.wait(() => name() === label, 'Undo rename again');
    gui.key('y', { ctrlKey: true });
    await gui.wait(() => name() === 'History box', 'Ctrl+Y redo');
  }],

  ['Desktop window buttons maximize, restore, and minimize the native window', async (gui) => {
    const { windowState, restoreWindow } = gui.app.bridge.test;
    const original = await windowState();
    gui.assertHidden('#btn-fullscreen');
    gui.click('#btn-maximize');
    await gui.wait(async () => (await windowState()).maximized !== original.maximized, 'native maximize toggle');
    gui.click('#btn-maximize');
    await gui.wait(async () => (await windowState()).maximized === original.maximized, 'native maximize state restored');
    gui.click('#btn-minimize');
    await gui.wait(async () => (await windowState()).minimized, 'native minimized state');
    await restoreWindow();
    await gui.wait(async () => !(await windowState()).minimized, 'OS restored the minimized window');
  }],

  ['Info links request the correct external destinations', async (gui) => {
    await gui.panel('info');
    const links = gui.app.bridge.test.readExternalLinks;
    const prior = (await links()).length;
    gui.click('#open-github');
    gui.click('#open-support');
    const requested = await gui.wait(async () => {
      const current = await links();
      return current.length >= prior + 2 && current.slice(prior);
    }, 'both native link requests');
    gui.equal(requested[0], 'https://github.com/PR-DC/WebVSP', 'Repository link');
    gui.equal(requested[1], 'https://pr-dc.com/webvsp-help', 'Support link');
  }],

  ['Info tutorial can be opened, navigated, and dismissed', async (gui) => {
    await gui.panel('info');
    gui.click('#start-tutorial');
    const title = () => gui.find('.driver-popover-title')?.textContent;
    const intro = await gui.wait(title, 'tutorial introduction');
    gui.click('.driver-popover-next-btn');
    const next = await gui.wait(() => title() && title() !== intro && title(), 'next tutorial step');
    gui.click('.driver-popover-prev-btn');
    await gui.wait(() => title() === intro, 'previous tutorial step');
    gui.ok(next !== intro, 'Tutorial navigation changed the heading');
    gui.click('.driver-popover-close-btn');
    await gui.wait(() => !title(), 'closed tutorial');

    gui.click('#start-tutorial');
    const progress = () => gui.find('.driver-popover-progress-text')?.textContent.trim();
    const first = await gui.wait(progress, 'tutorial step counter');
    const total = Number(first.split('/')[1]);
    gui.ok(Number.isInteger(total) && total > 1, 'Tutorial has multiple navigable steps');
    for(let step = 1; step < total; step += 1) {
      const previous = progress();
      gui.click('.driver-popover-next-btn');
      await gui.wait(() => progress() && progress() !== previous, 'tutorial step ' + (step + 1));
    }
    gui.click('.driver-popover-next-btn');
    await gui.wait(() => !title(), 'finished tutorial');
    const wing = gui.children().find((node) => node.type === 'wing');
    gui.ok(wing, 'Completed tutorial created a wing through the editor');
    await gui.validMesh(wing.id);
  }],

  ['Transform and symmetry controls update the displayed components', async (gui) => {
    const { id } = await gui.add('box');
    gui.tab('xform');
    const read = () => gui.app.geometry.getXform(id);
    for(const [selector, key, typed, slid] of [
      ['xloc', 'xLoc', 2.5, 3], ['yloc', 'yLoc', -2, -3], ['zloc', 'zLoc', 4, 5],
      ['xrot', 'xRot', 5, 10], ['yrot', 'yRot', 15, 20], ['zrot', 'zRot', 25, 30],
      ['rot-origin', 'rotOriginX', 0.5, 1], ['scale', 'scale', 1.25, 1.5]
    ]) {
      await gui.editPair('#xform-' + selector, typed, slid, () => read()[key]);
    }
    const rendered = () => gui.app.scene.modules.visibility.getVisibleMeshes().filter((mesh) => mesh.userData.nodeId === id);
    const [model] = rendered();
    gui.closeTo(model.parent.parent.position.x, 3, 'Model X translation');
    gui.closeTo(model.parent.parent.position.y, -3, 'Model Y translation');
    gui.closeTo(model.parent.parent.position.z, 5, 'Model Z translation');
    gui.closeTo(model.parent.scale.x, 1.5, 'Model scale');
    gui.closeTo(model.parent.rotation.z, Math.PI / 6, 'Model Z rotation');
    for(const plane of ['xy', 'xz', 'yz']) {
      const key = 'planar' + plane.toUpperCase();
      const before = rendered().length;
      gui.click('#sym-' + plane);
      gui.equal(read().symmetry[key], true, 'Planar symmetry ' + plane);
      gui.ok(rendered().length > before, 'Planar symmetry ' + plane + ' added no meshes');
      gui.click('#sym-' + plane);
      gui.equal(read().symmetry[key], false, 'Planar symmetry removed for ' + plane);
    }
    for(const axis of ['x', 'y', 'z', 'none']) {
      gui.click('#sym-axial-' + axis);
      gui.equal(read().symmetry.axialAxis, axis, 'Axial symmetry axis');
      if(axis === 'x') {
        await gui.editPair('#sym-axial-n', 3, 4, () => read().symmetry.axialCount);
      }
      if(axis !== 'none') {
        gui.equal(rendered().length, 4, 'Axial symmetry instance count');
      }
    }
    gui.equal(rendered().length, 1, 'Mesh count with symmetry disabled');
    gui.contextMenu('#xform-xloc');
    gui.click('#input-context-reset');
    gui.closeTo(read().xLoc, 0, 'Shared xform reset');
    gui.contextMenu('#sym-axial-x');
    gui.click('#input-context-reset');
    gui.equal(read().symmetry.axialAxis, 'none', 'Shared radio reset');
  }],

  ['Design selects the surface once and restores thickness, mass and native caps', async (gui) => {
    const { commands } = gui.app;
    const { id } = await gui.add('wing');
    const row = () => commands.analyzeMassProperties({ componentIds: [id], scale: 1 }).components[0];
    gui.tab('design');
    gui.equal(gui.control('#design-surface-type').value, 'shell', 'Open wing starts as a thin surface');
    gui.equal(gui.control('#design-thickness').valueAsNumber, 0, 'No implicit thickness');
    gui.enter('#design-thickness', 0.01);
    const shell = row();
    gui.ok(shell.complete && shell.mass > 0, 'Skin has a physical mass');
    gui.choose('#design-surface-type', 'solid');
    gui.assertHidden('#design-thickness');
    gui.ok(row().mesh.watertight && row().construction === 'solid', 'Capped wing uses volume');
    gui.tab('mass');
    gui.ok(!document.getElementById('mass-construction'), 'No duplicate construction selector');
    gui.enter('#mass-density', 2);
    gui.closeTo(row().mass, row().volume * 2, 'Density applies to the solid volume');
    gui.tab('design');
    gui.choose('#design-surface-type', 'shell');
    gui.closeTo(row().mass, shell.mass * 2, 'Restoring the skin reuses its gauge');
    const snapshot = commands.getSnapshot();
    commands.applySnapshot(snapshot);
    gui.tab('design');
    gui.closeTo(gui.control('#design-thickness').valueAsNumber, 0.01, 'Reloaded thickness');
    gui.ok(!row().mesh.watertight && row().construction === 'shell', 'Reloaded wing stays open');
    const legacy = commands.getSnapshot();
    legacy.geometries[id].wing.plan.solid = true;
    legacy.geometries[id].massProps.construction = 'shell';
    commands.applySnapshot(legacy);
    gui.closeTo(row().mass, shell.mass * 2, 'Old closed analytical skin preserves mass');
    gui.ok(commands.getSnapshot().geometries[id].wing.plan.solid, 'Legacy end caps remain in the mesh');
    gui.tab('design');
    gui.choose('#design-surface-type', 'solid');
    gui.equal(row().construction, 'solid', 'Changing Design supersedes the old override');
  }],

  ['Mass source can switch between human measurements and material density', async (gui) => {
    const { id } = await gui.add('human');
    gui.tab('mass');
    gui.choose('#mass-source', 'density');
    gui.enter('#mass-density', 1.5);
    gui.choose('#mass-source', 'human');
    gui.ok(gui.app.geometry.getHumanAnthropometricParams(id).autoDensity, 'Restored automatic density');
    gui.assertHidden('#mass-density');
  }],

  ['Mass tab updates density, shell properties, and all specified mass fields', async (gui) => {
    const { id } = await gui.add('box');
    gui.tab('mass');
    const read = () => gui.app.geometry.getMassProps(id);
    for(const [field, key, value] of [['density', 'density', 1.25], ['priority', 'priority', 3]]) {
      gui.enter('#mass-' + field, value);
      gui.closeTo(read()[key], value, 'Mass ' + field);
    }
    const originalShell = read().shell;
    gui.tab('design');
    gui.choose('#design-surface-type', 'shell');
    gui.tab('mass');
    gui.choose('#mass-source', 'area');
    gui.enter('#mass-area', 0.2);
    gui.closeTo(read().massArea, 0.2, 'Mass per area');
    gui.equal(read().shell, !originalShell, 'Include thin shell');
    gui.choose('#mass-source', 'specified');
    for(const [field, key] of [
      ['point', 'pointMass'], ['cg-x', 'cgX'], ['cg-y', 'cgY'], ['cg-z', 'cgZ'],
      ...['ixx', 'iyy', 'izz', 'ixy', 'ixz', 'iyz'].map((entry) => [entry, entry])
    ]) {
      await gui.editPair('#mass-' + field, 0.2, 0.4, () => read()[key]);
    }
    gui.ok(Number.parseFloat(gui.find('#mass-output').value) > 0, 'Computed mass is missing');
    const apiSettings = gui.app.commands.setComponentMassSettings(id, { density: 2.5, shell: false });
    gui.closeTo(apiSettings.density, 2.5, 'API density update');
    gui.equal(apiSettings.shell, false, 'API solid mass mode');
    gui.closeTo(gui.app.commands.getComponentMassSettings(id).density, 2.5, 'API density readback');
    gui.closeTo(gui.app.commands.getSnapshot().geometries[id].massProps.density, 2.5,
      'API density saved in snapshot');
  }],

  ['Rename dialog cancels and confirms a geometry rename', async (gui) => {
    const { id, label } = await gui.add('box');
    const row = gui.row(id);
    const open = () => {
      gui.contextMenu(row);
      gui.click('#menu-rename');
      gui.ok(gui.find('#rename-input'), 'Rename dialog did not open');
    };

    open();
    gui.click('#rename-cancel');
    gui.equal(gui.find(row + ' .tree-label').textContent, label, 'Canceled name');
    gui.ok(!gui.find('#rename-input'), 'Rename dialog did not close after Cancel');

    open();
    gui.enter('#rename-input', 'Renamed from the GUI');
    gui.equal(gui.find(row + ' .tree-label').textContent, 'Renamed from the GUI', 'Confirmed name');
    gui.ok(!gui.find('#rename-input'), 'Rename dialog did not close after Enter');

    open();
    gui.click('#rename-confirm');
    gui.ok(!gui.find('#rename-input'), 'Rename dialog did not close after Confirm');
  }],

  ['Tree visibility and editor close update the viewport', async (gui) => {
    const { id } = await gui.add('box');
    const row = gui.row(id);
    const visible = () => gui.app.scene.modules.visibility.getVisibleMeshes().some((mesh) => mesh.userData.nodeId === id);
    gui.ok(visible(), 'Box is missing from the visible scene');
    gui.click(row + ' .tree-visibility');
    gui.ok(!visible(), 'Hidden box still appears in the visible meshes');
    gui.click(row + ' .tree-visibility');
    gui.ok(visible(), 'Box did not return to the visible meshes');

    gui.click(row);
    gui.ok(gui.find('#geom-editor'), 'Selecting the box did not open its editor');
    gui.click('#editor-close');
    gui.ok(!gui.find('#geom-editor'), 'Editor close left the editor visible');
  }],

  ['Panel navigation and language options update rendered content', async (gui) => {
    for(const name of ['geom', 'io', 'settings', 'info']) {
      const panel = await gui.panel(name);
      gui.click('.panel-close[data-panel="' + name + '"]');
      gui.ok(!gui.find('#' + panel.id), name + ' panel remained open');
    }
    await gui.panel('settings');
    const selector = '#language-select';
    const select = gui.control(selector);
    const original = select.value;
    try {
      const languages = gui.app.i18n.getLanguageOptions().map(({ value }) => value);
      gui.equal(select.options.length, languages.length, 'All supported languages available');
      for(const option of languages) {
        gui.choose(selector, option);
        await gui.wait(() => document.documentElement.lang === option, 'UI language ' + option);
        // Read the requested dictionary independently so English fallback cannot pass.
        const module = await import(new URL('./i18n/' + option + '.js', document.baseURI).href);
        const dictionary = module[option.replace('-', '')];
        if(option === 'sr-Cyrl') gui.equal(gui.untranslatedControls(dictionary).join(', '), '', 'Untranslated controls');
        const attributes = ['data-i18n', 'data-i18n-title', 'data-i18n-aria-label', 'data-i18n-placeholder',
          'data-i18n-alt', 'data-i18n-aria-description', 'data-i18n-value'];
        for(const attribute of attributes) {
          for(const element of document.querySelectorAll('[' + attribute + ']')) {
            const key = element.getAttribute(attribute);
            const value = attribute === 'data-i18n' ? element.textContent : element.getAttribute(attribute.slice('data-i18n-'.length));
            gui.ok(dictionary[key] && value === dictionary[key], option + ' ' + key + ' in ' + (element.id || element.tagName) + ' got ' + value);
          }
        }
        gui.equal(document.querySelector('.pcr-save').value, dictionary['io.save'], option + ' color picker');
        gui.equal(document.querySelector('.pcr-hue').getAttribute('aria-label'), dictionary['color.hue'], option + ' hue slider');
        gui.click('#help-button');
        gui.click('#view-fit');
        gui.equal(gui.control('#help-text').textContent, dictionary['tip.view-fit'], option + ' Info explanation');
        gui.ok(gui.control('#help-details').textContent.includes(dictionary['help.example.view']), option + ' localized example');
        gui.equal(gui.control('#help-title').textContent, dictionary['button.fitView'], option + ' Info title');
        gui.click('#help-button');
        gui.equal(gui.app.ui.help.check().missing.length, 0, option + ' help coverage');
      }
    } finally {
      if(gui.app.ui.help.active) gui.click('#help-button');
      gui.choose(selector, original);
      await gui.wait(() => document.documentElement.lang === original, 'original UI language');
    }
  }],

  ['Wing section buttons modify a rendered wing', async (gui) => {
    const { id } = await gui.add('wing');
    await gui.mesh(id);
    gui.tab('sect');
    const sections = () => gui.app.geometry.getWingSectionState(id);
    const original = sections().sections.length;
    gui.click('#sect-split');
    gui.equal(sections().sections.length, original + 1, 'Section count after split');
    gui.click('#sect-copy');
    gui.ok(sections().clipboard, 'Copy did not capture a section');
    gui.click('#sect-insert');
    gui.equal(sections().sections.length, original + 2, 'Section count after insertion');
    gui.click('#sect-paste');
    gui.click('#sect-cut');
    gui.equal(sections().sections.length, original + 1, 'Section count after cut');
    gui.ok((await gui.mesh(id)).getIndex().count > 0, 'Wing no longer has a rendered mesh');
  }]
];
