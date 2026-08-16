/**
 * @file WebVSP history module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from './state.js';
import type { Geometry } from './geometry/geometry.js';
import type { WvspFile } from './types.js';
import type { GeometryNode, GeometryState } from './ui/geometry-browser-panel.js';
import { isEditableTarget } from './helpers.js';

export const HISTORY_COMMIT_EVENT = 'history-commit';
export const HISTORY_SCHEDULE_EVENT = 'history-schedule';

export const emitHistoryCommit = () => {
  document.dispatchEvent(new CustomEvent(HISTORY_COMMIT_EVENT));
};

export const emitHistorySchedule = () => {
  document.dispatchEvent(new CustomEvent(HISTORY_SCHEDULE_EVENT));
};

type TreeApi = {
  getGeometryState: () => GeometryState;
  setGeometryState: (state: GeometryState) => void;
  selectGeometryNode: (id: string) => void;
};

type HistoryDeps = {
  state: AppState;
  geometry: Geometry;
  treeApi: TreeApi;
  collectGeometryNodes: (root: GeometryNode) => GeometryNode[];
};

type HistoryEntry = {
  data: WvspFile;
  serialized: string;
};

const cloneSnapshot = (data: WvspFile): WvspFile => JSON.parse(JSON.stringify(data)) as WvspFile;

export const createHistoryManager = (deps: HistoryDeps) => {
  const { geometry, treeApi, collectGeometryNodes } = deps;
  let entries: HistoryEntry[] = [];
  let index = -1;
  let restoring = false;
  let debounceTimer: number | null = null;

  const capture = (): HistoryEntry => {
    const snapshot = geometry.buildWvspData(treeApi.getGeometryState(), collectGeometryNodes);
    const serialized = JSON.stringify(snapshot);
    return { data: snapshot, serialized };
  };

  const pushEntry = (entry: HistoryEntry) => {
    if(restoring) {
      return;
    }
    if(index >= 0 && entries[index]?.serialized === entry.serialized) {
      return;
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

  const applyEntry = (entryIndex: number) => {
    const entry = entries[entryIndex];
    if(!entry) {
      return;
    }
    restoring = true;
    geometry.applyWvspData(entry.data, treeApi, collectGeometryNodes);
    restoring = false;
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
    undo,
    redo
  };
};
