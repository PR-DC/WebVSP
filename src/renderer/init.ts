import { createAppState } from "./state.js";
import { createGeometry } from "./geometry/geometry.js";
import { initUi } from "./ui/ui.js";
import { initTutorial } from "./ui/tutorial.js";
import { initSceneManager } from "./scene/scene-manager.js";
import { initWasm } from "./wasm.js";
import { initI18n, t } from "./i18n.js";
import { loadSessionSnapshot, clearSessionSnapshot, snapshotHasGeometry } from "./session.js";
import type { SessionSnapshot } from "./session.js";

const waitForAnimationFrames = (count: number) =>
  new Promise<void>((resolve) => {
    let remaining = count;
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

const waitForFonts = () => {
  if ("fonts" in document) {
    return (document.fonts as FontFaceSet).ready.catch(() => undefined);
  }
  return Promise.resolve();
};

const waitForDelay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export const initApp = async () => {
  const state = createAppState();
  await initI18n();
  const storedSession = loadSessionSnapshot();
  const restoreCandidate =
    storedSession && snapshotHasGeometry(storedSession.file) ? storedSession : null;
  const buildPrompt = (savedAt: number) => {
    const template = t("session.recover.prompt");
    const formatted = new Date(savedAt).toLocaleString();
    return template.includes("{time}")
      ? template.replace("{time}", formatted)
      : `${template} (${formatted})`;
  };
  const showRestoreDialog = (session: SessionSnapshot) =>
    new Promise<boolean>((resolve) => {
      const dialog = document.getElementById("restore-dialog");
      const messageEl = document.getElementById("restore-message");
      const confirmBtn = document.getElementById("restore-confirm") as HTMLButtonElement | null;
      const discardBtn = document.getElementById("restore-discard") as HTMLButtonElement | null;
      const closeBtn = document.getElementById("restore-close") as HTMLButtonElement | null;
      if (!dialog || !messageEl || !confirmBtn || !discardBtn) {
        resolve(false);
        return;
      }
      messageEl.textContent = buildPrompt(session.savedAt);
      dialog.classList.add("open");
      dialog.setAttribute("aria-hidden", "false");
      const cleanup = (result: boolean) => {
        dialog.classList.remove("open");
        dialog.setAttribute("aria-hidden", "true");
        confirmBtn.removeEventListener("click", onConfirm);
        discardBtn.removeEventListener("click", onDiscard);
        closeBtn?.removeEventListener("click", onDiscard);
        document.removeEventListener("keydown", onKeydown);
        resolve(result);
      };
      const onConfirm = () => cleanup(true);
      const onDiscard = () => cleanup(false);
      const onKeydown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          cleanup(false);
        }
      };
      confirmBtn.addEventListener("click", onConfirm);
      discardBtn.addEventListener("click", onDiscard);
      closeBtn?.addEventListener("click", onDiscard);
      document.addEventListener("keydown", onKeydown);
      confirmBtn.focus();
    });
  const sceneStatsEl = document.getElementById("scene-stats");
  const viewport = document.getElementById("viewport");
  let selectGeometryFromScene: (id: string, label?: string) => void = () => {};
  const { scene } = initSceneManager({
    viewport,
    statsEl: sceneStatsEl,
    onPickGeometry: (nodeId, label) => {
      selectGeometryFromScene(nodeId, label);
    }
  });
  const geometry = createGeometry(state, scene);
  const uiManager = initUi(state, geometry, scene, {
    initialSession: null
  });
  selectGeometryFromScene = uiManager.selectGeometryFromScene;
  initTutorial();
  const wasmReady = initWasm(state, geometry);

  if (restoreCandidate) {
    const requestRestore = async () => {
      const shouldRestore = await showRestoreDialog(restoreCandidate);
      if (shouldRestore) {
        uiManager.applySession(restoreCandidate.file);
        clearSessionSnapshot();
      }
    };
    if (document.getElementById("splash")) {
      window.addEventListener("webvsp:splash-removed", requestRestore, { once: true });
    } else {
      void requestRestore();
    }
  }

  const splash = document.getElementById("splash");
  if (splash) {
    let splashRemoved = false;
    const removeSplash = () => {
      if (splashRemoved) {
        return;
      }
      splashRemoved = true;
      splash.remove();
      window.dispatchEvent(new Event("webvsp:splash-removed"));
    };
    splash.addEventListener("transitionend", removeSplash, { once: true });
    const reveal = async () => {
      await Promise.all([wasmReady, waitForFonts(), waitForAnimationFrames(2)]);
      await waitForDelay(1000);
      splash.classList.add("hidden");
      window.setTimeout(removeSplash, 1600);
    };
    void reveal();
  }
};

