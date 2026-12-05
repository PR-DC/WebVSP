/**
 * @file WebVSP scene module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
/** @typedef {import('../win-app.js').WEBVSP_APP} WEBVSP_APP */
/** @typedef {import('../types.js').CameraMode} CameraMode */
/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */
/** @typedef {import('../types.js').GeometryMaterial} GeometryMaterial */
/** @typedef {import('../types.js').GeometryRender} GeometryRender */
import { createSceneStats } from './scene-stats.js';
import { createSceneExporters } from './scene-exporters.js';
import { createSceneCore } from './scene-core.js';
import { createSceneCamera } from './scene-camera.js';
import { createSceneGrid } from './scene-grid.js';
import { createSceneOutline } from './scene-outline.js';
import { createScenePicking } from './scene-picking.js';
import { createSceneViewHelper } from './scene-viewhelper.js';
import { createSceneActiveSection } from './scene-active-section.js';
import { createSceneVisibility } from './scene-visibility.js';
import { createSceneSelection } from './scene-selection.js';
import { createSceneMaterials } from './scene-materials.js';
import { createSceneGeometry } from './scene-geometry.js';
import { createSceneViewControls } from './scene-view.js';
import { createSceneTheme } from './scene-theme.js';
import { createSceneFrame } from './scene-frame.js';

/**
 * @typedef {object} SceneOptions
 * @property {HTMLElement | null} viewport
 * @property {HTMLElement | null} statsEl
 * @property {(nodeId: string, label?: string) => void} [onPickGeometry]
 */

/**
 * @param {SceneOptions} options
 */
