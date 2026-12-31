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
 * @property {import('./render-view.js').WEBVSP_RENDER_VIEW} renderView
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
    const lastObserver = new THREE.Matrix4();
    const lastProjection = new THREE.Matrix4();
    let resized = true;

    const resize = () => {
      if(!viewport) {
        return;
      }
      const { width, height } = getViewportSize();
      resized = true;
      const canvas = renderer.domElement;
      const { renderView } = options;
      if(renderView.active) renderView.resize(width, height, renderer.getPixelRatio());
      if(!renderView.active || renderView.setup.active) {
        renderer.getSize(size);
        if(size.x !== width || size.y !== height) renderer.setSize(width, height);
        else {
          canvas.style.width = width + 'px';
          canvas.style.height = height + 'px';
        }
        activeSection.setResolution(width, height);
        composer.setSize(width, height);
        outlineComposer.setSize(width, height);
        outlinePassLight.setSize(width, height);
      }
      const activeCamera = getActiveCamera();
      // Only the observer follows the free space between panels. The
      // orientation widget stays anchored above the viewport toolbar.
      const offset = renderView.setup?.active ? renderView.setup.panelSpace(width).offset : 0;
      if(offset) activeCamera.setViewOffset(width, height, offset, 0, width, height);
      else if(activeCamera.view?.enabled) activeCamera.clearViewOffset();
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
      const setup = options.renderView.setup;
      const animating = viewHelper.tick(delta);
      controls.enabled = !animating && !transformGizmo.isDragging();
      controls.update();
      camera.updateCameraClippingForVisible();
      transformGizmo.sync();
      if(options.renderView.active) {
        // CLI previews have no interactive scene. In the workspace the shot
        // is independent of the regular Design passes and orbit controller.
        if(!setup.active) {
          options.renderView.draw(getActiveCamera());
          return;
        }
        const observer = getActiveCamera();
        // The image is composited by the browser. Repainting a stationary
        // WebGL viewport for every sample can starve the worker's GPU queue.
        const repaint = resized || animating || setup.guides.dirty || options.renderView.dirty ||
          !lastObserver.equals(observer.matrixWorld) || !lastProjection.equals(observer.projectionMatrix);
        setup.draw(observer);
        if(!repaint && options.renderView.tracing) return;
        resized = false;
        lastObserver.copy(observer.matrixWorld);
        lastProjection.copy(observer.projectionMatrix);
      }
      grid.updateScale(camera.getViewHeight(), renderer.getSize(size).y, camera.getGridCenter());
      sceneStats.tick();
      outlineComposer.render();
      edgeCompositePass.uniforms.tEdge1.value = outlineLightData.renderTargetEdgeBuffer1.texture;
      edgeCompositePass.uniforms.tEdge2.value = outlineLightData.renderTargetEdgeBuffer2.texture;
      composer.render();
      if(showViewHelper) {
        if(!options.renderView.active) cog.render(renderer, getActiveCamera(), size.y);
        viewHelper.render();
      }
    };

    return { resize, renderFrame };
  }
}

export const { createSceneFrame } = WEBVSP_SCENE_FRAME;
