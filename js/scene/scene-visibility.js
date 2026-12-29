/**
 * @file WebVSP scene visibility module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/**
 * @typedef {object} VisibilityOptions
 * @property {Map<string, GeometryRender>} renderByNode
 * @property {() => THREE.Object3D | null} [getGridObject]
 * @property {() => THREE.Object3D | null} [getOriginObject]
 */

/**
 * Resolves which scene objects participate in drawing and selection.
 */
class WEBVSP_SCENE_VISIBILITY {

  /**
   * Resolves the meshes to display for the current component visibility settings.
   * @param {VisibilityOptions} options
   * @returns {object}
   */
  static createSceneVisibility(options) {
    const { renderByNode, getGridObject, getOriginObject } = options;
    const resolveGrid = () => (getGridObject ? getGridObject() : null);
    const resolveOrigin = () => (getOriginObject ? getOriginObject() : null);
    const getVisibleMeshes = () => {

      /**
       * @type {THREE.Mesh[]}
       */
      const meshes = [];
      renderByNode.forEach((render) => {
        if(!render.mesh.geometry.getAttribute('position')?.count) {
          return;
        }
        if(render.mesh.visible) {
          meshes.push(render.mesh);
        }
        render.parts?.forEach((part) => {
          if(part.mesh.visible) {
            meshes.push(part.mesh);
          }
        });
        render.symmetry.forEach((obj) => {
          if(obj instanceof THREE.Mesh && obj.visible) {
            meshes.push(obj);
          }
        });
      });
      return meshes;
    };

    /**
     * Bounds of the visible model, independent of the camera-scaled grid.
     * @param {string} [id] Limit the bounds to a component and its symmetry copies.
     * @returns {THREE.Box3 | null} World bounds, or null for an empty selection.
     */
    const getVisibleBounds = (id) => {
      const box = new THREE.Box3();
      for(const mesh of getVisibleMeshes()) {
        if(!id || mesh.userData.nodeId === id) {
          box.expandByObject(mesh);
        }
      }
      return box.isEmpty() ? null : box;
    };

    /**
     * @param {boolean} visible
     */
    const setGridVisible = (visible) => {
      const gridObject = resolveGrid();
      if(gridObject) {
        gridObject.visible = visible;
      }
    };

    /**
     * @param {boolean} visible
     */
    const setOriginVisible = (visible) => {
      const originObject = resolveOrigin();
      if(originObject) {
        originObject.visible = visible;
      }
    };

    return { getVisibleMeshes, getVisibleBounds, setGridVisible, setOriginVisible };
  }
}

export const { createSceneVisibility } = WEBVSP_SCENE_VISIBILITY;
