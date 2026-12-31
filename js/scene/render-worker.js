/**
 * @file Offscreen rendering for the Render workspace and named CLI shots.
 * @license LGPL-3.0-or-later
 */

import * as THREE from '../three.module.js';
import { decodeEnvironment } from './render-hdr.js';
import { WEBVSP_STUDIO_RENDERER } from './studio-renderer.js';

// Directions are in WebVSP world coordinates, with Z up. The light source is
// a soft patch in an HDR environment so its reflections and shadows agree.
const lighting = {
  studio: { sky: 0xe4ecf7, floor: 0x8390a1, key: 0xfff6ea, direction: [-3, -4, 6], focus: 22 },
  day: { sky: 0x93c8ff, floor: 0xb6b9ae, key: 0xfff6df, direction: [3, -2, 5], focus: 320 },
  sunset: { sky: 0xffb581, floor: 0xc79880, key: 0xff9950, direction: [-4, 3, 2], focus: 110 }
};

// The Design viewport uses the same world convention in its own JS realm.
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

/**
 * Owns every Render shader and GPU resource. A worker lifetime bounds a render
 * job, including any synchronous shader or BVH work in third-party libraries.
 */
export class WEBVSP_RENDER_WORKER {

  /**
   * Creates the worker's independent context, including the shaded preview.
   */
  constructor() {
    this.canvas = new OffscreenCanvas(1, 1);
    this.canvas.addEventListener('webglcontextlost', () => self.postMessage({ failed: true }));
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.debug.onShaderError = () => self.postMessage({ failed: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.unavailable = !this.renderer.extensions.has('EXT_color_buffer_float');
    this.scene = new THREE.Scene();
    this.emitters = [];
    this.samples = 0;
  }

  /**
   * Releases render-only resources once per geometry or material.
   * @returns {void}
   */
  clear() {
    const owned = new Set();
    for(const mesh of this.scene.children) {
      if(mesh.isMesh) {
        owned.add(mesh.geometry);
        owned.add(mesh.material);
        if(mesh.material.map) owned.add(mesh.material.map);
      }
    }
    for(const resource of owned) {
      resource.image?.close?.();
      resource.dispose();
    }
    this.key?.shadow.dispose();
    this.key = null;
    this.scene.environment?.dispose();
    this.scene.environment = null;
    this.scene.clear();
  }

  /**
   * Generates a small linear HDR light probe locally, without network assets.
   * @param {typeof lighting.studio} preset Light colors, direction and concentration.
   * @returns {THREE.DataTexture} Equirectangular radiance in linear sRGB.
   */
  environment(preset) {
    const width = 256;
    const height = 128;
    const pixels = new Float32Array(width * height * 4);
    const key = new THREE.Vector3(...preset.direction).normalize();
    const sky = new THREE.Color(preset.sky);
    const tint = new THREE.Color(preset.key);
    const ray = new THREE.Vector3();
    const color = new THREE.Color();
    for(let y = 0; y < height; y += 1) {
      const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
      for(let x = 0; x < width; x += 1) {
        const azimuth = ((x + 0.5) / width - 0.5) * Math.PI * 2;
        ray.set(Math.cos(latitude) * Math.cos(azimuth), Math.sin(latitude), Math.cos(latitude) * Math.sin(azimuth));
        const strength = Math.pow(Math.max(0, ray.dot(key)), preset.focus) * preset.focus * 0.5;
        color.copy(sky).multiplyScalar(0.36 + 0.25 * ray.z);
        color.r += strength * tint.r;
        color.g += strength * tint.g;
        color.b += strength * tint.b;
        const offset = 4 * (y * width + x);
        color.toArray(pixels, offset);
        pixels[offset + 3] = 1;
      }
    }
    const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    return texture;
  }

  /**
   * Rebuilds meshes from owned buffers. Instanced surfaces share a single
   * transferred geometry and material, including reflected copies.
   * @param {import('./render-view.js').RenderModel} model World transforms and source data.
   * @returns {void}
   */
  rebuild(model) {
    this.clear();
    this.light = model.light;
    const preset = lighting[this.light];
    const scene = this.scene;
    const options = model.options;
    const angle = THREE.MathUtils.degToRad(options.rotation);
    this.ground = null;
    scene.background = options.background === 'transparent' ? null
      : new THREE.Color(options.background === 'color' ? options.backdrop : preset.sky);
    scene.environmentIntensity = options.brightness;
    scene.backgroundIntensity = options.background === 'environment' ? options.brightness : 1;
    scene.environmentRotation.set(model.hdr ? Math.PI / 2 : 0, 0, angle, 'ZXY');
    scene.backgroundRotation.copy(scene.environmentRotation);
    const bounds = new THREE.Box3();
    const geometries = model.geometries.map(({ attributes, index }) => {
      const geometry = new THREE.BufferGeometry();
      for(const [name, attribute] of Object.entries(attributes)) {
        geometry.setAttribute(name, new THREE.BufferAttribute(attribute.array, attribute.itemSize, attribute.normalized));
      }
      if(index) geometry.setIndex(new THREE.BufferAttribute(index, 1));
      return geometry;
    });
    const materials = model.materials.map(({ color, emissive, image, ...params }) => {
      const map = image ? new THREE.Texture(image) : null;
      if(map) map.needsUpdate = true;
      return new THREE.MeshPhysicalMaterial({
        ...params, map, side: THREE.DoubleSide,
        color: new THREE.Color(...color), emissive: new THREE.Color(...emissive)
      });
    });
    for(const instance of model.instances) {
      const mesh = new THREE.Mesh(geometries[instance.geometry], materials[instance.material]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.matrix.fromArray(instance.matrix);
      scene.add(mesh);
      bounds.expandByObject(mesh);
    }
    if(!bounds.isEmpty()) {
      const center = bounds.getCenter(new THREE.Vector3());
      const span = Math.max(bounds.getSize(new THREE.Vector3()).length(), 1e-6);
      if(model.floor) {
        const ground = new THREE.Mesh(new THREE.PlaneGeometry(span * 60, span * 60),
          options.shadow ? new THREE.ShadowMaterial({ opacity: 0.52 })
            : new THREE.MeshStandardMaterial({ color: preset.floor, roughness: 0.9, side: THREE.FrontSide }));
        ground.position.set(center.x, center.y, bounds.min.z - span * 0.001);
        ground.receiveShadow = true;
        this.ground = ground;
        scene.add(ground);
      }
      // Scale the shadow camera to the actual visible bounds, including copies.
      this.key = new THREE.DirectionalLight(preset.key, this.unavailable ? 2.2 : 1.2);
      this.key.position.set(...preset.direction).applyAxisAngle(this.key.up, angle).setLength(2 * span).add(center);
      this.key.intensity *= options.brightness * (model.hdr ? 0.15 : 1);
      this.key.target.position.copy(center);
      this.key.castShadow = true;
      const shadow = this.key.shadow;
      shadow.mapSize.set(2048, 2048);
      shadow.normalBias = span * 0.0004;
      shadow.radius = 3;
      Object.assign(shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: span * 0.01, far: span * 4 });
      shadow.camera.updateProjectionMatrix();
      this.fill = new THREE.HemisphereLight(preset.sky, preset.floor, this.unavailable ? 1.6 : 0.35);
      this.fill.position.set(0, 0, 1);
      this.fill.intensity *= model.hdr ? 0 : options.brightness;
      scene.add(this.key, this.key.target, this.fill);
      if(model.hdr) {
        const { data, width, height, type } = decodeEnvironment(model.hdr);
        const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, type);
        texture.mapping = THREE.EquirectangularReflectionMapping;
        texture.colorSpace = THREE.LinearSRGBColorSpace;
        texture.flipY = true;
        texture.needsUpdate = true;
        scene.environment = texture;
      } else if(!this.unavailable) scene.environment = this.environment(preset);
      if(options.background === 'environment' && scene.environment) scene.background = scene.environment;
    }
    this.surfaces = scene.children.filter((mesh) => mesh.isMesh).length;
    this.needsTrace = true;
  }

  /**
   * Changes illumination without copying geometry again during a gizmo drag.
   * @param {import('../types.js').RenderLight[]} lights Project light placements and radiance.
   * @returns {Promise<void>}
   */
  async setLights(lights) {
    for(const light of this.emitters) this.scene.remove(light);
    this.emitters = [];
    for(const item of lights) {
      if(!item.enabled || !item.intensity) continue;
      if(!this.areaReady) {
        const { RectAreaLightUniformsLib } = await import('../vendor/RectAreaLightUniformsLib.js');
        RectAreaLightUniformsLib.init();
        this.areaReady = true;
      }
      const light = new THREE.RectAreaLight(item.color, item.intensity, item.width, item.height);
      light.position.fromArray(item.position);
      light.up.fromArray(item.up).normalize();
      light.lookAt(...item.target);
      this.emitters.push(light);
      this.scene.add(light);
    }
    this.needsTrace = true;
  }

  /**
   * Installs the path tracer only after a user starts a traced render.
   * @returns {Promise<void>}
   */
  async load() {
    const { WebGLPathTracer, DenoiseMaterial, PhysicalCamera } = await import('../vendor/three-gpu-pathtracer.js');
    this.physicalCamera = PhysicalCamera;
    const tracer = new WebGLPathTracer(this.renderer);
    this.configureCompilation(tracer);
    tracer.tiles.set(2, 2);
    tracer.bounces = 4;
    tracer.minSamples = 1;
    tracer.fadeDuration = 0;
    tracer.renderDelay = 0;
    tracer.rasterizeScene = false;
    tracer.textureSize.set(512, 512);
    // Filter only the image shown to the user. Future samples still average
    // the original radiance, so detail can converge as the noise subsides.
    const filter = new DenoiseMaterial({ sigma: 2 });
    tracer.renderToCanvasCallback = (target, renderer, quad) => {
      const material = quad.material;
      filter.map = target.texture;
      filter.threshold = Math.max(0.03, 0.35 / Math.sqrt(tracer.samples));
      quad.material = filter;
      try {
        quad.render(renderer);
      } finally {
        quad.material = material;
      }
    };
    this.tracer = tracer;
    this.needsTrace = true;
  }

  /**
   * Compiles the path material once for the linear accumulation target.
   * @param {import('three-gpu-pathtracer').WebGLPathTracer} tracer New path tracer.
   * @returns {void}
   */
  configureCompilation(tracer) {
    // three-gpu-pathtracer 0.0.24 requests a program for each feature flag
    // while the sRGB canvas is bound. The first linear tile then compiles
    // another program synchronously. Keep the version-specific hooks here.
    const pass = tracer._pathTracer;
    if(!pass?.compileMaterial || !tracer._lowResPathTracer?.compileMaterial) return;
    const renderer = this.renderer;
    let pending;
    tracer._lowResPathTracer.compileMaterial = () => Promise.resolve();
    pass.compileMaterial = (mesh) => {
      pending ??= Promise.resolve().then(() => {
        pending = null;
        const previous = renderer.getRenderTarget();
        try {
          renderer.setRenderTarget(tracer.target);
          return renderer.compileAsync(mesh, tracer.camera);
        } finally {
          renderer.setRenderTarget(previous);
        }
      }).catch(() => {
        self.postMessage({ failed: true });
      });
      return pending;
    };
  }

  /**
   * Recreates the projection and exact world pose sent by the editor. The
   * shaded renderer also needs the lens parameters for subpixel jitter.
   * @param {import('./render-view.js').RenderLens} lens Snapshot for this output size.
   * @returns {void}
   */
  setCamera(lens) {
    const { width, height, near, far, zoom, pose, frustum, fov, aspect } = lens;
    if(width !== this.canvas.width || height !== this.canvas.height) this.renderer.setSize(width, height, false);
    const camera = frustum ? new THREE.OrthographicCamera(...frustum, near, far)
      : new THREE.PerspectiveCamera(fov, aspect, near, far);
    camera.zoom = zoom;
    camera.matrix.fromArray(pose).decompose(camera.position, camera.quaternion, camera.scale);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.camera = camera;
    this.aperture = lens.aperture;
    this.focus = lens.focus;
    this.noise = lens.noise;
    this.previous = this.matte = null;
    this.stable = 0;
    this.samples = 0;
    if(this.tracer && !this.needsTrace) this.tracer.setCamera(this.traceCamera());
  }

  /**
   * The tracing library expresses the aperture in millimeters and scales it
   * by 0.001 in its shader. The editor uses model units for both distances.
   * @returns {THREE.Camera} Lens for three-gpu-pathtracer.
   */
  traceCamera() {
    if(!this.aperture) return this.camera;
    const camera = new this.physicalCamera().copy(this.camera);
    camera.focusDistance = this.focus;
    camera.bokehSize = this.aperture * 1000;
    camera.apertureBlades = 0;
    camera.apertureRotation = 0;
    camera.anamorphicRatio = 1;
    return camera;
  }

  /**
   * ShadowMaterial is a raster shader. For traced output retain its shadow
   * and the requested backdrop in a separate layer under the traced model.
   * @returns {void}
   */
  shadowLayer() {
    const { scene, renderer, canvas } = this;
    const materials = new Set(scene.children.filter((mesh) => mesh.isMesh && mesh !== this.ground).map((mesh) => mesh.material));
    try {
      for(const material of materials) material.colorWrite = false;
      renderer.render(scene, this.camera);
      this.matte = new OffscreenCanvas(canvas.width, canvas.height);
      this.matte.getContext('2d').drawImage(canvas, 0, 0);
    } finally {
      for(const material of materials) material.colorWrite = true;
    }
  }

  /**
   * Compare completed images at doubling intervals. Sample actual pixels
   * without averaging adjacent noise away. Require two successive passes.
   * @param {ImageBitmap} bitmap Current full-resolution result.
   * @returns {boolean} Whether the RMS percentage threshold was met.
   */
  converged(bitmap) {
    const n = this.samples;
    if(!this.noise || !bitmap || !Number.isInteger(n) || n < 4 || (n & (n - 1)) || this.measured === n && this.previous) {
      return this.stable >= 2;
    }
    const side = 128;
    this.probe ??= new OffscreenCanvas(side, side).getContext('2d', { willReadFrequently: true });
    this.probe.imageSmoothingEnabled = false;
    this.probe.globalCompositeOperation = 'copy';
    this.probe.drawImage(bitmap, 0, 0, side, side);
    const pixels = this.probe.getImageData(0, 0, side, side).data;
    if(this.previous) {
      let sum = 0;
      for(let i = 0; i < pixels.length; i++) sum += (pixels[i] - this.previous[i]) ** 2;
      this.stable = 100 * Math.sqrt(sum / pixels.length) / 255 <= this.noise ? this.stable + 1 : 0;
    }
    this.previous = pixels;
    this.measured = n;
    return this.stable >= 2;
  }

  /**
   * Renders at most one frame or tile for each request. A partial first
   * sample leaves the last complete preview on screen.
   * @param {import('./render-view.js').RenderRequest} request Latest view and settings.
   * @returns {Promise<void>}
   */
  async draw(request) {
    const { renderer, scene } = this;
    if(request.model) this.rebuild(request.model);
    if(request.lights) await this.setLights(request.lights);
    if(request.lens) this.setCamera(request.lens);
    const camera = this.camera;
    renderer.toneMappingExposure = 2 ** request.exposure;
    let present = true;
    if(request.engine === 'preview' || this.unavailable) {
      renderer.render(scene, camera);
    } else if(request.engine === 'studio') {
      this.studio ??= new WEBVSP_STUDIO_RENDERER();
      if(request.sample) {
        this.studio.sample(renderer, this, camera);
        this.samples += 1;
      }
      if(this.samples) this.studio.present(renderer);
      else renderer.render(scene, camera);
    } else {
      if(!this.tracer) await this.load();
      const tracer = this.tracer;
      const shadow = this.ground?.material.isShadowMaterial;
      if(shadow && !this.matte) this.shadowLayer();
      if(this.needsTrace) {
        const background = scene.background;
        if(shadow) {
          scene.background = null;
          scene.remove(this.ground);
        }
        scene.remove(this.key, this.fill);
        try {
          tracer.setScene(scene, this.traceCamera());
          tracer._pathTracer?.material.onBeforeRender();
        } finally {
          scene.background = background;
          if(shadow) scene.add(this.ground);
          scene.add(this.key, this.fill);
        }
        this.needsTrace = false;
      }
      tracer.pausePathTracing = !request.sample;
      tracer.renderSample();
      this.samples = tracer.samples;
      present = this.samples >= 1;
    }
    let bitmap = present ? this.canvas.transferToImageBitmap() : null;
    if(bitmap && this.matte && request.engine === 'path') {
      const layer = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = layer.getContext('2d');
      context.drawImage(this.matte, 0, 0);
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      bitmap = layer.transferToImageBitmap();
    }
    self.postMessage({
      bitmap, converged: this.converged(bitmap), fraction: this.samples, unavailable: this.unavailable,
      compiling: Boolean(this.tracer?.isCompiling), surfaces: this.surfaces
    }, bitmap ? [bitmap] : []);
  }
}

let worker;
let drawing;
self.addEventListener('message', async ({ data }) => {
  if(data.close) {
    // Only the driver can finish a submitted link. No more samples are issued.
    // Keep the context alive until asynchronous linking releases the GPU queue.
    await drawing?.catch(() => {});
    while(worker?.tracer?.isCompiling) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    self.postMessage({ closed: true });
    self.close();
    return;
  }
  try {
    worker ??= new WEBVSP_RENDER_WORKER();
    drawing = worker.draw(data);
    await drawing;
  } catch(error) {
    self.postMessage({ failed: true, detail: error.message });
  }
});
