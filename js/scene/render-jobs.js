/**
 * @file Sequential camera batches and turntable shots.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

/**
 * Uses the interactive renderer, including its worker watchdog and adaptive
 * stop criterion. Frames use temporary poses and never change project cameras.
 */
export class WEBVSP_RENDER_JOBS {

  /**
   * Attaches the sequence to the current render setup.
   * @param {import('./render-setup.js').WEBVSP_RENDER_SETUP} setup Shared scene.
   */
  constructor(setup) {
    this.setup = setup;
    this.view = setup.view;
  }

  /**
   * Stops the current render or archive operation and immediately restores
   * the user's camera settings, even on project replacement or tab exit.
   * @returns {void}
   */
  cancel() {
    if(this.setup.job !== this) return;
    this.encoder?.terminate();
    this.complete?.(null);
    this.setup.job = null;
    this.view.stop();
    this.setup.cameras.applySettings(this.before);
    this.setup.scene.resize();
    this.setup.scene.modules.transformGizmo.sync();
    this.setup.guides.dirty = true;
    this.setup.onChange();
  }

  /**
   * Orbits the eye and its up vector around the Z axis of the shot target.
   * @param {number} angle Radians from the initial pose.
   * @returns {import('../types.js').RenderCamera} Temporary camera.
   */
  orbit(angle) {
    const { shot, lens } = this.setup;
    const base = shot ? { ...shot, ...lens } : this.before;
    const axis = new THREE.Vector3(0, 0, 1);
    const target = new THREE.Vector3(...base.target);
    const point = new THREE.Vector3(...base.position).sub(target).applyAxisAngle(axis, angle).add(target);
    const up = new THREE.Vector3(...base.up).applyAxisAngle(axis, angle);
    return { ...base, position: point.toArray(), up: up.toArray() };
  }

  /**
   * Captures one PNG per saved camera or a full turn without a duplicate
   * endpoint. Freeze viewport dimensions through any window resizes.
   * @param {number} [count] Turntable frames, or zero for all cameras.
   * @param {number} [fps] Playback rate for an animated PNG.
   * @returns {Promise<Blob|null>} ZIP or APNG, or null after cancellation.
   */
  async run(count = 0, fps = 0) {
    const { setup, view } = this;
    const cameras = structuredClone(setup.cameras.items);
    this.total = count || cameras.length;
    this.before = setup.cameras.snapshot();
    this.viewport = [view.design.width, view.design.height];
    setup.setPick('');
    setup.job = this;
    setup.scene.modules.transformGizmo.sync();
    view.stop();
    const frames = [];
    try {
      for(this.index = 0; this.index < this.total; this.index++) {
        this.pose = count ? this.orbit(2 * Math.PI * this.index / count) : cameras[this.index];
        view.tracing = false;
        if(!count) setup.cameras.applySettings(this.pose);
        view.resize(view.design.clientWidth, view.design.clientHeight, setup.scene.renderer.getPixelRatio());
        view.lensDirty = true;
        view.toggle();
        setup.scene.renderFrame();
        view.onChange();
        while(setup.job === this && view.tracing && !view.finished && !view.unavailable && !view.empty) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        if(setup.job !== this) return null;
        if(!view.finished || !view.imageReady) throw new Error('PNG');
        const frame = await view.capture();
        if(setup.job !== this) return null;
        if(!frame) throw new Error('PNG');
        frames.push(frame);
      }
      this.encoder = new Worker(new URL('./render-archive.js', import.meta.url), { type: 'module' });
      const result = await new Promise((resolve) => {
        this.complete = resolve;
        this.encoder.onmessage = ({ data }) => resolve(data);
        this.encoder.onerror = this.encoder.onmessageerror = () => resolve(null);
        this.encoder.postMessage({ frames, names: cameras.map((item) => item.name), fps });
      });
      if(!result && setup.job === this) throw new Error('PNG');
      return result;
    } finally {
      this.cancel();
    }
  }
}
