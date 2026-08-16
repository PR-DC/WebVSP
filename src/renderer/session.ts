/**
 * @file WebVSP session module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { WvspFile } from './types.js';
import type { WEBVSP_APP } from './win-app.js';

const STORAGE_KEY = 'webvsp.session.autosave';
const LAST_SAVED_HASH_KEY = 'webvsp.session.lastSavedHash';
const STORAGE_VERSION = 1;

type StoredSession = {
  version: number;
  savedAt: number;
  file: WvspFile;
};

export type SessionSnapshot = {
  file: WvspFile;
  savedAt: number;
};

const hashString = (value: string) => {
  let hash = 5381;
  for(let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) + hash + value.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString(16);
};

const getLastSavedHash = () => {
  try {
    return localStorage.getItem(LAST_SAVED_HASH_KEY);
  } catch {
    return null;
  }
};

const hasAnyGeometry = (file: WvspFile) => {
  if(!file) {
    return false;
  }
  const treeHasNodes = Boolean(file.tree?.root?.children && file.tree.root.children.length > 0);
  const geometryCount = file.geometries ? Object.keys(file.geometries).length : 0;
  return treeHasNodes || geometryCount > 0;
};

export const snapshotHasGeometry = (file: WvspFile) => hasAnyGeometry(file);

export const loadSessionSnapshot = (): SessionSnapshot | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if(!stored) {
      return null;
    }
    const parsed = JSON.parse(stored) as StoredSession;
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
};

export const persistSessionSnapshot = (file: WvspFile) => {
  if(!hasAnyGeometry(file)) {
    return;
  }
  try {
    const fileSerialized = JSON.stringify(file);
    const lastSavedHash = getLastSavedHash();
    if(lastSavedHash && lastSavedHash === hashString(fileSerialized)) {
      return;
    }
    const stored: StoredSession = {
      version: STORAGE_VERSION,
      savedAt: Date.now(),
      file
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // ignore storage errors
  }
};

export const setLastSavedSnapshot = (file: WvspFile) => {
  try {
    const fileSerialized = JSON.stringify(file);
    localStorage.setItem(LAST_SAVED_HASH_KEY, hashString(fileSerialized));
  } catch {
    // ignore storage errors
  }
};

export const clearSessionSnapshot = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

/**
 * Session persistence and recovery controller owned by the application.
 */
export class WEBVSP_SESSION {

  readonly app: WEBVSP_APP;

  /**
   * Initializes session persistence for an application instance.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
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
   * @param file Project snapshot to inspect.
   * @returns True when the snapshot contains geometry.
   */
  hasGeometry(file: WvspFile) {
    return snapshotHasGeometry(file);
  }

  /**
   * Persists a recoverable project snapshot.
   * @param file Project snapshot to persist.
   */
  persistSnapshot(file: WvspFile) {
    persistSessionSnapshot(file);
  }

  /**
   * Records a project snapshot as explicitly saved.
   * @param file Saved project snapshot.
   */
  setLastSavedSnapshot(file: WvspFile) {
    setLastSavedSnapshot(file);
  }

  /**
   * Removes the recoverable session snapshot.
   */
  clearSnapshot() {
    clearSessionSnapshot();
  }

  /**
   * Schedules the restore prompt after the splash screen closes.
   * @param session Recoverable session metadata.
   * @param applySession Callback that applies the stored project.
   */
  scheduleRestore(session: SessionSnapshot, applySession: () => void) {
    const requestRestore = async () => {
      const dialog = document.getElementById('restore-dialog');
      const messageEl = document.getElementById('restore-message');
      const confirmBtn = document.getElementById('restore-confirm') as HTMLButtonElement | null;
      const discardBtn = document.getElementById('restore-discard') as HTMLButtonElement | null;
      const closeBtn = document.getElementById('restore-close') as HTMLButtonElement | null;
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

      const shouldRestore = await new Promise<boolean>((resolve) => {
        const finish = (result: boolean) => {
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
        const onKeydown = (event: KeyboardEvent) => {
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
