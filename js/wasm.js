/**
 * @file WebVSP wasm module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./state.js').AppState} AppState */

/** @typedef {import('./geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * Bootstraps the compiled geometry module for the active project.
 */
class WEBVSP_WASM_FACTORY {

  /**
   * Loads the compiled geometry kernel and updates meshes waiting for the native API.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {Promise<void>}
   */
  static async initWasm(state, geometry) {
    try {
      const { default: createGeometryModule } = await import('./wasm/webvsp_cpp.js');
      const { default: createManifold } = await import('./vendor/manifold/manifold.js');
      const [native, manifold] = await Promise.all([createGeometryModule(), createManifold()]);
      manifold.setup();
      geometry.booleans.kernel = manifold;
      state.wasmApi = native;

      const ids = Array.from(state.geometryById.keys());
      ids.forEach((id) => geometry.updateGeometryMesh(id));
    } catch(err) {
      console.error(err);
    }
  }
}

export const { initWasm } = WEBVSP_WASM_FACTORY;

/**
 * WebAssembly lifecycle controller exposed through the application graph.
 */
export class WEBVSP_WASM {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Shared initialization promise, or null before startup.
   * @type {Promise<void> | null}
   */
  ready = null;

  /**
   * Creates the WebAssembly lifecycle controller.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Initializes the WebAssembly module once.
   * @returns Shared WebAssembly initialization promise.
   */
  init() {
    if(!this.ready) {
      this.ready = initWasm(this.app.state, this.app.geometry);
    }
    return this.ready;
  }
}
