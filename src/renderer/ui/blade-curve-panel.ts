/**
 * @file WebVSP blade curve panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { Curve, CurvePoint, WasmApi } from '../types.js';
import {
  approximateCurveAsCedit,
  buildCeditFromAnchors,
  ensureCeditPoints,
  evaluateCurve,
  createCurveEvaluator,
  isCeditCurveType
} from '../geometry/curve-utils.js';
import {
  createCurveEditorUi,
  extractCeditAnchors,
  toCurveEditorPoints,
  fromCurveEditorPoints,
  type CurveEditorChange,
  type CurveEditor,
  type CurveEditorPoint,
  type CurvePointRole,
  type CurvePointTableRow
} from './curve-editor.js';
import { t } from '../i18n.js';
import { clampRange } from '../helpers.js';

type CurvePanelLabels = {
  radius?: string;
  value?: string;
};

type CurvePanelCommit = { commitHistory?: boolean };

type CurvePanelViewOptions = {
  preserveView?: boolean;
};

export type CurvePanelOptions = {
  editorContainer: HTMLElement;
  getCurve: () => Curve | null;
  onCommit: (options?: CurvePanelCommit) => void;
  labels?: CurvePanelLabels;
  showPointIcons?: boolean;
  showCeditControlPoints?: boolean;
  xRange?: [number, number];
  allowAdd?: boolean;
  allowRemove?: boolean;
  readOnly?: boolean;
  getWasmApi: () => WasmApi;
  maintainAspect?: boolean;
};

export type CurvePanel = {
  render: (viewOptions?: CurvePanelViewOptions) => void;
  addAnchor: () => void;
  setCurveType: (nextType: Curve['type']) => boolean;
};

const POINT_EPS = 1.0e-4;

const clampPointRadius = (points: CurvePoint[], index: number, value: number, xRange: [number, number]) => {
  const min = index > 0 ? points[index - 1].r + POINT_EPS : xRange[0];
  const max = index < points.length - 1 ? points[index + 1].r - POINT_EPS : xRange[1];
  return clampRange(value, min, max);
};

const clonePoints = (points: CurvePoint[]) => points.map((point) => ({ r: point.r, value: point.value }));

const ensureSorted = (points: CurvePoint[]) => clonePoints(points).sort((a, b) => a.r - b.r);

const toCurvePoints = (points: CurveEditorPoint[]) => fromCurveEditorPoints(points, (x, y) => ({ r: x, value: y }));

const toEditorPoints = (points: CurvePoint[], roleMode: 'anchor' | 'cedit' | 'none') =>
  toCurveEditorPoints(
    points,
    (point) => point.r,
    (point) => point.value,
    roleMode
  );

const getCurvePointX = (point: CurvePoint) => point.r;
const getCurvePointY = (point: CurvePoint) => point.value;
const buildCurvePoint = (x: number, y: number): CurvePoint => ({ r: x, value: y });
const extractOpenAnchors = (points: CurvePoint[]) =>
  extractCeditAnchors(points, getCurvePointX, getCurvePointY, buildCurvePoint);

const syncCeditHandlesFixed = (points: CurvePoint[]) => {
  const next = clonePoints(points);
  for(let i = 0; i + 3 < next.length; i += 3) {
    const r0 = next[i].r;
    const r3 = next[i + 3].r;
    const h = r3 - r0;
    next[i + 1].r = r0 + h / 3;
    next[i + 2].r = r3 - h / 3;
  }
  return next;
};

const resolveCeditPoints = (curve: Curve, syncHandles: (points: CurvePoint[]) => CurvePoint[]) => {
  const points = ensureCeditPoints(curve.points);
  const synced = syncHandles(points);
  curve.points = synced;
  return synced;
};

const getCurveAnchors = (curve: Curve, syncHandles: (points: CurvePoint[]) => CurvePoint[]) => {
  if(isCeditCurveType(curve.type)) {
    return extractOpenAnchors(resolveCeditPoints(curve, syncHandles));
  }
  return clonePoints(curve.points);
};

const updateCurveFromAnchors = (curve: Curve, anchors: CurvePoint[]) => {
  if(isCeditCurveType(curve.type)) {
    curve.points = buildCeditFromAnchors(anchors);
  } else {
    curve.points = ensureSorted(anchors);
  }
};

const updateCeditAnchor = (
  curve: Curve,
  anchorIndex: number,
  nextAnchor: CurvePoint,
  syncHandles: (points: CurvePoint[]) => CurvePoint[]
) => {
  const points = resolveCeditPoints(curve, syncHandles);
  const next = clonePoints(points);
  const controlIndex = anchorIndex * 3;
  if(!next[controlIndex]) {
    return;
  }
  next[controlIndex] = { r: nextAnchor.r, value: nextAnchor.value };
  curve.points = syncHandles(next);
};

export const createCurvePanel = (options: CurvePanelOptions): CurvePanel => {
  const labels = {
    radius: options.labels?.radius ?? t('field.radial'),
    value: options.labels?.value ?? t('field.value')
  };
  const showPointIcons = options.showPointIcons ?? false;
  const showCeditControlPoints = options.showCeditControlPoints ?? false;
  const baseAllowAdd = options.allowAdd ?? true;
  const baseAllowRemove = options.allowRemove ?? true;
  const readOnly = options.readOnly ?? false;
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
  let ui: ReturnType<typeof createCurveEditorUi> | null = null;
  let tableRowMeta: Array<{ isHandle: boolean; anchorIndex: number; canRemove: boolean }> = [];

  const commit = (commitHistory?: boolean) => {
    options.onCommit({ commitHistory });
  };

  const handleCurveEditorChange = (editor: CurveEditor, points: CurveEditorPoint[], change: CurveEditorChange) => {
    const curve = options.getCurve();
    if(!curve) {
      return;
    }
    if(isCeditCurveType(curve.type)) {
      const next = syncCeditHandles(toCurvePoints(points));
      curve.points = next;
      editor.setPoints(toEditorPoints(next, 'cedit'), { preserveView: true });
    } else {
      curve.points = ensureSorted(toCurvePoints(points));
    }
    const evaluator = createCurveEvaluator(curve, requireWasmApi());
    editor.setCurveSampler((r) => evaluator.eval(r));
    if(change.source === 'add' || change.source === 'remove') {
      commit(true);
    } else {
      commit();
    }
  };

  const findNeighborAnchorX = (points: CurveEditorPoint[], startIndex: number, direction: number) => {
    for(let i = startIndex + direction; i >= 0 && i < points.length; i += direction) {
      if(points[i].role !== 'handle') {
        return points[i].x;
      }
    }
    return null;
  };

  const constrainCurvePoint = (index: number, next: CurveEditorPoint, current: CurveEditorPoint[]) => {
    const curve = options.getCurve();
    if(!curve || !isCeditCurveType(curve.type)) {
      const min = index > 0 ? current[index - 1].x + POINT_EPS : xRange[0];
      const max = index < current.length - 1 ? current[index + 1].x - POINT_EPS : xRange[1];
      return { x: clampRange(next.x, min, max), y: next.y };
    }
    const role = current[index]?.role;
    if(role === 'handle') {
      const viewYRange = ui!.getEditor()!.getViewRanges().y;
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

  const syncCurveEditor = (curve: Curve, viewOptions?: CurvePanelViewOptions) => {
    const editor = ensureCurveEditor();
    if(!editor) {
      return;
    }
    const isCedit = isCeditCurveType(curve.type);
    const controlPoints = isCedit ? resolveCeditPoints(curve, syncCeditHandles) : null;
    const displayPoints = isCedit ? (controlPoints ?? []) : ensureSorted(curve.points);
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

  const getCurveTableState = (curve: Curve) => {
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
      const canRemove =
        isCedit && showCeditControlPoints
          ? !isHandle && anchorPoints.length > 2 && anchorIndex > 0 && anchorIndex < anchorPoints.length - 1
          : displayPoints.length > 2 && index > 0 && index < displayPoints.length - 1;
      return { isHandle, anchorIndex, canRemove };
    });
    return { displayPoints, rowMeta };
  };

  const getCurveTableRows = (): CurvePointTableRow[] => {
    const curve = options.getCurve();
    if(!curve) {
      tableRowMeta = [];
      return [];
    }
    const state = getCurveTableState(curve);
    tableRowMeta = state.rowMeta;
    return state.displayPoints.map((point, index) => {
      const meta = state.rowMeta[index];
      const role: CurvePointRole = meta.isHandle ? 'handle' : 'anchor';
      return {
        x: point.r,
        y: point.value,
        role,
        xDisabled: meta.isHandle,
        canRemove: meta.canRemove
      };
    });
  };

  const handleTableXCommit = (
    index: number,
    value: number,
    input: HTMLInputElement,
    _viewRanges: { x: [number, number]; y: [number, number] }
  ) => {
    void _viewRanges;
    const activeCurve = options.getCurve();
    if(!activeCurve) {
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

  const handleTableYCommit = (
    index: number,
    value: number,
    input: HTMLInputElement,
    viewRanges: { x: [number, number]; y: [number, number] }
  ) => {
    const activeCurve = options.getCurve();
    if(!activeCurve) {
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

  const handleTableRemove = (index: number) => {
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

  const renderCurveTable = (viewOptions?: CurvePanelViewOptions) => {
    const curve = options.getCurve();
    if(!curve) {
      return;
    }
    syncCurveEditor(curve, viewOptions);
    ui?.renderTable();
  };

  ui = createCurveEditorUi({
    getContainer: () => options.editorContainer,
    getTypeSelect: () => document.getElementById('prop-curve-type') as HTMLSelectElement | null,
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

  const render = (viewOptions?: CurvePanelViewOptions) => {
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
    renderCurveTable({ preserveView: true });
    commit(true);
  };

  const setCurveType = (nextType: Curve['type']) => {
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
    renderCurveTable({ preserveView: true });
    commit(true);
    return true;
  };

  return { render, addAnchor, setCurveType };
};
