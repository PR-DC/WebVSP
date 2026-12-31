/**
 * @file WebVSP curve editor module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').CurvePoint} CurvePoint */
import { buildCeditFromAnchors, extractCeditAnchors as extractOpenCeditAnchors } from '../geometry/curve-utils.js';
import { bindNumberInputCommit, clampRange } from '../helpers.js';
import { t } from '../i18n.js';

/**
 * @typedef {object} CurveEditorPoint
 * @property {number} x
 * @property {number} y
 * @property {'anchor' | 'handle'} [role]
 */

/**
 * @typedef {object} CurveEditorChange
 * @property {boolean} commit
 * @property {'drag' | 'add' | 'remove'} source
 * @property {number} [index]
 */

/**
 * @typedef {object} CurveEditorPointPanelOptions
 * @property {{ x: string; y: string }} labels
 * @property {boolean} [showPointIcons]
 * @property {boolean} [showTitle]
 * @property {string} [titleKey]
 * @property {string} [title]
 * @property {boolean} [showAddButton]
 * @property {string} [addLabelKey]
 * @property {string} [addLabel]
 * @property {() => void} [onAdd]
 */

/**
 * @typedef {object} CurveEditorOptions
 * @property {HTMLElement} container
 * @property {[number, number]} [xRange]
 * @property {[number, number]} [yRange]
 * @property {number} [padding]
 * @property {number} [pointRadius]
 * @property {number} [curveSamples]
 * @property {boolean} [allowAdd]
 * @property {boolean} [allowRemove]
 * @property {number} [minPoints]
 * @property {boolean} [readOnly]
 * @property {boolean} [maintainAspect]
 * @property {boolean} [fitToPoints]
 * @property {number} [aspectRatio]
 * @property {{ width: number; height: number }} [aspectSize]
 * @property {boolean} [limitX]
 * @property {boolean} [limitY]
 * @property {HTMLElement[]} [leftControls]
 * @property {HTMLElement[]} [rightControls]
 * @property {CurveEditorPointPanelOptions} [pointPanel]
 * @property {'curve' | 'polyline' | 'cedit' | 'pchip'} [drawMode]
 * @property {boolean} [closed]
 * @property {(x: number, y: number) => string} [tooltipLabel]
 * @property {(index: number, next: CurveEditorPoint, points: CurveEditorPoint[]) => CurveEditorPoint} [constrainPoint]
 * @property {(points: CurveEditorPoint[], change: CurveEditorChange) => void} [onChange]
 */

/**
 * @typedef {object} CurveEditorViewOptions
 * @property {boolean} [preserveView]
 */

/**
 * @typedef {object} CurveEditor
 * @property {(points: CurveEditorPoint[], options?: CurveEditorViewOptions) => void} setPoints
 * @property {(sampler: ((x: number) => number) | null) => void} setCurveSampler
 * @property {() => { x: [number, number]; y: [number, number] }} getViewRanges
 * @property {() => void} resetView
 * @property {(options: { allowAdd?: boolean; allowRemove?: boolean; readOnly?: boolean }) => void} setInteraction
 * @property {(mode: CurveEditorOptions['drawMode']) => void} setDrawMode
 * @property {(rows: CurvePointTableRow[], options?: Partial<Omit<CurvePointTableOptions, 'container'>>) => void} setPointTable
 * @property {() => void} redraw
 * @property {() => void} destroy
 */

/**
 * @typedef {object} CurveEditorUiTableAdapter
 * @property {{ x: string; y: string }} labels
 * @property {boolean} [showPointIcons]
 * @property {() => CurvePointTableRow[] | null} getRows
 * @property {( index: number, value: number, input: HTMLInputElement, viewRanges: { x: [number, number]; y: [number, number] } ) => boolean | void} [onXCommit]
 * @property {( index: number, value: number, input: HTMLInputElement, viewRanges: { x: [number, number]; y: [number, number] } ) => boolean | void} [onYCommit]
 * @property {(index: number) => boolean | void} [onRemove]
 * @property {() => void} [onScrubEnd]
 */

/**
 * @typedef {object} CurveEditorUiOptions
 * @property {() => HTMLElement | null} getContainer
 * @property {() => HTMLSelectElement | null} [getTypeSelect]
 * @property {(container: HTMLElement) => void} [onContainer]
 * @property {CurveEditorPointPanelOptions} [pointPanel]
 * @property {Omit<CurveEditorOptions, 'container' | 'leftControls' | 'pointPanel' | 'onChange'>} [editorOptions]
 * @property {(editor: CurveEditor, points: CurveEditorPoint[], change: CurveEditorChange) => void} [onChange]
 * @property {CurveEditorUiTableAdapter} [table]
 */

/**
 * @typedef {object} CurveEditorUi
 * @property {() => CurveEditor | null} ensureEditor
 * @property {() => CurveEditor | null} getEditor
 * @property {() => void} renderTable
 * @property {() => void} resetView
 */

/**
 * @typedef {'anchor' | 'handle'} CurvePointRole
 */

/**
 * @typedef {object} CurvePointTableRow
 * @property {number} x
 * @property {number} y
 * @property {CurvePointRole} [role]
 * @property {boolean} [xDisabled]
 * @property {boolean} [yDisabled]
 * @property {string} [xStep]
 * @property {string} [yStep]
 * @property {boolean} [canRemove]
 */

/**
 * @typedef {object} CurvePointTableOptions
 * @property {HTMLElement} container
 * @property {{ x: string; y: string }} labels
 * @property {boolean} [showPointIcons]
 * @property {(index: number, value: number, input: HTMLInputElement) => void} [onXCommit]
 * @property {(index: number, value: number, input: HTMLInputElement) => void} [onYCommit]
 * @property {(index: number) => void} [onRemove]
 * @property {() => void} [onScrubEnd]
 */

/**
 * @typedef {'anchor' | 'cedit' | 'none'} CurveEditorRoleMode
 */

/**
 * Manages curve rendering, point editing and its linked coordinate table.
 */
class WEBVSP_CURVE_EDITOR {

  /**
   * Maps stored curve points to the editable coordinate representation.
   * @template T
   * @param {T[]} points
   * @param {(point: T) => number} getX
   * @param {(point: T) => number} getY
   * @param {CurveEditorRoleMode} [roleMode]
   * @returns {CurveEditorPoint[]}
   */
  static toCurveEditorPoints(
    points,
    getX,
    getY,
    roleMode = 'none'
  ) {
    return points.map((point, index) => {

      /**
       * @type {CurvePointRole | undefined}
       */
      let role;
      if(roleMode === 'cedit') {
        role = index % 3 === 0 ? 'anchor' : 'handle';
      } else if(roleMode === 'anchor') {
        role = 'anchor';
      }
      return { x: getX(point), y: getY(point), role };
    });
  }

  /**
   * Maps edited points back to the stored curve representation.
   * @template T
   * @param {CurveEditorPoint[]} points
   * @param {(x: number, y: number) => T} buildPoint
   * @returns {T[]}
   */
  static fromCurveEditorPoints(points, buildPoint) {
    return points.map((point) => buildPoint(point.x, point.y));
  }

  /**
   * Converts the supplied coordinates to design curve points.
   * @template T
   * @param {T[]} points
   * @param {(point: T) => number} getX
   * @param {(point: T) => number} getY
   * @returns {CurvePoint[]}
   */
  static toCurvePoints(points, getX, getY) {
    return points.map((point) => ({ r: getX(point), value: getY(point) }));
  }

  /**
   * Converts design curve points back to the caller’s coordinate format.
   * @template T
   * @param {CurvePoint[]} points
   * @param {(x: number, y: number) => T} build
   * @returns {T[]}
   */
  static fromCurvePoints(points, build) {
    return points.map((point) => build(point.r, point.value));
  }

  /**
   * Builds the editable curve control points.
   * @template T
   * @param {T[]} anchors
   * @param {(point: T) => number} getX
   * @param {(point: T) => number} getY
   * @param {(x: number, y: number) => T} build
   * @param {CeditPointOptions} [options]
   * @returns {T[]}
   */
  static buildCeditControlPoints(
    anchors,
    getX,
    getY,
    build,
    options
  ) {
    const closed = options?.closed ?? false;
    if(!closed) {
      const curveAnchors = toCurvePoints(anchors, getX, getY);
      return fromCurvePoints(buildCeditFromAnchors(curveAnchors), build);
    }
    if(anchors.length < 2) {
      return anchors.map((point) => build(getX(point), getY(point)));
    }
    const anchorPoints = anchors.map((point) => ({ x: getX(point), y: getY(point) }));
    const count = anchorPoints.length;
    const tangents = anchorPoints.map((_, index) => {
      const prev = anchorPoints[(index - 1 + count) % count];
      const next = anchorPoints[(index + 1) % count];
      return {
        x: (next.x - prev.x) * 0.5,
        y: (next.y - prev.y) * 0.5
      };
    });

    /**
     * @type {Array<{ x: number; y: number }>}
     */
    const ctrl = [];
    for(let i = 0; i < count; i += 1) {
      const p0 = anchorPoints[i];
      const p1 = anchorPoints[(i + 1) % count];
      const t0 = tangents[i];
      const t1 = tangents[(i + 1) % count];
      const h1 = { x: p0.x + t0.x / 3, y: p0.y + t0.y / 3 };
      const h2 = { x: p1.x - t1.x / 3, y: p1.y - t1.y / 3 };
      if(i === 0) {
        ctrl.push({ ...p0 });
      }
      ctrl.push(h1, h2, { ...p1 });
    }
    return ctrl.map((point) => build(point.x, point.y));
  }

