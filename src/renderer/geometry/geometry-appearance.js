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
 * @returns {GeometryAppearance}
 */
export const createDefaultAppearance = () => ({
  wireColor: '#4f9dff',
  material: cloneMaterial(DEFAULT_MATERIAL)
});

/**
 * @param {GeometryAppearance} appearance
 * @returns {GeometryAppearance}
 */
export const cloneAppearance = (appearance) => ({
  wireColor: appearance.wireColor,
  material: cloneMaterial(appearance.material)
});

/**
 * @param {Partial<GeometryAppearance> | null} [incoming]
 * @returns {GeometryAppearance}
 */
export const normalizeAppearance = (incoming) => {
  if(!incoming) {
    return createDefaultAppearance();
  }
  const material = normalizeMaterial(incoming.material);
  return {
    wireColor: normalizeHex(incoming.wireColor, '#4f9dff'),
    material
  };
};
