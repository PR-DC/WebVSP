/**
 * @file WebVSP settings panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import { storageKeys } from '../state.js';
import { readBoolStorage, writeBoolStorage } from '../helpers.js';
import { createThemeUI } from './settings-panel-theme.js';
import { restoreCamera, restoreTheme } from '../settings.js';
import type { createScene } from '../scene/scene.js';
import { applyLanguage, type LanguageCode } from '../i18n.js';

type Scene = ReturnType<typeof createScene>;

type ThemeUi = {
  applyTheme: (name: 'light' | 'dark') => void;
  applyCameraMode: (mode: 'orthographic' | 'perspective') => void;
};

type VisibilityUi = {
  setGridVisible: (visible: boolean, persist?: boolean) => void;
  setOriginVisible: (visible: boolean, persist?: boolean) => void;
};

export const attachSettingsHandlers = (scene: Scene, themeUi: ThemeUi, visibilityUi: VisibilityUi) => {
  const toggleGrid = document.getElementById('toggle-grid') as HTMLInputElement | null;
  if(toggleGrid) {
    const initial = readBoolStorage(storageKeys.grid, true);
    visibilityUi.setGridVisible(initial, false);
    toggleGrid.addEventListener('change', () => {
      visibilityUi.setGridVisible(toggleGrid.checked);
    });
  }

  const toggleOrigin = document.getElementById('toggle-origin') as HTMLInputElement | null;
  if(toggleOrigin) {
    const initial = readBoolStorage(storageKeys.origin, true);
    visibilityUi.setOriginVisible(initial, false);
    toggleOrigin.addEventListener('change', () => {
      visibilityUi.setOriginVisible(toggleOrigin.checked);
    });
  }

  const themeSelect = document.getElementById('theme-select') as HTMLSelectElement | null;
  themeSelect?.addEventListener('change', () => {
    const nextTheme = themeSelect.value === 'light' ? 'light' : 'dark';
    themeUi.applyTheme(nextTheme);
  });

  const cameraSelect = document.getElementById('camera-select') as HTMLSelectElement | null;
  cameraSelect?.addEventListener('change', () => {
    const nextMode = cameraSelect.value === 'orthographic' ? 'orthographic' : 'perspective';
    themeUi.applyCameraMode(nextMode);
  });

  const languageSelect = document.getElementById('language-select') as HTMLSelectElement | null;
  languageSelect?.addEventListener('change', () => {
    void applyLanguage(languageSelect.value as LanguageCode);
  });
};

export const createSettingsPanel = (state: AppState, scene: Scene) => {
  const themeUi = createThemeUI(state, scene);
  const setGridVisible = (visible: boolean, persist = true) => {
    const input = document.getElementById('toggle-grid') as HTMLInputElement | null;
    if(input) {
      input.checked = visible;
    }
    scene.setGridVisible(visible);
    if(persist) {
      writeBoolStorage(storageKeys.grid, visible);
    }
  };
  const setOriginVisible = (visible: boolean, persist = true) => {
    const input = document.getElementById('toggle-origin') as HTMLInputElement | null;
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
};