  /**
   * Extracts the editable curve anchors.
   * @template T
   * @param {T[]} points
   * @param {(point: T) => number} getX
   * @param {(point: T) => number} getY
   * @param {(x: number, y: number) => T} build
   * @param {CeditPointOptions} [options]
   * @returns {T[]}
   */
  static extractCeditAnchors(
    points,
    getX,
    getY,
    build,
    options
  ) {
    const closed = options?.closed ?? false;
    if(!closed) {
      const curvePoints = toCurvePoints(points, getX, getY);
      return fromCurvePoints(extractOpenCeditAnchors(curvePoints), build);
    }
    const eps = options?.eps ?? CEDIT_EPS;

    /**
     * @type {Array<{ x: number; y: number }>}
     */
    const anchors = [];
    for(let i = 0; i < points.length; i += 3) {
      const point = points[i];
      if(!point) {
        continue;
      }
      anchors.push({ x: getX(point), y: getY(point) });
    }
    if(!anchors.length && points[0]) {
      anchors.push({ x: getX(points[0]), y: getY(points[0]) });
    }
    if(anchors.length > 1) {
      const first = anchors[0];
      const last = anchors[anchors.length - 1];
      if(Math.abs(first.x - last.x) < eps && Math.abs(first.y - last.y) < eps) {
        anchors.pop();
      }
    }
    return anchors.map((point) => build(point.x, point.y));
  }

  /**
   * Refreshes the curve after a coordinate scrub gesture.
   * @param {HTMLInputElement | null} input
   * @param {() => void} [onScrubEnd]
   * @returns {void}
   */
  static bindScrubRefresh(input, onScrubEnd) {
    if(!input || !onScrubEnd) {
      return;
    }
    let scrubbed = false;
    input.addEventListener('input', () => {
      if(input.classList.contains('scrubbing')) {
        scrubbed = true;
      }
    });
    input.addEventListener('change', () => {
      if(scrubbed && !input.classList.contains('scrubbing')) {
        scrubbed = false;
        onScrubEnd();
      }
    });
  }

  /**
   * Renders the curve point table.
   * @param {CurvePointTableRow[]} rows
   * @param {CurvePointTableOptions} options
   * @returns {void}
   */
  static renderCurvePointTable(rows, options) {
    const table = options.container;
    table.innerHTML = '';

    const showPointIcons = options.showPointIcons ?? false;
    table.classList.toggle('has-icons', showPointIcons);

    const header = document.createElement('div');
    header.className = 'prop-curve-header';
    const headerLabels = [options.labels.x, options.labels.y, ''];
    const labels = showPointIcons ? ['', ...headerLabels] : headerLabels;
    labels.forEach((text) => {
      const cell = document.createElement('div');
      cell.textContent = text;
      header.appendChild(cell);
    });
    table.appendChild(header);

    rows.forEach((row, index) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'prop-curve-row';

      if(showPointIcons) {
        const icon = document.createElement('span');
        const role = row.role ?? 'anchor';
        icon.className = `curve-point-icon ${role}`;
        rowEl.appendChild(icon);
      }

      const xInput = document.createElement('input');
      xInput.type = 'number';
      xInput.step = row.xStep ?? '0.001';
      xInput.value = row.x.toString();
      if(row.xDisabled) {
        xInput.disabled = true;
      }
      bindScrubRefresh(xInput, options.onScrubEnd);
      bindNumberInputCommit(xInput, (value) => {
        options.onXCommit?.(index, value, xInput);
      });

      const yInput = document.createElement('input');
      yInput.type = 'number';
      yInput.step = row.yStep ?? '0.001';
      yInput.value = row.y.toString();
      if(row.yDisabled) {
        yInput.disabled = true;
      }
      bindScrubRefresh(yInput, options.onScrubEnd);
      bindNumberInputCommit(yInput, (value) => {
        options.onYCommit?.(index, value, yInput);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'geom-button curve-remove-button';
      removeBtn.dataset.i18nAriaLabel = 'context.delete';
      removeBtn.dataset.i18nTitle = 'context.delete';
      removeBtn.setAttribute('aria-label', t('context.delete'));
      removeBtn.setAttribute('title', t('context.delete'));
      const canRemove = row.canRemove ?? true;
      removeBtn.disabled = !canRemove;
      if(canRemove) {
        removeBtn.addEventListener('click', () => {
          options.onRemove?.(index);
        });
      }

      rowEl.appendChild(xInput);
      rowEl.appendChild(yInput);
      rowEl.appendChild(removeBtn);
      table.appendChild(rowEl);
    });
  }

  /**
   * Finds the interpolation selector associated with the current curve.
   * @param {HTMLSelectElement | null} select
   * @returns {HTMLSelectElement | null}
   */
  static resolveCurveTypeSelect(select) {
    if(!select) {
      return null;
    }
    const field = select.closest('.field');
    select.classList.add('geom-select', 'curve-editor-select');
    const label = t('field.curveType');
    select.setAttribute('aria-label', label);
    select.setAttribute('title', label);
    select.setAttribute('data-i18n-aria-label', 'field.curveType');
    select.setAttribute('data-i18n-title', 'field.curveType');
    select.remove();
    field?.remove();
    return select;
  }

  /**
   * Resolves the range.
   * @param {[number, number] | undefined} range
   * @param {[number, number]} fallback
   * @returns {[number, number]}
   */
  static resolveRange(range, fallback) {
    if(!range) {
      return fallback;
    }
    const [min, max] = range;
    if(!Number.isFinite(min) || !Number.isFinite(max)) {
      return fallback;
    }
    if(max <= min) {
      return [min, min + 1];
    }
    return [min, max];
  }

  /**
   * Reads the computed CSS custom property used for curve styling.
   * @param {HTMLElement} element
   * @param {string} name
   * @param {string} fallback
   * @returns {string}
   */
  static getCssVar(element, name, fallback) {
    const value = getComputedStyle(element).getPropertyValue(name).trim();
    return value || fallback;
  }

  /**
   * Selects a readable interval for the curve editor grid.
   * @param {number} span
   * @param {number} maxTicks
   * @returns {number}
   */
  static niceStep(span, maxTicks) {
    if(!Number.isFinite(span) || span <= 0) {
      return 1;
    }
    const rough = span / Math.max(1, maxTicks);
    const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
    const normalized = rough / magnitude;
    let step = 1;
    if(normalized < 1.5) {
      step = 1;
    } else if(normalized < 3) {
      step = 2;
    } else if(normalized < 7) {
      step = 5;
    } else {
      step = 10;
    }
    return step * magnitude;
  }

  /**
   * Formats the tick value.
   * @param {number} value
   * @param {number} step
   * @returns {string}
   */
  static formatTickValue(value, step) {
    if(!Number.isFinite(value)) {
      return '-';
    }
    const decimals = Math.max(0, Math.min(4, Math.ceil(-Math.log10(step))));
    return value.toFixed(decimals);
  }

  /**
   * Formats the hover value.
   * @param {number} value
   * @param {number} span
   * @returns {string}
   */
  static formatHoverValue(value, span) {
    if(!Number.isFinite(value)) {
      return '-';
    }
    const absSpan = Math.abs(span);
    let decimals = 3;
    if(absSpan >= 100) {
      decimals = 1;
    } else if(absSpan >= 10) {
      decimals = 2;
    } else if(absSpan >= 1) {
      decimals = 3;
    } else {
      decimals = 4;
    }
    return value.toFixed(decimals);
  }

  /**
   * Creates the curve editor.
   * @param {CurveEditorOptions} options
   * @returns {CurveEditor}
   */
  static createCurveEditor(options) {
    const container = options.container;
    const canvas = document.createElement('canvas');
    canvas.className = 'curve-editor-canvas';
    container.appendChild(canvas);
    const tooltip = document.createElement('div');
    tooltip.className = 'curve-editor-tooltip hidden';
    container.appendChild(tooltip);
    const controls = document.createElement('div');
    controls.className = 'curve-editor-controls';
    const controlsLeft = document.createElement('div');
    controlsLeft.className = 'curve-editor-controls-left';
    const controlsRight = document.createElement('div');
    controlsRight.className = 'curve-editor-controls-right';

    /**
     * @param {string} labelKey
     * @param {string} [pathD]
     * @param {string} [glyph]
     */
    const createIconButton = (labelKey, pathD, glyph) => {
      const label = t(labelKey);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'geom-button curve-zoom-button';
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
      button.setAttribute('data-i18n-title', labelKey);
      button.setAttribute('data-i18n-aria-label', labelKey);
      if(glyph) {
        const span = document.createElement('span');
        span.className = 'curve-zoom-glyph';
        span.textContent = glyph;
        button.appendChild(span);
      } else if(pathD) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathD);
        icon.appendChild(path);
        button.appendChild(icon);
      }
      return button;
    };
    const zoomInBtn = createIconButton(
      'action.zoomIn',
      'M12 5c.552 0 1 .448 1 1v5h5c.552 0 1 .448 1 1s-.448 1-1 1h-5v5c0 .552-.448 1-1 1s-1-.448-1-1v-5H6c-.552 0-1-.448-1-1s.448-1 1-1h5V6c0-.552.448-1 1-1Z'
    );
    const zoomOutBtn = createIconButton(
      'action.zoomOut',
      'M6 12c0-.552.448-1 1-1h10c.552 0 1 .448 1 1s-.448 1-1 1H7c-.552 0-1-.448-1-1Z'
    );
    const resetZoomBtn = createIconButton('button.resetView', undefined, '↺');
    zoomInBtn.dataset.curveZoom = 'in';
    zoomOutBtn.dataset.curveZoom = 'out';
    resetZoomBtn.dataset.curveZoom = 'reset';
    if(options.leftControls) {
      options.leftControls.forEach((control) => {
        controlsLeft.appendChild(control);
      });
    }
    controlsRight.append(zoomOutBtn, zoomInBtn, resetZoomBtn);
    if(options.rightControls) {
      options.rightControls.forEach((control) => {
        controlsRight.appendChild(control);
      });
    }
    controls.append(controlsLeft, controlsRight);
    container.appendChild(controls);
    const pointPanel = options.pointPanel;
    const pointPanelDefaults = pointPanel
      ? { labels: pointPanel.labels, showPointIcons: pointPanel.showPointIcons }
      : { labels: { x: 'x', y: 'y' }, showPointIcons: false };

