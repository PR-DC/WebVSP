/**
 * @file WebVSP session autosave module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./ui/geometry-browser-panel.js').GeometryNode} GeometryNode */

/** @typedef {import('./ui/geometry-browser-panel.js').GeometryState} GeometryState */

/** @typedef {import('./geometry/geometry.js').Geometry} Geometry */
import { emitHistoryCommit, HISTORY_COMMIT_EVENT } from './history.js';
import { persistSessionSnapshot, loadSessionSnapshot, snapshotHasGeometry } from './session.js';
import { t } from './i18n.js';

/**
 * @typedef {object} TreeApi
 * @property {() => GeometryState} getGeometryState
 * @property {(state: GeometryState) => void} setGeometryState
 * @property {(id: string) => void} selectGeometryNode
 */

/**
 * @typedef {object} AutoSaveDeps
 * @property {Geometry} geometry
 * @property {TreeApi} treeApi
 * @property {(root: GeometryNode) => GeometryNode[]} collectGeometryNodes
 */

/**
 * Schedules recovery snapshots after changes to the active project.
 */
class WEBVSP_SESSION_AUTOSAVE {

  /**
   * Schedules project snapshots for session recovery.
   * @param {AutoSaveDeps} deps
   * @returns {object}
   */
  static startSessionAutoSave(deps) {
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

    /**
     * @param {BeforeUnloadEvent} event
     */
    const onBeforeUnload = (event) => {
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
  }
}

export const { startSessionAutoSave } = WEBVSP_SESSION_AUTOSAVE;
