/**
 * @file WebVSP edit panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').DisplayMode} DisplayMode */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').XFormParams} XFormParams */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */

/** @typedef {import('../types.js').PropSectionState} PropSectionState */

/** @typedef {import('../types.js').WingParams} WingParams */

/** @typedef {import('../types.js').XSecState} XSecState */

/** @typedef {import('../types.js').AirfoilsState} AirfoilsState */

/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */
import {
  getEffectiveDisplayMode,
  getGeometryNode,
  initGeometryBrowser,
  setGeometrySelection
} from './geometry-browser-panel.js';

/** @typedef {import('./geometry-browser-panel.js').GeometryNode} GeometryNode */
import { createEditPanelGen } from './edit-panel-gen.js';
import { WEBVSP_SURFACE_PANEL } from './surface-panel.js';
import { createEditPanelDesign } from './edit-panel-design.js';
import { createEditPanelImage } from './edit-panel-image.js';
import { createEditPanelPlan } from './edit-panel-plan.js';
import { WEBVSP_CONTROL_SURFACE_PANEL } from './edit-panel-control-surfaces.js';
import { createEditPanelXform } from './edit-panel-xform.js';
import { createEditPanelAirfoils } from './edit-panel-airfoils.js';
import { createEditPanelSections } from './edit-panel-sections.js';
import { createEditPanelXSec } from './edit-panel-xsec.js';
import { createEditPanelRocket } from './edit-panel-rocket.js';
import { createEditPanelSkinning } from './edit-panel-skinning.js';
import { createEditPanelProp } from './edit-panel-prop.js';
import { createEditPanelPropSections } from './edit-panel-prop-sections.js';
import { createEditPanelPropBlade } from './edit-panel-prop-blade.js';
import { createEditPanelPropMore } from './edit-panel-prop-more.js';
import { createEditPanelAnthro } from './edit-panel-anthro.js';
import { createEditPanelPose } from './edit-panel-pose.js';
import { beginInputDefaultSession, captureInputDefaults, initInputContextMenu } from './input-context-menu.js';

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { createLayoutUI } from './edit-panel-layout.js';
import { changePrimitiveShape } from '../geometry/geometry-primitives.js';
import { getGeometryDefinitions } from '../geometry/geometry-registry.js';

/**
 * @typedef {object} LayoutUi
 * @property {(label: string) => void} updateEditorTitle
 * @property {(open: boolean) => void} setEditorOpen
 */

/**
 * Coordinates editor selection, tab visibility and parameter updates.
 */
class WEBVSP_EDIT_PANEL {

  /**
   * Sets the active editor geometry type.
   * @param {GeometryNode['type'] | null} type
   * @returns {void}
   */
  static setActiveEditorGeomType(type) {
    if(!document.body) {
      return;
    }
    document.body.dataset.activeEditorGeomType = type ?? '';
  }

