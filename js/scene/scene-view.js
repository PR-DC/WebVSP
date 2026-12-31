/**
 * @file WebVSP scene view module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/**
 * @typedef {object} ViewControlsOptions
 * @property {HTMLElement | null} viewport
 * @property {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} controls
 * @property {ReturnType<typeof import('./scene-camera.js').createSceneCamera>} camera
 * @property {() => THREE.Camera} getActiveCamera
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {() => THREE.Box3 | null} getVisibleBounds
 * @property {() => THREE.Mesh[]} getVisibleMeshes
 * @property {THREE.Vector3} defaultCameraPosition
 * @property {THREE.Vector3} defaultCameraTarget
 */

/**
 * Handles viewport navigation and projection changes.
 */
class WEBVSP_SCENE_VIEW {

  /**
   * Connects orbit, pan, zoom and rotation-center handling to the active camera.
   * @param {ViewControlsOptions} options
   * @returns {object}
   */
  static createSceneViewControls(options) {
    const {
      viewport,
      controls,
      camera,
      getActiveCamera,
      getViewportSize,
      getVisibleBounds,
      getVisibleMeshes,
      defaultCameraPosition,
      defaultCameraTarget
    } = options;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    // A leftover pan in aircraft units can move a newly fitted part off screen.
    // Consume the damped motion before changing the view, preserving the current pose.
    const stopMotion = () => {
      if(!controls.enableDamping) {
        return;
      }
      const camera = getActiveCamera();
      const eye = camera.position.clone();
      const center = controls.target.clone();
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
      controls.target.copy(center);
      camera.position.copy(eye);
      camera.lookAt(center);
    };

    const resetView = () => {
      stopMotion();
      (controls.target).copy(defaultCameraTarget);
      camera.resetView(defaultCameraPosition, getViewportSize());
      controls.update();
      camera.updateCameraClippingForVisible();
    };

    const centerToVisible = () => {
      const bounds = getVisibleBounds();
      if(!bounds) {
        return;
      }
      stopMotion();
      const center = bounds.getCenter(new THREE.Vector3());
      const target = controls.target;
      const activeCamera = getActiveCamera();
      const offset = new THREE.Vector3().subVectors(activeCamera.position, target);
      target.copy(center);
      activeCamera.position.copy(center.clone().add(offset));
      controls.update();
      camera.updateCameraAfterMove();
      camera.updateCameraClipping(bounds);
    };

    /** @param {string} [id] Restrict fitting to a visible component. */
    const fitToVisible = (id) => {
      stopMotion();
      camera.fitToVisible(id);
    };

    /**
     * Sets a principal view while preserving the orbit target and zoom.
     * @param {'x' | 'y' | 'z' | '-x' | '-y' | '-z'} axis
     */
    const setViewAxis = (axis) => {
      const target = controls.target;
      const activeCamera = getActiveCamera();
      const distance = activeCamera.position.distanceTo(target);
      const direction = new THREE.Vector3();
      if(axis === 'x') direction.set(1, 0, 0);
      if(axis === '-x') direction.set(-1, 0, 0);
      if(axis === 'y') direction.set(0, 1, 0);
      if(axis === '-y') direction.set(0, -1, 0);
      if(axis === 'z') direction.set(0, 0, 1);
      if(axis === '-z') direction.set(0, 0, -1);
      activeCamera.position.copy(target.clone().add(direction.multiplyScalar(distance)));
      if(axis === 'z' || axis === '-z') {
        activeCamera.up.set(0, 1, 0);
      } else {
        activeCamera.up.set(0, 0, 1);
      }
      activeCamera.lookAt(target);
      controls.update();
      camera.updateCameraAfterMove();
    };

    /**
     * @param {PointerEvent | WheelEvent} event
     */
    const pickRotationCenter = (event) => {
      if(!viewport) {
        return null;
      }
      const rect = controls.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      const meshes = getVisibleMeshes();
      if(meshes.length === 0) {
        return null;
      }
      raycaster.setFromCamera(pointer, getActiveCamera());
      const hits = raycaster.intersectObjects(meshes, false);
      if(hits.length === 0) {
        return null;
      }
      return hits[0].point.clone();
    };

    /**
     * @param {THREE.Vector3} point
     */
    const setRotationCenter = (point) => {
      const target = controls.target;
      target.copy(point);
      controls.update();
    };

    // OrbitControls normally zooms towards the plane through its target. Set
    // that plane at the picked surface so the camera can reach a small detail
    // behind the old target, or approach a near one without passing through it.
    controls.domElement.addEventListener('wheel', (event) => {
      const activeCamera = getActiveCamera();
      if(event.deltaY >= 0 || !controls.enabled || !controls.enableZoom || !activeCamera.isPerspectiveCamera) {
        return;
      }
      activeCamera.updateMatrixWorld(true);
      const point = pickRotationCenter(event);
      if(!point) {
        return;
      }
      const forward = activeCamera.getWorldDirection(new THREE.Vector3());
      const depth = point.sub(activeCamera.position).dot(forward);
      if(depth > 0) {
        controls.target.copy(activeCamera.position).addScaledVector(forward, depth);
      }
    }, { capture: true, passive: true });

    return {
      stopMotion,
      resetView,
      fitToVisible,
      centerToVisible,
      setViewAxis,
      pickRotationCenter,
      setRotationCenter
    };
  }
}

export const { createSceneViewControls } = WEBVSP_SCENE_VIEW;
