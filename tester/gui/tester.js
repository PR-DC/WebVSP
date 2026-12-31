/**
 * @file WebVSP Electron GUI suite entry point.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { WEBVSP_GUI } from './gui.js';
import { helpTests } from './help-tests.js';
import { workspaceTests } from './workspace-tests.js';
import { booleanTests } from './boolean-tests.js';
import { solverTests } from './solver-tests.js';
import { appearanceTests } from './appearance-tests.js';
import { builderTests } from './builder-tests.js';
import { curveTests } from './curve-tests.js';
import { editorTests } from './editor-tests.js';
import { fileTests } from './file-tests.js';
import { geometryTests } from './geometry-tests.js';
import { profileTests } from './profile-tests.js';
import { propellerTests } from './propeller-tests.js';
import { restoreTests } from './restore-tests.js';
import { shapeTests } from './shape-tests.js';
import { skinningTests } from './skinning-tests.js';

const resumeKey = 'webvsp.gui-test-resume';

/**
 * Runs the desktop GUI workflows and preserves their progress across project reloads.
 */
export class WEBVSP_GUI_TESTER {

  /**
   * Makes the reusable actions available to every case.
   * @param {object} app
   */
  constructor(app) {
    this.app = app;
    this.gui = new WEBVSP_GUI(app);
  }

  /**
   * Runs each workflow with an empty model and records its outcome and UI actions.
   * @returns {Promise<void>}
   */
  async run() {
    await this.app.wasm.ready;
    await this.gui.wait(() => !document.getElementById('splash'), 'editor splash to close');
    const resume = JSON.parse(sessionStorage.getItem(resumeKey) ?? 'null');
    sessionStorage.removeItem(resumeKey);
    const tests = resume?.tests ?? [];
    for(const key of ['actions', 'inventory', 'disabledControls']) {
      for(const value of resume?.[key] ?? []) {
        this.gui[key].add(value);
      }
    }
    // Catch controls that exist only during a workflow, including dynamically
    // inserted curve points, color pickers and skinning constraints.
    const undocumented = new Set(this.app.ui.help.check().missing);
    const observer = new MutationObserver((changes) => {
      for(const change of changes) {
        for(const element of change.addedNodes) {
          if(element.nodeType !== Node.ELEMENT_NODE || !element.isConnected) continue;
          for(const selector of this.app.ui.help.check(element).missing) undocumented.add(selector);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const filter = this.app.bridge.test.filter?.trim().toLowerCase();
    const cases = [...helpTests, ...solverTests, ...geometryTests, ...builderTests, ...booleanTests, ...profileTests, ...curveTests, ...propellerTests, ...skinningTests,
      ...shapeTests, ...editorTests, ...appearanceTests, ...fileTests, ...workspaceTests, ...restoreTests]
      .filter(([label]) => !filter || label.toLowerCase().includes(filter));
    const start = resume ? cases.findIndex(([name]) => name === resume.name) : 0;
    this.gui.ok(start >= 0, 'Could not resume workflow ' + resume?.name);
    for(let index = start; index < cases.length; index += 1) {
      const [name, execute] = cases[index];
      const continuing = resume?.name === name;
      console.info('GUI test ' + name);
      const started = continuing ? resume.started : Date.now();
      try {
        if(!continuing) {
          await this.gui.clear();
          if(this.gui.find('.driver-popover-close-btn')) {
            this.gui.click('.driver-popover-close-btn');
          }
        }
        const result = await execute(this.gui, continuing ? resume.stage : null);
        await Promise.resolve();
        this.gui.ok(!undocumented.size, 'Missing control help ' + [...undocumented].join(', '));
        if(result?.reload) {
          this.gui.notifications.verify();
          sessionStorage.setItem(resumeKey, JSON.stringify({
            name, started, tests, stage: result.reload,
            actions: [...this.gui.actions],
            inventory: [...this.gui.inventory],
            disabledControls: [...this.gui.disabledControls]
          }));
          location.reload();
          return;
        }
        this.gui.observeControls();
        await this.gui.clear();
        const notices = this.gui.notifications.verify();
        tests.push({ name, passed: true, durationMs: Date.now() - started, ...notices });
      } catch(error) {
        undocumented.clear();
        const notices = this.gui.notifications.describe();
        const detail = String(error).includes(notices) ? String(error) : String(error) + '\n' + notices;
        console.warn('WebVSP GUI test failed', name, error.stack, notices);
        tests.push({ name, passed: false, error: detail, durationMs: Date.now() - started });
      } finally {
        this.gui.notifications.reset();
        this.app.ui.notifications.toggle(false);
        this.app.ui.notifications.clear();
      }
    }

    observer.disconnect();
    const closeName = 'Desktop window Close button closes the native window';
    const closeThroughGui = !filter || closeName.toLowerCase().includes(filter);
    if(closeThroughGui) {
      this.gui.control('#btn-close');
      tests.push({ name: closeName, passed: true });
    }
    const failed = tests.filter((test) => !test.passed).length;
    const remaining = [...this.gui.inventory]
      .filter((selector) => !this.gui.actions.has(selector) && !this.gui.disabledControls.has(selector)).sort();
    const options = [...this.gui.inventory].filter((selector) => /^#[\w-]+=/.test(selector)).sort();
    const result = {
      passed: tests.length - failed,
      failed,
      ...(filter ? { filter } : {}),
      controls: [...this.gui.actions].sort(),
      inventory: { identified: this.gui.inventory.size, disabled: [...this.gui.disabledControls].sort(), remaining },
      selectOptions: {
        tried: options.filter((option) => this.gui.actions.has(option)),
        unavailable: options.filter((option) => this.gui.disabledControls.has(option) && !this.gui.actions.has(option)),
        remaining: remaining.filter((selector) => /^#[\w-]+=/.test(selector))
      },
      tests
    };
    if(closeThroughGui) {
      const armed = await this.app.bridge.test.finishThroughClose(result);
      this.gui.ok(armed, 'Could not arm the native window close test');
      this.gui.click('#btn-close');
    } else {
      this.app.bridge.test.complete(result);
    }
  }
}
