/**
 * @file WebVSP geometry appearance module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { GeometryAppearance, GeometryMaterial } from '../types.js';
import { normalizeHex } from '../helpers.js';
import { DEFAULT_MATERIAL, cloneMaterial, normalizeMaterial } from './geometry-materials.js';

export const createDefaultAppearance = (): GeometryAppearance => ({
  wireColor: '#4f9dff',
  material: cloneMaterial(DEFAULT_MATERIAL)
});

export const cloneAppearance = (appearance: GeometryAppearance): GeometryAppearance => ({
  wireColor: appearance.wireColor,
  material: cloneMaterial(appearance.material)
});

export const normalizeAppearance = (incoming?: Partial<GeometryAppearance> | null): GeometryAppearance => {
  if(!incoming) {
    return createDefaultAppearance();
  }
  const material = normalizeMaterial(incoming.material as GeometryMaterial | null);
  return {
    wireColor: normalizeHex(incoming.wireColor, '#4f9dff'),
    material
  };
};
