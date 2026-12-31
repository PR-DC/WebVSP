/**
 * @file Launches the Electron GUI suites and reads their renderer-produced results.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = path.join(root, 'dist');
const web = process.argv.includes('--web');
const profile = await mkdtemp(path.join(dist, web ? 'web-gui-profile-' : 'gui-profile-'));
const resultPath = path.join(dist, web ? 'web-test-result.json' : 'test-result.json');
const args = web ? [fileURLToPath(new URL('./web-gui.js', import.meta.url))] : ['.', '--test-app'];
try {
  await rm(resultPath, { force: true });
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(electronPath, args, {
      cwd: root,
      env: { ...process.env, WEBVSP_GUI_PROFILE: profile },
      stdio: 'inherit',
      windowsHide: false
    });
    child.once('error', reject);
    child.once('exit', (code) => resolve(code ?? 1));
  });
  const result = JSON.parse(await readFile(resultPath, 'utf8'));
  console.log(`GUI workflows: ${result.passed} passed, ${result.failed} failed. Report: ${resultPath}`);
  if(exitCode !== 0 || result.failed !== 0 || result.passed < 1
    || (!web && !result.filter && result.inventory?.remaining.length !== 0)) {
    process.exitCode = 1;
  }
} finally {
  if(path.dirname(profile) === dist) {
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
