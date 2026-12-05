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
 * @param {VisibilityOptions} options
 */
export const createSceneVisibility = (options) => {
  const { renderByNode, getGridObject, getOriginObject } = options;
  const resolveGrid = () => (getGridObject ? getGridObject() : null);
  const resolveOrigin = () => (getOriginObject ? getOriginObject() : null);
  const getVisibleMeshes = () => {
    /**
     * @type {THREE.Mesh[]}
     */
    const meshes = [];
    renderByNode.forEach((render) => {
      if(render.mesh.visible) {
        meshes.push(render.mesh);
      }
      render.symmetry.forEach((obj) => {
        if(obj instanceof THREE.Mesh && obj.visible) {
          meshes.push(obj);
        }
      });
    });
    return meshes;
  };

  const getVisibleBounds = () => {
    const box = new THREE.Box3();
    /**
     * @param {THREE.Object3D} obj
     */
    const addBounds = (obj) => {
      obj.updateMatrixWorld(true);
      const objBox = new THREE.Box3().setFromObject(obj);
      if(objBox.isEmpty()) {
        return;
      }
      box.union(objBox);
    };
    const meshes = getVisibleMeshes();
    meshes.forEach(addBounds);
    const gridObject = resolveGrid();
    if(gridObject && gridObject.visible) {
      addBounds(gridObject);
    }
    const originObject = resolveOrigin();
    if(originObject && originObject.visible) {
      addBounds(originObject);
    }
    if(box.isEmpty()) {
      return null;
    }
    return box;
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
};
