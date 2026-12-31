/**
 * @file WebVSP run packaged tests script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { WEBVSP_NOTIFICATION_CHECKS } from './notification-checks.js';

/**
 * Runs a production executable and drives its visible editor controls through JSON IPC.
 */
class WEBVSP_PACKAGED_TEST_RUNNER {

  /**
   * Resolves the application executable and initializes the isolated test session.
   * @param {string} executable_path
   */
  constructor(executable_path) {
    this.executable_path = path.resolve(executable_path);
    this.output_buffer = '';
    this.json_ipc_test = null;
    this.child = null;
    this.user_data_path = null;
  }

  /**
   * Launches the installed application and verifies its renderer and IPC endpoints.
   * @returns {Promise<void>}
   */
  async run() {
    const package_data = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
    const temp = path.resolve(tmpdir());
    this.user_data_path = await mkdtemp(path.join(temp, 'WebVSP-packaged-test-'));
    const watchdog = setTimeout(() => this.child?.kill(), 45000);
    try {
      const exit_code = await new Promise((resolve, reject) => {
        this.child = spawn(this.executable_path, [`--user-data-dir=${this.user_data_path}`], {
          cwd: path.dirname(this.executable_path),
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: false
        });
        this.child.stdout.on('data', (data) => this.onOutput(data, false, package_data.version));
        this.child.stderr.on('data', (data) => this.onOutput(data, true, package_data.version));
        this.child.once('error', reject);
        this.child.once('exit', (code) => resolve(code ?? 1));
      });
      if(!this.json_ipc_test) {
        throw new Error('Packaged WebVSP did not publish JSON IPC connection information.');
      }
      await this.json_ipc_test;
      if(exit_code !== 0) {
        throw new Error(`Packaged WebVSP exited with code ${exit_code}.`);
      }
      await this.testCli();
    } finally {
      clearTimeout(watchdog);
      if(this.child && !this.child.killed) {
        this.child.kill();
      }
      if(path.dirname(this.user_data_path) === temp) {
        await rm(this.user_data_path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      }
    }
  }

  /**
   * Checks terminal validation and binary output using the packaged executable.
   * @returns {Promise<void>} Resolves once the saved PNG and GLB have been checked.
   */
  async testCli() {
    const run = (args) => promisify(execFile)(this.executable_path, args, {
      cwd: this.user_data_path, timeout: 45000, windowsHide: true
    });
    const project = fileURLToPath(new URL('../fixtures/human-baselines.wvsp', import.meta.url));
    const { stdout } = await run(['validate', project, '--json']);
    assert.deepEqual(JSON.parse(stdout), { valid: true, errors: [] });
    await run(['--validate', project, '--out', 'validation.json']);
    assert.deepEqual(JSON.parse(await readFile(path.join(this.user_data_path, 'validation.json'), 'utf8')),
      { valid: true, errors: [] });

    await writeFile(path.join(this.user_data_path, 'invalid.wvsp'), '{"version":1}');
    await assert.rejects(run(['validate', 'invalid.wvsp', '--out', 'invalid.json']), { code: 1 });
    const invalid = JSON.parse(await readFile(path.join(this.user_data_path, 'invalid.json'), 'utf8'));
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length > 0);
    await assert.rejects(run(['export', 'invalid.wvsp', '--format', 'glb', '--out', 'invalid.glb']), { code: 1 });
    await assert.rejects(readFile(path.join(this.user_data_path, 'invalid.glb')), { code: 'ENOENT' });

    const listed = JSON.parse((await run(['list-components', project])).stdout);
    assert.equal(listed.schema, 'webvsp-component-list-1');
    assert.equal(listed.componentCount, listed.components.length);
    assert.ok(listed.components.every(({ id, type }) => id && type));
    await run(['--list-components', project, '--out', 'components.json']);
    assert.deepEqual(JSON.parse(await readFile(path.join(this.user_data_path, 'components.json'), 'utf8')), listed);

    await run(['--preview', project, '--view', 'top', '--width', '640', '--height', '480', '--out', 'preview.png']);
    const png = await readFile(path.join(this.user_data_path, 'preview.png'));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [640, 480]);

    // A named shot must use its saved size, even when no window is visible.
    const snapshot = JSON.parse(await readFile(project, 'utf8'));
    snapshot.renderCameras = [{
      name: 'Camera 1', position: [-5, -4, 4], target: [0, 0, 0], up: [0, 0, 1],
      projection: 'perspective', fov: 45, zoom: 1, engine: 'studio', samples: 2,
      light: 'studio', exposure: 0, floor: false, resolution: 'custom', options: { width: 320, height: 240 }
    }];
    await writeFile(path.join(this.user_data_path, 'camera.wvsp'), JSON.stringify(snapshot));
    await run(['preview', 'camera.wvsp', '--camera', 'Camera 1', '--out', 'camera.png']);
    const shot = await readFile(path.join(this.user_data_path, 'camera.png'));
    assert.equal(shot.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([shot.readUInt32BE(16), shot.readUInt32BE(20)], [320, 240]);
    await assert.rejects(run(['preview', 'camera.wvsp', '--camera', 'Missing', '--out', 'missing.png']), { code: 1 });
    await assert.rejects(readFile(path.join(this.user_data_path, 'missing.png')), { code: 'ENOENT' });

    await run(['export', project, '--format', 'stl', '--scale', '0.01', '--out', 'project.stl']);
    const stl = await readFile(path.join(this.user_data_path, 'project.stl'));
    const triangles = stl.readUInt32LE(80);
    assert.ok(triangles > 0);
    assert.equal(stl.length, 84 + triangles * 50);

    await run(['export', project, '--format', 'glb', '--out', 'project.glb']);
    const glb = await readFile(path.join(this.user_data_path, 'project.glb'));
    assert.equal(glb.toString('ascii', 0, 4), 'glTF');
    assert.equal(glb.readUInt32LE(4), 2);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.ok(model.meshes.some(({ primitives }) => primitives.some(({ attributes }) =>
      model.accessors[attributes.POSITION].count > 0)), 'Packaged GLB contains no generated geometry');
    console.log('Packaged CLI listed components and produced a 640×480 PNG, STL, and GLB with geometry.');
  }

