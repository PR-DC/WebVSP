/**
 * @file Live construction history for solid and surface operations.
 * @license LGPL-3.0-or-later
 */

import { WEBVSP_BOOLEAN_MESH } from './boolean-mesh.js';
import { cloneMassPropsDefaults, cloneXformDefaults } from './geometry-defaults.js';

/** @typedef {import('../ui/geometry-browser-panel.js').GeometryNode} GeometryNode */

/** @typedef {import('../types.js').BooleanParams} BooleanParams */

/**
 * Owns the editable construction tree. A source has at most one immediate
 * owner, so updating it requires rebuilding only its chain of ancestors.
 */
export class WEBVSP_BOOLEANS {

  /**
   * Shared native solid kernel, initialized alongside the geometry WASM.
   * @type {object|null}
   */
  kernel = null;

  /**
   * Ordered children of each operation, indexed by result ID.
   * @type {Map<string,string[]>}
   */
  inputs = new Map();

  /**
   * Immediate consuming operation of each input.
   * @type {Map<string,string>}
   */
  owners = new Map();

  /**
   * Current failures following a source edit, indexed by result ID.
   * @type {Map<string,string>}
   */
  errors = new Map();

  /**
   * Connects live construction updates to the current project and scene.
   * @param {import('../state.js').AppState} state Project geometry.
   * @param {import('../scene/scene.js').Scene} scene Render and analysis meshes.
   * @param {object} mesh Shared mesh update functions.
   */
  constructor(state, scene, mesh) {
    this.state = state;
    this.scene = scene;
    this.mesh = mesh;
  }

  /**
   * Converts a native or input error into a localized diagnostic key.
   * @param {Error} error Evaluation failure.
   * @returns {string} Known reason for the editor.
   */
  static reason(error) {
    return ['empty', 'inputs', 'thickness', 'density', 'open'].includes(error.message) ? error.message : 'topology';
  }

  /**
   * Validates independent operation settings before changing the tree.
   * @param {BooleanParams} recipe Requested settings.
   * @param {number} count Ordered operand count.
   * @returns {void}
   */
  static validate(recipe, count) {
    const { operation, thickness, suppressed } = recipe;
    if(!['union', 'subtract', 'intersect', 'trim', 'trimInside', 'cap', 'thicken'].includes(operation)
      || count !== (['cap', 'thicken'].includes(operation) ? 1 : 2) || typeof suppressed !== 'boolean') {
      throw new Error('inputs');
    }
    if(!Number.isFinite(thickness) || (operation === 'thicken' ? thickness <= 0 : thickness !== 0)) {
      throw new Error('thickness');
    }
  }

  /**
   * Returns a result's settings without allocating a component during load.
   * @param {string} id Result ID.
   * @returns {BooleanParams|undefined} Current recipe.
   */
  settings(id) {
    return this.state.geometryById.get(id)?.boolean;
  }

  /**
   * Links a loaded or newly created node. No triangle buffers are serialized.
   * @param {GeometryNode} node Operation and its ordered input subtrees.
   * @returns {void}
   */
  bind(node) {
    const ids = node.children.map((child) => child.id);
    WEBVSP_BOOLEANS.validate(this.state.geometryById.get(node.id).boolean, ids.length);
    this.inputs.set(node.id, ids);
    for(const { id, visible } of node.children) {
      this.owners.set(id, node.id);
      this.scene.setBooleanInput(id, true);
      this.scene.setGeometryVisible(id, visible);
    }
  }

  /**
   * Builds a candidate before committing it to the editor or history.
   * @param {BooleanParams} recipe Requested operation.
   * @param {string[]} ids Ordered inputs.
   * @returns {import('./boolean-mesh.js').OperationMesh} Validated result.
   */
  evaluate(recipe, ids) {
    WEBVSP_BOOLEANS.validate(recipe, ids.length);
    if(!this.kernel || new Set(ids).size !== ids.length || ids.some((id, i) =>
      (this.errors.has(id) && (!recipe.suppressed || i === 0)) || this.state.geometryById.get(id)?.type === 'image')) {
      throw new Error('inputs');
    }
    return WEBVSP_BOOLEAN_MESH.evaluate(this.kernel, recipe, ids.map((id) => this.scene.getGeometryRender(id)));
  }

