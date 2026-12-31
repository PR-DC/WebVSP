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
import { analyzeSceneMassProperties } from './scene-mass-properties.js';
import { WEBVSP_SCENE_COG } from './scene-cog.js';
import { checkSceneBuildability } from './scene-buildability.js';
import { createSceneCore } from './scene-core.js';
import { createSceneCamera } from './scene-camera.js';
import { createSceneGrid } from './scene-grid.js';
import { createSceneOutline } from './scene-outline.js';
import { createScenePicking } from './scene-picking.js';
import { createSceneViewHelper } from './scene-viewhelper.js';
import { createSceneTransformGizmo } from './scene-transform-gizmo.js';
import { createSceneActiveSection } from './scene-active-section.js';
import { createSceneVisibility } from './scene-visibility.js';
import { createSceneSelection } from './scene-selection.js';
import { createSceneMaterials } from './scene-materials.js';
import { createSceneGeometry } from './scene-geometry.js';
import { createSceneViewControls } from './scene-view.js';
import { createSceneTheme } from './scene-theme.js';
import { createSceneFrame } from './scene-frame.js';
import { WEBVSP_RENDER_VIEW } from './render-view.js';
import { WEBVSP_RENDER_CAMERAS } from './render-cameras.js';
import { WEBVSP_RENDER_SETUP } from './render-setup.js';
import { createSceneCrossSection } from './scene-cross-section.js';

/**
 * @typedef {object} SceneOptions
 * @property {HTMLElement | null} viewport
 * @property {HTMLElement | null} statsEl
 * @property {(nodeId: string, label?: string) => void} [onPickGeometry]
 */

/**
 * Connects rendering, picking, camera movement, model analysis and export.
 */
class WEBVSP_SCENE_FACTORY {

