/**
 * @file WebVSP scene visibility module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
import type { GeometryRender } from '../types.js';

type VisibilityOptions = {
  renderByNode: Map<string, GeometryRender>;
  getGridObject?: () => THREE.Object3D | null;
  getOriginObject?: () => THREE.Object3D | null;
};

export const createSceneVisibility = (options: VisibilityOptions) => {
  const { renderByNode, getGridObject, getOriginObject } = options;
  const resolveGrid = () => (getGridObject ? getGridObject() : null);
  const resolveOrigin = () => (getOriginObject ? getOriginObject() : null);
  const getVisibleMeshes = () => {
    const meshes: THREE.Mesh[] = [];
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
    const addBounds = (obj: THREE.Object3D) => {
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

  const setGridVisible = (visible: boolean) => {
    const gridObject = resolveGrid();
    if(gridObject) {
      gridObject.visible = visible;
    }
  };

  const setOriginVisible = (visible: boolean) => {
    const originObject = resolveOrigin();
    if(originObject) {
      originObject.visible = visible;
    }
  };

  return { getVisibleMeshes, getVisibleBounds, setGridVisible, setOriginVisible };
};
