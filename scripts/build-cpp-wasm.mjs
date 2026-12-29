/**
 * @file Compiles the C++ geometry modules for the desktop and browser renderers.
 * @license LGPL-3.0-or-later
 */

import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

/**
 * Builds the Emscripten ES module and its companion WASM file.
 */
class WEBVSP_CPP_BUILD {

  /**
   * Compiles the shared geometry kernel.
   * @param {string} target Staging directory name, renderer or web.
   * @returns {Promise<void>} Finishes when both files have been emitted.
   */
  async run(target) {
    if(target !== 'renderer' && target !== 'web') {
      throw new Error('Expected a C++ build target of renderer or web.');
    }
    const output = path.join(root, 'dist', target, 'wasm');
    await mkdir(output, { recursive: true });
    if(process.argv.includes('--if-needed')) {
      const binaries = await Promise.all(['webvsp_cpp.js', 'webvsp_cpp.wasm'].map((file) =>
        stat(path.join(output, file)).catch(() => null)));
      const cpp = path.join(root, 'cpp');
      const inputs = (await readdir(cpp)).map((file) => path.join(cpp, file));
      inputs.push(fileURLToPath(import.meta.url));
      const times = await Promise.all(inputs.map(async (file) => (await stat(file)).mtimeMs));
      if(binaries.every((file) => file?.size && file.mtimeMs >= Math.max(...times))) {
        return;
      }
    }
    const env = { ...process.env };
    let executable = env.EMXX || 'em++';
    let prefix = [];
    if(process.platform === 'win32') {
      const sibling = path.resolve(root, '..', 'emsdk');
      if(!env.EMSDK && !env.EMXX && await stat(path.join(sibling, '.emscripten')).catch(() => null)) {
        env.EMSDK = sibling;
      }
      const script = env.EMXX && /\.py$/i.test(env.EMXX)
        ? env.EMXX
        : env.EMSDK && path.join(env.EMSDK, 'upstream', 'emscripten', 'em++.py');
      if(script && (!env.EMXX || /\.py$/i.test(env.EMXX))) {
        executable = env.EMSDK_PYTHON || 'python';
        prefix = [script];
        if(env.EMSDK && !env.EM_CONFIG) {
          env.EM_CONFIG = path.join(env.EMSDK, '.emscripten');
        }
      } else if(!env.EMXX) {
        throw new Error('Set EMSDK to the Emscripten SDK directory or EMXX to a compiler executable.');
      }
    }

    const sources = [
      'primitives.cpp', 'curve.cpp', 'duct.cpp', 'profile.cpp', 'airfoil.cpp', 'file-profile.cpp',
      'general-profile.cpp', 'sections.cpp', 'loft.cpp', 'cardinals.cpp', 'fuselage.cpp', 'propeller.cpp',
      'human-mesh.cpp', 'human-pose.cpp', 'human-rig.cpp', 'human-attachment.cpp', 'human-visibility.cpp',
      'wasm-bindings.cpp'
    ].map((name) => path.join(root, 'cpp', name));
    const build = await mkdtemp(path.join(output, '.cpp-build-'));
    try {
      const args = [
        ...prefix, ...sources, '-std=c++20', '-O2', '-ffp-contract=off', '--bind',
        '-sMODULARIZE=1', '-sEXPORT_ES6=1', '-sENVIRONMENT=web,node', '-sALLOW_MEMORY_GROWTH=1',
        '-o', path.join(build, 'webvsp_cpp.js')
      ];
      await new Promise((resolve, reject) => {
        const child = spawn(executable, args, { cwd: root, env, stdio: 'inherit', windowsHide: true });
        child.once('error', reject);
        child.once('exit', (code, signal) => {
          if(code === 0) {
            resolve();
          } else {
            reject(new Error('Emscripten exited with ' + (signal ?? code) + '.'));
          }
        });
      });
      // Create new files in the output directory so they inherit the renderer's read permissions.
      for(const name of ['webvsp_cpp.wasm', 'webvsp_cpp.js']) {
        const bytes = await readFile(path.join(build, name));
        const destination = path.join(output, name);
        await rm(destination, { force: true });
        await writeFile(destination, bytes);
      }
    } finally {
      await rm(build, { recursive: true, force: true });
    }
  }
}

await new WEBVSP_CPP_BUILD().run(process.argv[2]);
