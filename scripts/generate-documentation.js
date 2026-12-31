/**
 * @file Builds the searchable reference from the project schema, editor help and public commands.
 * @license LGPL-3.0-or-later
 */

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';
import { parse as parseHtml } from 'parse5';
import { enHelp } from '../js/i18n/help/en.js';
import { en } from '../js/i18n/en.js';
import { WEBVSP_CATALOG_CHECKER } from '../tester/checks/check-catalog.js';
import { WEBVSP_DOCUMENTATION_BINDINGS } from './documentation-bindings.js';
import { tools } from './documentation-tools.js';

/**
 * Builds a static reference. The renderer and CLI need neither a parser nor
 * the source tree. The source audit also exercises this builder in check mode.
 */
export class WEBVSP_REFERENCE_BUILDER {

  /**
   * Reads names and signatures from the syntax tree, retaining the adjacent
   * JSDoc for parameters and return values. Readiness guards are internal.
   * @param {string} code Source of the public command controller.
   * @returns {Record<string,object>} Public methods keyed by name.
   */
  static commands(code) {
    const comments = [];
    const tree = parse(code, { ecmaVersion: 'latest', sourceType: 'module', onComment: comments });
    const owner = tree.body.find((node) => node.declaration?.id?.name === 'WEBVSP_APP_COMMANDS');
    const commands = {};
    for(const method of owner.declaration.body.body) {
      const name = method.key.name;
      if(method.kind !== 'method' || ['requireReady', 'requireUi'].includes(name)) continue;
      const comment = comments.findLast((item) => item.end <= method.start);
      if(!comment?.value.startsWith('*') || code.slice(comment.end, method.start).trim()) {
        throw new Error('Missing command documentation for ' + name);
      }
      const lines = comment.value.split(/\r?\n/).map((line) => line.replace(/^\s*\*?\s?/, '').trim()).filter(Boolean);
      const start = lines.findIndex((line) => line.startsWith('@'));
      const description = lines.slice(0, start === -1 ? lines.length : start).join(' ');
      if(!description) throw new Error('Missing command description for ' + name);
      const signature = code.slice(method.key.start, method.value.body.start).trim().replace(/\s+/g, ' ');
      commands[name] = { signature, description, parameters: lines.slice(start === -1 ? lines.length : start) };
    }
    return commands;
  }

  /**
   * Describes dimensions in the model's own convention without choosing
   * physical units for the project. Family-dependent values keep their prose.
   * @param {string} owner Schema record.
   * @param {string} name Property name.
   * @param {string} description Model JSDoc.
   * @returns {string|undefined} Unit when meaningful and unambiguous.
   */
  static unit(owner, name, description) {
    if(owner === 'HumanAnthropometricParams') {
      const units = { stature: 'lengthUnit', mass: 'massUnit', volume: 'm³', bmi: 'kg/m²', age: 'years' };
      if(Object.hasOwn(units, name)) return units[name];
    }
    if(owner === 'MassProps' || owner === 'MassSettings') {
      if(/^i[xyz]{2}$/.test(name)) return 'mass × length²';
      if(['assignedMass', 'pointMass', 'mass'].includes(name)) return 'mass';
      if(name === 'volume') return 'length³';
      if(name === 'area') return 'length²';
      if(name === 'density') return 'mass per volume';
      if(name === 'massArea') return 'mass per area';
    }
    if(/degrees/i.test(description)) return 'degrees';
    if(/fraction|divided by (?:chord|tip radius|stature)|normalized by/i.test(description)) return 'fraction';
    if(/(?:model|local) (?:length )?units|local model lengths/i.test(description) || name === 'shellThickness') return 'model length';
    return undefined;
  }

