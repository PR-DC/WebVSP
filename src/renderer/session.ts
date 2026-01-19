import type { WvspFile } from "./types.js";

const STORAGE_KEY = "webvsp.session.autosave";
const LAST_SAVED_HASH_KEY = "webvsp.session.lastSavedHash";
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
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) + hash) + value.charCodeAt(i);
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
  if (!file) {
    return false;
  }
  const treeHasNodes = Boolean(
    file.tree?.root?.children && file.tree.root.children.length > 0
  );
  const geometryCount = file.geometries ? Object.keys(file.geometries).length : 0;
  return treeHasNodes || geometryCount > 0;
};

export const snapshotHasGeometry = (file: WvspFile) => hasAnyGeometry(file);

export const loadSessionSnapshot = (): SessionSnapshot | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return null;
    }
    const parsed = JSON.parse(stored) as StoredSession;
    if (!parsed || parsed.version !== STORAGE_VERSION || !parsed.file) {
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
  if (!hasAnyGeometry(file)) {
    return;
  }
  try {
    const fileSerialized = JSON.stringify(file);
    const lastSavedHash = getLastSavedHash();
    if (lastSavedHash && lastSavedHash === hashString(fileSerialized)) {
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
