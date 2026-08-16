/**
 * @file WebVSP scene module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import type { WEBVSP_APP } from '../win-app.js';
import type { CameraMode, GeometryAppearance, GeometryMaterial, GeometryRender } from '../types.js';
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

type SceneOptions = {
  viewport: HTMLElement | null;
  statsEl: HTMLElement | null;
  onPickGeometry?: (nodeId: string, label?: string) => void;
};

export const createScene = (options: SceneOptions) => {
  const { viewport, statsEl, onPickGeometry } = options;
  const core = createSceneCore({ viewport });
  const { scene, renderer, perspectiveCamera, orthoCamera, defaultCameraPosition, defaultCameraTarget, controls } =
    core;
  const renderByNode = new Map<string, GeometryRender>();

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
    getCameraTarget: () => controls.target as THREE.Vector3,
    getViewportSize,
    getVisibleBounds,
    controls
  });
  let activeCamera: THREE.Camera = camera.getCamera();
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

  const fallbackMaterial: GeometryMaterial = {
    name: 'Default',
    ambient: { r: 0.2, g: 0.2, b: 0.2 },
    diffuse: { r: 0.8, g: 0.8, b: 0.8 },
    specular: { r: 0.0, g: 0.0, b: 0.0 },
    emissive: { r: 0.0, g: 0.0, b: 0.0 },
    alpha: 1.0,
    shininess: 128.0
  };
  const fallbackAppearance: GeometryAppearance = {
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

  const applyCameraMode = (mode: CameraMode) => {
    camera.applyCameraMode(mode, {
      viewport: getViewportSize(),
      onCameraChanged: (nextCamera) => {
        activeCamera = nextCamera;
        renderPass.camera = activeCamera;
        outlineRenderPass.camera = activeCamera;
        (outlinePass as unknown as { renderCamera?: THREE.Camera; camera?: THREE.Camera }).renderCamera = activeCamera;
        (outlinePass as unknown as { renderCamera?: THREE.Camera; camera?: THREE.Camera }).camera = activeCamera;
        (outlinePassLight as unknown as { renderCamera?: THREE.Camera; camera?: THREE.Camera }).renderCamera =
          activeCamera;
        (outlinePassLight as unknown as { renderCamera?: THREE.Camera; camera?: THREE.Camera }).camera = activeCamera;
        (controls as unknown as { object: THREE.Camera }).object = activeCamera;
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

export type Scene = ReturnType<typeof createScene>;

/**
 * Scene class owned by the global application instance.
 */
export interface WEBVSP_SCENE extends Scene {}

/**
 * Class for the WebVSP render scene.
 */
export class WEBVSP_SCENE {

  readonly app: WEBVSP_APP;

  /**
   * Creates the render scene and attaches its modules.
   * @param app Owning global application.
   * @param options Scene elements and selection callback.
   */
  constructor(app: WEBVSP_APP, options: SceneOptions) {
    this.app = app;
    Object.assign(this, createScene(options));
  }
}
