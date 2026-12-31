/**
 * @file WebVSP history module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./state.js').AppState} AppState */

/** @typedef {import('./geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('./types.js').WvspFile} WvspFile */

/** @typedef {import('./ui/geometry-browser-panel.js').GeometryNode} GeometryNode */

/** @typedef {import('./ui/geometry-browser-panel.js').GeometryState} GeometryState */
import { isEditableTarget } from './helpers.js';

export const HISTORY_COMMIT_EVENT = 'history-commit';
export const HISTORY_SCHEDULE_EVENT = 'history-schedule';

/**
 * Coordinates edit commits and snapshot restoration for undo and redo.
 */
class WEBVSP_HISTORY {

  /**
   * Emits the history commit.
   * @returns {void}
   */
  static emitHistoryCommit() {
    document.dispatchEvent(new CustomEvent(HISTORY_COMMIT_EVENT));
  }

  /**
   * Emits the history schedule.
   * @returns {void}
   */
  static emitHistorySchedule() {
    document.dispatchEvent(new CustomEvent(HISTORY_SCHEDULE_EVENT));
  }

  /**
   * Creates an independent copy of the snapshot.
   * @param {WvspFile} data
   * @returns {WvspFile}
   */
  static cloneSnapshot(data) {
    // Panorama strings are immutable. Keep their references across undo
    // steps instead of serializing megabytes for every camera adjustment.
    const { renderEnvironments, ...model } = data;
    const copy = JSON.parse(JSON.stringify(model));
    if(renderEnvironments) copy.renderEnvironments = renderEnvironments.map((env) => ({ ...env }));
    return copy;
  }

  /**
   * Connects project snapshots to undo, redo and keyboard shortcuts.
   * @param {HistoryDeps} deps
   * @returns {object}
   */
  static createHistoryManager(deps) {
    const { geometry, treeApi, collectGeometryNodes } = deps;

    /**
     * @type {HistoryEntry[]}
     */
    let entries = [];
    let index = -1;
    let restoring = false;

    /**
     * @type {number | null}
     */
    let debounceTimer = null;

    /**
     * @returns {HistoryEntry}
     */
    const capture = () => {
      const snapshot = geometry.buildWvspData(treeApi.getGeometryState(), collectGeometryNodes);
      const serialized = JSON.stringify({ ...snapshot, renderEnvironments: undefined });
      return { data: snapshot, serialized };
    };

    /**
     * @param {HistoryEntry} entry
     */
    const pushEntry = (entry) => {
      if(restoring) {
        return;
      }
      if(index >= 0 && entries[index].serialized === entry.serialized) {
        const old = entries[index].data.renderEnvironments ?? [];
        const next = entry.data.renderEnvironments ?? [];
        if(old.length === next.length && old.every((env, i) => env.name === next[i].name && env.data === next[i].data)) return;
      }
      entries = entries.slice(0, index + 1);
      entries.push({ data: cloneSnapshot(entry.data), serialized: entry.serialized });
      index = entries.length - 1;
    };

    const commitNow = () => {
      if(debounceTimer) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      pushEntry(capture());
    };

    const scheduleCommit = () => {
      if(restoring) {
        return;
      }
      if(debounceTimer) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        pushEntry(capture());
      }, 300);
    };

    /**
     * @param {number} entryIndex
     */
    const applyEntry = (entryIndex) => {
      const entry = entries[entryIndex];
      if(!entry) {
        return;
      }
      restoring = true;
      try {
        geometry.applyWvspData(entry.data, treeApi, collectGeometryNodes);
      } finally {
        restoring = false;
      }
    };

    const undo = () => {
      if(index <= 0) {
        return;
      }
      index -= 1;
      applyEntry(index);
    };

    const redo = () => {
      if(index >= entries.length - 1) {
        return;
      }
      index += 1;
      applyEntry(index);
    };

    const reset = () => {
      entries = [];
      index = -1;
      commitNow();
    };

    const attach = () => {
      document.addEventListener('input', () => scheduleCommit());
      document.addEventListener('change', () => scheduleCommit());
      document.addEventListener(HISTORY_SCHEDULE_EVENT, () => scheduleCommit());
      document.addEventListener(HISTORY_COMMIT_EVENT, () => commitNow());
      document.addEventListener('keydown', (event) => {
        if(event.repeat) {
          return;
        }
        if(isEditableTarget(event.target)) {
          return;
        }
        const isCmd = event.metaKey;
        const isCtrl = event.ctrlKey;
        if(!isCmd && !isCtrl) {
          return;
        }
        if(event.key.toLowerCase() === 'z') {
          event.preventDefault();
          if(event.shiftKey) {
            redo();
          } else {
            undo();
          }
        } else if(event.key.toLowerCase() === 'y') {
          event.preventDefault();
          redo();
        }
      });
    };

    return {
      attach,
      reset,
      commitNow,
      scheduleCommit,
      isRestoring: () => restoring,
      undo,
      redo
    };
  }
}

const { cloneSnapshot } = WEBVSP_HISTORY;

export const { emitHistoryCommit, emitHistorySchedule, createHistoryManager } = WEBVSP_HISTORY;

/**
 * @typedef {object} TreeApi
 * @property {() => GeometryState} getGeometryState
 * @property {(state: GeometryState) => void} setGeometryState
 * @property {(id: string) => void} selectGeometryNode
 */

/**
 * @typedef {object} HistoryDeps
 * @property {AppState} state
 * @property {Geometry} geometry
 * @property {TreeApi} treeApi
 * @property {(root: GeometryNode) => GeometryNode[]} collectGeometryNodes
 */

/**
 * @typedef {object} HistoryEntry
 * @property {WvspFile} data
 * @property {string} serialized Snapshot excluding embedded panoramas, which are compared separately.
 */