  /**
   * Attaches the edit panel handlers.
   * @param {LayoutUi} layoutUi
   * @param {GenUi} genUi
   * @param {PlanUi} planUi
   * @param {XformUi} xformUi
   * @param {DesignUi} designUi
   * @param {PropDesignUi} propDesignUi
   * @param {AirfoilUi} airfoilUi
   * @param {SectionsUi} sectionsUi
   * @param {PropSectionsUi} propSectionsUi
   * @param {PropBladeUi} propBladeUi
   * @param {PropMoreUi} propMoreUi
   * @param {XSecUi} xsecUi
   * @param {RocketUi} rocketUi
   * @param {SkinningUi} skinningUi
   * @param {ImageUi} imageUi
   * @param {AnthroUi} anthroUi
   * @param {PoseUi} poseUi
   * @param {{attachControlSurfaceHandlers: () => void}} controlUi
   * @returns {void}
   */
  static attachEditPanelHandlers(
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
  ) {
    genUi.attachGenHandlers(layoutUi);
    planUi.attachPlanHandlers();
    xformUi.attachXformHandlers();
    designUi.attachDesignHandlers();
    initInputContextMenu();
    propDesignUi.attachPropHandlers();
    airfoilUi.attachAirfoilHandlers();
    sectionsUi.attachSectionHandlers();
    propSectionsUi.attachPropSectionHandlers();
    propBladeUi.attachPropBladeHandlers();
    propMoreUi.attachPropMoreHandlers();
    xsecUi.attachXSecHandlers();
    rocketUi.attach();
    skinningUi.attachSkinningHandlers();
    imageUi.attachImageHandlers();
    anthroUi.attachAnthroHandlers();
    poseUi.attachPoseHandlers();
    controlUi.attachControlSurfaceHandlers();

    const editorClose = document.getElementById('editor-close');
    editorClose?.addEventListener('click', () => {
      layoutUi.setEditorOpen(false);
    });

    document.addEventListener('pointerdown', (event) => {
      const editor = document.getElementById('geom-editor');
      const browser = document.getElementById('geom-browser');
      const viewport = document.getElementById('viewport');
      const inputContextMenu = document.getElementById('input-context-menu');
      const target = event.target;
      if(!editor || !browser || !target || document.body.dataset.workspace === 'render' || target.closest('.workspace-tabs')) {
        return;
      }
      if(!editor.classList.contains('hidden')) {
        const inEditor = editor.contains(target) || target.closest?.('.model-editor, .sidebar-tool, .header-panel');
        const inBrowser = browser.contains(target);
        const inViewport = viewport ? viewport.contains(target) : false;
        const inViewportToolbar = target.closest?.('.viewport-toolbar') ?? false;
        const inInputContextMenu = inputContextMenu?.contains(target) ?? false;
        const inColorPicker = (target).closest?.('.pcr-app, .pickr, .pcr-button, .pcr-color-picker') ?? false;
        if(!inEditor && !inBrowser && !inViewport && !inViewportToolbar
          && !inInputContextMenu && !inColorPicker) {
          layoutUi.setEditorOpen(false);
        }
      }
    });
  }

  /**
   * Builds the edit panel and connects its tabs to geometry selection.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @returns {object}
   */
  static createEditPanel(state, geometry, scene) {
    const layoutUi = createLayoutUI(state, scene);
    const genUi = createEditPanelGen(state, geometry, scene);
    const planUi = createEditPanelPlan(state, geometry);
    const controlUi = new WEBVSP_CONTROL_SURFACE_PANEL(state, geometry);
    const xformUi = createEditPanelXform(state, geometry);
    const designUi = createEditPanelDesign(state, geometry);
    const propDesignUi = createEditPanelProp(state, geometry);
    const airfoilUi = createEditPanelAirfoils(state, geometry, scene);
    const sectionsUi = createEditPanelSections(state, geometry, scene, planUi, airfoilUi);
    const propSectionsUi = createEditPanelPropSections(state, geometry, scene, propDesignUi);
    const propBladeUi = createEditPanelPropBlade(state, geometry, propDesignUi);
    const propMoreUi = createEditPanelPropMore(state, geometry);
    propDesignUi.setMoreSync?.(propMoreUi.applyPropMoreInputs);
    const skinningUi = createEditPanelSkinning(state, geometry, scene);
    const xsecUi = createEditPanelXSec(state, geometry, scene, skinningUi);
    const rocketUi = createEditPanelRocket(state, geometry, scene, xsecUi);
    skinningUi.setXSecSync?.(xsecUi);
    const imageUi = createEditPanelImage(state, geometry);
    const anthroUi = createEditPanelAnthro(state, geometry);
    const poseUi = createEditPanelPose(state, geometry);
    const surfaceUi = new WEBVSP_SURFACE_PANEL(state, geometry, () => {
      const entry = state.geometryById.get(state.activeGeometryId);
      if(entry?.rocketBody) rocketUi.apply();
      if(entry?.fuselage) xsecUi.applyXSecInputs(entry.fuselage.xsecs);
    });

    return {
      surfaceUi,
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
    };
  }

