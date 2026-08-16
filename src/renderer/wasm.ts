/**
 * @file WebVSP wasm module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from './state.js';
import type { Geometry } from './geometry/geometry.js';
import type { WasmApi } from './types.js';
import type { WEBVSP_APP } from './win-app.js';

export const initWasm = async (state: AppState, geometry: Geometry) => {
  try {
    const wasmModule = await import('./wasm/webvsp_wasm.js');
    state.wasmApi = wasmModule as WasmApi;
    await state.wasmApi.default();

    const ids = Array.from(state.geometryById.keys());
    ids.forEach((id) => geometry.updateGeometryMesh(id));
  } catch(err) {
    console.error(err);
  }
};

/**
 * WebAssembly lifecycle controller exposed through the application graph.
 */
export class WEBVSP_WASM {

  readonly app: WEBVSP_APP;
  ready: Promise<void> | null = null;

  /**
   * Creates the WebAssembly lifecycle controller.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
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
