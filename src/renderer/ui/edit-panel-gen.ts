import type { AppState } from "../state.js";
import type { Geometry } from "../geometry/geometry.js";
import type { createScene } from "../scene/scene.js";
import type { GeometryAppearance, GeometryMaterial, MassProps } from "../types.js";
import {
  getEffectiveDisplayMode,
  getGeometryNode,
  getGeometryNodes,
  updateGeometryLabel
} from "./geometry-browser-panel.js";
import type { DisplayModeSetting, GeometryNode } from "./geometry-browser-panel.js";
import {
  bindNumberInputCommit,
  bindRangePair,
  clamp01,
  clampNonNegative,
  formatMassValue,
  hexToRgb,
  normalizeHex,
  rgbToHex,
  setRangePairValue
} from "../helpers.js";
import { MATERIAL_DATABASE, cloneMaterial, findMaterialPreset } from "../geometry/geometry-materials.js";
import { normalizeAppearance } from "../geometry/geometry-appearance.js";
import { emitHistorySchedule } from "../history.js";

type Scene = ReturnType<typeof createScene>;

type LayoutUi = {
  updateEditorTitle: (label: string) => void;
};

type PickrInstance = {
  on: (event: string, cb: (color: { toHEXA: () => { toString: () => string } }) => void) => void;
  setColor: (color: string, silent?: boolean) => void;
  getRoot?: () => { button?: HTMLElement; root?: HTMLElement; app?: HTMLElement };
};

type ColorControl = {
  setValue: (hex: string) => void;
  setEnabled: (enabled: boolean) => void;
};

const customMaterialName = "Custom";

const resolvePickr = () => (window as unknown as { Pickr?: any }).Pickr ?? null;

const createColorControl = (
  inputId: string,
  swatchId: string,
  onChange: (hex: string) => void,
  fallback: string
): ColorControl | null => {
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  const swatch = document.getElementById(swatchId) as HTMLElement | null;
  if (!input || !swatch) {
    return null;
  }

  let pickrButtonEl: HTMLElement | null = null;
  const updateUi = (hex: string) => {
    const normalized = normalizeHex(hex, fallback);
    input.value = normalized;
    swatch.style.background = normalized;
    swatch.style.setProperty("--pcr-color", normalized);
    if (pickrButtonEl) {
      pickrButtonEl.style.background = normalized;
      pickrButtonEl.style.setProperty("--pcr-color", normalized);
    } else {
      const pickrButton =
        swatch.matches(".pcr-button")
          ? swatch
          : (swatch.querySelector(".pcr-button") as HTMLElement | null);
      if (pickrButton) {
        pickrButton.style.background = normalized;
        pickrButton.style.setProperty("--pcr-color", normalized);
      }
    }
    return normalized;
  };

  const applyValue = (hex: string, fromPickr = false) => {
    const normalized = updateUi(hex);
    if (!fromPickr) {
      pickr?.setColor?.(normalized, true);
    }
    onChange(normalized);
    emitHistorySchedule();
  };

  input.addEventListener("change", () => {
    applyValue(input.value);
  });
  input.addEventListener("input", () => {
    applyValue(input.value);
  });

  let pickr: PickrInstance | null = null;
  const Pickr = resolvePickr();
  if (Pickr) {
    pickr = Pickr.create({
      el: swatch,
      theme: "nano",
      default: normalizeHex(input.value, fallback),
      components: {
        preview: true,
        opacity: false,
        hue: true,
        interaction: {
          hex: true,
          input: true,
          save: true
        }
      }
    });
    if (pickr) {
      pickrButtonEl = pickr.getRoot?.().button ?? null;
      pickr.on("change", (color: { toHEXA: () => { toString: () => string } }) => {
        applyValue(color.toHEXA().toString(), true);
      });
    }
  }

  return {
    setValue: (hex: string) => {
      const normalized = updateUi(hex);
      pickr?.setColor?.(normalized, true);
    },
    setEnabled: (enabled: boolean) => {
      input.disabled = !enabled;
      if (enabled) {
        swatch.removeAttribute("data-disabled");
      } else {
        swatch.setAttribute("data-disabled", "true");
      }
    }
  };
};