    /**
     * @type {HTMLDivElement | null}
     */
    let pointPanelRoot = null;

    /**
     * @type {HTMLDivElement | null}
     */
    let pointTable = null;

    /**
     * @type {HTMLButtonElement | null}
     */
    let pointAddButton = null;

    const createPointPanel = () => {
      if(!pointPanel) {
        return;
      }
      const panel = document.createElement('div');
      panel.className = 'curve-editor-points';
      if(pointPanel.showTitle ?? true) {
        const titleKey = pointPanel.titleKey ?? 'panel.curvePoints';
        const title = document.createElement('div');
        title.className = 'panel-title';
        title.setAttribute('data-i18n', titleKey);
        title.textContent = pointPanel.title ?? t(titleKey);
        panel.appendChild(title);
      }
      pointTable = document.createElement('div');
      pointTable.className = 'prop-curve-table';
      panel.appendChild(pointTable);
      if(pointPanel.showAddButton ?? true) {
        const addWrap = document.createElement('div');
        addWrap.className = 'prop-curve-add';
        pointAddButton = document.createElement('button');
        pointAddButton.type = 'button';
        pointAddButton.className = 'geom-button';
        const addKey = pointPanel.addLabelKey ?? 'action.addPoint';
        pointAddButton.setAttribute('data-i18n', addKey);
        pointAddButton.textContent = pointPanel.addLabel ?? t(addKey);
        if(pointPanel.onAdd) {
          pointAddButton.addEventListener('click', () => {
            if(!pointAddButton?.disabled) {
              pointPanel.onAdd?.();
            }
          });
        }
        pointAddButton.disabled = Boolean(options.readOnly) || !pointPanel.onAdd;
        addWrap.appendChild(pointAddButton);
        panel.appendChild(addWrap);
      }
      if(container.parentElement) {
        container.insertAdjacentElement('afterend', panel);
      } else {
        container.appendChild(panel);
      }
      pointPanelRoot = panel;
    };
    createPointPanel();

    /**
     * @param {CurvePointTableRow[]} rows
     * @param {Partial<Omit<CurvePointTableOptions, 'container'>>} [tableOptions]
     */
    const renderPointTable = (
      rows,
      tableOptions
    ) => {
      if(!pointTable) {
        return;
      }
      renderCurvePointTable(rows, {
        ...pointPanelDefaults,
        ...tableOptions,
        container: pointTable
      });
    };
    const ctx = canvas.getContext('2d');
    if(!ctx) {
      const fallbackX = resolveRange(options.xRange, [0, 1]);
      const fallbackY = resolveRange(options.yRange, [0, 1]);
      return {
        setPoints: (_points, _options) => {},
        setCurveSampler: () => {},
        getViewRanges: () => ({ x: [...fallbackX], y: [...fallbackY] }),
        resetView: () => {},
        setInteraction: () => {},
        setDrawMode: () => {},
        setPointTable: renderPointTable,
        redraw: () => {},
        destroy: () => {
          canvas.remove();
          tooltip.remove();
          controls.remove();
          pointPanelRoot?.remove();
        }
      };
    }

    const basePadding = options.padding ?? 20;
    const topPadding = 4;
    const pointRadius = options.pointRadius ?? 4;
    const curveSamples = options.curveSamples ?? 120;
    const PCHIP_EPS = 1.0e-6;
    const minPoints = Math.max(2, options.minPoints ?? 2);
    const axisLabelSpacing = 48;
    const axisLabelSpacingY = 36;

    let allowAdd = options.allowAdd ?? true;
    let allowRemove = options.allowRemove ?? true;
    let readOnly = options.readOnly ?? false;
    const maintainAspect = options.maintainAspect ?? true;
    const fitToPoints = options.fitToPoints ?? true;
    const limitX = options.limitX ?? true;
    const limitY = options.limitY ?? true;
    let drawMode = options.drawMode ?? 'curve';
    let closed = options.closed ?? false;
    const tooltipLabel = options.tooltipLabel;

    /**
     * @type {[number, number]}
     */
    let xRange = resolveRange(options.xRange, [0, 1]);

    /**
     * @type {[number, number]}
     */
    let yRange = resolveRange(options.yRange, [0, 1]);

    /**
     * @type {[number, number]}
     */
    let viewXRange = [...xRange];

    /**
     * @type {[number, number]}
     */
    let viewYRange = [...yRange];

    const updatePointPanelState = () => {
      if(!pointAddButton) {
        return;
      }
      pointAddButton.disabled = readOnly || !pointPanel?.onAdd;
    };
    updatePointPanelState();

    const resolveAxisFont = () => `10px ${getComputedStyle(container).fontFamily || 'Segoe UI'}`;

    const getTargetAspect = () => {
      if(Number.isFinite(options.aspectRatio) && (options.aspectRatio ?? 0) > 0) {
        return Math.max(1.0e-6, options.aspectRatio);
      }
      const rect = canvas.getBoundingClientRect();
      const targetWidth = (options.aspectSize?.width ?? rect.width) - basePadding * 2;
      const targetHeight = (options.aspectSize?.height ?? rect.height) - basePadding - topPadding;
      return Math.max(1.0e-6, targetWidth / Math.max(1.0e-6, targetHeight));
    };

    /**
     * @param {[number, number]} range
     * @param {[number, number]} domain
     */
    const clampRangeToDomain = (range, domain) => {
      let [min, max] = range;
      const span = Math.max(max - min, 1.0e-6);
      const domSpan = Math.max(domain[1] - domain[0], 1.0e-6);
      if(span >= domSpan) {
        return [domain[0], domain[1]];
      }
      if(min < domain[0]) {
        min = domain[0];
        max = min + span;
      }
      if(max > domain[1]) {
        max = domain[1];
        min = max - span;
      }
      return [min, max];
    };

    /**
     * @param {[number, number]} nextX
     * @param {[number, number]} nextY
     * @param {{ x: number; y: number }} [anchor]
     */
    const setViewRanges = (nextX, nextY, anchor) => {
      let xMin = Math.min(nextX[0], nextX[1]);
      let xMax = Math.max(nextX[0], nextX[1]);
      let yMin = Math.min(nextY[0], nextY[1]);
      let yMax = Math.max(nextY[0], nextY[1]);
      if(maintainAspect) {
        const aspect = getTargetAspect();
        let spanX = Math.max(xMax - xMin, 1.0e-6);
        let spanY = Math.max(yMax - yMin, 1.0e-6);
        let centerX = anchor?.x ?? (xMin + xMax) * 0.5;
        let centerY = anchor?.y ?? (yMin + yMax) * 0.5;
        if(spanX / spanY > aspect) {
          spanY = spanX / aspect;
        } else {
          spanX = spanY * aspect;
        }
        if(limitX || limitY) {
          const domainSpanX = limitX ? Math.max(xRange[1] - xRange[0], 1.0e-6) : Number.POSITIVE_INFINITY;
          const domainSpanY = limitY ? Math.max(yRange[1] - yRange[0], 1.0e-6) : Number.POSITIVE_INFINITY;
          const maxSpanY = Math.min(domainSpanY, domainSpanX / aspect);
          const maxSpanX = maxSpanY * aspect;
          if(spanY > maxSpanY) {
            spanY = maxSpanY;
            spanX = maxSpanX;
          }
        }
        const halfX = spanX * 0.5;
        const halfY = spanY * 0.5;
        if(limitX) {
          centerX = clamp(centerX, xRange[0] + halfX, xRange[1] - halfX);
        }
        if(limitY) {
          centerY = clamp(centerY, yRange[0] + halfY, yRange[1] - halfY);
        }
        xMin = centerX - halfX;
        xMax = centerX + halfX;
        yMin = centerY - halfY;
        yMax = centerY + halfY;
      } else {
        if(limitX) {
          [xMin, xMax] = clampRangeToDomain([xMin, xMax], xRange);
        }
        if(limitY) {
          [yMin, yMax] = clampRangeToDomain([yMin, yMax], yRange);
        }
      }
      viewXRange = [xMin, xMax];
      viewYRange = [yMin, yMax];
      scheduleDraw();
    };

