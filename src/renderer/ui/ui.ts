/**
 * @file WebVSP ui module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { WvspFile } from '../types.js';
import type { createScene } from '../scene/scene.js';
import { initWindowControls } from './window-controls.js';
import { attachSidebarHandlers } from './sidebar-panel.js';
import { attachEditPanelHandlers, createEditPanel } from './edit-panel.js';
import { createSettingsPanel } from './settings-panel.js';
import { initInfoPanel } from './info-panel.js';
import { initNumberInputScrub } from './number-inputs.js';
import { restoreTabState } from '../settings.js';
import { initGeometryManager } from './edit-panel.js';
import { attachFileHandlers } from './io-panel.js';
import { getGeometryState, setGeometryState, selectGeometryNode } from './geometry-browser-panel.js';
import { createHistoryManager } from '../history.js';
import { startSessionAutoSave } from '../session-autosave.js';
import type { WEBVSP_APP } from '../win-app.js';
import type { WEBVSP_BRIDGE } from '../bridge.js';

type Scene = ReturnType<typeof createScene>;

export type InitUiOptions = {
  initialSession?: WvspFile | null;
  onSessionApplied?: () => void;
  bridge?: WEBVSP_BRIDGE;
};

export const initUi = (state: AppState, geometry: Geometry, scene: Scene, options?: InitUiOptions) => {
  initWindowControls(options?.bridge?.windowControls);
  initNumberInputScrub();
  let history: ReturnType<typeof createHistoryManager> | null = null;
  const editPanel = createEditPanel(state, geometry, scene);
  const {
    layoutUi,
    genUi,
    planUi,
    xformUi,
    designUi,
    propDesignUi,
    airfoilUi,
    sectionsUi,
    propSectionsUi,
    propBladeUi,
    propMoreUi,
    xsecUi,
    skinningUi,
    imageUi,
    anthroUi,
    poseUi
  } = editPanel;

  restoreTabState(state);
  const settings = createSettingsPanel(state, scene);
  initInfoPanel();

  attachSidebarHandlers(options?.bridge);
  const geomManager = initGeometryManager(
    state,
    geometry,
    layoutUi,
    genUi,
    planUi,
    xformUi,
    designUi,
    propDesignUi,
    airfoilUi,
    sectionsUi,
    propSectionsUi,
    propBladeUi,
    propMoreUi,
    xsecUi,
    skinningUi,
    imageUi,
    anthroUi,
    poseUi,
    scene,
    {
      onStateChange: () => history?.commitNow()
    }
  );
  const treeApi = {
    getGeometryState,
    setGeometryState,
    selectGeometryNode
  };
  history = createHistoryManager({
    state,
    geometry,
    treeApi,
    collectGeometryNodes: geomManager.collectGeometryNodes
  });
  const applySession = (session: WvspFile) => {
    if(!history) {
      return;
    }
    geometry.applyWvspData(session, treeApi, geomManager.collectGeometryNodes);
    history.reset();
    options?.onSessionApplied?.();
  };
  history.attach();
  if(options?.initialSession) {
    applySession(options.initialSession);
  } else {
    history.reset();
  }
  const sessionAutoSave = startSessionAutoSave({
    geometry,
    treeApi,
    collectGeometryNodes: geomManager.collectGeometryNodes
  });
  attachEditPanelHandlers(
    layoutUi,
    genUi,
    planUi,
    xformUi,
    designUi,
    propDesignUi,
    airfoilUi,
    sectionsUi,
    propSectionsUi,
    propBladeUi,
    propMoreUi,
    xsecUi,
    skinningUi,
    imageUi,
    anthroUi,
    poseUi
  );
  attachFileHandlers(geometry, scene, treeApi, geomManager.collectGeometryNodes, history, options?.bridge?.file);

  layoutUi.setEditorOpen(false);
  layoutUi.setEditorMode('vehicle');

  return {
    editPanel,
    settings,
    geometryManager: geomManager,
    geometryBrowser: geomManager.browser,
    tree: treeApi,
    history,
    sessionAutoSave,
    openGeomEditor: geomManager.openGeomEditor,
    selectGeometryFromScene: geomManager.selectGeometryFromScene,
    applySession
  };
};

export type Ui = ReturnType<typeof initUi>;

/**
 * UI controller owned by the global application instance.
 */
export interface WEBVSP_UI extends Ui {}

/**
 * Class for WebVSP user-interface control.
 */
export class WEBVSP_UI {

  readonly app: WEBVSP_APP;
  readonly modules: {
    editPanel: Ui['editPanel'];
    settings: Ui['settings'];
    geometryManager: Ui['geometryManager'];
    geometryBrowser: Ui['geometryBrowser'];
    tree: Ui['tree'];
    history: Ui['history'];
    sessionAutoSave: Ui['sessionAutoSave'];
  };

  /**
   * Creates the user-interface controller and publishes its modules.
   * @param app Owning global application.
   * @param options Optional interface initialization settings.
   */
  constructor(app: WEBVSP_APP, options?: InitUiOptions) {
    this.app = app;
    const ui = initUi(app.state, app.geometry, app.scene, { ...options, bridge: app.bridge });
    Object.assign(this, ui);
    this.modules = {
      editPanel: ui.editPanel,
      settings: ui.settings,
      geometryManager: ui.geometryManager,
      geometryBrowser: ui.geometryBrowser,
      tree: ui.tree,
      history: ui.history,
      sessionAutoSave: ui.sessionAutoSave
    };
  }
}
