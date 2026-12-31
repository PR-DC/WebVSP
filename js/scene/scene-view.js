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
 * @property {ReturnType<typeof import('./scene-grid.js').createSceneGrid>} grid
 * @property {() => THREE.Camera} getActiveCamera
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {() => THREE.Box3 | null} getVisibleBounds
 * @property {() => THREE.Mesh[]} getVisibleMeshes
 * @property {(event:WheelEvent) => {position:number[]}|undefined} getZoomGuide Camera or light under the pointer.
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
      grid,
      getActiveCamera,
      getViewportSize,
      getVisibleBounds,
      getVisibleMeshes,
      defaultCameraPosition,
      defaultCameraTarget
    } = options;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const gridPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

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
     * @returns {THREE.Vector3|null} Model surface under the cursor.
     */
    const pickRotationCenter = (event) => {
      if(!viewport) {
        return null;
      }
      const rect = controls.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, getActiveCamera());
      const hit = raycaster.intersectObjects(getVisibleMeshes(), false)[0];
      return hit?.point.clone() ?? null;
    };

    /**
     * @param {THREE.Vector3} point
     */
    const setRotationCenter = (point) => {
      const target = controls.target;
      target.copy(point);
      controls.update();
    };

    // OrbitControls dollies by the distance to the orbit pivot. Use the
    // object under the cursor or the XY plane so we cannot fly through it.
    const originScreen = new THREE.Vector3();
    let holdOrigin = false;
    controls.domElement.addEventListener('wheel', (event) => {
      holdOrigin = false;
      const activeCamera = getActiveCamera();
      if(event.deltaY >= 0 || !controls.enabled || !controls.enableZoom || !viewport) return;
      activeCamera.updateMatrixWorld(true);
      if(grid.getOriginObject().visible) {
        const rect = controls.domElement.getBoundingClientRect();
        originScreen.set(0, 0, 0).project(activeCamera);
        const dx = rect.left + (1 + originScreen.x) * rect.width / 2 - event.clientX;
        const dy = rect.top + (1 - originScreen.y) * rect.height / 2 - event.clientY;
        holdOrigin = Math.abs(originScreen.z) <= 1 && Math.hypot(dx, dy) <= 5;
      }
      if(!activeCamera.isPerspectiveCamera && !holdOrigin) return;
      const guide = options.getZoomGuide(event);
      let point = guide ? new THREE.Vector3(...guide.position) : pickRotationCenter(event);
      if(point) holdOrigin = false;
      if(!activeCamera.isPerspectiveCamera) return;
      if(holdOrigin) point = new THREE.Vector3();
      if(!point && grid.getGridObject().visible) {
        // The model pick prepared the pointer ray. Near the horizon the grid
        // intersection can be arbitrarily far away, so bound the wheel step.
        point = raycaster.ray.intersectPlane(gridPlane, new THREE.Vector3());
        if(!point) return;
        const eye = activeCamera.position;
        point.sub(eye).clampLength(0, 2 * eye.distanceTo(controls.target)).add(eye);
      }
      if(!point) return;
      const forward = activeCamera.getWorldDirection(new THREE.Vector3());
      const depth = point.sub(activeCamera.position).dot(forward);
      if(depth > 0) {
        controls.target.copy(activeCamera.position).addScaledVector(forward, depth);
      }
    }, { capture: true, passive: true });

    // Integer wheel coordinates can be a fraction of a pixel off the axes.
    // After OrbitControls zooms, cancel that drift before it is magnified by
    // subsequent wheel events. Translate eye and pivot together to keep aim.
    controls.domElement.addEventListener('wheel', () => {
      if(!holdOrigin) return;
      holdOrigin = false;
      const eye = getActiveCamera();
      eye.updateMatrixWorld(true);
      originScreen.z = new THREE.Vector3().project(eye).z;
      const shift = originScreen.unproject(eye);
      eye.position.sub(shift);
      controls.target.sub(shift);
      eye.updateMatrixWorld(true);
    }, { passive: true });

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
