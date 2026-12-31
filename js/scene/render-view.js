/**
 * @file Progressive rendering of the visible design through the shared viewport.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';
import { physicalSurface } from '../geometry/geometry-materials.js';
import { renderOptions } from './render-settings.js';

/** Fixed PNG dimensions in physical pixels. Viewport uses the current device scale. */
export const renderSizes = {
  viewport: null, custom: null, hd: [1280, 720], full: [1920, 1080], square: [1080, 1080], portrait: [1080, 1920]
};

/**
 * @typedef {object} RenderModel
 * @property {object[]} geometries Owned attribute and index buffers, copied once per source.
 * @property {object[]} materials Linear colors, physical settings and optional texture bitmaps.
 * @property {{geometry:number, material:number, matrix:number[]}[]} instances World-space mesh placements.
 * @property {string} light Environment preset.
 * @property {import('../types.js').RenderOptions} options Lighting and ground settings.
 * @property {string} [hdr] Embedded panorama bytes in base64.
 * @property {boolean} floor Include the shadow receiver.
 */

/**
 * @typedef {object} RenderLens
 * @property {number} width Output width in pixels.
 * @property {number} height Output height in pixels.
 * @property {number[]} pose Camera world matrix in column-major order.
 * @property {number} near Near clipping plane in model units.
 * @property {number} far Far clipping plane in model units.
 * @property {number} aperture Lens diameter in model units.
 * @property {number} focus Focus distance in model units.
 * @property {number} noise Image change threshold in percent, or zero.
 * @property {number} zoom Camera magnification.
 * @property {number[]} [frustum] Orthographic left, right, top and bottom bounds.
 * @property {number} [fov] Vertical perspective field of view in degrees.
 * @property {number} [aspect] Perspective frame width divided by height.
 */

/**
 * @typedef {object} RenderRequest
 * @property {RenderModel} [model] Full mesh data only when geometry or lighting changes.
 * @property {RenderLens} [lens] New camera or image size, invalidating previous samples.
 * @property {import('../types.js').RenderLight[]} [lights] Project emitters on first frame or after a lighting edit.
 * @property {string} engine Preview, studio shading or path tracing.
 * @property {number} exposure Exposure in stops.
 * @property {boolean} sample Advance the accumulation by one frame or tile.
 */

/**
 * Controls a dedicated render worker. The editor owns the camera and a bitmap
 * surface only, so it never has to poll shader handles or read GPU pixels.
 */
export class WEBVSP_RENDER_VIEW {

  /**
   * Keeps camera output separate from the Design canvas and its input handlers.
   * @param {THREE.WebGLRenderer} renderer Design viewport.
   * @param {() => THREE.Mesh[]} visible Editor meshes including symmetry copies.
   * @param {Map<string, import('../types.js').GeometryRender>} renders Editor material records.
   */
  constructor(renderer, visible, renders) {
    this.visible = visible;
    this.renders = renders;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'render-image';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.output = this.canvas.getContext('bitmaprenderer');
    this.design = renderer.domElement;
    this.active = false;
    this.preview = false;
    this.limit = 64;
    this.exposure = 0;
    this.light = 'studio';
    this.floor = true;
    this.engine = 'studio';
    this.resolution = 'viewport';
    this.options = renderOptions();
    this.status = 'empty';
    this.view = new THREE.Matrix4();
    this.projection = new THREE.Matrix4();
    this.size = new THREE.Vector2();
    this.revision = 0;
    this.modelVersion = 0;
    this.onChange = () => {};
    this.onError = () => {};
    this.stop();
  }

  /**
   * Attaches the render image or immediately releases the job on exit.
   * @param {boolean} active Whether the workspace or CLI needs render output.
   * @returns {void}
   */
  setActive(active) {
    this.active = active;
    this.stop();
    this.unavailable = false;
    this.failed = false;
    if(active) document.getElementById('render-preview').append(this.canvas);
    else {
      this.canvas.remove();
      this.canvas.width = 1;
      this.canvas.height = 1;
      this.sources = [];
    }
  }

  /**
   * Resolves custom and fixed output sizes independently of the inspector.
   * @param {object} [shot] Camera record or current view.
   * @returns {number[]|null} Pixel dimensions or null for the viewport.
   */
  outputSize(shot = this) {
    if(shot.resolution !== 'custom') return renderSizes[shot.resolution];
    const { width, height } = shot === this ? this.options : renderOptions(shot.options);
    return [width, height];
  }

