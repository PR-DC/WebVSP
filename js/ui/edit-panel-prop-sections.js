/**
 * @file WebVSP edit panel prop sections module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/** @typedef {import('../types.js').AirfoilType} AirfoilType */

/** @typedef {import('../types.js').PropSection} PropSection */

/** @typedef {import('../types.js').PropSectionState} PropSectionState */
import { emitHistoryCommit, emitHistorySchedule } from '../history.js';
import { parseAirfoilFile, parseFuseFile } from '../geometry/geometry-airfoils.js';
import { allocatePropSectionId, cloneAirfoilParams } from '../geometry/geometry-defaults.js';
import { bindRangePair, clampIndexForState, getActiveItem, setRangePairValue } from '../helpers.js';
import {
  ensureCstCoeffs,
  renderCstCoeffList,
  syncWedgeSymmetryInputs,
  applySixSeriesSelection,
  parseSixSeriesSelection,
  updateAirfoilFieldsVisibility
} from './edit-panel-airfoil-helpers.js';
import { createEditCurveUi } from './cross-section-edit-curve-ui.js';
import { updateActiveSectionHighlight } from './edit-panel-section-helpers.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} PropDesignUi
 * @property {(geomId: string | null) => void} applyPropInputs
 */

/**
 * Edits local blade station profiles and transforms.
 */
class WEBVSP_EDIT_PANEL_PROP_SECTIONS {

  /**
   * Returns the active propeller section.
   * @param {PropSectionState} stateRef
   * @returns {PropSection}
   */
  static getActivePropSection(stateRef) {
    return getActiveItem(stateRef);
  }

