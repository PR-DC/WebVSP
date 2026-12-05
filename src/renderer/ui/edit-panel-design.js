/**
 * @file WebVSP edit panel design module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */
/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */
/** @typedef {import('../geometry/geometry-types.js').GeometryType} GeometryType */
import { bindRangePair, clampNonNegative, clampPositive, clampRange, setRangePairValue } from '../helpers.js';

/**
 * @param {AppState} state
 * @param {Geometry} geometry
 */
export const createEditPanelDesign = (state, geometry) => {
  /**
   * @param {GeometryType | null} type
   */
  const setGroupVisibility = (type) => {
    const groups = Array.from(document.querySelectorAll('.design-group'));
    groups.forEach((group) => {
      group.classList.toggle('active', group.dataset.design === type);
    });
  };

  /**
   * @typedef {object} DesignField
   * @property {string} rangeId
   * @property {string} inputId
   * @property {(design: any) => number} getValue
   * @property {(design: any, value: number) => void} setValue
   * @property {(value: number) => number} [clamp]
   */

  /**
   * @typedef {object} DesignSpec
   * @property {GeometryType} type
   * @property {(geomId: string) => any | null} getParams
   * @property {DesignField[]} fields
   * @property {(design: any) => void} [applyExtras]
   * @property {(apply: (update: (design: any) => void) => void) => void} [bindExtras]
   */

  /**
   * @type {Partial<Record<GeometryType, DesignSpec>>}
   */
  const designSpecs = {
    fuselage: {
      type: 'fuselage',
      getParams: (geomId) => geometry.getFuselageDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-length-range',
          inputId: 'design-length',
          getValue: (design) => design.length,
          setValue: (design, value) => {
            design.length = clampPositive(value);
          },
          clamp: clampPositive
        }
      ]
    },
    box: {
      type: 'box',
      getParams: (geomId) => geometry.getBoxDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-box-length-range',
          inputId: 'design-box-length',
          getValue: (design) => design.length,
          setValue: (design, value) => {
            design.length = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-box-breadth-range',
          inputId: 'design-box-breadth',
          getValue: (design) => design.breadth,
          setValue: (design, value) => {
            design.breadth = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-box-height-range',
          inputId: 'design-box-height',
          getValue: (design) => design.height,
          setValue: (design, value) => {
            design.height = clampPositive(value);
          },
          clamp: clampPositive
        }
      ]
    },
    cone: {
      type: 'cone',
      getParams: (geomId) => geometry.getConeDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-cone-height-range',
          inputId: 'design-cone-height',
          getValue: (design) => design.height,
          setValue: (design, value) => {
            design.height = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-cone-diameter-range',
          inputId: 'design-cone-diameter',
          getValue: (design) => design.diameter,
          setValue: (design, value) => {
            design.diameter = clampPositive(value);
          },
          clamp: clampPositive
        }
      ]
    },
    disk: {
      type: 'disk',
      getParams: (geomId) => geometry.getDiskDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-disk-diameter-range',
          inputId: 'design-disk-diameter',
          getValue: (design) => design.diameter,
          setValue: (design, value) => {
            design.diameter = clampPositive(value);
          },
          clamp: clampPositive
        }
      ]
    },
    ellipsoid: {
      type: 'ellipsoid',
      getParams: (geomId) => geometry.getEllipsoidDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-ellipsoid-a-range',
          inputId: 'design-ellipsoid-a',
          getValue: (design) => design.aRadius,
          setValue: (design, value) => {
            design.aRadius = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-ellipsoid-b-range',
          inputId: 'design-ellipsoid-b',
          getValue: (design) => design.bRadius,
          setValue: (design, value) => {
            design.bRadius = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-ellipsoid-c-range',
          inputId: 'design-ellipsoid-c',
          getValue: (design) => design.cRadius,
          setValue: (design, value) => {
            design.cRadius = clampPositive(value);
          },
          clamp: clampPositive
        }
      ]
    },
    pod: {
      type: 'pod',
      getParams: (geomId) => geometry.getPodDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-pod-length-range',
          inputId: 'design-pod-length',
          getValue: (design) => design.length,
          setValue: (design, value) => {
            design.length = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-pod-fine-ratio-range',
          inputId: 'design-pod-fine-ratio',
          getValue: (design) => design.fineRatio,
          setValue: (design, value) => {
            design.fineRatio = clampPositive(value, 1);
          },
          clamp: (value) => clampPositive(value, 1)
        }
      ]
    },
    bor: {
      type: 'bor',
      getParams: (geomId) => geometry.getBorDesignParams(geomId),
      fields: [
        {
          rangeId: 'design-bor-diameter-range',
          inputId: 'design-bor-diameter',
          getValue: (design) => design.diameter,
          setValue: (design, value) => {
            design.diameter = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'design-bor-angle-range',
          inputId: 'design-bor-angle',
          getValue: (design) => design.angle,
          setValue: (design, value) => {
            design.angle = clampRange(value, -180, 180);
          },
          clamp: (value) => clampRange(value, -180, 180)
        }
      ]
    },
    duct: {
      type: 'duct',
      getParams: (geomId) => geometry.getDuctDesignParams(geomId),
      fields: [
        {
          rangeId: 'duct-spine-width-range',
          inputId: 'duct-spine-width',
          getValue: (design) => design.spine.width,
          setValue: (design, value) => {
            design.spine.width = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'duct-spine-height-range',
          inputId: 'duct-spine-height',
          getValue: (design) => design.spine.height,
          setValue: (design, value) => {
            design.spine.height = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'duct-spine-shape-range',
          inputId: 'duct-spine-shape',
          getValue: (design) => design.spine.shape,
          setValue: (design, value) => {
            design.spine.shape = clampRange(value, -1, 1);
          },
          clamp: (value) => clampRange(value, -1, 1)
        },
        {
          rangeId: 'duct-airfoil-chord-range',
          inputId: 'duct-airfoil-chord',
          getValue: (design) => design.airfoil.chord,
          setValue: (design, value) => {
            design.airfoil.chord = clampPositive(value);
          },
          clamp: clampPositive
        },
        {
          rangeId: 'duct-airfoil-thickness-range',
          inputId: 'duct-airfoil-thickness',
          getValue: (design) => design.airfoil.thickness,
          setValue: (design, value) => {
            design.airfoil.thickness = clampNonNegative(value);
          },
          clamp: clampNonNegative
        },
        {
          rangeId: 'duct-airfoil-camber-range',
          inputId: 'duct-airfoil-camber',
          getValue: (design) => design.airfoil.camber,
          setValue: (design, value) => {
            design.airfoil.camber = value;
          }
        },
        {
          rangeId: 'duct-airfoil-camber-loc-range',
          inputId: 'duct-airfoil-camber-loc',
          getValue: (design) => design.airfoil.camberLoc,
          setValue: (design, value) => {
            design.airfoil.camberLoc = value;
          }
        }
      ],
      applyExtras: (design) => {
        const invertInput = document.getElementById('duct-airfoil-invert');
        if(invertInput) {
          invertInput.checked = design.airfoil.invert;
        }
      },
      bindExtras: (apply) => {
        const invertInput = document.getElementById('duct-airfoil-invert');
        invertInput?.addEventListener('change', () => {
          apply((design) => {
            design.airfoil.invert = invertInput.checked;
          });
        });
      }
    }
  };

  /**
   * @param {string | null} geomId
   * @param {GeometryType | null} type
   */
  const applyDesignInputs = (geomId, type) => {
    setGroupVisibility(type);
    if(!geomId || !type) {
      return;
    }
    const spec = designSpecs[type];
    if(!spec) {
      return;
    }
    const design = spec.getParams(geomId);
    if(!design) {
      return;
    }
    spec.fields.forEach((field) => {
      setRangePairValue(field.rangeId, field.inputId, field.getValue(design));
    });
    spec.applyExtras?.(design);
  };

  const attachDesignHandlers = () => {
    /**
     * @param {DesignSpec} spec
     * @param {(design: any) => void} update
     */
    const applyDesignChange = (spec, update) => {
      if(!state.activeGeometryId) {
        return;
      }
      const entry = geometry.getGeometryEntry(state.activeGeometryId);
      if(!entry || entry.type !== spec.type) {
        return;
      }
      const design = spec.getParams(state.activeGeometryId);
      if(!design) {
        return;
      }
      update(design);
      applyDesignInputs(state.activeGeometryId, spec.type);
      geometry.updateGeometryMesh(state.activeGeometryId);
    };

    const specs = Object.values(designSpecs).filter((spec) => !!spec);
    specs.forEach((spec) => {
      spec.fields.forEach((field) => {
        bindRangePair(
          field.rangeId,
          field.inputId,
          (value) => {
            applyDesignChange(spec, (design) => {
              field.setValue(design, value);
            });
          },
          field.clamp ? { clamp: field.clamp } : undefined
        );
      });
      spec.bindExtras?.((update) => {
        applyDesignChange(spec, update);
      });
    });
  };

  return { applyDesignInputs, attachDesignHandlers };
};
