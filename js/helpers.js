/**
 * @file WebVSP helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { t } from './i18n.js';

/** @typedef {import('./types.js').ColorRgb} ColorRgb */

/** @typedef {import('./types.js').HumanAnthropometricParams} HumanAnthropometricParams */

/** @typedef {import('./types.js').SymmetryParams} SymmetryParams */

/** @typedef {import('./types.js').XSecState} XSecState */

/**
 * Shared numeric limits, color conversions and input bindings for editor controls.
 */
class WEBVSP_HELPERS {

  /**
   * Reads a saved boolean preference, falling back when storage is unavailable.
   * @param {string} key
   * @param {boolean} fallback
   * @returns {boolean}
   */
  static readBoolStorage(key, fallback) {
    try {
      const stored = localStorage.getItem(key);
      if(stored === null) {
        return fallback;
      }
      return stored === 'true';
    } catch {
      return fallback;
    }
  }

  /**
   * Persists a boolean preference when local storage is writable.
   * @param {string} key
   * @param {boolean} value
   * @returns {void}
   */
  static writeBoolStorage(key, value) {
    try {
      localStorage.setItem(key, value ? 'true' : 'false');
    } catch {}
  }

  /**
   * Restricts a scalar to the inclusive bounds.
   * @param {number} value
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  static clampRange(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * Restricts a normalized coordinate to the interval from zero to one.
   * @param {number} value
   * @returns {number}
   */
  static clamp01(value) {
    return clampRange(value, 0, 1);
  }

  /**
   * Clamps negative values to zero.
   * @param {number} value
   * @returns {number}
   */
  static clampNonNegative(value) {
    return Math.max(0, value);
  }

  /**
   * Tests whether the input is finite and greater than zero.
   * @param {number} value Candidate dimension or scale.
   * @returns {boolean} Whether the value can be used as a positive quantity.
   */
  static isPositive(value) {
    return Number.isFinite(value) && value > 0;
  }

  /**
   * Clamps a finite value to the range or substitutes the supplied fallback.
   * @param {number} value
   * @param {number} min
   * @param {number} max
   * @param {number} fallback
   * @returns {number}
   */
  static clampRangeOr(value, min, max, fallback) {
    return Number.isFinite(value) ? clampRange(value, min, max) : fallback;
  }

  /**
   * Uses a nonnegative value or the fallback for invalid input.
   * @param {number} value
   * @param {number} fallback
   * @returns {number}
   */
  static clampNonNegativeOr(value, fallback) {
    return Number.isFinite(value) ? clampNonNegative(value) : fallback;
  }

  /**
   * Uses the fallback when the supplied value is not positive and finite.
   * @param {number} value
   * @param {number} fallback
   * @returns {number}
   */
  static positiveOr(value, fallback) {
    return isPositive(value) ? value : fallback;
  }

  /**
   * Limits decimal precision to the supported formatting range.
   * @param {number} value
   * @returns {number}
   */
  static clampDecimals(value) {
    return Math.min(5, Math.max(0, value));
  }

  /**
   * Rounds a numeric value to the requested decimal precision.
   * @param {number} value
   * @param {number} decimals
   * @returns {number}
   */
  static roundToDecimals(value, decimals) {
    const safeDecimals = clampDecimals(decimals);
    const factor = Math.pow(10, safeDecimals);
    const rounded = Math.round(value * factor) / factor;
    return rounded === 0 ? 0 : rounded;
  }

  /**
   * Determines the decimal precision required by an input step.
   * @param {number} step
   * @returns {number}
   */
  static getStepDecimals(step) {
    if(!Number.isFinite(step) || step <= 0) {
      return 0;
    }
    const text = step.toString();
    const exponentIndex = text.indexOf('e');
    if(exponentIndex >= 0) {
      const exp = Number(text.slice(exponentIndex + 1));
      if(Number.isFinite(exp) && exp < 0) {
        return clampDecimals(-exp);
      }
      return 0;
    }
    const dot = text.indexOf('.');
    if(dot < 0) {
      return 0;
    }
    return clampDecimals(text.length - dot - 1);
  }

