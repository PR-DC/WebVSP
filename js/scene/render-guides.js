/**
 * @file Pickable camera and light guides in the shared Three.js scene.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').RenderCamera|import('../types.js').RenderLight} RenderObject */

/**
 * Shows wire frames and names only. The editor's existing transform gizmo
 * handles translation, rotation, picking and visual feedback in both tabs.
 */
export class WEBVSP_RENDER_GUIDES {

  /**
   * Keeps annotations outside the exportable model and the lighting worker.
   * @param {THREE.Scene} scene Design viewport.
   */
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.markers = new Map();
    this.raycaster = new THREE.Raycaster();
    this.dirty = true;
  }

  /**
   * Releases GPU resources for removed markers or on exit from Render.
   * @param {RenderObject[]} [keep] Records that are still visible.
   * @returns {void}
   */
  clear(keep = []) {
    for(const [item, marker] of this.markers) {
      if(keep.includes(item)) continue;
      this.group.remove(marker.lines, marker.label);
      marker.lines.geometry.dispose();
      marker.lines.material.dispose();
      marker.label.material.map.dispose();
      marker.label.material.dispose();
      this.markers.delete(item);
    }
  }

  /**
   * Builds a readable, constant screen size label facing the viewport camera.
   * @param {RenderObject} item Project record.
   * @param {boolean} lightTheme Whether the viewport has a light background.
   * @returns {object} Wire outline and name sprite.
   */
  create(item, lightTheme) {
    const color = item.enabled === false ? 0x8996a5 : item.projection
      ? (lightTheme ? 0x126198 : 0x66cafa) : (lightTheme ? 0xaf5804 : 0xffce65);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, toneMapped: false }));
    lines.renderOrder = 20;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = '600 12px system-ui';
    ctx.font = font;
    const width = Math.min(166, Math.ceil(ctx.measureText(item.name).width)) + 20;
    canvas.width = width * 2;
    canvas.height = 44;
    ctx.scale(2, 2);
    ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.roundRect(0, 0, width, 22, 5);
    ctx.fill();
    ctx.font = font;
    ctx.fillStyle = lightTheme ? '#ffffff' : '#102132';
    ctx.fillText(item.name, 10, 15, 166);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false }));
    label.renderOrder = 21;
    const marker = { lines, label, width, lightTheme, name: item.name, enabled: item.enabled };
    this.markers.set(item, marker);
    this.group.add(lines, label);
    return marker;
  }

  /**
   * Uses the actual light dimensions and a short section of the shot frustum.
   * The local -Z axis points at the target, matching the transform gizmo.
   * @param {RenderObject} item Camera or area light.
   * @param {object} marker Objects owned by this record.
   * @param {import('./render-setup.js').WEBVSP_RENDER_SETUP} setup Camera settings and scene scale.
   * @param {number} aspect Viewport aspect ratio.
   * @returns {void}
   */
  update(item, marker, setup, aspect) {
    const { lines, label } = marker;
    const lens = item === setup.shot ? setup.lens : item;
    const size = setup.view.outputSize(item === setup.shot ? setup.view : item);
    const ortho = lens.projection === 'orthographic';
    const fullFrame = item === setup.shot && setup.showFrame;
    const depth = fullFrame ? new THREE.Vector3(...item.position).distanceTo(new THREE.Vector3(...item.target)) : setup.span * 0.2;
    marker.iconDepth = item.projection && !fullFrame ? depth : 0;
    const halfHeight = item.projection ? depth * Math.tan(THREE.MathUtils.degToRad(lens.fov / 2)) / lens.zoom : item.height / 2;
    const halfWidth = item.projection ? halfHeight * (size ? size[0] / size[1] : aspect) : item.width / 2;
    const corners = (z) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) =>
      new THREE.Vector3(x * halfWidth, y * halfHeight, z));
    const origin = new THREE.Vector3();
    const front = corners(item.projection ? -depth : 0);
    const back = corners(0);
    const points = [];
    for(let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      points.push(front[i], front[j]);
      if(item.projection) points.push(front[i], ortho ? back[i] : origin);
      if(ortho) points.push(back[i], back[j]);
    }
    if(item.projection) {
      const top = new THREE.Vector3(0, (fullFrame ? 1.08 : 1.6) * halfHeight, -depth);
      points.push(front[0], top, top, front[1]);
    } else {
      points.push(front[0], front[2], front[1], front[3], origin, new THREE.Vector3(0, 0, -depth));
    }
    lines.position.fromArray(item.position);
    const target = new THREE.Vector3(...item.target);
    lines.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(lines.position, target, new THREE.Vector3(...item.up)));
    if(lines.geometry.attributes.position?.count !== points.length) {
      lines.geometry.dispose();
      lines.geometry = new THREE.BufferGeometry();
    }
    lines.geometry.setFromPoints(points);
    lines.geometry.computeBoundingSphere();
    label.position.copy(lines.position);
    label.center.set(0.5, item === setup.selected ? -3.8 : -1.2);
  }

  /**
   * Reuses the scene projection for both the outlines and their labels.
   * @param {import('./render-setup.js').WEBVSP_RENDER_SETUP} setup Active setup.
   * @param {THREE.Camera} camera Editor camera.
   * @returns {void}
   */
  sync(setup, camera) {
    const canvas = setup.view.design;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const light = document.body.dataset.theme === 'light';
    if(this.dirty || aspect !== this.aspect || this.light !== light) {
      this.dirty = false;
      this.aspect = aspect;
      this.light = light;
      const items = [...setup.cameras.items, ...setup.lights];
      this.clear(items.filter((item) => {
        const marker = this.markers.get(item);
        return marker?.lightTheme === light && marker.name === item.name && marker.enabled === item.enabled;
      }));
      for(const item of items) {
        this.update(item, this.markers.get(item) ?? this.create(item, light), setup, aspect);
      }
    }
    const scale = 2 / Math.max(1, canvas.clientHeight) / camera.projectionMatrix.elements[5];
    for(const marker of this.markers.values()) {
      const depth = -marker.label.position.clone().applyMatrix4(camera.matrixWorldInverse).z;
      marker.label.visible = depth > camera.near;
      marker.pixel = scale * (camera.isPerspectiveCamera ? depth : 1);
      // Give the camera icon a readable minimum size. The actual shot
      // frame and physical light dimensions always stay at world scale.
      marker.lines.scale.setScalar(marker.iconDepth ? Math.max(1, 40 * marker.pixel / marker.iconDepth) : 1);
      marker.label.scale.set(marker.width * marker.pixel, 22 * marker.pixel, 1);
    }
  }

  /**
   * Selects a source through its label, center or frame with a CSS pixel tolerance.
   * @param {PointerEvent|WheelEvent} event Pointer on the shared scene canvas.
   * @param {THREE.Camera} camera Active editor camera.
   * @returns {RenderObject|undefined} Closest matching item.
   */
  pick(event, camera) {
    const rect = event.currentTarget.getBoundingClientRect();
    const pointer = new THREE.Vector2(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height);
    const ray = this.raycaster;
    ray.setFromCamera(pointer, camera);
    this.group.updateMatrixWorld(true);
    let best;
    let distance = Infinity;
    for(const [item, marker] of this.markers) {
      if(!marker.label.visible) continue;
      ray.params.Line.threshold = 7 * marker.pixel;
      const d = camera.position.distanceTo(marker.lines.position);
      if(d < distance && (ray.ray.distanceToPoint(marker.lines.position) < 11 * marker.pixel ||
        ray.intersectObject(marker.label).length || ray.intersectObject(marker.lines).length)) {
        distance = d;
        best = item;
      }
    }
    return best;
  }
}
