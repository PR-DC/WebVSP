import type { AppState } from "./state.js";
import type { Geometry } from "./geometry/geometry.js";
import type { WasmApi } from "./types.js";

export const initWasm = async (state: AppState, geometry: Geometry) => {
  try {
    const wasmModule = await import("./wasm/webvsp_wasm.js");
    state.wasmApi = wasmModule as WasmApi;
    await state.wasmApi.default();

    const ids = Array.from(state.geometryById.keys());
    ids.forEach((id) => geometry.updateGeometryMesh(id));
  } catch (err) {
    console.error(err);
  }
};





