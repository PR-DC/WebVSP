/**
 * @file WebVSP scene core module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * @typedef {object} SceneCoreOptions
 * @property {HTMLElement | null} viewport
 */

/**
 * Initializes the shared Three.js renderer, cameras and scene graph.
 */
class WEBVSP_SCENE_CORE {

  /**
   * Initializes the renderer, scene graph and camera controls for the viewport.
   * @param {SceneCoreOptions} options
   * @returns {object}
   */
  static createSceneCore(options) {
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

    // The temporary cross-section cap is triangulated from mesh/plane
    // intersections, so hatching stays inside the actual cut boundary.
    const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setClearColor(0x0b1015, 1);
    renderer.autoClear = false;

    if(options.viewport) {
      options.viewport.appendChild(renderer.domElement);
    }

    const controls = new OrbitControls(perspectiveCamera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    (controls.target).copy(defaultCameraTarget);
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;
    controls.zoomSpeed = 3;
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
  }
}

export const { createSceneCore } = WEBVSP_SCENE_CORE;
