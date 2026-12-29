/**
 * @file WebVSP blade curve panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').Curve} Curve */

/** @typedef {import('../types.js').CurvePoint} CurvePoint */

/** @typedef {import('../types.js').WasmApi} WasmApi */
import {
  approximateCurveAsCedit,
  buildCeditFromAnchors,
  ensureCeditPoints,
  evaluateCurve,
  createCurveEvaluator,
  isCeditCurveType
} from '../geometry/curve-utils.js';
import { createCurveEditorUi, extractCeditAnchors, toCurveEditorPoints, fromCurveEditorPoints } from './curve-editor.js';

/** @typedef {import('./curve-editor.js').CurveEditorChange} CurveEditorChange */

/** @typedef {import('./curve-editor.js').CurveEditor} CurveEditor */

/** @typedef {import('./curve-editor.js').CurveEditorPoint} CurveEditorPoint */

/** @typedef {import('./curve-editor.js').CurvePointRole} CurvePointRole */

/** @typedef {import('./curve-editor.js').CurvePointTableRow} CurvePointTableRow */
import { t } from '../i18n.js';
import { clampRange } from '../helpers.js';

/**
 * @typedef {object} CurvePanelLabels
 * @property {string} [radius]
 * @property {string} [value]
 */

/**
 * @typedef {object} CurvePanelCommit
 * @property {boolean} [commitHistory]
 */

/**
 * @typedef {object} CurvePanelViewOptions
 * @property {boolean} [preserveView]
 */

/**
 * @typedef {object} CurvePanelOptions
 * @property {HTMLElement} editorContainer
 * @property {() => Curve | null} getCurve
 * @property {(options?: CurvePanelCommit) => void} onCommit
 * @property {CurvePanelLabels} [labels]
 * @property {boolean} [showPointIcons]
 * @property {boolean} [showCeditControlPoints]
 * @property {[number, number]} [xRange]
 * @property {boolean} [allowAdd]
 * @property {boolean} [allowRemove]
 * @property {boolean} [readOnly]
 * @property {() => HTMLSelectElement | null} [getTypeSelect]
 * @property {boolean} [fixedEndpoints] Keep the first and last points at the x/y range endpoints.
 * @property {() => WasmApi} getWasmApi
 * @property {boolean} [maintainAspect]
 */

/**
 * @typedef {object} CurvePanel
 * @property {(viewOptions?: CurvePanelViewOptions) => void} render
 * @property {() => void} addAnchor
 * @property {(nextType: Curve['type']) => boolean} setCurveType
 */

const POINT_EPS = 1.0e-4;

/**
 * Maps blade station coordinates and editable control handles to curve controls.
 */
class WEBVSP_BLADE_CURVE_PANEL {

  /**
   * Normalizes the fixed endpoint anchors.
   * @param {CurvePoint[]} points
   * @param {[number, number]} xRange
   * @returns {CurvePoint[]}
   */
  static normalizeFixedEndpointAnchors(points, xRange) {
    const sorted = ensureSorted(points);
    const interior = sorted.filter((point) => point.r > xRange[0] + POINT_EPS
      && point.r < xRange[1] - POINT_EPS);
    return [
      { r: xRange[0], value: 0 },
      ...interior,
      { r: xRange[1], value: 1 }
    ];
  }

  /**
   * Clamps the point radius.
   * @param {CurvePoint[]} points
   * @param {number} index
   * @param {number} value
   * @param {[number, number]} xRange
   * @returns {number}
   */
  static clampPointRadius(points, index, value, xRange) {
    const min = index > 0 ? points[index - 1].r + POINT_EPS : xRange[0];
    const max = index < points.length - 1 ? points[index + 1].r - POINT_EPS : xRange[1];
    return clampRange(value, min, max);
  }

  /**
   * Creates an independent copy of the points.
   * @param {CurvePoint[]} points
   * @returns {object}
   */
  static clonePoints(points) {
    return points.map((point) => ({ r: point.r, value: point.value }));
  }

  /**
   * Orders the anchors by their independent coordinate before interpolation.
   * @param {CurvePoint[]} points
   * @returns {number}
   */
  static ensureSorted(points) {
    return clonePoints(points).sort((a, b) => a.r - b.r);
  }

