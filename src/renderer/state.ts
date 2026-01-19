import type { CameraMode, DisplayMode, WasmApi, WvspGeometryData } from "./types.js";

export type AppState = {
  geometryById: Map<string, WvspGeometryData>;
  activeGeometryId: string | null;
  activeNodeId: string | null;
  wasmApi: WasmApi | null;
  displayMode: DisplayMode;
  cameraMode: CameraMode;
  lastTabByNode: Map<string, string>;
  lastSectionIndex: number | null;
};

export const storageKeys = {
  tabState: "webvsp.editorTabs",
  theme: "webvsp.theme",
  camera: "webvsp.camera",
  language: "webvsp.language",
  grid: "webvsp.showGrid",
  origin: "webvsp.showOrigin"
};

export const createAppState = (): AppState => ({
  geometryById: new Map(),
  activeGeometryId: null,
  activeNodeId: null,
  wasmApi: null,
  displayMode: "solid",
  cameraMode: "perspective",
  lastTabByNode: new Map(),
  lastSectionIndex: null
});





