/**
 * @file Validates the native WebVSP project shape and references.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import { migrateMassSettings } from './geometry/legacy-mass-settings.js';

/**
 * One project validation diagnostic.
 * @typedef {object} ProjectIssue
 * @property {string} path JSON Pointer to the field, with $ indicating the project root.
 * @property {string} message Explanation of the rejected value or relationship.
 */

/**
 * Checks a serialized snapshot without opening Electron or modifying the project.
 */
export class WEBVSP_PROJECT_VALIDATOR {

  /**
   * JSON Schema validation compiled once for this process.
   */
  static validateSchema = new Ajv({ allErrors: true, strictNumbers: true, ownProperties: true })
    .compile(JSON.parse(readFileSync(new URL('../model.schema.json', import.meta.url), 'utf8')));

  /**
   * Parses .wvsp JSON and returns an ordered list of errors.
   * @param {string} source The UTF-8 project text. A leading byte-order mark is accepted.
   * @returns {{snapshot: import('./types.js').WvspFile | null, errors: ProjectIssue[]}} Validation result.
   */
  parse(source) {
    let snapshot;
    try {
      snapshot = JSON.parse(source.replace(/^\uFEFF/, ''));
    } catch(error) {
      return { snapshot: null, errors: [{ path: '$', message: error.message }] };
    }
    snapshot = migrateMassSettings(snapshot);
    const validate = WEBVSP_PROJECT_VALIDATOR.validateSchema;
    if(!validate(snapshot)) {
      const errors = validate.errors.map(({ instancePath, keyword, params, message }) => {
        const property = params.additionalProperty ?? params.missingProperty;
        const location = property === undefined ? instancePath : instancePath + '/' + this.escape(property);
        return {
          path: location || '$',
          message: keyword === 'additionalProperties' ? 'Unknown property.' : message
        };
      });
      return { snapshot: null, errors };
    }
    const errors = this.checkRelationships(snapshot);
    return { snapshot: errors.length ? null : snapshot, errors };
  }

  /**
   * Escapes the two reserved characters in a JSON Pointer path segment.
   * @param {string} value Property name.
   * @returns {string} Escaped name.
   */
  escape(value) {
    return value.replaceAll('~', '~0').replaceAll('/', '~1');
  }

  /**
   * Checks node references, geometry kinds, and component-specific relationships.
   * @param {import('./types.js').WvspFile} snapshot Structurally valid project.
   * @returns {ProjectIssue[]} Validation errors.
   */
  checkRelationships(snapshot) {
    const errors = [];
    const report = (path, message) => errors.push({ path, message });
    const cameras = new Set();
    for(const [index, camera] of (snapshot.renderCameras ?? []).entries()) {
      const location = '/renderCameras/' + index;
      if(cameras.has(camera.name.trim())) report(location + '/name', 'Camera names must be unique.');
      cameras.add(camera.name.trim());
      if(camera.position.every((value, i) => value === camera.target[i])) {
        report(location + '/position', 'The camera must be away from its orbit target.');
      }
      if(!camera.up.some(Boolean)) report(location + '/up', 'Expected a nonzero up direction.');
    }
    const checkLights = (items, path) => {
      const lights = new Set();
      for(const [index, light] of items.entries()) {
        const location = path + '/' + index;
        if(lights.has(light.name.trim())) report(location + '/name', 'Light names must be unique.');
        lights.add(light.name.trim());
        if(light.position.every((value, i) => value === light.target[i])) {
          report(location + '/position', 'The light must be away from its target.');
        }
        if(!light.up.some(Boolean)) report(location + '/up', 'Expected a nonzero up direction.');
      }
    };
    checkLights(snapshot.renderLights ?? [], '/renderLights');
    const environments = new Set();
    for(const [index, env] of (snapshot.renderEnvironments ?? []).entries()) {
      const location = '/renderEnvironments/' + index;
      if(!env.name.trim() || environments.has(env.name)) report(location + '/name', 'Panorama names must be unique and nonblank.');
      environments.add(env.name);
      if(!/^[A-Za-z0-9+/]+={0,2}$/.test(env.data) || env.data.length % 4) report(location + '/data', 'Expected base64 HDR data.');
    }
    const presets = new Set();
    for(const [index, rig] of (snapshot.renderPresets ?? []).entries()) {
      const location = '/renderPresets/' + index;
      if(!rig.name.trim() || presets.has(rig.name.trim())) report(location + '/name', 'Lighting setup names must be unique and nonblank.');
      presets.add(rig.name.trim());
      checkLights(rig.lights, location + '/lights');
    }
    for(const key of ['renderPresets', 'renderCameras']) {
      for(const [index, item] of (snapshot[key] ?? []).entries()) {
        const hdr = item.options?.hdr;
        if(hdr && !environments.has(hdr)) report('/' + key + '/' + index + '/options/hdr', 'Unknown HDR panorama.');
      }
    }
    const nodes = new Map();
    const queue = [[snapshot.tree.root, '/tree/root']];
    while(queue.length) {
      const [node, location] = queue.pop();
      const isRoot = location === '/tree/root';
      if(isRoot && (node.id !== 'root' || node.type !== 'vehicle')) {
        report(location, 'The project root must have ID "root" and type "vehicle".');
      } else if(!isRoot && (node.id === 'root' || node.type === 'vehicle')) {
        report(location, 'The root ID and vehicle type are reserved for the project root.');
      }
      if(Object.hasOwn(Object.prototype, node.id) || node.id === 'prototype') {
        report(location + '/id', 'This ID is reserved.');
      }
      if(nodes.has(node.id)) {
        report(location + '/id', `Duplicate geometry ID "${node.id}".`);
      }
      nodes.set(node.id, node);
      for(let index = node.children.length - 1; index >= 0; index -= 1) {
        queue.push([node.children[index], location + '/children/' + index]);
      }
    }

    if(snapshot.tree.selectedId && !nodes.has(snapshot.tree.selectedId)) {
      report('/tree/selectedId', 'Selected ID does not exist in the geometry tree.');
    }
    for(const [kind, counter] of Object.entries(snapshot.tree.nextIndexByType ?? {})) {
      if(!Number.isSafeInteger(counter) || counter < 1) {
        report('/tree/nextIndexByType/' + kind, 'Expected a positive integer.');
      }
    }

    for(const [id, geometry] of Object.entries(snapshot.geometries)) {
      const location = '/geometries/' + this.escape(id);
      const node = nodes.get(id);
      if(!node || node.type === 'vehicle') {
        report(location, 'The parameters must refer to a component in the geometry tree.');
        continue;
      }
      if(geometry.type !== undefined && geometry.type !== node.type) {
        report(location + '/type', `Expected "${node.type}" to match the tree node.`);
      }
      for(const name of Object.keys(geometry)) {
        const allowedBlocks = node.type === 'rocket-body' ? ['rocketBody'] : [node.type];
        if(!['type', 'xform', 'appearance', 'massProps', 'surfaceType', ...allowedBlocks].includes(name)) {
          report(location + '/' + name, `This component uses the "${node.type}" parameter block.`);
        }
      }
      this.checkComponent(geometry, location, report);
    }
    for(const node of nodes.values()) {
      if(node.type === 'boolean') {
        const recipe = snapshot.geometries[node.id]?.boolean;
        const arity = ['cap', 'thicken'].includes(recipe?.operation) ? 1 : 2;
        if(!recipe || node.children.length !== arity || node.children.some((child) => child.type === 'image')) {
          report('/geometries/' + this.escape(node.id) + '/boolean', 'Supply one target for cap or thicken, or a target and a tool for a binary operation.');
        } else if(recipe.operation === 'thicken' ? !(recipe.thickness > 0) : recipe.thickness !== 0) {
          report('/geometries/' + this.escape(node.id) + '/boolean/thickness', 'Use a positive thickness for a wall and zero for other operations.');
        }
      }
      if(node.type === 'prop' && !snapshot.geometries[node.id]?.prop) {
        report('/geometries/' + this.escape(node.id) + '/prop', 'A propeller needs design, curves, sections, and folding parameters.');
      }
    }
    return errors;
  }

