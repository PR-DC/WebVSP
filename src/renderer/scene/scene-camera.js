/**
 * @file WebVSP scene camera module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
/** @typedef {import('../types.js').CameraMode} CameraMode */

/**
 * @typedef {object} CameraControls
 * @property {{ set: (x: number, y: number, z: number) => void }} target
 * @property {() => void} update
 */

/**
 * @typedef {object} CameraOptions
 * @property {THREE.PerspectiveCamera} perspectiveCamera
 * @property {THREE.OrthographicCamera} orthoCamera
 * @property {THREE.Vector3} defaultCameraTarget
 * @property {() => THREE.Vector3} [getCameraTarget]
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {() => THREE.Box3 | null} getVisibleBounds
 * @property {CameraControls} controls
 */

/**
 * @param {CameraOptions} options
 */
export const createSceneCamera = (options) => {
  const {
    perspectiveCamera,
    orthoCamera,
    defaultCameraTarget,
    getCameraTarget,
    getViewportSize,
    getVisibleBounds,
    controls
  } = options;
  /**
   * @type {CameraMode}
   */
  let cameraMode = 'perspective';
  /**
   * @type {THREE.Camera}
   */
  let activeCamera = perspectiveCamera;
  /**
   * @type {(() => void) | null}
   */
  let afterMoveCallback = null;
  const boundsSphere = new THREE.Sphere();
  const cameraSpaceCenter = new THREE.Vector3();
  const cameraInverse = new THREE.Matrix4();

  const getCamera = () => activeCamera;
  /**
   * @returns {THREE.Vector3}
   */
  const getTarget = () => (getCameraTarget ? getCameraTarget() : (controls.target));
  /**
   * @param {THREE.Vector3} nextTarget
   */
  const setTarget = (nextTarget) => {
    const target = getTarget();
    if(target.copy) {
      target.copy(nextTarget);
      return;
    }
    target.set(nextTarget.x, nextTarget.y, nextTarget.z);
  };

  /**
   * @param {{ width: number; height: number }} viewport
   */
  const updateOrthoFrustum = (viewport) => {
    const aspect = viewport.width / Math.max(1, viewport.height);
    const target = getTarget();
    const distance = orthoCamera.position.distanceTo(target);
    const fov = THREE.MathUtils.degToRad(perspectiveCamera.fov);
    const halfHeight = Math.max(0.1, Math.tan(fov / 2) * distance);
    const halfWidth = halfHeight * aspect;
    orthoCamera.left = -halfWidth;
    orthoCamera.right = halfWidth;
    orthoCamera.top = halfHeight;
    orthoCamera.bottom = -halfHeight;
    orthoCamera.updateProjectionMatrix();
  };

  /**
   * @param {THREE.Camera} from
   * @param {THREE.Camera} to
   */
  const syncCameraTransform = (from, to) => {
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    to.up.copy(from.up);
    to.updateMatrixWorld(true);
  };

  /**
   * @param {CameraMode} mode
   * @param {{ viewport: { width: number; height: number }; onCameraChanged: (camera: THREE.Camera) => void }} opts
   */
  const applyCameraMode = (
    mode,
    opts
  ) => {
    if(cameraMode === mode) {
      return;
    }
    const nextCamera = mode === 'orthographic' ? orthoCamera : perspectiveCamera;
    syncCameraTransform(activeCamera, nextCamera);
    activeCamera = nextCamera;
    cameraMode = mode;
    opts.onCameraChanged(activeCamera);
    if(activeCamera instanceof THREE.OrthographicCamera) {
      updateOrthoFrustum(opts.viewport);
    } else if(activeCamera instanceof THREE.PerspectiveCamera) {
      activeCamera.updateProjectionMatrix();
    }
  };

  /**
   * @param {THREE.Box3 | null} bounds
   */
  const updateCameraClipping = (bounds) => {
    if(!bounds) {
      return;
    }
    bounds.getBoundingSphere(boundsSphere);
    const radius = Math.max(1.0e-3, boundsSphere.radius);
    if(activeCamera instanceof THREE.OrthographicCamera) {
      activeCamera.updateMatrixWorld(true);
      cameraInverse.copy(activeCamera.matrixWorld).invert();
      cameraSpaceCenter.copy(boundsSphere.center).applyMatrix4(cameraInverse);
      const centerDepth = Math.abs(cameraSpaceCenter.z);
      const pad = Math.max(radius * 20, 1000);
      const far = Math.max(10000, centerDepth + radius + pad);
      activeCamera.near = -far;
      activeCamera.far = far;
      activeCamera.updateProjectionMatrix();
      return;
    }
    const target = getTarget();
    const distance = activeCamera.position.distanceTo(target);
    const pad = radius * 4;
    const near = Math.max(0.01, distance - pad);
    const far = Math.max(near + 1, distance + pad);
    if(activeCamera instanceof THREE.PerspectiveCamera) {
      activeCamera.near = near;
      activeCamera.far = far;
      activeCamera.updateProjectionMatrix();
    }
  };

  const updateCameraClippingForVisible = () => {
    updateCameraClipping(getVisibleBounds());
  };

  const updateCameraAfterMove = () => {
    if(activeCamera instanceof THREE.OrthographicCamera) {
      updateOrthoFrustum(getViewportSize());
    } else if(activeCamera instanceof THREE.PerspectiveCamera) {
      activeCamera.updateProjectionMatrix();
    }
    afterMoveCallback?.();
  };

  const fitToVisible = () => {
    const bounds = getVisibleBounds();
    if(!bounds) {
      return;
    }
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const center = sphere.center.clone();
    const target = getTarget();
    const direction = new THREE.Vector3().subVectors(activeCamera.position, target).normalize();
    if(!Number.isFinite(direction.lengthSq()) || direction.lengthSq() === 0) {
      direction.set(1, -1, 0.8).normalize();
    }
    const margin = 1.2;
    let distance = sphere.radius * margin;
    if(activeCamera instanceof THREE.PerspectiveCamera) {
      const vFov = THREE.MathUtils.degToRad(activeCamera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * activeCamera.aspect);
      const fitFov = Math.min(vFov, hFov);
      distance = sphere.radius / Math.sin(fitFov / 2);
      distance *= margin;
    }
    setTarget(center);
    activeCamera.position.copy(center.add(direction.multiplyScalar(distance)));
    if(activeCamera instanceof THREE.OrthographicCamera) {
      const { width, height } = getViewportSize();
      const viewWidth = Math.max(1, width);
      const viewHeight = Math.max(1, height);
      updateOrthoFrustum({ width: viewWidth, height: viewHeight });
      const frustumWidth = Math.abs(activeCamera.right - activeCamera.left);
      const frustumHeight = Math.abs(activeCamera.top - activeCamera.bottom);
      const size = Math.max(1.0e-3, sphere.radius * 2);
      const zoomX = frustumWidth / size;
      const zoomY = frustumHeight / size;
      activeCamera.zoom = Math.min(zoomX, zoomY) * Math.min(viewWidth / viewHeight, 1.0);
      activeCamera.updateProjectionMatrix();
    }
    controls.update();
    updateCameraAfterMove();
    updateCameraClipping(bounds);
  };

  /**
   * @param {THREE.Vector3} defaultCameraPosition
   * @param {{ width: number; height: number }} [viewport]
   */
  const resetView = (defaultCameraPosition, viewport) => {
    activeCamera.position.copy(defaultCameraPosition);
    activeCamera.up.set(0, 0, 1);
    activeCamera.lookAt(defaultCameraTarget);
    if(activeCamera instanceof THREE.OrthographicCamera) {
      updateOrthoFrustum(viewport ?? { width: 1, height: 1 });
    } else if(activeCamera instanceof THREE.PerspectiveCamera) {
      activeCamera.updateProjectionMatrix();
    }
  };

  /**
   * @param {(() => void) | null} callback
   */
  const setAfterMoveCallback = (callback) => {
    afterMoveCallback = callback;
  };

  return {
    getCamera,
    applyCameraMode,
    updateOrthoFrustum,
    updateCameraAfterMove,
    updateCameraClipping,
    updateCameraClippingForVisible,
    fitToVisible,
    resetView,
    setAfterMoveCallback
  };
};
