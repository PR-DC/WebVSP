/**
 * @file WebVSP cross section edit curve ui module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { CurveType, WasmApi } from '../types.js';
import { clampRange } from '../helpers.js';
import { buildCstAirfoilPoints, toAirfoilArray } from '../geometry/geometry-airfoils.js';
import { isCeditCurveType } from '../geometry/curve-utils.js';
import { t } from '../i18n.js';
import {
  createCurveEditorUi,
  buildCeditControlPoints,
  extractCeditAnchors,
  toCurveEditorPoints,
  fromCurveEditorPoints,
  type CurveEditorChange,
  type CurveEditor,
  type CurveEditorPoint,
  type CurvePointRole,
  type CurvePointTableRow
} from './curve-editor.js';

type EditCurveShape = {
  type?: string;
  camber?: number;
  camberLoc?: number;
  thickness?: number;
  sharpTE?: boolean;
  superEllipseN?: number;
  roundedRectRadius?: number;
  cstUpper?: number[] | null;
  cstLower?: number[] | null;
  filePoints?: Array<{ x: number; z: number }> | null;
  editCurveType?: CurveType;
  editCurvePoints?: Array<{ x: number; z: number }> | null;
};

type EditCurveUiOptions = {
  baseId: string;
  getShape: () => EditCurveShape | null;
  onMeshUpdate: () => void;
  onCommit: () => void;
  onSchedule: () => void;
  getWasmApi?: () => WasmApi | null;
  showPointIcons?: boolean;
};

type EditCurvePoint = { x: number; z: number };

type EditCurveBounds = { xRange: [number, number]; yRange: [number, number] };
const EDIT_CURVE_MIN_POINTS = 3;
const EDIT_CURVE_EPS = 1.0e-6;
const EDIT_CURVE_APPROX_POINTS = 16;
const EDIT_CURVE_APPROX_DIVS = 32;

const getEditCurveX = (point: EditCurvePoint) => point.x;
const getEditCurveY = (point: EditCurvePoint) => point.z;
const buildEditCurvePoint = (x: number, y: number): EditCurvePoint => ({ x, z: y });
const CLOSED_CEDIT = { closed: true };

const clampEditCurveValue = (value: number, range: [number, number]) => clampRange(value, range[0], range[1]);

const formatEditCurveValue = (value: number) => {
  if(!Number.isFinite(value)) {
    return '';
  }
  return value.toFixed(3);
};

const buildEditCurveCirclePoints = (count = 8) => {
  const points: Array<{ x: number; z: number }> = [];
  const steps = Math.max(EDIT_CURVE_MIN_POINTS, Math.round(count));
  for(let i = 0; i < steps; i += 1) {
    const theta = (Math.PI * 2 * i) / steps;
    points.push({ x: 0.5 * Math.cos(theta), z: 0.5 * Math.sin(theta) });
  }
  return points;
};

const stripClosedLoop = (points: Array<{ x: number; z: number }>) => {
  if(points.length < 2) {
    return points.map((point) => ({ ...point }));
  }
  const first = points[0];
  const last = points[points.length - 1];
  if(Math.abs(first.x - last.x) < EDIT_CURVE_EPS && Math.abs(first.z - last.z) < EDIT_CURVE_EPS) {
    return points.slice(0, -1).map((point) => ({ ...point }));
  }
  return points.map((point) => ({ ...point }));
};

const centerPointsX = (points: Array<{ x: number; z: number }>) => {
  if(!points.length) {
    return [];
  }
  let minX = points[0].x;
  let maxX = points[0].x;
  for(const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
  }
  const centerX = (minX + maxX) * 0.5;
  return points.map((point) => ({ x: point.x - centerX, z: point.z }));
};

const downsamplePoints = (points: Array<{ x: number; z: number }>, targetCount: number) => {
  if(points.length <= targetCount) {
    return points.map((point) => ({ ...point }));
  }
  const step = points.length / targetCount;
  const next: Array<{ x: number; z: number }> = [];
  for(let i = 0; i < targetCount; i += 1) {
    next.push({ ...points[Math.floor(i * step)] });
  }
  return next;
};

const pointsFromFloatArray = (raw: Float32Array) => {
  const points: Array<{ x: number; z: number }> = [];
  for(let i = 0; i + 1 < raw.length; i += 2) {
    const x = raw[i];
    const z = raw[i + 1];
    if(!Number.isFinite(x) || !Number.isFinite(z)) {
      continue;
    }
    points.push({ x, z });
  }
  return points;
};

const resolveApproxPoints = (shape: EditCurveShape, sourceType: string, wasmApi: WasmApi | null) => {
  if(sourceType === 'cst_airfoil') {
    return buildCstAirfoilPoints(shape.cstUpper, shape.cstLower, EDIT_CURVE_APPROX_DIVS);
  }
  if(
    (sourceType === 'af_file' || sourceType === 'file_fuse') &&
    shape.filePoints &&
    shape.filePoints.length >= EDIT_CURVE_MIN_POINTS
  ) {
    return shape.filePoints.map((point) => ({ ...point }));
  }
  if(!wasmApi) {
    return [];
  }
  const filePoints = shape.filePoints ?? [];
  const fileArray = filePoints.length ? toAirfoilArray(filePoints) : new Float32Array();
  const raw = wasmApi.build_cross_section_points(
    sourceType,
    EDIT_CURVE_APPROX_DIVS,
    shape.camber ?? 0,
    shape.camberLoc ?? 0.2,
    shape.thickness ?? 0.1,
    shape.sharpTE ?? true,
    shape.superEllipseN ?? 2,
    shape.roundedRectRadius ?? 0.1,
    fileArray
  );
  return pointsFromFloatArray(raw);
};

const buildApproxAnchors = (shape: EditCurveShape, sourceType: string, wasmApi: WasmApi | null) => {
  let points = resolveApproxPoints(shape, sourceType, wasmApi);
  if(!points.length) {
    points = buildEditCurveCirclePoints();
  } else {
    points = stripClosedLoop(points);
    points = downsamplePoints(points, EDIT_CURVE_APPROX_POINTS);
    points = centerPointsX(points);
  }
  if(points.length < EDIT_CURVE_MIN_POINTS) {
    return buildEditCurveCirclePoints();
  }
  return points;
};

const buildClosedCeditPoints = (anchors: EditCurvePoint[]) =>
  buildCeditControlPoints(anchors, getEditCurveX, getEditCurveY, buildEditCurvePoint, CLOSED_CEDIT);

const extractClosedCeditAnchors = (points: EditCurvePoint[]) =>
  extractCeditAnchors(points, getEditCurveX, getEditCurveY, buildEditCurvePoint, CLOSED_CEDIT);

const ensureEditCurvePoints = (shape: EditCurveShape) => {
  const curveType = shape.editCurveType;
  const wantsCedit = isCeditCurveType(curveType ?? 'linear');
  if(wantsCedit) {
    const points = shape.editCurvePoints ?? [];
    if(points.length < 4 || (points.length - 1) % 3 !== 0) {
      shape.editCurvePoints = buildClosedCeditPoints(buildEditCurveCirclePoints());
    }
  } else if(!shape.editCurvePoints || shape.editCurvePoints.length < EDIT_CURVE_MIN_POINTS) {
    shape.editCurvePoints = buildEditCurveCirclePoints();
  }
  return shape.editCurvePoints ?? [];
};

const seedEditCurveFromSource = (shape: EditCurveShape, sourceType: string, wasmApi: WasmApi | null) => {
  const anchors = buildApproxAnchors(shape, sourceType, wasmApi);
  if(!anchors.length) {
    return;
  }
  const curveType = shape.editCurveType ?? 'cedit';
  shape.editCurveType = curveType;
  if(isCeditCurveType(curveType ?? 'linear')) {
    shape.editCurvePoints = buildClosedCeditPoints(anchors);
  } else {
    shape.editCurvePoints = anchors;
  }
};

const fromEditorPoints = (points: CurveEditorPoint[], bounds: EditCurveBounds) =>
  fromCurveEditorPoints(points, (x, y) => ({
    x: clampEditCurveValue(x, bounds.xRange),
    z: clampEditCurveValue(y, bounds.yRange)
  }));

export const createEditCurveUi = (options: EditCurveUiOptions) => {
  const showPointIcons = options.showPointIcons ?? true;
  let ui: ReturnType<typeof createCurveEditorUi> | null = null;
  let lastShapeRef: EditCurveShape | null = null;
  let tableRowMeta: Array<{ isHandle: boolean; canRemove: boolean }> = [];
  const typeSelectId = `${options.baseId}-edit-curve-type`;
  const editorId = `${options.baseId}-edit-curve-editor`;

  const syncEditCurveEditor = (shape: EditCurveShape, viewOptions?: { preserveView?: boolean }) => {
    const points = ensureEditCurvePoints(shape);
    const shapeChanged = shape !== lastShapeRef;
    const wasCreated = !ui?.getEditor();
    const editor = ui?.ensureEditor();
    if(!editor) {
      return;
    }
    const preserveView = Boolean(viewOptions?.preserveView && !wasCreated && !shapeChanged);
    const curveType = shape.editCurveType;
    const isCedit = isCeditCurveType(curveType ?? 'linear');
    const editorRole = isCedit ? 'cedit' : 'anchor';
    const editorOptions = preserveView ? { preserveView: true } : undefined;
    editor.setInteraction({ allowAdd: !isCedit, allowRemove: !isCedit, readOnly: false });
    editor.setDrawMode(isCedit ? 'cedit' : curveType === 'pchip' ? 'pchip' : 'polyline');
    editor.setPoints(
      toCurveEditorPoints(
        points,
        (point) => point.x,
        (point) => point.z,
        editorRole
      ),
      editorOptions
    );
    editor.setCurveSampler(null);
    lastShapeRef = shape;
  };

  const addEditCurvePoint = () => {
    const shape = options.getShape();
    if(!shape) {
      return;
    }
    const isCedit = isCeditCurveType(shape.editCurveType ?? 'linear');
    if(isCedit) {
      const anchors = extractClosedCeditAnchors(ensureEditCurvePoints(shape));
      if(anchors.length) {
        let insertIndex = 0;
        let maxGap = -1;
        for(let i = 0; i < anchors.length; i += 1) {
          const nextIndex = (i + 1) % anchors.length;
          const a = anchors[i];
          const b = anchors[nextIndex];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const gap = Math.sqrt(dx * dx + dz * dz);
          if(gap > maxGap) {
            maxGap = gap;
            insertIndex = nextIndex;
          }
        }
        const prevIndex = (insertIndex - 1 + anchors.length) % anchors.length;
        const prev = anchors[prevIndex];
        const next = anchors[insertIndex] ?? anchors[0];
        anchors.splice(insertIndex, 0, {
          x: (prev.x + next.x) * 0.5,
          z: (prev.z + next.z) * 0.5
        });
        shape.editCurvePoints = buildClosedCeditPoints(anchors);
      }
    } else {
      const editPoints = ensureEditCurvePoints(shape);
      let insertIndex = 0;
      let maxGap = -1;
      for(let i = 0; i < editPoints.length; i += 1) {
        const nextIndex = (i + 1) % editPoints.length;
        const a = editPoints[i];
        const b = editPoints[nextIndex];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const gap = Math.sqrt(dx * dx + dz * dz);
        if(gap > maxGap) {
          maxGap = gap;
          insertIndex = nextIndex;
        }
      }
      const prevIndex = (insertIndex - 1 + editPoints.length) % editPoints.length;
      const prev = editPoints[prevIndex];
      const next = editPoints[insertIndex] ?? editPoints[0];
      editPoints.splice(insertIndex, 0, {
        x: (prev.x + next.x) * 0.5,
        z: (prev.z + next.z) * 0.5
      });
      shape.editCurvePoints = editPoints;
    }
    syncEditCurveEditor(shape, { preserveView: true });
    ui?.renderTable();
    options.onMeshUpdate();
    options.onCommit();
  };

  const getEditCurveTableState = (shape: EditCurveShape) => {
    const points = ensureEditCurvePoints(shape);
    const isCedit = isCeditCurveType(shape.editCurveType ?? 'linear');
    const anchorPoints = isCedit ? extractClosedCeditAnchors(points) : [];
    const rowMeta = points.map((_, index) => {
      const isHandle = isCedit && index % 3 !== 0;
      const isClosingAnchor = isCedit && index === points.length - 1;
      const isAnchor = isCedit && index % 3 === 0;
      const canRemoveAnchor = isCedit && isAnchor && !isClosingAnchor && anchorPoints.length > 2;
      const canRemove = isCedit ? canRemoveAnchor : points.length > EDIT_CURVE_MIN_POINTS;
      return { isHandle, canRemove };
    });
    return { points, isCedit, anchorPoints, rowMeta };
  };

  const getEditCurveTableRows = (): CurvePointTableRow[] => {
    const shape = options.getShape();
    if(!shape) {
      tableRowMeta = [];
      return [];
    }
    const state = getEditCurveTableState(shape);
    tableRowMeta = state.rowMeta;
    return state.points.map((point, index) => {
      const meta = state.rowMeta[index];
      const role: CurvePointRole = meta.isHandle ? 'handle' : 'anchor';
      return {
        x: point.x,
        y: point.z,
        role,
        canRemove: meta.canRemove
      };
    });
  };

  const syncClosure = (points: Array<{ x: number; z: number }>, isCedit: boolean) => {
    if(!isCedit || points.length < 4) {
      return;
    }
    const lastIndex = points.length - 1;
    points[lastIndex] = { ...points[0] };
  };

  const updateEditCurvePoints = (shape: EditCurveShape, nextPoints: EditCurvePoint[]) => {
    const isCedit = isCeditCurveType(shape.editCurveType ?? 'linear');
    syncClosure(nextPoints, isCedit);
    shape.editCurvePoints = nextPoints;
    syncEditCurveEditor(shape, { preserveView: true });
    options.onMeshUpdate();
    options.onCommit();
  };

  const handleTableXCommit = (
    index: number,
    value: number,
    input: HTMLInputElement,
    viewRanges: { x: [number, number]; y: [number, number] }
  ) => {
    const activeShape = options.getShape();
    if(!activeShape) {
      return false;
    }
    const editPoints = ensureEditCurvePoints(activeShape);
    if(!editPoints[index]) {
      return false;
    }
    editPoints[index].x = clampEditCurveValue(value, viewRanges.x);
    input.value = editPoints[index].x.toString();
    updateEditCurvePoints(activeShape, editPoints);
    return !input.classList.contains('scrubbing');
  };

  const handleTableYCommit = (
    index: number,
    value: number,
    input: HTMLInputElement,
    viewRanges: { x: [number, number]; y: [number, number] }
  ) => {
    const activeShape = options.getShape();
    if(!activeShape) {
      return false;
    }
    const editPoints = ensureEditCurvePoints(activeShape);
    if(!editPoints[index]) {
      return false;
    }
    editPoints[index].z = clampEditCurveValue(value, viewRanges.y);
    input.value = editPoints[index].z.toString();
    updateEditCurvePoints(activeShape, editPoints);
    return !input.classList.contains('scrubbing');
  };

  const handleTableRemove = (index: number) => {
    const activeShape = options.getShape();
    if(!activeShape) {
      return false;
    }
    const meta = tableRowMeta[index];
    if(!meta?.canRemove) {
      return false;
    }
    const points = ensureEditCurvePoints(activeShape);
    const isCedit = isCeditCurveType(activeShape.editCurveType ?? 'linear');
    if(isCedit) {
      const anchorIndex = Math.floor(index / 3);
      const anchors = extractClosedCeditAnchors(points);
      anchors.splice(anchorIndex, 1);
      updateEditCurvePoints(activeShape, buildClosedCeditPoints(anchors));
      return true;
    }
    const nextPoints = points.map((pt) => ({ ...pt }));
    nextPoints.splice(index, 1);
    updateEditCurvePoints(activeShape, nextPoints);
    return true;
  };

  const handleEditCurveChange = (editor: CurveEditor, points: CurveEditorPoint[], change: CurveEditorChange) => {
    const shape = options.getShape();
    if(!shape) {
      return;
    }
    const curveType = shape.editCurveType;
    const isCedit = isCeditCurveType(curveType ?? 'linear');
    const editorRole = isCedit ? 'cedit' : 'anchor';
    const viewRanges = editor.getViewRanges();
    const nextPoints = fromEditorPoints(points, {
      xRange: viewRanges.x,
      yRange: viewRanges.y
    });
    if(isCedit && nextPoints.length >= 4) {
      const lastIndex = nextPoints.length - 1;
      nextPoints[lastIndex] = { ...nextPoints[0] };
      editor.setPoints(
        toCurveEditorPoints(
          nextPoints,
          (point) => point.x,
          (point) => point.z,
          editorRole
        ),
        { preserveView: true }
      );
    }
    shape.editCurvePoints = nextPoints;
    options.onMeshUpdate();
    if(change.commit) {
      options.onCommit();
    } else {
      options.onSchedule();
    }
  };

  ui = createCurveEditorUi({
    getContainer: () => {
      const container = document.getElementById(editorId) as HTMLElement | null;
      if(container) {
        container.classList.add('curve-editor-tall');
      }
      return container;
    },
    getTypeSelect: () => document.getElementById(typeSelectId) as HTMLSelectElement | null,
    pointPanel: {
      labels: { x: t('field.x'), y: t('field.y') },
      showPointIcons,
      onAdd: () => addEditCurvePoint()
    },
    editorOptions: {
      maintainAspect: true,
      limitX: false,
      limitY: false,
      allowAdd: true,
      allowRemove: true,
      minPoints: EDIT_CURVE_MIN_POINTS,
      drawMode: 'polyline',
      closed: true,
      tooltipLabel: (x, y) => `x: ${formatEditCurveValue(x)}  y: ${formatEditCurveValue(y)}`
    },
    onChange: handleEditCurveChange,
    table: {
      labels: { x: t('field.x'), y: t('field.y') },
      showPointIcons,
      getRows: getEditCurveTableRows,
      onXCommit: handleTableXCommit,
      onYCommit: handleTableYCommit,
      onRemove: handleTableRemove
    }
  });

  const resetEditCurveFromSource = (shape: EditCurveShape, sourceType: string | null | undefined) => {
    if(!shape || !sourceType || sourceType === 'edit_curve') {
      return;
    }
    const wasmApi = options.getWasmApi ? options.getWasmApi() : null;
    seedEditCurveFromSource(shape, sourceType, wasmApi);
  };

  const applyEditCurveInputs = (shape: EditCurveShape) => {
    const typeSelect = document.getElementById(typeSelectId) as HTMLSelectElement | null;
    if(typeSelect) {
      const curveType = shape.editCurveType ?? 'cedit';
      typeSelect.value = curveType;
    }
    ensureEditCurvePoints(shape);
    syncEditCurveEditor(shape, { preserveView: true });
    ui?.renderTable();
  };

  const attachEditCurveHandlers = () => {
    const editCurveType = document.getElementById(typeSelectId) as HTMLSelectElement | null;
    editCurveType?.addEventListener('change', () => {
      const shape = options.getShape();
      if(!shape) {
        return;
      }
      const prevType = shape.editCurveType ?? 'cedit';
      const next = editCurveType.value === 'pchip' ? 'pchip' : editCurveType.value === 'cedit' ? 'cedit' : 'linear';
      const wasCedit = isCeditCurveType(prevType ?? 'linear');
      const willCedit = isCeditCurveType(next);
      if(wasCedit !== willCedit) {
        const points = ensureEditCurvePoints(shape);
        if(willCedit) {
          shape.editCurvePoints = buildClosedCeditPoints(points);
        } else {
          shape.editCurvePoints = extractClosedCeditAnchors(points);
        }
      }
      shape.editCurveType = next as CurveType;
      ensureEditCurvePoints(shape);
      syncEditCurveEditor(shape, { preserveView: true });
      ui?.renderTable();
      options.onMeshUpdate();
      options.onCommit();
    });
  };

  const resetView = () => {
    window.requestAnimationFrame(() => {
      ui?.resetView();
    });
  };

  return { applyEditCurveInputs, attachEditCurveHandlers, resetEditCurveFromSource, resetView };
};
