/**
 * @file WebVSP scene manager module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_SCENE } from './scene.js';
import { isEditableTarget } from '../helpers.js';
import type { WEBVSP_APP } from '../win-app.js';

export type SceneManagerOptions = {
  viewport: HTMLElement | null;
  statsEl: HTMLElement | null;
  onPickGeometry: (nodeId: string, label?: string) => void;
};

/**
 * Scene lifecycle and interaction controller owned by the application.
 */
export class WEBVSP_SCENE_MANAGER {

  readonly app: WEBVSP_APP;
  readonly scene: WEBVSP_SCENE;

  /**
   * Creates the render scene and binds viewport interactions.
   * @param app Owning global application.
   * @param options Scene elements and selection callback.
   */
  constructor(app: WEBVSP_APP, options: SceneManagerOptions) {
    this.app = app;
    const scene = new WEBVSP_SCENE(app, {
      viewport: options.viewport,
      statsEl: options.statsEl,
      onPickGeometry: options.onPickGeometry
    });
    this.scene = scene;
    let pointerDownPos: { x: number; y: number } | null = null;
    const resetViewBtn = document.getElementById('view-reset');
    resetViewBtn?.addEventListener('click', () => scene.resetView());
    let pendingRotationCenter = false;

    scene.renderer.domElement.addEventListener('pointerdown', (event) => {
      if(event.button !== 0) {
        return;
      }
      pointerDownPos = { x: event.clientX, y: event.clientY };
    });

    scene.renderer.domElement.addEventListener('pointerup', (event) => {
      if(!pointerDownPos) {
        return;
      }
      const dx = event.clientX - pointerDownPos.x;
      const dy = event.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if(Math.hypot(dx, dy) > 4) {
        return;
      }
      if(pendingRotationCenter) {
        pendingRotationCenter = false;
        const point = scene.pickRotationCenter(event);
        if(point) {
          scene.setRotationCenter(point);
        }
        return;
      }
      scene.pickNodeId(event);
    });

    document.addEventListener('keydown', (event) => {
      if(event.repeat) {
        return;
      }
      if(isEditableTarget(event.target)) {
        return;
      }
      switch(event.key) {
        case 'f':
        case 'F':
          scene.fitToVisible();
          break;
        case 'c':
        case 'C':
          scene.centerToVisible();
          break;
        case 'r':
        case 'R':
          pendingRotationCenter = true;
          break;
        case '1':
          scene.setViewAxis('x');
          break;
        case '2':
          scene.setViewAxis('y');
          break;
        case '3':
          scene.setViewAxis('z');
          break;
        case '4':
          scene.setViewAxis('-x');
          break;
        case '5':
          scene.setViewAxis('-y');
          break;
        case '6':
          scene.setViewAxis('-z');
          break;
        default:
          break;
      }
    });

    const resizeViewport = () => {
      scene.resize();
    };
    window.addEventListener('resize', resizeViewport);
    resizeViewport();

    const animate = () => {
      requestAnimationFrame(animate);
      scene.renderFrame();
    };

    void animate();
  }
}