  /**
   * Binds the propeller sections controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @param {PropDesignUi} designUi
   * @returns {object}
   */
  static createEditPanelPropSections(
    state,
    geometry,
    scene,
    designUi
  ) {
    const airfoilVisibilityConfig = {
      groupSelector: '.prop-airfoil-fields',
      camberLabelId: 'propsec-airfoil-camber-label',
      cliLabelId: 'propsec-airfoil-cli-label',
      camberRangeId: 'propsec-airfoil-camber-range',
      camberInputId: 'propsec-airfoil-camber',
      camberLocInputId: 'propsec-airfoil-camber-loc',
      sharpTeId: 'propsec-airfoil-sharp-te'
    };

    const isPropSectionTabActive = () => {
      const tab = document.body.dataset.activeEditorTab;
      return (tab === 'xsec' || tab === 'modify') && document.body.dataset.editorOpen !== 'false';
    };

    /**
     * @param {boolean} enabled
     */
    const updateSectionHighlight = (enabled) => {
      updateActiveSectionHighlight(
        state,
        (geomId) => geometry.getPropSectionState(geomId),
        (geomId, activeIndex, active) => scene.setSectionHighlight(geomId, activeIndex, active),
        enabled
      );
    };

    /**
     * @param {boolean} enabled
     */
    const updateSectionBoxHighlight = (enabled) => {
      updateActiveSectionHighlight(
        state,
        (geomId) => geometry.getPropSectionState(geomId),
        (geomId, activeIndex, active) => scene.setSectionBoxHighlight(geomId, activeIndex, active),
        enabled
      );
    };

    /**
     * @param {AirfoilType} type
     */
    const updateAirfoilVisibility = (type) => {
      updateAirfoilFieldsVisibility(type, airfoilVisibilityConfig);
    };

    const updateSectionMesh = () => {
      if(!state.activeGeometryId) {
        return;
      }
      geometry.updateGeometryMesh(state.activeGeometryId);
      designUi.applyPropInputs(state.activeGeometryId);
    };

    /**
     * @param {PropSection['airfoil']} airfoil
     */
    const renderCstControls = (airfoil) => {
      const { degreeUpper, degreeLower, upper, lower } = ensureCstCoeffs(airfoil);
      setRangePairValue('propsec-airfoil-cst-degree-upper-range', 'propsec-airfoil-cst-degree-upper', degreeUpper);
      setRangePairValue('propsec-airfoil-cst-degree-lower-range', 'propsec-airfoil-cst-degree-lower', degreeLower);
      renderCstCoeffList({
        container: document.getElementById('propsec-airfoil-cst-upper-list'),
        idPrefix: 'propsec-airfoil-cst-upper',
        labelPrefix: 'Au ',
        values: upper,
        onChange: (index, value) => {
          airfoil.cstUpper = airfoil.cstUpper ?? [];
          airfoil.cstUpper[index] = value;
          updateSectionMesh();
        }
      });
      renderCstCoeffList({
        container: document.getElementById('propsec-airfoil-cst-lower-list'),
        idPrefix: 'propsec-airfoil-cst-lower',
        labelPrefix: 'Ai ',
        values: lower,
        onChange: (index, value) => {
          airfoil.cstLower = airfoil.cstLower ?? [];
          airfoil.cstLower[index] = value;
          updateSectionMesh();
        }
      });
    };

    const getActiveAirfoil = () => {
      if(!state.activeGeometryId) {
        return null;
      }
      const sectionState = geometry.getPropSectionState(state.activeGeometryId);
      if(!sectionState) {
        return null;
      }
      return getActivePropSection(sectionState).airfoil;
    };

    const editCurveUi = createEditCurveUi({
      baseId: 'propsec-airfoil',
      getShape: getActiveAirfoil,
      onMeshUpdate: updateSectionMesh,
      onCommit: emitHistoryCommit,
      onSchedule: emitHistorySchedule,
      getWasmApi: () => state.wasmApi
    });

    /**
     * @param {PropSectionState} sectionState
     */
    const applyPropSectionInputs = (sectionState) => {
      const section = getActivePropSection(sectionState);
      const countEl = document.getElementById('propsec-count');
      if(countEl) {
        countEl.textContent = sectionState.sections.length.toString();
      }

      const indexRange = document.getElementById('propsec-index-range');
      const indexInput = document.getElementById('propsec-index');
      if(indexRange) {
        indexRange.max = sectionState.sections.length.toString();
        indexRange.value = (sectionState.activeIndex + 1).toString();
      }
      if(indexInput) {
        indexInput.max = sectionState.sections.length.toString();
        indexInput.value = (sectionState.activeIndex + 1).toString();
      }

      const nameInput = document.getElementById('propsec-name');
      if(nameInput) {
        nameInput.value = section.name;
      }

      const prev = sectionState.sections[sectionState.activeIndex - 1];
      const next = sectionState.sections[sectionState.activeIndex + 1];
      const minRadius = prev ? prev.radiusFrac : 0;
      const maxRadius = next ? next.radiusFrac : 1;
      const radiusRange = document.getElementById('propsec-radius-range');
      const radiusInput = document.getElementById('propsec-radius');
      if(radiusRange) {
        radiusRange.min = minRadius.toString();
        radiusRange.max = maxRadius.toString();
        radiusRange.value = section.radiusFrac.toString();
      }
      if(radiusInput) {
        radiusInput.min = minRadius.toString();
        radiusInput.max = maxRadius.toString();
        radiusInput.value = section.radiusFrac.toString();
      }

      setRangePairValue('propsec-utess-range', 'propsec-utess', section.sectUTess);

      setRangePairValue('propsec-delta-x-range', 'propsec-delta-x', section.transform.deltaX);
      setRangePairValue('propsec-delta-y-range', 'propsec-delta-y', section.transform.deltaY);
      setRangePairValue('propsec-theta-range', 'propsec-theta', section.transform.theta);
      setRangePairValue('propsec-scale-range', 'propsec-scale', section.transform.scale);
      setRangePairValue('propsec-shift-le-range', 'propsec-shift-le', section.transform.shiftLE);

      const airfoil = section.airfoil;
      const typeSelect = document.getElementById('propsec-airfoil-type');
      if(typeSelect) {
        typeSelect.value = airfoil.type;
      }
      updateAirfoilVisibility(airfoil.type);

      if(airfoil.type === 'cst_airfoil') {
        renderCstControls(airfoil);
      }

      setRangePairValue('propsec-airfoil-camber-range', 'propsec-airfoil-camber', airfoil.camber ?? 0);
      setRangePairValue('propsec-airfoil-camber-loc-range', 'propsec-airfoil-camber-loc', airfoil.camberLoc ?? 0.2);
      setRangePairValue('propsec-airfoil-super-n-range', 'propsec-airfoil-super-n', airfoil.superEllipseN ?? 2);
      setRangePairValue('propsec-airfoil-rr-radius-range', 'propsec-airfoil-rr-radius', airfoil.roundedRectRadius ?? 0.1);
      setRangePairValue('propsec-airfoil-thickness-range', 'propsec-airfoil-thickness', airfoil.thickness ?? 0.1);
      setRangePairValue('propsec-airfoil-thick-loc-range', 'propsec-airfoil-thick-loc', airfoil.thickLoc ?? 0.3);
      setRangePairValue('propsec-airfoil-le-radius-range', 'propsec-airfoil-le-radius', airfoil.leRadiusIndex ?? 6);
      const sixSeriesSelect = document.getElementById('propsec-airfoil-six-series');
      applySixSeriesSelection(sixSeriesSelect, airfoil.sixSeries, airfoil.sixSeriesVariant ?? 'standard');
      setRangePairValue('propsec-airfoil-six-series-a-range', 'propsec-airfoil-six-series-a', airfoil.sixSeriesA ?? 1);
      setRangePairValue('propsec-airfoil-wedge-camber-range', 'propsec-airfoil-wedge-camber', airfoil.wedgeZCamber ?? 0);
      setRangePairValue(
        'propsec-airfoil-wedge-thick-loc-low-range',
        'propsec-airfoil-wedge-thick-loc-low',
        airfoil.wedgeThickLocLow ?? 0.5
      );
      setRangePairValue('propsec-airfoil-wedge-flat-up-range', 'propsec-airfoil-wedge-flat-up', airfoil.wedgeFlatUp ?? 0);
      setRangePairValue(
        'propsec-airfoil-wedge-flat-low-range',
        'propsec-airfoil-wedge-flat-low',
        airfoil.wedgeFlatLow ?? 0
      );
      setRangePairValue('propsec-airfoil-vkt-epsilon-range', 'propsec-airfoil-vkt-epsilon', airfoil.vktEpsilon ?? 0.1);
      setRangePairValue('propsec-airfoil-vkt-kappa-range', 'propsec-airfoil-vkt-kappa', airfoil.vktKappa ?? 0.1);
      setRangePairValue('propsec-airfoil-vkt-tau-range', 'propsec-airfoil-vkt-tau', airfoil.vktTau ?? 10);
      setRangePairValue(
        'propsec-airfoil-gf-max-width-loc-range',
        'propsec-airfoil-gf-max-width-loc',
        airfoil.generalFuseMaxWidthLoc ?? 0
      );
      setRangePairValue(
        'propsec-airfoil-gf-corner-radius-range',
        'propsec-airfoil-gf-corner-radius',
        airfoil.generalFuseCornerRadius ?? 0
      );
      setRangePairValue(
        'propsec-airfoil-gf-top-tan-angle-range',
        'propsec-airfoil-gf-top-tan-angle',
        airfoil.generalFuseTopTanAngle ?? 90
      );
      setRangePairValue(
        'propsec-airfoil-gf-bottom-tan-angle-range',
        'propsec-airfoil-gf-bottom-tan-angle',
        airfoil.generalFuseBottomTanAngle ?? 90
      );
      setRangePairValue(
        'propsec-airfoil-gf-top-strength-range',
        'propsec-airfoil-gf-top-strength',
        airfoil.generalFuseTopStrength ?? 0.83
      );
      setRangePairValue(
        'propsec-airfoil-gf-bottom-strength-range',
        'propsec-airfoil-gf-bottom-strength',
        airfoil.generalFuseBottomStrength ?? 0.83
      );
      setRangePairValue(
        'propsec-airfoil-gf-upper-strength-range',
        'propsec-airfoil-gf-upper-strength',
        airfoil.generalFuseUpperStrength ?? 0.83
      );
      setRangePairValue(
        'propsec-airfoil-gf-lower-strength-range',
        'propsec-airfoil-gf-lower-strength',
        airfoil.generalFuseLowerStrength ?? 0.83
      );

      const sharpTe = document.getElementById('propsec-airfoil-sharp-te');
      if(sharpTe) {
        sharpTe.checked = airfoil.sharpTE ?? true;
      }
      const wedgeSymmetric = document.getElementById('propsec-airfoil-wedge-symmetric');
      if(wedgeSymmetric) {
        wedgeSymmetric.checked = airfoil.wedgeSymmetric ?? true;
        syncWedgeSymmetryInputs({
          baseId: 'propsec-airfoil',
          symmetric: wedgeSymmetric.checked,
          thickLoc: airfoil.thickLoc ?? 0.3,
          flatUp: airfoil.wedgeFlatUp ?? 0,
          thickLocLow: airfoil.wedgeThickLocLow ?? 0.5,
          flatLow: airfoil.wedgeFlatLow ?? 0
        });
      }

      const fileName = document.getElementById('propsec-airfoil-file-name');
      if(fileName) {
        fileName.textContent = airfoil.fileName ?? '-';
      }
      const fuseFileName = document.getElementById('propsec-airfoil-fuse-file-name');
      if(fuseFileName) {
        fuseFileName.textContent = airfoil.fileName ?? '-';
      }
      const cockpitSide = document.getElementById('propsec-airfoil-ac25-cockpit-side');
      if(cockpitSide) {
        cockpitSide.value = airfoil.cockpitSide === 'right' ? 'right' : 'left';
      }
      if(airfoil.type === 'edit_curve') {
        if(!airfoil.editCurveType) {
          airfoil.editCurveType = 'cedit';
        }
        editCurveUi.applyEditCurveInputs(airfoil);
      }

      updateSectionHighlight(isPropSectionTabActive());
      updateSectionBoxHighlight(isPropSectionTabActive());
    };

    const attachPropSectionHandlers = () => {
      const getActiveSectionState = () => {
        if(!state.activeGeometryId) {
          return null;
        }
        return geometry.getPropSectionState(state.activeGeometryId);
      };

      /**
       * @param {PropSectionState} stateRef
       * @param {number} index
       * @param {number} value
       */
      const clampRadius = (stateRef, index, value) => {
        const prev = stateRef.sections[index - 1];
        const next = stateRef.sections[index + 1];
        const min = prev ? prev.radiusFrac : 0;
        const max = next ? next.radiusFrac : 1;
        return Math.min(Math.max(value, min), max);
      };

      /**
       * @param {number} value
       */
      const clampIndexValue = (value) => {
        return clampIndexForState(getActiveSectionState(), value);
      };

      bindRangePair(
        'propsec-index-range',
        'propsec-index',
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          sectionState.activeIndex = value - 1;
          applyPropSectionInputs(sectionState);
          designUi.applyPropInputs(state.activeGeometryId);
        },
        { isInt: true, clamp: clampIndexValue }
      );

      const nameInput = document.getElementById('propsec-name');
      nameInput?.addEventListener('input', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.name = nameInput.value;
      });

