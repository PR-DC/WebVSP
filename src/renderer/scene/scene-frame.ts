/**
 * @file WebVSP scene frame module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

type FrameOptions = {
  viewport: HTMLElement | null;
  renderer: THREE.WebGLRenderer;
  composer: { setSize: (width: number, height: number) => void; render: () => void };
  outlineComposer: { setSize: (width: number, height: number) => void; render: () => void };
  outlinePassLight: { setSize: (width: number, height: number) => void };
  getActiveCamera: () => THREE.Camera;
  camera: {
    updateOrthoFrustum: (viewport: { width: number; height: number }) => void;
    updateCameraClippingForVisible: () => void;
  };
  controls: { update: () => void; enabled: boolean };
  viewHelper: { tick: (delta: number) => boolean; render: () => void };
  sceneStats: { tick: () => void };
  outlineLightData: {
    renderTargetEdgeBuffer1: THREE.WebGLRenderTarget;
    renderTargetEdgeBuffer2: THREE.WebGLRenderTarget;
  };
  edgeCompositePass: {
    uniforms: Record<string, { value: any }>;
  };
  getViewportSize: () => { width: number; height: number };
  activeSection: { setResolution: (width: number, height: number) => void };
};

export const createSceneFrame = (options: FrameOptions) => {
  const {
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
  } = options;
  const clock = new THREE.Clock();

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

  const renderFrame = () => {
    const delta = clock.getDelta();
    sceneStats.tick();
    const animating = viewHelper.tick(delta);
    controls.enabled = !animating;
    controls.update();
    camera.updateCameraClippingForVisible();
    outlineComposer.render();
    edgeCompositePass.uniforms.tEdge1.value = outlineLightData.renderTargetEdgeBuffer1.texture;
    edgeCompositePass.uniforms.tEdge2.value = outlineLightData.renderTargetEdgeBuffer2.texture;
    composer.render();
    viewHelper.render();
  };

  return { resize, renderFrame };
};
