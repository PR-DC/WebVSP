/**
 * @file WebVSP scene stats module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls} OrbitControls */

/** @typedef {import('../types.js').GeometryRender} GeometryRender */
import { t } from '../i18n.js';

/**
 * @typedef {object} SceneStatsOptions
 * @property {HTMLElement | null} element
 * @property {OrbitControls} controls
 * @property {() => number} getViewHeight World height at the orbit target.
 * @property {() => number | null} getGridSpacing Visible cell size in model units.
 * @property {() => THREE.Camera} getCamera
 * @property {() => Map<string, GeometryRender>} getRenderByNode
 */

/**
 * Summarizes visible geometry and the current view scale.
 */
class WEBVSP_SCENE_STATS {

  /**
   * Tracks the visible mesh counts and current grid spacing.
   * @param {SceneStatsOptions} options
   * @returns {object}
   */
  static createSceneStats(options) {
    const { element, controls, getCamera, getRenderByNode } = options;
    const sceneStats = { triangles: 0, vertices: 0 };
    let lastUpdate = 0;

    /**
     * Resolve offsets down to about a thousandth of the current view height.
     * @param {THREE.Vector3} vec Eye or orbit center in world units.
     * @param {number} decimals Decimal places needed at the current zoom.
     */
    const formatVec = (vec, decimals) => vec.toArray().map((value) => {
      if(decimals <= 2) {
        return value.toFixed(2).replace('-0.00', '0.00');
      }
      return Number(value.toFixed(Math.min(100, decimals)));
    }).join(', ');

    /**
     * @param {THREE.Euler} rot
     */
    const formatRot = (rot) =>
      `${THREE.MathUtils.radToDeg(rot.x).toFixed(1)}, ${THREE.MathUtils.radToDeg(rot.y).toFixed(
        1
      )}, ${THREE.MathUtils.radToDeg(rot.z).toFixed(1)}`;

    const updateText = () => {
      if(!element) {
        return;
      }
      const camera = getCamera();
      const target = controls.target;
      const spacing = options.getGridSpacing();
      const decimals = Math.ceil(3 - Math.log10(options.getViewHeight()));
      const lines = [
        `${t('sceneStats.triangles')}: ${sceneStats.triangles}`,
        `${t('sceneStats.vertices')}: ${sceneStats.vertices}`,
        `${t('sceneStats.position')}: ${formatVec(camera.position, decimals)}`,
        `${t('sceneStats.target')}: ${formatVec(target, decimals)}`,
        `${t('sceneStats.rotation')}: ${formatRot(camera.rotation)}`
      ];
      if(spacing !== null) {
        lines.push(t('sceneStats.gridSpacing') + ': ' + Number(spacing.toPrecision(2)));
      }
      element.textContent = lines.join('\n');
    };

    const updateMeshStats = () => {
      let triangles = 0;
      let vertices = 0;

      /**
       * @param {THREE.Mesh} mesh
       */
      const addMesh = (mesh) => {
        if(!mesh.visible) {
          return;
        }
        const geometry = mesh.geometry;
        const position = geometry.getAttribute('position');
        if(!position) {
          return;
        }
        vertices += position.count;
        if(geometry.index) {
          triangles += Math.floor(geometry.index.count / 3);
        } else {
          triangles += Math.floor(position.count / 3);
        }
      };
      getRenderByNode().forEach((render) => {
        addMesh(render.mesh);
        render.parts?.forEach((part) => addMesh(part.mesh));
        render.symmetry.forEach((obj) => {
          if(obj instanceof THREE.Mesh) {
            addMesh(obj);
          }
        });
      });
      sceneStats.triangles = triangles;
      sceneStats.vertices = vertices;
      updateText();
    };

    const tick = () => {
      if(!element) {
        return;
      }
      const now = performance.now();
      if(now - lastUpdate > 200) {
        updateText();
        lastUpdate = now;
      }
    };

    window.addEventListener('webvsp:language-change', () => {
      updateText();
    });

    return { updateMeshStats, tick, updateText };
  }
}

export const { createSceneStats } = WEBVSP_SCENE_STATS;
