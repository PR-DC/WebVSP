/**
 * @file WebVSP geometry materials module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').ColorRgb} ColorRgb */

/** @typedef {import('../types.js').GeometryMaterial} GeometryMaterial */
import { clamp01 } from '../helpers.js';

const metals = new Set(['Brass', 'Bronze', 'Chrome', 'Copper', 'Gold', 'Silver', 'Aluminum', 'Shiny Gold']);

/**
 * Resolves material presets and validates stored surface colors.
 */
class WEBVSP_GEOMETRY_MATERIALS {

  /**
   * Resolves the physical surface shared by the material editor and render worker.
   * @param {Partial<GeometryMaterial>} [material] Existing preset or component surface.
   * @returns {{roughness:number,metalness:number,transmission:number,ior:number}} Render coefficients.
   */
  static physicalSurface(material = {}) {
    return {
      roughness: material.roughness ?? Math.max(0.12, Math.pow(2 / ((material.shininess ?? 32) + 2), 0.25)),
      metalness: material.metalness ?? (metals.has(material.name) ? 0.88 : 0),
      transmission: material.transmission ?? 0,
      ior: material.ior ?? 1.5
    };
  }

  /**
   * Keeps optional fields absent for unchanged older materials.
   * @param {Partial<GeometryMaterial>} material Stored values.
   * @returns {Partial<GeometryMaterial>} Valid physical overrides.
   */
  static overrides(material) {
    const result = {};
    for(const key of ['roughness', 'metalness', 'transmission', 'ior']) {
      if(!Number.isFinite(material[key])) continue;
      result[key] = key === 'ior' ? Math.min(2.333, Math.max(1, material[key])) : clamp01(material[key]);
    }
    return result;
  }

  /**
   * Constructs an RGB value from the supplied channels.
   * @param {number} r
   * @param {number} g
   * @param {number} b
   * @returns {ColorRgb}
   */
  static makeColor(r, g, b) {
    return { r, g, b };
  }

  /**
   * Finds the material preset.
   * @param {string} name
   * @returns {GeometryMaterial | null}
   */
  static findMaterialPreset(name) {
    return MATERIAL_DATABASE.find((material) => material.name === name) ?? null;
  }

  /**
   * Creates an independent copy of the material.
   * @param {GeometryMaterial} material
   * @returns {GeometryMaterial}
   */
  static cloneMaterial(material) {
    return {
      ...overrides(material),
      name: material.name,
      ambient: { ...material.ambient },
      diffuse: { ...material.diffuse },
      specular: { ...material.specular },
      emissive: { ...material.emissive },
      alpha: material.alpha,
      shininess: material.shininess
    };
  }

  /**
   * Normalizes the color.
   * @param {Partial<ColorRgb> | undefined} value
   * @param {ColorRgb} fallback
   * @returns {ColorRgb}
   */
  static normalizeColor(value, fallback) {
    return {
      r: typeof value?.r === 'number' ? clamp01(value.r) : fallback.r,
      g: typeof value?.g === 'number' ? clamp01(value.g) : fallback.g,
      b: typeof value?.b === 'number' ? clamp01(value.b) : fallback.b
    };
  }

  /**
   * Normalizes the material.
   * @param {Partial<GeometryMaterial> | null} [incoming]
   * @returns {GeometryMaterial}
   */
  static normalizeMaterial(incoming) {
    if(!incoming) {
      return cloneMaterial(DEFAULT_MATERIAL);
    }
    const fallback = DEFAULT_MATERIAL;
    return {
      ...overrides(incoming),
      name: typeof incoming.name === 'string' && incoming.name.length > 0 ? incoming.name : fallback.name,
      ambient: normalizeColor(incoming.ambient, fallback.ambient),
      diffuse: normalizeColor(incoming.diffuse, fallback.diffuse),
      specular: normalizeColor(incoming.specular, fallback.specular),
      emissive: normalizeColor(incoming.emissive, fallback.emissive),
      alpha: typeof incoming.alpha === 'number' ? clamp01(incoming.alpha) : fallback.alpha,
      shininess: typeof incoming.shininess === 'number' ? Math.max(0, incoming.shininess) : fallback.shininess
    };
  }
}

const { makeColor, normalizeColor, overrides } = WEBVSP_GEOMETRY_MATERIALS;

export const { physicalSurface, findMaterialPreset, cloneMaterial, normalizeMaterial } = WEBVSP_GEOMETRY_MATERIALS;

/**
 * @type {GeometryMaterial}
 */