  /**
   * Converts the supplied coordinates to design curve points.
   * @param {CurveEditorPoint[]} points
   * @returns {object}
   */
  static toCurvePoints(points) {
    return fromCurveEditorPoints(points, (x, y) => ({ r: x, value: y }));
  }

  /**
   * Maps blade curve coordinates to editable points and control handles.
   * @param {CurvePoint[]} points
   * @param {'anchor' | 'cedit' | 'none'} roleMode
   * @returns {CurveEditorPoint[]}
   */
  static toEditorPoints(points, roleMode) {
    return toCurveEditorPoints(
        points,
        (point) => point.r,
        (point) => point.value,
        roleMode
      );
  }

  /**
   * Returns the curve point x.
   * @param {CurvePoint} point
   * @returns {number}
   */
  static getCurvePointX(point) {
    return point.r;
  }

  /**
   * Returns the curve point y.
   * @param {CurvePoint} point
   * @returns {number}
   */
  static getCurvePointY(point) {
    return point.value;
  }

  /**
   * Builds the curve point.
   * @param {number} x
   * @param {number} y
   * @returns {CurvePoint}
   */
  static buildCurvePoint(x, y) {
    return { r: x, value: y };
  }

  /**
   * Extracts the open anchors.
   * @param {CurvePoint[]} points
   * @returns {CurvePoint[]}
   */
  static extractOpenAnchors(points) {
    return extractCeditAnchors(points, getCurvePointX, getCurvePointY, buildCurvePoint);
  }

  /**
   * Synchronizes the editable curve handles fixed.
   * @param {CurvePoint[]} points
   * @returns {object[]}
   */
  static syncCeditHandlesFixed(points) {
    const next = clonePoints(points);
    for(let i = 0; i + 3 < next.length; i += 3) {
      const r0 = next[i].r;
      const r3 = next[i + 3].r;
      const h = r3 - r0;
      next[i + 1].r = r0 + h / 3;
      next[i + 2].r = r3 - h / 3;
    }
    return next;
  }

  /**
   * Resolves the editable curve points.
   * @param {Curve} curve
   * @param {(points: CurvePoint[]) => CurvePoint[]} syncHandles
   * @returns {CurvePoint[]}
   */
  static resolveCeditPoints(curve, syncHandles) {
    const points = ensureCeditPoints(curve.points);
    const synced = syncHandles(points);
    curve.points = synced;
    return synced;
  }

  /**
   * Returns the curve anchors.
   * @param {Curve} curve
   * @param {(points: CurvePoint[]) => CurvePoint[]} syncHandles
   * @returns {CurvePoint[]}
   */
  static getCurveAnchors(curve, syncHandles) {
    if(isCeditCurveType(curve.type)) {
      return extractOpenAnchors(resolveCeditPoints(curve, syncHandles));
    }
    return clonePoints(curve.points);
  }

  /**
   * Updates the curve from anchors.
   * @param {Curve} curve
   * @param {CurvePoint[]} anchors
   * @returns {void}
   */
  static updateCurveFromAnchors(curve, anchors) {
    if(isCeditCurveType(curve.type)) {
      curve.points = buildCeditFromAnchors(anchors);
    } else {
      curve.points = ensureSorted(anchors);
    }
  }

  /**
   * Updates the editable curve anchor.
   * @param {Curve} curve
   * @param {number} anchorIndex
   * @param {CurvePoint} nextAnchor
   * @param {(points: CurvePoint[]) => CurvePoint[]} syncHandles
   * @returns {void}
   */
  static updateCeditAnchor(
    curve,
    anchorIndex,
    nextAnchor,
    syncHandles
  ) {
    const points = resolveCeditPoints(curve, syncHandles);
    const next = clonePoints(points);
    const controlIndex = anchorIndex * 3;
    if(!next[controlIndex]) {
      return;
    }
    next[controlIndex] = { r: nextAnchor.r, value: nextAnchor.value };
    curve.points = syncHandles(next);
  }

