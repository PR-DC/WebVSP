/**
 * @file WebVSP settings panel theme module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from '../state.js';

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../types.js').CameraMode} CameraMode */

/** @typedef {import('../types.js').ThemeName} ThemeName */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * Applies theme and projection choices to the editor and viewport.
 */
class WEBVSP_SETTINGS_PANEL_THEME {

  /**
   * Creates the theme UI.
   * @param {AppState} state
   * @param {Scene} scene
   * @returns {object}
   */
  static createThemeUI(state, scene) {

    /**
     * @param {ThemeName} theme
     */
    const applyTheme = (theme) => {
      document.body.dataset.theme = theme;
      try {
        localStorage.setItem(storageKeys.theme, theme);
      } catch {}
      const themeSelect = document.getElementById('theme-select');
      if(themeSelect) {
        themeSelect.value = theme;
      }
      scene.setTheme(theme);
    };

    /**
     * @param {CameraMode} mode
     */
    const applyCameraMode = (mode, persist = true) => {
      if(state.cameraMode === mode) {
        return;
      }
      state.cameraMode = mode;
      scene.setCameraMode(mode);
      const cameraSelect = document.getElementById('camera-select');
      if(cameraSelect) {
        cameraSelect.value = mode;
      }
      if(persist) {
        try {
          localStorage.setItem(storageKeys.camera, mode);
        } catch {}
      }
      scene.updateStatsText();
    };

    return { applyTheme, applyCameraMode };
  }
}

export const { createThemeUI } = WEBVSP_SETTINGS_PANEL_THEME;
