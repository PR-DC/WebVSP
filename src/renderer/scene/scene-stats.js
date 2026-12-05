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
 * @property {() => THREE.Camera} getCamera
 * @property {() => Map<string, GeometryRender>} getRenderByNode
 */

/**
 * @param {SceneStatsOptions} options
 */
export const createSceneStats = (options) => {
  const { element, controls, getCamera, getRenderByNode } = options;
  const sceneStats = { triangles: 0, vertices: 0 };
  let lastUpdate = 0;

  /**
   * @param {THREE.Vector3} vec
   */
  const formatVec = (vec) => `${vec.x.toFixed(2)}, ${vec.y.toFixed(2)}, ${vec.z.toFixed(2)}`;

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
    element.textContent = [
      `${t('sceneStats.triangles')}: ${sceneStats.triangles}`,
      `${t('sceneStats.vertices')}: ${sceneStats.vertices}`,
      `${t('sceneStats.position')}: ${formatVec(camera.position)}`,
      `${t('sceneStats.target')}: ${formatVec(target)}`,
      `${t('sceneStats.rotation')}: ${formatRot(camera.rotation)}`
    ].join('\n');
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
};
