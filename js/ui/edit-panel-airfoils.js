/**
 * @file WebVSP edit panel airfoils module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/** @typedef {import('../types.js').AirfoilParams} AirfoilParams */

/** @typedef {import('../types.js').AirfoilType} AirfoilType */

/** @typedef {import('../types.js').AirfoilsState} AirfoilsState */

/** @typedef {import('../types.js').WingParams} WingParams */
import { emitHistoryCommit, emitHistorySchedule } from '../history.js';
import { parseAirfoilFile, parseFuseFile } from '../geometry/geometry-airfoils.js';
import { bindRangePair, setRangePairValue } from '../helpers.js';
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
import { updateActiveWingMesh } from './edit-panel-wing-helpers.js';
import { t } from '../i18n.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * Connects each profile family to its airfoil parameters and previews.
 */
class WEBVSP_EDIT_PANEL_AIRFOILS {

  /**
   * Binds the airfoils controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @returns {object}
   */
  static createEditPanelAirfoils(state, geometry, scene) {
    const isAirfoilTabActive = () =>
      document.body.dataset.activeEditorTab === 'airfoil' && document.body.dataset.editorOpen !== 'false';

    const airfoilVisibilityConfig = {
      groupSelector: '.airfoil-fields',
      camberLabelId: 'airfoil-camber-label',
      cliLabelId: 'airfoil-cli-label',
      camberRangeId: 'airfoil-camber-range',
      camberInputId: 'airfoil-camber',
      camberLocInputId: 'airfoil-camber-loc',
      sharpTeId: 'airfoil-sharp-te'
    };

    /**
     * @param {boolean} enabled
     */
    const updateSectionHighlight = (enabled) => {
      updateActiveSectionHighlight(
        state,
        (geomId) => geometry.getWingAirfoilsState(geomId),
        (geomId, activeIndex, active) => scene.setSectionHighlight(geomId, activeIndex, active),
        enabled
      );
    };

    /**
     * @param {AirfoilType} type
     */
    const updateAirfoilVisibility = (type) => {
      updateAirfoilFieldsVisibility(type, airfoilVisibilityConfig);
    };

    const updateAirfoilMesh = () => {
      updateActiveWingMesh(state, geometry);
    };

    const getActiveAirfoil = () => {
      if(!state.activeGeometryId) {
        return null;
      }
      const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
      if(!airfoilState) {
        return null;
      }
      return geometry.getActiveWingAirfoil(airfoilState);
    };

    const editCurveUi = createEditCurveUi({
      baseId: 'airfoil',
      getShape: getActiveAirfoil,
      onMeshUpdate: updateAirfoilMesh,
      onCommit: emitHistoryCommit,
      onSchedule: emitHistorySchedule,
      getWasmApi: () => state.wasmApi
    });

    /**
     * @param {AirfoilParams} params
     */
    const renderCstControls = (params) => {
      const { degreeUpper, degreeLower, upper, lower } = ensureCstCoeffs(params);
      setRangePairValue('airfoil-cst-degree-upper-range', 'airfoil-cst-degree-upper', degreeUpper);
      setRangePairValue('airfoil-cst-degree-lower-range', 'airfoil-cst-degree-lower', degreeLower);
      renderCstCoeffList({
        container: document.getElementById('airfoil-cst-upper-list'),
        idPrefix: 'airfoil-cst-upper',
        labelPrefix: 'Au ',
        values: upper,
        onChange: (index, value) => {
          params.cstUpper = params.cstUpper ?? [];
          params.cstUpper[index] = value;
          updateAirfoilMesh();
        }
      });
      renderCstCoeffList({
        container: document.getElementById('airfoil-cst-lower-list'),
        idPrefix: 'airfoil-cst-lower',
        labelPrefix: 'Ai ',
        values: lower,
        onChange: (index, value) => {
          params.cstLower = params.cstLower ?? [];
          params.cstLower[index] = value;
          updateAirfoilMesh();
        }
      });
    };

    /**
     * @param {number} count
     * @returns {string[]}
     */
    const getAirfoilLabels = (count) => {
      const rootLabel = t('airfoil.root');
      const endLabel = t('airfoil.end');
      const midLabel = t('airfoil.mid');
      const sectionLabel = t('field.section');
      if(count <= 2) {
        return [rootLabel, endLabel];
      }
      return Array.from({ length: count }, (_, index) => {
        if(index === 0) {
          return rootLabel;
        }
        if(index === count - 1) {
          return endLabel;
        }
        if(count === 3 && index === 1) {
          return midLabel;
        }
        return `${sectionLabel} ${index + 1}`;
      });
    };

    /**
     * @param {AirfoilsState} airfoilState
     */
    const updateAirfoilSelect = (airfoilState) => {
      const sectionSelect = document.getElementById('airfoil-section');
      if(!sectionSelect) {
        return;
      }
      const labels = getAirfoilLabels(airfoilState.sections.length);
      sectionSelect.innerHTML = '';
      labels.forEach((label, index) => {
        const option = document.createElement('option');
        option.value = index.toString();
        option.textContent = label;
        sectionSelect.appendChild(option);
      });
      sectionSelect.value = airfoilState.activeIndex.toString();
    };

    /**
     * @param {AirfoilParams} params
     */
    const applyAirfoilInputs = (params) => {
      const typeSelect = document.getElementById('airfoil-type');
      if(typeSelect) {
        typeSelect.value = params.type;
      }
      updateAirfoilVisibility(params.type);

      if(params.type === 'cst_airfoil') {
        renderCstControls(params);
      }

      setRangePairValue('airfoil-camber-range', 'airfoil-camber', params.camber ?? 0);
      setRangePairValue('airfoil-camber-loc-range', 'airfoil-camber-loc', params.camberLoc ?? 0.2);
      setRangePairValue('airfoil-thickness-range', 'airfoil-thickness', params.thickness ?? 0.1);
      setRangePairValue('airfoil-super-n-range', 'airfoil-super-n', params.superEllipseN ?? 2);
      setRangePairValue('airfoil-rr-radius-range', 'airfoil-rr-radius', params.roundedRectRadius ?? 0.1);
      setRangePairValue('airfoil-thick-loc-range', 'airfoil-thick-loc', params.thickLoc ?? 0.3);
      setRangePairValue('airfoil-le-radius-range', 'airfoil-le-radius', params.leRadiusIndex ?? 6);
      const sixSeriesSelect = document.getElementById('airfoil-six-series');
      applySixSeriesSelection(sixSeriesSelect, params.sixSeries, params.sixSeriesVariant ?? 'standard');
      setRangePairValue('airfoil-six-series-a-range', 'airfoil-six-series-a', params.sixSeriesA ?? 1);
      setRangePairValue('airfoil-wedge-camber-range', 'airfoil-wedge-camber', params.wedgeZCamber ?? 0);
      setRangePairValue(
        'airfoil-wedge-thick-loc-low-range',
        'airfoil-wedge-thick-loc-low',
        params.wedgeThickLocLow ?? 0.5
      );
      setRangePairValue('airfoil-wedge-flat-up-range', 'airfoil-wedge-flat-up', params.wedgeFlatUp ?? 0);
      setRangePairValue('airfoil-wedge-flat-low-range', 'airfoil-wedge-flat-low', params.wedgeFlatLow ?? 0);
      setRangePairValue('airfoil-vkt-epsilon-range', 'airfoil-vkt-epsilon', params.vktEpsilon ?? 0.1);
      setRangePairValue('airfoil-vkt-kappa-range', 'airfoil-vkt-kappa', params.vktKappa ?? 0.1);
      setRangePairValue('airfoil-vkt-tau-range', 'airfoil-vkt-tau', params.vktTau ?? 10);
      setRangePairValue('airfoil-gf-max-width-loc-range', 'airfoil-gf-max-width-loc', params.generalFuseMaxWidthLoc ?? 0);
      setRangePairValue(
        'airfoil-gf-corner-radius-range',
        'airfoil-gf-corner-radius',
        params.generalFuseCornerRadius ?? 0
      );
      setRangePairValue(
        'airfoil-gf-top-tan-angle-range',
        'airfoil-gf-top-tan-angle',
        params.generalFuseTopTanAngle ?? 90
      );
      setRangePairValue(
        'airfoil-gf-bottom-tan-angle-range',
        'airfoil-gf-bottom-tan-angle',
        params.generalFuseBottomTanAngle ?? 90
      );
      setRangePairValue(
        'airfoil-gf-top-strength-range',
        'airfoil-gf-top-strength',
        params.generalFuseTopStrength ?? 0.83
      );
      setRangePairValue(
        'airfoil-gf-bottom-strength-range',
        'airfoil-gf-bottom-strength',
        params.generalFuseBottomStrength ?? 0.83
      );
      setRangePairValue(
        'airfoil-gf-upper-strength-range',
        'airfoil-gf-upper-strength',
        params.generalFuseUpperStrength ?? 0.83
      );
      setRangePairValue(
        'airfoil-gf-lower-strength-range',
        'airfoil-gf-lower-strength',
        params.generalFuseLowerStrength ?? 0.83
      );

      const sharpTe = document.getElementById('airfoil-sharp-te');
      if(sharpTe) {
        sharpTe.checked = params.sharpTE ?? true;
      }
      const wedgeSymmetric = document.getElementById('airfoil-wedge-symmetric');
      if(wedgeSymmetric) {
        wedgeSymmetric.checked = params.wedgeSymmetric ?? true;
        syncWedgeSymmetryInputs({
          baseId: 'airfoil',
          symmetric: wedgeSymmetric.checked,
          thickLoc: params.thickLoc ?? 0.3,
          flatUp: params.wedgeFlatUp ?? 0,
          thickLocLow: params.wedgeThickLocLow ?? 0.5,
          flatLow: params.wedgeFlatLow ?? 0
        });
      }
      const fileName = document.getElementById('airfoil-file-name');
      if(fileName) {
        fileName.textContent = params.fileName ?? '-';
      }
      const fuseFileName = document.getElementById('airfoil-fuse-file-name');
      if(fuseFileName) {
        fuseFileName.textContent = params.fileName ?? '-';
      }
      const cockpitSide = document.getElementById('airfoil-ac25-cockpit-side');
      if(cockpitSide) {
        cockpitSide.value = params.cockpitSide === 'right' ? 'right' : 'left';
      }
      if(params.type === 'edit_curve') {
        if(!params.editCurveType) {
          params.editCurveType = 'cedit';
        }
        editCurveUi.applyEditCurveInputs(params);
      }
    };

    /**
     * @param {AirfoilsState} airfoilState
     */
    const applyAirfoilsInputs = (airfoilState) => {
      updateAirfoilSelect(airfoilState);
      applyAirfoilInputs(geometry.getActiveWingAirfoil(airfoilState));
      updateSectionHighlight(isAirfoilTabActive());
    };

    window.addEventListener('webvsp:language-change', () => {
      // The selector outlives the active wing. Relabel the existing options in place.
      const options = document.getElementById('airfoil-section').options;
      const labels = getAirfoilLabels(options.length);
      for(const option of options) option.textContent = labels[option.index];
    });

    const attachAirfoilHandlers = () => {
      const airfoilSelect = document.getElementById('airfoil-section');
      airfoilSelect?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        if(!airfoilState) {
          return;
        }
        const nextIndex = Number.parseInt(airfoilSelect.value, 10);
        airfoilState.activeIndex = Number.isNaN(nextIndex)
          ? 0
          : Math.min(Math.max(nextIndex, 0), airfoilState.sections.length - 1);
        applyAirfoilsInputs(airfoilState);
        updateSectionHighlight(isAirfoilTabActive());
      });