  /**
   * Flattens component paths while preserving array boundaries and references
   * to the original schema. Children use the same record as the tree root.
   * @param {Record<string,object>} definitions Shared schema definitions.
   * @returns {Record<string,object>} All addressable properties.
   */
  static fields(definitions) {
    const result = {};
    const ref = (node) => (node.$ref ?? node.allOf?.[0].$ref ?? node.anyOf?.[0].$ref)?.split('/').pop();
    const visit = (owner, prefix, scope) => {
      const record = definitions[owner];
      for(const [name, rule] of Object.entries(record.properties)) {
        const id = prefix + name;
        if(!rule.description?.trim()) throw new Error('Undocumented field ' + id);
        const shape = rule.anyOf?.find((choice) => choice.type !== 'null') ?? rule;
        const child = ref(shape.items ?? shape);
        const target = definitions[child];
        let values = target;
        while(values?.allOf) values = definitions[ref(values)];
        const choices = values?.anyOf?.flatMap((choice) => choice.$ref ? definitions[ref(choice)].enum : [choice.const]);
        const type = shape.type ?? (target?.properties ? 'object' : typeof (rule.const ?? rule.enum?.[0] ?? values?.enum?.[0] ?? choices?.[0]));
        if(type === 'undefined') throw new Error('Missing type for ' + id);
        const info = { scope, owner, type, required: !!record.required?.includes(name), description: rule.description };
        if(child) info.reference = child;
        if(rule.anyOf?.some((choice) => choice.type === 'null')) info.nullable = true;
        if(type === 'number' || type === 'integer') info.unit = this.unit(owner, name, rule.description);
        if(values?.enum || choices) info.enum = values.enum ?? choices;
        for(const key of ['enum', 'const', 'default', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
          'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern', 'multipleOf']) {
          if(Object.hasOwn(rule, key)) info[key] = rule[key];
        }
        if(!shape.items?.$ref && shape.items) info.items = shape.items;
        if(scope === 'component') {
          const stem = id.split('.')[0];
          const kind = stem === 'rocketBody' ? 'rocket-body' : stem;
          if(definitions.GeometryType.enum.includes(kind)) info.component = kind;
        }
        result[id] = info;
        if(child && target?.properties && child !== owner) visit(child, id + (shape.items ? '[].' : '.'), scope);
      }
    };
    visit('WvspFile', '', 'project');
    visit('WvspGeometryData', '', 'component');
    return result;
  }

