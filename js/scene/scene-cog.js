/**
 * @file Camera-facing center-of-gravity markers adapted from WebCAD's viewport helpers.
 * @author PR-DC
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

const radiusPixels = 7;
const samples = 9;

/**
 * Draws the CoG spheres in a separate pass so they remain visible inside solids
 * and never participate in picking, clipping, bounds, exports or mass analysis.
 */
export class WEBVSP_SCENE_COG {

  /**
   * Overlay in world coordinates.
   * @type {THREE.Scene}
   */
  overlay = new THREE.Scene();

  /**
   * Reference normal at a representative triangle for one-sided shell offsets.
   * @type {THREE.ArrowHelper}
   */
  normalArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, 0xff9829);

  /**
   * Isolated from the quartered markers and all physical geometry.
   * @type {THREE.Scene}
   */
  normalOverlay = new THREE.Scene();

  /**
   * Checks whether the Design tab is editing the visible skin.
   * @type {(() => boolean) | null}
   */
  showNormal = null;

  /**
   * Unit sphere shared by markers and shadows.
   * @type {THREE.SphereGeometry}
   */
  sphere = new THREE.SphereGeometry(1, 24, 16);

  /**
   * Alternating black and white octants.
   * @type {THREE.MeshBasicMaterial}
   */
  fill;

  /**
   * Nine overlapping samples give the shadow 55% opacity.
   * @type {THREE.MeshBasicMaterial}
   */
  shadow;

  /**
   * Refresh the open inspector before painting a changed model.
   * @type {(() => void) | null}
   */
  onChange = null;

  /**
   * Coalesce geometry and mass edits within the same frame.
   * @type {boolean}
   */
  dirty = false;

  /**
   * Creates the same unlit checker texture and shadow colors as WebCAD.
   */
  constructor() {
    this.normalOverlay.add(this.normalArrow);
    for(const child of this.normalArrow.children) {
      child.material.depthTest = false;
      child.material.depthWrite = false;
    }
    const data = new Uint8Array(4 * 2 * 4);
    for(let y = 0; y < 2; y++) {
      for(let x = 0; x < 4; x++) {
        const value = (x + y) % 2 ? 0 : 255;
        data.set([value, value, value, 255], (y * 4 + x) * 4);
      }
    }
    const texture = new THREE.DataTexture(data, 4, 2);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const style = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
    this.fill = new THREE.MeshBasicMaterial({ ...style, map: texture });
    this.shadow = new THREE.MeshBasicMaterial({ ...style, color: 0x06101a, opacity: 1 - 0.45 ** (1 / samples) });
  }

  /**
   * Builds a camera-facing sphere with a soft shadow offset down by 1.5 CSS pixels.
   * @returns {THREE.Group} One marker with a unit radius before camera scaling.
   */
  createMarker() {
    const marker = new THREE.Group();
    const shadow = new THREE.InstancedMesh(this.sphere, this.shadow, samples);
    for(let i = 0; i < samples; i++) {
      const angle = i * 2 * Math.PI / (samples - 1);
      const spread = i === 0 ? 0 : 2.5;
      shadow.setMatrixAt(i, new THREE.Matrix4().makeTranslation(
        Math.cos(angle) * spread / radiusPixels, (Math.sin(angle) * spread - 1.5) / radiusPixels, 0
      ));
    }
    const fill = new THREE.Mesh(this.sphere, this.fill);
    fill.renderOrder = 1;
    marker.add(shadow, fill);
    return marker;
  }

  /**
   * Reuses existing spheres and releases surplus instance buffers.
   * @param {number[][]} centers Model-space XYZ coordinates, one per marker.
   * @returns {void}
   */
  setCenters(centers) {
    const markers = this.overlay.children;
    while(markers.length > centers.length) {
      const marker = markers.at(-1);
      marker.children[0].dispose();
      this.overlay.remove(marker);
    }
    centers.forEach((center, index) => {
      if(!markers[index]) {
        this.overlay.add(this.createMarker());
      }
      markers[index].position.fromArray(center);
    });
  }

  /**
   * Updates the world-space arrow after an edit or transform.
   * @param {{origin:number[], direction:number[]}|undefined} sample Representative point and unit normal.
   * @param {() => boolean} visible Visibility of the active mass editor.
   * @returns {void}
   */
  setNormal(sample, visible) {
    this.showNormal = sample ? visible : null;
    if(sample) {
      this.normalArrow.position.fromArray(sample.origin);
      this.normalArrow.setDirection(new THREE.Vector3(...sample.direction));
    }
  }

  /**
   * Keeps the projected radius constant at each center's own camera depth.
   * @param {THREE.WebGLRenderer} renderer Main renderer with automatic clearing disabled.
   * @param {THREE.Camera} camera Active orthographic or perspective camera.
   * @param {number} height Viewport height in CSS pixels.
   * @returns {void}
   */
  render(renderer, camera, height) {
    if(this.dirty) {
      this.dirty = false;
      this.onChange?.();
    }
    if(!this.overlay.children.length && !this.showNormal) return;
    const radius = 2 * radiusPixels / (Math.max(1, height) * camera.projectionMatrix.elements[5]);
    const view = camera.matrixWorldInverse.elements;
    if(this.showNormal?.()) {
      const { x, y, z } = this.normalArrow.position;
      const depth = camera.isPerspectiveCamera ? -(x * view[2] + y * view[6] + z * view[10] + view[14]) : 1;
      if(depth > 0) {
        this.normalArrow.setLength(6 * radius * depth);
        renderer.render(this.normalOverlay, camera);
      }
    }
    if(!this.overlay.children.length) return;
    for(const marker of this.overlay.children) {
      const { x, y, z } = marker.position;
      const depth = camera.isPerspectiveCamera ? -(x * view[2] + y * view[6] + z * view[10] + view[14]) : 1;
      marker.visible = depth > 0;
      marker.quaternion.copy(camera.quaternion);
      marker.scale.setScalar(radius * depth);
    }
    renderer.render(this.overlay, camera);
  }
}
