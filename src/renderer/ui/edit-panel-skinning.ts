import type { AppState } from "../state.js";
import type { Geometry } from "../geometry/geometry.js";
import type { createScene } from "../scene/scene.js";
import type { SkinSide, SkinningParams, XSecState } from "../types.js";
import { normalizeSkinningParams } from "../geometry/geometry-skinning.js";
import { bindNumberInputCommit, bindRangePair, clampIndexForState, getXSecBoxIndex } from "../helpers.js";

const sides = [
  { key: "top", label: "Top" },
  { key: "right", label: "Right" },
  { key: "bottom", label: "Bottom" },
  { key: "left", label: "Left" }
] as const;

const props = [
  { key: "angle", label: "Angle", step: "0.1", min: "-90", max: "90" },
  { key: "slew", label: "Slew", step: "0.1", min: "-90", max: "90" },
  { key: "strength", label: "Strength", step: "0.01", min: "0", max: "5" },
  { key: "curvature", label: "Curvature", step: "0.01", min: "-5", max: "5" }
] as const;

type SkinSetKey = Extract<keyof SkinSide["left"], `${string}Set`>;

const getSetKey = (key: typeof props[number]["key"]): SkinSetKey =>
  `${key}Set` as SkinSetKey;

const getSkinPanel = () => document.getElementById("skinning-panel");

const buildSkinningPanel = () => {
  const panel = getSkinPanel();
  if (!panel) {
    return;
  }
  const headerCells = `
    <div class="skinning-grid-head"></div>
    <div class="skinning-grid-head">L Set</div>
    <div class="skinning-grid-head">L Val</div>
    <div class="skinning-grid-head">Eq</div>
    <div class="skinning-grid-head">R Set</div>
    <div class="skinning-grid-head">R Val</div>
  `;

  const buildSide = (sideKey: string, label: string) => {
    const rows = props
      .map((prop) => {
        const base = `skin-${sideKey}-${prop.key}`;
        return `
          <div class="skinning-grid-label">${prop.label}</div>
          <input id="${base}-l-set" type="checkbox" />
          <input id="${base}-l" type="number" step="${prop.step}" min="${prop.min}" max="${prop.max}" />
          <input id="${base}-eq" type="checkbox" />
          <input id="${base}-r-set" type="checkbox" />
          <input id="${base}-r" type="number" step="${prop.step}" min="${prop.min}" max="${prop.max}" />
        `;
      })
      .join("");
    return `
      <div class="skinning-section" data-side="${sideKey}">
        <div class="skinning-section-header">
          <div class="skinning-section-title">${label} Side</div>
          <label class="skinning-continuity">
            <span>Continuity</span>
            <select id="skin-${sideKey}-cont">
              <option value="0">C0</option>
              <option value="1">C1</option>
              <option value="2">C2</option>
            </select>
          </label>
        </div>
        <div class="skinning-grid">
          ${headerCells}
          ${rows}
        </div>
      </div>
    `;
  };

  panel.innerHTML = `
    <div class="skinning-panel">
      <div class="slider-row">
        <div class="slider-label"><span>Section</span></div>
        <div class="slider-controls">
          <input id="skin-index-range" type="range" min="1" max="1" step="1" />
          <input id="skin-index" type="number" min="1" step="1" />
        </div>
      </div>
      <div class="field">
        <label>Num XSecs</label>
        <div class="field-output" id="skin-count">-</div>
      </div>
      <div class="panel-title">Symmetry</div>
      <div class="toggle-row">
        <label><input id="skin-all-sym" type="checkbox" />All Sym</label>
        <label><input id="skin-tb-sym" type="checkbox" />T/B Sym</label>
        <label><input id="skin-rl-sym" type="checkbox" />R/L Sym</label>
      </div>
      ${sides.map((side) => buildSide(side.key, side.label)).join("")}
    </div>
  `;
};

const getSide = (skin: SkinningParams, key: typeof sides[number]["key"]): SkinSide => skin[key];

type Scene = ReturnType<typeof createScene>;

type XSecSync = {
  applyXSecInputs: (state: XSecState) => void;
};