  /**
   * Selects a length increment for the active unit system.
   * @param {HumanAnthropometricParams['lengthUnit']} unit
   * @returns {1 | 0.1 | 0.01 | 0.001}
   */
  static getLengthStep(unit) {
    switch(unit) {
      case 'mm':
        return 1;
      case 'cm':
        return 0.1;
      case 'm':
        return 0.001;
      case 'in':
        return 0.1;
      case 'ft':
        return 0.01;
      case 'yd':
        return 0.01;
      default:
        return 0.01;
    }
  }

  /**
   * Selects display precision for volumes in the active units.
   * @param {HumanAnthropometricParams['lengthUnit']} unit
   * @returns {number}
   */
  static getVolumeDecimals(unit) {
    return clampDecimals(Math.max(1, getStepDecimals(getLengthStep(unit)) * 3));
  }

  /**
   * Formats a mass measurement at the requested display precision.
   * @param {number} value
   * @param {number} [decimals=4]
   * @returns {string}
   */
  static formatMassValue(value, decimals = 4) {
    return Number.isFinite(value) ? roundToDecimals(value, decimals).toString() : '-';
  }

  /**
   * Restricts the selected index to the available items.
   * @param {number} value
   * @param {number} count
   * @returns {number}
   */
  static clampIndex(value, count) {
    return Math.min(Math.max(value, 1), count);
  }

  /**
   * Clamps the index for state.
   * @template T
   * @param {{ sections: T[] } | null} stateRef
   * @param {number} value
   * @returns {number}
   */
  static clampIndexForState(stateRef, value) {
    if(!stateRef) {
      return value;
    }
    return clampIndex(value, stateRef.sections.length);
  }

  /**
   * Looks up the current item in a section collection.
   * @template T
   * @param {{ activeIndex: number; sections: T[] }} stateRef
   * @returns {T}
   */
  static getActiveItem(stateRef) {
    const index = Math.min(Math.max(stateRef.activeIndex, 0), stateRef.sections.length - 1);
    stateRef.activeIndex = index;
    return stateRef.sections[index];
  }

  /**
   * Selects the span between consecutive sections, including at the final station.
   * @param {XSecState} xsecState
   * @returns {number | null}
   */
  static getXSecBoxIndex(xsecState) {
    if(xsecState.sections.length < 2) {
      return null;
    }
    return Math.min(xsecState.activeIndex, xsecState.sections.length - 2);
  }

  /**
   * Counts the original component and the enabled reflected copies.
   * @param {SymmetryParams | null} [symmetry]
   * @returns {number}
   */
  static getSymmetryCopies(symmetry) {
    if(!symmetry) {
      return 1;
    }
    let copies = 1;
    if(symmetry.planarXY) {
      copies *= 2;
    }
    if(symmetry.planarXZ) {
      copies *= 2;
    }
    if(symmetry.planarYZ) {
      copies *= 2;
    }
    if(symmetry.axialAxis && symmetry.axialAxis !== 'none') {
      const axialCount = Number.isFinite(symmetry.axialCount) ? Math.max(1, Math.round(symmetry.axialCount)) : 1;
      copies *= axialCount;
    }
    return copies;
  }

