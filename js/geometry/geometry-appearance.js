/**
 * @file WebVSP geometry appearance module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').GeometryMaterial} GeometryMaterial */
import { normalizeHex } from '../helpers.js';
import { DEFAULT_MATERIAL, cloneMaterial, normalizeMaterial } from './geometry-materials.js';

/**
 * Constructs and normalizes the stored appearance of individual components.
 */
class WEBVSP_GEOMETRY_APPEARANCE {

  /**
   * Creates the default appearance.
   * @returns {GeometryAppearance}
   */
  static createDefaultAppearance() {
    return {
      wireColor: '#4f9dff',
      material: cloneMaterial(DEFAULT_MATERIAL)
    };
  }

  /**
   * Creates an independent copy of the appearance.
   * @param {GeometryAppearance} appearance
   * @returns {GeometryAppearance}
   */
  static cloneAppearance(appearance) {
    return {
      wireColor: appearance.wireColor,
      material: cloneMaterial(appearance.material)
    };
  }

  /**
   * Normalizes the appearance.
   * @param {Partial<GeometryAppearance> | null} [incoming]
   * @returns {GeometryAppearance}
   */
  static normalizeAppearance(incoming) {
    if(!incoming) {
      return createDefaultAppearance();
    }
    const material = normalizeMaterial(incoming.material);
    return {
      wireColor: normalizeHex(incoming.wireColor, '#4f9dff'),
      material
    };
  }
}

export const { createDefaultAppearance, cloneAppearance, normalizeAppearance } = WEBVSP_GEOMETRY_APPEARANCE;
