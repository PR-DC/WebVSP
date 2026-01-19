import type { AppState } from "../state.js";
import { storageKeys } from "../state.js";
import { readBoolStorage, writeBoolStorage } from "../helpers.js";
import { createThemeUI } from "./settings-panel-theme.js";
import { restoreCamera, restoreTheme } from "../settings.js";
import type { createScene } from "../scene/scene.js";
import { applyLanguage, type LanguageCode } from "../i18n.js";

type Scene = ReturnType<typeof createScene>;

type ThemeUi = {
  applyTheme: (name: "light" | "dark") => void;
  applyCameraMode: (mode: "orthographic" | "perspective") => void;
};

export const attachSettingsHandlers = (scene: Scene, themeUi: ThemeUi) => {
  const toggleGrid = document.getElementById("toggle-grid") as HTMLInputElement | null;
  if (toggleGrid) {
    const initial = readBoolStorage(storageKeys.grid, true);
    toggleGrid.checked = initial;
    scene.setGridVisible(initial);
    toggleGrid.addEventListener("change", () => {
      scene.setGridVisible(toggleGrid.checked);
      writeBoolStorage(storageKeys.grid, toggleGrid.checked);
    });
  }

  const toggleOrigin = document.getElementById("toggle-origin") as HTMLInputElement | null;
  if (toggleOrigin) {
    const initial = readBoolStorage(storageKeys.origin, true);
    toggleOrigin.checked = initial;
    scene.setOriginVisible(initial);
    toggleOrigin.addEventListener("change", () => {
      scene.setOriginVisible(toggleOrigin.checked);
      writeBoolStorage(storageKeys.origin, toggleOrigin.checked);
    });
  }

  const themeSelect = document.getElementById("theme-select") as HTMLSelectElement | null;
  themeSelect?.addEventListener("change", () => {
    const nextTheme = themeSelect.value === "light" ? "light" : "dark";
    themeUi.applyTheme(nextTheme);
  });

  const cameraSelect = document.getElementById("camera-select") as HTMLSelectElement | null;
  cameraSelect?.addEventListener("change", () => {
    const nextMode = cameraSelect.value === "orthographic" ? "orthographic" : "perspective";
    themeUi.applyCameraMode(nextMode);
  });

  const languageSelect = document.getElementById("language-select") as HTMLSelectElement | null;
  languageSelect?.addEventListener("change", () => {
    void applyLanguage(languageSelect.value as LanguageCode);
  });
};

export const createSettingsPanel = (state: AppState, scene: Scene) => {
  const themeUi = createThemeUI(state, scene);
  restoreTheme(themeUi);
  restoreCamera(themeUi);
  attachSettingsHandlers(scene, themeUi);
  return { themeUi };
};