  /**
   * Checks whether keyboard input belongs to an editable element.
   * @param {EventTarget | null} target
   * @returns {boolean}
   */
  static isEditableTarget(target) {
    if(!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName.toLowerCase();
    if(tag === 'input' || tag === 'textarea' || tag === 'select') {
      return true;
    }
    return Boolean(target.isContentEditable);
  }

  /**
   * Formats a color channel as two hexadecimal digits.
   * @param {number} value
   * @returns {string}
   */
  static toHexByte(value) {
    const hex = Math.round(clamp01(value) * 255)
      .toString(16)
      .padStart(2, '0');
    return hex;
  }

  /**
   * Normalizes the color string and substitutes the fallback for invalid input.
   * @param {string | null | undefined} value
   * @param {string} [fallback='#4f9dff']
   * @returns {string}
   */
  static normalizeHex(value, fallback = '#4f9dff') {
    if(!value) {
      return fallback;
    }
    let hex = value.trim().toLowerCase();
    if(!hex) {
      return fallback;
    }
    if(!hex.startsWith('#')) {
      hex = `#${hex}`;
    }
    if(hex.length === 4) {
      hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
    } else if(hex.length === 9) {
      hex = hex.slice(0, 7);
    }
    if(!/^#[0-9a-f]{6}$/.test(hex)) {
      return fallback;
    }
    return hex;
  }

  /**
   * Converts RGB channels to the color picker’s hexadecimal notation.
   * @param {ColorRgb} color
   * @returns {string}
   */
  static rgbToHex(color) {
    return `#${toHexByte(color.r)}${toHexByte(color.g)}${toHexByte(color.b)}`;
  }

  /**
   * Parses a hexadecimal color into separate red, green and blue channels.
   * @param {string} value
   * @returns {ColorRgb | null}
   */
  static hexToRgb(value) {
    const hex = normalizeHex(value, '');
    if(!hex) {
      return null;
    }
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return { r, g, b };
  }

  /**
   * Commits the edited numeric value on Enter or when focus leaves the input.
   * @param {HTMLInputElement | null} input
   * @param {(value: number) => void} onCommit
   * @returns {void}
   */
  static bindNumberInputCommit(input, onCommit) {
    if(!input) {
      return;
    }

    /**
     * @param {string} value
     */
    const normalize = (value) => {
      const trimmed = value.trim();
      if(!trimmed) {
        return '';
      }
      if(trimmed.includes(',') && !trimmed.includes('.')) {
        return trimmed.replace(',', '.');
      }
      return trimmed;
    };

    /**
     * @param {string} value
     */
    const parseNumber = (value) => {
      const normalized = normalize(value);
      if(!normalized) {
        return null;
      }
      const parsed = Number.parseFloat(normalized);
      return Number.isFinite(parsed) ? parsed : null;
    };

    const resolveLinkedRange = () => {
      if(!input.id) {
        return null;
      }
      const candidate = document.getElementById(`${input.id}-range`);
      if(candidate instanceof HTMLInputElement && candidate.type === 'range') {
        return candidate;
      }
      return null;
    };

    /**
     * @param {HTMLInputElement | null} linkedRange
     */
    const resolveStep = (linkedRange) => {
      const stepAttr = input.step && input.step !== 'any' ? input.step : linkedRange?.step;
      const parsed = parseNumberAttr(stepAttr ?? null);
      if(parsed && parsed > 0) {
        return parsed;
      }
      return 1;
    };

    /**
     * @param {string} primary
     * @param {string} [fallback]
     */
    const resolveBound = (primary, fallback) => {
      const direct = parseNumberAttr(primary);
      if(direct !== null) {
        return direct;
      }
      return fallback ? parseNumberAttr(fallback) : null;
    };

    const linkedRange = resolveLinkedRange();

    /**
     * @type {number | null}
     */
    let lastValue = parseNumber(input.value);

    const commit = () => {
      const value = parseNumber(input.value);
      if(value === null && input.hasAttribute('data-positive') && input.dataset.lastPositive) {
        input.value = input.dataset.lastPositive;
        return;
      }
      if(value === null || Object.is(value, lastValue)) {
        return;
      }
      onCommit(value);
      lastValue = parseNumber(input.value);
    };

    /**
     * @param {number} direction
     */
    const stepBy = (direction) => {
      const step = resolveStep(linkedRange);
      const min = resolveBound(input.min, linkedRange?.min);
      const max = resolveBound(input.max, linkedRange?.max);
      const currentValue = parseNumber(input.value);
      const baseValue = currentValue ?? min ?? 0;
      let nextValue = baseValue + direction * step;
      const shouldClamp = !linkedRange || !isAutoRangeEnabled(linkedRange, input);
      if(shouldClamp) {
        if(min !== null) {
          nextValue = Math.max(min, nextValue);
        }
        if(max !== null) {
          nextValue = Math.min(max, nextValue);
        }
      }
      nextValue = input.step === 'any'
        ? Number(nextValue.toPrecision(15))
        : roundToDecimals(nextValue, getStepDecimals(step));
      input.value = nextValue.toString();
      commit();
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };

    input.addEventListener('input', () => {
      if(input.classList.contains('scrubbing')) {
        commit();
      }
    });
    input.addEventListener('focus', () => {
      // A blank field can represent mixed values across stations. In that
      // case re-entering the previous common value must still commit it.
      lastValue = parseNumber(input.value);
    });
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', (event) => {
      if(event.isComposing) {
        return;
      }
      if(event.key === 'Enter') {
        event.preventDefault();
        commit();
        return;
      }
      if(event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
        return;
      }
      if(input.type !== 'number' || input.disabled || input.readOnly) {
        return;
      }
      if(event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      event.preventDefault();
      stepBy(event.key === 'ArrowUp' ? 1 : -1);
    });
  }

