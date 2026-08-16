/**
 * @file WebVSP run packaged tests script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Runs a production executable and checks its live renderer through JSON IPC.
 */
class WEBVSP_PACKAGED_TEST_RUNNER {

  constructor(executable_path) {
    this.executable_path = path.resolve(executable_path);
    this.output_buffer = '';
    this.json_ipc_test = null;
    this.child = null;
    this.user_data_path = null;
  }

  async run() {
    const package_data = JSON.parse(await readFile(path.join(process.cwd(), 'package.json'), 'utf8'));
    this.user_data_path = await mkdtemp(path.join(tmpdir(), 'WebVSP-packaged-test-'));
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
    } finally {
      if(this.child && !this.child.killed) {
        this.child.kill();
      }
      await rm(this.user_data_path, { recursive: true, force: true });
    }
  }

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
        this.json_ipc_test = this.testJsonIpcAccess(info, expected_version);
        this.json_ipc_test.catch(() => this.child?.kill());
      }
    });
  }

  async testJsonIpcAccess(info, expected_version) {
    await this.testRejectedCredentials(info);
    return this.testJsonIpc(info, expected_version);
  }

  testRejectedCredentials(info) {
    return new Promise((resolve, reject) => {
      const socket = createConnection({ host: info.host, port: info.port });
      let buffer = '';
      const timeout = setTimeout(() => {
        socket.destroy();
        reject(new Error('Packaged JSON IPC accepted or ignored invalid credentials.'));
      }, 10000);
      socket.setEncoding('utf8');
      socket.on('connect', () => {
        socket.write(
          `${JSON.stringify({
            destination: 'ServerIPC',
            action: 'register',
            data: { name: 'WebVSPUnauthorizedTester', token: `${info.token}-invalid` }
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
          if(message.action === 'register-error') {
            clearTimeout(timeout);
            socket.destroy();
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
                  code: "(async () => { await app.ready; const info = await app.bridge.getAppInfo(); setTimeout(() => app.bridge.windowControls?.close(), 250); return { status: app.status, version: info.version, graph: app === window.app }; })()"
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
            const expected = { status: 'ready', version: expected_version, graph: true };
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