  /**
   * Initializes the geometry manager.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {LayoutUiManager} layoutUi
   * @param {GenUi} genUi
   * @param {PlanUiManager} planUi
   * @param {XformUiManager} xformUi
   * @param {DesignUiManager} designUi
   * @param {PropDesignUiManager} propDesignUi
   * @param {AirfoilUiManager} airfoilUi
   * @param {SectionsUiManager} sectionsUi
   * @param {PropSectionsUiManager} propSectionsUi
   * @param {PropBladeUiManager} propBladeUi
   * @param {PropMoreUiManager} propMoreUi
   * @param {XSecUiManager} xsecUi
   * @param {RocketUi} rocketUi
   * @param {SkinningUiManager} skinningUi
   * @param {ImageUiManager} imageUi
   * @param {AnthroUi} anthroUi
   * @param {PoseUi} poseUi
   * @param {{applyControlSurfaceInputs: (state: import('../types.js').WingControlSurfaceState) => void}} controlUi
   * @param {SceneManager} scene
   * @param {{ onStateChange?: () => void; }} [options]
   * @returns {object}
   */
  static initGeometryManager(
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
    options
  ) {

    /**
     * @param {string | null | undefined} tab
     * @param {GeometryNode['type']} type
     */
    const normalizeEditorTab = (tab, type) => {
      if(type === 'wing' && tab === 'plan') return 'design';
      if(type === 'prop') {
        if(tab === 'prop') {
          return 'design';
        }
        if(tab === 'propsec') {
          return 'xsec';
        }
      }
      return tab ?? null;
    };

    /**
     * @param {GeometryNode['type']} type
     */
    const setXSecGroupVisibility = (type) => {
      const groups = Array.from(document.querySelectorAll('.xsec-group'));
      if(!groups.length) {
        return;
      }
      const key = type === 'prop' ? 'prop' : 'xsec';
      groups.forEach((group) => {
        group.classList.toggle('active', group.dataset.xsec === key);
      });
    };

    /**
     * @param {string} id
     * @param {string} [label]
     */
    const openGeomEditor = (id, label) => {
      const node = getGeometryNode(id);
      if(!node) {
        return;
      }
      const entry = geometry.getGeometryEntry(id);
      if(entry && entry.type !== node.type) {
        entry.type = node.type;
      }
      const previousId = state.activeGeometryId;
      state.activeGeometryId = node.type === 'vehicle' ? null : id;
      state.activeNodeId = id;
      if(previousId && previousId !== id) {
        scene.setSectionHighlight(previousId, null, false);
        scene.setSectionBoxHighlight(previousId, null, false);
        scene.setSkinningGuidesVisible(previousId, false);
      }
      const nameInput = document.getElementById('gen-name');
      const resolvedLabel = label ?? node.label;
      layoutUi.updateEditorTitle(resolvedLabel);
      if(nameInput) {
        nameInput.value = resolvedLabel;
      }
      layoutUi.setEditorMode(node.type);
      setActiveEditorGeomType(node.type);
      setXSecGroupVisibility(node.type);
      rocketUi.setVisible(node.type === 'rocket-body');
      const lastTab = normalizeEditorTab(state.lastTabByNode.get(id) ?? (node.type === 'boolean' ? 'design' : null), node.type);
      const allowedTabs = layoutUi.getTabsForType(node.type);
      const nextTab = allowedTabs.includes(lastTab ?? '') && lastTab ? lastTab : (allowedTabs[0] ?? 'gen');
      layoutUi.tabController?.activateTab?.(nextTab);
      layoutUi.setEditorOpen(true);
      beginInputDefaultSession(id);
      const appearance = node.type === 'vehicle' ? null : geometry.getAppearance(id);
      genUi.applyGenInputs(node, appearance);
      if(node.type === 'vehicle') {
        scene.setSelection(null);
        return;
      }
      const xform = xformUi.ensureXform(id);
      xformUi.applyXformToInputs(xform);
      geometry.applyXformToRender(id);
      geometryOpenHandlers[node.type]?.(id, node);
      if(node.type === 'boolean') {
        document.dispatchEvent(new CustomEvent('webvsp:boolean-select', { detail: id }));
      }
      captureInputDefaults(document.querySelector('#geom-editor .editor-body'));
      scene.setSelection(id);
    };

    /**
     * @param {string} id
     * @param {string} [label]
     */
    const selectGeometryFromScene = (id, label) => {
      const node = getGeometryNode(id);
      if(!node) {
        return;
      }
      setGeometrySelection(node.id, { notify: false });
      openGeomEditor(node.id, label);
    };

    /**
     * @param {GeometryNode} root
     */
    const collectGeometryNodes = (root) => {

      /**
       * @type {GeometryNode[]}
       */
      const nodes = [];

      /**
       * @param {GeometryNode} node
       */
      const walk = (node) => {
        if(node.type !== 'vehicle') {
          nodes.push(node);
        }
        node.children.forEach(walk);
      };
      walk(root);
      return nodes;
    };

    const tabController = layoutUi.tabController;

    /**
     * @type {Partial<Record<GeometryNode['type'], (id: string) => void>>}
     */
    const geometryInitHandlers = {
      wing: (id) => {
        geometry.getWingSectionState(id);
        geometry.getWingAirfoilsState(id);
        geometry.getWingControlSurfaceState(id);
      },
      fuselage: (id) => {
        geometry.getFuselageDesignParams(id);
        geometry.getFuselageXSecState(id);
      },
      'rocket-body': (id) => {
        geometry.getRocketBodyDesignParams(id);
        geometry.getRocketBodyProfile(id);
      },
      box: (id) => {
        geometry.getBoxDesignParams(id);
      },
      sphere: (id) => {
        geometry.getSphereDesignParams(id);
      },
      cylinder: (id) => {
        geometry.getCylinderDesignParams(id);
      },
      cone: (id) => {
        geometry.getConeDesignParams(id);
      },
      disk: (id) => {
        geometry.getDiskDesignParams(id);
      },
      plane: (id) => {
        geometry.getPlaneDesignParams(id);
      },
      ellipsoid: (id) => {
        geometry.getEllipsoidDesignParams(id);
      },
      pod: (id) => {
        geometry.getPodDesignParams(id);
      },
      bor: (id) => {
        geometry.getBorDesignParams(id);
        geometry.getBorXSecState(id);
      },
      human: (id) => {
        geometry.getHumanAnthropometricParams(id);
        geometry.getHumanPoseParams(id);
      },
      duct: (id) => {
        geometry.getDuctDesignParams(id);
      },
      prop: (id) => {
        geometry.getPropDesignParams(id);
        geometry.getPropCurves(id);
        geometry.getPropSectionState(id);
        geometry.getPropMoreParams(id);
      },
      image: (id) => {
        geometry.getImageParams(id);
      }
    };

    /**
     * @type {Partial<Record<GeometryNode['type'], (id: string, node: GeometryNode) => void>>}
     */
    const geometryOpenHandlers = {
      wing: (id) => {
        designUi.applyDesignInputs(id, 'wing');
        const plan = geometry.getGeometryEntry(id)?.wing?.plan;
        if(plan) {
          planUi.applyParamsToInputs(plan);
        }
        const sectionState = geometry.getWingSectionState(id);
        if(sectionState) {
          state.lastSectionIndex = sectionState.activeIndex;
          sectionsUi.applySectionInputs(sectionState);
        }
        const airfoilState = geometry.getWingAirfoilsState(id);
        if(airfoilState) {
          airfoilUi.applyAirfoilsInputs(airfoilState);
        }
        const controlState = geometry.getWingControlSurfaceState(id);
        if(controlState) {
          controlUi.applyControlSurfaceInputs(controlState);
        }
        planUi.updatePlanOutputsForActiveWing();
      },
      fuselage: (id, node) => {
        designUi.applyDesignInputs(id, node.type);
        const xsecState = geometry.getFuselageXSecState(id);
        if(xsecState) {
          xsecUi.applyXSecInputs(xsecState);
          skinningUi.applySkinningInputs(xsecState);
        }
      },
      'rocket-body': (id, node) => {
        designUi.applyDesignInputs(id, node.type);
        rocketUi.apply();
      },
      bor: (id, node) => {
        designUi.applyDesignInputs(id, node.type);
        const xsecState = geometry.getBorXSecState(id);
        if(xsecState) {
          xsecUi.applyXSecInputs(xsecState);
        }
      },
      image: (id) => {
        const params = geometry.getImageParams(id);
        if(params) {
          imageUi.applyImageInputs(params);
        }
      },
      prop: (id) => {
        designUi.applyDesignInputs(id, 'prop');
        propDesignUi.applyPropInputs(id);
        const propSections = geometry.getPropSectionState(id);
        if(propSections) {
          propSectionsUi.applyPropSectionInputs(propSections);
        }
        propMoreUi.applyPropMoreInputs(id);
      },
      human: (id) => {
        designUi.applyDesignInputs(id, 'human');
        anthroUi.applyAnthroInputs(id);
        poseUi.applyPoseInputs(id);
        const params = geometry.getHumanAnthropometricParams(id);
        if(params) {
          scene.setSkinningGuidesVisible(id, params.showSkeleton);
        }
      }
    };

    for(const { type, tabs } of getGeometryDefinitions()) {
      if(tabs.includes('design')) {
        geometryOpenHandlers[type] ??= (id, node) => {
          designUi.applyDesignInputs(id, node.type);
        };
      }
    }

    /**
     * @param {GeometryNode} node
     */
    const initializeGeometryNode = (node) => {
      geometryInitHandlers[node.type]?.(node.id);
      geometry.getAppearance(node.id);
      geometry.updateGeometryMesh(node.id);
    };

    /**
     * @param {GeometryNode} node
     */
    const finalizeGeometryNode = (node) => {
      scene.setGeometryLabel(node.id, node.label);
      scene.setGeometryVisible(node.id, node.visible);
      const effectiveMode = getEffectiveDisplayMode(node.id, state.displayMode);
      scene.setGeometryDisplayMode(node.id, effectiveMode, node.displayMode === 'inherit');
      openGeomEditor(node.id, node.label);
    };

    document.getElementById('editor-reset-defaults')?.addEventListener('click', () => {
      const id = state.activeGeometryId;
      if(!id || !geometry.resetGeometryParams(id)) {
        return;
      }
      geometry.updateGeometryMesh(id);
      const node = getGeometryNode(id);
      if(node) {
        openGeomEditor(id, node.label);
      }
      options?.onStateChange?.();
    });

    const browser = initGeometryBrowser({
      booleans: geometry.booleans,
      onChangePrimitive: (node, shape) => {
        const entry = geometry.getGeometryEntry(node.id);
        if(entry?.type !== node.type || !changePrimitiveShape(entry, shape)) {
          return false;
        }
        geometry.updateGeometryMesh(node.id);
        return true;
      },
      onAddGeometry: (node, pointMass) => {
        if(pointMass) {
          // Retain the existing meshless specified-mass representation in saved projects.
          geometry.setExternalGeometry(node.id, { format: 'stl', fileName: null, positions: [], indices: [] });
          geometry.getMassProps(node.id).construction = 'specified';
          state.lastTabByNode.set(node.id, 'mass');
        } else {
          initializeGeometryNode(node);
        }
        finalizeGeometryNode(node);
      },
      onSelect: (node) => {
        state.activeNodeId = node.id;
        const nameInput = document.getElementById('gen-name');
        if(nameInput) {
          nameInput.value = node.label;
        }
        layoutUi.updateEditorTitle(node.label);
        if(node.type !== 'vehicle') {
          scene.setGeometryVisible(node.id, node.visible);
          openGeomEditor(node.id, node.label);
        } else {
          const previousId = state.activeGeometryId;
          state.activeGeometryId = null;
          layoutUi.setEditorMode('vehicle');
          const lastTab = state.lastTabByNode.get(node.id);
          const nextTab = layoutUi.getTabsForType('vehicle').includes(lastTab ?? '') ? lastTab : 'gen';
          tabController?.activateTab?.(nextTab ?? 'gen');
          layoutUi.setEditorOpen(true);
          genUi.applyGenInputs(node, null);
          scene.setSelection(null);
          scene.updateStatsMesh();
          if(previousId) {
            scene.setSectionHighlight(previousId, null, false);
            scene.setSectionBoxHighlight(previousId, null, false);
            scene.setSkinningGuidesVisible(previousId, false);
          }
        }
      },
      onDelete: (node) => {
        geometry.removeGeometry(node.id);
        if(state.activeNodeId === node.id) {
          state.activeNodeId = null;
          layoutUi.setEditorOpen(false);
        }
      },
      onRename: (node) => {
        scene.setGeometryLabel(node.id, node.label);
        if(state.activeGeometryId === node.id) {
          layoutUi.updateEditorTitle(node.label);
          const nameInput = document.getElementById('gen-name');
          if(nameInput) {
            nameInput.value = node.label;
          }
        }
      },
      onToggleVisibility: (node, visible) => {
        scene.setGeometryVisible(node.id, visible);
        if(state.activeNodeId === node.id && !visible) {
          layoutUi.setEditorOpen(false);
        }
      },
      onStateChange: options?.onStateChange
    });

    document.getElementById('design-primitive-shape')?.addEventListener('change', (event) => {
      if(state.activeGeometryId) {
        browser.setPrimitiveShape(state.activeGeometryId, event.target.value);
      }
    });

    return { openGeomEditor, collectGeometryNodes, selectGeometryFromScene, browser };
  }
}