  /**
   * Returns the target's local or active project skin properties for a new result.
   * @param {string} id Target ID.
   * @returns {{density:number,shellThickness:number}} Density and thickness in model units.
   */
  material(id) {
    const props = this.state.geometryById.get(id)?.massProps ?? cloneMassPropsDefaults();
    if(props.usePreset && this.mesh.refreshMass(id)?.construction === 'shell') {
      return {
        density: this.state.massSettings.density ?? 0,
        shellThickness: this.state.massSettings.shellThickness ?? 0
      };
    }
    return { density: props.density, shellThickness: props.shellThickness };
  }

  /**
   * Sets the result's local density without changing its inputs or reevaluating
   * the mesh. Keep the current gauge when detaching a shared skin preset.
   * @param {string} id Result component.
   * @param {number} density Nonnegative mass per cubic model length.
   * @returns {void}
   */
  setDensity(id, density) {
    const props = this.state.geometryById.get(id).massProps;
    if(props.usePreset) {
      props.shellThickness = this.material(id).shellThickness;
      props.usePreset = false;
    }
    props.massSource = 'density';
    props.density = density;
  }

  /**
   * Installs a preflighted result. Density follows the target initially,
   * while point loads and assigned masses are never duplicated.
   * @param {GeometryNode} node New or existing result.
   * @param {BooleanParams} recipe Operation settings.
   * @param {import('./boolean-mesh.js').OperationMesh} data Evaluated mesh.
   * @param {number} [density] Local result density in mass per cubic model unit.
   * @returns {void}
   */
  install(node, recipe, data, density) {
    const target = this.state.geometryById.get(node.children[0].id);
    const existing = this.state.geometryById.get(node.id);
    if(existing) {
      this.release(node.id);
      existing.boolean = { ...recipe };
    } else {
      const props = { ...cloneMassPropsDefaults(), ...this.material(node.children[0].id) };
      this.state.geometryById.set(node.id, {
        type: 'boolean', boolean: { ...recipe }, xform: cloneXformDefaults(),
        appearance: structuredClone(target.appearance), massProps: props
      });
    }
    if(density !== undefined) this.setDensity(node.id, density);
    this.bind(node);
    this.rebuild(node.id, data);
  }

  /**
   * Replaces stale geometry even on failure. Editing an operand back to a valid
   * state recovers the result and every dependent operation automatically.
   * @param {string} id Operation ID.
   * @param {import('./boolean-mesh.js').OperationMesh} [data] Optional preflight output.
   * @returns {void}
   */
  rebuild(id, data) {
    const entry = this.state.geometryById.get(id);
    if(!this.kernel || !entry?.boolean) {
      return;
    }
    const previous = this.errors.get(id);
    try {
      data ??= this.evaluate(entry.boolean, this.inputs.get(id));
      this.errors.delete(id);
    } catch(error) {
      this.errors.set(id, WEBVSP_BOOLEANS.reason(error));
      data = { positions: new Float32Array(), indices: new Uint32Array(), sources: [] };
    }
    this.scene.updateGeometryMesh(id, data.positions, data.indices, undefined, entry.appearance, undefined, { normals: data.normals });
    const render = this.scene.getGeometryRender(id);
    render.mesh.geometry.userData.faceSources = data.sources;
    render.booleanError = this.errors.get(id);
    this.mesh.applyXformToRender(id);
    this.scene.updateStatsMesh();
    if(previous !== this.errors.get(id)) {
      document.dispatchEvent(new CustomEvent('webvsp:boolean-status', { detail: id }));
    }
  }

  /**
   * Rebuilds a consuming result after all transformed source instances exist.
   * @param {string} id Edited source or result.
   * @returns {void}
   */
  changed(id) {
    const parent = this.owners.get(id);
    if(parent) {
      if(!this.scene.getGeometryRender(id)?.booleanInput) {
        this.scene.setBooleanInput(id, true);
      }
      this.rebuild(parent);
    }
  }

  /**
   * Restores the user's own visibility when an operation is dissolved.
   * @param {string} id Result to unlink.
   * @returns {void}
   */
  release(id) {
    for(const input of this.inputs.get(id) ?? []) {
      this.owners.delete(input);
      this.scene.setBooleanInput(input, false);
    }
    this.inputs.delete(id);
    this.errors.delete(id);
  }

  /**
   * Clears all transient links when replacing the complete project.
   * @returns {void}
   */
  clear() {
    this.inputs.clear();
    this.owners.clear();
    this.errors.clear();
  }
}