  /**
   * Sizes only the worker output. The scene always fills the editor viewport.
   * @param {number} width Viewport width in CSS pixels.
   * @param {number} height Viewport height in CSS pixels.
   * @param {number} ratio Screen pixel ratio for viewport output.
   * @returns {void}
   */
  resize(width, height, ratio) {
    const [w, h] = this.outputSize() ?? this.setup?.job?.viewport ?? [Math.max(1, Math.floor(width * ratio)), Math.max(1, Math.floor(height * ratio))];
    if(this.canvas.width !== w) this.canvas.width = w;
    if(this.canvas.height !== h) this.canvas.height = h;
  }

  /**
   * Detaches a job immediately. Forcibly destroying a compiling WebGL context
   * can lock the shared GPU process and block the next Design draw. Let that
   * worker retire after its driver work finishes, with a bounded lifetime.
   * @returns {void}
   */
  releaseWorker() {
    const worker = this.worker;
    if(!worker) return;
    this.worker = null;
    const timeout = setTimeout(() => worker.terminate(), 180000);
    worker.onerror = worker.onmessageerror = () => {
      clearTimeout(timeout);
      worker.terminate();
    };
    worker.onmessage = ({ data }) => {
      data.bitmap?.close();
      if(data.closed) clearTimeout(timeout);
    };
    worker.postMessage({ close: true });
  }

  /**
   * Drops the current render without waiting for worker cleanup. Late replies
   * cannot become frames of a subsequent job.
   * @returns {void}
   */
  stop() {
    this.releaseWorker();
    this.pending = null;
    this.tracing = false;
    this.paused = false;
    this.dirty = true;
    this.compiling = false;
    this.converged = false;
    this.rateStart = null;
    this.elapsed = 0;
    this.samples = 0;
    this.fraction = 0;
    this.cancelCapture();
  }

  /**
   * Starts a job or toggles pause without counting paused time as stalled progress.
   * @returns {void}
   */
  toggle() {
    if(!this.tracing) {
      this.tracing = true;
      this.started = performance.now();
      this.lastProgress = this.started;
    } else {
      this.paused = !this.paused;
      if(this.paused) this.pauseStart = performance.now();
      else {
        this.started += performance.now() - this.pauseStart;
        if(this.rateStart) this.rateStart += performance.now() - this.pauseStart;
        this.lastProgress = performance.now();
      }
    }
    this.forceDraw = true;
  }

