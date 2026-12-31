/**
 * @file WebVSP scene manager module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { WEBVSP_SCENE } from './scene.js';
import { isEditableTarget } from '../helpers.js';
import { createCrossSectionPanel } from '../ui/cross-section-panel.js';
import { WEBVSP_COG_PANEL } from '../ui/cog-panel.js';

/** @typedef {import('../win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * @typedef {object} SceneManagerOptions
 * @property {HTMLElement | null} viewport
 * @property {HTMLElement | null} statsEl
 * @property {(nodeId: string, label?: string) => void} onPickGeometry
 * @property {() => void} [onTransformGizmoOpen]
 */

/**
 * Scene lifecycle and interaction controller owned by the application.
 */
export class WEBVSP_SCENE_MANAGER {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Three.js scene facade and its camera, rendering, and picking operations.
   * @type {WEBVSP_SCENE}
   */
  scene;

  /**
   * Interactive center-of-gravity inspector.
   * @type {WEBVSP_COG_PANEL}
   */
  cogPanel;

  /**
   * Creates the render scene and binds viewport interactions.
   * @param {WEBVSP_APP} app Owning global application.
   * @param {SceneManagerOptions} options Scene elements and selection callback.
   */
  constructor(app, options) {
    this.app = app;
    const scene = new WEBVSP_SCENE(app, {
      viewport: options.viewport,
      statsEl: options.statsEl,
      onPickGeometry: options.onPickGeometry
    });
    this.scene = scene;
    createCrossSectionPanel(scene);
    this.cogPanel = new WEBVSP_COG_PANEL(app, scene);

    /**
     * @type {{ x: number; y: number } | null}
     */
    let pointerDownPos = null;

    /** @param {MouseEvent | KeyboardEvent} event */
    const fitView = (event) => {
      const selectedId = event.shiftKey ? app.state.activeGeometryId : null;
      scene.fitToVisible(selectedId ?? undefined);
    };
    document.getElementById('view-fit')?.addEventListener('click', fitView);
    const resetViewBtn = document.getElementById('view-reset');
    resetViewBtn?.addEventListener('click', () => scene.resetView());
    const transformGizmoToggle = document.getElementById('transform-gizmo-toggle');
    transformGizmoToggle?.addEventListener('click', () => {
      const enabled = !scene.isGeometryGizmoEnabled();
      scene.setGeometryGizmoEnabled(enabled);
      transformGizmoToggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      transformGizmoToggle.classList.toggle('active', enabled);
      if(enabled) {
        options.onTransformGizmoOpen?.();
      }
    });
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
      if(!scene.modules.renderView.active) scene.pickNodeId(event);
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
          fitView(event);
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
