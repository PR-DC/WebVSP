/**
 * @file WebVSP settings module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from './state.js';
/** @typedef {import('./state.js').AppState} AppState */
/** @typedef {import('./types.js').CameraMode} CameraMode */
/** @typedef {import('./types.js').ThemeName} ThemeName */

/**
 * @typedef {object} ThemeUi
 * @property {(name: 'light' | 'dark') => void} applyTheme
 * @property {(mode: 'orthographic' | 'perspective', persist?: boolean) => void} applyCameraMode
 */

/**
 * @param {AppState} state
 */
export const restoreTabState = (state) => {
  try {
    const stored = localStorage.getItem(storageKeys.tabState);
    if(stored) {
      const parsed = JSON.parse(stored);
      Object.entries(parsed).forEach(([key, value]) => {
        if(typeof value === 'string') {
          state.lastTabByNode.set(key, value);
        }
      });
    }
  } catch {}
};

/**
 * @param {ThemeUi} themeUi
 */
export const restoreTheme = (themeUi) => {
  try {
    const storedTheme = localStorage.getItem(storageKeys.theme);
    themeUi.applyTheme(storedTheme === 'light' ? 'light' : 'dark');
  } catch {
    themeUi.applyTheme('dark');
  }
};

/**
 * @param {ThemeUi} themeUi
 */
export const restoreCamera = (themeUi) => {
  try {
    const storedCamera = localStorage.getItem(storageKeys.camera);
    themeUi.applyCameraMode(storedCamera === 'orthographic' ? 'orthographic' : 'perspective', false);
  } catch {
    themeUi.applyCameraMode('perspective', false);
  }
};