export const DEFAULT_MATERIAL = {
  name: 'Default',
  ambient: makeColor(0.2, 0.2, 0.2),
  diffuse: makeColor(0.8, 0.8, 0.8),
  specular: makeColor(0.0, 0.0, 0.0),
  emissive: makeColor(0.0, 0.0, 0.0),
  alpha: 1.0,
  shininess: 128.0
};

/**
 * @type {GeometryMaterial[]}
 */
export const MATERIAL_DATABASE = [
  DEFAULT_MATERIAL,
  {
    name: 'Emerald',
    ambient: makeColor(0.0215, 0.1745, 0.0215),
    diffuse: makeColor(0.07568, 0.61424, 0.07568),
    specular: makeColor(0.633, 0.727811, 0.633),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 76.0
  },
  {
    name: 'Jade',
    ambient: makeColor(0.135, 0.2225, 0.1575),
    diffuse: makeColor(0.54, 0.89, 0.63),
    specular: makeColor(0.316, 0.316, 0.316),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 12.0
  },
  {
    name: 'Obsidian',
    ambient: makeColor(0.054, 0.05, 0.066),
    diffuse: makeColor(0.183, 0.17, 0.225),
    specular: makeColor(0.333, 0.329, 0.346),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 38.0
  },
  {
    name: 'Pearl',
    ambient: makeColor(0.25, 0.207, 0.207),
    diffuse: makeColor(1.0, 0.829, 0.829),
    specular: makeColor(0.297, 0.297, 0.297),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 11.0
  },
  {
    name: 'Ruby',
    ambient: makeColor(0.175, 0.01175, 0.01175),
    diffuse: makeColor(0.61424, 0.04136, 0.04136),
    specular: makeColor(0.727811, 0.626959, 0.626959),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 76.0
  },
  {
    name: 'Turquoise',
    ambient: makeColor(0.1, 0.18725, 0.1745),
    diffuse: makeColor(0.396, 0.74151, 0.69102),
    specular: makeColor(0.297254, 0.30829, 0.306678),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 12.0
  },
  {
    name: 'Brass',
    ambient: makeColor(0.33, 0.223, 0.0275),
    diffuse: makeColor(0.78, 0.57, 0.11),
    specular: makeColor(0.99, 0.94, 0.81),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 27.0
  },
  {
    name: 'Bronze',
    ambient: makeColor(0.2125, 0.1275, 0.054),
    diffuse: makeColor(0.714, 0.4284, 0.18144),
    specular: makeColor(0.393548, 0.271906, 0.166721),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 27.0
  },
  {
    name: 'Chrome',
    ambient: makeColor(0.25, 0.25, 0.25),
    diffuse: makeColor(0.4, 0.4, 0.4),
    specular: makeColor(0.77, 0.77, 0.77),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 77.0
  },
  {
    name: 'Copper',
    ambient: makeColor(0.19125, 0.0735, 0.0225),
    diffuse: makeColor(0.7038, 0.27048, 0.0828),
    specular: makeColor(0.256777, 0.137622, 0.086014),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 13.0
  },
  {
    name: 'Gold',
    ambient: makeColor(0.25, 0.2, 0.07),
    diffuse: makeColor(0.75, 0.61, 0.22),
    specular: makeColor(0.62, 0.55, 0.37),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 51.0
  },
  {
    name: 'Silver',
    ambient: makeColor(0.2, 0.2, 0.2),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.51, 0.51, 0.51),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 51.0
  },
  {
    name: 'Aluminum',
    ambient: makeColor(0.25, 0.25, 0.25),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.6, 0.6, 0.6),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 5.0
  },
  {
    name: 'Shiny Gold',
    ambient: makeColor(0.4, 0.2, 0.0),
    diffuse: makeColor(0.9, 0.5, 0.0),
    specular: makeColor(0.9, 0.9, 0.0),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 2.0
  },
  {
    name: 'Black Plastic',
    ambient: makeColor(0.0, 0.0, 0.0),
    diffuse: makeColor(0.01, 0.01, 0.01),
    specular: makeColor(0.5, 0.5, 0.5),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 32.0
  },
  {
    name: 'Cyan Plastic',
    ambient: makeColor(0.0, 0.1, 0.06),
    diffuse: makeColor(0.0, 0.51, 0.51),
    specular: makeColor(0.5, 0.5, 0.5),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 32.0
  },
  {
    name: 'Green Plastic',
    ambient: makeColor(0.0, 0.0, 0.0),
    diffuse: makeColor(0.1, 0.35, 0.1),
    specular: makeColor(0.45, 0.55, 0.45),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 32.0
  },
  {
    name: 'Red Plastic',
    ambient: makeColor(0.0, 0.0, 0.0),
    diffuse: makeColor(0.5, 0.0, 0.0),
    specular: makeColor(0.7, 0.6, 0.6),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 32.0
  },
  {
    name: 'Blue Plastic',
    ambient: makeColor(0.5, 0.5, 0.87),
    diffuse: makeColor(0.4, 0.4, 0.7),
    specular: makeColor(1.0, 1.0, 1.0),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 35.0
  },
  {
    name: 'Yellow Plastic',
    ambient: makeColor(0.3, 0.2, 0.0),
    diffuse: makeColor(0.6, 0.4, 0.1),
    specular: makeColor(0.55, 0.55, 0.35),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 30.0
  },
  {
    name: 'White',
    ambient: makeColor(0.9, 0.9, 0.9),
    diffuse: makeColor(0.8, 0.8, 0.8),
    specular: makeColor(0.8, 0.8, 0.8),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 40.0
  },
  {
    name: 'Black Rubber',
    ambient: makeColor(0.02, 0.02, 0.02),
    diffuse: makeColor(0.01, 0.01, 0.01),
    specular: makeColor(0.4, 0.4, 0.4),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Cyan Rubber',
    ambient: makeColor(0.0, 0.05, 0.05),
    diffuse: makeColor(0.4, 0.5, 0.5),
    specular: makeColor(0.04, 0.7, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Green Rubber',
    ambient: makeColor(0.0, 0.05, 0.0),
    diffuse: makeColor(0.4, 0.5, 0.4),
    specular: makeColor(0.04, 0.7, 0.04),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Red Rubber',
    ambient: makeColor(0.05, 0.0, 0.0),
    diffuse: makeColor(0.5, 0.4, 0.4),
    specular: makeColor(0.7, 0.04, 0.04),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Blue Rubber',
    ambient: makeColor(0.0, 0.0, 0.05),
    diffuse: makeColor(0.4, 0.4, 0.5),
    specular: makeColor(0.04, 0.04, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'White Rubber',
    ambient: makeColor(0.05, 0.05, 0.05),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.7, 0.7, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Yellow Rubber',
    ambient: makeColor(0.05, 0.05, 0.0),
    diffuse: makeColor(0.5, 0.5, 0.4),
    specular: makeColor(0.7, 0.7, 0.04),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Clear Glass',
    ambient: makeColor(0.04, 0.04, 0.04),
    diffuse: makeColor(0.96, 0.99, 1),
    specular: makeColor(1, 1, 1),
    emissive: makeColor(0, 0, 0),
    alpha: 1,
    shininess: 100,
    roughness: 0.04,
    metalness: 0,
    transmission: 1,
    ior: 1.5
  },
  {
    name: 'Glass Light',
    ambient: makeColor(0.2, 0.2, 0.2),
    diffuse: makeColor(0.1, 0.1, 0.1),
    specular: makeColor(0.7, 0.7, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 0.33,
    shininess: 5.0
  },
  {
    name: 'Glass Med',
    ambient: makeColor(0.2, 0.2, 0.2),
    diffuse: makeColor(0.1, 0.1, 0.1),
    specular: makeColor(0.7, 0.7, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 0.5,
    shininess: 5.0
  },
  {
    name: 'Glass Dark',
    ambient: makeColor(0.0, 0.0, 0.0),
    diffuse: makeColor(0.0, 0.0, 0.0),
    specular: makeColor(0.7, 0.7, 0.7),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 0.67,
    shininess: 5.0
  },
  {
    name: 'Glass Golden',
    ambient: makeColor(0.27, 0.28, 0.23),
    diffuse: makeColor(0.61, 0.41, 0.27),
    specular: makeColor(0.97, 0.64, 0.28),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 0.5,
    shininess: 10.0
  },
  {
    name: 'Blank',
    ambient: makeColor(0.0, 0.0, 0.0),
    diffuse: makeColor(0.0, 0.0, 0.0),
    specular: makeColor(0.0, 0.0, 0.0),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 0.0
  },
  {
    name: 'Red Default',
    ambient: makeColor(0.6, 0.0, 0.0),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.5, 0.5, 0.5),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Green Default',
    ambient: makeColor(0.0, 0.6, 0.0),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.5, 0.5, 0.5),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  },
  {
    name: 'Blue Default',
    ambient: makeColor(0.0, 0.0, 0.6),
    diffuse: makeColor(0.5, 0.5, 0.5),
    specular: makeColor(0.5, 0.5, 0.5),
    emissive: makeColor(0.0, 0.0, 0.0),
    alpha: 1.0,
    shininess: 10.0
  }
];
