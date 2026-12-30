/**
 * @file WebVSP scene selection module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').GeometryRender} GeometryRender */

/** @typedef {import('../types.js').ThemeName} ThemeName */

/**
 * @typedef {object} OutlinePassLike
 * @property {THREE.Object3D[]} selectedObjects
 * @property {boolean} enabled
 */

/**
 * @typedef {object} EdgeCompositePassLike
 * @property {Record<string, { value: any }>} uniforms
 */

/**
 * @typedef {object} SelectionOptions
 * @property {THREE.Scene} scene
 * @property {(id: string) => THREE.Matrix4 | null} constructionParent
 * @property {Map<string, GeometryRender>} renderByNode
 * @property {OutlinePassLike} outlinePassLight
 * @property {EdgeCompositePassLike} edgeCompositePass
 */

/**
 * Updates highlights for the selected node and its rendered copies.
 */
class WEBVSP_SCENE_SELECTION {

  /**
   * Synchronizes the visible selection with the active geometry node.
   * @param {SelectionOptions} options
   * @returns {object}
   */
  static createSceneSelection(options) {
    const { scene, renderByNode, outlinePassLight, edgeCompositePass, constructionParent } = options;
    const operands = new THREE.Group();
    operands.name = 'Boolean operands';
    const materials = [];
    let selection = null;
    let editing = null;

    /**
     * @type {Record<ThemeName, number>}
     */
    const edgeStrengthByTheme = {
      dark: 1.6,
      light: 1.2
    };

    /**
     * @param {boolean} hasSelection
     */
    const updateEdgeCompositeStrength = (hasSelection) => {
      const theme = document.body.dataset.theme === 'light' ? 'light' : 'dark';
      edgeCompositePass.uniforms.strength.value = hasSelection ? edgeStrengthByTheme[theme] : 0;
    };

    /**
     * @param {GeometryRender} render
     * @returns {THREE.Mesh[]}
     */
    const collectSelectionMeshes = (render) => {

      /**
       * @type {THREE.Mesh[]}
       */
      const meshes = [render.mesh, ...Array.from(render.parts?.values() ?? []).map((part) => part.mesh)];
      for(const obj of render.symmetry) {
        if(obj instanceof THREE.Mesh) {
          meshes.push(obj);
        }
      }
      return meshes;
    };

    /**
     * @param {GeometryRender | null} render
     */
    const updateOutlineSelection = (render) => {
      selection = render;
      const meshes = render && !operands.parent ? collectSelectionMeshes(render) : [];
      outlinePassLight.selectedObjects = meshes;
      outlinePassLight.enabled = meshes.length > 0;
      updateEdgeCompositeStrength(meshes.length > 0);
    };

    /**
     * @param {string | null} id
     */
    const updateOutlineSelectionById = (id) => {
      if(!id) {
        updateOutlineSelection(null);
        return;
      }
      const render = renderByNode.get(id) ?? null;
      updateOutlineSelection(render);
    };

    /**
     * @param {string | null} id
     */
    const setSelection = (id) => {
      updateOutlineSelectionById(id);
    };

    /**
     * Tint both operands, including all parts and symmetry copies. Only the
     * overlay owns these materials. Geometry remains shared with the model,
     * and preview meshes stay outside analysis, visibility and exports.
     * @param {{id: string, color: string}[] | null} [inputs=null] Null restores normal selection.
     * @param {string | null} [result=null] Edited result whose sources can be picked.
     */
    const setOperandHighlights = (inputs = null, result = null) => {
      operands.clear();
      for(const material of materials) material.dispose();
      materials.length = 0;
      editing = result;
      if(!inputs) {
        operands.removeFromParent();
        updateOutlineSelection(selection);
        return;
      }
      if(!operands.parent) scene.add(operands);
      updateOutlineSelection(selection);
      for(const { id, color } of inputs) {
        const render = renderByNode.get(id);
        const parent = constructionParent(id);
        if(!render || !parent) continue;
        const material = new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false, side: THREE.DoubleSide
        });
        material.forceSinglePass = true;
        materials.push(material);
        for(const source of collectSelectionMeshes(render)) {
          if(!source.geometry.getAttribute('position')?.count) continue;
          source.updateWorldMatrix(true, false);
          const mesh = new THREE.Mesh(source.geometry, material);
          mesh.userData.nodeId = id;
          mesh.matrixAutoUpdate = false;
          mesh.matrix.multiplyMatrices(parent, source.matrixWorld);
          mesh.renderOrder = 1;
          operands.add(mesh);
        }
      }
      operands.updateMatrixWorld(true);
    };

    /**
     * When editing a result, its normally hidden construction inputs take its
     * place for picking only. The original result stays visible until Apply.
     * @param {THREE.Mesh[]} meshes Visible model meshes.
     * @returns {THREE.Mesh[]} Candidates for the viewport ray.
     */
    const pickMeshes = (meshes) => {
      if(!editing) return meshes;
      return meshes.filter((mesh) => mesh.userData.nodeId !== editing)
        .concat(operands.children.filter((mesh) => renderByNode.get(mesh.userData.nodeId)?.booleanInput));
    };

    return {
      updateOutlineSelection, updateOutlineSelectionById, setSelection,
      setOperandHighlights, pickMeshes, hasOperands: () => Boolean(operands.parent)
    };
  }
}

export const { createSceneSelection } = WEBVSP_SCENE_SELECTION;