  /**
   * Checks array lengths and index relationships used by the mesh and editor.
   * @param {import('./types.js').WvspGeometryData} geometry Component parameters.
   * @param {string} location JSON Pointer to the component parameters.
   * @param {(path: string, message: string) => void} report Adds a validation diagnostic.
   * @returns {void}
   */
  checkComponent(geometry, location, report) {
    const wing = geometry.wing;
    if(wing?.airfoils && wing.airfoils.sections.length !== (wing.sections?.sections.length ?? 1) + 1) {
      report(location + '/wing/airfoils/sections', 'Supply one more airfoil than wing panels.');
    }
    const fuselage = geometry.fuselage?.xsecs;
    if(fuselage) {
      const positions = fuselage.sections.map(({ xLoc }) => xLoc);
      if(positions.length < 2 || positions[0] !== 0 || positions.at(-1) !== 1
        || positions.some((value, index) => index > 0 && value < positions[index - 1])) {
        report(location + '/fuselage/xsecs/sections', 'Supply at least two stations, ordered by xLoc from 0 to 1.');
      }
    }
    if(geometry.bor?.xsecs && geometry.bor.xsecs.sections.length !== 1) {
      report(location + '/bor/xsecs/sections', 'A body of revolution uses exactly one cross section.');
    }
    const prop = geometry.prop;
    if(prop?.sections?.sections.some((section, index, all) => index > 0 && section.radiusFrac < all[index - 1].radiusFrac)) {
      report(location + '/prop/sections/sections', 'Propeller stations must be ordered by radiusFrac.');
    }
    for(const [path, state] of [
      ['/wing/sections', wing?.sections],
      ['/wing/airfoils', wing?.airfoils],
      ['/fuselage/xsecs', fuselage],
      ['/bor/xsecs', geometry.bor?.xsecs],
      ['/prop/sections', prop?.sections]
    ]) {
      if(state) {
        if(state.activeIndex >= state.sections.length) {
          report(location + path + '/activeIndex', 'The active index must identify a section in this array.');
        }
        const ids = new Set();
        state.sections.forEach((section, index) => {
          if(section.id !== undefined) {
            if(ids.has(section.id)) {
              report(location + path + '/sections/' + index + '/id', 'Duplicate section ID.');
            }
            ids.add(section.id);
          }
        });
      }
    }
    if(geometry.image?.src && !geometry.image.src.startsWith('data:image/')) {
      report(location + '/image/src', 'Use an embedded image data URL.');
    }
    const external = geometry.external;
    if(external) {
      const { positions, indices } = external;
      if(positions.length % (indices.length ? 3 : 9)) {
        report(location + '/external/positions', 'Supply three coordinates per vertex and three vertices per unindexed triangle.');
      }
      if(indices.length % 3 || indices.some((index) => index >= positions.length / 3)) {
        report(location + '/external/indices', 'Supply three valid vertex indices per triangle.');
      }
    }
  }
}
