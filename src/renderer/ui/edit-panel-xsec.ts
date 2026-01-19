import type { AppState } from "../state.js";
import type { Geometry } from "../geometry/geometry.js";
import type { createScene } from "../scene/scene.js";
import type { GeometryType } from "../geometry/geometry-types.js";
import type { CrossSectionType, XSec, XSecState } from "../types.js";
import { emitHistoryCommit, emitHistorySchedule } from "../history.js";
import { parseAirfoilFile, parseFuseFile } from "../geometry/geometry-airfoils.js";
import { allocateXSecId, cloneCrossSectionParams } from "../geometry/geometry-defaults.js";
import {
  bindRangePair,
  clampIndexForState,
  getXSecBoxIndex,
  setRangePairValue
} from "../helpers.js";
import {
  ensureCstCoeffs,
  renderCstCoeffList,
  syncWedgeSymmetryInputs,
  applySixSeriesSelection,
  parseSixSeriesSelection
} from "./edit-panel-airfoil-helpers.js";
import { createEditCurveUi } from "./cross-section-edit-curve-ui.js";

type Scene = ReturnType<typeof createScene>;

type SkinningSync = {
  applySkinningInputs: (state: XSecState) => void;
};

export const createEditPanelXSec = (
  state: AppState,
  geometry: Geometry,
  scene: Scene,
  skinningSync?: SkinningSync
) => {
  const isXSecTabActive = () =>
    document.body.dataset.activeEditorTab === "xsec" &&
    document.body.dataset.editorOpen !== "false";

  type XSecProvider = {
    type: GeometryType;
    getState: (geomId: string) => XSecState | null;
    getDesign: (geomId: string) => unknown | null;
    ui: {
      showSectionControls: boolean;
      showLocation: boolean;
      showInterp: boolean;
      highlightSections: boolean;
      syncSkinning: boolean;
    };
  };

  const xsecProviders: Partial<Record<GeometryType, XSecProvider>> = {
    fuselage: {
      type: "fuselage",
      getState: (geomId) => geometry.getFuselageXSecState(geomId),
      getDesign: (geomId) => geometry.getFuselageDesignParams(geomId),
      ui: {
        showSectionControls: true,
        showLocation: true,
        showInterp: true,
        highlightSections: true,
        syncSkinning: true
      }
    },
    bor: {
      type: "bor",
      getState: (geomId) => geometry.getBorXSecState(geomId),
      getDesign: (geomId) => geometry.getBorDesignParams(geomId),
      ui: {
        showSectionControls: false,
        showLocation: false,
        showInterp: false,
        highlightSections: false,
        syncSkinning: false
      }
    }
  };

  const getXSecProvider = (type: GeometryType | null | undefined) =>
    type ? xsecProviders[type] ?? null : null;

  const getActiveXSecProvider = () => {
    if (!state.activeGeometryId) {
      return null;
    }
    const entry = geometry.getGeometryEntry(state.activeGeometryId);
    if (!entry) {
      return null;
    }
    return getXSecProvider(entry.type);
  };

  const updateSectionHighlights = (enabled: boolean) => {
    if (!state.activeGeometryId) {
      return;
    }
    const provider = getActiveXSecProvider();
    if (!provider || !provider.ui.highlightSections) {
      return;
    }
    const xsecState = provider.getState(state.activeGeometryId);
    if (!xsecState) {
      return;
    }
    scene.setSectionHighlight(state.activeGeometryId, xsecState.activeIndex, enabled);
    scene.setSectionBoxHighlight(state.activeGeometryId, getXSecBoxIndex(xsecState), enabled);
  };

  const updateXSecVisibility = (type: CrossSectionType) => {
    const widthRow = document.getElementById("xsec-width-row");
    const heightRow = document.getElementById("xsec-height-row");
    const showWidth = type !== "point";
    const showHeight = type !== "point" && type !== "circle";
    const showSizeGroup = showWidth || showHeight;
    if (widthRow) {
      widthRow.style.display = showWidth ? "" : "none";
    }
    if (heightRow) {
      heightRow.style.display = showHeight ? "" : "none";
    }
    const groups = Array.from(document.querySelectorAll<HTMLElement>(".xsec-fields"));
    const isSixteenSeries = type === "sixteen_series" || type === "one_six_series";
    const isCliType =
      isSixteenSeries || type === "five_digit" || type === "five_digit_mod" || type === "six_series";
    const showThickness = [
      "four_series",
      "four_digit_mod",
      "five_digit",
      "five_digit_mod",
      "six_series",
      "sixteen_series",
      "one_six_series",
      "biconvex",
      "wedge"
    ].includes(type);
    const showCamberGroup = [
      "four_series",
      "four_digit_mod",
      "five_digit",
      "five_digit_mod",
      "six_series",
      "sixteen_series",
      "one_six_series"
    ].includes(type);
    const groupVisibility: Record<string, boolean> = {
      common: showSizeGroup,
      thickness: showThickness,
      four_series: showCamberGroup,
      super_ellipse: type === "super_ellipse",
      rounded_rectangle: type === "rounded_rectangle",
      af_file: type === "af_file",
      thick_loc: type === "four_digit_mod" || type === "five_digit_mod" || type === "wedge",
      four_digit_mod: type === "four_digit_mod" || type === "five_digit_mod",
      six_series: type === "six_series",
      wedge: type === "wedge",
      vkt_airfoil: type === "vkt_airfoil",
      cst_airfoil: type === "cst_airfoil",
      general_fuse: type === "general_fuse",
      file_fuse: type === "file_fuse",
      edit_curve: type === "edit_curve",
      ac25_773: type === "ac25_773"
    };

    groups.forEach((group) => {
      const groupType = group.dataset.airfoil ?? "";
      const isActive = groupVisibility[groupType] ?? groupType === type;
      group.classList.toggle("active", isActive);
    });

    const camberLabel = document.getElementById("xsec-camber-label");
    const cliLabel = document.getElementById("xsec-cli-label");
    if (camberLabel) {
      camberLabel.style.display = isCliType ? "none" : "";
    }
    if (cliLabel) {
      cliLabel.style.display = isCliType ? "" : "none";
    }
    const camberRange = document.getElementById("xsec-camber-range") as HTMLInputElement | null;
    const camberInput = document.getElementById("xsec-camber") as HTMLInputElement | null;
    if (camberRange) {
      camberRange.min = "0";
      camberRange.max = isCliType ? "1" : "0.09";
      camberRange.step = isCliType ? "0.01" : "0.001";
    }
    if (camberInput) {
      camberInput.min = "0";
      camberInput.max = isCliType ? "1" : "0.09";
      camberInput.step = isCliType ? "0.01" : "0.001";
    }
    const camberLocInput = document.getElementById("xsec-camber-loc");
    const camberLocRow = camberLocInput?.closest(".slider-row") as HTMLElement | null;
    if (camberLocRow) {
      const showCamberLoc = [
        "four_series",
        "four_digit_mod",
        "five_digit",
        "five_digit_mod"
      ].includes(type);
      camberLocRow.style.display = showCamberLoc ? "" : "none";
    }
    const sharpTe = document.getElementById("xsec-sharp-te") as HTMLInputElement | null;
    const sharpTeRow = sharpTe?.closest(".field") as HTMLElement | null;
    if (sharpTeRow) {
      sharpTeRow.style.display = type === "six_series" ? "none" : "";
    }
  };

  const setXSecPanelMode = (provider: XSecProvider | null) => {
    const showSectionControls = !!provider?.ui.showSectionControls;
    const showLocation = !!provider?.ui.showLocation;
    const showInterp = !!provider?.ui.showInterp;
    const setVisible = (element: HTMLElement | null, visible: boolean) => {
      if (!element) {
        return;
      }
      element.style.display = visible ? "" : "none";
    };
    const setInputVisible = (inputId: string, selector: string, visible: boolean) => {
      const input = document.getElementById(inputId) as HTMLElement | null;
      const field = input?.closest(selector) as HTMLElement | null;
      setVisible(field, visible);
    };

    setInputVisible("xsec-index-range", ".slider-row", showSectionControls);
    setInputVisible("xsec-name", ".field", showSectionControls);
    const xsecPanel = document.querySelector(".tab-panel[data-panel=\"xsec\"]");
    const xsecGroup = xsecPanel?.querySelector<HTMLElement>(".xsec-group[data-xsec=\"xsec\"]");
    setVisible(xsecGroup?.querySelector(".xsec-actions") as HTMLElement | null, showSectionControls);
    setInputVisible("xsec-count", ".field", showSectionControls);

    const locationTitle = xsecGroup?.querySelector(
      ".panel-title[data-i18n=\"panel.location\"]"
    ) as HTMLElement | null;
    setVisible(locationTitle, showLocation);
    setInputVisible("xsec-xloc-range", ".slider-row", showLocation);
    setInputVisible("xsec-yloc-range", ".slider-row", showLocation);
    setInputVisible("xsec-zloc-range", ".slider-row", showLocation);

    const interpTitle = xsecGroup?.querySelector(
      ".panel-title[data-i18n=\"panel.interpXSecs\"]"
    ) as HTMLElement | null;
    setVisible(interpTitle, showInterp);
    setInputVisible("xsec-utess-range", ".slider-row", showInterp);
  };

  const getActiveXSec = (stateRef: XSecState) => geometry.getActiveXSec(stateRef);

  const getActiveXSecState = () => {
    if (!state.activeGeometryId) {
      return null;
    }
    const provider = getActiveXSecProvider();
    if (!provider) {
      return null;
    }
    return provider.getState(state.activeGeometryId);
  };

  const getXSecStateForId = (geomId: string) => {
    const entry = geometry.getGeometryEntry(geomId);
    if (!entry) {
      return null;
    }
    const provider = getXSecProvider(entry.type);
    return provider?.getState(geomId) ?? null;
  };

  const updateXSecMesh = () => {
    if (!state.activeGeometryId) {
      return;
    }
    const provider = getActiveXSecProvider();
    if (!provider) {
      return;
    }
    const design = provider.getDesign(state.activeGeometryId);
    if (!design) {
      return;
    }
    geometry.updateGeometryMesh(state.activeGeometryId);
    const xsecState = provider.getState(state.activeGeometryId);
    if (xsecState && skinningSync && provider.ui.syncSkinning) {
      skinningSync.applySkinningInputs(xsecState);
    }
  };

  const renderCstControls = (shape: XSec["shape"]) => {
    const { degreeUpper, degreeLower, upper, lower } = ensureCstCoeffs(shape);
    setRangePairValue("xsec-cst-degree-upper-range", "xsec-cst-degree-upper", degreeUpper);
    setRangePairValue("xsec-cst-degree-lower-range", "xsec-cst-degree-lower", degreeLower);
    renderCstCoeffList({
      container: document.getElementById("xsec-cst-upper-list"),
      idPrefix: "xsec-cst-upper",
      labelPrefix: "Au ",
      values: upper,
      onChange: (index, value) => {
        shape.cstUpper = shape.cstUpper ?? [];
        shape.cstUpper[index] = value;
        updateXSecMesh();
      }
    });
    renderCstCoeffList({
      container: document.getElementById("xsec-cst-lower-list"),
      idPrefix: "xsec-cst-lower",
      labelPrefix: "Ai ",
      values: lower,
      onChange: (index, value) => {
        shape.cstLower = shape.cstLower ?? [];
        shape.cstLower[index] = value;
        updateXSecMesh();
      }
    });
  };

  const editCurveUi = createEditCurveUi({
    baseId: "xsec",
    getShape: () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return null;
      }
      return getActiveXSec(xsecState).shape;
    },
    onMeshUpdate: updateXSecMesh,
    onCommit: emitHistoryCommit,
    onSchedule: emitHistorySchedule,
    getWasmApi: () => state.wasmApi,
    showPointIcons: true
  });

  const applyXSecInputs = (xsecState: XSecState) => {
    const provider = getActiveXSecProvider();
    setXSecPanelMode(provider);
    const section = getActiveXSec(xsecState);
    const countEl = document.getElementById("xsec-count");
    if (countEl) {
      countEl.textContent = xsecState.sections.length.toString();
    }

    const indexRange = document.getElementById("xsec-index-range") as HTMLInputElement | null;
    const indexInput = document.getElementById("xsec-index") as HTMLInputElement | null;
    if (indexRange) {
      indexRange.max = xsecState.sections.length.toString();
      indexRange.value = (xsecState.activeIndex + 1).toString();
    }
    if (indexInput) {
      indexInput.max = xsecState.sections.length.toString();
      indexInput.value = (xsecState.activeIndex + 1).toString();
    }

    const nameInput = document.getElementById("xsec-name") as HTMLInputElement | null;
    if (nameInput) {
      nameInput.value = section.name;
    }

    const prev = xsecState.sections[xsecState.activeIndex - 1];
    const next = xsecState.sections[xsecState.activeIndex + 1];
    const minX = prev ? prev.xLoc : 0;
    const maxX = next ? next.xLoc : 1;
    const xlocRange = document.getElementById("xsec-xloc-range") as HTMLInputElement | null;
    const xlocInput = document.getElementById("xsec-xloc") as HTMLInputElement | null;
    if (xlocRange) {
      xlocRange.min = minX.toString();
      xlocRange.max = maxX.toString();
      xlocRange.disabled = xsecState.activeIndex === 0 || xsecState.activeIndex === xsecState.sections.length - 1;
    }
    if (xlocInput) {
      xlocInput.min = minX.toString();
      xlocInput.max = maxX.toString();
      xlocInput.disabled = xsecState.activeIndex === 0 || xsecState.activeIndex === xsecState.sections.length - 1;
    }
    setRangePairValue("xsec-xloc-range", "xsec-xloc", section.xLoc);
    setRangePairValue("xsec-yloc-range", "xsec-yloc", section.yLoc);
    setRangePairValue("xsec-zloc-range", "xsec-zloc", section.zLoc);

    setRangePairValue("xsec-width-range", "xsec-width", section.shape.width);
    setRangePairValue("xsec-height-range", "xsec-height", section.shape.height);

    const utessRange = document.getElementById("xsec-utess-range") as HTMLInputElement | null;
    const utessInput = document.getElementById("xsec-utess") as HTMLInputElement | null;
    const isLastXSec = xsecState.activeIndex === xsecState.sections.length - 1;
    setRangePairValue(utessRange, utessInput, section.sectUTess);
    if (utessRange) {
      utessRange.disabled = isLastXSec;
    }
    if (utessInput) {
      utessInput.disabled = isLastXSec;
    }

    const typeSelect = document.getElementById("xsec-type") as HTMLSelectElement | null;
    if (typeSelect) {
      typeSelect.value =
        section.shape.type === "one_six_series" ? "sixteen_series" : section.shape.type;
    }
    updateXSecVisibility(section.shape.type);

    if (section.shape.type === "cst_airfoil") {
      renderCstControls(section.shape);
    }

    setRangePairValue("xsec-thickness-range", "xsec-thickness", section.shape.thickness ?? 0.1);
    setRangePairValue("xsec-camber-range", "xsec-camber", section.shape.camber ?? 0);
    setRangePairValue("xsec-camber-loc-range", "xsec-camber-loc", section.shape.camberLoc ?? 0.2);
    setRangePairValue("xsec-super-n-range", "xsec-super-n", section.shape.superEllipseN ?? 2);
    setRangePairValue(
      "xsec-rr-radius-range",
      "xsec-rr-radius",
      section.shape.roundedRectRadius ?? 0.1
    );
    setRangePairValue("xsec-thick-loc-range", "xsec-thick-loc", section.shape.thickLoc ?? 0.3);
    setRangePairValue("xsec-le-radius-range", "xsec-le-radius", section.shape.leRadiusIndex ?? 6);
    const sixSeriesSelect = document.getElementById(
      "xsec-six-series"
    ) as HTMLSelectElement | null;
    applySixSeriesSelection(
      sixSeriesSelect,
      section.shape.sixSeries,
      section.shape.sixSeriesVariant ?? "standard"
    );
    setRangePairValue("xsec-six-series-a-range", "xsec-six-series-a", section.shape.sixSeriesA ?? 1);
    setRangePairValue(
      "xsec-wedge-camber-range",
      "xsec-wedge-camber",
      section.shape.wedgeZCamber ?? 0
    );
    setRangePairValue(
      "xsec-wedge-thick-loc-low-range",
      "xsec-wedge-thick-loc-low",
      section.shape.wedgeThickLocLow ?? 0.5
    );
    setRangePairValue(
      "xsec-wedge-flat-up-range",
      "xsec-wedge-flat-up",
      section.shape.wedgeFlatUp ?? 0
    );
    setRangePairValue(
      "xsec-wedge-flat-low-range",
      "xsec-wedge-flat-low",
      section.shape.wedgeFlatLow ?? 0
    );
    setRangePairValue(
      "xsec-vkt-epsilon-range",
      "xsec-vkt-epsilon",
      section.shape.vktEpsilon ?? 0.1
    );
    setRangePairValue(
      "xsec-vkt-kappa-range",
      "xsec-vkt-kappa",
      section.shape.vktKappa ?? 0.1
    );
    setRangePairValue(
      "xsec-vkt-tau-range",
      "xsec-vkt-tau",
      section.shape.vktTau ?? 10
    );
    setRangePairValue(
      "xsec-gf-max-width-loc-range",
      "xsec-gf-max-width-loc",
      section.shape.generalFuseMaxWidthLoc ?? 0
    );
    setRangePairValue(
      "xsec-gf-corner-radius-range",
      "xsec-gf-corner-radius",
      section.shape.generalFuseCornerRadius ?? 0
    );
    setRangePairValue(
      "xsec-gf-top-tan-angle-range",
      "xsec-gf-top-tan-angle",
      section.shape.generalFuseTopTanAngle ?? 90
    );
    setRangePairValue(
      "xsec-gf-bottom-tan-angle-range",
      "xsec-gf-bottom-tan-angle",
      section.shape.generalFuseBottomTanAngle ?? 90
    );
    setRangePairValue(
      "xsec-gf-top-strength-range",
      "xsec-gf-top-strength",
      section.shape.generalFuseTopStrength ?? 0.83
    );
    setRangePairValue(
      "xsec-gf-bottom-strength-range",
      "xsec-gf-bottom-strength",
      section.shape.generalFuseBottomStrength ?? 0.83
    );
    setRangePairValue(
      "xsec-gf-upper-strength-range",
      "xsec-gf-upper-strength",
      section.shape.generalFuseUpperStrength ?? 0.83
    );
    setRangePairValue(
      "xsec-gf-lower-strength-range",
      "xsec-gf-lower-strength",
      section.shape.generalFuseLowerStrength ?? 0.83
    );

    const sharpTe = document.getElementById("xsec-sharp-te") as HTMLInputElement | null;
    if (sharpTe) {
      sharpTe.checked = section.shape.sharpTE ?? true;
    }
    const wedgeSymmetric = document.getElementById(
      "xsec-wedge-symmetric"
    ) as HTMLInputElement | null;
    if (wedgeSymmetric) {
      wedgeSymmetric.checked = section.shape.wedgeSymmetric ?? true;
      syncWedgeSymmetryInputs({
        baseId: "xsec",
        symmetric: wedgeSymmetric.checked,
        thickLoc: section.shape.thickLoc ?? 0.3,
        flatUp: section.shape.wedgeFlatUp ?? 0,
        thickLocLow: section.shape.wedgeThickLocLow ?? 0.5,
        flatLow: section.shape.wedgeFlatLow ?? 0
      });
    }
    const fileName = document.getElementById("xsec-file-name");
    if (fileName) {
      fileName.textContent = section.shape.fileName ?? "-";
    }
    const fuseFileName = document.getElementById("xsec-fuse-file-name");
    if (fuseFileName) {
      fuseFileName.textContent = section.shape.fileName ?? "-";
    }
    const cockpitSide = document.getElementById(
      "xsec-ac25-cockpit-side"
    ) as HTMLSelectElement | null;
    if (cockpitSide) {
      cockpitSide.value = section.shape.cockpitSide ?? "left";
    }
    if (section.shape.type === "edit_curve") {
      if (!section.shape.editCurveType) {
        section.shape.editCurveType = "cedit";
      }
      editCurveUi.applyEditCurveInputs(section.shape);
    }

    updateSectionHighlights(isXSecTabActive());
    if (skinningSync && provider?.ui.syncSkinning) {
      skinningSync.applySkinningInputs(xsecState);
    }
  };

  const attachXSecHandlers = () => {
    const xsecPanel = document.querySelector<HTMLElement>(".tab-panel[data-panel=\"xsec\"]");
    if (xsecPanel) {
      const syncHighlight = () => {
        const enabled =
          xsecPanel.classList.contains("active") && document.body.dataset.editorOpen !== "false";
        updateSectionHighlights(enabled);
      };
      const observer = new MutationObserver(syncHighlight);
      observer.observe(xsecPanel, { attributes: true, attributeFilter: ["class"] });
      syncHighlight();
    }

    const enforceAnchors = (stateRef: XSecState) => {
      if (stateRef.sections.length >= 1) {
        stateRef.sections[0].xLoc = 0;
        stateRef.sections[stateRef.sections.length - 1].xLoc = 1;
      }
    };

    const clampXLoc = (stateRef: XSecState, index: number, value: number) => {
      const prev = stateRef.sections[index - 1]?.xLoc ?? 0;
      const next = stateRef.sections[index + 1]?.xLoc ?? 1;
      return Math.min(Math.max(value, prev), next);
    };
    const clampOffset = (value: number) => Math.min(1, Math.max(-1, value));
    const clampXLocValue = (value: number) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return value;
      }
      const section = getActiveXSec(xsecState);
      if (xsecState.activeIndex === 0 || xsecState.activeIndex === xsecState.sections.length - 1) {
        return section.xLoc;
      }
      return clampXLoc(xsecState, xsecState.activeIndex, value);
    };
    const clampUTessValue = (value: number) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return value;
      }
      if (xsecState.activeIndex >= xsecState.sections.length - 1) {
        return xsecState.sections[xsecState.activeIndex].sectUTess;
      }
      return Math.max(1, value);
    };

    const clampIndexValue = (value: number) => {
      return clampIndexForState(getActiveXSecState(), value);
    };

    bindRangePair(
      "xsec-index-range",
      "xsec-index",
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        xsecState.activeIndex = value - 1;
        applyXSecInputs(xsecState);
      },
      { isInt: true, clamp: clampIndexValue }
    );

    const nameInput = document.getElementById("xsec-name") as HTMLInputElement | null;
    nameInput?.addEventListener("input", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.name = nameInput.value;
    });

    bindRangePair(
      "xsec-xloc-range",
      "xsec-xloc",
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        if (xsecState.activeIndex === 0 || xsecState.activeIndex === xsecState.sections.length - 1) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.xLoc = value;
        applyXSecInputs(xsecState);
        updateXSecMesh();
      },
      { clamp: clampXLocValue }
    );

    bindRangePair(
      "xsec-yloc-range",
      "xsec-yloc",
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.yLoc = value;
        applyXSecInputs(xsecState);
        updateXSecMesh();
      },
      { clamp: clampOffset }
    );

    bindRangePair(
      "xsec-zloc-range",
      "xsec-zloc",
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.zLoc = value;
        applyXSecInputs(xsecState);
        updateXSecMesh();
      },
      { clamp: clampOffset }
    );

    const applySizeField = (key: "width" | "height", value: number) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      if (section.shape.type === "point") {
        return;
      }
      const nextValue = Math.max(0, value);
      if (section.shape.type === "circle") {
        section.shape.width = nextValue;
        section.shape.height = nextValue;
      } else {
        section.shape[key] = nextValue;
      }
      applyXSecInputs(xsecState);
      updateXSecMesh();
    };

    bindRangePair(
      "xsec-width-range",
      "xsec-width",
      (value) => {
        applySizeField("width", value);
      },
      { clamp: (value) => Math.max(0, value) }
    );

    bindRangePair(
      "xsec-height-range",
      "xsec-height",
      (value) => {
        applySizeField("height", value);
      },
      { clamp: (value) => Math.max(0, value) }
    );

    bindRangePair(
      "xsec-utess-range",
      "xsec-utess",
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        if (xsecState.activeIndex >= xsecState.sections.length - 1) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.sectUTess = value;
        applyXSecInputs(xsecState);
        updateXSecMesh();
      },
      { isInt: true, clamp: clampUTessValue }
    );

    const typeSelect = document.getElementById("xsec-type") as HTMLSelectElement | null;
    typeSelect?.addEventListener("change", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      const prevType = section.shape.type;
      section.shape.type = typeSelect.value as CrossSectionType;
      if (section.shape.type === "cst_airfoil") {
        renderCstControls(section.shape);
      }
      if (section.shape.type === "edit_curve") {
        if (!section.shape.editCurveType) {
          section.shape.editCurveType = "cedit";
        }
        editCurveUi.resetEditCurveFromSource(section.shape, prevType);
      }
      if (section.shape.type === "point") {
        section.shape.width = 0;
        section.shape.height = 0;
      } else if (section.shape.type === "circle") {
        section.shape.height = section.shape.width;
      }
      updateXSecVisibility(section.shape.type);
      applyXSecInputs(xsecState);
      if (section.shape.type === "edit_curve") {
        editCurveUi.resetView();
      }
      updateXSecMesh();
    });

    bindRangePair("xsec-thickness-range", "xsec-thickness", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.thickness = Math.max(0, value);
      updateXSecMesh();
    });

    bindRangePair("xsec-camber-range", "xsec-camber", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.camber = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-camber-loc-range", "xsec-camber-loc", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.camberLoc = value;
      updateXSecMesh();
    });

    const sharpTe = document.getElementById("xsec-sharp-te") as HTMLInputElement | null;
    sharpTe?.addEventListener("change", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.sharpTE = sharpTe.checked;
      updateXSecMesh();
    });

    bindRangePair("xsec-thick-loc-range", "xsec-thick-loc", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.thickLoc = value;
      if (section.shape.wedgeSymmetric) {
        section.shape.wedgeThickLocLow = value;
        syncWedgeSymmetryInputs({
          baseId: "xsec",
          symmetric: true,
          thickLoc: value,
          flatUp: section.shape.wedgeFlatUp ?? 0,
          thickLocLow: section.shape.wedgeThickLocLow ?? 0.5,
          flatLow: section.shape.wedgeFlatLow ?? 0
        });
      }
      updateXSecMesh();
    });

    bindRangePair("xsec-le-radius-range", "xsec-le-radius", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.leRadiusIndex = value;
      updateXSecMesh();
    });

    const xsecSixSeries = document.getElementById("xsec-six-series") as HTMLSelectElement | null;
    xsecSixSeries?.addEventListener("change", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      const parsed = parseSixSeriesSelection(xsecSixSeries.value);
      section.shape.sixSeries = parsed.series;
      section.shape.sixSeriesVariant = parsed.variant;
      updateXSecMesh();
    });

    bindRangePair("xsec-six-series-a-range", "xsec-six-series-a", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.sixSeriesA = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-wedge-camber-range", "xsec-wedge-camber", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.wedgeZCamber = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-wedge-thick-loc-low-range", "xsec-wedge-thick-loc-low", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.wedgeThickLocLow = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-wedge-flat-up-range", "xsec-wedge-flat-up", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.wedgeFlatUp = value;
      if (section.shape.wedgeSymmetric) {
        section.shape.wedgeFlatLow = value;
        syncWedgeSymmetryInputs({
          baseId: "xsec",
          symmetric: true,
          thickLoc: section.shape.thickLoc ?? 0.3,
          flatUp: value,
          thickLocLow: section.shape.wedgeThickLocLow ?? 0.5,
          flatLow: section.shape.wedgeFlatLow ?? 0
        });
      }
      updateXSecMesh();
    });

    bindRangePair("xsec-wedge-flat-low-range", "xsec-wedge-flat-low", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.wedgeFlatLow = value;
      updateXSecMesh();
    });

    const wedgeSymmetric = document.getElementById(
      "xsec-wedge-symmetric"
    ) as HTMLInputElement | null;
    wedgeSymmetric?.addEventListener("change", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.wedgeSymmetric = wedgeSymmetric.checked;
      if (section.shape.wedgeSymmetric) {
        section.shape.wedgeThickLocLow = section.shape.thickLoc ?? 0.3;
        section.shape.wedgeFlatLow = section.shape.wedgeFlatUp ?? 0;
      }
      syncWedgeSymmetryInputs({
        baseId: "xsec",
        symmetric: section.shape.wedgeSymmetric ?? true,
        thickLoc: section.shape.thickLoc ?? 0.3,
        flatUp: section.shape.wedgeFlatUp ?? 0,
        thickLocLow: section.shape.wedgeThickLocLow ?? 0.5,
        flatLow: section.shape.wedgeFlatLow ?? 0
      });
      updateXSecMesh();
    });

    bindRangePair("xsec-vkt-epsilon-range", "xsec-vkt-epsilon", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.vktEpsilon = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-vkt-kappa-range", "xsec-vkt-kappa", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.vktKappa = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-vkt-tau-range", "xsec-vkt-tau", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.vktTau = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-super-n-range", "xsec-super-n", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.superEllipseN = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-rr-radius-range", "xsec-rr-radius", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.roundedRectRadius = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-max-width-loc-range", "xsec-gf-max-width-loc", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseMaxWidthLoc = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-corner-radius-range", "xsec-gf-corner-radius", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseCornerRadius = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-top-tan-angle-range", "xsec-gf-top-tan-angle", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseTopTanAngle = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-bottom-tan-angle-range", "xsec-gf-bottom-tan-angle", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseBottomTanAngle = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-top-strength-range", "xsec-gf-top-strength", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseTopStrength = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-bottom-strength-range", "xsec-gf-bottom-strength", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseBottomStrength = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-upper-strength-range", "xsec-gf-upper-strength", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseUpperStrength = value;
      updateXSecMesh();
    });

    bindRangePair("xsec-gf-lower-strength-range", "xsec-gf-lower-strength", (value) => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.generalFuseLowerStrength = value;
      updateXSecMesh();
    });

    const fileInput = document.getElementById("xsec-file") as HTMLInputElement | null;
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file || !state.activeGeometryId) {
        return;
      }
      const geomId = state.activeGeometryId;
      const xsecState = getXSecStateForId(geomId);
      if (!xsecState) {
        return;
      }
      const sectionIndex = xsecState.activeIndex;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const points = parseAirfoilFile(text);
        const updatedState = getXSecStateForId(geomId);
        if (!updatedState) {
          return;
        }
        const clampedIndex = Math.min(
          Math.max(sectionIndex, 0),
          updatedState.sections.length - 1
        );
        const section = updatedState.sections[clampedIndex];
        section.shape.filePoints = points;
        section.shape.fileName = file.name;
        section.shape.type = "af_file";
        if (points.length >= 2) {
          let minX = points[0].x;
          let maxX = points[0].x;
          let minZ = points[0].z;
          let maxZ = points[0].z;
          for (const pt of points) {
            minX = Math.min(minX, pt.x);
            maxX = Math.max(maxX, pt.x);
            minZ = Math.min(minZ, pt.z);
            maxZ = Math.max(maxZ, pt.z);
          }
          const spanX = Math.max(1.0e-6, maxX - minX);
          const spanZ = Math.max(0, maxZ - minZ);
          const ratio = spanZ / spanX;
          section.shape.height = section.shape.width * ratio;
        }
        if (typeSelect && updatedState.activeIndex === clampedIndex) {
          typeSelect.value = "af_file";
        }
        if (updatedState.activeIndex === clampedIndex) {
          updateXSecVisibility("af_file");
        }
        const fileName = document.getElementById("xsec-file-name");
        if (fileName) {
          fileName.textContent = file.name;
        }
        if (updatedState.activeIndex === clampedIndex) {
          applyXSecInputs(updatedState);
        }
        updateSectionHighlights(isXSecTabActive());
        updateXSecMesh();
        emitHistoryCommit();
      };
      reader.readAsText(file);
    });

    const fuseFileInput = document.getElementById("xsec-fuse-file") as HTMLInputElement | null;
    fuseFileInput?.addEventListener("change", () => {
      const file = fuseFileInput.files?.[0];
      if (!file || !state.activeGeometryId) {
        return;
      }
      const geomId = state.activeGeometryId;
      const xsecState = getXSecStateForId(geomId);
      if (!xsecState) {
        return;
      }
      const sectionIndex = xsecState.activeIndex;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const rawPoints = parseFuseFile(text);
        const updatedState = getXSecStateForId(geomId);
        if (!updatedState) {
          return;
        }
        const clampedIndex = Math.min(
          Math.max(sectionIndex, 0),
          updatedState.sections.length - 1
        );
        const section = updatedState.sections[clampedIndex];
        if (rawPoints.length >= 2) {
          let minX = rawPoints[0].x;
          let maxX = rawPoints[0].x;
          let minZ = rawPoints[0].z;
          let maxZ = rawPoints[0].z;
          for (const pt of rawPoints) {
            minX = Math.min(minX, pt.x);
            maxX = Math.max(maxX, pt.x);
            minZ = Math.min(minZ, pt.z);
            maxZ = Math.max(maxZ, pt.z);
          }
          const width = Math.max(1.0e-6, maxX - minX);
          const height = Math.max(1.0e-6, maxZ - minZ);
          const centerX = (minX + maxX) * 0.5;
          const centerZ = (minZ + maxZ) * 0.5;
          section.shape.width = width;
          section.shape.height = height;
          section.shape.filePoints = rawPoints.map((pt) => ({
            x: (pt.x - centerX) / width + 0.5,
            z: (pt.z - centerZ) / height
          }));
        } else {
          section.shape.filePoints = rawPoints;
        }
        section.shape.fileName = file.name;
        section.shape.type = "file_fuse";
        if (typeSelect && updatedState.activeIndex === clampedIndex) {
          typeSelect.value = "file_fuse";
        }
        if (updatedState.activeIndex === clampedIndex) {
          updateXSecVisibility("file_fuse");
        }
        const fileName = document.getElementById("xsec-fuse-file-name");
        if (fileName) {
          fileName.textContent = file.name;
        }
        if (updatedState.activeIndex === clampedIndex) {
          applyXSecInputs(updatedState);
        }
        updateSectionHighlights(isXSecTabActive());
        updateXSecMesh();
        emitHistoryCommit();
      };
      reader.readAsText(file);
    });

    const cstDegreeUpperRange = document.getElementById(
      "xsec-cst-degree-upper-range"
    ) as HTMLInputElement | null;
    const cstDegreeUpperInput = document.getElementById(
      "xsec-cst-degree-upper"
    ) as HTMLInputElement | null;
    bindRangePair(
      cstDegreeUpperRange,
      cstDegreeUpperInput,
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.shape.cstDegreeUpper = value;
        renderCstControls(section.shape);
        updateXSecMesh();
      },
      { isInt: true, clamp: (value) => Math.max(1, value) }
    );

    const cstDegreeLowerRange = document.getElementById(
      "xsec-cst-degree-lower-range"
    ) as HTMLInputElement | null;
    const cstDegreeLowerInput = document.getElementById(
      "xsec-cst-degree-lower"
    ) as HTMLInputElement | null;
    bindRangePair(
      cstDegreeLowerRange,
      cstDegreeLowerInput,
      (value) => {
        const xsecState = getActiveXSecState();
        if (!xsecState) {
          return;
        }
        const section = getActiveXSec(xsecState);
        section.shape.cstDegreeLower = value;
        renderCstControls(section.shape);
        updateXSecMesh();
      },
      { isInt: true, clamp: (value) => Math.max(1, value) }
    );

    const cockpitSide = document.getElementById(
      "xsec-ac25-cockpit-side"
    ) as HTMLSelectElement | null;
    cockpitSide?.addEventListener("change", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      section.shape.cockpitSide = cockpitSide.value === "right" ? "right" : "left";
      updateXSecMesh();
      emitHistoryCommit();
    });

    const cloneXSec = (section: XSec): XSec => ({
      ...section,
      shape: cloneCrossSectionParams(section.shape)
    });

    const insertBtn = document.getElementById("xsec-insert");
    insertBtn?.addEventListener("click", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      if (xsecState.activeIndex >= xsecState.sections.length - 1) {
        return;
      }
      const current = getActiveXSec(xsecState);
      const next = xsecState.sections[xsecState.activeIndex + 1];
      const nextId = allocateXSecId().id;
      const inserted: XSec = {
        ...cloneXSec(current),
        id: nextId,
        name: `XSec ${xsecState.sections.length + 1}`,
        xLoc: (current.xLoc + next.xLoc) * 0.5,
        yLoc: (current.yLoc + next.yLoc) * 0.5,
        zLoc: (current.zLoc + next.zLoc) * 0.5
      };
      inserted.shape.width = (current.shape.width + next.shape.width) * 0.5;
      inserted.shape.height = (current.shape.height + next.shape.height) * 0.5;
      xsecState.sections.splice(xsecState.activeIndex + 1, 0, inserted);
      enforceAnchors(xsecState);
      xsecState.activeIndex += 1;
      applyXSecInputs(xsecState);
      updateXSecMesh();
      emitHistoryCommit();
    });

    const cutBtn = document.getElementById("xsec-cut");
    cutBtn?.addEventListener("click", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState || xsecState.sections.length <= 2) {
        return;
      }
      xsecState.sections.splice(xsecState.activeIndex, 1);
      enforceAnchors(xsecState);
      xsecState.activeIndex = Math.max(0, xsecState.activeIndex - 1);
      applyXSecInputs(xsecState);
      updateXSecMesh();
      emitHistoryCommit();
    });

    const copyBtn = document.getElementById("xsec-copy");
    copyBtn?.addEventListener("click", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState) {
        return;
      }
      const section = getActiveXSec(xsecState);
      xsecState.clipboard = { ...cloneXSec(section), id: allocateXSecId().id };
    });

    const pasteBtn = document.getElementById("xsec-paste");
    pasteBtn?.addEventListener("click", () => {
      const xsecState = getActiveXSecState();
      if (!xsecState || !xsecState.clipboard) {
        return;
      }
      const nextId = allocateXSecId().id;
      const current = getActiveXSec(xsecState);
      const pasted: XSec = {
        ...cloneXSec(xsecState.clipboard),
        id: nextId,
        name: current.name,
        xLoc: current.xLoc,
        yLoc: current.yLoc,
        zLoc: current.zLoc
      };
      pasted.shape.width = current.shape.width;
      pasted.shape.height = current.shape.height;
      xsecState.sections[xsecState.activeIndex] = pasted;
      enforceAnchors(xsecState);
      applyXSecInputs(xsecState);
      updateXSecMesh();
      emitHistoryCommit();
    });

    editCurveUi.attachEditCurveHandlers();

    document.addEventListener("editor-tab-change", (event) => {
      const tab = (event as CustomEvent<string>).detail;
      updateSectionHighlights(tab === "xsec");
    });

    document.addEventListener("editor-open-change", (event) => {
      const open = (event as CustomEvent<boolean>).detail;
      if (!open) {
        updateSectionHighlights(false);
        return;
      }
      updateSectionHighlights(isXSecTabActive());
    });
  };

  return { applyXSecInputs, attachXSecHandlers };
};