export const createScene = (options) => {
  const { viewport, statsEl, onPickGeometry } = options;
  const core = createSceneCore({ viewport });
  const { scene, renderer, perspectiveCamera, orthoCamera, defaultCameraPosition, defaultCameraTarget, controls } =
    core;
  const renderByNode = new Map();

  const getViewportSize = () => {
    if(viewport) {
      const rect = viewport.getBoundingClientRect();
      return { width: Math.max(1, rect.width), height: Math.max(1, rect.height) };
    }
    const size = renderer.getSize(new THREE.Vector2());
    return { width: Math.max(1, size.x), height: Math.max(1, size.y) };
  };

  const grid = createSceneGrid({ scene });

  const visibility = createSceneVisibility({
    renderByNode,
    getGridObject: grid.getGridObject,
    getOriginObject: grid.getOriginObject
  });
  const { getVisibleMeshes, getVisibleBounds } = visibility;

  const camera = createSceneCamera({
    perspectiveCamera,
    orthoCamera,
    defaultCameraTarget,
    getCameraTarget: () => controls.target,
    getViewportSize,
    getVisibleBounds,
    controls
  });
  /**
   * @type {THREE.Camera}
   */
  let activeCamera = camera.getCamera();
  const getActiveCamera = () => activeCamera;

  const outline = createSceneOutline({
    scene,
    renderer,
    getCamera: () => activeCamera
  });
  const {
    composer,
    renderPass,
    outlineComposer,
    outlineRenderPass,
    outlinePass,
    outlinePassLight,
    outlineLightData,
    edgeCompositePass
  } = outline;
  const viewHelper = createSceneViewHelper({
    renderer,
    getCamera: () => activeCamera
  });
  camera.setAfterMoveCallback(() => viewHelper.setCamera());
  const ambient = new THREE.AmbientLight(0xffffff, 0.7);
  scene.add(ambient);

  const directional = new THREE.DirectionalLight(0xffffff, 0.7);
  directional.position.set(-6, -4, 8);
  scene.add(directional);

  const geomGroup = new THREE.Group();
  scene.add(geomGroup);

  const activeSection = createSceneActiveSection();

  /**
   * @type {GeometryMaterial}
   */
  const fallbackMaterial = {
    name: 'Default',
    ambient: { r: 0.2, g: 0.2, b: 0.2 },
    diffuse: { r: 0.8, g: 0.8, b: 0.8 },
    specular: { r: 0.0, g: 0.0, b: 0.0 },
    emissive: { r: 0.0, g: 0.0, b: 0.0 },
    alpha: 1.0,
    shininess: 128.0
  };
  /**
   * @type {GeometryAppearance}
   */
  const fallbackAppearance = {
    wireColor: '#4f9dff',
    material: fallbackMaterial
  };

  const selection = createSceneSelection({
    renderByNode,
    outlinePassLight,
    edgeCompositePass
  });

  const materials = createSceneMaterials({
    renderByNode,
    fallbackAppearance
  });

  const geometry = createSceneGeometry({
    geomGroup,
    renderByNode,
    activeSection,
    fallbackAppearance,
    updateCameraClippingForVisible: camera.updateCameraClippingForVisible,
    updateOutlineSelection: selection.updateOutlineSelection,
    updateOutlineSelectionById: selection.updateOutlineSelectionById,
    getDefaultDisplayMode: materials.getDefaultDisplayMode,
    createBaseMaterial: materials.createBaseMaterial,
    ensureBaseMaterial: materials.ensureBaseMaterial,
    updateWireframe: materials.updateWireframe,
    applyAppearance: materials.applyAppearance,
    applyDisplayMode: materials.applyDisplayMode
  });

  const view = createSceneViewControls({
    viewport,
    controls,
    camera,
    getActiveCamera,
    getViewportSize,
    getVisibleBounds,
    getVisibleMeshes,
    defaultCameraPosition,
    defaultCameraTarget
  });

  const theme = createSceneTheme({
    renderer,
    outlinePassLight,
    edgeCompositePass,
    outlineLightData,
    ambient,
    directional,
    grid,
    viewHelper,
    activeSection,
    updateOutlineSelection: selection.updateOutlineSelection
  });

  const picking = createScenePicking({
    viewport,
    getCamera: () => activeCamera,
    getRenderByNode: () => renderByNode,
    onPickGeometry
  });
  const { pickNodeId } = picking;

  const sceneStats = createSceneStats({
    element: statsEl,
    controls,
    getCamera: () => activeCamera,
    getRenderByNode: () => renderByNode
  });

  const frame = createSceneFrame({
    viewport,
    renderer,
    composer,
    outlineComposer,
    outlinePassLight,
    getActiveCamera,
    camera,
    controls,
    viewHelper,
    sceneStats,
    outlineLightData,
    edgeCompositePass,
    getViewportSize,
    activeSection
  });

  /**
   * @param {CameraMode} mode
   */
  const applyCameraMode = (mode) => {
    camera.applyCameraMode(mode, {
      viewport: getViewportSize(),
      onCameraChanged: (nextCamera) => {
        activeCamera = nextCamera;
        renderPass.camera = activeCamera;
        outlineRenderPass.camera = activeCamera;
        (outlinePass).renderCamera = activeCamera;
        (outlinePass).camera = activeCamera;
        (outlinePassLight).renderCamera =
          activeCamera;
        (outlinePassLight).camera = activeCamera;
        (controls).object = activeCamera;
        controls.update();
        viewHelper.setCamera();
        frame.resize();
        camera.updateCameraClippingForVisible();
      }
    });
  };

  const exporters = createSceneExporters({
    geomGroup,
    renderByNode
  });
  const { buildExportGroup, exportStlBinary, exportGlb } = exporters;

  const updateStatsMesh = () => {
    sceneStats.updateMeshStats();
  };

  const updateStatsText = () => {
    sceneStats.updateText();
  };

  viewHelper.registerInteraction();
  const initialSize = getViewportSize();
  activeSection.setResolution(initialSize.width, initialSize.height);

  return {
    modules: {
      core,
      grid,
      visibility,
      camera,
      outline,
      viewHelper,
      activeSection,
      selection,
      materials,
      geometry,
      view,
      theme,
      picking,
      sceneStats,
      frame,
      exporters
    },
    scene,
    renderer,
    controls,
    setDisplayMode: materials.setDisplayMode,
    setTheme: theme.setOutlineTheme,
    setCameraMode: applyCameraMode,
    resetView: view.resetView,
    fitToVisible: view.fitToVisible,
    centerToVisible: view.centerToVisible,
    setViewAxis: view.setViewAxis,
    pickRotationCenter: view.pickRotationCenter,
    setRotationCenter: view.setRotationCenter,
    resize: frame.resize,
    renderFrame: frame.renderFrame,
    pickNodeId,
    updateGeometryMesh: geometry.updateGeometryMesh,
    updateSectionWires: geometry.updateSectionWires,
    applyXformToRender: geometry.applyXformToRender,
    setGeometryVisible: geometry.setGeometryVisible,
    setGeometryDisplayMode: materials.setGeometryDisplayMode,
    setGeometryAppearance: materials.setGeometryAppearance,
    updateOutlineSelectionById: selection.updateOutlineSelectionById,
    removeGeometry: geometry.removeGeometry,
    setGeometryLabel: geometry.setGeometryLabel,
    setGeometryTexture: materials.setGeometryTexture,
    setGridVisible: visibility.setGridVisible,
    setOriginVisible: visibility.setOriginVisible,
    exportStlBinary,
    exportGlb,
    buildExportGroup,
    updateStatsMesh,
    updateStatsText,
    setSelection: selection.setSelection,
    setSectionHighlight: geometry.setSectionHighlight,
    setSectionBoxHighlight: geometry.setSectionBoxHighlight,
    updateSkinningGuides: geometry.updateSkinningGuides,
    setSkinningGuidesVisible: geometry.setSkinningGuidesVisible
  };
};

/**
 * @typedef {ReturnType<typeof createScene>} Scene
 */

/**
 * Scene class owned by the global application instance.
 */

/**
 * Class for the WebVSP render scene.
 */
export class WEBVSP_SCENE {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Creates the render scene and attaches its modules.
   * @param {WEBVSP_APP} app Owning global application.
   * @param {SceneOptions} options Scene elements and selection callback.
   */
  constructor(app, options) {
    this.app = app;
    Object.assign(this, createScene(options));
  }
}
