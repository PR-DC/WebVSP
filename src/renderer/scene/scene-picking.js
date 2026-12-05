/**
 * @file WebVSP scene picking module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';
/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/**
 * @typedef {object} PickingOptions
 * @property {HTMLElement | null} viewport
 * @property {() => THREE.Camera} getCamera
 * @property {() => Map<string, GeometryRender>} getRenderByNode
 * @property {(nodeId: string, label?: string) => void} [onPickGeometry]
 */

/**
 * @param {PickingOptions} options
 */
export const createScenePicking = (options) => {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  /**
   * @param {PointerEvent} event
   */
  const pickNodeId = (event) => {
    if(!options.viewport) {
      return;
    }
    const rect = options.viewport.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    /**
     * @type {THREE.Mesh[]}
     */
    const meshes = [];
    options.getRenderByNode().forEach((render) => {
      meshes.push(render.mesh);
      render.symmetry.forEach((obj) => {
        if(obj instanceof THREE.Mesh) {
          meshes.push(obj);
        }
      });
    });
    raycaster.setFromCamera(pointer, options.getCamera());
    const hits = raycaster.intersectObjects(meshes, false);
    if(hits.length === 0) {
      return;
    }
    const hitMesh = hits[0].object;
    const hitId = hitMesh.userData.nodeId;
    if(!hitId) {
      return;
    }
    const render = options.getRenderByNode().get(hitId);
    const label = render?.mesh.userData.label;
    options.onPickGeometry?.(hitId, label);
  };

  return { pickNodeId };
};
