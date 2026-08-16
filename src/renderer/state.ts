/**
 * @file WebVSP state module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { CameraMode, DisplayMode, WasmApi, WvspGeometryData } from './types.js';
import type { WEBVSP_APP } from './win-app.js';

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
  tabState: 'webvsp.editorTabs',
  theme: 'webvsp.theme',
  camera: 'webvsp.camera',
  language: 'webvsp.language',
  grid: 'webvsp.showGrid',
  origin: 'webvsp.showOrigin'
};

/**
 * Mutable renderer state owned by the global application instance.
 */
export class WEBVSP_APP_STATE implements AppState {

  readonly app: WEBVSP_APP;
  geometryById = new Map<string, WvspGeometryData>();
  activeGeometryId: string | null = null;
  activeNodeId: string | null = null;
  wasmApi: WasmApi | null = null;
  displayMode: DisplayMode = 'solid';
  cameraMode: CameraMode = 'perspective';
  lastTabByNode = new Map<string, string>();
  lastSectionIndex: number | null = null;

  /**
   * Creates the mutable renderer state for an application instance.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
    this.app = app;
  }
}
