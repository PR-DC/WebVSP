/**
 * @file Read-only lookups shared by CLI, renderer automation and contextual Info.
 * @license LGPL-3.0-or-later
 */

import catalog from '../docs/documentation.json' with { type: 'json' };

// The inspector and its coverage check use the same records as automation.
export { catalog };

/**
 * @typedef {object} DocumentationHit
 * @property {string} kind Tool, control, field or command.
 * @property {string} id Stable lookup key.
 * @property {string} description English summary for search results.
 */

/**
 * The catalog has no dependency on a selected model, a DOM or a running
 * Electron instance. Return independent records to automation callers.
 */
export class WEBVSP_DOCUMENTATION {

  /**
   * Lists tools in workflow order, including their applicable project types.
   * @returns {object[]} Short summaries without nested control records.
   */
  static listTools() {
    return Object.entries(catalog.tools).map(([id, { title, description, components }]) =>
      ({ id, title, description, components: [...components] }));
  }

  /**
   * Looks up a workflow with all of its controls and public command names.
   * @param {string} id Stable tool ID, for example boolean.
   * @returns {object|null} Full tool or null for an unknown ID.
   */
  static describeTool(id) {
    if(!Object.hasOwn(catalog.tools, id)) return null;
    const tool = catalog.tools[id];
    const controls = Object.entries(catalog.controls).filter(([, item]) => item.tool === id)
      .map(([key, item]) => ({ id: key, description: item.description, fields: item.fields }));
    return structuredClone({ id, ...tool, controls });
  }

  /**
   * Resolves an editor ID including slider and generated coefficient variants.
   * @param {string} id Stable control ID, optionally prefixed with a hash.
   * @returns {object|null} Help, applicable fields and usage, or null.
   */
  static describeControl(id) {
    id = String(id).replace(/^#/, '').replace(/-range$/, '').replace(/(-cst-(?:upper|lower))-\d+$/, '$1');
    if(!Object.hasOwn(catalog.controls, id)) return null;
    const control = catalog.controls[id];
    const tool = catalog.tools[control.tool];
    const properties = Object.fromEntries(control.fields.map((key) => [key, catalog.fields[key]]));
    const kinds = Object.values(properties).map((field) => field.component);
    const components = kinds.length && kinds.every(Boolean) ? [...new Set(kinds)] : tool.components;
    return structuredClone({ id, ...control, components, commands: tool.commands, workflow: tool.description,
      example: tool.example, related: tool.related, properties });
  }

  /**
   * Accepts component-relative paths, indexed arrays or full snapshot paths.
   * No expression is evaluated. Tree children share the root node definition.
   * @param {string} path Project or component property path.
   * @returns {object|null} Schema rules, source controls, commands and example.
   */
  static describeField(path) {
    const id = String(path).replace(/^snapshot\./, '').replace(/^geometries(?:\[[^\]]+\]|\.[^.]+)\./, '')
      .replace(/\[\d+\]/g, '[]').replace(/^tree\.root(?:\.children\[\])+/, 'tree.root');
    if(!Object.hasOwn(catalog.fields, id)) return null;
    const field = catalog.fields[id];
    const { tools } = field;
    const commands = ['getSnapshot', 'applySnapshot'];
    if(id.startsWith('massProps.')) {
      commands.push('getComponentMassSettings');
      if(!['massProps.area', 'massProps.mass', 'massProps.volume'].includes(id)) commands.push('setComponentMassSettings');
    }
    if(id.startsWith('boolean.')) commands.push('setBoolean');
    const expression = (field.scope === 'component' ? 'app.commands.getSnapshot().geometries[id].' : 'app.commands.getSnapshot().')
      + id.replaceAll('[]', '[0]');
    const usage = tools.map((tool) => ({ tool, behavior: catalog.tools[tool].description, example: catalog.tools[tool].example }));
    return structuredClone({ id, ...field, commands, example: expression, usage,
      related: [...new Set(tools.flatMap((tool) => catalog.tools[tool].related))].filter((tool) => !tools.includes(tool)) });
  }

  /**
   * Retrieves the current command signature and parameter documentation.
   * @param {string} name Public app.commands method.
   * @returns {object|null} Command metadata or null.
   */
  static describeCommand(name) {
    return Object.hasOwn(catalog.commands, name) ? structuredClone(catalog.commands[name]) : null;
  }

  /**
   * Case-insensitive AND search. Bound each result page below the JSON IPC
   * limit so clients can retrieve all matches without silent truncation.
   * @param {string} query Words, property path or control ID.
   * @param {{offset?:number,limit?:number}} [options] Zero-based offset and page size, default 25, maximum 100.
   * @returns {{total:number,offset:number,limit:number,results:DocumentationHit[]}} Ranked matches.
   */
  static searchHelp(query, { offset = 0, limit = 25 } = {}) {
    if(!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Use a nonnegative offset and a limit from 1 to 100.');
    }
    const text = String(query).trim().toLowerCase();
    const words = text.split(/\s+/);
    const hits = [];
    for(const [kind, entries] of Object.entries(catalog)) {
      if(!['tools', 'controls', 'fields', 'commands'].includes(kind)) continue;
      for(const [id, item] of Object.entries(entries)) {
        const name = id.toLowerCase();
        const target = [id, item.title, item.tool, item.description, item.example, item.fields?.join(' '),
          item.unit, item.enum?.join(' '), item.signature].join(' ').toLowerCase();
        if(words.every((word) => target.includes(word))) {
          const rank = name === text ? 0 : name.startsWith(text) ? 1 : name.includes(text) ? 2 : 3;
          hits.push({ rank, kind: kind.slice(0, -1), id, description: item.description });
        }
      }
    }
    hits.sort((a, b) => a.rank - b.rank);
    const results = hits.slice(offset, offset + limit).map(({ kind, id, description }) => ({ kind, id, description }));
    return { total: hits.length, offset, limit, results };
  }
}