    const getViewRanges = () => ({
      x: viewXRange,
      y: viewYRange
    });

    /**
     * @param {ReturnType<typeof getLayout>} layout
     * @param {() => void} drawFn
     */
    const withPlotClip = (layout, drawFn) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.paddingLeft, layout.paddingTop, layout.innerWidth, layout.innerHeight);
      ctx.clip();
      drawFn();
      ctx.restore();
    };

    /**
     * @param {number} factor
     * @param {number} [anchorX]
     * @param {number} [anchorY]
     */
    const zoomViewRanges = (factor, anchorX, anchorY) => {
      const view = getViewRanges();
      const ax = anchorX ?? (view.x[0] + view.x[1]) * 0.5;
      const ay = anchorY ?? (view.y[0] + view.y[1]) * 0.5;

      /**
       * @param {[number, number]} range
       * @param {number} anchor
       */
      const scaleRange = (range, anchor) => {
        const span = Math.max(range[1] - range[0], 1.0e-6);
        const nextSpan = Math.max(span * factor, 1.0e-6);
        const t = (anchor - range[0]) / span;
        const min = anchor - nextSpan * t;
        return [min, min + nextSpan];
      };
      const nextX = scaleRange(view.x, ax);
      const nextY = scaleRange(view.y, ay);
      const anchor = maintainAspect ? undefined : { x: ax, y: ay };
      setViewRanges(nextX, nextY, anchor);
    };
    const resetViewRanges = () => {
      const spanX = xRange[1] - xRange[0];
      const spanY = yRange[1] - yRange[0];
      const centerX = (xRange[0] + xRange[1]) * 0.5;
      const centerY = (yRange[0] + yRange[1]) * 0.5;
      if(maintainAspect) {
        const span = Math.max(spanX, spanY, 1.0e-6);

        /**
         * @type {[number, number]}
         */
        const nextX = [centerX - span * 0.5, centerX + span * 0.5];

        /**
         * @type {[number, number]}
         */
        const nextY = [centerY - span * 0.5, centerY + span * 0.5];
        setViewRanges(nextX, nextY, { x: centerX, y: centerY });
      } else {
        setViewRanges([...xRange], [...yRange], { x: centerX, y: centerY });
      }
    };

    const fitViewToPoints = () => {
      if(!points.length) {
        resetViewRanges();
        return;
      }
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      points.forEach((point) => {
        if(!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
          return;
        }
        minX = Math.min(minX, point.x);
        maxX = Math.max(maxX, point.x);
        minY = Math.min(minY, point.y);
        maxY = Math.max(maxY, point.y);
      });
      if(!Number.isFinite(minX) || !Number.isFinite(minY)) {
        resetViewRanges();
        return;
      }
      const spanX = Math.max(maxX - minX, 1.0e-6);
      const spanY = Math.max(maxY - minY, 1.0e-6);
      const padX = Math.max(spanX * 0.1, 1.0e-3);
      const padY = Math.max(spanY * 0.1, 1.0e-3);

      /**
       * @type {[number, number]}
       */
      const nextX = [minX - padX, maxX + padX];

      /**
       * @type {[number, number]}
       */
      const nextY = [minY - padY, maxY + padY];
      const centerX = (minX + maxX) * 0.5;
      const centerY = (minY + maxY) * 0.5;
      setViewRanges(nextX, nextY, { x: centerX, y: centerY });
      hasInitialFit = true;
    };

    const resetEditorView = () => {
      if(fitToPoints) {
        fitViewToPoints();
      } else {
        resetViewRanges();
        hasInitialFit = true;
      }
    };

    const refitCurrentView = () => {
      setViewRanges(viewXRange, viewYRange);
    };

    /**
     * @type {CurveEditorPoint[]}
     */
    let points = [];
    let hasInitialFit = false;

    /**
     * @type {((x: number) => number) | null}
     */
    let curveSampler = null;
    let animationFrame = 0;

    /**
     * @type {number | null}
     */
    let hoverIndex = null;

    /**
     * @type {{ x: number; y: number; dataX: number; dataY: number } | null}
     */
    let hoverLinePoint = null;

    /**
     * @type {number | null}
     */
    let activeIndex = null;

    /**
     * @type {number | null}
     */
    let activePointerId = null;
    let dragStart = { x: 0, y: 0 };
    let dragMoved = false;
    const dragThreshold = 2;
    let isPanning = false;

    /**
     * @type {number | null}
     */
    let panPointerId = null;
    let panStart = { x: 0, y: 0 };

    /**
     * @type {[number, number]}
     */
    let panStartViewX = [...viewXRange];

    /**
     * @type {[number, number]}
     */
    let panStartViewY = [...viewYRange];

    /**
     * @type {Array<{ x: number; y: number; dataX: number; dataY: number; }>}
     */
    let curveSamplePoints = [];

    const scheduleDraw = () => {
      if(animationFrame) {
        return;
      }
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        draw();
      });
    };

    const getLayout = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const canvasOffsetX = canvas.offsetLeft;
      const canvasOffsetY = canvas.offsetTop;
      const view = getViewRanges();
      const resolveLeftPadding = () => {
        const innerHeight = Math.max(1, height - basePadding * 2);
        const maxYTicks = Math.max(2, Math.floor(innerHeight / axisLabelSpacingY));
        const ySpan = view.y[1] - view.y[0];
        const yStep = niceStep(ySpan, maxYTicks);
        const yStart = Math.ceil(view.y[0] / yStep) * yStep;
        ctx.save();
        ctx.font = resolveAxisFont();
        let maxWidth = 0;
        for(let yValue = yStart; yValue <= view.y[1] + yStep * 0.5; yValue += yStep) {
          const label = formatTickValue(yValue, yStep);
          maxWidth = Math.max(maxWidth, ctx.measureText(label).width);
        }
        ctx.restore();
        const labelPadding = 6;
        const nextPadding = Math.ceil(maxWidth + labelPadding + 4);
        return Math.max(basePadding, nextPadding);
      };
      const paddingLeft = resolveLeftPadding();
      const paddingRight = basePadding;
      const paddingTop = topPadding;
      const paddingBottom = basePadding;
      const innerWidth = Math.max(1, width - paddingLeft - paddingRight);
      const innerHeight = Math.max(1, height - paddingTop - paddingBottom);
      const spanX = Math.max(view.x[1] - view.x[0], 1.0e-6);
      const spanY = Math.max(view.y[1] - view.y[0], 1.0e-6);
      let scaleX = innerWidth / spanX;
      let scaleY = innerHeight / spanY;
      let offsetX = paddingLeft - view.x[0] * scaleX;
      let offsetY = paddingTop + innerHeight + view.y[0] * scaleY;
      if(maintainAspect) {
        const targetWidth = options.aspectSize?.width ?? innerWidth;
        const targetHeight = options.aspectSize?.height ?? innerHeight;
        const aspect = Math.max(1.0e-6, targetWidth / Math.max(1.0e-6, targetHeight));
        const scale = Math.min(scaleX, scaleY);
        scaleX = scaleY = scale;
        const drawWidth = spanX * scale;
        const drawHeight = spanY * scale;
        const extraX = Math.max(0, innerWidth - drawWidth) * 0.5;
        const extraY = Math.max(0, innerHeight - drawHeight) * 0.5;
        offsetX = paddingLeft + extraX - view.x[0] * scale;
        offsetY = paddingTop + innerHeight - extraY + view.y[0] * scale;
      }
      return {
        width,
        height,
        innerWidth,
        innerHeight,
        scaleX,
        scaleY,
        offsetX,
        offsetY,
        rect,
        canvasOffsetX,
        canvasOffsetY,
        paddingLeft,
        paddingRight,
        paddingTop,
        paddingBottom
      };
    };

    /**
     * @param {number} x
     * @param {ReturnType<typeof getLayout>} layout
     */
    const toCanvasX = (x, layout) => layout.offsetX + x * layout.scaleX;

    /**
     * @param {number} y
     * @param {ReturnType<typeof getLayout>} layout
     */
    const toCanvasY = (y, layout) => layout.offsetY - y * layout.scaleY;

    /**
     * @param {number} x
     * @param {ReturnType<typeof getLayout>} layout
     */
    const toDataX = (x, layout) => (x - layout.offsetX) / layout.scaleX;

    /**
     * @param {number} y
     * @param {ReturnType<typeof getLayout>} layout
     */
    const toDataY = (y, layout) => (layout.offsetY - y) / layout.scaleY;

    /**
     * @param {CurveEditorPoint} point
     * @returns {CurveEditorPoint}
     */
    const clampToDomain = (point) => ({
      x: limitX ? clamp(point.x, xRange[0], xRange[1]) : point.x,
      y: limitY ? clamp(point.y, yRange[0], yRange[1]) : point.y,
      role: point.role
    });

    /**
     * @param {CurveEditorPoint} point
     * @returns {CurveEditorPoint}
     */
    const clampToView = (point) => ({
      x: clamp(point.x, viewXRange[0], viewXRange[1]),
      y: clamp(point.y, viewYRange[0], viewYRange[1]),
      role: point.role
    });

    /**
     * @param {number} index
     * @param {CurveEditorPoint} next
     * @param {CurveEditorPoint[]} current
     */
    const resolvePoint = (index, next, current) => {
      let point = clampToView({
        x: next.x,
        y: next.y,
        role: next.role
      });
      if(options.constrainPoint) {
        point = options.constrainPoint(index, point, current);
      }
      point = clampToView(point);
      point = clampToDomain(point);
      return point;
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     * @param {{ x: number; y: number; dataX: number; dataY: number } | null} point
     */
    const updateTooltip = (
      layout,
      point
    ) => {
      if(readOnly || !point) {
        tooltip.classList.add('hidden');
        return;
      }
      const viewRanges = getViewRanges();
      const xSpan = viewRanges.x[1] - viewRanges.x[0];
      const ySpan = viewRanges.y[1] - viewRanges.y[0];
      const label = tooltipLabel
        ? tooltipLabel(point.dataX, point.dataY)
        : `r: ${formatHoverValue(point.dataX, xSpan)}  v: ${formatHoverValue(point.dataY, ySpan)}`;
      if(!label) {
        tooltip.classList.add('hidden');
        return;
      }
      tooltip.textContent = label;
      tooltip.style.left = `${point.x + layout.canvasOffsetX}px`;
      tooltip.style.top = `${point.y + layout.canvasOffsetY}px`;
      tooltip.classList.remove('hidden');
    };

    const updateCursor = () => {
      if(readOnly) {
        canvas.style.cursor = 'default';
        return;
      }
      if(isPanning) {
        canvas.style.cursor = 'grabbing';
        return;
      }
      if(activeIndex !== null) {
        canvas.style.cursor = 'grabbing';
        return;
      }
      if(hoverIndex !== null) {
        canvas.style.cursor = 'grab';
        return;
      }
      canvas.style.cursor = 'crosshair';
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawGrid = (layout) => {
      const gridColor = getCssVar(container, '--color-border', '#2b3540');
      const axisColor = getCssVar(container, '--color-muted-2', '#9fb1c4');
      const labelColor = getCssVar(container, '--color-muted', '#c8d0d8');
      const maxXTicks = Math.max(2, Math.floor(layout.innerWidth / axisLabelSpacing));
      const maxYTicks = Math.max(2, Math.floor(layout.innerHeight / axisLabelSpacingY));
      const viewRanges = getViewRanges();
      const xSpan = viewRanges.x[1] - viewRanges.x[0];
      const ySpan = viewRanges.y[1] - viewRanges.y[0];
      const xStep = niceStep(xSpan, maxXTicks);
      const yStep = niceStep(ySpan, maxYTicks);
      const xStart = Math.ceil(viewRanges.x[0] / xStep) * xStep;
      const yStart = Math.ceil(viewRanges.y[0] / yStep) * yStep;

      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      for(let xValue = xStart; xValue <= viewRanges.x[1] + xStep * 0.5; xValue += xStep) {
        const x = toCanvasX(xValue, layout);
        ctx.moveTo(x, layout.paddingTop);
        ctx.lineTo(x, layout.height - layout.paddingBottom);
      }
      for(let yValue = yStart; yValue <= viewRanges.y[1] + yStep * 0.5; yValue += yStep) {
        const y = toCanvasY(yValue, layout);
        ctx.moveTo(layout.paddingLeft, y);
        ctx.lineTo(layout.width - layout.paddingRight, y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = axisColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(layout.paddingLeft, layout.paddingTop, layout.innerWidth, layout.innerHeight);
      ctx.stroke();

      ctx.fillStyle = labelColor;
      ctx.font = resolveAxisFont();
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';

      /**
       * @param {number} x
       */
      const insideGridX = (x) => x >= layout.paddingLeft - 0.5 && x <= layout.width - layout.paddingRight + 0.5;

      /**
       * @param {number} y
       */
      const insideGridY = (y) => y >= layout.paddingTop - 0.5 && y <= layout.height - layout.paddingBottom + 0.5;
      for(let xValue = xStart; xValue <= viewRanges.x[1] + xStep * 0.5; xValue += xStep) {
        const x = toCanvasX(xValue, layout);
        if(!insideGridX(x)) {
          continue;
        }
        const label = formatTickValue(xValue, xStep);
        ctx.fillText(label, x, layout.height - layout.paddingBottom + 4);
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';
      for(let yValue = yStart; yValue <= viewRanges.y[1] + yStep * 0.5; yValue += yStep) {
        const y = toCanvasY(yValue, layout);
        if(!insideGridY(y)) {
          continue;
        }
        const label = formatTickValue(yValue, yStep);
        ctx.fillText(label, layout.paddingLeft - 6, y);
      }
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawCurve = (layout) => {
      if(!curveSampler || points.length < 2) {
        curveSamplePoints = [];
        return;
      }
      const sampler = curveSampler;
      if(!sampler) {
        curveSamplePoints = [];
        return;
      }
      const drawLine = () => {
        const curveColor = getCssVar(container, '--color-accent', '#4f9dff');
        ctx.strokeStyle = curveColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();

        /**
         * @type {Array<{ x: number; y: number; dataX: number; dataY: number }>}
         */
        const samples = [];
        const viewRanges = getViewRanges();
        const xStart = viewRanges.x[0];
        const xEnd = viewRanges.x[1];
        const xSpan = xEnd - xStart;
        // Include every control-point abscissa in the sample set. A uniform
        // sampler alone can skip a knot, which makes the stroke appear detached
        // from a node even when the evaluator returns the correct value there.
        const sampleXs = [];
        for(let i = 0; i <= curveSamples; i += 1) {
          sampleXs.push(xStart + xSpan * (i / curveSamples));
        }
        points.forEach((point) => {
          if(point.x >= xStart && point.x <= xEnd) {
            sampleXs.push(point.x);
          }
        });
        sampleXs.sort((a, b) => a - b);
        const uniqueSampleXs = sampleXs.filter((x, index, values) =>
          index === 0 || Math.abs(x - values[index - 1]) > 1.0e-9);
        uniqueSampleXs.forEach((x, index) => {
          const yRaw = sampler(x);
          const safeY = Number.isFinite(yRaw) ? yRaw : viewRanges.y[0];
          const y = limitY ? clamp(safeY, yRange[0], yRange[1]) : safeY;
          const px = toCanvasX(x, layout);
          const py = toCanvasY(y, layout);
          samples.push({ x: px, y: py, dataX: x, dataY: y });
          if(index === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        });
        ctx.stroke();
        curveSamplePoints = samples;
      };
      withPlotClip(layout, drawLine);
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawPolyline = (layout) => {
      if(points.length < 2) {
        curveSamplePoints = [];
        return;
      }
      const drawLine = () => {
        const curveColor = getCssVar(container, '--color-accent', '#4f9dff');
        ctx.strokeStyle = curveColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        points.forEach((point, index) => {
          const px = toCanvasX(point.x, layout);
          const py = toCanvasY(point.y, layout);
          if(index === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        });
        if(closed && points.length > 1) {
          const first = points[0];
          ctx.lineTo(toCanvasX(first.x, layout), toCanvasY(first.y, layout));
        }
        ctx.stroke();
        curveSamplePoints = points.map((point) => ({
          x: toCanvasX(point.x, layout),
          y: toCanvasY(point.y, layout),
          dataX: point.x,
          dataY: point.y
        }));
      };
      withPlotClip(layout, drawLine);
    };

    /**
     * @param {number[]} xs
     * @param {number[]} ys
     */
    const computePchipSlopes = (xs, ys) => {
      const n = xs.length;
      const slopes = new Array(n).fill(0);
      if(n < 2) {
        return slopes;
      }

      /**
       * @type {number[]}
       */
      const h = [];

      /**
       * @type {number[]}
       */
      const delta = [];
      for(let i = 0; i < n - 1; i += 1) {
        const span = xs[i + 1] - xs[i];
        h.push(span);
        delta.push(Math.abs(span) > PCHIP_EPS ? (ys[i + 1] - ys[i]) / span : 0);
      }
      if(n === 2) {
        slopes[0] = delta[0];
        slopes[1] = delta[0];
        return slopes;
      }

      /**
       * @param {number} h0
       * @param {number} h1
       * @param {number} d0
       * @param {number} d1
       */
      const endpointSlope = (h0, h1, d0, d1) => {
        let slope = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
        if(Math.sign(slope) !== Math.sign(d0)) {
          slope = 0;
        } else if(Math.sign(d0) !== Math.sign(d1) && Math.abs(slope) > Math.abs(3 * d0)) {
          slope = 3 * d0;
        }
        return slope;
      };
      slopes[0] = endpointSlope(h[0], h[1], delta[0], delta[1]);
      for(let i = 1; i < n - 1; i += 1) {
        if(delta[i - 1] === 0 || delta[i] === 0 || Math.sign(delta[i - 1]) !== Math.sign(delta[i])) {
          slopes[i] = 0;
        } else {
          const w1 = 2 * h[i] + h[i - 1];
          const w2 = h[i] + 2 * h[i - 1];
          slopes[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
        }
      }
      slopes[n - 1] = endpointSlope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
      return slopes;
    };

    /**
     * @param {number} value
     * @param {number[]} xs
     * @param {number[]} ys
     * @param {number[]} slopes
     */
    const evalPchip = (value, xs, ys, slopes) => {
      const n = xs.length;
      if(n === 0) {
        return 0;
      }
      if(value <= xs[0]) {
        return ys[0];
      }
      if(value >= xs[n - 1]) {
        return ys[n - 1];
      }
      let low = 0;
      let high = n - 1;
      while(high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if(value < xs[mid]) {
          high = mid;
        } else {
          low = mid;
        }
      }
      const h = xs[low + 1] - xs[low];
      if(h <= 0) {
        return ys[low];
      }
      const t = (value - xs[low]) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      return h00 * ys[low] + h10 * h * slopes[low] + h01 * ys[low + 1] + h11 * h * slopes[low + 1];
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawPchip = (layout) => {
      if(points.length < 2) {
        curveSamplePoints = [];
        return;
      }
      const closedPoints = points.map((point) => ({ ...point }));
      const first = closedPoints[0];
      const last = closedPoints[closedPoints.length - 1];
      if(closed && (Math.abs(first.x - last.x) > PCHIP_EPS || Math.abs(first.y - last.y) > PCHIP_EPS)) {
        closedPoints.push({ ...first });
      }
      const count = closedPoints.length;
      if(count < 2) {
        curveSamplePoints = [];
        return;
      }

      /**
       * @type {number[]}
       */
      const xs = [];

      /**
       * @type {number[]}
       */
      const ysX = [];

      /**
       * @type {number[]}
       */
      const ysY = [];
      for(let i = 0; i < count; i += 1) {
        xs.push(count > 1 ? i / (count - 1) : 0);
        ysX.push(closedPoints[i].x);
        ysY.push(closedPoints[i].y);
      }
      const slopesX = computePchipSlopes(xs, ysX);
      const slopesY = computePchipSlopes(xs, ysY);
      const drawLine = () => {

        /**
         * @type {Array<{ x: number; y: number; dataX: number; dataY: number }>}
         */
        const samples = [];
        const curveColor = getCssVar(container, '--color-accent', '#4f9dff');
        ctx.strokeStyle = curveColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        // Sample each segment independently so every control point is included
        // exactly. Uniform global sampling can skip a knot when the number of
        // points does not divide curveSamples, making the stroke appear detached
        // from the node even though the interpolation is correct.
        const segmentCount = count - 1;
        const samplesPerSegment = Math.max(8, Math.ceil(curveSamples / segmentCount));
        for(let segment = 0; segment < segmentCount; segment += 1) {
          for(let sample = 0; sample <= samplesPerSegment; sample += 1) {
            if(segment > 0 && sample === 0) {
              continue;
            }
            const segmentT = sample / samplesPerSegment;
            const t = (segment + segmentT) / segmentCount;
            const x = evalPchip(t, xs, ysX, slopesX);
            const y = evalPchip(t, xs, ysY, slopesY);
            const px = toCanvasX(x, layout);
            const py = toCanvasY(y, layout);
            samples.push({ x: px, y: py, dataX: x, dataY: y });
            if(samples.length === 1) {
              ctx.moveTo(px, py);
            } else {
              ctx.lineTo(px, py);
            }
          }
        }
        ctx.stroke();
        curveSamplePoints = samples;
      };
      withPlotClip(layout, drawLine);
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawCedit = (layout) => {
      if(points.length < 4) {
        curveSamplePoints = [];
        return;
      }
      const drawLine = () => {
        const curveColor = getCssVar(container, '--color-accent', '#4f9dff');
        ctx.strokeStyle = curveColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();

        /**
         * @type {Array<{ x: number; y: number; dataX: number; dataY: number }>}
         */
        const samples = [];
        for(let i = 0; i + 3 < points.length; i += 3) {
          const p0 = points[i];
          const p1 = points[i + 1];
          const p2 = points[i + 2];
          const p3 = points[i + 3];
          if(i === 0) {
            ctx.moveTo(toCanvasX(p0.x, layout), toCanvasY(p0.y, layout));
          }
          ctx.bezierCurveTo(
            toCanvasX(p1.x, layout),
            toCanvasY(p1.y, layout),
            toCanvasX(p2.x, layout),
            toCanvasY(p2.y, layout),
            toCanvasX(p3.x, layout),
            toCanvasY(p3.y, layout)
          );
          const steps = Math.max(6, Math.round(curveSamples / Math.max(1, points.length)));
          for(let j = 0; j <= steps; j += 1) {
            const t = j / steps;
            const omt = 1 - t;
            const omt2 = omt * omt;
            const t2 = t * t;
            const bx = omt2 * omt * p0.x + 3 * omt2 * t * p1.x + 3 * omt * t2 * p2.x + t2 * t * p3.x;
            const by = omt2 * omt * p0.y + 3 * omt2 * t * p1.y + 3 * omt * t2 * p2.y + t2 * t * p3.y;
            samples.push({
              x: toCanvasX(bx, layout),
              y: toCanvasY(by, layout),
              dataX: bx,
              dataY: by
            });
          }
        }
        ctx.stroke();
        curveSamplePoints = samples;
      };
      withPlotClip(layout, drawLine);
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawHandles = (layout) => {
      if(!points.length) {
        return;
      }
      const drawLines = () => {
        const lineColor = getCssVar(container, '--color-muted-2', '#9fb1c4');
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.6;
        points.forEach((point, index) => {
          if(point.role !== 'anchor') {
            return;
          }
          const px = toCanvasX(point.x, layout);
          const py = toCanvasY(point.y, layout);
          const prev = points[index - 1];
          if(prev?.role === 'handle') {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(toCanvasX(prev.x, layout), toCanvasY(prev.y, layout));
            ctx.stroke();
          }
          const next = points[index + 1];
          if(next?.role === 'handle') {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(toCanvasX(next.x, layout), toCanvasY(next.y, layout));
            ctx.stroke();
          }
        });
        ctx.globalAlpha = 1;
      };
      withPlotClip(layout, drawLines);
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     */
    const drawPoints = (layout) => {
      const pointFill = getCssVar(container, '--color-panel', '#0f141a');
      const pointStroke = getCssVar(container, '--color-accent', '#4f9dff');
      const activeStroke = getCssVar(container, '--color-text', '#e7ecf2');
      const handleStroke = getCssVar(container, '--color-muted-2', '#9fb1c4');
      const handleFill = getCssVar(container, '--color-panel-2', '#141b22');
      const drawDots = () => {
        points.forEach((point, index) => {
          const px = toCanvasX(point.x, layout);
          const py = toCanvasY(point.y, layout);
          const isActive = index === activeIndex || index === hoverIndex;
          const isHandle = point.role === 'handle';
          const baseRadius = isHandle ? Math.max(2, pointRadius - 1.5) : pointRadius;
          const radius = isActive ? baseRadius + 1.5 : baseRadius;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fillStyle = isHandle ? handleFill : pointFill;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = isActive ? activeStroke : isHandle ? handleStroke : pointStroke;
          ctx.stroke();
        });
      };
      withPlotClip(layout, drawDots);
    };

    const draw = () => {
      const layout = getLayout();
      if(layout.width <= 2 || layout.height <= 2) {
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      const targetWidth = Math.max(1, Math.floor(layout.width * dpr));
      const targetHeight = Math.max(1, Math.floor(layout.height * dpr));
      if(canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = getCssVar(container, '--color-panel-3', '#182028');
      ctx.clearRect(0, 0, layout.width, layout.height);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, layout.width, layout.height);
      drawGrid(layout);
      if(drawMode === 'polyline') {
        drawPolyline(layout);
      } else if(drawMode === 'pchip') {
        drawPchip(layout);
      } else if(drawMode === 'cedit') {
        drawCedit(layout);
      } else {
        drawCurve(layout);
      }
      drawHandles(layout);
      drawPoints(layout);
    };

    /**
     * @param {MouseEvent} event
     */
    const findPointIndex = (event) => {
      const layout = getLayout();
      const x = event.clientX - layout.rect.left;
      const y = event.clientY - layout.rect.top;

      /**
       * @type {number | null}
       */
      let bestIndex = null;
      let bestDist = Number.POSITIVE_INFINITY;
      points.forEach((point, index) => {
        const px = toCanvasX(point.x, layout);
        const py = toCanvasY(point.y, layout);
        const dx = px - x;
        const dy = py - y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const isHandle = point.role === 'handle';
        const hitRadius = (isHandle ? Math.max(2, pointRadius - 1.5) : pointRadius) + 4;
        if(dist <= hitRadius && dist < bestDist) {
          bestDist = dist;
          bestIndex = index;
        }
      });
      return bestIndex;
    };

    /**
     * @param {MouseEvent} event
     */
    const findCurveSample = (event) => {
      if(!curveSamplePoints.length) {
        return null;
      }
      const layout = getLayout();
      const x = event.clientX - layout.rect.left;
      const y = event.clientY - layout.rect.top;

      /**
       * @type {{ x: number; y: number; dataX: number; dataY: number } | null}
       */
      let best = null;
      let bestDist = Number.POSITIVE_INFINITY;
      const threshold = 8;
      for(const sample of curveSamplePoints) {
        const dx = sample.x - x;
        const dy = sample.y - y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if(dist <= threshold && dist < bestDist) {
          bestDist = dist;
          best = sample;
        }
      }
      return best;
    };

    /**
     * @param {PointerEvent} event
     * @param {boolean} commit
     */
    const updatePointAtEvent = (event, commit) => {
      if(activeIndex === null) {
        return;
      }
      const layout = getLayout();
      const x = event.clientX - layout.rect.left;
      const y = event.clientY - layout.rect.top;
      const nextPoint = resolvePoint(
        activeIndex,
        {
          x: toDataX(x, layout),
          y: toDataY(y, layout)
        },
        points
      );
      const nextPoints = points.map((point, index) => (index === activeIndex ? nextPoint : point));
      points = nextPoints;
      options.onChange?.(
        points.map((point) => ({ ...point })),
        {
          commit,
          source: 'drag'
        }
      );
      const point = points[activeIndex];
      updateTooltip(layout, {
        x: toCanvasX(point.x, layout),
        y: toCanvasY(point.y, layout),
        dataX: point.x,
        dataY: point.y
      });
      scheduleDraw();
    };

    /**
     * @param {number} px
     * @param {number} py
     * @param {number} ax
     * @param {number} ay
     * @param {number} bx
     * @param {number} by
     */
    const distanceToSegment = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      if(lenSq <= 1.0e-8) {
        const dpx = px - ax;
        const dpy = py - ay;
        return Math.sqrt(dpx * dpx + dpy * dpy);
      }
      let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const cx = ax + t * dx;
      const cy = ay + t * dy;
      const ddx = px - cx;
      const ddy = py - cy;
      return Math.sqrt(ddx * ddx + ddy * ddy);
    };

    /**
     * @param {ReturnType<typeof getLayout>} layout
     * @param {number} x
     * @param {number} y
     */
    const resolvePolylineInsertIndex = (layout, x, y) => {
      if(points.length < 2) {
        return points.length;
      }
      const count = points.length;
      const lastIndex = count - 1;
      const segmentCount = closed ? count : lastIndex;
      let bestIndex = count;
      let bestDist = Number.POSITIVE_INFINITY;
      for(let i = 0; i < segmentCount; i += 1) {
        const nextIndex = i === lastIndex ? 0 : i + 1;
        const start = points[i];
        const end = points[nextIndex];
        const ax = toCanvasX(start.x, layout);
        const ay = toCanvasY(start.y, layout);
        const bx = toCanvasX(end.x, layout);
        const by = toCanvasY(end.y, layout);
        const dist = distanceToSegment(x, y, ax, ay, bx, by);
        if(dist < bestDist) {
          bestDist = dist;
          bestIndex = nextIndex === 0 ? count : nextIndex;
        }
      }
      return bestIndex;
    };

    /**
     * @param {MouseEvent} event
     */
    const addPointAtEvent = (event) => {
      if(!allowAdd || readOnly) {
        return;
      }
      const layout = getLayout();
      const x = event.clientX - layout.rect.left;
      const y = event.clientY - layout.rect.top;
      let point = {
        x: toDataX(x, layout),
        y: toDataY(y, layout)
      };
      if(limitX) {
        point.x = clamp(point.x, xRange[0], xRange[1]);
      }
      if(limitY) {
        point.y = clamp(point.y, yRange[0], yRange[1]);
      }
      let insertAt = points.length;
      if(drawMode === 'polyline') {
        insertAt = resolvePolylineInsertIndex(layout, x, y);
      } else {
        const insertIndex = points.findIndex((current) => current.x > point.x);
        insertAt = insertIndex === -1 ? points.length : insertIndex;
      }
      if(options.constrainPoint) {
        const preview = points.map((current) => ({ ...current }));
        preview.splice(insertAt, 0, point);
        point = options.constrainPoint(insertAt, point, preview);
        if(limitX || limitY) {
          point = {
            x: limitX ? clamp(point.x, xRange[0], xRange[1]) : point.x,
            y: limitY ? clamp(point.y, yRange[0], yRange[1]) : point.y
          };
        }
      }
      const nextPoints = points.map((current) => ({ ...current }));
      if(insertAt >= nextPoints.length) {
        nextPoints.push(point);
      } else {
        nextPoints.splice(insertAt, 0, point);
      }
      points = nextPoints;
      options.onChange?.(
        points.map((value) => ({ ...value })),
        {
          commit: true,
          source: 'add',
          index: insertAt
        }
      );
      scheduleDraw();
    };

    /**
     * @param {number} index
     */
    const removePointAtIndex = (index) => {
      if(!allowRemove || readOnly || points.length <= minPoints) {
        return;
      }
      const nextPoints = points.filter((_, idx) => idx !== index).map((value) => ({ ...value }));
      points = nextPoints;
      hoverIndex = null;
      activeIndex = null;
      options.onChange?.(
        points.map((value) => ({ ...value })),
        {
          commit: true,
          source: 'remove',
          index
        }
      );
      scheduleDraw();
    };

    /**
     * @param {PointerEvent} event
     */
    const startPan = (event) => {
      isPanning = true;
      panPointerId = event.pointerId;
      panStart = { x: event.clientX, y: event.clientY };
      panStartViewX = [...viewXRange];
      panStartViewY = [...viewYRange];
      canvas.setPointerCapture(event.pointerId);
      updateCursor();
    };

    /**
     * @param {PointerEvent} event
     */
    const updatePan = (event) => {
      if(!isPanning || panPointerId !== event.pointerId) {
        return;
      }
      const layout = getLayout();
      if(maintainAspect) {
        const scale = Math.min(layout.scaleX, layout.scaleY);
        const dx = -(event.clientX - panStart.x) / scale;
        const dy = (event.clientY - panStart.y) / scale;
        setViewRanges([panStartViewX[0] + dx, panStartViewX[1] + dx], [panStartViewY[0] + dy, panStartViewY[1] + dy]);
      } else {
        const dx = -(event.clientX - panStart.x) / layout.scaleX;
        const dy = (event.clientY - panStart.y) / layout.scaleY;
        setViewRanges([panStartViewX[0] + dx, panStartViewX[1] + dx], [panStartViewY[0] + dy, panStartViewY[1] + dy]);
      }
    };

    /**
     * @param {PointerEvent} [event]
     */
    const stopPan = (event) => {
      if(!isPanning || (event && panPointerId !== event.pointerId)) {
        return;
      }
      if(panPointerId !== null && event) {
        canvas.releasePointerCapture(panPointerId);
      }
      isPanning = false;
      panPointerId = null;
      updateCursor();
    };

    controls.addEventListener('click', (event) => {
      if(!(event.target instanceof Element)) {
        return;
      }
      const button = event.target.closest('button[data-curve-zoom]');
      if(!button) {
        return;
      }
      event.preventDefault();
      const action = button.dataset.curveZoom;
      if(action === 'in') {
        zoomViewRanges(0.8);
      } else if(action === 'out') {
        zoomViewRanges(1.25);
      } else if(action === 'reset') {
        fitViewToPoints();
      }
    });

    /**
     * @param {PointerEvent} event
     */
    const onPointerDown = (event) => {
      if(event.button !== 0) {
        return;
      }
      const index = findPointIndex(event);
      hoverIndex = index;
      updateCursor();
      if(index === null) {
        startPan(event);
        return;
      }
      if(readOnly) {
        return;
      }
      if(event.altKey) {
        removePointAtIndex(index);
        return;
      }
      activeIndex = index;
      activePointerId = event.pointerId;
      dragStart = { x: event.clientX, y: event.clientY };
      dragMoved = false;
      canvas.setPointerCapture(event.pointerId);
      updateCursor();
    };

    /**
     * @param {PointerEvent} event
     */
    const onPointerMove = (event) => {
      if(isPanning && panPointerId === event.pointerId) {
        updatePan(event);
        return;
      }
      if(activeIndex !== null && activePointerId === event.pointerId) {
        const dx = event.clientX - dragStart.x;
        const dy = event.clientY - dragStart.y;
        if(!dragMoved) {
          if(Math.abs(dx) < dragThreshold && Math.abs(dy) < dragThreshold) {
            return;
          }
          dragMoved = true;
        }
        updatePointAtEvent(event, false);
        return;
      }
      const index = findPointIndex(event);
      const linePoint = index === null ? findCurveSample(event) : null;
      if(index !== hoverIndex) {
        hoverIndex = index;
        updateCursor();
        scheduleDraw();
      }
      hoverLinePoint = linePoint;
      const layout = getLayout();
      if(hoverIndex !== null) {
        const point = points[hoverIndex];
        updateTooltip(layout, {
          x: toCanvasX(point.x, layout),
          y: toCanvasY(point.y, layout),
          dataX: point.x,
          dataY: point.y
        });
      } else if(hoverLinePoint) {
        updateTooltip(layout, hoverLinePoint);
      } else {
        updateTooltip(layout, null);
      }
    };

    /**
     * @param {PointerEvent} event
     */
    const stopDrag = (event) => {
      if(activePointerId !== event.pointerId) {
        return;
      }
      if(activeIndex !== null) {
        if(dragMoved) {
          updatePointAtEvent(event, true);
        }
      }
      activeIndex = null;
      activePointerId = null;
      dragMoved = false;
      updateCursor();
    };

    /**
     * @param {PointerEvent} event
     */
    const onPointerUp = (event) => {
      if(isPanning && panPointerId === event.pointerId) {
        stopPan(event);
        return;
      }
      if(activePointerId === event.pointerId) {
        canvas.releasePointerCapture(event.pointerId);
      }
      stopDrag(event);
    };

    /**
     * @param {PointerEvent} event
     */
    const onPointerLeave = (event) => {
      if(isPanning && panPointerId === event.pointerId) {
        stopPan(event);
      }
      if(activeIndex !== null) {
        stopDrag(event);
        return;
      }
      hoverIndex = null;
      hoverLinePoint = null;
      updateCursor();
      updateTooltip(getLayout(), null);
      scheduleDraw();
    };

    /**
     * @param {MouseEvent} event
     */
    const onDoubleClick = (event) => {
      if(findPointIndex(event) !== null) {
        return;
      }
      addPointAtEvent(event);
    };

    /**
     * @param {MouseEvent} event
     */
    const onContextMenu = (event) => {
      event.preventDefault();
    };

    /**
     * @param {WheelEvent} event
     */
    const onWheel = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const layout = getLayout();
      const zoomFactor = Math.pow(1.1, event.deltaY / 120);
      const factor = Math.min(Math.max(zoomFactor, 0.25), 4);
      const targetX = toDataX(event.clientX - layout.rect.left, layout);
      const targetY = toDataY(event.clientY - layout.rect.top, layout);
      zoomViewRanges(factor, targetX, targetY);
    };

    /**
     * @type {Array<[string, EventListener]>}
     */
    const eventBindings = [
      ['pointerdown', onPointerDown],
      ['pointermove', onPointerMove],
      ['pointerup', onPointerUp],
      ['pointercancel', onPointerUp],
      ['pointerleave', onPointerLeave],
      ['dblclick', onDoubleClick],
      ['contextmenu', onContextMenu]
    ];

    /**
     * @param {boolean} attach
     */
    const toggleEvents = (attach) => {
      eventBindings.forEach(([event, handler]) => {
        if(attach) {
          canvas.addEventListener(event, handler);
        } else {
          canvas.removeEventListener(event, handler);
        }
      });
      if(attach) {
        container.addEventListener('wheel', onWheel, { passive: false });
      } else {
        container.removeEventListener('wheel', onWheel);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      refitCurrentView();
    });
    resizeObserver.observe(container);
    toggleEvents(true);
    updateCursor();
    resetViewRanges();

    return {
      setPoints: (nextPoints, options) => {
        points = nextPoints.map((point) => ({ ...point }));
        if(options?.preserveView && hasInitialFit) {
          scheduleDraw();
        } else {
          resetEditorView();
        }
      },
      setCurveSampler: (sampler) => {
        curveSampler = sampler;
        curveSamplePoints = [];
        scheduleDraw();
      },
      getViewRanges: () => ({ x: [...viewXRange], y: [...viewYRange] }),
      resetView: () => {
        resetEditorView();
      },
      setInteraction: (next) => {
        if(typeof next.allowAdd === 'boolean') {
          allowAdd = next.allowAdd;
        }
        if(typeof next.allowRemove === 'boolean') {
          allowRemove = next.allowRemove;
        }
        if(typeof next.readOnly === 'boolean') {
          readOnly = next.readOnly;
        }
        updatePointPanelState();
        updateCursor();
      },
      setDrawMode: (mode) => {
        if(!mode) {
          return;
        }
        drawMode = mode;
        scheduleDraw();
      },
      setPointTable: renderPointTable,
      redraw: () => {
        scheduleDraw();
      },
      destroy: () => {
        toggleEvents(false);
        resizeObserver.disconnect();
        if(animationFrame) {
          window.cancelAnimationFrame(animationFrame);
        }
        canvas.remove();
        tooltip.remove();
        controls.remove();
        pointPanelRoot?.remove();
      }
    };
  }

  /**
   * Creates the curve editor UI.
   * @param {CurveEditorUiOptions} options
   * @returns {CurveEditorUi}
   */
  static createCurveEditorUi(options) {

    /**
     * @type {CurveEditor | null}
     */
    let editor = null;

    /**
     * @type {HTMLSelectElement | null | undefined}
     */
    let resolvedTypeSelect;

    /**
     * @type {string | null | undefined}
     */
    let tabId;
    let tabListenerAttached = false;

    const getResolvedSelect = () => {
      if(resolvedTypeSelect !== undefined) {
        return resolvedTypeSelect;
      }
      const select = options.getTypeSelect ? options.getTypeSelect() : null;
      resolvedTypeSelect = resolveCurveTypeSelect(select);
      return resolvedTypeSelect;
    };

    /**
     * @param {HTMLElement} container
     */
    const resolveTabId = (container) => {
      if(tabId !== undefined) {
        return tabId;
      }
      const panel = container.closest('.tab-panel');
      tabId = panel?.dataset.panel ?? null;
      return tabId;
    };

    /**
     * @param {HTMLElement} container
     */
    const attachTabReset = (container) => {
      if(tabListenerAttached) {
        return;
      }
      const panelId = resolveTabId(container);
      if(!panelId) {
        return;
      }
      document.addEventListener('editor-tab-change', (event) => {
        if(!editor) {
          return;
        }
        const active = (event).detail;
        if(active !== panelId) {
          return;
        }
        window.requestAnimationFrame(() => {
          editor?.resetView();
        });
      });
      tabListenerAttached = true;
    };

    const renderTable = () => {
      const table = options.table;
      const activeEditor = ensureEditor();
      if(!table || !activeEditor) {
        return;
      }
      const rows = table.getRows();
      const readViewRanges = () => {
        const ranges = activeEditor.getViewRanges();
        return {
          x: [...ranges.x],
          y: [...ranges.y]
        };
      };

      /**
       * @param {boolean | void} result
       * @param {HTMLInputElement} [input]
       */
      const shouldRefresh = (result, input) => {
        if(result === false) {
          return false;
        }
        if(input?.classList.contains('scrubbing')) {
          return false;
        }
        return true;
      };
      activeEditor.setPointTable(rows ?? [], {
        labels: table.labels,
        showPointIcons: table.showPointIcons,
        onScrubEnd: () => {
          if(table.onScrubEnd) {
            table.onScrubEnd();
          } else {
            renderTable();
          }
        },
        onXCommit: table.onXCommit
          ? (index, value, input) => {
              const result = table.onXCommit?.(index, value, input, readViewRanges());
              if(shouldRefresh(result, input)) {
                renderTable();
              }
            }
          : undefined,
        onYCommit: table.onYCommit
          ? (index, value, input) => {
              const result = table.onYCommit?.(index, value, input, readViewRanges());
              if(shouldRefresh(result, input)) {
                renderTable();
              }
            }
          : undefined,
        onRemove: table.onRemove
          ? (index) => {
              const result = table.onRemove?.(index);
              if(result !== false) {
                renderTable();
              }
            }
          : undefined
      });
    };

    const ensureEditor = () => {
      if(editor) {
        return editor;
      }
      const container = options.getContainer();
      if(!container) {
        return null;
      }
      options.onContainer?.(container);
      const select = getResolvedSelect();
      const leftControls = select ? [select] : undefined;
      editor = createCurveEditor({
        container,
        leftControls,
        pointPanel: options.pointPanel,
        ...options.editorOptions,
        onChange: (points, change) => {
          if(!editor) {
            return;
          }
          options.onChange?.(editor, points, change);
          if(change.commit && options.table) {
            renderTable();
          }
        }
      });
      attachTabReset(container);
      return editor;
    };

    const getEditor = () => editor;
    const resetView = () => {
      const activeEditor = ensureEditor();
      activeEditor?.resetView();
    };

    return { ensureEditor, getEditor, renderTable, resetView };
  }
}

const {
  toCurvePoints,
  fromCurvePoints,
  bindScrubRefresh,
  resolveRange,
  getCssVar,
  niceStep,
  formatTickValue,
  formatHoverValue
} = WEBVSP_CURVE_EDITOR;

export const {
  toCurveEditorPoints,
  fromCurveEditorPoints,
  buildCeditControlPoints,
  extractCeditAnchors,
  renderCurvePointTable,
  resolveCurveTypeSelect,
  createCurveEditor,
  createCurveEditorUi
} = WEBVSP_CURVE_EDITOR;

/**
 * @typedef {object} CeditPointOptions
 * @property {boolean} [closed]
 * @property {number} [eps]
 */

const CEDIT_EPS = 1.0e-6;

const clamp = clampRange;
