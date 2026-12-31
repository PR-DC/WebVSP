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

import { applyTranslations, t } from '../i18n.js';
import { WEBVSP_MASS_PANEL } from './mass-panel.js';
import {
  getEffectiveDisplayMode,
  getGeometryNode,
  getGeometryNodes,
  updateGeometryLabel
} from './geometry-browser-panel.js';

/** @typedef {import('./geometry-browser-panel.js').DisplayModeSetting} DisplayModeSetting */

/** @typedef {import('./geometry-browser-panel.js').GeometryNode} GeometryNode */
import {
  bindRangePair,
  clamp01,
  clampNonNegative,
  hexToRgb,
  normalizeHex,
  rgbToHex,
  setRangePairValue
} from '../helpers.js';
import { MATERIAL_DATABASE, cloneMaterial, findMaterialPreset, physicalSurface } from '../geometry/geometry-materials.js';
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
        // Pickr replaces the original swatch and appends its dialog to the body.
        // Translate the generated controls in place so language changes keep the current color.
        const root = pickr.getRoot?.();
        pickrButtonEl = root?.button ?? null;
        if(pickrButtonEl) {
          pickrButtonEl.dataset.help = input.id;
          pickrButtonEl.dataset.i18nAriaLabel = swatch.dataset.i18nAriaLabel;
          pickrButtonEl.setAttribute('aria-label', t(swatch.dataset.i18nAriaLabel));
        }
        if(root?.app) {
          root.app.dataset.i18nAriaLabel = 'color.dialog';
          root.app.setAttribute('aria-label', t('color.dialog'));
          const labels = {
            'last-color': 'color.previous', palette: 'color.palette', hue: 'color.hue', opacity: 'color.opacity',
            result: 'color.input', save: 'color.saveClose', cancel: 'color.cancelClose', clear: 'color.clearClose'
          };
          for(const [name, key] of Object.entries(labels)) {
            const control = root.app.querySelector('.pcr-' + name);
            if(control) control.dataset.i18nAriaLabel = key;
          }
          for(const [name, key] of Object.entries({ save: 'io.save', cancel: 'dialog.cancel', clear: 'color.clear' })) {
            const control = root.app.querySelector('.pcr-' + name);
            if(control) control.dataset.i18nValue = key;
          }
          applyTranslations(root.app);
        }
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
    const physical = ['roughness', 'metalness', 'transmission', 'ior'];
    const alphaRange = document.getElementById('mat-alpha-range');
    const alphaInput = document.getElementById('mat-alpha');
    const shininessRange = document.getElementById('mat-shininess-range');
    const shininessInput = document.getElementById('mat-shininess');
    const massPanel = new WEBVSP_MASS_PANEL(state, geometry);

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
      for(const key of physical) document.getElementById('mat-' + key).disabled = !enabled;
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
     * @param {GeometryMaterial} material
     */
    const applyMaterialInputs = (material) => {
      suppressMaterialChange = true;
      try {
        ambientControl?.setValue(rgbToHex(material.ambient));
        diffuseControl?.setValue(rgbToHex(material.diffuse));
        specularControl?.setValue(rgbToHex(material.specular));
        emissiveControl?.setValue(rgbToHex(material.emissive));
        const surface = physicalSurface(material);
        for(const key of physical) document.getElementById('mat-' + key).value = Number(surface[key].toPrecision(6));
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
      if(enableMass && state.activeGeometryId) {
        massPanel.refresh();
      }
    };

    /**
     * @param {LayoutUi} layoutUi
     */
    const attachGenHandlers = (layoutUi) => {
      layoutUiRef = layoutUi;
      if(nameInput) {
        nameInput.addEventListener('input', () => {
          const nextLabel = nameInput.value || t('editor.title');
          layoutUiRef?.updateEditorTitle(nextLabel);
          if(state.activeNodeId) {
            updateGeometryLabel(state.activeNodeId, nextLabel);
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
        customOption.dataset.i18n = 'material.Custom';
        customOption.textContent = t(customOption.dataset.i18n);
        materialSelect.appendChild(customOption);
        MATERIAL_DATABASE.forEach((preset) => {
          const option = document.createElement('option');
          option.value = preset.name;
          // Preset names are stable project identifiers. Only localize their display text.
          option.dataset.i18n = 'material.' + preset.name.replaceAll(' ', '');
          option.textContent = t(option.dataset.i18n);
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

      for(const key of physical) {
        const input = document.getElementById('mat-' + key);
        const apply = () => {
          const appearance = state.activeGeometryId && geometry.getAppearance(state.activeGeometryId);
          if(!appearance) return;
          const surface = physicalSurface(appearance.material);
          if(input.validity.valid && Number.isFinite(input.valueAsNumber)) {
            surface[key] = input.valueAsNumber;
            Object.assign(appearance.material, surface, { name: customMaterialName });
            geometry.setAppearance(state.activeGeometryId, appearance);
            syncMaterialSelect(materialSelect, appearance.material.name);
          }
          input.value = Number(surface[key].toPrecision(6));
        };
        input.addEventListener('change', apply);
        input.addEventListener('keydown', (event) => {
          if(event.key === 'Enter') apply();
        });
      }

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
    };

    return {
      massPanel,
      attachGenHandlers,
      applyGenInputs
    };
  }
}

const { resolvePickr, createColorControl, syncMaterialSelect } = WEBVSP_EDIT_PANEL_GEN;

export const { createEditPanelGen } = WEBVSP_EDIT_PANEL_GEN;