      const airfoilTypeSelect = document.getElementById('airfoil-type');
      airfoilTypeSelect?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        if(!airfoilState) {
          return;
        }
        const airfoil = geometry.getActiveWingAirfoil(airfoilState);
        const prevType = airfoil.type;
        airfoil.type = airfoilTypeSelect.value;
        if(airfoil.type === 'cst_airfoil') {
          renderCstControls(airfoil);
        }
        if(airfoil.type === 'edit_curve') {
          if(!airfoil.editCurveType) {
            airfoil.editCurveType = 'cedit';
          }
          editCurveUi.resetEditCurveFromSource(airfoil, prevType);
          editCurveUi.applyEditCurveInputs(airfoil);
        }
        updateAirfoilVisibility(airfoil.type);
        if(airfoil.type === 'edit_curve') {
          editCurveUi.resetView();
        }
        updateAirfoilMesh();
      });

      const sharpTe = document.getElementById('airfoil-sharp-te');

      /**
       * @typedef {'camber' | 'camberLoc' | 'thickness' | 'superEllipseN' | 'roundedRectRadius' | 'thickLoc' | 'leRadiusIndex' | 'sixSeries' | 'sixSeriesA' | 'wedgeZCamber' | 'wedgeThickLocLow' | 'wedgeFlatUp' | 'wedgeFlatLow' | 'vktEpsilon' | 'vktKappa' | 'vktTau' | 'generalFuseMaxWidthLoc' | 'generalFuseCornerRadius' | 'generalFuseTopTanAngle' | 'generalFuseBottomTanAngle' | 'generalFuseTopStrength' | 'generalFuseBottomStrength' | 'generalFuseUpperStrength' | 'generalFuseLowerStrength'} AirfoilNumericKey
       */

      /**
       * @typedef {'camber' | 'camberLoc' | 'thickness'} AirfoilPlanKey
       */

      /**
       * @type {Record<AirfoilPlanKey, true>}
       */
      const planKeys = {
        camber: true,
        camberLoc: true,
        thickness: true
      };

      /**
       * @param {AirfoilNumericKey} key
       * @param {number} value
       */
      const updateAirfoilParam = (key, value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        if(!airfoilState) {
          return;
        }
        const needsPlan = key in planKeys;
        const plan = needsPlan ? geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan : null;
        if(needsPlan && !plan) {
          return;
        }
        const airfoil = geometry.getActiveWingAirfoil(airfoilState);
        airfoil[key] = value;
        if(airfoil.wedgeSymmetric && (key === 'thickLoc' || key === 'wedgeFlatUp')) {
          if(key === 'thickLoc') {
            airfoil.wedgeThickLocLow = value;
          } else {
            airfoil.wedgeFlatLow = value;
          }
          syncWedgeSymmetryInputs({
            baseId: 'airfoil',
            symmetric: airfoil.wedgeSymmetric ?? true,
            thickLoc: airfoil.thickLoc ?? 0.3,
            flatUp: airfoil.wedgeFlatUp ?? 0,
            thickLocLow: airfoil.wedgeThickLocLow ?? 0.5,
            flatLow: airfoil.wedgeFlatLow ?? 0
          });
        }
        if(needsPlan && airfoilState.activeIndex === 0 && plan) {
          (plan)[key] = value;
        }
        updateAirfoilMesh();
      };

      bindRangePair('airfoil-camber-range', 'airfoil-camber', (value) => {
        updateAirfoilParam('camber', value);
      });

      bindRangePair('airfoil-camber-loc-range', 'airfoil-camber-loc', (value) => {
        updateAirfoilParam('camberLoc', value);
      });

      bindRangePair('airfoil-thickness-range', 'airfoil-thickness', (value) => {
        updateAirfoilParam('thickness', value);
      });

      sharpTe?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(!airfoilState || !plan) {
          return;
        }
        const airfoil = geometry.getActiveWingAirfoil(airfoilState);
        airfoil.sharpTE = sharpTe.checked;
        if(airfoilState.activeIndex === 0) {
          plan.sharpTE = sharpTe.checked;
        }
        updateAirfoilMesh();
      });

      bindRangePair('airfoil-super-n-range', 'airfoil-super-n', (value) => {
        updateAirfoilParam('superEllipseN', value);
      });

      bindRangePair('airfoil-rr-radius-range', 'airfoil-rr-radius', (value) => {
        updateAirfoilParam('roundedRectRadius', value);
      });

      bindRangePair('airfoil-thick-loc-range', 'airfoil-thick-loc', (value) => {
        updateAirfoilParam('thickLoc', value);
      });

      bindRangePair('airfoil-le-radius-range', 'airfoil-le-radius', (value) => {
        updateAirfoilParam('leRadiusIndex', value);
      });

      const airfoilSixSeries = document.getElementById('airfoil-six-series');
      airfoilSixSeries?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        if(!airfoilState) {
          return;
        }
        const airfoil = geometry.getActiveWingAirfoil(airfoilState);
        const parsed = parseSixSeriesSelection(airfoilSixSeries.value);
        airfoil.sixSeries = parsed.series;
        airfoil.sixSeriesVariant = parsed.variant;
        updateAirfoilMesh();
      });

      bindRangePair('airfoil-six-series-a-range', 'airfoil-six-series-a', (value) => {
        updateAirfoilParam('sixSeriesA', value);
      });

      bindRangePair('airfoil-wedge-camber-range', 'airfoil-wedge-camber', (value) => {
        updateAirfoilParam('wedgeZCamber', value);
      });

      bindRangePair('airfoil-wedge-thick-loc-low-range', 'airfoil-wedge-thick-loc-low', (value) => {
        updateAirfoilParam('wedgeThickLocLow', value);
      });

      bindRangePair('airfoil-wedge-flat-up-range', 'airfoil-wedge-flat-up', (value) => {
        updateAirfoilParam('wedgeFlatUp', value);
      });

      bindRangePair('airfoil-wedge-flat-low-range', 'airfoil-wedge-flat-low', (value) => {
        updateAirfoilParam('wedgeFlatLow', value);
      });

      const wedgeSymmetric = document.getElementById('airfoil-wedge-symmetric');
      wedgeSymmetric?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
        if(!airfoilState) {
          return;
        }
        const airfoil = geometry.getActiveWingAirfoil(airfoilState);
        airfoil.wedgeSymmetric = wedgeSymmetric.checked;
        if(airfoil.wedgeSymmetric) {
          airfoil.wedgeThickLocLow = airfoil.thickLoc ?? airfoil.wedgeThickLocLow ?? 0.5;
          airfoil.wedgeFlatLow = airfoil.wedgeFlatUp ?? airfoil.wedgeFlatLow ?? 0;
        }
        syncWedgeSymmetryInputs({
          baseId: 'airfoil',
          symmetric: airfoil.wedgeSymmetric ?? true,
          thickLoc: airfoil.thickLoc ?? 0.3,
          flatUp: airfoil.wedgeFlatUp ?? 0,
          thickLocLow: airfoil.wedgeThickLocLow ?? 0.5,
          flatLow: airfoil.wedgeFlatLow ?? 0
        });
        updateAirfoilMesh();
      });

      bindRangePair('airfoil-vkt-epsilon-range', 'airfoil-vkt-epsilon', (value) => {
        updateAirfoilParam('vktEpsilon', value);
      });

      bindRangePair('airfoil-vkt-kappa-range', 'airfoil-vkt-kappa', (value) => {
        updateAirfoilParam('vktKappa', value);
      });

      bindRangePair('airfoil-vkt-tau-range', 'airfoil-vkt-tau', (value) => {
        updateAirfoilParam('vktTau', value);
      });

      bindRangePair('airfoil-gf-max-width-loc-range', 'airfoil-gf-max-width-loc', (value) => {
        updateAirfoilParam('generalFuseMaxWidthLoc', value);
      });

      bindRangePair('airfoil-gf-corner-radius-range', 'airfoil-gf-corner-radius', (value) => {
        updateAirfoilParam('generalFuseCornerRadius', value);
      });

      bindRangePair('airfoil-gf-top-tan-angle-range', 'airfoil-gf-top-tan-angle', (value) => {
        updateAirfoilParam('generalFuseTopTanAngle', value);
      });

      bindRangePair('airfoil-gf-bottom-tan-angle-range', 'airfoil-gf-bottom-tan-angle', (value) => {
        updateAirfoilParam('generalFuseBottomTanAngle', value);
      });

      bindRangePair('airfoil-gf-top-strength-range', 'airfoil-gf-top-strength', (value) => {
        updateAirfoilParam('generalFuseTopStrength', value);
      });

      bindRangePair('airfoil-gf-bottom-strength-range', 'airfoil-gf-bottom-strength', (value) => {
        updateAirfoilParam('generalFuseBottomStrength', value);
      });

      bindRangePair('airfoil-gf-upper-strength-range', 'airfoil-gf-upper-strength', (value) => {
        updateAirfoilParam('generalFuseUpperStrength', value);
      });

      bindRangePair('airfoil-gf-lower-strength-range', 'airfoil-gf-lower-strength', (value) => {
        updateAirfoilParam('generalFuseLowerStrength', value);
      });

      const cstDegreeUpperRange = document.getElementById('airfoil-cst-degree-upper-range');
      const cstDegreeUpperInput = document.getElementById('airfoil-cst-degree-upper');
      bindRangePair(
        cstDegreeUpperRange,
        cstDegreeUpperInput,
        (value) => {
          const airfoil = getActiveAirfoil();
          if(!airfoil) {
            return;
          }
          airfoil.cstDegreeUpper = value;
          renderCstControls(airfoil);
          updateAirfoilMesh();
        },
        { isInt: true, clamp: (value) => Math.max(1, value) }
      );

      const cstDegreeLowerRange = document.getElementById('airfoil-cst-degree-lower-range');
      const cstDegreeLowerInput = document.getElementById('airfoil-cst-degree-lower');
      bindRangePair(
        cstDegreeLowerRange,
        cstDegreeLowerInput,
        (value) => {
          const airfoil = getActiveAirfoil();
          if(!airfoil) {
            return;
          }
          airfoil.cstDegreeLower = value;
          renderCstControls(airfoil);
          updateAirfoilMesh();
        },
        { isInt: true, clamp: (value) => Math.max(1, value) }
      );

      const cockpitSide = document.getElementById('airfoil-ac25-cockpit-side');
      cockpitSide?.addEventListener('change', () => {
        const airfoil = getActiveAirfoil();
        if(!airfoil) {
          return;
        }
        airfoil.cockpitSide = cockpitSide.value === 'right' ? 'right' : 'left';
        updateAirfoilMesh();
        emitHistoryCommit();
      });

      const fuseFileInput = document.getElementById('airfoil-fuse-file');
      fuseFileInput?.addEventListener('change', () => {
        const file = fuseFileInput.files?.[0];
        if(!file || !state.activeGeometryId) {
          return;
        }
        const geomId = state.activeGeometryId;
        const airfoilState = geometry.getWingAirfoilsState(geomId);
        if(!airfoilState) {
          return;
        }
        const sectionIndex = airfoilState.activeIndex;
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const rawPoints = parseFuseFile(text);
          const updatedState = geometry.getWingAirfoilsState(geomId);
          if(!updatedState) {
            return;
          }
          const clampedIndex = Math.min(Math.max(sectionIndex, 0), updatedState.sections.length - 1);
          const airfoil = updatedState.sections[clampedIndex];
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
            airfoil.filePoints = rawPoints.map((pt) => ({
              x: (pt.x - centerX) / width + 0.5,
              z: (pt.z - centerZ) / height
            }));
          } else {
            airfoil.filePoints = rawPoints;
          }
          airfoil.fileName = file.name;
          airfoil.type = 'file_fuse';
          if(airfoilTypeSelect && updatedState.activeIndex === clampedIndex) {
            airfoilTypeSelect.value = 'file_fuse';
          }
          if(updatedState.activeIndex === clampedIndex) {
            updateAirfoilVisibility('file_fuse');
          }
          const fileName = document.getElementById('airfoil-fuse-file-name');
          if(fileName) {
            fileName.textContent = file.name;
          }
          if(updatedState.activeIndex === clampedIndex) {
            applyAirfoilInputs(airfoil);
          }
          updateSectionHighlight(isAirfoilTabActive());
          updateAirfoilMesh();
          emitHistoryCommit();
        };
        reader.readAsText(file);
      });

      const fileInput = document.getElementById('airfoil-file');
      fileInput?.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if(!file || !state.activeGeometryId) {
          return;
        }
        const geomId = state.activeGeometryId;
        const airfoilState = geometry.getWingAirfoilsState(geomId);
        if(!airfoilState) {
          return;
        }
        const sectionIndex = airfoilState.activeIndex;
        const reader = new FileReader();
        reader.onload = () => {
          const text = typeof reader.result === 'string' ? reader.result : '';
          const points = parseAirfoilFile(text);
          const updatedState = geometry.getWingAirfoilsState(geomId);
          if(!updatedState) {
            return;
          }
          const clampedIndex = Math.min(Math.max(sectionIndex, 0), updatedState.sections.length - 1);
          const airfoil = updatedState.sections[clampedIndex];
          airfoil.filePoints = points;
          airfoil.fileName = file.name;
          airfoil.type = 'af_file';
          if(airfoilTypeSelect && updatedState.activeIndex === clampedIndex) {
            airfoilTypeSelect.value = 'af_file';
          }
          if(updatedState.activeIndex === clampedIndex) {
            updateAirfoilVisibility('af_file');
          }
          const fileName = document.getElementById('airfoil-file-name');
          if(fileName) {
            fileName.textContent = file.name;
          }
          if(updatedState.activeIndex === clampedIndex) {
            applyAirfoilInputs(airfoil);
          }
          updateSectionHighlight(isAirfoilTabActive());
          updateAirfoilMesh();
          emitHistoryCommit();
        };
        reader.readAsText(file);
      });

      editCurveUi.attachEditCurveHandlers();

      document.addEventListener('editor-tab-change', (event) => {
        const tab = (event).detail;
        updateSectionHighlight(tab === 'airfoil');
      });

      document.addEventListener('editor-open-change', (event) => {
        const open = (event).detail;
        if(!open) {
          updateSectionHighlight(false);
          return;
        }
        updateSectionHighlight(isAirfoilTabActive());
      });
    };

    return {
      applyAirfoilInputs,
      applyAirfoilsInputs,
      attachAirfoilHandlers
    };
  }
}

export const { createEditPanelAirfoils } = WEBVSP_EDIT_PANEL_AIRFOILS;