const { setActiveEditorGeomType } = WEBVSP_EDIT_PANEL;

export const { attachEditPanelHandlers, createEditPanel, initGeometryManager } = WEBVSP_EDIT_PANEL;

/**
 * @typedef {object} LayoutUiManager
 * @property {(label: string) => void} updateEditorTitle
 * @property {(mode: GeometryNode['type']) => void} setEditorMode
 * @property {(open: boolean) => void} setEditorOpen
 * @property {(mode: GeometryNode['type']) => string[]} getTabsForType
 * @property {{ activateTab?: (id: string) => void }} [tabController]
 */

/**
 * @typedef {object} PlanUi
 * @property {() => void} attachPlanHandlers
 */

/**
 * @typedef {object} XformUi
 * @property {() => void} attachXformHandlers
 */

/**
 * @typedef {object} DesignUi
 * @property {() => void} attachDesignHandlers
 */

/**
 * @typedef {object} PropDesignUi
 * @property {() => void} attachPropHandlers
 * @property {(geomId: string | null) => void} applyPropInputs
 * @property {(sync: (geomId: string | null) => void) => void} [setMoreSync]
 */

/**
 * @typedef {object} AirfoilUi
 * @property {() => void} attachAirfoilHandlers
 */

/**
 * @typedef {object} SectionsUi
 * @property {() => void} attachSectionHandlers
 */

