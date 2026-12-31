#!/usr/bin/env node

/**
 * @file WebVSP terminal commands for validation, buildability, previews, analysis, and mesh export.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/**
 * Parses project commands and returns their exit status to the host.
 */
export class WEBVSP_CLI {

  /**
   * Terminal command help.
   */
  static help = [
    'Usage:',
    '  webvsp docs [tools|tool <id>|control <id>|field <path>|command <name>|search <words>] [--out <file.json>]',
    '              [--offset <index>] [--limit <1-100>]',
    '  webvsp validate <model.wvsp> [--json] [--out <report.json>]',
    '  webvsp list-components <model.wvsp> [--out <components.json>]',
    '  webvsp preview <model.wvsp> [--view iso|top|bottom|front|rear|left|right | --camera <name>] [--out <image.png>]',
    '                 [--width <pixels>] [--height <pixels>]',
    '  webvsp export <model.wvsp> --format stl|glb [--scale <output-units-per-unit>] [--out <mesh>]',
    '  webvsp analyze <model.wvsp> [--scale <output-units-per-unit>]',
    '                 [--all] [--components <id,id,...>] [--format json|csv] [--decimal-comma] [--out <report>]',
    '  webvsp buildability <model.wvsp> --policy <requirements.json>',
    '                 [--scale <output-units-per-unit>] [--out <report.json>]'
  ].join('\n');

  /**
   * Camera axes in the model coordinate system, viewed from the named side.
   */
  static views = Object.freeze({ iso: null, top: 'z', bottom: '-z', front: '-x', rear: 'x', left: 'y', right: '-y' });

  /**
   * Recognizes CLI options before the desktop window is created.
   * @param {string | undefined} argument First application argument.
   * @returns {boolean} Whether the argument starts a terminal command.
   */
  static handles(argument) {
    return ['validate', '--validate', 'list-components', '--list-components', 'preview', '--preview', 'export', '--export',
      'export-stl', '--export-stl', 'export-glb', '--export-glb', 'analyze', '--analyze',
      'buildability', '--buildability', 'docs', '--docs',
      'help', '--help', '-h'].includes(argument);
  }

  /**
   * Queries the same JSON catalog as the interactive editor without opening
   * a project or loading WebAssembly.
   * @param {string[]} flags Arguments following docs.
   * @returns {Promise<number>} Zero on success, one for a missing entry or I/O failure.
   */
  static async documentation(flags) {
    const { values, positionals: [kind = 'tools', ...terms] } = parseArgs({
      args: flags, allowPositionals: true, options: {
        out: { type: 'string' }, offset: { type: 'string' }, limit: { type: 'string' }
      }
    });
    const methods = { tools: 'listTools', tool: 'describeTool', control: 'describeControl',
      field: 'describeField', command: 'describeCommand', search: 'searchHelp' };
    if(!Object.hasOwn(methods, kind) || (kind === 'search' ? !terms.length
      : values.offset !== undefined || values.limit !== undefined || terms.length !== (kind === 'tools' ? 0 : 1))) {
      throw new Error('Invalid documentation query.');
    }
    if(values.out && path.extname(values.out).toLowerCase() !== '.json') throw new Error('Choose a .json output path.');
    const { WEBVSP_DOCUMENTATION } = await import('./documentation.js');
    const result = WEBVSP_DOCUMENTATION[methods[kind]](terms.join(' '), {
      offset: Number(values.offset ?? 0), limit: Number(values.limit ?? 25)
    });
    if(result === null) {
      console.error('Unknown ' + kind + ' ' + terms[0]);
      return 1;
    }
    const json = JSON.stringify(result, null, 2);
    if(!values.out) console.log(json);
    else {
      try {
        await writeFile(values.out, json + '\n', 'utf8');
      } catch(error) {
        console.error(error.message);
        return 1;
      }
    }
    return 0;
  }

