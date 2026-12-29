/**
 * @file WebVSP session module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./types.js').WvspFile} WvspFile */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

const STORAGE_KEY = 'webvsp.session.autosave';
const LAST_SAVED_HASH_KEY = 'webvsp.session.lastSavedHash';
const STORAGE_VERSION = 1;

/**
 * @typedef {object} StoredSession
 * @property {number} version
 * @property {number} savedAt
 * @property {WvspFile} file
 */

/**
 * @typedef {object} SessionSnapshot
 * @property {WvspFile} file
 * @property {number} savedAt
 */

/**
 * Stores the current project and the last saved fingerprint for recovery.
 */
class WEBVSP_SESSION_FACTORY {

  /**
   * Computes the session fingerprint used to detect unsaved changes.
   * @param {string} value
   * @returns {string}
   */
  static hashString(value) {
    let hash = 5381;
    for(let i = 0; i < value.length; i += 1) {
      hash = (hash << 5) + hash + value.charCodeAt(i);
      hash |= 0;
    }
    return hash.toString(16);
  }

  /**
   * Returns the last saved hash.
   * @returns {string | null}
   */
  static getLastSavedHash() {
    try {
      return localStorage.getItem(LAST_SAVED_HASH_KEY);
    } catch {
      return null;
    }
  }

  /**
   * Tests whether the editor contains a component below the project root.
   * @param {WvspFile} file
   * @returns {boolean}
   */
  static hasAnyGeometry(file) {
    if(!file) {
      return false;
    }
    const treeHasNodes = Boolean(file.tree?.root?.children && file.tree.root.children.length > 0);
    const geometryCount = file.geometries ? Object.keys(file.geometries).length : 0;
    return treeHasNodes || geometryCount > 0;
  }

  /**
   * Checks whether a saved project includes at least one component.
   * @param {WvspFile} file
   * @returns {boolean}
   */
  static snapshotHasGeometry(file) {
    return hasAnyGeometry(file);
  }

  /**
   * Loads the session snapshot.
   * @returns {SessionSnapshot | null}
   */
  static loadSessionSnapshot() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if(!stored) {
        return null;
      }
      const parsed = JSON.parse(stored);
      if(!parsed || parsed.version !== STORAGE_VERSION || !parsed.file) {
        return null;
      }
      return {
        file: parsed.file,
        savedAt: parsed.savedAt ?? 0
      };
    } catch {
      return null;
    }
  }

  /**
   * Persists the session snapshot.
   * @param {WvspFile} file
   * @returns {void}
   */
  static persistSessionSnapshot(file) {
    if(!hasAnyGeometry(file)) {
      return;
    }
    try {
      const fileSerialized = JSON.stringify(file);
      const lastSavedHash = getLastSavedHash();
      if(lastSavedHash && lastSavedHash === hashString(fileSerialized)) {
        return;
      }

      /**
       * @type {StoredSession}
       */
      const stored = {
        version: STORAGE_VERSION,
        savedAt: Date.now(),
        file
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Sets the last saved snapshot.
   * @param {WvspFile} file
   * @returns {void}
   */
  static setLastSavedSnapshot(file) {
    try {
      const fileSerialized = JSON.stringify(file);
      localStorage.setItem(LAST_SAVED_HASH_KEY, hashString(fileSerialized));
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Clears the session snapshot.
   * @returns {void}
   */
  static clearSessionSnapshot() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }
}

const { hashString, getLastSavedHash, hasAnyGeometry } = WEBVSP_SESSION_FACTORY;

export const {
  snapshotHasGeometry,
  loadSessionSnapshot,
  persistSessionSnapshot,
  setLastSavedSnapshot,
  clearSessionSnapshot
} = WEBVSP_SESSION_FACTORY;

/**
 * Session persistence and recovery controller owned by the application.
 */
export class WEBVSP_SESSION {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Initializes session persistence for an application instance.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Loads the latest recoverable session snapshot.
   * @returns Stored session snapshot or null when none is available.
   */
  loadSnapshot() {
    return loadSessionSnapshot();
  }

  /**
   * Checks whether a project snapshot contains geometry.
   * @param {WvspFile} file Project snapshot to inspect.
   * @returns True when the snapshot contains geometry.
   */
  hasGeometry(file) {
    return snapshotHasGeometry(file);
  }

  /**
   * Persists a recoverable project snapshot.
   * @param {WvspFile} file Project snapshot to persist.
   * @returns {void}
   */
  persistSnapshot(file) {
    persistSessionSnapshot(file);
  }

  /**
   * Records a project snapshot as explicitly saved.
   * @param {WvspFile} file Saved project snapshot.
   * @returns {void}
   */
  setLastSavedSnapshot(file) {
    setLastSavedSnapshot(file);
  }

  /**
   * Removes the recoverable session snapshot.
   * @returns {void}
   */
  clearSnapshot() {
    clearSessionSnapshot();
  }

  /**
   * Schedules the restore prompt after the splash screen closes.
   * @param {SessionSnapshot} session Recoverable session metadata.
   * @param {() => void} applySession Callback that applies the stored project.
   * @returns {void}
   */
  scheduleRestore(session, applySession) {
    const requestRestore = async () => {
      const dialog = document.getElementById('restore-dialog');
      const messageEl = document.getElementById('restore-message');
      const confirmBtn = document.getElementById('restore-confirm');
      const discardBtn = document.getElementById('restore-discard');
      const closeBtn = document.getElementById('restore-close');
      if(!dialog || !messageEl || !confirmBtn || !discardBtn) {
        return;
      }

      const template = this.app.i18n.t('session.recover.prompt');
      const formatted = new Date(session.savedAt).toLocaleString();
      messageEl.textContent = template.includes('{time}')
        ? template.replace('{time}', formatted)
        : `${template} (${formatted})`;
      dialog.classList.add('open');
      dialog.setAttribute('aria-hidden', 'false');

      const shouldRestore = await new Promise((resolve) => {

        /**
         * @param {boolean} result
         */
        const finish = (result) => {
          dialog.classList.remove('open');
          dialog.setAttribute('aria-hidden', 'true');
          confirmBtn.removeEventListener('click', onConfirm);
          discardBtn.removeEventListener('click', onDiscard);
          closeBtn?.removeEventListener('click', onDiscard);
          document.removeEventListener('keydown', onKeydown);
          resolve(result);
        };
        const onConfirm = () => finish(true);
        const onDiscard = () => finish(false);

        /**
         * @param {KeyboardEvent} event
         */
        const onKeydown = (event) => {
          if(event.key === 'Escape') {
            event.preventDefault();
            finish(false);
          }
        };
        confirmBtn.addEventListener('click', onConfirm);
        discardBtn.addEventListener('click', onDiscard);
        closeBtn?.addEventListener('click', onDiscard);
        document.addEventListener('keydown', onKeydown);
        confirmBtn.focus();
      });

      if(shouldRestore) {
        applySession();
        this.clearSnapshot();
      }
    };

    if(document.getElementById('splash')) {
      window.addEventListener('webvsp:splash-removed', requestRestore, { once: true });
    } else {
      void requestRestore();
    }
  }
}
