/**
 * @file Scene collection for the shared mass and inertia service.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

import { WEBVSP_MASS_PROPERTIES } from '../geometry/mass-properties.js';

/**
 * Collects physical mesh instances without scene helpers or cross-section caps.
 */
class WEBVSP_SCENE_MASS_PROPERTIES {

  /**
   * Resolves the analysis scope and updates transforms before integration.
   * @param {Map<string, import('../types.js').GeometryRender>} renderByNode Rendered components.
   * @param {import('../geometry/mass-properties.js').MassAnalysisOptions & {
   *   includeInputs?: boolean,
   *   components: Array<Omit<import('../geometry/mass-properties.js').PhysicalComponent, 'meshes'>>
   * }} options Component metadata, units, scope, scale and calibration.
   * @returns {object} Shared mass and inertia report.
   */
  static analyzeSceneMassProperties(renderByNode, options) {
    const requested = options.componentIds?.length ? new Set(options.componentIds) : null;
    const known = new Set(options.components.map(({ id }) => id));
    const unknown = requested ? [...requested].filter((id) => !known.has(id)) : [];
    if(unknown.length) {
      throw new Error('Unknown component ID(s): ' + unknown.join(', '));
    }
    const items = [];
    for(const metadata of options.components) {
      if(metadata.type === 'image' || (requested && !requested.has(metadata.id))) {
        continue;
      }
      const render = renderByNode.get(metadata.id);
      // Construction inputs remain editable even when the model report includes hidden components.
      if((render?.booleanInput && !options.includeInputs) || (!options.includeHidden && !render?.mesh.visible)) {
        continue;
      }
      const meshes = render ? [
        render.mesh,
        ...Array.from(render.parts?.values() ?? []).map((part) => part.mesh),
        ...render.symmetry.filter((object) => object instanceof THREE.Mesh && !object.isLineSegments2 && !object.isLine2)
      ].filter((mesh) => options.includeHidden || mesh.visible).map((mesh) => {
        mesh.updateWorldMatrix(true, false);
        return { geometry: mesh.geometry, matrix: mesh.matrixWorld };
      }) : [];
      items.push({ ...metadata, meshes });
    }
    return WEBVSP_MASS_PROPERTIES.analyze(items, options);
  }
}

export const { analyzeSceneMassProperties } = WEBVSP_SCENE_MASS_PROPERTIES;
