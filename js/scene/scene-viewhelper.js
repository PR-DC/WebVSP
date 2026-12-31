/**
 * @file WebVSP scene viewhelper module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 * @version 0.1.0
 */

import * as THREE from 'three';
import { ViewHelper } from 'three/examples/jsm/helpers/ViewHelper.js';

/**
 * @typedef {object} ViewHelperOptions
 * @property {THREE.WebGLRenderer} renderer
 * @property {() => THREE.Camera} getCamera
 * @property {THREE.Vector3} target Live orbit center, in world units.
 */

/**
 * Maps the orientation widget to the active camera and signed view axes.
 */
class WEBVSP_SCENE_VIEWHELPER {

  /**
   * Creates the view helper controller for the active Three.js scene.
   * @param {ViewHelperOptions} options
   * @returns {object}
   */
  static createSceneViewHelper({ renderer, getCamera, target }) {
    let camera = getCamera();
    let viewHelper = new ViewHelper(camera, renderer.domElement);
    viewHelper.center = target;
    viewHelper.setLabels('X', 'Y', 'Z');
    let lastNegativeOpacity = 0.6;

    /**
     * @param {number} hex
     * @returns {THREE.CanvasTexture | null}
     */
    const makeViewHelperTexture = (hex) => {
      const canvas = document.createElement('canvas');
      const size = 64;
      const radius = 14;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if(!ctx) {
        return null;
      }
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = `#${hex.toString(16).padStart(6, '0')}`;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    };

    /**
     * @param {number} opacity
     */
    const setNegativeColors = (opacity) => {
      lastNegativeOpacity = opacity;

      /**
       * @type {Record<string, number>}
       */
      const negColors = {
        negX: 0xff4466,
        negY: 0x88ff44,
        negZ: 0x4488ff
      };
      viewHelper.children.forEach((child) => {
        const type = (child.userData).type;
        if(!type || !(type in negColors)) {
          return;
        }
        const sprite = child;
        const baseMaterial = sprite.material;
        const texture = makeViewHelperTexture(negColors[type]);
        if(!texture) {
          return;
        }
        const material = baseMaterial.clone();
        material.map = texture;
        material.opacity = opacity;
        sprite.material = material;
        baseMaterial.dispose();
      });
    };

    const setCamera = () => {
      const nextCamera = getCamera();
      if(camera === nextCamera) {
        return;
      }
      (viewHelper).dispose?.();
      camera = nextCamera;
      viewHelper = new ViewHelper(camera, renderer.domElement);
      viewHelper.center = target;
      viewHelper.setLabels('X', 'Y', 'Z');
      setNegativeColors(lastNegativeOpacity);
    };

    const viewHelperStartMsMax = 900;

    /** @type {number | null} */
    let viewHelperStartMs = null;

    /**
     * @param {number} delta
     * @returns {boolean}
     */
    const tick = (delta) => {
      if(viewHelper.animating) {
        viewHelper.update(delta);
        if(viewHelperStartMs !== null && performance.now() - viewHelperStartMs > viewHelperStartMsMax) {
          (viewHelper).animating = false;
          viewHelperStartMs = null;
        }
      } else {
        viewHelperStartMs = null;
      }
      return viewHelper.animating;
    };

    const render = () => {
      viewHelper.render(renderer);
    };

    const registerInteraction = (enabled) => {
      renderer.domElement.addEventListener('pointerup', (event) => {
        if(enabled() && viewHelper.handleClick(event)) {
          viewHelperStartMs = performance.now();
        }
      });
    };

    const stop = () => {
      viewHelper.animating = false;
      viewHelperStartMs = null;
    };

    return { setNegativeColors, setCamera, tick, render, registerInteraction, stop, isAnimating: () => viewHelper.animating };
  }
}

export const { createSceneViewHelper } = WEBVSP_SCENE_VIEWHELPER;
