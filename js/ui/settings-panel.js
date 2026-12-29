/**
 * @file WebVSP settings panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from '../state.js';

/** @typedef {import('../state.js').AppState} AppState */
import { readBoolStorage, writeBoolStorage } from '../helpers.js';
import { createThemeUI } from './settings-panel-theme.js';
import { restoreCamera, restoreTheme } from '../settings.js';

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */
import { applyLanguage } from '../i18n.js';

/** @typedef {import('../i18n.js').LanguageCode} LanguageCode */

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} ThemeUi
 * @property {(name: 'light' | 'dark') => void} applyTheme
 * @property {(mode: 'orthographic' | 'perspective') => void} applyCameraMode
 */

/**
 * @typedef {object} VisibilityUi
 * @property {(visible: boolean, persist?: boolean) => void} setGridVisible
 * @property {(visible: boolean, persist?: boolean) => void} setOriginVisible
 */

/**
 * Binds saved preferences to the settings controls.
 */
class WEBVSP_SETTINGS_PANEL {

  /**
   * Attaches the settings handlers.
   * @param {Scene} scene
   * @param {ThemeUi} themeUi
   * @param {VisibilityUi} visibilityUi
   * @returns {void}
   */
  static attachSettingsHandlers(scene, themeUi, visibilityUi) {
    const toggleGrid = document.getElementById('toggle-grid');
    if(toggleGrid) {
      const initial = readBoolStorage(storageKeys.grid, true);
      visibilityUi.setGridVisible(initial, false);
      toggleGrid.addEventListener('change', () => {
        visibilityUi.setGridVisible(toggleGrid.checked);
      });
    }

    const toggleOrigin = document.getElementById('toggle-origin');
    if(toggleOrigin) {
      const initial = readBoolStorage(storageKeys.origin, true);
      visibilityUi.setOriginVisible(initial, false);
      toggleOrigin.addEventListener('change', () => {
        visibilityUi.setOriginVisible(toggleOrigin.checked);
      });
    }

    const themeSelect = document.getElementById('theme-select');
    themeSelect?.addEventListener('change', () => {
      const nextTheme = themeSelect.value === 'light' ? 'light' : 'dark';
      themeUi.applyTheme(nextTheme);
    });

    const cameraSelect = document.getElementById('camera-select');
    cameraSelect?.addEventListener('change', () => {
      const nextMode = cameraSelect.value === 'orthographic' ? 'orthographic' : 'perspective';
      themeUi.applyCameraMode(nextMode);
    });

    const languageSelect = document.getElementById('language-select');
    languageSelect?.addEventListener('change', () => {
      void applyLanguage(languageSelect.value);
    });
  }

  /**
   * Creates the settings panel.
   * @param {AppState} state
   * @param {Scene} scene
   * @returns {object}
   */
  static createSettingsPanel(state, scene) {
    const themeUi = createThemeUI(state, scene);

    /**
     * @param {boolean} visible
     */
    const setGridVisible = (visible, persist = true) => {
      const input = document.getElementById('toggle-grid');
      if(input) {
        input.checked = visible;
      }
      scene.setGridVisible(visible);
      if(persist) {
        writeBoolStorage(storageKeys.grid, visible);
      }
    };

    /**
     * @param {boolean} visible
     */
    const setOriginVisible = (visible, persist = true) => {
      const input = document.getElementById('toggle-origin');
      if(input) {
        input.checked = visible;
      }
      scene.setOriginVisible(visible);
      if(persist) {
        writeBoolStorage(storageKeys.origin, visible);
      }
    };
    restoreTheme(themeUi);
    restoreCamera(themeUi);
    attachSettingsHandlers(scene, themeUi, { setGridVisible, setOriginVisible });
    return { themeUi, setGridVisible, setOriginVisible };
  }
}

export const { attachSettingsHandlers, createSettingsPanel } = WEBVSP_SETTINGS_PANEL;