  /**
   * Resolves the input target.
   * @param {InputTarget} target
   * @returns {HTMLElement | null}
   */
  static resolveInputTarget(target) {
    if(!target) {
      return null;
    }
    return typeof target === 'string' ? (document.getElementById(target)) : target;
  }

  /**
   * Sets the input value.
   * @param {InputTarget} target
   * @param {string | number | boolean} value
   * @param {{ emptyWhenNotFinite?: boolean }} [options]
   * @returns {void}
   */
  static setInputValue(
    target,
    value,
    options
  ) {
    const input = resolveInputTarget(target);
    if(!input) {
      return;
    }
    if(input.type === 'checkbox' || input.type === 'radio') {
      if(typeof value === 'boolean') {
        input.checked = value;
      } else if(typeof value === 'number') {
        input.checked = value !== 0;
      } else {
        input.checked = value === 'true';
      }
      return;
    }
    if(typeof value === 'number') {
      if(options?.emptyWhenNotFinite && !Number.isFinite(value)) {
        input.value = '';
        return;
      }
      input.value = value.toString();
      return;
    }
    input.value = value.toString();
  }

  /**
   * Sets the output value.
   * @param {OutputTarget} target
   * @param {string} value
   * @returns {void}
   */
  static setOutputValue(target, value) {
    const el = typeof target === 'string' ? document.getElementById(target) : target;
    if(el) {
      el.textContent = value;
    }
  }

