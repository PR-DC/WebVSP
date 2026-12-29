/**
 * @file WebVSP state module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./types.js').CameraMode} CameraMode */

/** @typedef {import('./types.js').DisplayMode} DisplayMode */

/** @typedef {import('./types.js').WasmApi} WasmApi */

/** @typedef {import('./types.js').WvspGeometryData} WvspGeometryData */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * @typedef {object} AppState
 * @property {Map<string, WvspGeometryData>} geometryById
 * @property {string | null} activeGeometryId
 * @property {string | null} activeNodeId
 * @property {WasmApi | null} wasmApi
 * @property {DisplayMode} displayMode
 * @property {CameraMode} cameraMode
 * @property {import('./types.js').MassSettings} massSettings Project measurement units and opt-in shell preset.
 * @property {number} exportScale Output coordinate units represented by one model length unit.
 * @property {Map<string, string>} lastTabByNode
 * @property {number | null} lastSectionIndex
 */

export const storageKeys = {
  tabState: 'webvsp.editorTabs',
  theme: 'webvsp.theme',
  camera: 'webvsp.camera',
  language: 'webvsp.language',
  grid: 'webvsp.showGrid',
  solverWhite: 'webvsp.solverWhite',
  origin: 'webvsp.showOrigin'
};

/**
 * Mutable renderer state owned by the global application instance.
 */
export class WEBVSP_APP_STATE {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Component parameters keyed by geometry tree node ID.
   */
  geometryById = new Map();

  /**
   * ID of the active component, or null when no component is active.
   * @type {string | null}
   */
  activeGeometryId = null;

  /**
   * Selected tree-node ID, including the vehicle root.
   * @type {string | null}
   */
  activeNodeId = null;

  /**
   * Initialized mesh and profile generation exports.
   * @type {WasmApi | null}
   */
  wasmApi = null;

  /**
   * Global surface and wireframe display setting.
   * @type {DisplayMode}
   */
  displayMode = 'solid';

  /**
   * Current perspective or orthographic projection.
   * @type {CameraMode}
   */
  cameraMode = 'perspective';

  /**
   * Output coordinate units represented by one model length unit in mesh exports and reports.
   */
  exportScale = 1;

  /**
   * Project measurement units and optional skin preset. Absent values are unset.
   * @type {import('./types.js').MassSettings}
   */
  massSettings = {};

  /**
   * Most recently selected editor tab for each geometry ID.
   */
  lastTabByNode = new Map();

  /**
   * Last visited section index tracked by the editor.
   * @type {number | null}
   */
  lastSectionIndex = null;

  /**
   * Creates the mutable renderer state for an application instance.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }
}
