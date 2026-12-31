/**
 * @file Context help and notification history through the sidebar controls.
 * @license LGPL-3.0-or-later
 */

export const helpTests = [
  ['Control help inspects fields, tabs, tree icons and tools without editing', async (gui) => {
    const wing = await gui.add('wing');
    const help = gui.app.ui.help;
    const inspect = (selector) => {
      gui.click(selector);
      gui.ok(help.active && help.pinned, 'Tooltip pinned and inspection stays active');
      return gui.control('#help-text').textContent;
    };
    gui.click('#help-button');
    gui.ok(inspect('#add-geometry').includes('component'), 'Explains component creation');
    gui.equal(gui.children().length, 1, 'No accidental additions');
    gui.ok(inspect('.editor-tab[data-tab="mass"]').includes('inertia'), 'Explains the tab');
    gui.ok(gui.find('#gen-name'), 'Tab selection preserved');
    gui.ok(inspect(gui.row(wing.id) + ' .tree-visibility').includes('hide'), 'Explains tree visibility');
    gui.ok(gui.children()[0].visible, 'Inspected eye did not hide the wing');
    gui.click('#help-button');
    gui.ok(!help.active && !gui.find('#help-panel'), 'Toggle releases the inspector');
    gui.tab('design');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', cancelable: true }));
    const before = gui.control('#plan-span').value;
    gui.ok(inspect('#plan-span-range').includes('span'), 'Range control explained');
    const details = gui.control('#help-details').textContent;
    gui.ok(details.includes('> 0') && details.includes('9') && details.includes('XZ symmetry'), 'Model rules and example');
    gui.equal(gui.app.commands.describeControl('plan-span-range').fields[0], 'wing.plan.span', 'Slider links to plan span');
    gui.equal(gui.app.commands.describeField('wing.plan.span').default, 9, 'Shared editor default');
    gui.equal(gui.control('#plan-span').value, before, 'No range edit');
    gui.ok(inspect('#design-thickness').includes('inertia'), 'Skin thickness explained');
    gui.ok(inspect('#boolean-open').includes('operation'), 'Boolean tool explained');
    gui.ok(gui.control('#help-details').textContent.includes('cylinder'), 'Boolean example replaces span example');
    gui.ok(!gui.find('#boolean-dialog'), 'Help does not start an operation');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    gui.ok(!help.active && !gui.find('#help-panel'), 'Escape cancels');
    gui.control('#plan-span').dispatchEvent(new KeyboardEvent('keydown', { key: 'F1', bubbles: true, cancelable: true }));
    gui.ok(gui.control('#help-text').textContent.includes('span'), 'Keyboard help');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    gui.control('#plan-span').dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true, cancelable: true }));
    gui.ok(!help.active, 'H does not interrupt typing');
    const unknown = document.createElement('button');
    unknown.title = 'A title without help';
    gui.equal(help.check(unknown).missing.length, 1, 'A tooltip does not satisfy help coverage');
  }],

  ['Notification history preserves order, text, visibility and individual dismissal', async (gui) => {
    const notices = gui.app.ui.notifications;
    gui.click('#notifications-button');
    gui.ok(gui.find('#notifications-empty') && gui.find('#notifications-clear').disabled, 'Empty history');
    gui.click('#notifications-close');
    notices.add('io.save', 'notice.save', 'warning');
    notices.add('boolean.failed', 'boolean.open', 'error', { name: '<b>wing</b>' });
    gui.notifications.expect('boolean.failed', 'boolean.open');
    const latest = gui.control('#notifications-list .notification:first-child');
    gui.equal(latest.querySelector('strong').textContent, '<b>wing</b> failed', 'Newest first with literal component name');
    gui.ok(!latest.querySelector('b') && latest.getAttribute('role') === 'alert', 'Safe, accessible error');
    gui.click('#notifications-close');
    gui.equal(gui.control('.notification-count').textContent, '2', 'Closing retains history');
    gui.click('#notifications-button');
    gui.click('.notification-remove');
    gui.equal(gui.control('.notification-count').textContent, '1', 'Individual dismissal');
    gui.ok(gui.find('.notification.warning'), 'Other entry remains');
    gui.click('#notifications-clear');
    gui.ok(!gui.find('.notification-count') && gui.find('#notifications-empty'), 'Clears history and badge');
    gui.click('#notifications-close');
  }]
];
