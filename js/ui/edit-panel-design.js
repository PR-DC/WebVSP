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

/** @typedef {import('../types.js').RocketBodyDesignParams} RocketBodyDesignParams */

/** @typedef {import('./blade-curve-panel.js').CurvePanel} CurvePanel */
import { bindRangePair, clampNonNegative, clampRange, setRangePairValue } from '../helpers.js';
import { createCurvePanel } from './blade-curve-panel.js';
import { registerInputReset } from './input-context-menu.js';
import { t } from '../i18n.js';
import { primitiveShapes } from '../geometry/geometry-primitives.js';

/**
 * Routes design controls to the active component and its mesh update.
 */
class WEBVSP_EDIT_PANEL_DESIGN {

  /**
   * Binds the design controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {object}
   */
  static createEditPanelDesign(state, geometry) {

    /** @type {CurvePanel | null} */
    let rocketNoseEditor = null;

    /** @type {import('../types.js').Curve} */
    const rocketNoseCurve = {
      type: 'pchip',
      points: []
    };

    /**
     * @returns {RocketBodyDesignParams | null}
     */
    const getRocketNoseDesign = () => {
      const id = state.activeGeometryId;
      const entry = id ? geometry.getGeometryEntry(id) : null;
      return id && entry?.type === 'rocket-body' ? geometry.getRocketBodyDesignParams(id) : null;
    };

    /**
     * Synchronizes the shared curve-panel adapter from the saved rocket points.
     * @param {RocketBodyDesignParams} design Rocket design state.
     */
    const syncRocketNoseCurve = (design) => {
      rocketNoseCurve.type = design.customNoseCurveType ?? 'pchip';
      rocketNoseCurve.points = (design.customNosePoints ?? []).map((point) => ({
        r: point.x,
        value: point.radius
      }));
    };

    const ensureRocketNoseEditor = () => {
      if(rocketNoseEditor) {
        return rocketNoseEditor;
      }
      rocketNoseEditor = createCurvePanel({
        editorContainer: document.getElementById('rocket-nose-editor'),
        getCurve: () => {
          const design = getRocketNoseDesign();
          return design?.noseProfile === 'custom' ? rocketNoseCurve : null;
        },
        getTypeSelect: () => document.getElementById('rocket-nose-curve-type'),
        onCommit: () => {
          const id = state.activeGeometryId;
          const design = getRocketNoseDesign();
          if(!id || !design) {
            return;
          }
          design.customNoseCurveType = rocketNoseCurve.type;
          design.customNosePoints = rocketNoseCurve.points.map((point) => ({
            x: clampRange(point.r, 0, 1),
            radius: clampRange(point.value, 0, 1)
          }));
          design.noseProfile = 'custom';
          geometry.applyRocketBodyNoseProfile(id, 'custom', design.noseLengthFrac);
          geometry.updateGeometryMesh(id);
        },
        labels: { radius: t('field.rocketStationX'), value: t('field.radius') },
        showPointIcons: true,
        showCeditControlPoints: true,
        xRange: [0, 1],
        allowAdd: true,
        allowRemove: true,
        maintainAspect: false,
        fixedEndpoints: true,
        getWasmApi: () => state.wasmApi
      });
      return rocketNoseEditor;
    };

    /**
     * @param {GeometryType | null} type
     */
    const setGroupVisibility = (type) => {
      const primitive = primitiveShapes.includes(type);
      if(primitive) {
        document.getElementById('design-primitive-shape').value = type;
      }
      const groups = Array.from(document.querySelectorAll('.design-group'));
      groups.forEach((group) => {
        group.classList.toggle('active', group.dataset.design === type || (primitive && group.dataset.design === 'primitive'));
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
     * @property {(geomId: string, design: any) => void} [afterChange]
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
              design.length = value;
            }
          }
        ],
        applyExtras: (design) => {
          const surfaceTypeInput = document.getElementById('fuselage-surface-type');
          if(surfaceTypeInput) {
            surfaceTypeInput.value = design.surfaceType ?? 'open';
          }
          const wallThicknessEnabled = design.surfaceType === 'thin';
          for(const inputId of ['xsec-wall-thickness-range', 'xsec-wall-thickness']) {
            const input = document.getElementById(inputId);
            if(input) {
              input.disabled = !wallThicknessEnabled;
            }
          }
        },
        bindExtras: (apply) => {
          const surfaceTypeInput = document.getElementById('fuselage-surface-type');
          const applySurfaceType = (value) => {
            apply((design) => {
              design.surfaceType = ['solid', 'thin'].includes(value) ? value : 'open';
            });
          };
          surfaceTypeInput?.addEventListener('change', () => applySurfaceType(surfaceTypeInput.value));
          registerInputReset(['fuselage-surface-type'], () => applySurfaceType('open'));
        }
      },
      'rocket-body': {
        type: 'rocket-body',
        getParams: (geomId) => geometry.getRocketBodyDesignParams(geomId),
        fields: [
          {
            rangeId: 'rocket-design-length-range',
            inputId: 'rocket-design-length',
            getValue: (design) => design.length,
            setValue: (design, value) => {
              design.length = value;
            }
          },
          {
            rangeId: 'rocket-nose-length-range',
            inputId: 'rocket-nose-length',
            getValue: (design) => design.noseLengthFrac,
            setValue: (design, value) => {
              design.noseLengthFrac = clampRange(value, 0.02, 0.9);
            },
            clamp: (value) => clampRange(value, 0.02, 0.9)
          },
          {
            rangeId: 'rocket-nose-u-range',
            inputId: 'rocket-nose-u',
            getValue: (design) => design.noseU,
            setValue: (design, value) => {
              design.noseU = Math.round(clampRange(value, 1, 80));
            },
            clamp: (value) => Math.round(clampRange(value, 1, 80))
          },
          {
            rangeId: 'rocket-nose-shape-parameter-range',
            inputId: 'rocket-nose-shape-parameter',
            getValue: (design) => design.parabolicK,
            setValue: (design, value) => {
              design.parabolicK = clampRange(value, 0, 1);
            },
            clamp: (value) => clampRange(value, 0, 1)
          },
          {
            rangeId: 'rocket-nose-power-range',
            inputId: 'rocket-nose-power',
            getValue: (design) => design.powerExponent,
            setValue: (design, value) => {
              design.powerExponent = Math.max(value, 0.05);
            },
            clamp: (value) => Math.max(value, 0.05)
          }
        ],
        afterChange: (geomId, design) => {
          geometry.applyRocketBodyNoseProfile(geomId, design.noseProfile, design.noseLengthFrac);
        },
        applyExtras: (design) => {
          const profile = document.getElementById('rocket-nose-profile');
          const lengthRow = document.getElementById('rocket-nose-length-row');
          const parabolicRow = document.getElementById('rocket-nose-shape-parameter-row');
          const powerRow = document.getElementById('rocket-nose-power-row');
          const customRow = document.getElementById('rocket-nose-custom-row');
          const setVisible = (element, visible) => {
            if(!element) {
              return;
            }
            element.hidden = !visible;
            element.classList.toggle('is-hidden', !visible);
            element.setAttribute('aria-hidden', String(!visible));
          };
          if(profile) {
            profile.value = design.noseProfile;
          }
          const blend = document.getElementById('rocket-blend-mode');
          if(blend) blend.value = design.blendMode ?? 'linear';
          setVisible(lengthRow, design.noseProfile !== 'none');
          setVisible(parabolicRow, design.noseProfile === 'parabolic');
          setVisible(powerRow, design.noseProfile === 'power');
          setVisible(customRow, design.noseProfile === 'custom');
          if(design.noseProfile === 'custom') {
            const curveType = document.getElementById('rocket-nose-curve-type');
            if(curveType) {
              curveType.value = design.customNoseCurveType ?? 'pchip';
            }
            const editorUi = ensureRocketNoseEditor();
            syncRocketNoseCurve(design);
            editorUi.render({ preserveView: true });
          }
        },
        bindExtras: (apply) => {
          const profile = document.getElementById('rocket-nose-profile');
          profile?.addEventListener('change', () => {
            apply((design) => {
              design.noseProfile = profile.value;
            });
          });
          const blend = document.getElementById('rocket-blend-mode');
          blend?.addEventListener('change', () => {
            apply((design) => {
              design.blendMode = blend.value;
            });
          });
          registerInputReset(['rocket-blend-mode'], () => {
            apply((design) => {
              design.blendMode = 'linear';
            });
          });
          registerInputReset(['rocket-nose-profile'], () => {
            apply((design) => {
              design.noseProfile = 'conical';
            });
          });
          const curveType = document.getElementById('rocket-nose-curve-type');
          curveType?.addEventListener('change', () => {
            ensureRocketNoseEditor()?.setCurveType(curveType.value);
          });
          registerInputReset(['rocket-nose-curve-type'], () => {
            const design = getRocketNoseDesign();
            if(!design) {
              return;
            }
            design.customNoseCurveType = 'pchip';
            syncRocketNoseCurve(design);
            ensureRocketNoseEditor()?.render({ preserveView: true });
            geometry.updateGeometryMesh(state.activeGeometryId);
          });
        }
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
              design.length = value;
            }
          },
          {
            rangeId: 'design-box-breadth-range',
            inputId: 'design-box-breadth',
            getValue: (design) => design.breadth,
            setValue: (design, value) => {
              design.breadth = value;
            }
          },
          {
            rangeId: 'design-box-height-range',
            inputId: 'design-box-height',
            getValue: (design) => design.height,
            setValue: (design, value) => {
              design.height = value;
            }
          }
        ]
      },
      sphere: {
        type: 'sphere',
        getParams: (geomId) => geometry.getSphereDesignParams(geomId),
        fields: [
          {
            rangeId: 'design-sphere-radius-range',
            inputId: 'design-sphere-radius',
            getValue: (design) => design.radius,
            setValue: (design, value) => {
              design.radius = value;
            }
          }
        ]
      },
      cylinder: {
        type: 'cylinder',
        getParams: (geomId) => geometry.getCylinderDesignParams(geomId),
        fields: [
          {
            rangeId: 'design-cylinder-length-range',
            inputId: 'design-cylinder-length',
            getValue: (design) => design.length,
            setValue: (design, value) => {
              design.length = value;
            }
          },
          {
            rangeId: 'design-cylinder-diameter-range',
            inputId: 'design-cylinder-diameter',
            getValue: (design) => design.diameter,
            setValue: (design, value) => {
              design.diameter = value;
            }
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
              design.height = value;
            }
          },
          {
            rangeId: 'design-cone-diameter-range',
            inputId: 'design-cone-diameter',
            getValue: (design) => design.diameter,
            setValue: (design, value) => {
              design.diameter = value;
            }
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
              design.diameter = value;
            }
          }
        ]
      },
      plane: {
        type: 'plane',
        getParams: (geomId) => geometry.getPlaneDesignParams(geomId),
        fields: [
          {
            rangeId: 'design-plane-width-range',
            inputId: 'design-plane-width',
            getValue: (design) => design.width,
            setValue: (design, value) => {
              design.width = value;
            }
          },
          {
            rangeId: 'design-plane-height-range',
            inputId: 'design-plane-height',
            getValue: (design) => design.height,
            setValue: (design, value) => {
              design.height = value;
            }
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
              design.aRadius = value;
            }
          },
          {
            rangeId: 'design-ellipsoid-b-range',
            inputId: 'design-ellipsoid-b',
            getValue: (design) => design.bRadius,
            setValue: (design, value) => {
              design.bRadius = value;
            }
          },
          {
            rangeId: 'design-ellipsoid-c-range',
            inputId: 'design-ellipsoid-c',
            getValue: (design) => design.cRadius,
            setValue: (design, value) => {
              design.cRadius = value;
            }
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
              design.length = value;
            }
          },
          {
            rangeId: 'design-pod-fine-ratio-range',
            inputId: 'design-pod-fine-ratio',
            getValue: (design) => design.fineRatio,
            setValue: (design, value) => {
              design.fineRatio = Math.max(value, 1);
            },
            clamp: (value) => Math.max(value, 1)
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
              design.diameter = clampNonNegative(value);
            },
            clamp: clampNonNegative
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
              design.spine.width = value;
            }
          },
          {
            rangeId: 'duct-spine-height-range',
            inputId: 'duct-spine-height',
            getValue: (design) => design.spine.height,
            setValue: (design, value) => {
              design.spine.height = value;
            }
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
              design.airfoil.chord = value;
            }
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
        spec.afterChange?.(state.activeGeometryId, design);
        applyDesignInputs(state.activeGeometryId, spec.type);
        geometry.updateGeometryMesh(state.activeGeometryId);
      };

      const specs = Object.values(designSpecs).filter((spec) => !!spec);
      specs.forEach((spec) => {
        spec.fields.forEach((field) => {
          registerInputReset([field.rangeId, field.inputId], () => {
            const defaults = geometry.getDefaultDesignParams(spec.type);
            if(defaults) {
              applyDesignChange(spec, (design) => field.setValue(design, field.getValue(defaults)));
            }
          });
          /*
          const label = input?.closest('.slider-row')?.querySelector('.slider-label');
          if(label && !label.querySelector(`[data-reset-input="${field.inputId}"]`)) {
            const reset = document.createElement('button');
            reset.type = 'button';
            reset.className = 'input-reset-button';
            reset.dataset.resetInput = field.inputId;
            reset.dataset.i18nTitle = 'button.resetInput';
            reset.setAttribute('aria-label', 'Reset input to default');
            reset.title = 'Reset input to default';
            reset.textContent = '↺';
            reset.addEventListener('click', () => {
              const defaults = geometry.getDefaultDesignParams(spec.type);
              if(!defaults) {
                return;
              }
              applyDesignChange(spec, (design) => {
                field.setValue(design, field.getValue(defaults));
              });
            });
            label.appendChild(reset);
          } */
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
  }
}

export const { createEditPanelDesign } = WEBVSP_EDIT_PANEL_DESIGN;
