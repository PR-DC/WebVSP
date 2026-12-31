/**
 * @file WebVSP ui module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').WvspFile} WvspFile */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { initWindowControls } from './window-controls.js';
import { attachSidebarHandlers } from './sidebar-panel.js';
import { attachEditPanelHandlers, createEditPanel, initGeometryManager } from './edit-panel.js';
import { createSettingsPanel } from './settings-panel.js';
import { initInfoPanel } from './info-panel.js';
import { initNumberInputScrub } from './number-inputs.js';
import { restoreTabState } from '../settings.js';
import { WEBVSP_BOOLEAN_PANEL } from './boolean-panel.js';
import { WEBVSP_CONTEXT_HELP } from './context-help.js';
import { WEBVSP_NOTIFICATIONS } from './notifications.js';
import { WEBVSP_WORKSPACES } from './workspaces.js';
import { WEBVSP_PROP_IMPORT_PANEL } from './prop-import-panel.js';
import { attachFileHandlers } from './io-panel.js';
import { getGeometryNode, getGeometryState, setGeometryState, selectGeometryNode } from './geometry-browser-panel.js';
import { createHistoryManager } from '../history.js';
import { startSessionAutoSave } from '../session-autosave.js';

/** @typedef {import('../win-app.js').WEBVSP_APP} WEBVSP_APP */

/** @typedef {import('../bridge.js').WEBVSP_BRIDGE} WEBVSP_BRIDGE */

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} InitUiOptions
 * @property {WvspFile | null} [initialSession]
 * @property {() => void} [onSessionApplied]
 * @property {WEBVSP_BRIDGE} [bridge]
 */

/**
 * Connects the editor panels, selection state and session management.
 */
class WEBVSP_UI_FACTORY {

  /**
   * Initializes the editor controls with the current scene and restored session.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @param {InitUiOptions} [options]
   * @returns {object}
   */
  static initUi(state, geometry, scene, options) {
    initWindowControls(options?.bridge?.windowControls);
    initNumberInputScrub();

    /**
     * @type {ReturnType<typeof createHistoryManager> | null}
     */
    let history = null;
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
      rocketUi,
      skinningUi,
      imageUi,
      anthroUi,
      poseUi,
      controlUi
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
      rocketUi,
      skinningUi,
      imageUi,
      anthroUi,
      poseUi,
      controlUi,
      scene,
      {
        onStateChange: () => history?.commitNow()
      }
    );
    const notifications = new WEBVSP_NOTIFICATIONS();
    const help = new WEBVSP_CONTEXT_HELP();
    const workspaces = new WEBVSP_WORKSPACES(scene.app, notifications);
    const booleanPanel = new WEBVSP_BOOLEAN_PANEL(state, geometry.booleans, geomManager.browser, scene, notifications);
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

    /**
     * @param {WvspFile} session
     */
    const applySession = (session) => {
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

    /** Opens the active geometry editor on the transform tab for the viewport gizmo. */
    const openTransformEditor = () => {
      const activeId = state.activeGeometryId ?? state.activeNodeId;
      const node = activeId ? getGeometryNode(activeId) : null;
      if(!node || node.type === 'vehicle') {
        return;
      }
      const editor = document.getElementById('geom-editor');
      if(editor?.classList.contains('hidden')) {
        geomManager.openGeomEditor(node.id, node.label);
      }
      if(layoutUi.getTabsForType(node.type).includes('xform')) {
        layoutUi.tabController?.activateTab?.('xform');
      }
    };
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
      rocketUi,
      skinningUi,
      imageUi,
      anthroUi,
      poseUi,
      controlUi
    );
    const propImport = new WEBVSP_PROP_IMPORT_PANEL(state, geometry, editPanel, history, notifications);
    attachFileHandlers(geometry, scene, treeApi, geomManager.collectGeometryNodes, notifications, history, options?.bridge?.file);

    layoutUi.setEditorOpen(false);
    layoutUi.setEditorMode('vehicle');

    return {
      editPanel,
      help,
      notifications,
      workspaces,
      propImport,
      booleanPanel,
      settings,
      geometryManager: geomManager,
      geometryBrowser: geomManager.browser,
      tree: treeApi,
      history,
      sessionAutoSave,
      openGeomEditor: geomManager.openGeomEditor,
      openTransformEditor,
      selectGeometryFromScene: (id, label) => {
        if(!booleanPanel.pick(id)) geomManager.selectGeometryFromScene(id, label);
      },
      applySession
    };
  }
}

export const { initUi } = WEBVSP_UI_FACTORY;

/**
 * @typedef {ReturnType<typeof initUi>} Ui
 */

/**
 * UI controller owned by the global application instance.
 */

/**
 * Class for WebVSP user-interface control.
 */
export class WEBVSP_UI {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Application subsystem references.
   * @type {{ editPanel: Ui['editPanel']; settings: Ui['settings']; geometryManager: Ui['geometryManager']; geometryBrowser: Ui['geometryBrowser']; tree: Ui['tree']; history: Ui['history']; sessionAutoSave: Ui['sessionAutoSave']; }}
   */
  modules;

  /**
   * Creates the user-interface controller and publishes its modules.
   * @param {WEBVSP_APP} app Owning global application.
   * @param {InitUiOptions} [options] Optional interface initialization settings.
   */
  constructor(app, options) {
    this.app = app;
    const ui = initUi(app.state, app.geometry, app.scene, { ...options, bridge: app.bridge });
    Object.assign(this, ui);

    // Model tools share the component editor's space. Keep its tab and selection
    // intact until the user explicitly opens a different editor.
    const { cogPanel } = app.scene_manager;
    const { booleanPanel } = ui;
    const closeModelEditors = () => {
      booleanPanel.close();
      cogPanel.setOpen(false);
    };
    cogPanel.toggle.addEventListener('click', () => booleanPanel.close());
    document.getElementById('boolean-open').addEventListener('click', () => cogPanel.setOpen(false));
    document.addEventListener('editor-open-change', (event) => {
      // Undoing a bulk thickness change rebuilds the active component editor
      // underneath the analysis. The mass scope and component picks must stay live.
      if(!event.detail) return;
      booleanPanel.close();
      if(!ui.history.isRestoring()) cogPanel.setOpen(false);
    });
    for(const button of document.querySelectorAll('#transform-gizmo-toggle, #cross-section-toggle, .sidebar-button:not(.sidebar-tool)')) {
      button.addEventListener('click', closeModelEditors);
    }
    document.addEventListener('keydown', (event) => {
      if(event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog:modal')
        && document.querySelector('.model-editor[open]')) {
        event.preventDefault();
        if(cogPanel.picking) cogPanel.setPicking(false);
        else closeModelEditors();
      }
    });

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
