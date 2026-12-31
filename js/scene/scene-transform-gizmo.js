/**
 * @file WebVSP reusable in-scene move and rotate gizmo.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 * @version 0.1.0
 */

import * as THREE from 'three';

/**
 * @typedef {'geometry' | 'section' | 'render'} TransformGizmoMode
 */

/**
 * @typedef {object} TransformGizmoTarget
 * @property {TransformGizmoMode} mode
 * @property {THREE.Matrix4} matrix World-space handle frame. Its origin is the move/rotate pivot.
 * @property {number} radius World-space size used to keep the handles readable.
 * @property {(matrix: THREE.Matrix4) => void} onChange Receives every preview matrix during a drag.
 * @property {(cancelled: boolean) => void} [onFinish] Completes one undoable gesture after the final preview.
 */

/**
 * @typedef {object} TransformGizmoOptions
 * @property {THREE.Scene} scene
 * @property {THREE.WebGLRenderer} renderer
 * @property {() => THREE.Camera} getCamera
 * @property {() => TransformGizmoTarget | null} getTarget
 */

const axisNames = ['x', 'y', 'z'];
const axisVectors = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
};
const axisColors = { x: 0xff4b5a, y: 0x79d35b, z: 0x4f9dff };

/**
 * Handles axis-constrained translation and rotation gestures.
 */
class WEBVSP_SCENE_TRANSFORM_GIZMO {

