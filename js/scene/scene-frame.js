/**
 * @file WebVSP scene frame module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/**
 * @typedef {object} FrameOptions
 * @property {HTMLElement | null} viewport
 * @property {THREE.WebGLRenderer} renderer
 * @property {import('./scene-cog.js').WEBVSP_SCENE_COG} cog
 * @property {{ setSize: (width: number, height: number) => void; render: () => void }} composer
 * @property {{ setSize: (width: number, height: number) => void; render: () => void }} outlineComposer
 * @property {{ setSize: (width: number, height: number) => void }} outlinePassLight
 * @property {() => THREE.Camera} getActiveCamera
 * @property {ReturnType<typeof import('./scene-camera.js').createSceneCamera>} camera
 * @property {ReturnType<typeof import('./scene-grid.js').createSceneGrid>} grid
 * @property {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 * @property {{ tick: (delta: number) => boolean; render: () => void }} viewHelper
 * @property {{ sync: () => void }} transformGizmo
 * @property {{ tick: () => void }} sceneStats
 * @property {{ renderTargetEdgeBuffer1: THREE.WebGLRenderTarget; renderTargetEdgeBuffer2: THREE.WebGLRenderTarget; }} outlineLightData
 * @property {{ uniforms: Record<string, { value: any }>; }} edgeCompositePass
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {{ setResolution: (width: number, height: number) => void }} activeSection
 */

/**
 * Coordinates camera updates and render passes for each frame.
 */
class WEBVSP_SCENE_FRAME {

  /**
   * Updates the viewport and composes the visible scene layers.
   * @param {FrameOptions} options
   * @returns {object}
   */
  static createSceneFrame(options) {
    const {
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
      transformGizmo,
      sceneStats,
      outlineLightData,
      edgeCompositePass,
      getViewportSize,
      activeSection
    } = options;
    const clock = new THREE.Clock();
    const size = new THREE.Vector2();

    const resize = () => {
      if(!viewport) {
        return;
      }
      const { width, height } = viewport.getBoundingClientRect();
      activeSection.setResolution(width, height);
      renderer.setSize(Math.max(1, width), Math.max(1, height));
      composer.setSize(Math.max(1, width), Math.max(1, height));
      outlineComposer.setSize(Math.max(1, width), Math.max(1, height));
      outlinePassLight.setSize(Math.max(1, width), Math.max(1, height));
      const activeCamera = getActiveCamera();
      if(activeCamera instanceof THREE.PerspectiveCamera) {
        activeCamera.aspect = width / Math.max(1, height);
        activeCamera.updateProjectionMatrix();
      } else if(activeCamera instanceof THREE.OrthographicCamera) {
        camera.updateOrthoFrustum(getViewportSize());
      }
    };

    /** @param {boolean} [showViewHelper=true] Draw the orientation widget and interactive annotations. */
    const renderFrame = (showViewHelper = true) => {
      const delta = clock.getDelta();
      transformGizmo.sync();
      const animating = viewHelper.tick(delta);
      controls.enabled = !animating && !transformGizmo.isDragging();
      controls.update();
      camera.updateCameraClippingForVisible();
      grid.updateScale(camera.getViewHeight(), renderer.getSize(size).y, controls.target);
      sceneStats.tick();
      outlineComposer.render();
      edgeCompositePass.uniforms.tEdge1.value = outlineLightData.renderTargetEdgeBuffer1.texture;
      edgeCompositePass.uniforms.tEdge2.value = outlineLightData.renderTargetEdgeBuffer2.texture;
      composer.render();
      if(showViewHelper) {
        cog.render(renderer, getActiveCamera(), size.y);
        viewHelper.render();
      }
    };

    return { resize, renderFrame };
  }
}

export const { createSceneFrame } = WEBVSP_SCENE_FRAME;
