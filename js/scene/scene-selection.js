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
    const { renderByNode, outlinePassLight, edgeCompositePass } = options;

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
      const meshes = render ? collectSelectionMeshes(render) : [];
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

    return { updateOutlineSelection, updateOutlineSelectionById, setSelection };
  }
}

export const { createSceneSelection } = WEBVSP_SCENE_SELECTION;
