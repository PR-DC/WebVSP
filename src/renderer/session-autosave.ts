/**
 * @file WebVSP session autosave module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { GeometryNode } from './ui/geometry-browser-panel.js';
import type { GeometryState } from './ui/geometry-browser-panel.js';
import type { Geometry } from './geometry/geometry.js';
import { emitHistoryCommit, HISTORY_COMMIT_EVENT } from './history.js';
import { persistSessionSnapshot, loadSessionSnapshot, snapshotHasGeometry } from './session.js';
import { t } from './i18n.js';

type TreeApi = {
  getGeometryState: () => GeometryState;
  setGeometryState: (state: GeometryState) => void;
  selectGeometryNode: (id: string) => void;
};

type AutoSaveDeps = {
  geometry: Geometry;
  treeApi: TreeApi;
  collectGeometryNodes: (root: GeometryNode) => GeometryNode[];
};

export const startSessionAutoSave = (deps: AutoSaveDeps) => {
  const buildSnapshot = () => {
    return deps.geometry.buildWvspData(deps.treeApi.getGeometryState(), deps.collectGeometryNodes);
  };
  const shouldWarnOnUnload = !window.webvsp?.windowControls;

  const onHistoryCommit = () => {
    try {
      const snapshot = buildSnapshot();
      persistSessionSnapshot(snapshot);
    } catch {
      // ignore snapshot errors
    }
  };

  document.addEventListener(HISTORY_COMMIT_EVENT, onHistoryCommit);

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    emitHistoryCommit();
    if(!shouldWarnOnUnload) {
      return;
    }
    const snapshot = loadSessionSnapshot();
    if(!snapshot || !snapshotHasGeometry(snapshot.file)) {
      return;
    }
    const message = t('session.unsaved.warn');
    event.preventDefault();
    event.returnValue = message;
    return message;
  };

  window.addEventListener('beforeunload', onBeforeUnload);

  return {
    dispose: () => {
      document.removeEventListener(HISTORY_COMMIT_EVENT, onHistoryCommit);
      window.removeEventListener('beforeunload', onBeforeUnload);
    }
  };
};
