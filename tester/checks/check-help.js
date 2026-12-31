/**
 * @file Check control help directly against the source HTML with Chromium's DOM.
 * @license LGPL-3.0-or-later
 */

import { app, BrowserWindow } from 'electron';
import { fileURLToPath } from 'node:url';

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { partition: 'check-help', sandbox: true } });
  // Inspect an inert document so this check works without a build, session or WASM.
  const { webContents } = win;
  const { webRequest } = webContents.session;
  webRequest.onBeforeRequest((details, done) => done({ cancel: details.resourceType !== 'mainFrame' }));
  await win.loadFile(fileURLToPath(new URL('../../js/index.html', import.meta.url)));
  webRequest.onBeforeRequest(null);
  const result = await webContents.executeJavaScript(`(async () => {
    const { checkHelp } = await import('./ui/help-topics.js');
    const { catalog } = await import('./documentation.js');
    const result = checkHelp(document, catalog.controls);
    const sample = document.createElement('div');
    sample.innerHTML = '<input id="unknown"><button title="Just a label">Run</button><span data-icon="new"></span>';
    if(checkHelp(sample).missing.length !== 3) throw new Error('Undocumented controls must fail the check');
    return result;
  })()`);
  if(!result.count) throw new Error('No controls found');
  console.log(`Checked ${result.count} controls and icons. Missing explanations: ${result.missing.length}`);
  for(const selector of result.missing) console.error('Missing control help', selector);
  app.exit(result.missing.length ? 1 : 0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
