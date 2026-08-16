/**
 * @file WebVSP run gui tests script
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { spawn } from 'node:child_process';
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import path from 'node:path';
import electronPath from 'electron';

/**
 * Runs the Electron GUI tester and validates its renderer-produced result.
 */
class WEBVSP_GUI_TEST_RUNNER {

  constructor() {
    this.result_path = path.join(process.cwd(), 'dist', 'test-result.json');
    this.wasm_fixture_path = path.join(process.cwd(), 'tester', 'fixtures', 'webvsp_wasm.js');
    this.wasm_output_path = path.join(process.cwd(), 'dist', 'renderer', 'wasm', 'webvsp_wasm.js');
    this.output_buffer = '';
    this.json_ipc_test = null;
    this.json_ipc_port_blocker = null;
  }

  async run() {
    await rm(this.result_path, { force: true });
    await mkdir(path.dirname(this.wasm_output_path), { recursive: true });
    await copyFile(this.wasm_fixture_path, this.wasm_output_path);
    await this.blockFirstJsonIpcPort();
    let exitCode;
    try {
      exitCode = await new Promise((resolve, reject) => {
        const child = spawn(electronPath, ['.', '--test-app'], {
          cwd: process.cwd(),
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: false
        });
        child.stdout.on('data', (data) => this.onOutput(data, false));
        child.stderr.on('data', (data) => this.onOutput(data, true));
        child.once('error', reject);
        child.once('exit', (code) => resolve(code ?? 1));
      });
    } finally {
      if(this.json_ipc_port_blocker) {
        await new Promise((resolve) => this.json_ipc_port_blocker.close(resolve));
      }
    }

    if(!this.json_ipc_test) {
      throw new Error('Electron did not publish JSON IPC connection information.');
    }
    await this.json_ipc_test;

    let result;
    try {
      result = JSON.parse(await readFile(this.result_path, 'utf8'));
    } catch(error) {
      throw new Error(`Electron exited without a GUI test result: ${String(error)}`);
    }
    console.log(`WEBVSP_TEST_RESULT ${JSON.stringify(result)}`);
    if(exitCode !== 0 || Number(result.failed ?? 1) !== 0) {
      process.exitCode = 1;
    }
  }

  blockFirstJsonIpcPort() {
    return new Promise((resolve) => {
      const server = createServer();
      server.once('error', () => resolve(false));
      server.listen(4000, '127.0.0.1', () => {
        this.json_ipc_port_blocker = server;
        resolve(true);
      });
    });
  }

  onOutput(data, errorOutput) {
    const text = data.toString();
    if(errorOutput) {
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
        this.json_ipc_test = this.testJsonIpc(info);
        this.json_ipc_test.catch(() => undefined);
      }
    });
  }

  testJsonIpc(info) {
    return new Promise((resolve, reject) => {
      if(!Number.isInteger(info.port) || info.port < 4000 || info.port > 4999) {
        reject(new Error(`JSON IPC selected an invalid port: ${String(info.port)}`));
        return;
      }
      if(this.json_ipc_port_blocker && info.port === 4000) {
        reject(new Error('JSON IPC did not skip the occupied first port.'));
        return;
      }
      const socket = createConnection({ host: info.host, port: info.port });
      let buffer = '';
      let registered = false;
      const timeout = setTimeout(() => {
        socket.destroy();
        reject(new Error('JSON IPC end-to-end test timed out.'));
      }, 10000);
      socket.setEncoding('utf8');
      socket.on('connect', () => {
        socket.write(
          `${JSON.stringify({
            destination: 'ServerIPC',
            action: 'register',
            data: { name: 'WebVSPTester', token: info.token }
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
                  id: 'runner-eval',
                  code: "(async () => { await app.ready; const original = app.state.displayMode; app.state.displayMode = 'wireframe'; const value = app.state.displayMode; app.state.displayMode = original; return { status: app.status, value, graph: app === window.app }; })()"
                }
              })}\n`
            );
            return;
          }
          if(message.action === 'register-error' || message.action === 'error') {
            clearTimeout(timeout);
            socket.destroy();
            reject(new Error(`JSON IPC rejected the tester: ${JSON.stringify(message.data)}`));
            return;
          }
          if(message.action === 'eval-result' && message.data?.id === 'runner-eval') {
            clearTimeout(timeout);
            socket.end();
            const expected = { status: 'ready', value: 'wireframe', graph: true };
            if(!message.data.ok || JSON.stringify(message.data.value) !== JSON.stringify(expected)) {
              reject(new Error(`JSON IPC returned an invalid result: ${JSON.stringify(message.data)}`));
              return;
            }
            console.log(`WEBVSP_JSON_IPC_TEST ${JSON.stringify(message.data)}`);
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

await new WEBVSP_GUI_TEST_RUNNER().run();