/**
 * @typedef {object} PropSectionsUi
 * @property {() => void} attachPropSectionHandlers
 * @property {(state: PropSectionState) => void} applyPropSectionInputs
 */

/**
 * @typedef {object} PropBladeUi
 * @property {() => void} attachPropBladeHandlers
 * @property {(geomId: string | null) => void} applyPropBladeInputs
 */

/**
 * @typedef {object} PropMoreUi
 * @property {() => void} attachPropMoreHandlers
 * @property {(geomId: string | null) => void} applyPropMoreInputs
 */

/**
 * @typedef {object} XSecUi
 * @property {() => void} attachXSecHandlers
 */

/** @typedef {{ attach: () => void; apply: () => void; setVisible: (visible: boolean) => void }} RocketUi */

/**
 * @typedef {object} SkinningUi
 * @property {() => void} attachSkinningHandlers
 * @property {(sync: { applyXSecInputs: (state: XSecState) => void }) => void} [setXSecSync]
 */

/**
 * @typedef {object} ImageUi
 * @property {() => void} attachImageHandlers
 */

/**
 * @typedef {object} AnthroUi
 * @property {() => void} attachAnthroHandlers
 * @property {(geomId: string | null) => void} applyAnthroInputs
 */

/**
 * @typedef {object} PoseUi
 * @property {() => void} attachPoseHandlers
 * @property {(geomId: string | null) => void} applyPoseInputs
 */

