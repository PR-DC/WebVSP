/**
 * @file WebVSP settings panel theme module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import { storageKeys } from '../state.js';
import type { CameraMode, ThemeName } from '../types.js';
import type { createScene } from '../scene/scene.js';

type Scene = ReturnType<typeof createScene>;

export const createThemeUI = (state: AppState, scene: Scene) => {
  const applyTheme = (theme: ThemeName) => {
    document.body.dataset.theme = theme;
    try {
      localStorage.setItem(storageKeys.theme, theme);
    } catch {}
    const themeSelect = document.getElementById('theme-select') as HTMLSelectElement | null;
    if(themeSelect) {
      themeSelect.value = theme;
    }
    scene.setTheme(theme);
  };

  const applyCameraMode = (mode: CameraMode, persist = true) => {
    if(state.cameraMode === mode) {
      return;
    }
    state.cameraMode = mode;
    scene.setCameraMode(mode);
    const cameraSelect = document.getElementById('camera-select') as HTMLSelectElement | null;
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
};
