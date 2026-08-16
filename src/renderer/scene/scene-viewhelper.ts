/**
 * @file WebVSP scene viewhelper module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import { ViewHelper } from 'three/examples/jsm/helpers/ViewHelper.js';

type ViewHelperOptions = {
  renderer: THREE.WebGLRenderer;
  getCamera: () => THREE.Camera;
};

export const createSceneViewHelper = ({ renderer, getCamera }: ViewHelperOptions) => {
  let viewHelper = new ViewHelper(getCamera(), renderer.domElement);
  viewHelper.setLabels('X', 'Y', 'Z');
  let lastNegativeOpacity = 0.6;

  const makeViewHelperTexture = (hex: number) => {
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

  const setNegativeColors = (opacity: number) => {
    lastNegativeOpacity = opacity;
    const negColors: Record<string, number> = {
      negX: 0xff4466,
      negY: 0x88ff44,
      negZ: 0x4488ff
    };
    viewHelper.children.forEach((child) => {
      const type = (child.userData as { type?: string }).type;
      if(!type || !(type in negColors)) {
        return;
      }
      const sprite = child as THREE.Sprite;
      const baseMaterial = sprite.material as THREE.SpriteMaterial;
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
    if((viewHelper as unknown as { camera?: THREE.Camera }).camera === nextCamera) {
      return;
    }
    (viewHelper as unknown as { dispose?: () => void }).dispose?.();
    viewHelper = new ViewHelper(nextCamera, renderer.domElement);
    viewHelper.setLabels('X', 'Y', 'Z');
    setNegativeColors(lastNegativeOpacity);
  };

  const viewHelperStartMsMax = 900;
  let viewHelperStartMs: number | null = null;

  const tick = (delta: number) => {
    if(viewHelper.animating) {
      viewHelper.update(delta);
      if(viewHelperStartMs !== null && performance.now() - viewHelperStartMs > viewHelperStartMsMax) {
        (viewHelper as unknown as { animating: boolean }).animating = false;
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

  const registerInteraction = () => {
    renderer.domElement.addEventListener('pointerup', (event) => {
      if(viewHelper.handleClick(event)) {
        viewHelperStartMs = performance.now();
      }
    });
  };

  return { setNegativeColors, setCamera, tick, render, registerInteraction, isAnimating: () => viewHelper.animating };
};
