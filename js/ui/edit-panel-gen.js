/**
 * @file WebVSP edit panel gen module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {typeof import('../scene/scene.js').createScene} CreateScene */

/** @typedef {import('../types.js').GeometryAppearance} GeometryAppearance */

/** @typedef {import('../types.js').GeometryMaterial} GeometryMaterial */

/** @typedef {import('../types.js').MassProps} MassProps */
import {
  getEffectiveDisplayMode,
  getGeometryNode,
  getGeometryNodes,
  updateGeometryLabel
} from './geometry-browser-panel.js';

/** @typedef {import('./geometry-browser-panel.js').DisplayModeSetting} DisplayModeSetting */

/** @typedef {import('./geometry-browser-panel.js').GeometryNode} GeometryNode */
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
} from '../helpers.js';
import { MATERIAL_DATABASE, cloneMaterial, findMaterialPreset } from '../geometry/geometry-materials.js';
import { normalizeAppearance } from '../geometry/geometry-appearance.js';
import { emitHistorySchedule } from '../history.js';

/**
 * @typedef {ReturnType<CreateScene>} Scene
 */

/**
 * @typedef {object} LayoutUi
 * @property {(label: string) => void} updateEditorTitle
 */

/**
 * @typedef {object} PickrInstance
 * @property {(event: string, cb: (color: { toHEXA: () => { toString: () => string } }) => void) => void} on
 * @property {(color: string, silent?: boolean) => void} setColor
 * @property {() => { button?: HTMLElement; root?: HTMLElement; app?: HTMLElement }} [getRoot]
 */

/**
 * @typedef {object} ColorControl
 * @property {(hex: string) => void} setValue
 * @property {(enabled: boolean) => void} setEnabled
 */

const customMaterialName = 'Custom';

/**
 * Coordinates appearance, display modes and material presets in the General tab.
 */
class WEBVSP_EDIT_PANEL_GEN {

  /**
   * Finds the loaded color picker library or returns null when unavailable.
   * @returns {object | null}
   */
  static resolvePickr() {
    return (window).Pickr ?? null;
  }