  /**
   * Accumulates process output until the application announces its JSON IPC endpoint.
   * @param {unknown} data
   * @param {boolean} error_output
   * @param {string} expected_version
   * @returns {void}
   */
  onOutput(data, error_output, expected_version) {
    const text = data.toString();
    if(error_output) {
      process.stderr.write(text);
    } else {
      process.stdout.write(text);
    }
    this.output_buffer += text;
    const lines = this.output_buffer.split(/\r?\n/);
    this.output_buffer = lines.pop() ?? '';
    lines.forEach((line) => {
      const marker = 'WEBVSP_JSON_IPC ';
      const index = line.indexOf(marker);
      if(index >= 0 && !this.json_ipc_test) {
        const info = JSON.parse(line.slice(index + marker.length));
        this.json_ipc_test = this.testJsonIpc(info, expected_version);
        this.json_ipc_test.catch(() => this.child?.kill());
      }
    });
  }

  /**
   * Connects to the advertised IPC endpoint and exercises the running editor.
   * @param {object} info
   * @param {string} expected_version
   * @returns {Promise<unknown>}
   */
  testJsonIpc(info, expected_version) {
    return new Promise((resolve, reject) => {
      const socket = createConnection({ host: info.host, port: info.port });
      let buffer = '';
      let registered = false;
      const timeout = setTimeout(() => {
        socket.destroy();
        reject(new Error('Packaged JSON IPC test timed out.'));
      }, 30000);
      socket.setEncoding('utf8');
      socket.on('connect', () => {
        socket.write(
          `${JSON.stringify({
            destination: 'ServerIPC',
            action: 'register',
            data: { name: 'WebVSPPackagedTester', token: info.token }
          })}\n`
        );
      });
      socket.on('data', (data) => {
        buffer += data;
        const messages = buffer.split('\n');
        buffer = messages.pop() ?? '';
        messages.forEach((serialized) => {
          if(!serialized.trim()) {
            return;
          }
          const message = JSON.parse(serialized);
          if(message.action === 'register-ack' && !registered) {
            registered = true;
            socket.write(
              `${JSON.stringify({
                destination: 'MainWindow',
                action: 'eval',
                data: {
                  id: 'packaged-eval',
                  code: `(async () => {
                    await app.ready;
                    await app.wasm.ready;
                    const notices = new (${WEBVSP_NOTIFICATION_CHECKS})(app.ui.notifications);
                    const wait = async (read) => {
                      const deadline = Date.now() + 8000;
                      while(Date.now() < deadline) {
                        const value = read();
                        if(value) return value;
                        await new Promise((resolve) => setTimeout(resolve, 25));
                      }
                      throw new Error('Timed out waiting for ' + read);
                    };
                    const click = (selector) => {
                      const control = document.querySelector(selector);
                      if(!control?.getClientRects().length || control.disabled) {
                        throw new Error('Unavailable packaged GUI control ' + selector);
                      }
                      control.click();
                    };
                    await wait(() => !document.getElementById('splash'));
                    document.querySelector('.driver-popover-close-btn')?.click();
                    click('.sidebar-button[data-panel="geom"]');
                    const choose = (id, value) => {
                      const select = document.getElementById(id);
                      if(!select?.getClientRects().length || select.disabled) {
                        throw new Error('Unavailable packaged GUI control ' + id);
                      }
                      select.value = value;
                      if(select.value !== value) throw new Error('Missing option ' + value + ' in ' + id);
                      select.dispatchEvent(new Event('change', { bubbles: true }));
                    };
                    choose('add-geometry-type', 'primitive');
                    choose('add-primitive-shape', 'box');
                    click('#add-geometry');
                    const triangles = await wait(() => app.scene.modules.visibility.getVisibleMeshes()
                      .find((mesh) => mesh.userData.nodeId?.startsWith('box-'))?.geometry.index?.count / 3);
                    click('.sidebar-button[data-panel="info"]');
                    const version = await wait(() => document.getElementById('info-app-version')?.textContent
                      .match(/[0-9]+\\.[0-9]+\\.[0-9]+/)?.[0]);
                    setTimeout(() => click('#btn-close'), 250);
                    notices.verify();
                    return { version, triangles };
                  })()`
                }
              })}\n`
            );
            return;
          }
          if(message.action === 'register-error' || message.action === 'error') {
            clearTimeout(timeout);
            socket.destroy();
            reject(new Error(`Packaged JSON IPC rejected the tester: ${JSON.stringify(message.data)}`));
            return;
          }
          if(message.action === 'eval-result' && message.data?.id === 'packaged-eval') {
            clearTimeout(timeout);
            socket.end();
            const expected = { version: expected_version, triangles: 12 };
            if(!message.data.ok || JSON.stringify(message.data.value) !== JSON.stringify(expected)) {
              reject(new Error(`Packaged WebVSP returned an invalid result: ${JSON.stringify(message.data)}`));
              return;
            }
            console.log(`WEBVSP_PACKAGED_TEST ${JSON.stringify(message.data)}`);
            resolve(message.data);
          }
        });
      });
      socket.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }
}

await new WEBVSP_PACKAGED_TEST_RUNNER(process.argv[2]).run();
