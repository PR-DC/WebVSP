/**
 * @file WebVSP edit panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type {
  DisplayMode,
  GeometryAppearance,
  XFormParams,
  WingSectionState,
  PropSectionState,
  WingParams,
  XSecState,
  AirfoilsState,
  ImageGeometryData
} from '../types.js';
import {
  getEffectiveDisplayMode,
  getGeometryNode,
  initGeometryBrowser,
  setGeometrySelection
} from './geometry-browser-panel.js';
import type { GeometryNode } from './geometry-browser-panel.js';
import { createEditPanelGen } from './edit-panel-gen.js';
import { createEditPanelDesign } from './edit-panel-design.js';
import { createEditPanelImage } from './edit-panel-image.js';
import { createEditPanelPlan } from './edit-panel-plan.js';
import { createEditPanelXform } from './edit-panel-xform.js';
import { createEditPanelAirfoils } from './edit-panel-airfoils.js';
import { createEditPanelSections } from './edit-panel-sections.js';
import { createEditPanelXSec } from './edit-panel-xsec.js';
import { createEditPanelSkinning } from './edit-panel-skinning.js';
import { createEditPanelProp } from './edit-panel-prop.js';
import { createEditPanelPropSections } from './edit-panel-prop-sections.js';
import { createEditPanelPropBlade } from './edit-panel-prop-blade.js';
import { createEditPanelPropMore } from './edit-panel-prop-more.js';
import { createEditPanelAnthro } from './edit-panel-anthro.js';
import { createEditPanelPose } from './edit-panel-pose.js';
import type { createScene } from '../scene/scene.js';
import { createLayoutUI } from './edit-panel-layout.js';
import { getGeometryDefinitions } from '../geometry/geometry-registry.js';

type LayoutUi = {
  updateEditorTitle: (label: string) => void;
  setEditorOpen: (open: boolean) => void;
};

const setActiveEditorGeomType = (type: GeometryNode['type'] | null) => {
  if(!document.body) {
    return;
  }
  document.body.dataset.activeEditorGeomType = type ?? '';
};

type LayoutUiManager = {
  updateEditorTitle: (label: string) => void;
  setEditorMode: (mode: GeometryNode['type']) => void;
  setEditorOpen: (open: boolean) => void;
  getTabsForType: (mode: GeometryNode['type']) => string[];
  tabController?: { activateTab?: (id: string) => void };
};

type PlanUi = {
  attachPlanHandlers: () => void;
};

type XformUi = {
  attachXformHandlers: () => void;
};

type DesignUi = {
  attachDesignHandlers: () => void;
};

type PropDesignUi = {
  attachPropHandlers: () => void;
  applyPropInputs: (geomId: string | null) => void;
  setMoreSync?: (sync: (geomId: string | null) => void) => void;
};

type AirfoilUi = {
  attachAirfoilHandlers: () => void;
};

type SectionsUi = {
  attachSectionHandlers: () => void;
};

type PropSectionsUi = {
  attachPropSectionHandlers: () => void;
  applyPropSectionInputs: (state: PropSectionState) => void;
};

type PropBladeUi = {
  attachPropBladeHandlers: () => void;
  applyPropBladeInputs: (geomId: string | null) => void;
};

type PropMoreUi = {
  attachPropMoreHandlers: () => void;
  applyPropMoreInputs: (geomId: string | null) => void;
};

type XSecUi = {
  attachXSecHandlers: () => void;
};

type SkinningUi = {
  attachSkinningHandlers: () => void;
  setXSecSync?: (sync: { applyXSecInputs: (state: XSecState) => void }) => void;
};

type ImageUi = {
  attachImageHandlers: () => void;
};

type AnthroUi = {
  attachAnthroHandlers: () => void;
  applyAnthroInputs: (geomId: string | null) => void;
};

type PoseUi = {
  attachPoseHandlers: () => void;
  applyPoseInputs: (geomId: string | null) => void;
};

type GenUi = {
  attachGenHandlers: (layoutUi: LayoutUi) => void;
  applyGenInputs: (node: GeometryNode | null, appearance: GeometryAppearance | null) => void;
};

export const attachEditPanelHandlers = (
  layoutUi: LayoutUi,
  genUi: GenUi,
  planUi: PlanUi,
  xformUi: XformUi,
  designUi: DesignUi,
  propDesignUi: PropDesignUi,
  airfoilUi: AirfoilUi,
  sectionsUi: SectionsUi,
  propSectionsUi: PropSectionsUi,
  propBladeUi: PropBladeUi,
  propMoreUi: PropMoreUi,
  xsecUi: XSecUi,
  skinningUi: SkinningUi,
  imageUi: ImageUi,
  anthroUi: AnthroUi,
  poseUi: PoseUi
) => {
  genUi.attachGenHandlers(layoutUi);
  planUi.attachPlanHandlers();
  xformUi.attachXformHandlers();
  designUi.attachDesignHandlers();
  propDesignUi.attachPropHandlers();
  airfoilUi.attachAirfoilHandlers();
  sectionsUi.attachSectionHandlers();
  propSectionsUi.attachPropSectionHandlers();
  propBladeUi.attachPropBladeHandlers();
  propMoreUi.attachPropMoreHandlers();
  xsecUi.attachXSecHandlers();
  skinningUi.attachSkinningHandlers();
  imageUi.attachImageHandlers();
  anthroUi.attachAnthroHandlers();
  poseUi.attachPoseHandlers();

  const editorClose = document.getElementById('editor-close') as HTMLButtonElement | null;
  editorClose?.addEventListener('click', () => {
    layoutUi.setEditorOpen(false);
  });

  document.addEventListener('pointerdown', (event) => {
    const editor = document.getElementById('geom-editor');
    const browser = document.getElementById('geom-browser');
    const viewport = document.getElementById('viewport');
    const target = event.target as Node | null;
    if(!editor || !browser || !target) {
      return;
    }
    if(!editor.classList.contains('hidden')) {
      const inEditor = editor.contains(target);
      const inBrowser = browser.contains(target);
      const inViewport = viewport ? viewport.contains(target) : false;
      const inColorPicker = (target as Element).closest?.('.pcr-app, .pickr, .pcr-button, .pcr-color-picker') ?? false;
      if(!inEditor && !inBrowser && !inViewport && !inColorPicker) {
        layoutUi.setEditorOpen(false);
      }
    }
  });
};

type PlanUiManager = {
  applyParamsToInputs: (params: WingParams) => void;
  updatePlanOutputsForActiveWing: () => void;
};

type XformUiManager = {
  ensureXform: (id: string) => XFormParams;
  applyXformToInputs: (xform: XFormParams) => void;
};

type AirfoilUiManager = {
  applyAirfoilsInputs: (state: AirfoilsState) => void;
};

type SectionsUiManager = {
  applySectionInputs: (state: WingSectionState) => void;
};

type DesignUiManager = {
  applyDesignInputs: (geomId: string | null, type: GeometryNode['type'] | null) => void;
};

type PropDesignUiManager = {
  applyPropInputs: (geomId: string | null) => void;
};

type PropSectionsUiManager = {
  applyPropSectionInputs: (state: PropSectionState) => void;
};

type PropBladeUiManager = {
  applyPropBladeInputs: (geomId: string | null) => void;
};

type PropMoreUiManager = {
  applyPropMoreInputs: (geomId: string | null) => void;
};

type XSecUiManager = {
  applyXSecInputs: (state: XSecState) => void;
};

type SkinningUiManager = {
  applySkinningInputs: (state: XSecState) => void;
  setXSecSync?: (sync: { applyXSecInputs: (state: XSecState) => void }) => void;
};

type ImageUiManager = {
  applyImageInputs: (params: ImageGeometryData) => void;
};

type SceneManager = {
  setSelection: (id: string | null) => void;
  setGeometryLabel: (id: string, label: string) => void;
  updateStatsMesh: () => void;
  setGeometryVisible: (id: string, visible: boolean) => void;
  setGeometryDisplayMode: (id: string, mode: DisplayMode, inherited?: boolean) => void;
  setSectionHighlight: (id: string, activeIndex: number | null, enabled: boolean) => void;
  setSectionBoxHighlight: (id: string, activeIndex: number | null, enabled: boolean) => void;
  setSkinningGuidesVisible: (id: string, enabled: boolean) => void;
};

type Scene = ReturnType<typeof createScene>;

export const createEditPanel = (state: AppState, geometry: Geometry, scene: Scene) => {
  const layoutUi = createLayoutUI(state, scene);
  const genUi = createEditPanelGen(state, geometry, scene);
  const planUi = createEditPanelPlan(state, geometry);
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
  skinningUi.setXSecSync?.(xsecUi);
  const imageUi = createEditPanelImage(state, geometry);
  const anthroUi = createEditPanelAnthro(state, geometry);
  const poseUi = createEditPanelPose(state, geometry);

  return {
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
  };
};

export const initGeometryManager = (
  state: AppState,
  geometry: Geometry,
  layoutUi: LayoutUiManager,
  genUi: GenUi,
  planUi: PlanUiManager,
  xformUi: XformUiManager,
  designUi: DesignUiManager,
  propDesignUi: PropDesignUiManager,
  airfoilUi: AirfoilUiManager,
  sectionsUi: SectionsUiManager,
  propSectionsUi: PropSectionsUiManager,
  propBladeUi: PropBladeUiManager,
  propMoreUi: PropMoreUiManager,
  xsecUi: XSecUiManager,
  skinningUi: SkinningUiManager,
  imageUi: ImageUiManager,
  anthroUi: AnthroUi,
  poseUi: PoseUi,
  scene: SceneManager,
  options?: {
    onStateChange?: () => void;
  }
) => {
  const normalizeEditorTab = (tab: string | null | undefined, type: GeometryNode['type']) => {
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

  const setXSecGroupVisibility = (type: GeometryNode['type']) => {
    const groups = Array.from(document.querySelectorAll<HTMLElement>('.xsec-group'));
    if(!groups.length) {
      return;
    }
    const key = type === 'prop' ? 'prop' : 'xsec';
    groups.forEach((group) => {
      group.classList.toggle('active', group.dataset.xsec === key);
    });
  };

  const openGeomEditor = (id: string, label?: string) => {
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
    const nameInput = document.getElementById('gen-name') as HTMLInputElement | null;
    const resolvedLabel = label ?? node.label;
    layoutUi.updateEditorTitle(resolvedLabel);
    if(nameInput) {
      nameInput.value = resolvedLabel;
    }
    layoutUi.setEditorMode(node.type);
    setActiveEditorGeomType(node.type);
    setXSecGroupVisibility(node.type);
    const lastTab = normalizeEditorTab(state.lastTabByNode.get(id), node.type);
    const allowedTabs = layoutUi.getTabsForType(node.type);
    const nextTab = allowedTabs.includes(lastTab ?? '') && lastTab ? lastTab : (allowedTabs[0] ?? 'gen');
    layoutUi.tabController?.activateTab?.(nextTab);
    layoutUi.setEditorOpen(true);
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
    scene.setSelection(id);
  };

  const selectGeometryFromScene = (id: string, label?: string) => {
    const node = getGeometryNode(id);
    if(!node) {
      return;
    }
    setGeometrySelection(node.id, { notify: false });
    openGeomEditor(node.id, label);
  };

  const collectGeometryNodes = (root: GeometryNode) => {
    const nodes: GeometryNode[] = [];
    const walk = (node: GeometryNode) => {
      if(node.type !== 'vehicle') {
        nodes.push(node);
      }
      node.children.forEach(walk);
    };
    walk(root);
    return nodes;
  };

  const tabController = layoutUi.tabController;
  const designOnlyTypes: GeometryNode['type'][] = getGeometryDefinitions()
    .filter((definition) => {
      if(definition.tabs.length !== 3) {
        return false;
      }
      return definition.tabs.every((tab) => tab === 'gen' || tab === 'xform' || tab === 'design');
    })
    .map((definition) => definition.type);

  const geometryInitHandlers: Partial<Record<GeometryNode['type'], (id: string) => void>> = {
    wing: (id) => {
      geometry.getWingSectionState(id);
      geometry.getWingAirfoilsState(id);
    },
    fuselage: (id) => {
      geometry.getFuselageDesignParams(id);
      geometry.getFuselageXSecState(id);
    },
    box: (id) => {
      geometry.getBoxDesignParams(id);
    },
    cone: (id) => {
      geometry.getConeDesignParams(id);
    },
    disk: (id) => {
      geometry.getDiskDesignParams(id);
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

  const geometryOpenHandlers: Partial<Record<GeometryNode['type'], (id: string, node: GeometryNode) => void>> = {
    wing: (id) => {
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
      anthroUi.applyAnthroInputs(id);
      poseUi.applyPoseInputs(id);
      const params = geometry.getHumanAnthropometricParams(id);
      if(params) {
        scene.setSkinningGuidesVisible(id, params.showSkeleton);
      }
    }
  };

  designOnlyTypes.forEach((type) => {
    geometryOpenHandlers[type] = (id, node) => {
      designUi.applyDesignInputs(id, node.type);
    };
  });

  const initializeGeometryNode = (node: GeometryNode) => {
    geometryInitHandlers[node.type]?.(node.id);
    geometry.getAppearance(node.id);
    geometry.updateGeometryMesh(node.id);
  };

  const finalizeGeometryNode = (node: GeometryNode) => {
    scene.setGeometryLabel(node.id, node.label);
    scene.setGeometryVisible(node.id, node.visible);
    const effectiveMode = getEffectiveDisplayMode(node.id, state.displayMode);
    scene.setGeometryDisplayMode(node.id, effectiveMode, node.displayMode === 'inherit');
    openGeomEditor(node.id, node.label);
  };

  const browser = initGeometryBrowser({
    onAddGeometry: (node) => {
      initializeGeometryNode(node);
      finalizeGeometryNode(node);
    },
    onSelect: (node) => {
      state.activeNodeId = node.id;
      const nameInput = document.getElementById('gen-name') as HTMLInputElement | null;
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
        const nameInput = document.getElementById('gen-name') as HTMLInputElement | null;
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

  return { openGeomEditor, collectGeometryNodes, selectGeometryFromScene, browser };
};
