/**
 * @file Progressive antialiasing and area shadows for the shaded renderer.
 * @license LGPL-3.0-or-later
 */

import * as THREE from '../three.module.js';
import { FullScreenQuad } from '../postprocessing/Pass.js';

/**
 * Accumulates linear radiance before exposure and tone mapping.
 */
export class WEBVSP_STUDIO_RENDERER {

  /**
   * A low-discrepancy sequence covers the pixel and the light independently.
   * @param {number} index One-based sample number.
   * @param {number} base Prime radix for this dimension of the Halton sequence.
   * @returns {number} Coordinate in [0, 1).
   */
  static halton(index, base) {
    let value = 0;
    let weight = 1;
    while(index > 0) {
      weight /= base;
      value += (index % base) * weight;
      index = Math.floor(index / base);
    }
    return value;
  }

  /**
   * Creates two offscreen targets. Only the current sample needs a depth buffer.
   */
  constructor() {
    this.frame = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    this.average = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.blend = new THREE.MeshBasicMaterial({
      blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor,
      map: this.frame.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false
    });
    this.output = new THREE.ShaderMaterial({
      uniforms: { image: { value: this.average.texture } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D image;
        void main() {
          gl_FragColor = texture2D(image, vUv);
          gl_FragColor.rgb /= max(0.00001, gl_FragColor.a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb *= gl_FragColor.a;
        }`,
      depthTest: false, depthWrite: false
    });
    this.quad = new FullScreenQuad(this.output);
    this.center = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
  }

  /**
   * Jitters a private camera and samples a disk perpendicular to the light.
   * @param {THREE.WebGLRenderer} renderer Shared renderer with the default framebuffer active.
   * @param {import('./render-worker.js').WEBVSP_RENDER_WORKER} view Current settings, light and visible surfaces.
   * @param {THREE.Camera} camera Unmodified orbit camera.
   * @returns {void}
   */
  sample(renderer, view, camera) {
    const { halton } = WEBVSP_STUDIO_RENDERER;
    const { width, height } = renderer.domElement;
    const { key, scene } = view;
    const index = view.samples + 1;
    this.frame.setSize(width, height);
    this.average.setSize(width, height);
    if(index === 1) {
      this.camera = camera.clone();
      this.center.copy(key.position);
      const axis = this.center.clone().sub(key.target.position);
      const radius = axis.length() * (view.light === 'day' ? 0.012 : view.light === 'sunset' ? 0.04 : 0.13);
      this.right.crossVectors(axis, key.up).setLength(radius);
      this.up.crossVectors(axis, this.right).setLength(radius);
    }
    const angle = 2 * Math.PI * halton(index, 5);
    const distance = Math.sqrt(halton(index, 7));
    key.position.copy(this.center).addScaledVector(this.right, distance * Math.cos(angle))
      .addScaledVector(this.up, distance * Math.sin(angle));
    this.camera.setViewOffset(width, height, halton(index, 2) - 0.5, halton(index, 3) - 0.5, width, height);
    if(view.aperture && view.focus > 0) {
      // Offset the ray origin on a lens disk and compensate in projection
      // so all rays still meet on the selected plane.
      const radius = 0.5 * view.aperture * Math.sqrt(halton(index, 11));
      const phi = 2 * Math.PI * halton(index, 13);
      const x = radius * Math.cos(phi);
      const y = radius * Math.sin(phi);
      this.camera.position.copy(camera.position);
      this.camera.translateX(x);
      this.camera.translateY(y);
      const projection = this.camera.projectionMatrix;
      projection.elements[8] -= x * projection.elements[0] / view.focus;
      projection.elements[9] -= y * projection.elements[5] / view.focus;
      this.camera.projectionMatrixInverse.copy(projection).invert();
    }
    const clear = renderer.autoClear;
    try {
      renderer.setRenderTarget(this.frame);
      renderer.render(scene, this.camera);
      // A new sequence overwrites the old image. Each subsequent sample has
      // weight 1 / n, so no readback or float32 blending extension is needed.
      renderer.setRenderTarget(this.average);
      renderer.autoClear = false;
      this.blend.blendAlpha = 1 / index;
      this.quad.material = this.blend;
      this.quad.render(renderer);
    } finally {
      key.position.copy(this.center);
      renderer.autoClear = clear;
      renderer.setRenderTarget(null);
      this.quad.material = this.output;
    }
  }

  /**
   * Presents a completed or paused image without advancing sampling.
   * @param {THREE.WebGLRenderer} renderer Shared viewport.
   * @returns {void}
   */
  present(renderer) {
    this.quad.render(renderer);
  }

  /**
   * Releases accumulation buffers and presentation materials.
   * @returns {void}
   */
  dispose() {
    this.quad.dispose();
    this.blend.dispose();
    this.output.dispose();
    this.frame.dispose();
    this.average.dispose();
  }
}
