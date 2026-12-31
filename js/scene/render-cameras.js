/**
 * @file Named project cameras and reproducible render settings.
 * @license LGPL-3.0-or-later
 */

import { renderOptions } from './render-settings.js';
import { renderSizes } from './render-view.js';

/** @typedef {import('../types.js').RenderCamera} RenderCamera */

/**
 * Manages project camera records separately from the active orbit camera.
 */
export class WEBVSP_RENDER_CAMERAS {

  /**
   * Connects the project library to the orbit camera and scene controls.
   * @param {import('./scene.js').WEBVSP_SCENE} scene Shared Design and Render viewport.
   */
  constructor(scene) {
    this.scene = scene;

    /** @type {RenderCamera[]} */
    this.items = [];
    this.onChange = () => {};
  }

  /**
   * Replaces the library on load, undo or redo. Browser file drops can bypass
   * CLI validation, so never apply invalid coordinates to the live camera.
   * @param {RenderCamera[]} [items] Optional version 1 project records.
   * @returns {void}
   */
  load(items) {
    this.items = [];
    const vector = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
    for(const item of Array.isArray(items) ? items : []) {
      const name = typeof item?.name === 'string' && item.name.trim();
      if(!name || name.length > 80 || this.items.some((entry) => entry.name === name)) continue;
      if(!vector(item.position) || !vector(item.target) || !vector(item.up) ||
        item.position.every((v, i) => v === item.target[i]) || !item.up.some(Boolean) ||
        !['perspective', 'orthographic'].includes(item.projection) ||
        !Number.isFinite(item.fov) || item.fov < 10 || item.fov > 120 ||
        !Number.isFinite(item.zoom) || item.zoom <= 0 ||
        !Object.hasOwn(renderSizes, item.resolution) || !['studio', 'path'].includes(item.engine) ||
        !['studio', 'day', 'sunset'].includes(item.light) || typeof item.floor !== 'boolean' ||
        !Number.isFinite(item.exposure) || Math.abs(item.exposure) > 4 ||
        !Number.isInteger(item.samples) || item.samples < 1 || item.samples > 4096) continue;
      this.items.push({ ...structuredClone(item), name });
    }
    this.onChange();
  }

  /**
   * Captures the live shot without committing it to project history.
   * @param {string} [name] Empty for an unsaved editor view.
   * @returns {RenderCamera} Independent snapshot.
   */
  snapshot(name = '') {
    const { view, camera, core, renderView } = this.scene.modules;
    view.stopMotion();
    const eye = camera.getCamera();
    return {
      name, position: eye.position.toArray(), target: core.controls.target.toArray(), up: eye.up.toArray(),
      projection: eye.isPerspectiveCamera ? 'perspective' : 'orthographic',
      fov: core.perspectiveCamera.fov, zoom: eye.zoom,
      resolution: renderView.resolution, engine: renderView.engine, light: renderView.light,
      exposure: renderView.exposure, floor: renderView.floor, samples: renderView.limit, options: { ...renderView.options }
    };
  }

  /**
   * Creates a camera or explicitly replaces an existing record, including its name.
   * @param {string} name New camera name.
   * @param {string} [replace] Existing name to update.
   * @returns {boolean} False on missing, blank or conflicting names.
   */
  save(name, replace) {
    const index = replace === undefined ? this.items.length : this.items.findIndex((item) => item.name === replace);
    if(index < 0 || typeof name !== 'string') return false;
    name = name.trim();
    if(!name || name.length > 80 || this.items.some((item, i) => i !== index && item.name === name)) return false;
    const shot = this.snapshot(name);
    const setup = this.scene.modules.renderSetup;
    if(setup.active && setup.shot) {
      // Update changes shot settings without replacing a rigged camera with
      // the observer. Add always captures a new eye at the editor position.
      if(replace === setup.shot.name) {
        for(const key of ['position', 'target', 'up']) shot[key] = [...setup.shot[key]];
      }
      Object.assign(shot, setup.lens);
    }
    this.items[index] = shot;
    this.scene.app.ui.history.commitNow();
    if(setup.active) {
      setup.select(shot);
      if(replace === undefined) setup.frameNewCamera();
    } else this.onChange(name);
    return true;
  }

  /**
   * Recalls a shot without changing the saved camera preference or starting a job.
   * @param {string} name Saved camera to activate.
   * @returns {boolean} Whether the camera exists.
   */
  recall(name) {
    const item = this.items.find((entry) => entry.name === name);
    if(!item) return false;
    const setup = this.scene.modules.renderSetup;
    if(setup.active) setup.select(item, true);
    else {
      this.applySettings(item);
      this.applyPose(item);
      this.onChange(item.name);
    }
    return true;
  }

  /**
   * Restores the non-geometric output settings for the selected shot.
   * @param {RenderCamera} item Shot including output and lighting settings.
   * @returns {void}
   */
  applySettings(item) {
    const { renderView } = this.scene.modules;
    const options = renderOptions(item.options);
    if(!renderView.setup.environments.some((env) => env.name === options.hdr)) options.hdr = '';
    if(renderView.tracing) renderView.stop();
    if(JSON.stringify(renderView.options) !== JSON.stringify(options)) renderView.dirty = true;
    renderView.options = options;
    if(renderView.light !== item.light || renderView.floor !== item.floor) renderView.dirty = true;
    Object.assign(renderView, {
      resolution: item.resolution, engine: item.engine, light: item.light,
      exposure: item.exposure, floor: item.floor, limit: item.samples
    });
  }

  /**
   * Sets the shared editor pose for Design or headless previews.
   * @param {RenderCamera} item Source camera.
   * @returns {void}
   */
  applyPose(item) {
    const { scene } = this;
    const { view, viewHelper, camera, core } = scene.modules;
    viewHelper.stop();
    view.stopMotion();
    scene.app.ui.settings.themeUi.applyCameraMode(item.projection, false);
    core.perspectiveCamera.fov = item.fov;
    const eye = camera.getCamera();
    eye.position.fromArray(item.position);
    eye.up.fromArray(item.up).normalize();
    eye.zoom = item.zoom;
    core.controls.target.fromArray(item.target);
    core.controls.update();
    scene.resize();
    camera.updateCameraClippingForVisible();
  }

  /**
   * Deletes one saved camera without moving the viewport.
   * @param {string} name Camera to remove.
   * @returns {boolean} Whether the library changed.
   */
  remove(name) {
    const index = this.items.findIndex((entry) => entry.name === name);
    if(index < 0) return false;
    this.items.splice(index, 1);
    this.scene.app.ui.history.commitNow();
    const setup = this.scene.modules.renderSetup;
    if(setup.active) setup.select(null);
    else this.onChange();
    return true;
  }
}
