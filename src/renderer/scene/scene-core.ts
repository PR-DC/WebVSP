/**
 * @file WebVSP scene core module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

type SceneCoreOptions = {
  viewport: HTMLElement | null;
};

export const createSceneCore = (options: SceneCoreOptions) => {
  THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
  const scene = new THREE.Scene();
  const perspectiveCamera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
  perspectiveCamera.up.set(0, 0, 1);
  perspectiveCamera.position.set(-8, -12, 6);
  const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  orthoCamera.up.set(0, 0, 1);
  orthoCamera.position.copy(perspectiveCamera.position);
  const defaultCameraPosition = perspectiveCamera.position.clone();
  const defaultCameraTarget = new THREE.Vector3(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setClearColor(0x0b1015, 1);
  renderer.autoClear = false;

  if(options.viewport) {
    options.viewport.appendChild(renderer.domElement);
  }

  const controls = new OrbitControls(perspectiveCamera, renderer.domElement) as OrbitControls & {
    minPolarAngle: number;
    maxPolarAngle: number;
  };
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  (controls.target as THREE.Vector3).copy(defaultCameraTarget);
  controls.screenSpacePanning = true;
  controls.minPolarAngle = 0.01;
  controls.maxPolarAngle = Math.PI - 0.01;
  controls.update();

  return {
    scene,
    renderer,
    perspectiveCamera,
    orthoCamera,
    defaultCameraPosition,
    defaultCameraTarget,
    controls
  };
};
