/**
 * @file Project cameras and area lights in the shared editor viewport.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';
import { t } from '../i18n.js';
import { renderOptions } from './render-settings.js';
import { WEBVSP_RENDER_GUIDES } from './render-guides.js';

/** @typedef {import('../types.js').RenderLight} RenderLight */

/** @typedef {import('../types.js').RenderCamera} RenderCamera */

/**
 * Keeps the inspection camera out of the project and the output. Changes to
 * a saved camera or a light enter history once per completed drag.
 */
export class WEBVSP_RENDER_SETUP {

  /**
   * Attaches to the existing hit surface, after the shared gizmo has first pick.
   * @param {import('./scene.js').WEBVSP_SCENE} scene Shared editor scene.
   */
  constructor(scene) {
    this.scene = scene;
    this.view = scene.modules.renderView;
    this.cameras = scene.modules.renderCameras;
    this.guides = new WEBVSP_RENDER_GUIDES(scene.scene);
    this.active = false;
    this.showFrame = false;
    this.pickMode = '';
    this.environments = [];
    this.presets = [];
    this.panel = document.getElementById('render-panel');
    this.browser = document.getElementById('geom-browser');
    this.output = new THREE.PerspectiveCamera();
    this.target = new THREE.Vector3();

    /** @type {RenderLight[]} */
    this.lights = [];

    /** @type {RenderCamera|null} */
    this.shot = null;

    /** @type {RenderLight|RenderCamera|null} */
    this.selected = null;
    this.onChange = () => {};
    const canvas = this.view.design;
    // A point pick precedes both the shared gizmo and OrbitControls.
    window.addEventListener('pointerdown', (event) => {
      if(!this.pickMode || event.target !== canvas || event.button !== 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const point = scene.pickRotationCenter(event);
      if(point) this.pickPoint(point);
    }, true);
    window.addEventListener('keydown', (event) => {
      if(event.key === 'Escape' && this.pickMode) {
        event.stopImmediatePropagation();
        this.setPick('');
      }
    }, true);
    canvas.addEventListener('pointerdown', (event) => {
      if(this.job) return;
      if(!this.active || event.button !== 0) return;
      const hit = this.guides.pick(event, this.scene.modules.camera.getCamera());
      if(!hit) return;
      this.select(hit);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  /**
   * Validates project and preset emitters before use.
   * @param {RenderLight[]} [items] Optional project records.
   * @returns {RenderLight[]} Independent light records.
   */
  validLights(items) {
    const lights = [];
    const vector = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    for(const item of Array.isArray(items) ? items : []) {
      const name = typeof item?.name === 'string' && item.name.trim();
      if(!name || name.length > 80 || lights.some((light) => light.name === name) ||
        !vector(item.position) || !vector(item.target) || !vector(item.up) || !item.up.some(Boolean) ||
        item.position.every((v, i) => v === item.target[i]) || !/^#[a-f0-9]{6}$/i.test(item.color) ||
        !Number.isFinite(item.intensity) || item.intensity < 0 || item.intensity > 1000 ||
        !Number.isFinite(item.width) || item.width <= 0 || !Number.isFinite(item.height) || item.height <= 0 ||
        typeof item.enabled !== 'boolean') continue;
      lights.push({ ...structuredClone(item), name });
    }
    return lights;
  }

  /**
   * Rebinds project records after open, undo or redo.
   * @param {RenderLight[]} [items] Project lights.
   * @param {import('../types.js').RenderPreset[]} [presets] Saved lighting rigs.
   * @param {import('../types.js').RenderEnvironment[]} [environments] Shared panoramas.
   * @returns {void}
   */
  load(items, presets, environments) {
    this.job?.cancel();
    this.lights = this.validLights(items);
    this.environments = [];
    for(const env of Array.isArray(environments) ? environments : []) {
      if(typeof env?.name !== 'string' || !env.name.trim() || env.name.length > 160 ||
        typeof env.data !== 'string' || !env.data || env.data.length > 22369624 ||
        this.environments.some((item) => item.name === env.name)) continue;
      this.environments.push({ name: env.name, data: env.data });
    }
    this.presets = [];
    for(const rig of Array.isArray(presets) ? presets : []) {
      if(typeof rig?.name !== 'string' || !rig.name.trim() || rig.name.length > 80 ||
        this.presets.some((item) => item.name === rig.name) || !['studio', 'day', 'sunset'].includes(rig.light)) continue;
      this.presets.push({ name: rig.name, light: rig.light, lights: this.validLights(rig.lights), options: { ...rig.options } });
    }
    if(!this.environments.some((item) => item.name === this.view.options.hdr)) this.view.options.hdr = '';
    this.view.dirty = true;
    this.view.lightsDirty = true;
    if(!this.active) return;
    this.guides.dirty = true;
    const light = this.selected && !this.selected.projection && this.lights.find((item) => item.name === this.selected.name);
    this.select(this.cameras.items.find((item) => item.name === this.shot?.name) ?? null, true);
    if(light) this.select(light);
  }

  /**
   * Uses the existing scene, camera and navigation. The current view follows
   * the editor until a named camera is selected or added.
   * @param {string} name Previously selected camera name.
   * @returns {void}
   */
  open(name) {
    this.active = true;
    this.scene.modules.viewHelper.stop();
    this.before = this.cameras.snapshot();
    this.updateScale();
    this.select(this.cameras.items.find((item) => item.name === name) ?? null, true);
    if(this.cameras.items.length || this.lights.length) this.frameNewCamera();
  }

  /**
   * Removes only the setup helpers and restores the Design framing.
   * @returns {void}
   */
  close() {
    if(!this.active) return;
    this.job?.cancel();
    this.setPick('');
    this.active = false;
    this.guides.clear();
    const { perspectiveCamera, orthoCamera } = this.scene.modules.core;
    perspectiveCamera.clearViewOffset();
    orthoCamera.clearViewOffset();
    this.shot = this.selected = this.lens = null;
    this.cameras.applyPose(this.before);
    this.scene.modules.transformGizmo.sync();
  }

  /**
   * Measures the horizontal space for the observer. Centering uses the
   * difference of the insets, while Fit must exclude both panels.
   * @param {number} width Full viewport width in CSS pixels.
   * @returns {{offset:number,width:number}} Horizontal offset and usable width.
   */
  panelSpace(width) {
    if(width < 758) return { offset: 0, width };
    const right = this.panel.hidden ? 0 : Math.max(0, width - this.panel.getBoundingClientRect().left);
    const left = this.browser.getBoundingClientRect().right;
    return { offset: (right - left) / 2, width: Math.max(1, width - left - right) };
  }

  /**
   * Sizes new objects relative to the model alone.
   * @returns {void}
   */
  updateScale() {
    const bounds = this.scene.modules.visibility.getVisibleBounds() ?? new THREE.Box3();
    this.center = bounds.getCenter(new THREE.Vector3());
    this.span = bounds.getSize(new THREE.Vector3()).length() || 1;
  }

  /**
   * Extends the usual Fit and clipping bounds in Render, leaving the model
   * bounds for exports, lighting and mass calculations unchanged.
   * @param {THREE.Box3|null} bounds Fresh visible bounds.
   * @returns {THREE.Box3|null} Bounds including the camera and light markers.
   */
  includeGuides(bounds) {
    // A scene containing only guides still has a world origin. Include it
    // in editor Fit and clipping even when all cameras aim elsewhere.
    if(!bounds && (this.cameras.items.length || this.lights.length)) {
      bounds = new THREE.Box3().expandByPoint(new THREE.Vector3());
    }
    for(const item of [...this.cameras.items, ...this.lights]) {
      const center = new THREE.Vector3(...item.position);
      const size = item.width ? Math.hypot(item.width, item.height) : this.span * 0.3;
      bounds.union(new THREE.Box3().setFromCenterAndSize(center, new THREE.Vector3().setScalar(size)));
    }
    return bounds;
  }

  /**
   * Step to one side of the saved eye so the model and camera are both
   * visible. Fit uses the regular viewport camera, including orthographic mode.
   * @returns {void}
   */
  frameNewCamera() {
    const { view, camera, core } = this.scene.modules;
    view.stopMotion();
    const eye = camera.getCamera();
    const offset = eye.position.clone().sub(core.controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    if(Math.abs(offset.z) > offset.length() * 0.9) offset.set(1.4, -1, 0.85);
    eye.position.copy(core.controls.target).add(offset);
    this.scene.fitToVisible();
  }

  /**
   * Recovers a camera or light that was left outside the usable viewport
   * after navigation. Selecting a visible object preserves the current view.
   * @param {RenderCamera|RenderLight} item Object chosen in the Scene tree.
   * @returns {void}
   */
  reveal(item) {
    const eye = this.scene.modules.camera.getCamera();
    eye.updateMatrixWorld();
    const point = new THREE.Vector3(...item.position).project(eye);
    const canvas = this.view.design;
    const { width, offset } = this.panelSpace(canvas.clientWidth);
    const x = point.x * canvas.clientWidth / 2 + offset;
    const y = point.y * canvas.clientHeight / 2;
    if(Math.abs(point.z) <= 1 && Math.abs(x) < width / 2 - 12 && Math.abs(y) < canvas.clientHeight / 2 - 12) return;
    this.scene.modules.view.stopMotion();
    this.scene.fitToVisible();
  }

  /**
   * Keeps the chosen output shot when selecting a light. A null selection
   * follows the current editor camera and clears the active transform.
   * @param {RenderCamera|RenderLight|null} item Project record.
   * @param {boolean} [reload] Reload saved lens and output settings.
   * @returns {void}
   */
  select(item, reload = false) {
    this.setPick('');
    this.selected = item;
    if(!item || item.projection) {
      if(item && (item !== this.shot || reload)) {
        this.lens = { fov: item.fov, projection: item.projection, zoom: item.zoom };
        this.cameras.applySettings(item);
      }
      if(!item) this.lens = null;
      this.shot = item;
      this.view.resize(this.view.design.clientWidth, this.view.design.clientHeight, this.scene.renderer.getPixelRatio());
      this.cameras.onChange(item?.name ?? '');
    }
    this.guides.dirty = true;
    this.scene.modules.transformGizmo.sync();
    this.onChange();
  }

  /**
   * Places successive emitters around the model with their front faces aimed inward.
   * @returns {void}
   */
  addLight() {
    this.updateScale();
    let index = 1;
    let name;
    do {
      name = t('render.source') + ' ' + index++;
    } while(this.lights.some((item) => item.name === name));
    const angle = (index - 2) * 2.4 + 0.65;
    const position = new THREE.Vector3(Math.cos(angle) * 0.72, Math.sin(angle) * 0.72, 0.6)
      .multiplyScalar(this.span).add(this.center);
    const light = {
      name, position: position.toArray(), target: this.center.toArray(), up: [0, 0, 1],
      enabled: true, color: '#ffffff', intensity: 12,
      width: Number((this.span * 0.5).toPrecision(6)), height: Number((this.span * 0.3).toPrecision(6))
    };
    this.lights.push(light);
    this.commitLight();
    this.select(light);
    if(this.shot) this.scene.fitToVisible();
  }

  /**
   * Removes the selected emitter, retaining the current output camera.
   * @returns {void}
   */
  removeLight() {
    const index = this.lights.indexOf(this.selected);
    if(index < 0) return;
    this.lights.splice(index, 1);
    this.commitLight();
    this.select(this.lights[index] ?? this.lights.at(-1) ?? this.shot);
  }

  /**
   * Commits one lighting edit, invalidating only illumination in the worker.
   * @returns {void}
   */
  commitLight() {
    this.guides.dirty = true;
    this.view.lightsDirty = true;
    this.scene.app.ui.history.commitNow();
  }

  /**
   * Stores or replaces a rig without copying panorama bytes into every shot.
   * @param {string} name Unique lighting preset label.
   * @returns {void}
   */
  savePreset(name) {
    const { hdr, brightness, rotation, background, backdrop } = this.view.options;
    const rig = { name, light: this.view.light, lights: structuredClone(this.lights),
      options: { hdr, brightness, rotation, background, backdrop } };
    const index = this.presets.findIndex((item) => item.name === name);
    if(index < 0) this.presets.push(rig);
    else this.presets[index] = rig;
    this.scene.app.ui.history.commitNow();
  }

  /**
   * Restores illumination and the background without changing the lens.
   * @param {import('../types.js').RenderPreset} rig Stored lighting.
   * @returns {void}
   */
  applyPreset(rig) {
    this.lights = structuredClone(rig.lights);
    this.view.light = rig.light;
    const { hdr, brightness, rotation, background, backdrop } = renderOptions(rig.options);
    Object.assign(this.view.options, { hdr, brightness, rotation, background, backdrop });
    this.view.dirty = true;
    this.select(this.shot);
    this.commitLight();
  }

  /**
   * Arms one surface pick or cancels it on Escape, selection change or exit.
   * @param {string} mode Aim, focus or empty.
   * @returns {void}
   */
  setPick(mode) {
    this.pickMode = mode;
    this.view.design.classList.toggle('render-picking', !!mode);
    for(const id of ['aim', 'pick-focus']) {
      document.getElementById('render-' + id).setAttribute('aria-pressed', String(mode === id));
    }
  }

  /**
   * Reuses the shared scene raycast. Focus projects onto the optical axis,
   * so a click away from the center still resolves the correct focal plane.
   * @param {THREE.Vector3} point Visible surface hit in world coordinates.
   * @returns {void}
   */
  pickPoint(point) {
    if(this.pickMode === 'aim' && this.selected) {
      const item = this.selected;
      const direction = point.clone().sub(new THREE.Vector3(...item.position));
      if(!direction.lengthSq()) return;
      const up = new THREE.Vector3(...item.up).normalize();
      if(Math.abs(direction.normalize().dot(up)) > 0.999999) {
        item.up = Math.abs(direction.y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      }
      item.target = point.toArray();
      if(!item.projection) this.view.lightsDirty = true;
      this.guides.dirty = true;
      this.scene.modules.transformGizmo.sync();
      this.scene.app.ui.history.commitNow();
    } else if(this.pickMode === 'pick-focus') {
      const distance = point.clone().sub(this.output.position).dot(this.output.getWorldDirection(new THREE.Vector3()));
      if(distance <= 0) return;
      this.view.options.focus = distance;
      this.view.lensDirty = true;
    }
    this.setPick('');
    this.onChange();
  }

  /**
   * Reads world XYZ position and intrinsic XYZ Euler angles in degrees.
   * @returns {number[]} Six values or an empty array without a selection.
   */
  coordinates() {
    const target = this.gizmoTarget();
    if(!target) return [];
    const angles = new THREE.Euler().setFromRotationMatrix(target.matrix);
    return [...this.selected.position, ...angles.toArray().slice(0, 3).map(THREE.MathUtils.radToDeg)];
  }

  /**
   * Routes a numeric edit through the same transform as a gizmo gesture.
   * @param {number} index Position XYZ then rotation XYZ.
   * @param {number} value Model units or degrees.
   * @returns {void}
   */
  setCoordinate(index, value) {
    const owner = this.gizmoTarget();
    if(!owner || !Number.isFinite(value)) return;
    const matrix = owner.matrix.clone();
    if(index < 3) matrix.elements[12 + index] = value;
    else {
      const angles = new THREE.Euler().setFromRotationMatrix(matrix);
      angles[['x', 'y', 'z'][index - 3]] = THREE.MathUtils.degToRad(value);
      matrix.makeRotationFromEuler(angles).setPosition(...this.selected.position);
    }
    owner.onChange(matrix);
    owner.onFinish(false);
    this.scene.modules.transformGizmo.sync();
  }

  /**
   * Supplies the same local axes as the camera frustum or emitter. Preserve
   * the distance to the orbit target through both translation and rotation.
   * @returns {import('./scene-transform-gizmo.js').TransformGizmoTarget|null} Active transform.
   */
  gizmoTarget() {
    if(!this.active || !this.selected || this.job) return null;
    const item = this.selected;
    const original = { position: item.position, target: item.target, up: item.up };
    const position = new THREE.Vector3(...item.position);
    const target = new THREE.Vector3(...item.target);
    const distance = position.distanceTo(target);
    const matrix = new THREE.Matrix4().lookAt(position, target, new THREE.Vector3(...item.up)).setPosition(position);
    return {
      mode: 'render', matrix, radius: this.span * 0.55,
      onChange: (next) => {
        const eye = new THREE.Vector3().setFromMatrixPosition(next);
        item.position = eye.toArray();
        // Translation must preserve the saved world-up convention. Rotation
        // can roll the frame, so use the new local Y axis in that case.
        if(next.clone().setPosition(position).equals(matrix)) {
          item.target = target.clone().add(eye.sub(position)).toArray();
          item.up = original.up;
        } else {
          item.target = new THREE.Vector3(0, 0, -distance).applyMatrix4(next).toArray();
          item.up = new THREE.Vector3(0, 1, 0).transformDirection(next).toArray();
        }
        if(!item.projection) this.view.lightsDirty = true;
        this.guides.dirty = true;
      },
      onFinish: (cancelled) => {
        if(cancelled) Object.assign(item, original);
        else this.scene.app.ui.history.commitNow();
        this.guides.dirty = true;
        if(!item.projection) this.view.lightsDirty = true;
        this.onChange();
      }
    };
  }

  /**
   * Builds the output lens independently of the viewport aspect ratio. A
   * named shot stays fixed as the observer orbits around the rig.
   * @param {THREE.Camera} observer Shared editor camera.
   * @returns {void}
   */
  draw(observer) {
    this.guides.sync(this, observer);
    const { camera, core, visibility } = this.scene.modules;
    const shot = this.job?.pose ?? this.shot;
    const lens = this.job?.pose ?? this.lens;
    const perspective = shot ? lens.projection === 'perspective' : observer.isPerspectiveCamera;
    if(Boolean(this.output.isPerspectiveCamera) !== Boolean(perspective)) {
      this.output = perspective ? new THREE.PerspectiveCamera() : new THREE.OrthographicCamera();
    }
    const eye = this.output;
    if(shot) {
      this.target.fromArray(shot.target);
      eye.position.fromArray(shot.position);
      eye.up.fromArray(shot.up).normalize();
      eye.lookAt(this.target);
      eye.zoom = lens.zoom;
    } else {
      this.target.copy(core.controls.target);
      eye.position.copy(observer.position);
      eye.quaternion.copy(observer.quaternion);
      eye.zoom = observer.zoom;
    }
    const fov = lens?.fov ?? core.perspectiveCamera.fov;
    if(perspective) {
      eye.aspect = this.view.canvas.width / this.view.canvas.height;
      eye.fov = fov;
    } else {
      camera.updateOrthoFrustum(this.view.canvas, eye, this.target, fov);
    }
    camera.updateCameraClipping(visibility.getVisibleBounds(), eye, this.target);
    this.view.draw(eye);
  }
}
