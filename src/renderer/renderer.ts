/**
 * @file WebVSP renderer module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_APP } from './win-app.js';

const app = new WEBVSP_APP();
void app.start().then(async () => {
  if(!app.bridge?.test?.enabled) {
    return;
  }
  try {
    const testerPath = '../../tester/gui/tester.js';
    const testerModule = (await import(testerPath)) as {
      WEBVSP_GUI_TESTER: new (app: WEBVSP_APP) => { run: () => Promise<void> };
    };
    const tester = new testerModule.WEBVSP_GUI_TESTER(app);
    app.tester = tester;
    await tester.run();
  } catch(error) {
    console.error(error);
    app.bridge.test.complete({
      passed: 0,
      failed: 1,
      tests: [],
      error: String(error)
    });
  }
});