  /**
   * Builds the WebCAD-style in-scene transform gizmo.
   *
   * The controller is deliberately target-agnostic. A caller supplies a world
   * matrix and receives transformed matrices back, so the same pointer math is
   * used for section planes, geometry transforms, and future object tools.
   * @param {TransformGizmoOptions} options
   * @returns {object}
   */
  static createSceneTransformGizmo({ scene, renderer, getCamera, getTarget }) {
    const handles = new THREE.Group();
    handles.name = 'WebVSP transform gizmo';
    handles.visible = false;
    handles.renderOrder = 10000;
    scene.add(handles);

    const moveMaterial = (axis) => new THREE.MeshBasicMaterial({
      color: axisColors[axis],
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    const originMaterial = new THREE.MeshBasicMaterial({
      color: 0x52647b,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    axisNames.forEach((axis) => {
      const arrow = new THREE.Group();
      arrow.name = 'move-' + axis;
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axisVectors[axis]);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.78, 16), moveMaterial(axis));
      shaft.position.y = 0.39;
      shaft.renderOrder = 10000;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 16), moveMaterial(axis));
      head.position.y = 0.9;
      head.renderOrder = 10000;
      arrow.add(shaft, head);
      handles.add(arrow);

      const otherAxes = axisNames.filter((other) => other !== axis);
      const rotate = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), moveMaterial(axis));
      rotate.name = 'rotate-' + axis;
      rotate.position.copy(axisVectors[otherAxes[0]]).add(axisVectors[otherAxes[1]]).multiplyScalar(0.62);
      rotate.renderOrder = 10001;
      handles.add(rotate);
    });

    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), originMaterial);
    origin.name = 'origin';
    origin.renderOrder = 10002;
    handles.add(origin);

    handles.traverse((object) => {
      if(object instanceof THREE.Mesh) {
        object.frustumCulled = false;
        object.renderOrder = Math.max(object.renderOrder, 10000);
      }
    });

    /** @type {TransformGizmoTarget | null} */
    let target = null;

    /** @type {{ handle: { axis: 'x' | 'y' | 'z'; kind: 'move' | 'rotate' }; matrix: THREE.Matrix4;
     * origin: THREE.Vector3; orientation: THREE.Quaternion; direction: THREE.Vector3; start: number;
     * vector?: THREE.Vector3; screenAngle: number; owner: TransformGizmoTarget } | null} */
    let drag = null;

    const canvas = renderer.domElement;
    const getSize = () => ({
      width: Math.max(1, canvas.clientWidth || canvas.width || 1),
      height: Math.max(1, canvas.clientHeight || canvas.height || 1)
    });

    const pointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      return new THREE.Vector2(event.clientX - rect.left, event.clientY - rect.top);
    };

    const toNdc = (point) => {
      const size = getSize();
      return new THREE.Vector2(point.x / size.width * 2 - 1, 1 - point.y / size.height * 2);
    };

    const project = (point) => {
      const size = getSize();
      const projected = point.clone().project(getCamera());
      return new THREE.Vector2((projected.x + 1) * size.width * 0.5,
        (1 - projected.y) * size.height * 0.5);
    };

    const syncScale = () => {
      if(!target || !handles.visible) {
        return;
      }
      const camera = getCamera();
      const { height } = getSize();
      const distance = camera.position.distanceTo(handles.position);
      const worldPerPixel = camera.isOrthographicCamera
        ? (camera.top - camera.bottom) / camera.zoom / height
        : 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) / height;
      const minimum = worldPerPixel * 64;
      const maximum = worldPerPixel * 128;
      const length = THREE.MathUtils.clamp(Math.max(target.radius * 0.42, minimum), minimum, maximum);
      handles.scale.setScalar(length);
    };

    const sync = () => {
      const next = getTarget();
      if(!next) {
        target = null;
        handles.visible = false;
        drag = null;
        return;
      }
      target = next;
      const position = new THREE.Vector3();
      const orientation = new THREE.Quaternion();
      next.matrix.decompose(position, orientation, new THREE.Vector3());
      handles.position.copy(position);
      handles.quaternion.copy(orientation);
      handles.visible = true;
      handles.updateMatrixWorld(true);
      syncScale();
    };

    const hit = (point) => {
      if(!target || !handles.visible || drag) {
        return null;
      }
      handles.updateMatrixWorld(true);
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(toNdc(point), getCamera());
      for(const intersection of raycaster.intersectObject(handles, true)) {
        let object = intersection.object;
        while(object.parent && object.parent !== handles) {
          object = object.parent;
        }
        const [kind, axis] = object.name.split('-');
        if((kind === 'move' || kind === 'rotate') && axisNames.includes(axis)) {
          return { kind, axis };
        }
      }
      const originPoint = project(handles.position);
      let best = null;
      let bestDistance = 18;
      axisNames.forEach((axis) => {
        const ball = handles.getObjectByName('rotate-' + axis);
        if(!ball) {
          return;
        }
        const distance = point.distanceTo(project(ball.getWorldPosition(new THREE.Vector3())));
        if(distance < bestDistance) {
          best = { kind: 'rotate', axis };
          bestDistance = distance;
        }
      });
      if(best) {
        return best;
      }
      axisNames.forEach((axis) => {
        const direction = axisVectors[axis].clone().applyQuaternion(handles.quaternion);
        const length = handles.scale.x;
        const start = project(handles.position.clone().addScaledVector(direction, length * 0.17));
        const end = project(handles.position.clone().addScaledVector(direction, length * 1.05));
        const segment = end.clone().sub(start);
        const fraction = THREE.MathUtils.clamp(point.clone().sub(start).dot(segment)
          / Math.max(segment.lengthSq(), 1.0e-9), 0, 1);
        const distance = point.distanceTo(start.addScaledVector(segment, fraction));
        if(distance < 13 && distance < bestDistance && point.distanceTo(originPoint) > 8) {
          best = { kind: 'move', axis };
          bestDistance = distance;
        }
      });
      return best;
    };

    const axisParameter = (point, originPoint, direction) => {
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(toNdc(point), getCamera());
      const offset = raycaster.ray.origin.clone().sub(originPoint);
      const dot = raycaster.ray.direction.dot(direction);
      const denominator = 1 - dot * dot;
      if(denominator > 1.0e-8) {
        return (direction.dot(offset) - dot * raycaster.ray.direction.dot(offset)) / denominator;
      }
      const start = project(originPoint);
      const screenDirection = project(originPoint.clone().add(direction)).sub(start);
      if(screenDirection.lengthSq() > 1.0e-8) {
        return point.clone().sub(start).dot(screenDirection) / screenDirection.lengthSq();
      }
      return undefined;
    };

    const planeVector = (point, originPoint, direction) => {
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(toNdc(point), getCamera());
      const denominator = raycaster.ray.direction.dot(direction);
      if(Math.abs(denominator) < 1.0e-8) {
        return undefined;
      }
      const distance = originPoint.clone().sub(raycaster.ray.origin).dot(direction) / denominator;
      const radial = raycaster.ray.at(distance, new THREE.Vector3()).sub(originPoint);
      radial.addScaledVector(direction, -radial.dot(direction));
      return radial.lengthSq() > 1.0e-12 ? radial.normalize() : undefined;
    };

    const pointerDown = (event) => {
      if(event.button !== 0) {
        return false;
      }
      if(!target || !handles.visible) {
        sync();
      }
      const point = pointer(event);
      const handle = hit(point);
      if(!handle || !target) {
        return false;
      }
      const originPoint = handles.position.clone();
      const orientation = handles.quaternion.clone();
      const direction = axisVectors[handle.axis].clone().applyQuaternion(orientation).normalize();
      const start = handle.kind === 'move' ? axisParameter(point, originPoint, direction) : 0;
      if(start === undefined) {
        return false;
      }
      const center = project(originPoint);
      drag = {
        handle,
        owner: target,
        matrix: target.matrix.clone(),
        origin: originPoint,
        orientation,
        direction,
        start,
        vector: handle.kind === 'rotate' ? planeVector(point, originPoint, direction) : undefined,
        screenAngle: Math.atan2(point.y - center.y, point.x - center.x)
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    };

    const pointerMove = (event) => {
      const point = pointer(event);
      if(!target) {
        return false;
      }
      if(!drag) {
        canvas.style.cursor = hit(point) ? 'grab' : '';
        return false;
      }
      const next = drag.matrix.clone();
      if(drag.handle.kind === 'move') {
        const current = axisParameter(point, drag.origin, drag.direction);
        if(current === undefined) {
          return true;
        }
        next.setPosition(new THREE.Vector3().setFromMatrixPosition(drag.matrix)
          .addScaledVector(drag.direction, current - drag.start));
      } else {
        const current = planeVector(point, drag.origin, drag.direction);
        const center = project(drag.origin);
        const screen = Math.atan2(point.y - center.y, point.x - center.x);
        const raw = current && drag.vector
          ? Math.atan2(drag.direction.dot(drag.vector.clone().cross(current)), drag.vector.dot(current))
          : (screen - drag.screenAngle) * Math.sign(drag.direction.dot(
            getCamera().getWorldDirection(new THREE.Vector3()).negate()) || 1);
        const rotation = new THREE.Quaternion().setFromAxisAngle(drag.direction, raw)
          .multiply(drag.orientation);
        next.compose(drag.origin, rotation, new THREE.Vector3(1, 1, 1));
      }
      // The frame loop refreshes the target for drawing. Keep the original
      // transform and callbacks for the whole gesture, including cancellation.
      drag.owner.onChange(next);
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    };

    const pointerUp = (event) => {
      if(!drag) {
        return false;
      }
      const owner = drag.owner;
      if(event.type === 'pointercancel') {
        owner.onChange(drag.matrix.clone());
      }
      drag = null;
      owner.onFinish?.(event.type === 'pointercancel');
      if(canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      canvas.style.cursor = '';
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    };

    // Run in capture phase so the terminating release is consumed before
    // OrbitControls, picking, and the viewport manager see the same pointer.
    canvas.addEventListener('pointerdown', pointerDown, true);
    canvas.addEventListener('pointermove', pointerMove, true);
    canvas.addEventListener('pointerup', pointerUp, true);
    canvas.addEventListener('pointercancel', pointerUp, true);
    window.addEventListener('resize', sync);

    return {
      sync,
      pointerDown,
      pointerMove,
      pointerUp,
      getHandles: () => handles,
      updateTheme: (theme) => originMaterial.color.setHex(theme === 'light' ? 0x34465c : 0x9faec1),
      isVisible: () => handles.visible,
      isDragging: () => drag !== null,
      dispose: () => {
        window.removeEventListener('resize', sync);
        canvas.removeEventListener('pointerdown', pointerDown, true);
        canvas.removeEventListener('pointermove', pointerMove, true);
        canvas.removeEventListener('pointerup', pointerUp, true);
        canvas.removeEventListener('pointercancel', pointerUp, true);
        scene.remove(handles);
      }
    };
  }
}

export const { createSceneTransformGizmo } = WEBVSP_SCENE_TRANSFORM_GIZMO;
