/**
 * @file WebVSP edit panel prop blade module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { PropCurves, PropSection } from '../types.js';
import { emitHistoryCommit } from '../history.js';
import { approximateCurveAsCedit } from '../geometry/curve-utils.js';
import { clonePropCurvesDefaults } from '../geometry/geometry-defaults.js';
import { createCurvePanel } from './blade-curve-panel.js';

type PropDesignUi = {
  applyPropInputs: (geomId: string | null) => void;
};

const CURVE_KEYS: Array<keyof PropCurves> = [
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

const getSectionThickness = (section: PropSection) => {
  const airfoil = section.airfoil;
  if(airfoil.type === 'point') {
    return 0;
  }
  if(airfoil.type === 'circle') {
    return 1;
  }
  if(airfoil.type === 'af_file' && airfoil.filePoints && airfoil.filePoints.length >= 2) {
    let minX = airfoil.filePoints[0].x;
    let maxX = airfoil.filePoints[0].x;
    let minZ = airfoil.filePoints[0].z;
    let maxZ = airfoil.filePoints[0].z;
    for(const pt of airfoil.filePoints) {
      minX = Math.min(minX, pt.x);
      maxX = Math.max(maxX, pt.x);
      minZ = Math.min(minZ, pt.z);
      maxZ = Math.max(maxZ, pt.z);
    }
    const spanX = Math.max(1.0e-6, maxX - minX);
    const spanZ = Math.max(0, maxZ - minZ);
    return spanZ / spanX;
  }
  return Math.max(0, airfoil.thickness ?? 0.1);
};

export const createEditPanelPropBlade = (state: AppState, geometry: Geometry, designUi: PropDesignUi) => {
  let activeCurveKey: keyof PropCurves = 'chord';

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

  const commitCurveUpdate = (options?: { commitHistory?: boolean }) => {
    if(!state.activeGeometryId) {
      return;
    }
    geometry.updateGeometryMesh(state.activeGeometryId);
    designUi.applyPropInputs(state.activeGeometryId);
    if(options?.commitHistory) {
      emitHistoryCommit();
    }
  };
  let curvePanel: ReturnType<typeof createCurvePanel> | null = null;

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

  const applyPropBladeInputs = (geomId: string | null, viewOptions?: { preserveView?: boolean }) => {
    if(!geomId) {
      return;
    }
    const curves = geometry.getPropCurves(geomId);
    if(!curves) {
      return;
    }
    const curveSelect = document.getElementById('prop-curve-select') as HTMLSelectElement | null;
    if(curveSelect) {
      curveSelect.value = activeCurveKey;
    }
    const curveTypeSelect = document.getElementById('prop-curve-type') as HTMLSelectElement | null;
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
          value: getSectionThickness(section)
        }))
        .sort((a, b) => a.r - b.r);
      curves.thickness = { type: 'pchip', points: anchors };
    }
    applyPropBladeInputs(state.activeGeometryId);
    commitCurveUpdate({ commitHistory: true });
  };

  const attachPropBladeHandlers = () => {
    const curveSelect = document.getElementById('prop-curve-select') as HTMLSelectElement | null;
    curveSelect?.addEventListener('change', () => {
      const value = curveSelect.value as keyof PropCurves;
      if(CURVE_KEYS.includes(value)) {
        activeCurveKey = value;
      }
      applyPropBladeInputs(state.activeGeometryId, { preserveView: false });
    });

    const curveTypeSelect = document.getElementById('prop-curve-type') as HTMLSelectElement | null;
    curveTypeSelect?.addEventListener('change', () => {
      const panel = ensureCurvePanel();
      if(!panel) {
        return;
      }
      const nextType = curveTypeSelect.value as PropCurves['chord']['type'];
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
      const tab = (event as CustomEvent<string>).detail;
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
};
