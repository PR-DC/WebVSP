#!/usr/bin/env node
/**
 * @file WebVSP terminal commands for project validation, previews, and mesh export.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/** Parses project commands and returns their exit status to the host. */
export class WEBVSP_CLI {

  /** Terminal command help. */
  static help = [
    'Usage:',
    '  webvsp validate <model.wvsp> [--json] [--out <report.json>]',
    '  webvsp preview <model.wvsp> [--view iso|top|bottom|front|rear|left|right] [--out <image.png>]',
    '                 [--width <pixels>] [--height <pixels>]',
    '  webvsp export-glb <model.wvsp> [--out <model.glb>]'
  ].join('\n');

  /** Camera axes in the model coordinate system, viewed from the named side. */
  static views = Object.freeze({ iso: null, top: 'z', bottom: '-z', front: '-x', rear: 'x', left: 'y', right: '-y' });

  /**
   * Recognizes CLI options before the desktop window is created.
   * @param {string | undefined} argument First application argument.
   * @returns {boolean} Whether the argument starts a terminal command.
   */
  static handles(argument) {
    return ['validate', '--validate', 'preview', '--preview', 'export-glb', '--export-glb', 'help', '--help', '-h'].includes(argument);
  }

  /**
   * Resolves and checks an output filename without replacing the source project.
   * @param {string} input Absolute project path.
   * @param {string | undefined} filename Requested output path, if supplied.
   * @param {string} extension Required extension with its leading dot.
   * @returns {string} Absolute output path.
   */
  static outputPath(input, filename, extension) {
    const out = path.resolve(filename ?? path.format({ ...path.parse(input), base: '', ext: extension }));
    if(path.extname(out).toLowerCase() !== extension || out.toLowerCase() === input.toLowerCase()) {
      throw new Error('The output must be a separate ' + extension + ' file.');
    }
    return out;
  }

  /**
   * Validates command-line arguments and dispatches an operation.
   * @param {string[]} args Terminal arguments.
   * @param {((snapshot: object, options: object) => Promise<void>) | undefined} render Electron output handler.
   * @returns {Promise<number>} Exit status, where 0 is success, 1 is failure, and 2 is incorrect usage.
   */
  static async run(args, render) {
    const [command, ...flags] = args;
    if(!command || ['help', '--help', '-h'].includes(command)) {
      console.log(this.help);
      return 0;
    }
    const operation = command.replace(/^--/, '');
    let input;
    let values;
    let options;
    let reportPath;
    try {
      if(!['validate', 'preview', 'export-glb'].includes(operation)) {
        throw new Error(`Unknown command ${command}.`);
      }
      const format = operation === 'preview' ? 'png' : operation === 'export-glb' ? 'glb' : null;
      const parsed = parseArgs({
        args: flags,
        allowPositionals: true,
        options: format === 'png'
          ? { out: { type: 'string' }, view: { type: 'string', default: 'iso' },
              width: { type: 'string', default: '1200' }, height: { type: 'string', default: '800' } }
          : format === 'glb' ? { out: { type: 'string' } } : { json: { type: 'boolean' }, out: { type: 'string' } }
      });
      if(parsed.positionals.length !== 1) {
        throw new Error('Specify one WebVSP project path.');
      }
      input = path.resolve(parsed.positionals[0]);
      values = parsed.values;
      if(format) {
        options = { format, out: this.outputPath(input, values.out, '.' + format) };
      } else if(values.out !== undefined) {
        reportPath = this.outputPath(input, values.out, '.json');
      }
      if(format === 'png') {
        if(!Object.hasOwn(this.views, values.view)) {
          throw new Error(`Unknown view ${values.view}.`);
        }
        const width = Number(values.width);
        const height = Number(values.height);
        if(![values.width, values.height].every((value) => /^\d+$/.test(value))
          || ![width, height].every((value) => value >= 64 && value <= 4096)) {
          throw new Error('Width and height must be integers between 64 and 4096.');
        }
        Object.assign(options, { width, height, axis: this.views[values.view] });
      }
    } catch(error) {
      console.error(error.message);
      console.error(this.help);
      return 2;
    }

    let snapshot;
    let errors;
    try {
      const source = await readFile(input, 'utf8');
      const { WEBVSP_PROJECT_VALIDATOR } = await import('./project-validation.js');
      ({ snapshot, errors } = new WEBVSP_PROJECT_VALIDATOR().parse(source));
    } catch(error) {
      errors = [{ path: '$', message: error.message }];
    }
    try {
      if(values.json || reportPath) {
        const report = JSON.stringify({ valid: errors.length === 0, errors }, null, 2);
        if(reportPath) {
          await writeFile(reportPath, report + '\n');
        }
        if(values.json) {
          console.log(report);
        }
      } else if(errors.length) {
        for(const error of errors) {
          console.error(`${error.path}: ${error.message}`);
        }
      } else if(operation === 'validate') {
        console.log(`Valid WebVSP project: ${input}`);
      }
      if(errors.length) {
        return 1;
      }
      if(options) {
        if(!render) {
          const { default: electronPath } = await import('electron');
          return await new Promise((resolve, reject) => {
            const appRoot = new URL('../', import.meta.url);
            const outputArgs = [operation, input, '--out', options.out];
            if(options.format === 'png') {
              outputArgs.push('--view', values.view, '--width', values.width, '--height', values.height);
            }
            const child = spawn(electronPath, ['.', ...outputArgs], { cwd: appRoot, stdio: 'inherit', windowsHide: true });
            child.once('error', reject);
            child.once('exit', (code) => resolve(code ?? 1));
          });
        }
        await render(snapshot, options);
        console.log(options.out);
      }
      return 0;
    } catch(error) {
      console.error(error.message);
      return 1;
    }
  }
}

if(process.versions.electron === undefined && process.argv[1] && existsSync(process.argv[1])
  && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  process.exitCode = await WEBVSP_CLI.run(process.argv.slice(2), undefined);
}