  /**
   * Creates the curve panel.
   * @param {CurvePanelOptions} options
   * @returns {CurvePanel}
   */
  static createCurvePanel(options) {
    const labels = {
      radius: options.labels?.radius ?? t('field.radial'),
      value: options.labels?.value ?? t('field.value')
    };
    const showPointIcons = options.showPointIcons ?? false;
    const showCeditControlPoints = options.showCeditControlPoints ?? false;
    const baseAllowAdd = options.allowAdd ?? true;
    const baseAllowRemove = options.allowRemove ?? true;
    const readOnly = options.readOnly ?? false;
    const fixedEndpoints = options.fixedEndpoints ?? false;
    const syncCeditHandles = syncCeditHandlesFixed;
    const xRange = options.xRange ?? [0, 1];
    const getWasmApi = options.getWasmApi;
    const requireWasmApi = () => {
      const wasmApi = getWasmApi();
      if(!wasmApi) {
        throw new Error('WASM API not initialized');
      }
      return wasmApi;
    };

    /**
     * @param {CurvePoint[]} points
     * @param {Curve['type']} type
     * @returns {CurvePoint[]}
     */
    const applyFixedEndpoints = (points, type) => {
      if(!fixedEndpoints) {
        return points;
      }
      if(isCeditCurveType(type)) {
        const next = clonePoints(points);
        if(next.length >= 4) {
          next[0] = { r: xRange[0], value: 0 };
          next[next.length - 1] = { r: xRange[1], value: 1 };
        }
        return syncCeditHandles(next);
      }
      return normalizeFixedEndpointAnchors(points, xRange);
    };

    /**
     * @type {ReturnType<typeof createCurveEditorUi> | null}
     */
    let ui = null;

    /**
     * @type {Array<{ isHandle: boolean; anchorIndex: number; canRemove: boolean }>}
     */
    let tableRowMeta = [];

    /**
     * @param {boolean} [commitHistory]
     */
    const commit = (commitHistory) => {
      options.onCommit({ commitHistory });
    };

    /**
     * @param {CurveEditor} editor
     * @param {CurveEditorPoint[]} points
     * @param {CurveEditorChange} change
     */
    const handleCurveEditorChange = (editor, points, change) => {
      const curve = options.getCurve();
      if(!curve) {
        return;
      }
      if(isCeditCurveType(curve.type)) {
        const next = applyFixedEndpoints(syncCeditHandles(toCurvePoints(points)), curve.type);
        curve.points = next;
        editor.setPoints(toEditorPoints(next, 'cedit'), { preserveView: true });
      } else {
        const next = applyFixedEndpoints(toCurvePoints(points), curve.type);
        curve.points = next;
        if(fixedEndpoints) {
          editor.setPoints(toEditorPoints(next, 'anchor'), { preserveView: true });
        }
      }
      const evaluator = createCurveEvaluator(curve, requireWasmApi());
      editor.setCurveSampler((r) => evaluator.eval(r));
      if(change.source === 'add' || change.source === 'remove') {
        commit(true);
      } else {
        commit();
      }
    };

    /**
     * @param {CurveEditorPoint[]} points
     * @param {number} startIndex
     * @param {number} direction
     */
    const findNeighborAnchorX = (points, startIndex, direction) => {
      for(let i = startIndex + direction; i >= 0 && i < points.length; i += direction) {
        if(points[i].role !== 'handle') {
          return points[i].x;
        }
      }
      return null;
    };

    /**
     * @param {number} index
     * @param {CurveEditorPoint} next
     * @param {CurveEditorPoint[]} current
     */
    const constrainCurvePoint = (index, next, current) => {
      const curve = options.getCurve();
      if(!curve || !isCeditCurveType(curve.type)) {
        if(fixedEndpoints && index === 0) {
          return { x: xRange[0], y: 0 };
        }
        if(fixedEndpoints && index === current.length - 1) {
          return { x: xRange[1], y: 1 };
        }
        const min = index > 0 ? current[index - 1].x + POINT_EPS : xRange[0];
        const max = index < current.length - 1 ? current[index + 1].x - POINT_EPS : xRange[1];
        return { x: clampRange(next.x, min, max), y: next.y };
      }
      const role = current[index]?.role;
      if(fixedEndpoints && role !== 'handle' && index === 0) {
        return { x: xRange[0], y: 0 };
      }
      if(fixedEndpoints && role !== 'handle' && index === current.length - 1) {
        return { x: xRange[1], y: 1 };
      }
      if(role === 'handle') {
        const viewYRange = ui.getEditor().getViewRanges().y;
        const clampedY = clampRange(next.y, viewYRange[0], viewYRange[1]);
        return { x: current[index].x, y: clampedY };
      }
      const prevAnchor = findNeighborAnchorX(current, index, -1);
      const nextAnchor = findNeighborAnchorX(current, index, 1);
      const min = prevAnchor !== null ? prevAnchor + POINT_EPS : xRange[0];
      const max = nextAnchor !== null ? nextAnchor - POINT_EPS : xRange[1];
      return { x: clampRange(next.x, min, max), y: next.y };
    };

    const ensureCurveEditor = () => ui?.ensureEditor() ?? null;

    /**
     * @param {Curve} curve
     * @param {CurvePanelViewOptions} [viewOptions]
     */
    const syncCurveEditor = (curve, viewOptions) => {
      const editor = ensureCurveEditor();
      if(!editor) {
        return;
      }
      const isCedit = isCeditCurveType(curve.type);
      const controlPoints = isCedit
        ? applyFixedEndpoints(resolveCeditPoints(curve, syncCeditHandles), curve.type)
        : null;
      if(isCedit && controlPoints) {
        curve.points = controlPoints;
      }
      const displayPoints = isCedit
        ? (controlPoints ?? [])
        : applyFixedEndpoints(curve.points, curve.type);
      if(!isCedit) {
        curve.points = displayPoints;
      }
      const editorRole = isCedit && showCeditControlPoints ? 'cedit' : 'anchor';
      const editorPoints = toEditorPoints(displayPoints, editorRole);
      const evaluator = createCurveEvaluator(curve, requireWasmApi());
      const editorOptions = viewOptions?.preserveView ? { preserveView: true } : undefined;
      editor.setInteraction({
        allowAdd: baseAllowAdd && !isCedit,
        allowRemove: baseAllowRemove && !isCedit,
        readOnly
      });
      editor.setPoints(editorPoints, editorOptions);
      editor.setCurveSampler((r) => evaluator.eval(r));
    };

    /**
     * @param {Curve} curve
     */
    const getCurveTableState = (curve) => {
      const isCedit = isCeditCurveType(curve.type);
      const controlPoints = isCedit ? resolveCeditPoints(curve, syncCeditHandles) : null;
      const displayPoints = isCedit
        ? showCeditControlPoints
          ? (controlPoints ?? [])
          : extractOpenAnchors(controlPoints ?? [])
        : getCurveAnchors(curve, syncCeditHandles);
      const anchorPoints = isCedit ? extractOpenAnchors(controlPoints ?? []) : [];
      const rowMeta = displayPoints.map((_, index) => {
        const isHandle = isCedit && showCeditControlPoints && index % 3 !== 0;
        const anchorIndex = isCedit && showCeditControlPoints ? Math.floor(index / 3) : index;
        const fixedEndpoint = fixedEndpoints && !isHandle
          && (anchorIndex === 0 || anchorIndex === (isCedit ? anchorPoints.length - 1 : displayPoints.length - 1));
        const canRemove =
          isCedit && showCeditControlPoints
            ? !isHandle && !fixedEndpoint && anchorPoints.length > 2
              && anchorIndex > 0 && anchorIndex < anchorPoints.length - 1
            : !fixedEndpoint && displayPoints.length > 2 && index > 0 && index < displayPoints.length - 1;
        return { isHandle, anchorIndex, fixedEndpoint, canRemove };
      });
      return { displayPoints, rowMeta };
    };

    /**
     * @returns {CurvePointTableRow[]}
     */
    const getCurveTableRows = () => {
      const curve = options.getCurve();
      if(!curve) {
        tableRowMeta = [];
        return [];
      }
      const state = getCurveTableState(curve);
      tableRowMeta = state.rowMeta;
      return state.displayPoints.map((point, index) => {
        const meta = state.rowMeta[index];

        /**
         * @type {CurvePointRole}
         */
        const role = meta.isHandle ? 'handle' : 'anchor';
        return {
          x: point.r,
          y: point.value,
          role,
          xDisabled: meta.isHandle || meta.fixedEndpoint,
          yDisabled: meta.isHandle || meta.fixedEndpoint,
          canRemove: meta.canRemove
        };
      });
    };

    /**
     * @param {number} index
     * @param {number} value
     * @param {HTMLInputElement} input
     * @param {{ x: [number, number]; y: [number, number] }} _viewRanges
     */
    const handleTableXCommit = (
      index,
      value,
      input,
      _viewRanges
    ) => {
      void _viewRanges;
      const activeCurve = options.getCurve();
      if(!activeCurve) {
        return false;
      }
      if(fixedEndpoints && tableRowMeta[index]?.fixedEndpoint) {
        return false;
      }
      if(isCeditCurveType(activeCurve.type)) {
        if(showCeditControlPoints) {
          const points = resolveCeditPoints(activeCurve, syncCeditHandles);
          const editorPoints = toEditorPoints(points, 'cedit');
          const current = editorPoints[index];
          if(!current) {
            return false;
          }
          const constrained = constrainCurvePoint(index, { x: value, y: current.y }, editorPoints);
          points[index].r = constrained.x;
          input.value = constrained.x.toString();
          activeCurve.points = syncCeditHandles(points);
        } else {
          const anchors = getCurveAnchors(activeCurve, syncCeditHandles);
          const nextAnchor = anchors[index];
          if(!nextAnchor) {
            return false;
          }
          updateCeditAnchor(
            activeCurve,
            index,
            {
              r: clampPointRadius(anchors, index, value, xRange),
              value: nextAnchor.value
            },
            syncCeditHandles
          );
        }
      } else {
        const anchors = getCurveAnchors(activeCurve, syncCeditHandles);
        const nextAnchor = anchors[index];
        if(!nextAnchor) {
          return false;
        }
        anchors[index] = {
          r: clampPointRadius(anchors, index, value, xRange),
          value: nextAnchor.value
        };
        updateCurveFromAnchors(activeCurve, anchors);
      }
      syncCurveEditor(activeCurve, { preserveView: true });
      commit();
      return !input.classList.contains('scrubbing');
    };

    /**
     * @param {number} index
     * @param {number} value
     * @param {HTMLInputElement} input
     * @param {{ x: [number, number]; y: [number, number] }} viewRanges
     */
    const handleTableYCommit = (
      index,
      value,
      input,
      viewRanges
    ) => {
      const activeCurve = options.getCurve();
      if(!activeCurve) {
        return false;
      }
      if(fixedEndpoints && tableRowMeta[index]?.fixedEndpoint) {
        return false;
      }
      if(isCeditCurveType(activeCurve.type)) {
        if(showCeditControlPoints) {
          const points = resolveCeditPoints(activeCurve, syncCeditHandles);
          if(!points[index]) {
            return false;
          }
          const isHandle = tableRowMeta[index]?.isHandle ?? false;
          const nextValue = isHandle ? clampRange(value, viewRanges.y[0], viewRanges.y[1]) : value;
          if(isHandle) {
            input.value = nextValue.toString();
          }
          points[index].value = nextValue;
          activeCurve.points = syncCeditHandles(points);
        } else {
          const anchors = getCurveAnchors(activeCurve, syncCeditHandles);
          const nextAnchor = anchors[index];
          if(!nextAnchor) {
            return false;
          }
          updateCeditAnchor(activeCurve, index, { r: nextAnchor.r, value }, syncCeditHandles);
        }
      } else {
        const anchors = getCurveAnchors(activeCurve, syncCeditHandles);
        const nextAnchor = anchors[index];
        if(!nextAnchor) {
          return false;
        }
        anchors[index] = { r: nextAnchor.r, value };
        updateCurveFromAnchors(activeCurve, anchors);
      }
      syncCurveEditor(activeCurve, { preserveView: true });
      commit();
      return !input.classList.contains('scrubbing');
    };

    /**
     * @param {number} index
     */
    const handleTableRemove = (index) => {
      const activeCurve = options.getCurve();
      if(!activeCurve) {
        return false;
      }
      const meta = tableRowMeta[index];
      if(!meta?.canRemove) {
        return false;
      }
      if(isCeditCurveType(activeCurve.type) && showCeditControlPoints) {
        const anchors = extractOpenAnchors(resolveCeditPoints(activeCurve, syncCeditHandles));
        anchors.splice(meta.anchorIndex, 1);
        updateCurveFromAnchors(activeCurve, anchors);
      } else {
        const anchors = getCurveAnchors(activeCurve, syncCeditHandles);
        anchors.splice(index, 1);
        updateCurveFromAnchors(activeCurve, anchors);
      }
      syncCurveEditor(activeCurve, { preserveView: true });
      commit(true);
      return true;
    };

    /**
     * @param {CurvePanelViewOptions} [viewOptions]
     */
    const renderCurveTable = (viewOptions) => {
      const curve = options.getCurve();
      if(!curve) {
        return;
      }
      syncCurveEditor(curve, viewOptions);
      ui?.renderTable();
    };

    ui = createCurveEditorUi({
      getContainer: () => options.editorContainer,
      getTypeSelect: options.getTypeSelect ?? (() => document.getElementById('prop-curve-type')),
      pointPanel: {
        labels: { x: labels.radius, y: labels.value },
        showPointIcons,
        onAdd: baseAllowAdd ? () => addAnchor() : undefined
      },
      editorOptions: {
        xRange,
        yRange: [0, 1],
        limitX: true,
        limitY: false,
        allowAdd: baseAllowAdd,
        allowRemove: baseAllowRemove,
        minPoints: 2,
        readOnly,
        maintainAspect: options.maintainAspect ?? false,
        aspectSize: {
          width: options.editorContainer.clientWidth,
          height: options.editorContainer.clientHeight
        },
        constrainPoint: constrainCurvePoint
      },
      onChange: handleCurveEditorChange,
      table: {
        labels: { x: labels.radius, y: labels.value },
        showPointIcons,
        getRows: getCurveTableRows,
        onXCommit: handleTableXCommit,
        onYCommit: handleTableYCommit,
        onRemove: handleTableRemove
      }
    });

    /**
     * @param {CurvePanelViewOptions} [viewOptions]
     */
    const render = (viewOptions) => {
      const preserveView = viewOptions?.preserveView ?? true;
      renderCurveTable({ preserveView });
    };

    const addAnchor = () => {
      const curve = options.getCurve();
      if(!curve) {
        return;
      }
      const anchors = getCurveAnchors(curve, syncCeditHandles);
      if(anchors.length < 2) {
        anchors.push({ r: xRange[0], value: 0 }, { r: xRange[1], value: 0 });
      } else {
        let insertIndex = 1;
        let maxGap = -1;
        for(let i = 0; i < anchors.length - 1; i += 1) {
          const gap = anchors[i + 1].r - anchors[i].r;
          if(gap > maxGap) {
            maxGap = gap;
            insertIndex = i + 1;
          }
        }
        const left = anchors[insertIndex - 1];
        const right = anchors[insertIndex];
        const r = left.r + (right.r - left.r) * 0.5;
        const value = evaluateCurve(curve, r, requireWasmApi());
        anchors.splice(insertIndex, 0, { r, value });
      }
      updateCurveFromAnchors(curve, anchors);
      curve.points = applyFixedEndpoints(curve.points, curve.type);
      renderCurveTable({ preserveView: true });
      commit(true);
    };

    /**
     * @param {Curve['type']} nextType
     */
    const setCurveType = (nextType) => {
      const curve = options.getCurve();
      if(!curve || nextType === curve.type) {
        return false;
      }
      if(isCeditCurveType(nextType)) {
        if(!isCeditCurveType(curve.type)) {
          const next = approximateCurveAsCedit(curve);
          curve.points = next.points;
        }
        curve.type = nextType;
      } else {
        if(isCeditCurveType(curve.type)) {
          curve.points = extractOpenAnchors(curve.points);
        }
        curve.type = nextType;
      }
      curve.points = applyFixedEndpoints(curve.points, curve.type);
      renderCurveTable({ preserveView: true });
      commit(true);
      return true;
    };

    return { render, addAnchor, setCurveType };
  }
}

const {
  normalizeFixedEndpointAnchors,
  clampPointRadius,
  clonePoints,
  ensureSorted,
  toCurvePoints,
  toEditorPoints,
  getCurvePointX,
  getCurvePointY,
  buildCurvePoint,
  extractOpenAnchors,
  syncCeditHandlesFixed,
  resolveCeditPoints,
  getCurveAnchors,
  updateCurveFromAnchors,
  updateCeditAnchor
} = WEBVSP_BLADE_CURVE_PANEL;

export const { createCurvePanel } = WEBVSP_BLADE_CURVE_PANEL;