  /**
   * Constructs the scene facade used by the renderer and project output commands.
   * @param {SceneOptions} options
   * @returns {object}
   */
  static createScene(options) {
    const { viewport, statsEl, onPickGeometry } = options;
    const core = createSceneCore({ viewport });
    const { scene, renderer, perspectiveCamera, orthoCamera, defaultCameraPosition, defaultCameraTarget, controls } =
      core;
    const renderByNode = new Map();

    const getViewportSize = () => {
      const output = renderView.active && !renderView.setup.active && renderView.outputSize();
      if(output) return { width: output[0], height: output[1] };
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
    const renderView = new WEBVSP_RENDER_VIEW(renderer, getVisibleMeshes, renderByNode);

    const camera = createSceneCamera({
      perspectiveCamera,
      orthoCamera,
      defaultCameraTarget,
      getCameraTarget: () => controls.target,
      isGridVisible: () => grid.getGridObject().visible,
      getViewportSize,
      getFitWidth: (width) => renderView.setup?.active ? renderView.setup.panelSpace(width).width : width,
      getVisibleBounds: (id) => {
        const bounds = getVisibleBounds(id);
        return !id && renderView.setup?.active ? renderView.setup.includeGuides(bounds) : bounds;
      },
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
    const ambient = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambient);

    const directional = new THREE.DirectionalLight(0xffffff, 0.7);
    directional.position.set(-6, -4, 8);
    scene.add(directional);

    const geomGroup = new THREE.Group();
    scene.add(geomGroup);

    const activeSection = createSceneActiveSection();
    const crossSection = createSceneCrossSection({
      scene,
      renderer,
      geomGroup,
      getVisibleMeshes
    });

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

    /**
     * Consumed inputs live in their result's coordinates. Place gizmos and
     * temporary pick highlights through the same chain of parent transforms.
     * @param {string} id Source component.
     * @returns {THREE.Matrix4 | null} Parent transform, or null for a hidden output.
     */
    const constructionParent = (id) => {
      const parent = new THREE.Matrix4();
      // A shown input is drawn at its own transform. Hidden inputs use the
      // nearest visible result for the edit gizmo and operand highlights.
      let output = renderByNode.get(id);
      for(let owner = app.geometry.booleans.owners.get(id); owner; owner = app.geometry.booleans.owners.get(owner)) {
        if(output?.mesh.visible) break;
        output = renderByNode.get(owner);
        if(!output) {
          return null;
        }
        output.mesh.updateWorldMatrix(true, false);
        parent.premultiply(output.mesh.matrixWorld);
      }
      if(!output?.mesh.visible) {
        return null;
      }
      return parent;
    };

    const selection = createSceneSelection({
      scene,
      constructionParent,
      renderByNode,
      outlinePassLight,
      edgeCompositePass
    });

    const materials = createSceneMaterials({
      onTextureReady: () => { renderView.dirty = true; },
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
      grid,
      getActiveCamera,
      getViewportSize,
      getVisibleBounds,
      getVisibleMeshes,
      getZoomGuide: (event) => renderView.setup?.active
        ? renderView.setup.guides.pick(event, getActiveCamera()) : undefined,
      defaultCameraPosition,
      defaultCameraTarget
    });

    const viewHelper = createSceneViewHelper({
      renderer,
      target: controls.target,
      getCamera: () => activeCamera
    });
    camera.setAfterMoveCallback(() => viewHelper.setCamera());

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
      getVisibleMeshes: () => selection.pickMeshes(getVisibleMeshes()),
      getCamera: () => activeCamera,
      getRenderByNode: () => renderByNode,
      onPickGeometry
    });
    const { pickNodeId } = picking;

    const sceneStats = createSceneStats({
      element: statsEl,
      getGridSpacing: grid.getSpacing,
      getViewHeight: camera.getViewHeight,
      controls,
      getCamera: () => activeCamera,
      getRenderByNode: () => renderByNode
    });

    let geometryGizmoEnabled = false;
    const geometryGizmoTarget = () => {
      if(renderView.active || !geometryGizmoEnabled || selection.hasOperands() || crossSection.getState().active) {
        return null;
      }
      const id = app.state.activeGeometryId;
      const render = id ? renderByNode.get(id) : null;
      const params = id ? app.geometry?.getXform(id) : null;
      if(!id || !render || !params) {
        return null;
      }
      const parent = constructionParent(id);
      if(!parent) return null;
      render.pivot.updateWorldMatrix(true, false);
      const position = new THREE.Vector3();
      const orientation = new THREE.Quaternion();
      const pose = parent.clone().multiply(render.pivot.matrixWorld);
      pose.decompose(position, orientation, new THREE.Vector3());
      const bounds = new THREE.Box3().setFromObject(render.mesh).applyMatrix4(parent);
      return {
        mode: 'geometry',
        matrix: new THREE.Matrix4().compose(position, orientation, new THREE.Vector3(1, 1, 1)),
        radius: bounds.getSize(new THREE.Vector3()).length() * 0.5,
        onChange: (nextMatrix) => {
          const nextPosition = new THREE.Vector3();
          const nextRotation = new THREE.Quaternion();
          parent.clone().invert().multiply(nextMatrix).decompose(nextPosition, nextRotation, new THREE.Vector3());
          const nextEuler = new THREE.Euler().setFromQuaternion(nextRotation, 'XYZ');
          params.xLoc = nextPosition.x - params.rotOriginX;
          params.yLoc = nextPosition.y;
          params.zLoc = nextPosition.z;
          params.xRot = THREE.MathUtils.radToDeg(nextEuler.x);
          params.yRot = THREE.MathUtils.radToDeg(nextEuler.y);
          params.zRot = THREE.MathUtils.radToDeg(nextEuler.z);
          app.edit_panel?.xformUi?.applyXformToInputs(params);
          applyXformToRender(id, params);
          app.geometry.refreshMass(id);
          app.geometry.booleans.changed(id);
        }
      };
    };

    const transformGizmo = createSceneTransformGizmo({
      scene,
      renderer,
      getCamera: getActiveCamera,
      getTarget: () => {
        if(renderView.active) return renderView.setup?.gizmoTarget() ?? null;
        if(crossSection.getState().active) {
          const bounds = getVisibleBounds();
          return {
            mode: 'section',
            matrix: crossSection.getMatrix(),
            radius: bounds ? bounds.getSize(new THREE.Vector3()).length() * 0.08 : 0,
            onChange: (nextMatrix) => crossSection.setMatrix(nextMatrix)
          };
        }
        return geometryGizmoTarget();
      }
    });
    const setGeometryGizmoEnabled = (enabled) => {
      geometryGizmoEnabled = Boolean(enabled);
      transformGizmo.sync();
    };

    const cog = new WEBVSP_SCENE_COG();
    const frame = createSceneFrame({
      renderView,
      viewport,
      renderer,
      cog,
      composer,
      outlineComposer,
      outlinePassLight,
      getActiveCamera,
      camera,
      grid,
      controls,
      viewHelper,
      sceneStats,
      outlineLightData,
      edgeCompositePass,
      getViewportSize,
      activeSection,
      transformGizmo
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
    const analyzeMassProperties = (analysisOptions) =>
      analyzeSceneMassProperties(renderByNode, analysisOptions);
    const checkBuildability = (buildabilityOptions) =>
      checkSceneBuildability(renderByNode, buildabilityOptions);

    const updateStatsMesh = () => {
      sceneStats.updateMeshStats();
    };

    const updateStatsText = () => {
      sceneStats.updateText();
    };

    const refreshModel = () => {
      renderView.dirty = true;
      crossSection.refresh();
    };
    const updateGeometryMesh = (...args) => {
      geometry.updateGeometryMesh(...args);
      cog.dirty = true;
      refreshModel();
    };
    const updateGeometryParts = (...args) => {
      geometry.updateGeometryParts(...args);
      cog.dirty = true;
      refreshModel();
    };
    const applyXformToRender = (...args) => {
      geometry.applyXformToRender(...args);
      cog.dirty = true;
      refreshModel();
    };
    const setGeometryVisible = (id, visible) => {
      const render = renderByNode.get(id);
      if(render) {
        geometry.setGeometryVisible(id, visible);
      }
      cog.dirty = true;
      refreshModel();
    };
    const setGeometryAppearance = (...args) => {
      materials.setGeometryAppearance(...args);
      refreshModel();
    };
    const setGeometryDisplayMode = (...args) => {
      materials.setGeometryDisplayMode(...args);
      refreshModel();
    };
    const setGeometryTexture = (...args) => {
      materials.setGeometryTexture(...args);
      refreshModel();
    };
    const removeGeometry = (...args) => {
      geometry.removeGeometry(...args);
      cog.dirty = true;
      refreshModel();
    };

    viewHelper.registerInteraction(() => !renderView.active || renderView.setup.active);
    const initialSize = getViewportSize();
    activeSection.setResolution(initialSize.width, initialSize.height);

    return {
      getGeometryRender: (id) => renderByNode.get(id),
      setBooleanInput: (id, consumed) => {
        const render = renderByNode.get(id);
        if(render) {
          render.booleanInput = consumed;
        }
      },
      modules: {
        renderView,
        core,
        grid,
        visibility,
        camera,
        outline,
        viewHelper,
        transformGizmo,
        activeSection,
        crossSection,
        cog,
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
      setTheme: (name) => {
        theme.setOutlineTheme(name);
        transformGizmo.updateTheme(name);
        if(renderView.setup) renderView.setup.guides.dirty = true;
      },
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
      updateGeometryMesh,
      updateGeometryParts,
      updateSectionWires: geometry.updateSectionWires,
      applyXformToRender,
      setGeometryVisible,
      setGeometryDisplayMode,
      setGeometryAppearance,
      updateOutlineSelectionById: selection.updateOutlineSelectionById,
      removeGeometry,
      setGeometryLabel: (id, label) => {
        geometry.setGeometryLabel(id, label);
        cog.dirty = true;
      },
      setGeometryTexture,
      setGridVisible: visibility.setGridVisible,
      setOriginVisible: visibility.setOriginVisible,
      exportStlBinary,
      exportGlb,
      buildExportGroup,
      analyzeMassProperties,
      checkBuildability,
      updateStatsMesh,
      updateStatsText,
      setOperandHighlights: selection.setOperandHighlights,
      setSelection: (id) => {
        selection.setSelection(id);
        cog.dirty = true;
        transformGizmo.sync();
      },
      setSectionHighlight: geometry.setSectionHighlight,
      setSectionBoxHighlight: geometry.setSectionBoxHighlight,
      updateSkinningGuides: geometry.updateSkinningGuides,
      setSkinningGuidesVisible: geometry.setSkinningGuidesVisible,
      setGeometryGizmoEnabled,
      isGeometryGizmoEnabled: () => geometryGizmoEnabled,
      crossSection
    };
  }
}

export const { createScene } = WEBVSP_SCENE_FACTORY;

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
    this.modules.renderCameras = new WEBVSP_RENDER_CAMERAS(this);
    this.modules.renderSetup = new WEBVSP_RENDER_SETUP(this);
    this.modules.renderView.setup = this.modules.renderSetup;
  }
}
