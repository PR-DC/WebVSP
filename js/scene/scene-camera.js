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
 * @property {() => boolean} isGridVisible Whether the XY plane participates in navigation.
 * @property {() => { width: number; height: number }} getViewportSize
 * @property {(width:number) => number} [getFitWidth] Unobstructed width in CSS pixels for the Fit command.
 * @property {(id?: string) => THREE.Box3 | null} getVisibleBounds
 * @property {CameraControls} controls
 */

/**
 * Owns camera projection, framing and target calculations shared by both camera modes.
 */
class WEBVSP_SCENE_CAMERA {

  /**
   * Configures perspective and orthographic framing for the visible model bounds.
   * @param {CameraOptions} options
   * @returns {object}
   */
  static createSceneCamera(options) {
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
    const gridCenter = new THREE.Vector3();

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
     * @param {THREE.OrthographicCamera} [eye] Editor or render camera.
     * @param {THREE.Vector3} [target] Orbit center.
     * @param {number} [angle] Vertical field of view in degrees.
     */
    const updateOrthoFrustum = (viewport, eye = orthoCamera, target = getTarget(), angle = perspectiveCamera.fov) => {
      const aspect = viewport.width / Math.max(1, viewport.height);
      const distance = eye.position.distanceTo(target);
      const fov = THREE.MathUtils.degToRad(angle);
      const halfHeight = Math.tan(fov / 2) * (distance || 1);
      const halfWidth = halfHeight * aspect;
      eye.left = -halfWidth;
      eye.right = halfWidth;
      eye.top = halfHeight;
      eye.bottom = -halfHeight;
      eye.updateProjectionMatrix();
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
      // Orthographic wheel zoom changes magnification, while perspective zoom
      // moves the eye. Match the visible height at the orbit target on a switch.
      if(activeCamera.isOrthographicCamera) {
        const distance = getViewHeight() / (2 * Math.tan(THREE.MathUtils.degToRad(perspectiveCamera.fov / 2)));
        nextCamera.position.sub(getTarget()).setLength(distance).add(getTarget());
      }
      nextCamera.zoom = 1;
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
     * @param {THREE.Camera} [eye] Editor or render camera.
     * @param {THREE.Vector3} [target] Orbit center.
     * @returns {number} View height in model units at the orbit target.
     */
    const getViewHeight = (eye = activeCamera, target = getTarget()) => {
      if(eye.isOrthographicCamera) {
        return (eye.top - eye.bottom) / eye.zoom;
      }
      const distance = eye.position.distanceTo(target);
      return 2 * distance * Math.tan(THREE.MathUtils.degToRad(eye.getEffectiveFOV() / 2));
    };

    /**
     * Keep the near plane close to the point being inspected even if other
     * components extend far behind it. Allow room for the grid in empty views.
     * @param {THREE.Box3 | null} bounds World bounds to include.
     * @param {THREE.Camera} [eye] Editor or render camera.
     * @param {THREE.Vector3} [target] Orbit center.
     */
    const updateCameraClipping = (bounds, eye = activeCamera, target = getTarget()) => {
      eye.updateMatrixWorld(true);
      const distance = eye.position.distanceTo(target);
      const span = getViewHeight(eye, target);
      let near = distance - 8 * span;
      let far = distance + 8 * span;
      if(bounds) {
        bounds.getBoundingSphere(boundsSphere);
        cameraSpaceCenter.copy(boundsSphere.center).applyMatrix4(eye.matrixWorldInverse);
        near = Math.min(near, -cameraSpaceCenter.z - 2 * boundsSphere.radius);
        far = Math.max(far, -cameraSpaceCenter.z + 2 * boundsSphere.radius);
      }
      if(distance > 0 && far > near) {
        eye.near = eye.isPerspectiveCamera ? distance * 0.001 : near;
        eye.far = far;
        eye.updateProjectionMatrix();
      }
    };

    /**
     * In an orthographic view the orbit target can be well above or below
     * the XY plane. Keep the grid around the actual view intersection and
     * inside the clip range without changing the orbit pivot or model bounds.
     * @returns {void}
     */
    const updateCameraClippingForVisible = () => {
      updateCameraClipping(getVisibleBounds());
      const target = getTarget();
      gridCenter.copy(target);
      if(!activeCamera.isOrthographicCamera || !options.isGridVisible() || !target.z) return;
      const forward = activeCamera.getWorldDirection(cameraSpaceCenter);
      if(Math.abs(forward.z) < 1e-6) return;
      const offset = -target.z / forward.z;
      gridCenter.addScaledVector(forward, offset);
      const depth = activeCamera.position.distanceTo(target) + offset;
      const margin = 8 * getViewHeight();
      activeCamera.near = Math.min(activeCamera.near, depth - margin);
      activeCamera.far = Math.max(activeCamera.far, depth + margin);
      activeCamera.updateProjectionMatrix();
    };

    const updateCameraAfterMove = () => {
      if(activeCamera instanceof THREE.OrthographicCamera) {
        updateOrthoFrustum(getViewportSize());
      } else if(activeCamera instanceof THREE.PerspectiveCamera) {
        activeCamera.updateProjectionMatrix();
      }
      afterMoveCallback?.();
    };

    /** @param {string} [id] Fit just this visible component when provided. */
    const fitToVisible = (id) => {
      const bounds = getVisibleBounds(id);
      if(!bounds) {
        return;
      }
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      if(sphere.radius <= 0) {
        return;
      }
      const center = sphere.center.clone();
      const target = getTarget();
      const direction = new THREE.Vector3().subVectors(activeCamera.position, target).normalize();
      if(!Number.isFinite(direction.lengthSq()) || direction.lengthSq() === 0) {
        direction.set(1, -1, 0.8).normalize();
      }
      const viewport = getViewportSize();
      const width = options.getFitWidth?.(viewport.width) ?? viewport.width;
      const aspect = width / Math.max(1, viewport.height);
      const halfFov = THREE.MathUtils.degToRad(perspectiveCamera.fov / 2);
      const limitingAngle = Math.atan(Math.tan(halfFov) * Math.min(1, aspect));
      const distance = 1.2 * sphere.radius / Math.sin(limitingAngle);
      setTarget(center);
      activeCamera.zoom = 1;
      activeCamera.position.copy(center).addScaledVector(direction, distance);
      controls.update();
      updateCameraAfterMove();
      updateCameraClippingForVisible();
    };

    /**
     * @param {THREE.Vector3} defaultCameraPosition
     * @param {{ width: number; height: number }} [viewport]
     */
    const resetView = (defaultCameraPosition, viewport) => {
      activeCamera.zoom = 1;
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
      getViewHeight,
      getGridCenter: () => gridCenter,
      applyCameraMode,
      updateOrthoFrustum,
      updateCameraAfterMove,
      updateCameraClipping,
      updateCameraClippingForVisible,
      fitToVisible,
      resetView,
      setAfterMoveCallback
    };
  }
}

export const { createSceneCamera } = WEBVSP_SCENE_CAMERA;