      /**
       * @param {number} value
       */
      const clampRadiusValue = (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return value;
        }
        return clampRadius(sectionState, sectionState.activeIndex, value);
      };

      bindRangePair(
        'propsec-radius-range',
        'propsec-radius',
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          const section = getActivePropSection(sectionState);
          section.radiusFrac = value;
          applyPropSectionInputs(sectionState);
          updateSectionMesh();
        },
        { clamp: clampRadiusValue }
      );

      bindRangePair(
        'propsec-utess-range',
        'propsec-utess',
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          const section = getActivePropSection(sectionState);
          section.sectUTess = value;
          applyPropSectionInputs(sectionState);
          updateSectionMesh();
        },
        { isInt: true, clamp: (value) => Math.max(1, value) }
      );

      bindRangePair('propsec-delta-x-range', 'propsec-delta-x', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.transform.deltaX = value;
        updateSectionMesh();
      });
      bindRangePair('propsec-delta-y-range', 'propsec-delta-y', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.transform.deltaY = value;
        updateSectionMesh();
      });
      bindRangePair('propsec-theta-range', 'propsec-theta', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.transform.theta = value;
        updateSectionMesh();
      });
      bindRangePair(
        'propsec-scale-range',
        'propsec-scale',
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          const section = getActivePropSection(sectionState);
          section.transform.scale = value;
          updateSectionMesh();
        }
      );
      bindRangePair('propsec-shift-le-range', 'propsec-shift-le', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.transform.shiftLE = value;
        updateSectionMesh();
      });

      const typeSelect = document.getElementById('propsec-airfoil-type');
      typeSelect?.addEventListener('change', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        const prevType = section.airfoil.type;
        section.airfoil.type = typeSelect.value;
        if(section.airfoil.type === 'cst_airfoil') {
          renderCstControls(section.airfoil);
        }
        if(section.airfoil.type === 'edit_curve') {
          if(!section.airfoil.editCurveType) {
            section.airfoil.editCurveType = 'cedit';
          }
          editCurveUi.resetEditCurveFromSource(section.airfoil, prevType);
          editCurveUi.applyEditCurveInputs(section.airfoil);
        }
        updateAirfoilVisibility(section.airfoil.type);
        applyPropSectionInputs(sectionState);
        if(section.airfoil.type === 'edit_curve') {
          editCurveUi.resetView();
        }
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-camber-range', 'propsec-airfoil-camber', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.camber = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-camber-loc-range', 'propsec-airfoil-camber-loc', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.camberLoc = value;
        updateSectionMesh();
      });

      const sharpTe = document.getElementById('propsec-airfoil-sharp-te');
      sharpTe?.addEventListener('change', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.sharpTE = sharpTe.checked;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-super-n-range', 'propsec-airfoil-super-n', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.superEllipseN = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-rr-radius-range', 'propsec-airfoil-rr-radius', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.roundedRectRadius = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-thickness-range', 'propsec-airfoil-thickness', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.thickness = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-thick-loc-range', 'propsec-airfoil-thick-loc', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.thickLoc = value;
        if(section.airfoil.wedgeSymmetric) {
          section.airfoil.wedgeThickLocLow = value;
          syncWedgeSymmetryInputs({
            baseId: 'propsec-airfoil',
            symmetric: true,
            thickLoc: value,
            flatUp: section.airfoil.wedgeFlatUp ?? 0,
            thickLocLow: section.airfoil.wedgeThickLocLow ?? 0.5,
            flatLow: section.airfoil.wedgeFlatLow ?? 0
          });
        }
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-le-radius-range', 'propsec-airfoil-le-radius', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.leRadiusIndex = value;
        updateSectionMesh();
      });

      const propSixSeries = document.getElementById('propsec-airfoil-six-series');
      propSixSeries?.addEventListener('change', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        const parsed = parseSixSeriesSelection(propSixSeries.value);
        section.airfoil.sixSeries = parsed.series;
        section.airfoil.sixSeriesVariant = parsed.variant;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-six-series-a-range', 'propsec-airfoil-six-series-a', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.sixSeriesA = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-wedge-camber-range', 'propsec-airfoil-wedge-camber', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.wedgeZCamber = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-wedge-thick-loc-low-range', 'propsec-airfoil-wedge-thick-loc-low', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.wedgeThickLocLow = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-wedge-flat-up-range', 'propsec-airfoil-wedge-flat-up', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.wedgeFlatUp = value;
        if(section.airfoil.wedgeSymmetric) {
          section.airfoil.wedgeFlatLow = value;
          syncWedgeSymmetryInputs({
            baseId: 'propsec-airfoil',
            symmetric: true,
            thickLoc: section.airfoil.thickLoc ?? 0.3,
            flatUp: value,
            thickLocLow: section.airfoil.wedgeThickLocLow ?? 0.5,
            flatLow: section.airfoil.wedgeFlatLow ?? 0
          });
        }
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-wedge-flat-low-range', 'propsec-airfoil-wedge-flat-low', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.wedgeFlatLow = value;
        updateSectionMesh();
      });

      const wedgeSymmetric = document.getElementById('propsec-airfoil-wedge-symmetric');
      wedgeSymmetric?.addEventListener('change', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.wedgeSymmetric = wedgeSymmetric.checked;
        if(section.airfoil.wedgeSymmetric) {
          section.airfoil.wedgeThickLocLow = section.airfoil.thickLoc ?? 0.3;
          section.airfoil.wedgeFlatLow = section.airfoil.wedgeFlatUp ?? 0;
        }
        syncWedgeSymmetryInputs({
          baseId: 'propsec-airfoil',
          symmetric: section.airfoil.wedgeSymmetric ?? true,
          thickLoc: section.airfoil.thickLoc ?? 0.3,
          flatUp: section.airfoil.wedgeFlatUp ?? 0,
          thickLocLow: section.airfoil.wedgeThickLocLow ?? 0.5,
          flatLow: section.airfoil.wedgeFlatLow ?? 0
        });
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-vkt-epsilon-range', 'propsec-airfoil-vkt-epsilon', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.vktEpsilon = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-vkt-kappa-range', 'propsec-airfoil-vkt-kappa', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.vktKappa = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-vkt-tau-range', 'propsec-airfoil-vkt-tau', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.vktTau = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-max-width-loc-range', 'propsec-airfoil-gf-max-width-loc', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseMaxWidthLoc = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-corner-radius-range', 'propsec-airfoil-gf-corner-radius', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseCornerRadius = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-top-tan-angle-range', 'propsec-airfoil-gf-top-tan-angle', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseTopTanAngle = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-bottom-tan-angle-range', 'propsec-airfoil-gf-bottom-tan-angle', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseBottomTanAngle = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-top-strength-range', 'propsec-airfoil-gf-top-strength', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseTopStrength = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-bottom-strength-range', 'propsec-airfoil-gf-bottom-strength', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseBottomStrength = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-upper-strength-range', 'propsec-airfoil-gf-upper-strength', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseUpperStrength = value;
        updateSectionMesh();
      });

      bindRangePair('propsec-airfoil-gf-lower-strength-range', 'propsec-airfoil-gf-lower-strength', (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.generalFuseLowerStrength = value;
        updateSectionMesh();
      });

      const cstDegreeUpperRange = document.getElementById(
        'propsec-airfoil-cst-degree-upper-range'
      );
      const cstDegreeUpperInput = document.getElementById('propsec-airfoil-cst-degree-upper');
      bindRangePair(
        cstDegreeUpperRange,
        cstDegreeUpperInput,
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          const section = getActivePropSection(sectionState);
          section.airfoil.cstDegreeUpper = value;
          renderCstControls(section.airfoil);
          updateSectionMesh();
        },
        { isInt: true, clamp: (value) => Math.max(1, value) }
      );

      const cstDegreeLowerRange = document.getElementById(
        'propsec-airfoil-cst-degree-lower-range'
      );
      const cstDegreeLowerInput = document.getElementById('propsec-airfoil-cst-degree-lower');
      bindRangePair(
        cstDegreeLowerRange,
        cstDegreeLowerInput,
        (value) => {
          const sectionState = getActiveSectionState();
          if(!sectionState) {
            return;
          }
          const section = getActivePropSection(sectionState);
          section.airfoil.cstDegreeLower = value;
          renderCstControls(section.airfoil);
          updateSectionMesh();
        },
        { isInt: true, clamp: (value) => Math.max(1, value) }
      );

      const cockpitSide = document.getElementById('propsec-airfoil-ac25-cockpit-side');
      cockpitSide?.addEventListener('change', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        section.airfoil.cockpitSide = cockpitSide.value === 'right' ? 'right' : 'left';
        updateSectionMesh();
        emitHistoryCommit();
      });

      const fuseFileInput = document.getElementById('propsec-airfoil-fuse-file');
      fuseFileInput?.addEventListener('change', () => {
        const file = fuseFileInput.files?.[0];
        if(!file || !state.activeGeometryId) {
          return;
        }
        const geomId = state.activeGeometryId;
        const sectionState = geometry.getPropSectionState(geomId);
        if(!sectionState) {
          return;
        }
        const sectionIndex = sectionState.activeIndex;
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const rawPoints = parseFuseFile(text);
          const updatedState = geometry.getPropSectionState(geomId);
          if(!updatedState) {
            return;
          }
          const clampedIndex = Math.min(Math.max(sectionIndex, 0), updatedState.sections.length - 1);
          const section = updatedState.sections[clampedIndex];
          if(rawPoints.length >= 2) {
            let minX = rawPoints[0].x;
            let maxX = rawPoints[0].x;
            let minZ = rawPoints[0].z;
            let maxZ = rawPoints[0].z;
            for(const pt of rawPoints) {
              minX = Math.min(minX, pt.x);
              maxX = Math.max(maxX, pt.x);
              minZ = Math.min(minZ, pt.z);
              maxZ = Math.max(maxZ, pt.z);
            }
            const width = Math.max(1.0e-6, maxX - minX);
            const height = Math.max(1.0e-6, maxZ - minZ);
            const centerX = (minX + maxX) * 0.5;
            const centerZ = (minZ + maxZ) * 0.5;
            section.airfoil.filePoints = rawPoints.map((pt) => ({
              x: (pt.x - centerX) / width + 0.5,
              z: (pt.z - centerZ) / height
            }));
          } else {
            section.airfoil.filePoints = rawPoints;
          }
          section.airfoil.fileName = file.name;
          section.airfoil.type = 'file_fuse';
          if(typeSelect && updatedState.activeIndex === clampedIndex) {
            typeSelect.value = 'file_fuse';
          }
          if(updatedState.activeIndex === clampedIndex) {
            updateAirfoilVisibility('file_fuse');
          }
          const fileName = document.getElementById('propsec-airfoil-fuse-file-name');
          if(fileName) {
            fileName.textContent = file.name;
          }
          if(updatedState.activeIndex === clampedIndex) {
            applyPropSectionInputs(updatedState);
          }
          updateSectionHighlight(isPropSectionTabActive());
          updateSectionMesh();
          emitHistoryCommit();
        };
        reader.readAsText(file);
      });

      const fileInput = document.getElementById('propsec-airfoil-file');
      fileInput?.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if(!file || !state.activeGeometryId) {
          return;
        }
        const geomId = state.activeGeometryId;
        const sectionState = geometry.getPropSectionState(geomId);
        if(!sectionState) {
          return;
        }
        const sectionIndex = sectionState.activeIndex;
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const points = parseAirfoilFile(text);
          const updatedState = geometry.getPropSectionState(geomId);
          if(!updatedState) {
            return;
          }
          const clampedIndex = Math.min(Math.max(sectionIndex, 0), updatedState.sections.length - 1);
          const section = updatedState.sections[clampedIndex];
          section.airfoil.filePoints = points;
          section.airfoil.fileName = file.name;
          section.airfoil.type = 'af_file';
          if(typeSelect && updatedState.activeIndex === clampedIndex) {
            typeSelect.value = 'af_file';
          }
          if(updatedState.activeIndex === clampedIndex) {
            updateAirfoilVisibility('af_file');
          }
          const fileName = document.getElementById('propsec-airfoil-file-name');
          if(fileName) {
            fileName.textContent = file.name;
          }
          if(updatedState.activeIndex === clampedIndex) {
            applyPropSectionInputs(updatedState);
          }
          updateSectionHighlight(isPropSectionTabActive());
          updateSectionMesh();
          emitHistoryCommit();
        };
        reader.readAsText(file);
      });

      editCurveUi.attachEditCurveHandlers();

      /**
       * @param {PropSection} section
       * @returns {PropSection}
       */
      const cloneSection = (section) => ({
        ...section,
        id: section.id,
        airfoil: cloneAirfoilParams(section.airfoil),
        transform: { ...section.transform }
      });

      const insertBtn = document.getElementById('propsec-insert');
      insertBtn?.addEventListener('click', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        const next = sectionState.sections[sectionState.activeIndex + 1] ?? section;
        const insertRadius = section.radiusFrac + (next.radiusFrac - section.radiusFrac) * 0.5;
        const nextId = allocatePropSectionId().id;

        /**
         * @type {PropSection}
         */
        const inserted = {
          ...cloneSection(section),
          id: nextId,
          name: `Section ${sectionState.sections.length + 1}`,
          radiusFrac: insertRadius
        };
        sectionState.sections.splice(sectionState.activeIndex + 1, 0, inserted);
        sectionState.activeIndex += 1;
        applyPropSectionInputs(sectionState);
        updateSectionMesh();
        emitHistoryCommit();
      });

      const cutBtn = document.getElementById('propsec-cut');
      cutBtn?.addEventListener('click', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState || sectionState.sections.length <= 2) {
          return;
        }
        sectionState.sections.splice(sectionState.activeIndex, 1);
        sectionState.activeIndex = Math.max(0, sectionState.activeIndex - 1);
        applyPropSectionInputs(sectionState);
        updateSectionMesh();
        emitHistoryCommit();
      });

      const copyBtn = document.getElementById('propsec-copy');
      copyBtn?.addEventListener('click', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActivePropSection(sectionState);
        sectionState.clipboard = { ...cloneSection(section), id: allocatePropSectionId().id };
      });

      const pasteBtn = document.getElementById('propsec-paste');
      pasteBtn?.addEventListener('click', () => {
        const sectionState = getActiveSectionState();
        if(!sectionState || !sectionState.clipboard) {
          return;
        }
        const current = getActivePropSection(sectionState);
        const nextId = allocatePropSectionId().id;
        sectionState.sections[sectionState.activeIndex] = {
          ...cloneSection(sectionState.clipboard),
          id: nextId,
          name: current.name
        };
        applyPropSectionInputs(sectionState);
        updateSectionMesh();
        emitHistoryCommit();
      });

      document.addEventListener('editor-tab-change', (event) => {
        const tab = (event).detail;
        const isActive = tab === 'xsec' || tab === 'modify';
        updateSectionHighlight(isActive);
        updateSectionBoxHighlight(isActive);
      });

      document.addEventListener('editor-open-change', (event) => {
        const open = (event).detail;
        if(!open) {
          updateSectionHighlight(false);
          updateSectionBoxHighlight(false);
          return;
        }
        updateSectionHighlight(isPropSectionTabActive());
        updateSectionBoxHighlight(isPropSectionTabActive());
      });
    };

    return { applyPropSectionInputs, attachPropSectionHandlers };
  }
}

const { getActivePropSection } = WEBVSP_EDIT_PANEL_PROP_SECTIONS;

export const { createEditPanelPropSections } = WEBVSP_EDIT_PANEL_PROP_SECTIONS;