  /**
   * Lists component identifiers and saved mass settings without starting the renderer.
   * @param {object} snapshot Validated WebVSP project.
   * @returns {object} JSON-compatible component list.
   */
  static componentList(snapshot) {
    const components = [];
    const visit = (node, parentId, parentVisible) => {
      const visible = node.visible !== false;
      const effectiveVisible = parentVisible && visible;
      if(node.type !== 'vehicle') {
        const massProps = snapshot.geometries[node.id]?.massProps;
        components.push({
          id: node.id,
          label: node.label,
          type: node.type,
          parentId,
          visible,
          effectiveVisible,
          childIds: node.children.map(({ id }) => id),
          ...(massProps ? {
            massMode: massProps.construction ?? (massProps.shell ? 'shell' : 'auto'),
            massSource: massProps.massSource ?? (massProps.shell ? 'area' : 'density'),
            shellThickness: massProps.shellThickness ?? 0,
            usePreset: massProps.usePreset ?? false,
            assignedMass: massProps.assignedMass ?? 0,
            density: massProps.density,
            surfaceDensity: massProps.massArea,
            pointMass: massProps.pointMass
          } : {})
        });
      }
      node.children.forEach((child) => visit(child, node.id, effectiveVisible));
    };
    visit(snapshot.tree.root, null, true);
    return { schema: 'webvsp-component-list-1', componentCount: components.length, components };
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
   * @param {((snapshot: object, options: object) => Promise<object | void>) | undefined} render Electron output handler.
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
    let componentListPath;
    try {
      if(operation === 'docs') return await this.documentation(flags);
      if(!['validate', 'list-components', 'preview', 'export', 'export-stl', 'export-glb', 'analyze',
        'buildability'].includes(operation)) {
        throw new Error(`Unknown command ${command}.`);
      }
      let format = operation === 'preview' ? 'png'
        : operation === 'export-stl' ? 'stl'
          : operation === 'export-glb' ? 'glb'
          : operation === 'analyze' ? 'report'
            : operation === 'buildability' ? 'buildability' : null;
      const parsed = parseArgs({
        args: flags,
        allowPositionals: true,
        options: operation === 'list-components'
          ? { out: { type: 'string' } }
          : operation === 'export'
            ? { out: { type: 'string' }, scale: { type: 'string' }, format: { type: 'string' } }
          : format === 'png'
          ? { out: { type: 'string' }, view: { type: 'string' }, camera: { type: 'string' },
              width: { type: 'string' }, height: { type: 'string' } }
          : format === 'stl' || format === 'glb' ? { out: { type: 'string' }, scale: { type: 'string' } }
            : format === 'report'
              ? { out: { type: 'string' }, scale: { type: 'string' }, components: { type: 'string' },
                format: { type: 'string' }, all: { type: 'boolean' }, 'decimal-comma': { type: 'boolean' } }
              : format === 'buildability'
                ? { out: { type: 'string' }, scale: { type: 'string' }, policy: { type: 'string' } }
              : { json: { type: 'boolean' }, out: { type: 'string' } }
      });
      if(parsed.positionals.length !== 1) {
        throw new Error('Specify one WebVSP project path.');
      }
      input = path.resolve(parsed.positionals[0]);
      values = parsed.values;
      if(format === 'report' && !values.format && values.out) {
        values.format = path.extname(values.out).slice(1).toLowerCase();
      }
      if(operation === 'export') {
        if(!['stl', 'glb'].includes(values.format)) {
          throw new Error('Export format must be stl or glb.');
        }
        format = values.format;
      }
      if(format === 'png' || format === 'stl' || format === 'glb') {
        options = { format, out: this.outputPath(input, values.out, '.' + format) };
      } else if(format === 'report' || format === 'buildability') {
        options = {
          format,
          ...(values.out !== undefined ? { out: this.outputPath(input, values.out, values.format === 'csv' ? '.csv' : '.json') } : {})
        };
      } else if(operation === 'list-components' && values.out !== undefined) {
        componentListPath = this.outputPath(input, values.out, '.json');
      } else if(values.out !== undefined) {
        reportPath = this.outputPath(input, values.out, '.json');
      }
      if(format === 'png') {
        if(values.camera !== undefined) {
          if(values.view !== undefined || !values.camera.trim()) {
            throw new Error('Specify a camera name or a standard view.');
          }
          if((values.width === undefined) !== (values.height === undefined)) {
            throw new Error('Specify both width and height to override the saved camera resolution.');
          }
          options.camera = values.camera.trim();
          options.overrideSize = values.width !== undefined;
        }
        values.view ??= 'iso';
        values.width ??= '1200';
        values.height ??= '800';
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
      if(format === 'stl' || format === 'glb' || format === 'report' || format === 'buildability') {
        if(values.scale !== undefined) {
          const scale = Number(values.scale);
          if(!Number.isFinite(scale) || scale <= 0) {
            throw new Error('Scale must be a positive number of output units per model unit.');
          }
          options.scale = scale;
        }
      }
      if(format === 'report') {
        if(!['json', 'csv'].includes(values.format ?? 'json')) {
          throw new Error('Analysis format must be json or csv.');
        }
        options.csv = values.format === 'csv';
        options.decimalComma = values['decimal-comma'];
        options.includeHidden = values.all;
        if(values.components !== undefined) {
          const componentIds = [...new Set(values.components.split(',').map((value) => value.trim()).filter(Boolean))];
          if(!componentIds.length) {
            throw new Error('Components must contain at least one component ID.');
          }
          options.componentIds = componentIds;
        }
      }
      if(format === 'buildability') {
        if(!values.policy) {
          throw new Error('Buildability requires a JSON policy file.');
        }
        options.policyPath = path.resolve(values.policy);
        if(path.extname(options.policyPath).toLowerCase() !== '.json') {
          throw new Error('Buildability policy must be a .json file.');
        }
        if(options.out?.toLowerCase() === options.policyPath.toLowerCase()) {
          throw new Error('The buildability report must not replace its policy file.');
        }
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
      if(options?.format === 'buildability') {
        options.policy = JSON.parse(await readFile(options.policyPath, 'utf8'));
      }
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
      if(operation === 'list-components') {
        const output = JSON.stringify(this.componentList(snapshot), null, 2);
        if(componentListPath) {
          await writeFile(componentListPath, output + '\n');
          console.log(componentListPath);
        } else {
          console.log(output);
        }
        return 0;
      }
      if(options) {
        if(options.camera && !snapshot.renderCameras?.some((item) => item.name.trim() === options.camera)) {
          throw new Error('Unknown project camera ' + options.camera + '.');
        }
        if(!render) {
          const { default: electronPath } = await import('electron');
          return await new Promise((resolve, reject) => {
            const appRoot = new URL('../', import.meta.url);
            const rendererOperation = ['stl', 'glb'].includes(options.format)
              ? 'export-' + options.format : operation;
            const outputArgs = [rendererOperation, input];
            if(options.out) {
              outputArgs.push('--out', options.out);
            }
            if(options.format === 'png') {
              if(options.camera) outputArgs.push('--camera=' + options.camera);
              else outputArgs.push('--view', values.view);
              if(!options.camera || options.overrideSize) outputArgs.push('--width', values.width, '--height', values.height);
            }
            if(options.scale !== undefined) {
              outputArgs.push('--scale', String(options.scale));
            }
            if(options.csv) {
              outputArgs.push('--format', 'csv');
            }
            if(options.decimalComma) {
              outputArgs.push('--decimal-comma');
            }
            if(options.includeHidden) {
              outputArgs.push('--all');
            }
            if(options.componentIds?.length) {
              outputArgs.push('--components', options.componentIds.join(','));
            }
            if(options.policyPath) {
              outputArgs.push('--policy', options.policyPath);
            }
            const child = spawn(electronPath, ['.', ...outputArgs], { cwd: appRoot, stdio: 'inherit', windowsHide: true });
            child.once('error', reject);
            child.once('exit', (code) => resolve(code ?? 1));
          });
        }
        const output = await render(snapshot, options);
        if(['report', 'buildability'].includes(options.format) && !options.out) {
          console.log(options.csv ? output.trimEnd() : JSON.stringify(output, null, 2));
        } else {
          console.log(options.out);
        }
        if(options.format === 'buildability' && output?.summary?.passed !== true) {
          return 1;
        }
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