export const createEditPanelSkinning = (state: AppState, geometry: Geometry, scene: Scene) => {
  buildSkinningPanel();
  let xsecSync: XSecSync | null = null;

  const isSkinningTabActive = () =>
    document.body.dataset.activeEditorTab === "skinning" &&
    document.body.dataset.editorOpen !== "false";
  const isXSecTabActive = () =>
    document.body.dataset.activeEditorTab === "xsec" &&
    document.body.dataset.editorOpen !== "false";

  const updateSectionHighlights = (enabled: boolean) => {
    if (!state.activeGeometryId) {
      return;
    }
    const xsecState = geometry.getFuselageXSecState(state.activeGeometryId);
    if (!xsecState) {
      return;
    }
    if (enabled) {
      scene.setSectionHighlight(state.activeGeometryId, xsecState.activeIndex, true);
      scene.setSectionBoxHighlight(state.activeGeometryId, getXSecBoxIndex(xsecState), true);
      scene.setSkinningGuidesVisible(state.activeGeometryId, true);
      return;
    }
    if (isXSecTabActive()) {
      scene.setSkinningGuidesVisible(state.activeGeometryId, false);
      return;
    }
    scene.setSectionHighlight(state.activeGeometryId, xsecState.activeIndex, false);
    scene.setSectionBoxHighlight(state.activeGeometryId, getXSecBoxIndex(xsecState), false);
    scene.setSkinningGuidesVisible(state.activeGeometryId, false);
  };

  const getActiveXSecState = () => {
    if (!state.activeGeometryId) {
      return null;
    }
    return geometry.getFuselageXSecState(state.activeGeometryId);
  };

  const applySkinningInputs = (xsecState: XSecState) => {
    const section = geometry.getActiveXSec(xsecState);
    const countEl = document.getElementById("skin-count");
    if (countEl) {
      countEl.textContent = xsecState.sections.length.toString();
    }
    const indexRange = document.getElementById("skin-index-range") as HTMLInputElement | null;
    const indexInput = document.getElementById("skin-index") as HTMLInputElement | null;
    if (indexRange) {
      indexRange.max = xsecState.sections.length.toString();
      indexRange.value = (xsecState.activeIndex + 1).toString();
    }
    if (indexInput) {
      indexInput.max = xsecState.sections.length.toString();
      indexInput.value = (xsecState.activeIndex + 1).toString();
    }

    const skin = section.skinning;
    const allSym = document.getElementById("skin-all-sym") as HTMLInputElement | null;
    const tbSym = document.getElementById("skin-tb-sym") as HTMLInputElement | null;
    const rlSym = document.getElementById("skin-rl-sym") as HTMLInputElement | null;
    if (allSym) {
      allSym.checked = skin.allSym;
    }
    if (tbSym) {
      tbSym.checked = skin.tbSym;
      tbSym.disabled = skin.allSym;
    }
    if (rlSym) {
      rlSym.checked = skin.rlSym;
      rlSym.disabled = skin.allSym;
    }

    sides.forEach((side) => {
      const sideParams = getSide(skin, side.key);
      const contSelect = document.getElementById(
        `skin-${side.key}-cont`
      ) as HTMLSelectElement | null;
      if (contSelect) {
        contSelect.value = sideParams.continuity.toString();
      }
      props.forEach((prop) => {
        const leftSet = document.getElementById(
          `skin-${side.key}-${prop.key}-l-set`
        ) as HTMLInputElement | null;
        const leftInput = document.getElementById(
          `skin-${side.key}-${prop.key}-l`
        ) as HTMLInputElement | null;
        const eqInput = document.getElementById(
          `skin-${side.key}-${prop.key}-eq`
        ) as HTMLInputElement | null;
        const rightSet = document.getElementById(
          `skin-${side.key}-${prop.key}-r-set`
        ) as HTMLInputElement | null;
        const rightInput = document.getElementById(
          `skin-${side.key}-${prop.key}-r`
        ) as HTMLInputElement | null;
        const setKey = getSetKey(prop.key);
        if (leftSet) {
          leftSet.checked = !!sideParams.left[setKey];
        }
        if (leftInput) {
          leftInput.value = String(sideParams.left[prop.key]);
        }
        if (eqInput) {
          eqInput.checked = !!sideParams.equal[prop.key];
        }
        if (rightSet) {
          rightSet.checked = !!sideParams.right[setKey];
        }
        if (rightInput) {
          rightInput.value = String(sideParams.right[prop.key]);
        }
      });
    });

    updateSkinningControlState(skin, xsecState.activeIndex, xsecState.sections.length);
    updateSectionHighlights(isSkinningTabActive());
  };

  const updateSkinningControlState = (
    skin: SkinningParams,
    activeIndex: number,
    xsecCount: number
  ) => {
    sides.forEach((side) => {
      const sideParams = getSide(skin, side.key);
      const isTop = side.key === "top";
      const sideDisabled =
        (skin.allSym && side.key !== "top") ||
        (skin.tbSym && side.key === "bottom") ||
        (skin.rlSym && side.key === "left");
      const contSelect = document.getElementById(
        `skin-${side.key}-cont`
      ) as HTMLSelectElement | null;
      if (contSelect) {
        contSelect.disabled = !isTop || activeIndex === 0 || activeIndex === xsecCount - 1;
      }
      props.forEach((prop) => {
        const leftSet = document.getElementById(
          `skin-${side.key}-${prop.key}-l-set`
        ) as HTMLInputElement | null;
        const leftInput = document.getElementById(
          `skin-${side.key}-${prop.key}-l`
        ) as HTMLInputElement | null;
        const eqInput = document.getElementById(
          `skin-${side.key}-${prop.key}-eq`
        ) as HTMLInputElement | null;
        const rightSet = document.getElementById(
          `skin-${side.key}-${prop.key}-r-set`
        ) as HTMLInputElement | null;
        const rightInput = document.getElementById(
          `skin-${side.key}-${prop.key}-r`
        ) as HTMLInputElement | null;
        const setKey = getSetKey(prop.key);

        const leftSetValue = !!sideParams.left[setKey];
        const rightSetValue = !!sideParams.right[setKey];
        const eqValue = !!sideParams.equal[prop.key];
        const contLock =
          prop.key === "curvature" ? sideParams.continuity >= 2 : sideParams.continuity >= 1;
        const setDisabled =
          sideDisabled ||
          prop.key === "strength" ||
          prop.key === "slew" ||
          (!isTop && (prop.key === "angle" || prop.key === "curvature"));

        if (leftSet) {
          leftSet.disabled = setDisabled;
        }
        if (leftInput) {
          leftInput.disabled = sideDisabled || !leftSetValue;
        }
        if (eqInput) {
          eqInput.disabled = sideDisabled || contLock || !leftSetValue;
        }
        if (rightSet) {
          rightSet.disabled = setDisabled || eqValue || contLock;
        }
        if (rightInput) {
          rightInput.disabled = sideDisabled || eqValue || !rightSetValue;
        }
      });
    });
  };

  const updateSkinningMesh = () => {
    if (!state.activeGeometryId) {
      return;
    }
    geometry.updateGeometryMesh(state.activeGeometryId);
    const xsecState = getActiveXSecState();
    if (xsecState) {
      applySkinningInputs(xsecState);
    }
  };

  const syncSkinningState = (skin: SkinningParams): SkinningParams => normalizeSkinningParams(skin);

  const attachSkinningHandlers = () => {
    const skinningPanel = document.querySelector<HTMLElement>(".tab-panel[data-panel=\"skinning\"]");
    if (skinningPanel) {
      const syncHighlight = () => {
        const enabled =
          skinningPanel.classList.contains("active") &&
          document.body.dataset.editorOpen !== "false";
        updateSectionHighlights(enabled);
      };
      const observer = new MutationObserver(syncHighlight);
      observer.observe(skinningPanel, { attributes: true, attributeFilter: ["class"] });
      syncHighlight();
    }

    const clampIndexValue = (value: number) => clampIndexForState(getActiveXSecState(), value);
    const applyIndex = (value: number) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const nextIndex = Math.min(
        Math.max(Math.round(value) - 1, 0),
        xsecState.sections.length - 1
      );
      xsecState.activeIndex = nextIndex;
      xsecSync?.applyXSecInputs(xsecState);
      applySkinningInputs(xsecState);
    };
    bindRangePair("skin-index-range", "skin-index", applyIndex, {
      isInt: true,
      clamp: clampIndexValue
    });

    const allSym = document.getElementById("skin-all-sym") as HTMLInputElement | null;
    const tbSym = document.getElementById("skin-tb-sym") as HTMLInputElement | null;
    const rlSym = document.getElementById("skin-rl-sym") as HTMLInputElement | null;
    const applySym = () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = geometry.getActiveXSec(xsecState);
      if (allSym) {
        section.skinning.allSym = allSym.checked;
      }
      if (tbSym) {
        section.skinning.tbSym = tbSym.checked;
      }
      if (rlSym) {
        section.skinning.rlSym = rlSym.checked;
      }
      section.skinning = syncSkinningState(section.skinning);
      applySkinningInputs(xsecState);
      updateSkinningMesh();
    };
    allSym?.addEventListener("change", applySym);
    tbSym?.addEventListener("change", applySym);
    rlSym?.addEventListener("change", applySym);

    sides.forEach((side) => {
      const contSelect = document.getElementById(
        `skin-${side.key}-cont`
      ) as HTMLSelectElement | null;
      contSelect?.addEventListener("change", () => {
        const xsecState = getActiveXSecState();
        if (!xsecState || !contSelect) {
          return;
        }
        const section = geometry.getActiveXSec(xsecState);
        const sideParams = getSide(section.skinning, side.key);
        sideParams.continuity = Number.parseInt(contSelect.value, 10) || 0;
        section.skinning = syncSkinningState(section.skinning);
        applySkinningInputs(xsecState);
        updateSkinningMesh();
      });

      props.forEach((prop) => {
        const leftSet = document.getElementById(
          `skin-${side.key}-${prop.key}-l-set`
        ) as HTMLInputElement | null;
        const leftInput = document.getElementById(
          `skin-${side.key}-${prop.key}-l`
        ) as HTMLInputElement | null;
        const eqInput = document.getElementById(
          `skin-${side.key}-${prop.key}-eq`
        ) as HTMLInputElement | null;
        const rightSet = document.getElementById(
          `skin-${side.key}-${prop.key}-r-set`
        ) as HTMLInputElement | null;
        const rightInput = document.getElementById(
          `skin-${side.key}-${prop.key}-r`
        ) as HTMLInputElement | null;

        leftSet?.addEventListener("change", () => {
          const xsecState = getActiveXSecState();
          if (!xsecState || !leftSet) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          const setKey = getSetKey(prop.key);
          sideParams.left[setKey] = leftSet.checked;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });

        rightSet?.addEventListener("change", () => {
          const xsecState = getActiveXSecState();
          if (!xsecState || !rightSet) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          const setKey = getSetKey(prop.key);
          sideParams.right[setKey] = rightSet.checked;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });

        eqInput?.addEventListener("change", () => {
          const xsecState = getActiveXSecState();
          if (!xsecState || !eqInput) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          sideParams.equal[prop.key] = eqInput.checked;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });

        bindNumberInputCommit(leftInput, (value) => {
          const xsecState = getActiveXSecState();
          if (!xsecState) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          sideParams.left[prop.key] = value;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });

        bindNumberInputCommit(rightInput, (value) => {
          const xsecState = getActiveXSecState();
          if (!xsecState) {
            return;
          }
          const section = geometry.getActiveXSec(xsecState);
          const sideParams = getSide(section.skinning, side.key);
          sideParams.right[prop.key] = value;
          section.skinning = syncSkinningState(section.skinning);
          applySkinningInputs(xsecState);
          updateSkinningMesh();
        });
      });
    });

    document.addEventListener("editor-tab-change", (event) => {
      const tab = (event as CustomEvent<string>).detail;
      updateSectionHighlights(tab === "skinning");
    });

    document.addEventListener("editor-open-change", (event) => {
      const open = (event as CustomEvent<boolean>).detail;
      if (!open) {
        updateSectionHighlights(false);
        return;
      }
      updateSectionHighlights(isSkinningTabActive());
    });
  };

  const setXSecSync = (sync: XSecSync) => {
    xsecSync = sync;
  };

  return { applySkinningInputs, attachSkinningHandlers, setXSecSync };
};