  /**
   * Copies mesh buffers without detaching any data used by Design. Yield
   * between large chunks so a dense model can still be cancelled during upload.
   * @param {Worker} worker Owner of the pending upload.
   * @param {Transferable[]} transfer Buffers and images to send by ownership transfer.
   * @returns {Promise<RenderModel>} Shared resources and instance transforms.
   */
  async pack(worker, transfer) {
    const model = { light: this.light, floor: this.floor, geometries: [], materials: [], instances: [] };
    model.options = { ...this.options };
    model.hdr = this.setup.environments.find((item) => item.name === this.options.hdr)?.data;
    const geometries = new Map();
    const materials = new Map();
    let start = performance.now();
    const copy = async (array) => {
      const result = new array.constructor(array.length);
      const step = 262144;
      for(let offset = 0; offset < array.length; offset += step) {
        if(performance.now() - start > 6) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if(worker !== this.worker) throw new DOMException('Cancelled', 'AbortError');
          start = performance.now();
        }
        result.set(array.subarray(offset, offset + step), offset);
      }
      transfer.push(result.buffer);
      return result;
    };
    for(const source of this.sources) {
      const record = this.renders.get(source.userData.nodeId);
      const params = record?.materialParams;
      const base = record?.baseMaterial ?? source.material;
      if(!materials.has(base)) {
        const diffuse = params?.diffuse;
        const emission = params?.emissive;
        const image = base.map ? await createImageBitmap(base.map.image, {
          imageOrientation: base.map.flipY ? 'flipY' : 'none', premultiplyAlpha: 'none'
        }) : null;
        if(image) transfer.push(image);
        materials.set(base, model.materials.length);
        model.materials.push({
          image, color: diffuse && record.materialMode !== 'unlit' ? [diffuse.r, diffuse.g, diffuse.b] : base.color.toArray(),
          emissive: emission ? [emission.r, emission.g, emission.b] : [0, 0, 0],
          ...physicalSurface(params),
          opacity: params?.alpha ?? base.opacity,
          transparent: params ? params.alpha < 1 || Boolean(base.map) : base.transparent
        });
      }
      const geometry = source.geometry;
      if(!geometries.has(geometry)) {
        const attributes = {};
        for(const [name, attribute] of Object.entries(geometry.attributes)) {
          const { itemSize, normalized } = attribute;
          attributes[name] = { itemSize, normalized, array: await copy(attribute.array) };
        }
        geometries.set(geometry, model.geometries.length);
        model.geometries.push({ attributes, index: geometry.index ? await copy(geometry.index.array) : null });
      }
      source.updateWorldMatrix(true, false);
      model.instances.push({
        geometry: geometries.get(geometry), material: materials.get(base), matrix: source.matrixWorld.toArray()
      });
    }
    return model;
  }

  /**
   * Starts an isolated WebGL context on demand. Never fall back to compiling
   * on the editor thread when a browser rejects worker modules or WebGL.
   * @returns {Worker} Worker for this Render session.
   */
  createWorker() {
    return new Worker(new URL('./render-worker.js', import.meta.url), { type: 'module' });
  }

  /**
   * Handles an unsupported context, failed job or stalled worker. A failed
   * progressive pass can retry from a fresh shaded preview.
   * @param {string} reason Notification translation key.
   * @returns {void}
   */
  fail(reason) {
    const preview = !this.tracing;
    this.stop();
    if(preview) {
      this.failed = true;
      this.unavailable = true;
    }
    this.onError(preview ? 'render.unavailable' : reason);
    this.update();
  }

  /**
   * Sends a single frame. The next draw picks up the latest camera instead
   * of queuing every intermediate orbit event while a worker is busy.
   * @param {THREE.Camera} camera Output camera.
   * @param {boolean} sample Advance one progressive sample or tile.
   * @returns {Promise<void>}
   */
  async request(camera, sample) {
    const transfer = [];
    let worker = this.worker;
    try {
      if(!worker) {
        if(!this.output) throw new Error('bitmaprenderer');
        worker = this.createWorker();
        this.worker = worker;
        worker.onmessage = ({ data }) => {
          if(this.worker !== worker) {
            data.bitmap?.close();
            return;
          }
          this.receive(data);
        };
        worker.onerror = worker.onmessageerror = () => {
          if(this.worker === worker) this.fail('render.failed');
        };
      }
      const lens = this.sendLens ? {
        width: this.size.x, height: this.size.y, pose: this.view.toArray(),
        near: camera.near, far: camera.far, zoom: camera.zoom,
        frustum: camera.isOrthographicCamera ? [camera.left, camera.right, camera.top, camera.bottom] : undefined,
        aperture: camera.isPerspectiveCamera ? this.options.aperture : 0,
        focus: this.options.focus || camera.position.distanceTo(this.setup.active
          ? this.setup.target : this.setup.scene.modules.core.controls.target),
        noise: this.options.noise, fov: camera.fov, aspect: camera.aspect
      } : undefined;
      const engine = this.tracing && (this.samples > 0 || (sample && this.imageReady)) ? this.engine : 'preview';
      if(engine === 'preview') this.lastProgress = performance.now();
      const request = { engine, sample, exposure: this.exposure, lens };
      if(this.sendLights || this.sendModel) {
        request.lights = this.setup?.lights ?? [];
        this.sendLights = false;
      }
      this.pending = { revision: this.revision, model: this.modelVersion, engine, exposure: this.exposure };
      this.sendLens = false;
      this.forceDraw = false;
      if(this.sendModel) {
        this.sendModel = false;
        request.model = await this.pack(worker, transfer);
      }
      if(worker !== this.worker) return;
      worker.postMessage(request, transfer);
      transfer.length = 0;
    } catch(error) {
      if(worker === this.worker) {
        console.warn(error);
        this.fail('render.failed');
      }
    } finally {
      for(const item of transfer) item.close?.();
    }
  }

  /**
   * Presents completed frames and discards invalidated sample counts.
   * @param {{failed?:boolean,detail?:string,bitmap?:ImageBitmap,fraction:number,converged?:boolean,compiling:boolean,unavailable:boolean,surfaces:number}} data Worker result.
   * @returns {void}
   */
  receive(data) {
    if(data.failed) {
      if(data.detail) console.warn(data.detail);
      this.fail('render.failed');
      return;
    }
    const pending = this.pending;
    this.pending = null;
    this.unavailable = data.unavailable;
    const current = pending.revision === this.revision;
    if(current) {
      this.surfaces = data.surfaces;
      if(data.fraction !== this.fraction || pending.engine === 'preview') this.lastProgress = performance.now();
      this.fraction = data.fraction;
      this.samples = Math.floor(this.fraction);
      this.compiling = data.compiling;
      this.converged = !!data.converged;
      if(this.samples >= 1 && !this.rateStart) this.rateStart = this.paused ? this.pauseStart : performance.now();
    }
    // During continuous motion show the last available preview. Only the
    // latest pose and exposure can satisfy a pending PNG request.
    if(data.bitmap) {
      if(current || (pending.engine === 'preview' && pending.model === this.modelVersion)) {
        this.output.transferFromImageBitmap(data.bitmap);
        if(current && pending.exposure === this.exposure) {
          this.imageReady = true;
          this.captureReady?.(true);
          this.captureReady = null;
        }
      } else {
        data.bitmap.close();
      }
    }
    this.update();
  }

  /**
   * Invalidates outstanding exports when the user stops a job or leaves Render.
   * @returns {void}
   */
  cancelCapture() {
    this.imageReady = false;
    this.captureReady?.(false);
    this.captureReady = null;
  }

  /**
   * Captures the last displayed frame, waiting for a new lens or scene if needed.
   * @returns {Promise<Blob|null>} PNG, or null if the shot was cancelled.
   */
  async capture() {
    if(this.failed || this.empty || !this.active) return null;
    if(!this.imageReady && !await new Promise((resolve) => { this.captureReady = resolve; })) return null;
    return new Promise((resolve) => this.canvas.toBlob(resolve, 'image/png'));
  }

  /**
   * Includes adaptive completion without inflating the sample count.
   * @returns {boolean} Whether the rendered image meets either stop condition.
   */
  get finished() {
    return this.converged || this.samples >= this.limit;
  }

  /**
   * Estimates seconds to the sample limit after the first complete sample.
   * @returns {number} Remaining active time excluding compilation and pauses.
   */
  get remaining() {
    if(!this.rateStart || this.finished || this.samples <= 1) return 0;
    const elapsed = (this.paused ? this.pauseStart : performance.now()) - this.rateStart;
    return Math.ceil(elapsed / 1000 * (this.limit - this.fraction) / (this.fraction - 1));
  }

  /**
   * Reports elapsed time even while a worker is blocked in shader compilation.
   * @returns {void}
   */
  update() {
    const status = this.empty ? 'empty' : this.unavailable ? 'unavailable' : !this.tracing ? 'preview'
      : this.finished ? 'done' : this.paused ? 'paused' : this.compiling ? 'compiling'
        : !this.fraction && this.engine === 'path' ? 'preparing' : 'running';
    if(this.status !== status || this.lastCount !== this.fraction || this.lastElapsed !== this.elapsed) {
      this.status = status;
      this.lastCount = this.fraction;
      this.lastElapsed = this.elapsed;
      this.onChange();
    }
  }

  /**
   * Submits changes and runs the watchdog independently of the worker.
   * @param {THREE.Camera} camera Output camera for the chosen shot.
   * @returns {void}
   */
  draw(camera) {
    if(this.failed) return;
    const now = performance.now();
    const refresh = this.dirty;
    if(refresh) {
      this.dirty = false;
      this.sources = this.visible().filter((source) => source.geometry.attributes.position?.count &&
        this.renders.get(source.userData.nodeId)?.materialParams?.alpha !== 0);
      this.empty = !this.sources.length;
      this.modelVersion += 1;
      this.sendModel = true;
      if(this.empty) {
        this.output?.transferFromImageBitmap(null);
        this.cancelCapture();
      }
    }
    camera.updateMatrixWorld();
    // OrbitControls reconstructs its spherical coordinates even at rest.
    const changed = (current, last) => current.elements.some((value, i) =>
      Math.abs(value - last.elements[i]) > 1e-11 * Math.max(1, Math.abs(value)));
    const moved = changed(camera.matrixWorld, this.view) || changed(camera.projectionMatrix, this.projection) ||
      this.size.x !== this.canvas.width || this.size.y !== this.canvas.height;
    if(moved || refresh || this.lightsDirty || this.lensDirty) {
      this.lensDirty = false;
      this.rateStart = null;
      this.converged = false;
      if(this.lightsDirty) {
        this.sendLights = true;
        this.lightsDirty = false;
      }
      this.view.copy(camera.matrixWorld);
      this.projection.copy(camera.projectionMatrix);
      this.size.set(this.canvas.width, this.canvas.height);
      this.revision += 1;
      this.sendLens = true;
      this.samples = 0;
      this.fraction = 0;
      this.elapsed = 0;
      this.started = this.paused ? this.pauseStart : now;
      this.lastProgress = now;
      this.compiling = false;
      this.forceDraw = true;
      this.imageReady = false;
    }
    if(this.lastExposure !== this.exposure) {
      this.imageReady = false;
      this.forceDraw = true;
      this.lastExposure = this.exposure;
    }
    const running = this.tracing && !this.paused && !this.empty && !this.unavailable && !this.finished;
    if(running) this.elapsed = Math.floor((now - this.started) / 1000);
    if(running && this.status === 'done') this.lastProgress = now;
    if((running || (this.pending && !this.tracing)) && now - this.lastProgress > 180000) {
      this.fail('render.timeout');
      return;
    }
    const requested = !this.setup.active || this.preview || this.tracing || this.captureReady;
    if(requested && !this.empty && !this.pending && (running || this.forceDraw)) {
      void this.request(camera, running && !moved && !refresh);
    }
    this.update();
  }
}
