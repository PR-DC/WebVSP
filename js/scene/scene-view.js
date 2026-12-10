/**
 * @file WebVSP scene view module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/**
 * @typedef {THREE.Vector3 | { set: (x: number, y: number, z: number) => void; copy?: (value: THREE.Vector3) => void }} ControlTarget
 */

/**
 * @typedef {object} ViewControlsOptions
 * @property {HTMLElement | null} viewport
 * @property {{ target: ControlTarget; update: () => void }} controls
 * @property {{ resetView: (position: THREE.Vector3, viewport?: { width: number; height: number }) => void; updateCameraAfterMove: () => void; updateCameraClipping: (bounds: THREE.Box3 | null) => void; fitToVisible: () => void; }} camera
 * @property {() => THREE.Camera} getActiveCamera
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {() => THREE.Box3 | null} getVisibleBounds
 * @property {() => THREE.Mesh[]} getVisibleMeshes
 * @property {THREE.Vector3} defaultCameraPosition
 * @property {THREE.Vector3} defaultCameraTarget
 */

/**
 * @param {ViewControlsOptions} options
 */
export const createSceneViewControls = (options) => {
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

  const resetView = () => {
    (controls.target).copy(defaultCameraTarget);
    camera.resetView(defaultCameraPosition, getViewportSize());
    controls.update();
  };

  const centerToVisible = () => {
    const bounds = getVisibleBounds();
    if(!bounds) {
      return;
    }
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

  const fitToVisible = () => {
    camera.fitToVisible();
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
   * @param {PointerEvent} event
   */
  const pickRotationCenter = (event) => {
    if(!viewport) {
      return null;
    }
    const rect = viewport.getBoundingClientRect();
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

  return {
    resetView,
    fitToVisible,
    centerToVisible,
    setViewAxis,
    pickRotationCenter,
    setRotationCenter
  };
};
