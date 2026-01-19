import type { AppState } from "../state.js";
import type { Geometry } from "../geometry/geometry.js";
import type { WvspFile } from "../types.js";
import type { createScene } from "../scene/scene.js";
import { initWindowControls } from "./window-controls.js";
import { attachSidebarHandlers } from "./sidebar-panel.js";
import { attachEditPanelHandlers, createEditPanel } from "./edit-panel.js";
import { createSettingsPanel } from "./settings-panel.js";
import { initInfoPanel } from "./info-panel.js";
import { initNumberInputScrub } from "./number-inputs.js";
import { restoreTabState } from "../settings.js";
import { initGeometryManager } from "./edit-panel.js";
import { attachFileHandlers } from "./io-panel.js";
import { getGeometryState, setGeometryState, selectGeometryNode } from "./geometry-browser-panel.js";
import { createHistoryManager } from "../history.js";
import { startSessionAutoSave } from "../session-autosave.js";

type Scene = ReturnType<typeof createScene>;

type InitUiOptions = {
  initialSession?: WvspFile | null;
  onSessionApplied?: () => void;
};

export const initUi = (
  state: AppState,
  geometry: Geometry,
  scene: Scene,
  options?: InitUiOptions
) => {
  initWindowControls();
  initNumberInputScrub();
  let history: ReturnType<typeof createHistoryManager> | null = null;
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
  } = createEditPanel(
    state,
    geometry,
    scene
  );

  restoreTabState(state);
  createSettingsPanel(state, scene);
  initInfoPanel();

  attachSidebarHandlers();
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
    if (!history) {
      return;
    }
    geometry.applyWvspData(session, treeApi, geomManager.collectGeometryNodes);
    history.reset();
    options?.onSessionApplied?.();
  };
  history.attach();
  if (options?.initialSession) {
    applySession(options.initialSession);
  } else {
    history.reset();
  }
  startSessionAutoSave({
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
  attachFileHandlers(geometry, scene, treeApi, geomManager.collectGeometryNodes, history);

  layoutUi.setEditorOpen(false);
  layoutUi.setEditorMode("vehicle");

  return {
    openGeomEditor: geomManager.openGeomEditor,
    selectGeometryFromScene: geomManager.selectGeometryFromScene,
    applySession
  };
};