  /**
   * Reads a finite numeric attribute or returns null when unavailable.
   * @param {string | null | undefined} value
   * @returns {number | null}
   */
  static parseNumberAttr(value) {
    if(!value) {
      return null;
    }
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  /**
   * Tests whether the input uses an automatically adjusted range.
   * @param {HTMLElement | null} el
   * @param {string} className
   * @returns {boolean}
   */
  static hasAutoRangeClass(el, className) {
    if(!el) {
      return false;
    }
    if(el.classList.contains(className)) {
      return true;
    }
    return Boolean(el.closest?.(`.${className}`));
  }

  /**
   * Resolves the auto-range setting for the linked controls.
   * @param {HTMLInputElement | null} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @returns {boolean}
   */
  static isAutoRangeEnabled(rangeEl, inputEl) {
    const candidates = [rangeEl, inputEl].filter(Boolean);
    if(!candidates.length) {
      return false;
    }
    return candidates.some(
      (el) =>
        hasAutoRangeClass(el, AUTO_RANGE_CLASS) ||
        hasAutoRangeClass(el, AUTO_RANGE_SYM_CLASS) ||
        hasAutoRangeClass(el, AUTO_RANGE_MIN_CLASS)
    );
  }

  /**
   * Resolves the auto range mode.
   * @param {HTMLInputElement} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @param {number} baseMin
   * @param {number} baseMax
   * @returns {AutoRangeMode}
   */
  static resolveAutoRangeMode(
    rangeEl,
    inputEl,
    baseMin,
    baseMax
  ) {
    if(hasAutoRangeClass(rangeEl, AUTO_RANGE_SYM_CLASS) || hasAutoRangeClass(inputEl, AUTO_RANGE_SYM_CLASS)) {
      return 'symmetric';
    }
    if(hasAutoRangeClass(rangeEl, AUTO_RANGE_MIN_CLASS) || hasAutoRangeClass(inputEl, AUTO_RANGE_MIN_CLASS)) {
      return 'min';
    }
    if(baseMin < 0 && baseMax > 0) {
      return 'symmetric';
    }
    return 'min';
  }

  /**
   * Resolves the auto range base.
   * @param {HTMLInputElement} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @returns {object}
   */
  static resolveAutoRangeBase(rangeEl, inputEl) {
    const storedMin = parseNumberAttr(rangeEl.dataset.autoRangeBaseMin);
    const storedMax = parseNumberAttr(rangeEl.dataset.autoRangeBaseMax);
    if(storedMin !== null && storedMax !== null) {
      return { baseMin: storedMin, baseMax: storedMax };
    }
    const minAttr = parseNumberAttr(rangeEl.min);
    const maxAttr = parseNumberAttr(rangeEl.max);
    const inputMin = parseNumberAttr(inputEl?.min ?? null);
    const inputMax = parseNumberAttr(inputEl?.max ?? null);
    const baseMin = minAttr ?? inputMin ?? 0;
    const baseMax = maxAttr ?? inputMax ?? 0;
    rangeEl.dataset.autoRangeBaseMin = baseMin.toString();
    rangeEl.dataset.autoRangeBaseMax = baseMax.toString();
    return { baseMin, baseMax };
  }

  /**
   * Resolves the auto range step.
   * @param {HTMLInputElement} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @returns {number}
   */
  static resolveAutoRangeStep(rangeEl, inputEl) {
    const stepAttr = rangeEl.step && rangeEl.step !== 'any' ? rangeEl.step : inputEl?.step;
    const step = parseNumberAttr(stepAttr ?? null);
    return step && step > 0 ? step : 0;
  }

  /**
   * Resolves the stepper step.
   * @param {HTMLInputElement} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @param {boolean} [isInt]
   * @returns {number}
   */
  static resolveStepperStep(rangeEl, inputEl, isInt) {
    const step = resolveAutoRangeStep(rangeEl, inputEl);
    if(step > 0) {
      return step;
    }
    return isInt ? 1 : 0.1;
  }

  /**
   * Rounds a range limit up to a convenient step for display.
   * @param {number} value
   * @returns {number}
   */
  static niceCeil(value) {
    const abs = Math.abs(value);
    if(!Number.isFinite(abs) || abs <= 0) {
      return 0;
    }
    const exp = Math.floor(Math.log10(abs));
    const pow = Math.pow(10, exp);
    const scaled = abs / pow;
    let nice = 1;
    if(scaled > 1) {
      nice = 2;
    }
    if(scaled > 2) {
      nice = 5;
    }
    if(scaled > 5) {
      nice = 10;
    }
    return nice * pow;
  }

  /**
   * Applies the auto range.
   * @param {HTMLInputElement | null} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @param {number} value
   * @param {AutoRangeSource} source
   * @returns {void}
   */
  static applyAutoRange(
    rangeEl,
    inputEl,
    value,
    source
  ) {
    if(!rangeEl || !isAutoRangeEnabled(rangeEl, inputEl)) {
      return;
    }
    if(!Number.isFinite(value)) {
      return;
    }
    const { baseMin, baseMax } = resolveAutoRangeBase(rangeEl, inputEl);
    const mode = resolveAutoRangeMode(rangeEl, inputEl, baseMin, baseMax);
    const currentMin = parseNumberAttr(rangeEl.min) ?? baseMin;
    const currentMax = parseNumberAttr(rangeEl.max) ?? baseMax;
    const step = resolveAutoRangeStep(rangeEl, inputEl);
    const edgeTol = step > 0 ? step * 0.5 : 0;

    let nextMin = currentMin;
    let nextMax = currentMax;

    if(source === 'range') {
      if(mode === 'symmetric') {
        if(value < currentMax - edgeTol && value > currentMin + edgeTol) {
          return;
        }
        const baseAbs = Math.max(Math.abs(baseMin), Math.abs(baseMax));
        const limit = Math.max(baseAbs, niceCeil(Math.abs(value) * 1.0001));
        nextMin = -limit;
        nextMax = limit;
      } else {
        if(value < currentMax - edgeTol) {
          return;
        }
        const limit = Math.max(baseMax, niceCeil(value * 1.0001));
        nextMin = baseMin;
        nextMax = limit;
      }
    } else {
      if(mode === 'symmetric') {
        const baseAbs = Math.max(Math.abs(baseMin), Math.abs(baseMax));
        const limit = Math.max(baseAbs, niceCeil(Math.abs(value)));
        nextMin = -limit;
        nextMax = limit;
      } else {
        const limit = Math.max(baseMax, niceCeil(value));
        nextMin = baseMin;
        nextMax = limit;
      }
    }

    if(nextMin === currentMin && nextMax === currentMax) {
      return;
    }
    rangeEl.min = nextMin.toString();
    rangeEl.max = nextMax.toString();
    if(inputEl) {
      inputEl.min = rangeEl.min;
      inputEl.max = rangeEl.max;
    }
  }

  /**
   * Creates a button that nudges the associated numeric input by one increment.
   * @param {number} direction
   * @param {string} label Translation key for the accessible name.
   * @returns {HTMLButtonElement}
   */
  static createStepperButton(direction, label) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'geom-button slider-stepper-button';
    button.dataset.step = direction.toString();
    button.dataset.i18nAriaLabel = label;
    button.setAttribute('aria-label', t(label));
    return button;
  }