  /**
   * Keeps editor-only limits separate from project validation. In particular
   * HTML range limits only describe the current slider zoom. Number fields
   * may accept larger typed values and several station counters start at one.
   * @param {string} html Source editor document.
   * @param {Record<string,object>} controls Bindings to enrich with widget metadata.
   * @returns {void} Records static choices, numeric input rules and index bases.
   */
  static editorRules(html, controls) {
    const attrs = (node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    const visit = (node) => {
      if(node.tagName === 'input' || node.tagName === 'select') {
        const input = attrs(node);
        const id = input.id ?? input['data-help'];
        if(Object.hasOwn(controls, id)) {
          const editor = { type: input.type ?? node.tagName };
          if(editor.type === 'number') {
            if(input['data-positive'] !== undefined) editor.exclusiveMinimum = 0;
            else if(input.min !== undefined) editor.minimum = Number(input.min);
            if(input.max !== undefined) editor.maximum = Number(input.max);
            if(input.step && input.step !== 'any') editor.step = Number(input.step);
            if(['sect-index', 'xsec-index', 'rocket-station-index', 'propsec-index'].includes(id)) editor.indexBase = 1;
          } else if(editor.type === 'select') {
            const options = node.childNodes.filter((item) => item.tagName === 'option')
              .map((option) => attrs(option).value).filter((value) => value !== undefined);
            if(options.length) editor.choices = options;
          }
          controls[id].editor = editor;
        }
      }
      node.childNodes?.forEach(visit);
    };
    visit(parseHtml(html));
    controls['skin-index'].editor = { type: 'number', minimum: 1, indexBase: 1 };
  }

  /**
   * Adds reverse links. Record containers, optional data and cached values
   * belong to a workflow even when no widget edits that property directly.
   * @param {object} catalog Reference with model properties and control mappings.
   * @returns {void} Annotates every field with its owning tools.
   */
  static linkFields(catalog) {
    const groups = {
      version: 'files', geometries: 'files', tree: 'model', type: 'model', massSettings: 'surface',
      'renderCameras[]': 'render', 'renderLights[]': 'render',
      'renderPresets[]': 'render', 'renderEnvironments[]': 'render',
      xform: 'transform', appearance: 'appearance', massProps: 'mass', boolean: 'boolean',
      wing: 'wing', 'wing.sections': 'panels', 'wing.airfoils': 'airfoil', 'wing.controlSurfaces': 'control-surfaces',
      fuselage: 'fuselage', 'fuselage.xsecs': 'sections', rocketBody: 'rocket', bor: 'revolution', 'bor.xsecs': 'sections',
      'rocketBody.design.customNosePoints': 'curves', duct: 'duct', human: 'human', 'human.pose': 'pose',
      image: 'image', external: 'files', prop: 'propeller', 'prop.sections': 'blade', 'prop.curves': 'blade', 'prop.more': 'fold'
    };
    for(const kind of catalog.tools.primitives.components) groups[kind] = 'primitives';
    for(const [path, field] of Object.entries(catalog.fields)) {
      const direct = Object.entries(catalog.controls).filter(([, control]) => control.fields.includes(path));
      field.controls = direct.map(([key]) => key);
      field.tools = [...new Set(direct.map(([, control]) => control.tool))];
      if(!field.tools.length) {
        let group = path;
        while(!Object.hasOwn(groups, group) && group.includes('.')) group = group.slice(0, group.lastIndexOf('.'));
        let tool = groups[group];
        if(['AirfoilParams', 'CrossSectionParams', 'ProfilePoint'].includes(field.owner)) tool = 'airfoil';
        if(path.startsWith('fuselage.') && path.includes('.skinning')) tool = 'skinning';
        field.tools.push(tool);
      }
    }
  }

  /**
   * Formats workflows, control mappings and the public API as searchable Markdown.
   * @param {object} catalog Full machine-readable reference.
   * @returns {string} Portable Markdown with local heading links.
   */
  static markdown(catalog) {
    const tick = String.fromCharCode(96);
    const code = (text) => tick + text.replaceAll('|', '\\|') + tick;
    const links = (ids) => ids.map((id) => '[' + catalog.tools[id].title + '](#' + id + ')').join(' · ');
    const lines = [
      '<!-- Generated by npm run build:documentation. -->', '', '# WebVSP tools and automation', '',
      'Press H and click a control to inspect it. F1 explains a focused field. Escape exits inspection.',
      'Use these IDs with the renderer API or CLI. Download the [JSON catalog](documentation.json) or follow a field link for its type, defaults and limits.', '',
      '## Finding a field', '',
      'A control ID identifies an editor widget. A field path begins at the project or a component under ' +
        code('snapshot.geometries[id]') + '. Replace ' + code('[]') + ' with a zero-based index. Child tree nodes repeat the root structure.',
      'Use the active component type to choose among multiple destinations. A dash denotes an action, a calculated result or temporary UI state.',
      'Defaults are typical editor starting values. Required fields still have to be saved. Slider endpoints can differ from model limits.',
      'The editor metadata describes static choices and numeric input limits. Some options depend on the current component. ' +
        'A station counter with ' + code('indexBase') + ' equal to 1 shows the first item as 1. Its saved index is 0.', '',
      tick.repeat(3) + 'js', 'app.commands.listTools()', "app.commands.describeTool('boolean')",
      "app.commands.describeControl('plan-span')", "app.commands.describeField('wing.plan.span')",
      "app.commands.describeCommand('setBoolean')", "app.commands.searchHelp('thickness', { offset: 0, limit: 25 })", tick.repeat(3), '',
      tick.repeat(3) + 'sh', 'node js/cli.js docs tools', 'node js/cli.js docs tool boolean',
      'node js/cli.js docs control plan-span', 'node js/cli.js docs field wing.plan.span',
      'node js/cli.js docs command setBoolean', 'node js/cli.js docs search thickness --limit 10 --out matches.json', tick.repeat(3), '',
      'Lookups return null for an unknown ID. The CLI writes JSON, returning 1 for an unknown entry and 2 for invalid usage. ' +
        'Search matches all words and returns a total and up to 100 hits per page. Advance the offset by the number returned.',
      'Read the snapshot before editing. Keep IDs, arrays and dependent fields consistent. Applying a snapshot replaces the current project.', '',
      '## Workflows', '', links(Object.keys(catalog.tools)), ''
    ];
    for(const [id, tool] of Object.entries(catalog.tools)) {
      lines.push('### ' + id, '', '**' + tool.title + '**', '', tool.description, '', '**Example**', '', tool.example, '');
      if(tool.components.length) lines.push('Applies to ' + tool.components.map(code).join(', ') + '.', '');
      if(tool.commands.length) lines.push('Use ' + tool.commands.map(code).join(', ') + '.', '');
      lines.push('See also ' + links(tool.related) + '.', '', '| Control ID | Behavior | Saved fields |',
        '| --- | --- | --- |');
      for(const [key, item] of Object.entries(catalog.controls)) {
        if(item.tool !== id) continue;
        const paths = item.fields.map((path) => '[' + code(path) + '](model-properties.md#' +
          catalog.fields[path].owner.toLowerCase() + ')');
        lines.push('| ' + code(key) + ' | ' + item.description.replaceAll('|', '\\|') + ' | ' +
          (paths.join(', ') || '—') + ' |');
      }
      lines.push('');
    }
    lines.push('## Command reference', '', 'Call these methods on ' + code('app.commands') + ' in the renderer.', '');
    for(const command of Object.values(catalog.commands)) {
      lines.push('### ' + code(command.signature), '', command.description, '');
      if(command.parameters.length) lines.push(tick.repeat(3) + 'text', ...command.parameters, tick.repeat(3), '');
    }
    return lines.join('\n');
  }

  /**
   * Builds deterministic artifacts or fails when a checked-in copy is stale.
   * @param {boolean} check Whether to compare instead of writing.
   * @returns {Promise<void>} Resolves after validation and file processing.
   */
  static async run(check) {
    const read = (name) => readFile(new URL('../' + name, import.meta.url), 'utf8');
    const { definitions } = JSON.parse(await read('model.schema.json'));
    const types = definitions.GeometryType.enum;
    const catalog = { schema: 'webvsp-documentation-1', tools: structuredClone(tools),
      controls: new WEBVSP_DOCUMENTATION_BINDINGS().controls,
      fields: this.fields(definitions), commands: this.commands(await read('js/app-commands.js')) };
    this.editorRules(await read('js/index.html'), catalog.controls);
    for(const control of Object.values(catalog.controls)) {
      control.description = enHelp[control.key];
      const tool = catalog.tools[control.tool];
      if(control.fields.length && tool && !tool.commands.includes('getSnapshot')) {
        tool.commands.push('getSnapshot', 'applySnapshot');
      }
    }
    for(const [id, tool] of Object.entries(catalog.tools)) {
      tool.example = en['help.example.' + id];
      tool.components = tool.components === '*' ? types.filter((type) => type !== 'vehicle') : tool.components ?? [];
    }
    this.linkFields(catalog);
    WEBVSP_CATALOG_CHECKER.validate(catalog, types);
    // One record per line keeps reviews local to the changed controls or fields.
    const records = Object.entries(catalog).map(([key, group]) => {
      const encoded = typeof group === 'string' ? JSON.stringify(group) : '{\n' +
        Object.entries(group).map(([id, value]) => '    ' + JSON.stringify(id) + ': ' + JSON.stringify(value)).join(',\n') + '\n  }';
      return '  ' + JSON.stringify(key) + ': ' + encoded;
    });
    for(const [name, content] of [['docs/documentation.json', '{\n' + records.join(',\n') + '\n}\n'],
      ['docs/tools.md', this.markdown(catalog)]]) {
      if(check) {
        if((await read(name)).replace(/\r\n/g, '\n') !== content) throw new Error(name + ' is stale. Run npm run build:documentation.');
      } else {
        await writeFile(new URL('../' + name, import.meta.url), content);
      }
    }
    console.log(Object.entries(catalog).slice(1).map(([key, data]) => Object.keys(data).length + ' ' + key).join(', '));
  }
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await WEBVSP_REFERENCE_BUILDER.run(process.argv.includes('--check'));
}