  /**
   * Creates the color control.
   * @param {string} inputId
   * @param {string} swatchId
   * @param {(hex: string) => void} onChange
   * @param {string} fallback
   * @returns {ColorControl | null}
   */
  static createColorControl(
    inputId,
    swatchId,
    onChange,
    fallback
  ) {
    const input = document.getElementById(inputId);
    const swatch = document.getElementById(swatchId);
    if(!input || !swatch) {
      return null;
    }

    /**
     * @type {HTMLElement | null}
     */
    let pickrButtonEl = null;

    /**
     * @param {string} hex
     */
    const updateUi = (hex) => {
      const normalized = normalizeHex(hex, fallback);
      input.value = normalized;
      swatch.style.background = normalized;
      swatch.style.setProperty('--pcr-color', normalized);
      if(pickrButtonEl) {
        pickrButtonEl.style.background = normalized;
        pickrButtonEl.style.setProperty('--pcr-color', normalized);
      } else {
        const pickrButton = swatch.matches('.pcr-button')
          ? swatch
          : (swatch.querySelector('.pcr-button'));
        if(pickrButton) {
          pickrButton.style.background = normalized;
          pickrButton.style.setProperty('--pcr-color', normalized);
        }
      }
      return normalized;
    };

    /**
     * @param {string} hex
     */
    const applyValue = (hex, fromPickr = false) => {
      const normalized = updateUi(hex);
      if(!fromPickr) {
        pickr?.setColor?.(normalized, true);
      }
      onChange(normalized);
      emitHistorySchedule();
    };

    input.addEventListener('change', () => {
      applyValue(input.value);
    });
    input.addEventListener('input', () => {
      applyValue(input.value);
    });

    /**
     * @type {PickrInstance | null}
     */
    let pickr = null;
    const Pickr = resolvePickr();
    if(Pickr) {
      pickr = Pickr.create({
        el: swatch,
        theme: 'nano',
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
      if(pickr) {
        pickrButtonEl = pickr.getRoot?.().button ?? null;
        pickr.on('change', (color) => {
          applyValue(color.toHEXA().toString(), true);
        });
      }
    }

    return {
      setValue: (hex) => {
        const normalized = updateUi(hex);
        pickr?.setColor?.(normalized, true);
      },
      setEnabled: (enabled) => {
        input.disabled = !enabled;
        if(enabled) {
          swatch.removeAttribute('data-disabled');
        } else {
          swatch.setAttribute('data-disabled', 'true');
        }
      }
    };
  }

  /**
   * Synchronizes the material select.
   * @param {HTMLSelectElement | null} select
   * @param {string} name
   * @returns {void}
   */
  static syncMaterialSelect(select, name) {
    if(!select) {
      return;
    }
    const hasOption = Array.from(select.options).some((option) => option.value === name);
    select.value = hasOption ? name : customMaterialName;
  }

  /**
   * Binds the selected component’s name, color, display mode and material controls.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @returns {object}
   */
  static createEditPanelGen(state, geometry, scene) {

    /**
     * @type {LayoutUi | null}
     */
    let layoutUiRef = null;
    let suppressMaterialChange = false;
    const nameInput = document.getElementById('gen-name');
    const displaySelect = document.getElementById('display-mode');
    const materialSelect = document.getElementById('material-select');
    const tessChordRange = document.getElementById('gen-tess-chord-range');
    const tessChordInput = document.getElementById('gen-tess-chord');
    const alphaRange = document.getElementById('mat-alpha-range');
    const alphaInput = document.getElementById('mat-alpha');
    const shininessRange = document.getElementById('mat-shininess-range');
    const shininessInput = document.getElementById('mat-shininess');
    const massDensityInput = document.getElementById('mass-density');
    const massPriorityInput = document.getElementById('mass-priority');
    const massAreaInput = document.getElementById('mass-area');
    const massShellInput = document.getElementById('mass-shell');
    const massPointInput = document.getElementById('mass-point');
    const massPointRange = document.getElementById('mass-point-range');
    const massCgXInput = document.getElementById('mass-cg-x');
    const massCgXRange = document.getElementById('mass-cg-x-range');
    const massCgYInput = document.getElementById('mass-cg-y');
    const massCgYRange = document.getElementById('mass-cg-y-range');
    const massCgZInput = document.getElementById('mass-cg-z');
    const massCgZRange = document.getElementById('mass-cg-z-range');
    const massIxxInput = document.getElementById('mass-ixx');
    const massIxxRange = document.getElementById('mass-ixx-range');
    const massIyyInput = document.getElementById('mass-iyy');
    const massIyyRange = document.getElementById('mass-iyy-range');
    const massIzzInput = document.getElementById('mass-izz');
    const massIzzRange = document.getElementById('mass-izz-range');
    const massIxyInput = document.getElementById('mass-ixy');
    const massIxyRange = document.getElementById('mass-ixy-range');
    const massIxzInput = document.getElementById('mass-ixz');
    const massIxzRange = document.getElementById('mass-ixz-range');
    const massIyzInput = document.getElementById('mass-iyz');
    const massIyzRange = document.getElementById('mass-iyz-range');
    const massOutput = document.getElementById('mass-output');
    const massVolumeOutput = document.getElementById('mass-volume');
    const massAreaOutput = document.getElementById('mass-area-output');

    const wireColorControl = createColorControl(
      'gen-wire-color',
      'gen-wire-color-swatch',
      (hex) => {
        if(!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if(!appearance) {
          return;
        }
        appearance.wireColor = hex;
        geometry.setAppearance(state.activeGeometryId, appearance);
      },
      '#4f9dff'
    );

    const ambientControl = createColorControl(
      'mat-ambient',
      'mat-ambient-swatch',
      (hex) => {
        if(suppressMaterialChange) {
          return;
        }
        if(!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if(!appearance) {
          return;
        }
        const rgb = hexToRgb(hex);
        if(!rgb) {
          return;
        }
        appearance.material.ambient = rgb;
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      '#1f1f1f'
    );

    const diffuseControl = createColorControl(
      'mat-diffuse',
      'mat-diffuse-swatch',
      (hex) => {
        if(suppressMaterialChange) {
          return;
        }
        if(!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if(!appearance) {
          return;
        }
        const rgb = hexToRgb(hex);
        if(!rgb) {
          return;
        }
        appearance.material.diffuse = rgb;
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      '#cccccc'
    );

    const specularControl = createColorControl(
      'mat-specular',
      'mat-specular-swatch',
      (hex) => {
        if(suppressMaterialChange) {
          return;
        }
        if(!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if(!appearance) {
          return;
        }
        const rgb = hexToRgb(hex);
        if(!rgb) {
          return;
        }
        appearance.material.specular = rgb;
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      '#111111'
    );

    const emissiveControl = createColorControl(
      'mat-emissive',
      'mat-emissive-swatch',
      (hex) => {
        if(suppressMaterialChange) {
          return;
        }
        if(!state.activeGeometryId) {
          return;
        }
        const appearance = geometry.getAppearance(state.activeGeometryId);
        if(!appearance) {
          return;
        }
        const rgb = hexToRgb(hex);
        if(!rgb) {
          return;
        }
        appearance.material.emissive = rgb;
        appearance.material.name = customMaterialName;
        geometry.setAppearance(state.activeGeometryId, appearance);
        syncMaterialSelect(materialSelect, appearance.material.name);
      },
      '#000000'
    );

    /**
     * @param {boolean} enabled
     */
    const setWireControlsEnabled = (enabled) => {
      wireColorControl?.setEnabled(enabled);
    };

    /**
     * @param {boolean} enabled
     */
    const setMaterialControlsEnabled = (enabled) => {
      ambientControl?.setEnabled(enabled);
      diffuseControl?.setEnabled(enabled);
      specularControl?.setEnabled(enabled);
      emissiveControl?.setEnabled(enabled);
      if(materialSelect) {
        materialSelect.disabled = !enabled;
      }
    };

    /**
     * @param {boolean} enabled
     */
    const setAlphaControlsEnabled = (enabled) => {
      if(alphaRange) {
        alphaRange.disabled = !enabled;
      }
      if(alphaInput) {
        alphaInput.disabled = !enabled;
      }
    };

    /**
     * @param {boolean} enabled
     */
    const setShininessControlsEnabled = (enabled) => {
      if(shininessRange) {
        shininessRange.disabled = !enabled;
      }
      if(shininessInput) {
        shininessInput.disabled = !enabled;
      }
    };

    /**
     * @param {boolean} enabled
     */
    const setMassControlsEnabled = (enabled) => {
      if(massDensityInput) {
        massDensityInput.disabled = !enabled;
      }
      if(massPriorityInput) {
        massPriorityInput.disabled = !enabled;
      }
      if(massAreaInput) {
        massAreaInput.disabled = !enabled;
      }
      if(massShellInput) {
        massShellInput.disabled = !enabled;
      }
      if(massPointInput) {
        massPointInput.disabled = !enabled;
      }
      if(massPointRange) {
        massPointRange.disabled = !enabled;
      }
      if(massCgXInput) {
        massCgXInput.disabled = !enabled;
      }
      if(massCgXRange) {
        massCgXRange.disabled = !enabled;
      }
      if(massCgYInput) {
        massCgYInput.disabled = !enabled;
      }
      if(massCgYRange) {
        massCgYRange.disabled = !enabled;
      }
      if(massCgZInput) {
        massCgZInput.disabled = !enabled;
      }
      if(massCgZRange) {
        massCgZRange.disabled = !enabled;
      }
      if(massIxxInput) {
        massIxxInput.disabled = !enabled;
      }
      if(massIxxRange) {
        massIxxRange.disabled = !enabled;
      }
      if(massIyyInput) {
        massIyyInput.disabled = !enabled;
      }
      if(massIyyRange) {
        massIyyRange.disabled = !enabled;
      }
      if(massIzzInput) {
        massIzzInput.disabled = !enabled;
      }
      if(massIzzRange) {
        massIzzRange.disabled = !enabled;
      }
      if(massIxyInput) {
        massIxyInput.disabled = !enabled;
      }
      if(massIxyRange) {
        massIxyRange.disabled = !enabled;
      }
      if(massIxzInput) {
        massIxzInput.disabled = !enabled;
      }
      if(massIxzRange) {
        massIxzRange.disabled = !enabled;
      }
      if(massIyzInput) {
        massIyzInput.disabled = !enabled;
      }
      if(massIyzRange) {
        massIyzRange.disabled = !enabled;
      }
    };

    /**
     * @param {MassProps} massProps
     */
    const recomputeMassProps = (massProps) => {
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

    /**
     * @param {MassProps | null} massProps
     */
    const updateMassOutputs = (massProps) => {
      if(massOutput) {
        massOutput.value = massProps ? formatMassValue(massProps.mass) : '-';
      }
      if(massVolumeOutput) {
        massVolumeOutput.value = massProps ? formatMassValue(massProps.volume) : '-';
      }
      if(massAreaOutput) {
        massAreaOutput.value = massProps ? formatMassValue(massProps.area) : '-';
      }
    };

    /**
     * @param {MassProps | null} massProps
     */
    const applyMassInputs = (massProps) => {
      if(!massProps) {
        if(massDensityInput) {
          massDensityInput.value = '';
        }
        if(massPriorityInput) {
          massPriorityInput.value = '';
        }
        if(massAreaInput) {
          massAreaInput.value = '';
        }
        if(massShellInput) {
          massShellInput.checked = false;
        }
        if(massPointInput) {
          massPointInput.value = '';
        }
        if(massPointRange) {
          massPointRange.value = '0';
        }
        if(massCgXInput) {
          massCgXInput.value = '';
        }
        if(massCgXRange) {
          massCgXRange.value = '0';
        }
        if(massCgYInput) {
          massCgYInput.value = '';
        }
        if(massCgYRange) {
          massCgYRange.value = '0';
        }
        if(massCgZInput) {
          massCgZInput.value = '';
        }
        if(massCgZRange) {
          massCgZRange.value = '0';
        }
        if(massIxxInput) {
          massIxxInput.value = '';
        }
        if(massIxxRange) {
          massIxxRange.value = '0';
        }
        if(massIyyInput) {
          massIyyInput.value = '';
        }
        if(massIyyRange) {
          massIyyRange.value = '0';
        }
        if(massIzzInput) {
          massIzzInput.value = '';
        }
        if(massIzzRange) {
          massIzzRange.value = '0';
        }
        if(massIxyInput) {
          massIxyInput.value = '';
        }
        if(massIxyRange) {
          massIxyRange.value = '0';
        }
        if(massIxzInput) {
          massIxzInput.value = '';
        }
        if(massIxzRange) {
          massIxzRange.value = '0';
        }
        if(massIyzInput) {
          massIyzInput.value = '';
        }
        if(massIyzRange) {
          massIyzRange.value = '0';
        }
        updateMassOutputs(null);
        return;
      }
      recomputeMassProps(massProps);
      if(massDensityInput) {
        massDensityInput.value = massProps.density.toString();
      }
      if(massPriorityInput) {
        massPriorityInput.value = massProps.priority.toString();
      }
      if(massAreaInput) {
        massAreaInput.value = massProps.massArea.toString();
      }
      if(massShellInput) {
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

    /**
     * @param {GeometryMaterial} material
     */
    const applyMaterialInputs = (material) => {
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

    /**
     * @param {GeometryAppearance | null} appearance
     */
    const applyAppearanceInputs = (appearance) => {
      const safeAppearance = normalizeAppearance(appearance);
      wireColorControl?.setValue(safeAppearance.wireColor);
      applyMaterialInputs(safeAppearance.material);
    };

    /**
     * @param {GeometryNode | null} node
     * @param {GeometryAppearance | null} appearance
     */
    const applyGenInputs = (node, appearance) => {
      if(nameInput) {
        nameInput.value = node?.label ?? '';
      }
      if(displaySelect) {
        displaySelect.value = node?.displayMode ?? 'inherit';
      }
      const chordDivsValue = state.activeGeometryId != null ? geometry.getChordDivisions(state.activeGeometryId) : null;
      const enableTess = chordDivsValue !== null;
      if(tessChordRange) {
        tessChordRange.disabled = !enableTess;
      }
      if(tessChordInput) {
        tessChordInput.disabled = !enableTess;
      }
      if(enableTess && tessChordRange && tessChordInput && chordDivsValue !== null) {
        tessChordRange.value = chordDivsValue.toString();
        tessChordInput.value = chordDivsValue.toString();
      }
      const enableAppearance = node?.type !== 'vehicle';
      const isImage = node?.type === 'image';
      setWireControlsEnabled(enableAppearance);
      setMaterialControlsEnabled(enableAppearance && !isImage);
      setShininessControlsEnabled(enableAppearance && !isImage);
      setAlphaControlsEnabled(enableAppearance);
      if(enableAppearance) {
        applyAppearanceInputs(appearance);
      }
      const enableMass = node?.type !== 'vehicle' && !isImage;
      setMassControlsEnabled(enableMass);
      if(enableMass && state.activeGeometryId) {
        applyMassInputs(geometry.getMassProps(state.activeGeometryId));
      } else {
        applyMassInputs(null);
      }
    };

    /**
     * @param {LayoutUi} layoutUi
     */
    const attachGenHandlers = (layoutUi) => {
      layoutUiRef = layoutUi;
      if(nameInput) {
        nameInput.addEventListener('input', () => {
          const nextLabel = nameInput.value || 'Wing Editor';
          layoutUiRef?.updateEditorTitle(nextLabel);
          if(state.activeNodeId) {
            updateGeometryLabel(state.activeNodeId, nextLabel || 'Geom');
          }
        });
      }

      if(displaySelect) {
        displaySelect.addEventListener('change', () => {
          if(!state.activeNodeId) {
            return;
          }
          const node = getGeometryNode(state.activeNodeId);
          if(!node) {
            return;
          }
          const value = displaySelect.value;
          node.displayMode = value;
          if(node.type === 'vehicle') {
            if(value !== 'inherit') {
              state.displayMode = value;
            }
            getGeometryNodes().forEach((geom) => {
              const effective = getEffectiveDisplayMode(geom.id, state.displayMode);
              scene.setGeometryDisplayMode(geom.id, effective, geom.displayMode === 'inherit');
            });
            return;
          }
          const effective = getEffectiveDisplayMode(node.id, state.displayMode);
          scene.setGeometryDisplayMode(node.id, effective, node.displayMode === 'inherit');
        });
      }

      if(materialSelect) {
        materialSelect.innerHTML = '';
        const customOption = document.createElement('option');
        customOption.value = customMaterialName;
        customOption.textContent = customMaterialName;
        materialSelect.appendChild(customOption);
        MATERIAL_DATABASE.forEach((preset) => {
          const option = document.createElement('option');
          option.value = preset.name;
          option.textContent = preset.name;
          materialSelect.appendChild(option);
        });
        materialSelect.addEventListener('change', () => {
          if(!state.activeGeometryId) {
            return;
          }
          const appearance = geometry.getAppearance(state.activeGeometryId);
          if(!appearance) {
            return;
          }
          const preset = findMaterialPreset(materialSelect.value);
          if(preset) {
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
        if(!state.activeGeometryId) {
          return;
        }
        geometry.setChordDivisions(state.activeGeometryId, value);
      });

      bindRangePair(
        alphaRange,
        alphaInput,
        (value) => {
          if(!state.activeGeometryId) {
            return;
          }
          const appearance = geometry.getAppearance(state.activeGeometryId);
          if(!appearance) {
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
          if(!state.activeGeometryId) {
            return;
          }
          const appearance = geometry.getAppearance(state.activeGeometryId);
          if(!appearance) {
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
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.density = value;
        applyMassInputs(massProps);
      });

      bindNumberInputCommit(massPriorityInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.priority = Math.max(0, Math.round(value));
        applyMassInputs(massProps);
      });

      bindNumberInputCommit(massAreaInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.massArea = value;
        applyMassInputs(massProps);
      });

      massShellInput?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.shell = !!massShellInput?.checked;
        applyMassInputs(massProps);
      });

      bindRangePair(
        massPointRange,
        massPointInput,
        (value) => {
          if(!state.activeGeometryId) {
            return;
          }
          const massProps = geometry.getMassProps(state.activeGeometryId);
          if(!massProps) {
            return;
          }
          massProps.pointMass = clampNonNegative(value);
          applyMassInputs(massProps);
        },
        { clamp: clampNonNegative }
      );

      bindRangePair(massCgXRange, massCgXInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.cgX = value;
        applyMassInputs(massProps);
      });

      bindRangePair(massCgYRange, massCgYInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.cgY = value;
        applyMassInputs(massProps);
      });

      bindRangePair(massCgZRange, massCgZInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.cgZ = value;
        applyMassInputs(massProps);
      });

      bindRangePair(
        massIxxRange,
        massIxxInput,
        (value) => {
          if(!state.activeGeometryId) {
            return;
          }
          const massProps = geometry.getMassProps(state.activeGeometryId);
          if(!massProps) {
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
          if(!state.activeGeometryId) {
            return;
          }
          const massProps = geometry.getMassProps(state.activeGeometryId);
          if(!massProps) {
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
          if(!state.activeGeometryId) {
            return;
          }
          const massProps = geometry.getMassProps(state.activeGeometryId);
          if(!massProps) {
            return;
          }
          massProps.izz = clampNonNegative(value);
          applyMassInputs(massProps);
        },
        { clamp: clampNonNegative }
      );

      bindRangePair(massIxyRange, massIxyInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.ixy = value;
        applyMassInputs(massProps);
      });

      bindRangePair(massIxzRange, massIxzInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
          return;
        }
        massProps.ixz = value;
        applyMassInputs(massProps);
      });

      bindRangePair(massIyzRange, massIyzInput, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const massProps = geometry.getMassProps(state.activeGeometryId);
        if(!massProps) {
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
  }
}

const { resolvePickr, createColorControl, syncMaterialSelect } = WEBVSP_EDIT_PANEL_GEN;

export const { createEditPanelGen } = WEBVSP_EDIT_PANEL_GEN;