  /**
   * Binds the stepper buttons.
   * @param {HTMLInputElement} rangeEl
   * @param {HTMLInputElement} inputEl
   * @param {(value: number, source: AutoRangeSource) => void} applyValue
   * @param {boolean} [isInt]
   * @returns {void}
   */
  static bindStepperButtons(
    rangeEl,
    inputEl,
    applyValue,
    isInt
  ) {
    const container = rangeEl.closest('.slider-controls') ?? inputEl.closest('.slider-controls');
    if(!container) {
      return;
    }
    let buttons = Array.from(container.querySelectorAll('.slider-stepper-button'));
    if(!buttons.length) {
      const decButton = createStepperButton(-1, 'button.decrease');
      const incButton = createStepperButton(1, 'button.increase');
      rangeEl.insertAdjacentElement('beforebegin', decButton);
      rangeEl.insertAdjacentElement('afterend', incButton);
      buttons = [decButton, incButton];
    }
    if(!buttons.length) {
      return;
    }
    container.classList.add('slider-stepper');
    buttons.forEach((button) => {
      button.classList.add('geom-button', 'slider-stepper-button');
      if(button.dataset.stepperBound === 'true') {
        return;
      }
      button.dataset.stepperBound = 'true';
      const direction = parseNumberAttr(button.dataset.step);
      if(direction === null) {
        return;
      }
      const stepOnce = () => {
        if(rangeEl.disabled || inputEl.disabled) {
          return false;
        }
        const step = resolveStepperStep(rangeEl, inputEl, isInt);
        if(!step) {
          return false;
        }
        const currentValue =
          parseNumberAttr(inputEl.value) ?? parseNumberAttr(rangeEl.value) ?? parseNumberAttr(rangeEl.min) ?? 0;
        applyValue(currentValue + direction * step, 'input');
        return true;
      };

      /**
       * @type {number | null}
       */
      let holdTimeout = null;

      /**
       * @type {number | null}
       */
      let holdInterval = null;
      const clearHold = () => {
        if(holdTimeout !== null) {
          window.clearTimeout(holdTimeout);
          holdTimeout = null;
        }
        if(holdInterval !== null) {
          window.clearInterval(holdInterval);
          holdInterval = null;
        }
      };

      /**
       * @param {PointerEvent} event
       */
      const startHold = (event) => {
        if(event.button !== 0) {
          return;
        }
        if(!stepOnce()) {
          return;
        }
        clearHold();
        holdTimeout = window.setTimeout(() => {
          holdInterval = window.setInterval(() => {
            if(!stepOnce()) {
              clearHold();
            }
          }, 60);
        }, 320);
        button.setPointerCapture?.(event.pointerId);
      };
      const stopHold = () => {
        clearHold();
      };
      button.addEventListener('pointerdown', startHold);
      button.addEventListener('pointerup', stopHold);
      button.addEventListener('pointerleave', stopHold);
      button.addEventListener('pointercancel', stopHold);
      button.addEventListener('lostpointercapture', stopHold);
      button.addEventListener('keydown', (event) => {
        if(event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          stepOnce();
        }
      });
    });
  }

