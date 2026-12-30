/**
 * @file WebVSP edit panel prop blade module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').PropCurves} PropCurves */

import { getAirfoilThickness } from '../geometry/geometry-airfoils.js';
import { emitHistoryCommit } from '../history.js';
import { approximateCurveAsCedit } from '../geometry/curve-utils.js';
import { clonePropCurvesDefaults } from '../geometry/geometry-defaults.js';
import { createCurvePanel } from './blade-curve-panel.js';

/**
 * @typedef {object} PropDesignUi
 * @property {(geomId: string | null) => void} applyPropInputs
 */

/**
 * @type {Array<keyof PropCurves>}
 */
const CURVE_KEYS = [
  'chord',
  'twist',
  'rake',
  'skew',
  'sweep',
  'axial',
  'tangential',
  'thickness',
  'cli'
];

/**
 * Edits spanwise blade curves and their section thickness data.
 */
class WEBVSP_EDIT_PANEL_PROP_BLADE {

  /**
   * Binds the propeller blade controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {PropDesignUi} designUi
   * @returns {object}
   */
  static createEditPanelPropBlade(state, geometry, designUi) {

    /**
     * @type {keyof PropCurves}
     */
    let activeCurveKey = 'chord';

    const getActiveCurves = () => {
      if(!state.activeGeometryId) {
        return null;
      }
      return geometry.getPropCurves(state.activeGeometryId);
    };

    const getActiveCurve = () => {
      const curves = getActiveCurves();
      if(!curves) {
        return null;
      }
      return curves[activeCurveKey];
    };

    /**
     * @param {{ commitHistory?: boolean }} [options]
     */
    const commitCurveUpdate = (options) => {
      if(!state.activeGeometryId) {
        return;
      }
      geometry.updateGeometryMesh(state.activeGeometryId);
      designUi.applyPropInputs(state.activeGeometryId);
      if(options?.commitHistory) {
        emitHistoryCommit();
      }
    };

    /**
     * @type {ReturnType<typeof createCurvePanel> | null}
     */
    let curvePanel = null;

    const ensureCurvePanel = () => {
      if(curvePanel) {
        return curvePanel;
      }
      const editorContainer = document.getElementById('prop-curve-editor');
      if(!editorContainer) {
        return null;
      }
      curvePanel = createCurvePanel({
        editorContainer,
        getCurve: getActiveCurve,
        onCommit: commitCurveUpdate,
        labels: { radius: 'r', value: 'y' },
        showPointIcons: true,
        showCeditControlPoints: true,
        maintainAspect: false,
        getWasmApi: () => {
          if(!state.wasmApi) {
            throw new Error('WASM API not initialized');
          }
          return state.wasmApi;
        }
      });
      return curvePanel;
    };

    /**
     * @param {string | null} geomId
     * @param {{ preserveView?: boolean }} [viewOptions]
     */
    const applyPropBladeInputs = (geomId, viewOptions) => {
      if(!geomId) {
        return;
      }
      const curves = geometry.getPropCurves(geomId);
      if(!curves) {
        return;
      }
      const curveSelect = document.getElementById('prop-curve-select');
      if(curveSelect) {
        curveSelect.value = activeCurveKey;
      }
      const curveTypeSelect = document.getElementById('prop-curve-type');
      const activeCurve = curves[activeCurveKey];
      if(curveTypeSelect && activeCurve) {
        curveTypeSelect.value = activeCurve.type;
      }
      ensureCurvePanel()?.render(viewOptions);
    };

    const resetThicknessCurve = () => {
      if(!state.activeGeometryId) {
        return;
      }
      const curves = geometry.getPropCurves(state.activeGeometryId);
      const sections = geometry.getPropSectionState(state.activeGeometryId);
      if(!curves) {
        return;
      }
      if(!sections || sections.sections.length < 2) {
        const defaults = clonePropCurvesDefaults();
        curves.thickness = defaults.thickness;
      } else {
        const anchors = sections.sections
          .map((section) => ({
            r: section.radiusFrac,
            value: getAirfoilThickness(section.airfoil)
          }))
          .sort((a, b) => a.r - b.r);
        curves.thickness = { type: 'pchip', points: anchors };
      }
      applyPropBladeInputs(state.activeGeometryId);
      commitCurveUpdate({ commitHistory: true });
    };

    const attachPropBladeHandlers = () => {
      const curveSelect = document.getElementById('prop-curve-select');
      curveSelect?.addEventListener('change', () => {
        const value = curveSelect.value;
        if(CURVE_KEYS.includes(value)) {
          activeCurveKey = value;
        }
        applyPropBladeInputs(state.activeGeometryId, { preserveView: false });
      });

      const curveTypeSelect = document.getElementById('prop-curve-type');
      curveTypeSelect?.addEventListener('change', () => {
        const panel = ensureCurvePanel();
        if(!panel) {
          return;
        }
        const nextType = curveTypeSelect.value;
        panel.setCurveType(nextType);
      });

      const approxBtn = document.getElementById('prop-curve-approx');
      approxBtn?.addEventListener('click', () => {
        const curves = getActiveCurves();
        if(!curves) {
          return;
        }
        CURVE_KEYS.forEach((key) => {
          const curve = curves[key];
          const next = approximateCurveAsCedit(curve);
          curve.type = 'approx_cedit';
          curve.points = next.points;
        });
        applyPropBladeInputs(state.activeGeometryId);
        commitCurveUpdate({ commitHistory: true });
      });

      const resetBtn = document.getElementById('prop-curve-reset-thick');
      resetBtn?.addEventListener('click', resetThicknessCurve);

      document.addEventListener('editor-tab-change', (event) => {
        const tab = (event).detail;
        if(tab !== 'blade') {
          return;
        }
        if(document.body?.dataset.activeEditorGeomType !== 'prop') {
          return;
        }
        resetThicknessCurve();
      });
    };

    return { applyPropBladeInputs, attachPropBladeHandlers };
  }
}

export const { createEditPanelPropBlade } = WEBVSP_EDIT_PANEL_PROP_BLADE;
