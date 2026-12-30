/**
 * @file Shared dimensions for the Primitive editor and project loader.
 * @license LGPL-3.0-or-later
 */

import {
  cloneBoxDesignDefaults,
  cloneSphereDesignDefaults,
  cloneCylinderDesignDefaults,
  cloneConeDesignDefaults,
  cloneDiskDesignDefaults,
  clonePlaneDesignDefaults,
  cloneEllipsoidDesignDefaults
} from './geometry-defaults.js';
import { positiveOr } from '../helpers.js';

/** @typedef {import('../types.js').WvspGeometryData} WvspGeometryData */

// Each shape keeps its own version 1 project key and automation type.
const factories = {
  box: cloneBoxDesignDefaults,
  sphere: cloneSphereDesignDefaults,
  cylinder: cloneCylinderDesignDefaults,
  cone: cloneConeDesignDefaults,
  disk: cloneDiskDesignDefaults,
  plane: clonePlaneDesignDefaults,
  ellipsoid: cloneEllipsoidDesignDefaults
};

/** @typedef {keyof typeof factories} PrimitiveShape */

/** @type {readonly PrimitiveShape[]} */
export const primitiveShapes = Object.freeze(Object.keys(factories));

/**
 * Converts primitive designs while preserving common component settings.
 */
class WEBVSP_GEOMETRY_PRIMITIVES {

  /**
   * Copy only dimensions belonging to the selected shape. Each dimension is
   * a positive length in model units, with no minimum editor increment.
   * @param {PrimitiveShape} shape Concrete geometry type.
   * @param {Record<string, number>} [incoming] Saved dimensions, when available.
   * @returns {Record<string, number>} Independent editable dimensions.
   */
  static createPrimitiveDesign(shape, incoming) {
    const design = factories[shape]();
    if(incoming) {
      for(const key of Object.keys(design)) {
        design[key] = positiveOr(incoming[key], design[key]);
      }
    }
    return design;
  }

  /**
   * Preserve local X length and Y/Z spans where the destination permits.
   * Round shapes use the Y span for their diameter. A disk has no axial
   * length, so use its diameter when giving it depth.
   * An XZ plane uses its height for the missing Y span when given depth.
   * @param {WvspGeometryData} entry Current component, updated in place.
   * @param {PrimitiveShape} shape Requested shape.
   * @returns {boolean} Whether the component changed.
   */
  static changePrimitiveShape(entry, shape) {
    const from = entry?.type;
    if(from === shape || !primitiveShapes.includes(from) || !primitiveShapes.includes(shape)) {
      return false;
    }
    const design = entry[from]?.design;
    if(!design) {
      return false;
    }
    const diameter = from === 'plane' ? design.height
      : design.diameter ?? design.breadth ?? 2 * (design.radius ?? design.bRadius);
    const length = design.length ?? design.width ?? design.height ?? (design.aRadius ? 2 * design.aRadius : diameter);
    const height = from === 'box' ? design.height : design.cRadius ? 2 * design.cRadius : diameter;
    const next = {
      box: { length, breadth: diameter, height },
      sphere: { radius: diameter / 2 },
      cylinder: { length, diameter },
      cone: { height: length, diameter },
      disk: { diameter },
      plane: { width: length, height },
      ellipsoid: { aRadius: length / 2, bRadius: diameter / 2, cRadius: height / 2 }
    };
    delete entry[from];
    // Switching between a sheet and a volume starts with the new shape's native construction.
    if(['plane', 'disk'].includes(shape) || ['plane', 'disk'].includes(from)) {
      delete entry.surfaceType;
      if(entry.massProps?.massSource === 'area') entry.massProps.massSource = 'density';
    }
    entry.type = shape;
    entry[shape] = { design: next[shape] };
    return true;
  }
}

export const { createPrimitiveDesign, changePrimitiveShape } = WEBVSP_GEOMETRY_PRIMITIVES;