/**
 * @typedef {object} GenUi
 * @property {(layoutUi: LayoutUi) => void} attachGenHandlers
 * @property {(node: GeometryNode | null, appearance: GeometryAppearance | null) => void} applyGenInputs
 */

/**
 * @typedef {object} PlanUiManager
 * @property {(params: WingParams) => void} applyParamsToInputs
 * @property {() => void} updatePlanOutputsForActiveWing
 */

/**
 * @typedef {object} XformUiManager
 * @property {(id: string) => XFormParams} ensureXform
 * @property {(xform: XFormParams) => void} applyXformToInputs
 */

/**
 * @typedef {object} AirfoilUiManager
 * @property {(state: AirfoilsState) => void} applyAirfoilsInputs
 */

/**
 * @typedef {object} SectionsUiManager
 * @property {(state: WingSectionState) => void} applySectionInputs
 */

/**
 * @typedef {object} DesignUiManager
 * @property {(geomId: string | null, type: GeometryNode['type'] | null) => void} applyDesignInputs
 */

/**
 * @typedef {object} PropDesignUiManager
 * @property {(geomId: string | null) => void} applyPropInputs
 */

/**
 * @typedef {object} PropSectionsUiManager
 * @property {(state: PropSectionState) => void} applyPropSectionInputs
 */