const syncMaterialSelect = (select: HTMLSelectElement | null, name: string) => {
  if (!select) {
    return;
  }
  const hasOption = Array.from(select.options).some((option) => option.value === name);
  select.value = hasOption ? name : customMaterialName;
};

export const createEditPanelGen = (state: AppState, geometry: Geometry, scene: Scene) => {
  let layoutUiRef: LayoutUi | null = null;
  let suppressMaterialChange = false;
  const nameInput = document.getElementById("gen-name") as HTMLInputElement | null;
  const displaySelect = document.getElementById("display-mode") as HTMLSelectElement | null;
  const materialSelect = document.getElementById("material-select") as HTMLSelectElement | null;
  const tessChordRange = document.getElementById("gen-tess-chord-range") as HTMLInputElement | null;
  const tessChordInput = document.getElementById("gen-tess-chord") as HTMLInputElement | null;
  const alphaRange = document.getElementById("mat-alpha-range") as HTMLInputElement | null;
  const alphaInput = document.getElementById("mat-alpha") as HTMLInputElement | null;
  const shininessRange = document.getElementById("mat-shininess-range") as HTMLInputElement | null;
  const shininessInput = document.getElementById("mat-shininess") as HTMLInputElement | null;
  const massDensityInput = document.getElementById("mass-density") as HTMLInputElement | null;
  const massPriorityInput = document.getElementById("mass-priority") as HTMLInputElement | null;
  const massAreaInput = document.getElementById("mass-area") as HTMLInputElement | null;
  const massShellInput = document.getElementById("mass-shell") as HTMLInputElement | null;
  const massPointInput = document.getElementById("mass-point") as HTMLInputElement | null;
  const massPointRange = document.getElementById("mass-point-range") as HTMLInputElement | null;
  const massCgXInput = document.getElementById("mass-cg-x") as HTMLInputElement | null;
  const massCgXRange = document.getElementById("mass-cg-x-range") as HTMLInputElement | null;
  const massCgYInput = document.getElementById("mass-cg-y") as HTMLInputElement | null;
  const massCgYRange = document.getElementById("mass-cg-y-range") as HTMLInputElement | null;
  const massCgZInput = document.getElementById("mass-cg-z") as HTMLInputElement | null;
  const massCgZRange = document.getElementById("mass-cg-z-range") as HTMLInputElement | null;
  const massIxxInput = document.getElementById("mass-ixx") as HTMLInputElement | null;
  const massIxxRange = document.getElementById("mass-ixx-range") as HTMLInputElement | null;
  const massIyyInput = document.getElementById("mass-iyy") as HTMLInputElement | null;
  const massIyyRange = document.getElementById("mass-iyy-range") as HTMLInputElement | null;
  const massIzzInput = document.getElementById("mass-izz") as HTMLInputElement | null;
  const massIzzRange = document.getElementById("mass-izz-range") as HTMLInputElement | null;
  const massIxyInput = document.getElementById("mass-ixy") as HTMLInputElement | null;
  const massIxyRange = document.getElementById("mass-ixy-range") as HTMLInputElement | null;
  const massIxzInput = document.getElementById("mass-ixz") as HTMLInputElement | null;
  const massIxzRange = document.getElementById("mass-ixz-range") as HTMLInputElement | null;
  const massIyzInput = document.getElementById("mass-iyz") as HTMLInputElement | null;
  const massIyzRange = document.getElementById("mass-iyz-range") as HTMLInputElement | null;
  const massOutput = document.getElementById("mass-output") as HTMLInputElement | null;
  const massVolumeOutput = document.getElementById("mass-volume") as HTMLInputElement | null;
  const massAreaOutput = document.getElementById("mass-area-output") as HTMLInputElement | null;

  const wireColorControl = createColorControl(
    "gen-wire-color",
    "gen-wire-color-swatch",
    (hex) => {
      if (!state.activeGeometryId) {
        return;
      }
      const appearance = geometry.getAppearance(state.activeGeometryId);
      if (!appearance) {
        return;
      }
      appearance.wireColor = hex;
      geometry.setAppearance(state.activeGeometryId, appearance);
    },
    "#4f9dff"
  );

  const ambientControl = createColorControl(
    "mat-ambient",
    "mat-ambient-swatch",
    (hex) => {
      if (suppressMaterialChange) {
        return;
      }
      if (!state.activeGeometryId) {
        return;
      }
      const appearance = geometry.getAppearance(state.activeGeometryId);
      if (!appearance) {
        return;
      }
      const rgb = hexToRgb(hex);
      if (!rgb) {
        return;
      }
      appearance.material.ambient = rgb;
      appearance.material.name = customMaterialName;
      geometry.setAppearance(state.activeGeometryId, appearance);
      syncMaterialSelect(materialSelect, appearance.material.name);
    },
    "#1f1f1f"
  );

  const diffuseControl = createColorControl(
    "mat-diffuse",
    "mat-diffuse-swatch",
    (hex) => {
      if (suppressMaterialChange) {
        return;
      }
      if (!state.activeGeometryId) {
        return;
      }
      const appearance = geometry.getAppearance(state.activeGeometryId);
      if (!appearance) {
        return;
      }
      const rgb = hexToRgb(hex);
      if (!rgb) {
        return;
      }
      appearance.material.diffuse = rgb;
      appearance.material.name = customMaterialName;
      geometry.setAppearance(state.activeGeometryId, appearance);
      syncMaterialSelect(materialSelect, appearance.material.name);
    },
    "#cccccc"
  );

  const specularControl = createColorControl(
    "mat-specular",
    "mat-specular-swatch",
    (hex) => {
      if (suppressMaterialChange) {
        return;
      }
      if (!state.activeGeometryId) {
        return;
      }
      const appearance = geometry.getAppearance(state.activeGeometryId);
      if (!appearance) {
        return;
      }
      const rgb = hexToRgb(hex);
      if (!rgb) {
        return;
      }
      appearance.material.specular = rgb;
      appearance.material.name = customMaterialName;
      geometry.setAppearance(state.activeGeometryId, appearance);
      syncMaterialSelect(materialSelect, appearance.material.name);
    },
    "#111111"
  );

  const emissiveControl = createColorControl(
    "mat-emissive",
    "mat-emissive-swatch",
    (hex) => {
      if (suppressMaterialChange) {
        return;
      }
      if (!state.activeGeometryId) {
        return;
      }
      const appearance = geometry.getAppearance(state.activeGeometryId);
      if (!appearance) {
        return;
      }
      const rgb = hexToRgb(hex);
      if (!rgb) {
        return;
      }
      appearance.material.emissive = rgb;
      appearance.material.name = customMaterialName;
      geometry.setAppearance(state.activeGeometryId, appearance);
      syncMaterialSelect(materialSelect, appearance.material.name);
    },
    "#000000"
  );

  const setWireControlsEnabled = (enabled: boolean) => {
    wireColorControl?.setEnabled(enabled);
  };

  const setMaterialControlsEnabled = (enabled: boolean) => {
    ambientControl?.setEnabled(enabled);
    diffuseControl?.setEnabled(enabled);
    specularControl?.setEnabled(enabled);
    emissiveControl?.setEnabled(enabled);
    if (materialSelect) {
      materialSelect.disabled = !enabled;
    }
  };

  const setAlphaControlsEnabled = (enabled: boolean) => {
    if (alphaRange) {
      alphaRange.disabled = !enabled;
    }
    if (alphaInput) {
      alphaInput.disabled = !enabled;
    }
  };

  const setShininessControlsEnabled = (enabled: boolean) => {
    if (shininessRange) {
      shininessRange.disabled = !enabled;
    }
    if (shininessInput) {
      shininessInput.disabled = !enabled;
    }
  };

  const setMassControlsEnabled = (enabled: boolean) => {
    if (massDensityInput) {
      massDensityInput.disabled = !enabled;
    }
    if (massPriorityInput) {
      massPriorityInput.disabled = !enabled;
    }
    if (massAreaInput) {
      massAreaInput.disabled = !enabled;
    }
    if (massShellInput) {
      massShellInput.disabled = !enabled;
    }
    if (massPointInput) {
      massPointInput.disabled = !enabled;
    }
    if (massPointRange) {
      massPointRange.disabled = !enabled;
    }
    if (massCgXInput) {
      massCgXInput.disabled = !enabled;
    }
    if (massCgXRange) {
      massCgXRange.disabled = !enabled;
    }
    if (massCgYInput) {
      massCgYInput.disabled = !enabled;
    }
    if (massCgYRange) {
      massCgYRange.disabled = !enabled;
    }
    if (massCgZInput) {
      massCgZInput.disabled = !enabled;
    }
    if (massCgZRange) {
      massCgZRange.disabled = !enabled;
    }
    if (massIxxInput) {
      massIxxInput.disabled = !enabled;
    }
    if (massIxxRange) {
      massIxxRange.disabled = !enabled;
    }
    if (massIyyInput) {
      massIyyInput.disabled = !enabled;
    }
    if (massIyyRange) {
      massIyyRange.disabled = !enabled;
    }
    if (massIzzInput) {
      massIzzInput.disabled = !enabled;
    }
    if (massIzzRange) {
      massIzzRange.disabled = !enabled;
    }
    if (massIxyInput) {
      massIxyInput.disabled = !enabled;
    }
    if (massIxyRange) {
      massIxyRange.disabled = !enabled;
    }
    if (massIxzInput) {
      massIxzInput.disabled = !enabled;
    }
    if (massIxzRange) {
      massIxzRange.disabled = !enabled;
    }
    if (massIyzInput) {
      massIyzInput.disabled = !enabled;
    }
    if (massIyzRange) {
      massIyzRange.disabled = !enabled;
    }
  };

  const recomputeMassProps = (massProps: MassProps) => {
    const density = Number.isFinite(massProps.density) ? Math.max(0, massProps.density) : 1;
    const massArea = Number.isFinite(massProps.massArea) ? Math.max(0, massProps.massArea) : 1;
    const area = Number.isFinite(massProps.area) ? Math.max(0, massProps.area) : 0;
    const volume = Number.isFinite(massProps.volume) ? Math.max(0, massProps.volume) : 0;
    const priority = Number.isFinite(massProps.priority) ? Math.max(0, Math.round(massProps.priority)) : 0;
    const pointMass = Number.isFinite(massProps.pointMass) ? Math.max(0, massProps.pointMass) : 0;
    const cgX = Number.isFinite(massProps.cgX) ? massProps.cgX : 0;
    const cgY = Number.isFinite(massProps.cgY) ? massProps.cgY : 0;
    const cgZ = Number.isFinite(massProps.cgZ) ? massProps.cgZ : 0;
    const ixx = Number.isFinite(massProps.ixx) ? Math.max(0, massProps.ixx) : 0;
    const iyy = Number.isFinite(massProps.iyy) ? Math.max(0, massProps.iyy) : 0;
    const izz = Number.isFinite(massProps.izz) ? Math.max(0, massProps.izz) : 0;
    const ixy = Number.isFinite(massProps.ixy) ? massProps.ixy : 0;
    const ixz = Number.isFinite(massProps.ixz) ? massProps.ixz : 0;
    const iyz = Number.isFinite(massProps.iyz) ? massProps.iyz : 0;
    massProps.density = density;
    massProps.massArea = massArea;
    massProps.shell = !!massProps.shell;
    massProps.priority = priority;
    massProps.pointMass = pointMass;
    massProps.cgX = cgX;
    massProps.cgY = cgY;
    massProps.cgZ = cgZ;
    massProps.ixx = ixx;
    massProps.iyy = iyy;
    massProps.izz = izz;
    massProps.ixy = ixy;
    massProps.ixz = ixz;
    massProps.iyz = iyz;
    const baseMass = massProps.shell ? area * massProps.massArea : volume * massProps.density;
    massProps.mass = baseMass + pointMass;
  };

  const updateMassOutputs = (massProps: MassProps | null) => {
    if (massOutput) {
      massOutput.value = massProps ? formatMassValue(massProps.mass) : "-";
    }
    if (massVolumeOutput) {
      massVolumeOutput.value = massProps ? formatMassValue(massProps.volume) : "-";
    }
    if (massAreaOutput) {
      massAreaOutput.value = massProps ? formatMassValue(massProps.area) : "-";
    }
  };

  const applyMassInputs = (massProps: MassProps | null) => {
    if (!massProps) {
      if (massDensityInput) {
        massDensityInput.value = "";
      }
      if (massPriorityInput) {
        massPriorityInput.value = "";
      }
      if (massAreaInput) {
        massAreaInput.value = "";
      }
      if (massShellInput) {
        massShellInput.checked = false;
      }
      if (massPointInput) {
        massPointInput.value = "";
      }
      if (massPointRange) {
        massPointRange.value = "0";
      }
      if (massCgXInput) {
        massCgXInput.value = "";
      }
      if (massCgXRange) {
        massCgXRange.value = "0";
      }
      if (massCgYInput) {
        massCgYInput.value = "";
      }
      if (massCgYRange) {
        massCgYRange.value = "0";
      }
      if (massCgZInput) {
        massCgZInput.value = "";
      }
      if (massCgZRange) {
        massCgZRange.value = "0";
      }
      if (massIxxInput) {
        massIxxInput.value = "";
      }
      if (massIxxRange) {
        massIxxRange.value = "0";
      }
      if (massIyyInput) {
        massIyyInput.value = "";
      }
      if (massIyyRange) {
        massIyyRange.value = "0";
      }
      if (massIzzInput) {
        massIzzInput.value = "";
      }
      if (massIzzRange) {
        massIzzRange.value = "0";
      }
      if (massIxyInput) {
        massIxyInput.value = "";
      }
      if (massIxyRange) {
        massIxyRange.value = "0";
      }
      if (massIxzInput) {
        massIxzInput.value = "";
      }
      if (massIxzRange) {
        massIxzRange.value = "0";
      }
      if (massIyzInput) {
        massIyzInput.value = "";
      }
      if (massIyzRange) {
        massIyzRange.value = "0";
      }
      updateMassOutputs(null);
      return;
    }
    recomputeMassProps(massProps);
    if (massDensityInput) {
      massDensityInput.value = massProps.density.toString();
    }
    if (massPriorityInput) {
      massPriorityInput.value = massProps.priority.toString();
    }
    if (massAreaInput) {
      massAreaInput.value = massProps.massArea.toString();
    }
    if (massShellInput) {
      massShellInput.checked = massProps.shell;
    }
    setRangePairValue(massPointRange, massPointInput, massProps.pointMass);
    setRangePairValue(massCgXRange, massCgXInput, massProps.cgX);
    setRangePairValue(massCgYRange, massCgYInput, massProps.cgY);
    setRangePairValue(massCgZRange, massCgZInput, massProps.cgZ);
    setRangePairValue(massIxxRange, massIxxInput, massProps.ixx);
    setRangePairValue(massIyyRange, massIyyInput, massProps.iyy);
    setRangePairValue(massIzzRange, massIzzInput, massProps.izz);
    setRangePairValue(massIxyRange, massIxyInput, massProps.ixy);
    setRangePairValue(massIxzRange, massIxzInput, massProps.ixz);
    setRangePairValue(massIyzRange, massIyzInput, massProps.iyz);
    updateMassOutputs(massProps);
  };

  const applyMaterialInputs = (material: GeometryMaterial) => {
    suppressMaterialChange = true;
    try {
      ambientControl?.setValue(rgbToHex(material.ambient));
      diffuseControl?.setValue(rgbToHex(material.diffuse));
      specularControl?.setValue(rgbToHex(material.specular));
      emissiveControl?.setValue(rgbToHex(material.emissive));
      setRangePairValue(alphaRange, alphaInput, material.alpha);
      setRangePairValue(shininessRange, shininessInput, material.shininess);
      syncMaterialSelect(materialSelect, material.name);
    } finally {
      suppressMaterialChange = false;
    }
  };

  const applyAppearanceInputs = (appearance: GeometryAppearance | null) => {
    const safeAppearance = normalizeAppearance(appearance);
    wireColorControl?.setValue(safeAppearance.wireColor);
    applyMaterialInputs(safeAppearance.material);
  };

  const applyGenInputs = (node: GeometryNode | null, appearance: GeometryAppearance | null) => {
    if (nameInput) {
      nameInput.value = node?.label ?? "";
    }
    if (displaySelect) {
      displaySelect.value = node?.displayMode ?? "inherit";
    }
    const chordDivsValue =
      state.activeGeometryId != null
        ? geometry.getChordDivisions(state.activeGeometryId)
        : null;
    const enableTess = chordDivsValue !== null;
    if (tessChordRange) {
      tessChordRange.disabled = !enableTess;
    }
    if (tessChordInput) {
      tessChordInput.disabled = !enableTess;
    }
    if (enableTess && tessChordRange && tessChordInput && chordDivsValue !== null) {
      tessChordRange.value = chordDivsValue.toString();
      tessChordInput.value = chordDivsValue.toString();
    }
    const enableAppearance = node?.type !== "vehicle";
    const isImage = node?.type === "image";
    setWireControlsEnabled(enableAppearance);
    setMaterialControlsEnabled(enableAppearance && !isImage);
    setShininessControlsEnabled(enableAppearance && !isImage);
    setAlphaControlsEnabled(enableAppearance);
    if (enableAppearance) {
      applyAppearanceInputs(appearance);
    }
    const enableMass = node?.type !== "vehicle" && !isImage;
    setMassControlsEnabled(enableMass);
    if (enableMass && state.activeGeometryId) {
      applyMassInputs(geometry.getMassProps(state.activeGeometryId));
    } else {
      applyMassInputs(null);
    }
  };

  const attachGenHandlers = (layoutUi: LayoutUi) => {
    layoutUiRef = layoutUi;
    if (nameInput) {
      nameInput.addEventListener("input", () => {
        const nextLabel = nameInput.value || "Wing Editor";
        layoutUiRef?.updateEditorTitle(nextLabel);
        if (state.activeNodeId) {
          updateGeometryLabel(state.activeNodeId, nextLabel || "Geom");
        }
      });
    }

    if (displaySelect) {
      displaySelect.addEventListener("change", () => {
        if (!state.activeNodeId) {
          return;
        }
        const node = getGeometryNode(state.activeNodeId);
        if (!node) {
          return;
        }
        const value = displaySelect.value as DisplayModeSetting;
        node.displayMode = value;
        if (node.type === "vehicle") {
          if (value !== "inherit") {
            state.displayMode = value;
          }
          getGeometryNodes().forEach((geom) => {
            const effective = getEffectiveDisplayMode(geom.id, state.displayMode);
            scene.setGeometryDisplayMode(geom.id, effective, geom.displayMode === "inherit");
          });
          return;
        }
        const effective = getEffectiveDisplayMode(node.id, state.displayMode);
        scene.setGeometryDisplayMode(node.id, effective, node.displayMode === "inherit");
      });
    }

    if (materialSelect) {
      materialSelect.innerHTML = "";
      const customOption = document.createElement("option");
      customOption.value = customMaterialName;
      customOption.textContent = customMaterialName;
      materialSelect.appendChild(customOption);
      MATERIAL_DATABASE.forEach((preset: GeometryMaterial) => {
        const option = document.createElement("option");
        option.value = preset.name;
        option.textContent = preset.name;
        materialSelect.appendChild(option);
      });
      materialSelect.addEventListener("change", () => {
        if (!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if (!appearance) {
          return;
        }
        const preset = findMaterialPreset(materialSelect.value);
        if (preset) {
          appearance.material = cloneMaterial(preset);
          geometry.setAppearance(state.activeGeometryId, appearance);
          applyMaterialInputs(appearance.material);
          return;
        }
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      });
    }

    bindRangePair(tessChordRange, tessChordInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      geometry.setChordDivisions(state.activeGeometryId, value);
    });

    bindRangePair(
      alphaRange,
      alphaInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if (!appearance) {
          return;
        }
        appearance.material.alpha = clamp01(value);
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      { clamp: clamp01 }
    );

    bindRangePair(
      shininessRange,
      shininessInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if (!appearance) {
          return;
        }
        appearance.material.shininess = clampNonNegative(value);
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      { clamp: clampNonNegative }
    );

    bindNumberInputCommit(massDensityInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.density = value;
      applyMassInputs(massProps);
    });

    bindNumberInputCommit(massPriorityInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.priority = Math.max(0, Math.round(value));
      applyMassInputs(massProps);
    });

    bindNumberInputCommit(massAreaInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.massArea = value;
      applyMassInputs(massProps);
    });

    massShellInput?.addEventListener("change", () => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.shell = !!massShellInput?.checked;
      applyMassInputs(massProps);
    });

    bindRangePair(
      massPointRange,
      massPointInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if (!massProps) {
          return;
        }
        massProps.pointMass = clampNonNegative(value);
        applyMassInputs(massProps);
      },
      { clamp: clampNonNegative }
    );

    bindRangePair(massCgXRange, massCgXInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.cgX = value;
      applyMassInputs(massProps);
    });

    bindRangePair(massCgYRange, massCgYInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.cgY = value;
      applyMassInputs(massProps);
    });

    bindRangePair(massCgZRange, massCgZInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.cgZ = value;
      applyMassInputs(massProps);
    });

    bindRangePair(
      massIxxRange,
      massIxxInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if (!massProps) {
          return;
        }
        massProps.ixx = clampNonNegative(value);
        applyMassInputs(massProps);
      },
      { clamp: clampNonNegative }
    );

    bindRangePair(
      massIyyRange,
      massIyyInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if (!massProps) {
          return;
        }
        massProps.iyy = clampNonNegative(value);
        applyMassInputs(massProps);
      },
      { clamp: clampNonNegative }
    );

    bindRangePair(
      massIzzRange,
      massIzzInput,
      (value) => {
        if (!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if (!massProps) {
          return;
        }
        massProps.izz = clampNonNegative(value);
        applyMassInputs(massProps);
      },
      { clamp: clampNonNegative }
    );

    bindRangePair(massIxyRange, massIxyInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.ixy = value;
      applyMassInputs(massProps);
    });

    bindRangePair(massIxzRange, massIxzInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.ixz = value;
      applyMassInputs(massProps);
    });

    bindRangePair(massIyzRange, massIyzInput, (value) => {
      if (!state.activeGeometryId) {
        return;
      }
      const massProps = geometry.getMassProps(state.activeGeometryId);
      if (!massProps) {
        return;
      }
      massProps.iyz = value;
      applyMassInputs(massProps);
    });
  };

  return {
    attachGenHandlers,
    applyGenInputs
  };
};