  /**
   * Keeps free-form dimensions exact in the number field. The slider step is
   * only an editing increment. Reduce it for small parts and restore it when
   * switching back to larger geometry.
   * @param {HTMLInputElement | null} rangeEl
   * @param {HTMLInputElement | null} inputEl
   * @param {number} value Committed value in the control's units.
   * @returns {void}
   */
  static displayRangeValue(rangeEl, inputEl, value) {
    const text = value.toString();
    if(inputEl) {
      inputEl.value = text;
      if(inputEl.hasAttribute('data-positive') && isPositive(value)) {
        // Sliders snap to steps, so keep the exact value to undo an invalid edit.
        inputEl.dataset.lastPositive = text;
      }
    }
    if(rangeEl) {
      if(inputEl?.step === 'any') {
        rangeEl.dataset.baseStep ??= rangeEl.step;
        const step = Number(rangeEl.dataset.baseStep);
        rangeEl.step = isPositive(value) && value < step * 10
          ? '1e' + (Math.floor(Math.log10(value)) - 1)
          : rangeEl.dataset.baseStep;
      }
      rangeEl.value = text;
    }
  }

  /**
   * Sets the range pair value.
   * @param {InputTarget} range
   * @param {InputTarget} input
   * @param {number} value
   * @param {{ emptyWhenNotFinite?: boolean }} [options]
   * @returns {void}
   */
  static setRangePairValue(
    range,
    input,
    value,
    options
  ) {
    const rangeEl = resolveInputTarget(range);
    const inputEl = resolveInputTarget(input);
    if(!rangeEl && !inputEl) {
      return;
    }
    if(rangeEl) {
      applyAutoRange(rangeEl, inputEl, value, 'set');
    }
    if(options?.emptyWhenNotFinite && !Number.isFinite(value)) {
      if(rangeEl) {
        rangeEl.value = '';
      }
      if(inputEl) {
        inputEl.value = '';
      }
      return;
    }
    displayRangeValue(rangeEl, inputEl, value);
  }