/**
 * @typedef {object} PropBladeUiManager
 * @property {(geomId: string | null) => void} applyPropBladeInputs
 */

/**
 * @typedef {object} PropMoreUiManager
 * @property {(geomId: string | null) => void} applyPropMoreInputs
 */

/**
 * @typedef {object} XSecUiManager
 * @property {(state: XSecState) => void} applyXSecInputs
 */

/**
 * @typedef {object} SkinningUiManager
 * @property {(state: XSecState) => void} applySkinningInputs
 * @property {(sync: { applyXSecInputs: (state: XSecState) => void }) => void} [setXSecSync]
 */

/**
 * @typedef {object} ImageUiManager
 * @property {(params: ImageGeometryData) => void} applyImageInputs
 */

/**
 * @typedef {object} SceneManager
 * @property {(id: string | null) => void} setSelection
 * @property {(id: string, label: string) => void} setGeometryLabel
 * @property {() => void} updateStatsMesh
 * @property {(id: string, visible: boolean) => void} setGeometryVisible
 * @property {(id: string, mode: DisplayMode, inherited?: boolean) => void} setGeometryDisplayMode
 * @property {(id: string, activeIndex: number | null, enabled: boolean) => void} setSectionHighlight
 * @property {(id: string, activeIndex: number | null, enabled: boolean) => void} setSectionBoxHighlight
 * @property {(id: string, enabled: boolean) => void} setSkinningGuidesVisible
 */

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */
