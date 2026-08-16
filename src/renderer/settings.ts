/**
 * @file WebVSP settings module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from './state.js';
import { storageKeys } from './state.js';
import type { CameraMode, ThemeName } from './types.js';

type ThemeUi = {
  applyTheme: (name: 'light' | 'dark') => void;
  applyCameraMode: (mode: 'orthographic' | 'perspective', persist?: boolean) => void;
};

export const restoreTabState = (state: AppState) => {
  try {
    const stored = localStorage.getItem(storageKeys.tabState);
    if(stored) {
      const parsed = JSON.parse(stored) as Record<string, string>;
      Object.entries(parsed).forEach(([key, value]) => {
        if(typeof value === 'string') {
          state.lastTabByNode.set(key, value);
        }
      });
    }
  } catch {}
};

export const restoreTheme = (themeUi: ThemeUi) => {
  try {
    const storedTheme = localStorage.getItem(storageKeys.theme) as ThemeName | null;
    themeUi.applyTheme(storedTheme === 'light' ? 'light' : 'dark');
  } catch {
    themeUi.applyTheme('dark');
  }
};

export const restoreCamera = (themeUi: ThemeUi) => {
  try {
    const storedCamera = localStorage.getItem(storageKeys.camera) as CameraMode | null;
    themeUi.applyCameraMode(storedCamera === 'orthographic' ? 'orthographic' : 'perspective', false);
  } catch {
    themeUi.applyCameraMode('perspective', false);
  }
};