  /**
   * Binds the range pair.
   * @param {InputTarget} range
   * @param {InputTarget} input
   * @param {(value: number) => void} onChange
   * @param {BindRangePairOptions} [options]
   * @returns {void}
   */
  static bindRangePair(
    range,
    input,
    onChange,
    options
  ) {
    const rangeEl = resolveInputTarget(range);
    const inputEl = resolveInputTarget(input);
    if(!rangeEl || !inputEl) {
      return;
    }
    let isRangePointerDown = false;

    /**
     * @type {number | null}
     */
    let pendingAutoRange = null;
    const flushAutoRange = () => {
      if(pendingAutoRange === null) {
        return;
      }
      applyAutoRange(rangeEl, inputEl, pendingAutoRange, 'range');
      pendingAutoRange = null;
    };

    /**
     * @param {number} value
     * @param {AutoRangeSource} source
     */
    const autoRangeValue = (value, source) => {
      if(source === 'range' && isRangePointerDown) {
        pendingAutoRange = value;
        return;
      }
      pendingAutoRange = null;
      applyAutoRange(rangeEl, inputEl, value, source);
    };
    const stopRangePointer = () => {
      if(!isRangePointerDown) {
        return;
      }
      isRangePointerDown = false;
      flushAutoRange();
    };
    rangeEl.addEventListener('pointerdown', (event) => {
      if(event.button !== 0) {
        return;
      }
      isRangePointerDown = true;
      pendingAutoRange = null;
    });
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach((name) => {
      rangeEl.addEventListener(name, stopRangePointer);
    });

    /**
     * @param {number} value
     * @param {AutoRangeSource} source
     */
    const applyValue = (value, source) => {
      if(!Number.isFinite(value)) {
        return;
      }
      if(inputEl.hasAttribute('data-positive') && !isPositive(value)) {
        const previous = parseNumberAttr(inputEl.dataset.lastPositive);
        if(previous !== null) {
          displayRangeValue(rangeEl, inputEl, previous);
        }
        return;
      }
      let nextValue = options?.clamp ? options.clamp(value) : value;
      if(inputEl.step === 'any' && inputEl.min === '0') {
        nextValue = clampNonNegative(nextValue);
      }
      if(options?.isInt) {
        nextValue = Math.round(nextValue);
      }
      autoRangeValue(nextValue, source);
      onChange(nextValue);
      displayRangeValue(rangeEl, inputEl, nextValue);
    };
    rangeEl.addEventListener('input', () => {
      applyValue(Number.parseFloat(rangeEl.value), 'range');
    });
    bindNumberInputCommit(inputEl, (value) => {
      applyValue(value, 'input');
    });
    bindStepperButtons(rangeEl, inputEl, applyValue, options?.isInt);
  }
}

const {
  toHexByte,
  resolveInputTarget,
  parseNumberAttr,
  hasAutoRangeClass,
  isAutoRangeEnabled,
  resolveAutoRangeMode,
  resolveAutoRangeBase,
  resolveAutoRangeStep,
  resolveStepperStep,
  niceCeil,
  applyAutoRange,
  createStepperButton,
  bindStepperButtons,
  displayRangeValue
} = WEBVSP_HELPERS;

export const {
  readBoolStorage,
  writeBoolStorage,
  clampRange,
  clamp01,
  clampNonNegative,
  isPositive,
  clampRangeOr,
  clampNonNegativeOr,
  positiveOr,
  clampDecimals,
  roundToDecimals,
  getStepDecimals,
  getLengthStep,
  getVolumeDecimals,
  formatMassValue,
  clampIndex,
  clampIndexForState,
  getActiveItem,
  getXSecBoxIndex,
  getSymmetryCopies,
  isEditableTarget,
  normalizeHex,
  rgbToHex,
  hexToRgb,
  bindNumberInputCommit,
  setInputValue,
  setOutputValue,
  setRangePairValue,
  bindRangePair
} = WEBVSP_HELPERS;

/**
 * @typedef {string | HTMLInputElement | null} InputTarget
 */

/**
 * @typedef {string | HTMLElement | null} OutputTarget
 */

/**
 * @typedef {'symmetric' | 'min'} AutoRangeMode
 */

/**
 * @typedef {'range' | 'input' | 'set'} AutoRangeSource
 */

const AUTO_RANGE_CLASS = 'auto-range';
const AUTO_RANGE_SYM_CLASS = 'auto-range-symmetric';
const AUTO_RANGE_MIN_CLASS = 'auto-range-min';

/**
 * @typedef {object} BindRangePairOptions
 * @property {boolean} [isInt]
 * @property {(value: number) => number} [clamp]
 */
