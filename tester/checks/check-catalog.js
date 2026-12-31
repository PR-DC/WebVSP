/**
 * @file Validates the editor reference before publication and in regression tests.
 * @license LGPL-3.0-or-later
 */

import { enHelp } from '../../js/i18n/help/en.js';

/**
 * Checks the generated catalog directly against the source help and model types.
 */
export class WEBVSP_CATALOG_CHECKER {

  /**
   * Validates coverage and cross-links in both directions. Unknown controls
   * are also checked against the live DOM by the help inspector tests.
   * @param {object} catalog Generated reference.
   * @param {string[]} types Supported geometry kinds.
   * @returns {void} Throws on a missing binding or invalid reference.
   */
  static validate(catalog, types) {
    const keys = new Set();
    for(const [path, field] of Object.entries(catalog.fields)) {
      if(!field.tools?.length || field.tools.some((id) => !Object.hasOwn(catalog.tools, id))) {
        throw new Error('Missing workflow for ' + path);
      }
    }
    for(const [id, item] of Object.entries(catalog.controls)) {
      if(!item.description || item.description !== enHelp[item.key]) throw new Error('Missing help for ' + id);
      if(!Object.hasOwn(catalog.tools, item.tool)) throw new Error('Unknown tool for ' + id);
      for(const path of item.fields) {
        if(!Object.hasOwn(catalog.fields, path)) throw new Error('Unknown field ' + path + ' for ' + id);
        const field = catalog.fields[path];
        const kinds = catalog.tools[item.tool].components;
        if(field.component && kinds.length && !kinds.includes(field.component)) {
          throw new Error('Incompatible component for ' + id + ' and ' + path);
        }
      }
      keys.add(item.key);
    }
    for(const key of Object.keys(enHelp)) {
      if(!keys.has(key)) throw new Error('Missing control binding for ' + key);
    }
    for(const [id, tool] of Object.entries(catalog.tools)) {
      if(!tool.title || !tool.description || !tool.example || !tool.related?.length ||
        !Object.values(catalog.controls).some((c) => c.tool === id)) throw new Error('Incomplete tool ' + id);
      for(const name of tool.commands) {
        if(!Object.hasOwn(catalog.commands, name)) throw new Error('Unknown command ' + name + ' for ' + id);
      }
      for(const linked of tool.related) {
        if(!Object.hasOwn(catalog.tools, linked) || linked === id) throw new Error('Invalid related tool ' + linked);
      }
      for(const type of tool.components) {
        if(!types.includes(type)) throw new Error('Invalid component type ' + type);
      }
    }
  }
}
