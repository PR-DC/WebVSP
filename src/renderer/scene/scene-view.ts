/**
 * @file WebVSP scene view module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

type ControlTarget =
  | THREE.Vector3
  | { set: (x: number, y: number, z: number) => void; copy?: (value: THREE.Vector3) => void };

type ViewControlsOptions = {
  viewport: HTMLElement | null;
  controls: { target: ControlTarget; update: () => void };
  camera: {
    resetView: (position: THREE.Vector3, viewport?: { width: number; height: number }) => void;
    updateCameraAfterMove: () => void;
    updateCameraClipping: (bounds: THREE.Box3 | null) => void;
    fitToVisible: () => void;
  };
  getActiveCamera: () => THREE.Camera;
  getViewportSize: () => { width: number; height: number };
  getVisibleBounds: () => THREE.Box3 | null;
  getVisibleMeshes: () => THREE.Mesh[];
  defaultCameraPosition: THREE.Vector3;
  defaultCameraTarget: THREE.Vector3;
};

export const createSceneViewControls = (options: ViewControlsOptions) => {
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
    (controls.target as THREE.Vector3).copy(defaultCameraTarget);
    camera.resetView(defaultCameraPosition, getViewportSize());
    controls.update();
  };

  const centerToVisible = () => {
    const bounds = getVisibleBounds();
    if(!bounds) {
      return;
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const target = controls.target as THREE.Vector3;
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

  const setViewAxis = (axis: 'x' | 'y' | 'z' | '-x' | '-y' | '-z') => {
    const target = controls.target as THREE.Vector3;
    const activeCamera = getActiveCamera();
    const distance = activeCamera.position.distanceTo(target);
    const dir = new THREE.Vector3();
    if(axis === 'x') dir.set(1, 0, 0);
    if(axis === '-x') dir.set(-1, 0, 0);
    if(axis === 'y') dir.set(0, 1, 0);
    if(axis === '-y') dir.set(0, -1, 0);
    if(axis === 'z') dir.set(0, 0, 1);
    if(axis === '-z') dir.set(0, 0, -1);
    activeCamera.position.copy(target.clone().add(dir.multiplyScalar(distance)));
    if(axis === 'z' || axis === '-z') {
      activeCamera.up.set(0, 1, 0);
    } else {
      activeCamera.up.set(0, 0, 1);
    }
    activeCamera.lookAt(target);
    controls.update();
    camera.updateCameraAfterMove();
  };

  const pickRotationCenter = (event: PointerEvent) => {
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

  const setRotationCenter = (point: THREE.Vector3) => {
    const target = controls.target as THREE.Vector3;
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
