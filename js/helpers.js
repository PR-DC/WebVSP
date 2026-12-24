/**
 * @file WebVSP helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./types.js').ColorRgb} ColorRgb */
/** @typedef {import('./types.js').HumanAnthropometricParams} HumanAnthropometricParams */
/** @typedef {import('./types.js').SymmetryParams} SymmetryParams */
/** @typedef {import('./types.js').XSecState} XSecState */

/**
 * @param {string} key
 * @param {boolean} fallback
 */
export const readBoolStorage = (key, fallback) => {
  try {
    const stored = localStorage.getItem(key);
    if(stored === null) {
      return fallback;
    }
    return stored === 'true';
  } catch {
    return fallback;
  }
};

/**
 * @param {string} key
 * @param {boolean} value
 */
export const writeBoolStorage = (key, value) => {
  try {
    localStorage.setItem(key, value ? 'true' : 'false');
  } catch {}
};

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 */
export const clampRange = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * @param {number} value
 */
export const clamp01 = (value) => clampRange(value, 0, 1);

/**
 * @param {number} value
 */
export const clampNonNegative = (value) => Math.max(0, value);

/**
 * @param {number} value Candidate dimension or scale.
 * @returns {boolean} Whether the value can be used as a positive quantity.
 */
export const isPositive = (value) => Number.isFinite(value) && value > 0;

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 */
export const clampRangeOr = (value, min, max, fallback) =>
  Number.isFinite(value) ? clampRange(value, min, max) : fallback;

/**
 * @param {number} value
 * @param {number} fallback
 */
export const clampNonNegativeOr = (value, fallback) =>
  Number.isFinite(value) ? clampNonNegative(value) : fallback;

/**
 * @param {number} value
 * @param {number} fallback
 */
export const positiveOr = (value, fallback) => isPositive(value) ? value : fallback;

/**
 * @param {number} value
 */
export const clampDecimals = (value) => Math.min(5, Math.max(0, value));

/**
 * @param {number} value
 * @param {number} decimals
 */
export const roundToDecimals = (value, decimals) => {
  const safeDecimals = clampDecimals(decimals);
  const factor = Math.pow(10, safeDecimals);
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
};

/**
 * @param {number} step
 */
export const getStepDecimals = (step) => {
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
};

/**
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 */
export const getLengthStep = (unit) => {
  switch(unit) {
    case 'mm':
      return 1;
    case 'cm':
      return 0.1;
    case 'm':
      return 0.01;
    case 'in':
      return 0.1;
    case 'ft':
      return 0.01;
    case 'yd':
      return 0.01;
    default:
      return 0.01;
  }
};

/**
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 */
export const getVolumeDecimals = (unit) =>
  clampDecimals(Math.max(1, getStepDecimals(getLengthStep(unit)) * 3));

/**
 * @param {number} value
 */
export const formatMassValue = (value, decimals = 4) =>
  Number.isFinite(value) ? roundToDecimals(value, decimals).toString() : '-';

/**
 * @param {number} value
 * @param {number} count
 */
export const clampIndex = (value, count) => Math.min(Math.max(value, 1), count);

/**
 * @template T
 * @param {{ sections: T[] } | null} stateRef
 * @param {number} value
 */
export const clampIndexForState = (stateRef, value) => {
  if(!stateRef) {
    return value;
  }
  return clampIndex(value, stateRef.sections.length);
};

/**
 * @template T
 * @param {{ activeIndex: number; sections: T[] }} stateRef
 * @returns {T}
 */
export const getActiveItem = (stateRef) => {
  const index = Math.min(Math.max(stateRef.activeIndex, 0), stateRef.sections.length - 1);
  stateRef.activeIndex = index;
  return stateRef.sections[index];
};

/**
 * @param {XSecState} xsecState
 */
export const getXSecBoxIndex = (xsecState) => {
  if(xsecState.sections.length < 2) {
    return null;
  }
  return Math.min(xsecState.activeIndex, xsecState.sections.length - 2);
};

/**
 * @param {SymmetryParams | null} [symmetry]
 */
export const getSymmetryCopies = (symmetry) => {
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
};

/**
 * @param {EventTarget | null} target
 */
export const isEditableTarget = (target) => {
  if(!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if(tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }
  return Boolean(target.isContentEditable);
};

/**
 * @param {number} value
 */
const toHexByte = (value) => {
  const hex = Math.round(clamp01(value) * 255)
    .toString(16)
    .padStart(2, '0');
  return hex;
};

/**
 * @param {string | null | undefined} value
 */
export const normalizeHex = (value, fallback = '#4f9dff') => {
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
};

/**
 * @param {ColorRgb} color
 */
export const rgbToHex = (color) => `#${toHexByte(color.r)}${toHexByte(color.g)}${toHexByte(color.b)}`;

/**
 * @param {string} value
 * @returns {ColorRgb | null}
 */
export const hexToRgb = (value) => {
  const hex = normalizeHex(value, '');
  if(!hex) {
    return null;
  }
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return { r, g, b };
};

/**
 * @param {HTMLInputElement | null} input
 * @param {(value: number) => void} onCommit
 */
export const bindNumberInputCommit = (input, onCommit) => {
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
    const value = parseNumber(input.value);
    if(value !== null) {
      lastValue = value;
    }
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
};

/**
 * @typedef {string | HTMLInputElement | null} InputTarget
 */
/**
 * @typedef {string | HTMLElement | null} OutputTarget
 */

/**
 * @param {InputTarget} target
 */
const resolveInputTarget = (target) => {
  if(!target) {
    return null;
  }
  return typeof target === 'string' ? (document.getElementById(target)) : target;
};

/**
 * @param {InputTarget} target
 * @param {string | number | boolean} value
 * @param {{ emptyWhenNotFinite?: boolean }} [options]
 */
export const setInputValue = (
  target,
  value,
  options
) => {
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
};

/**
 * @param {OutputTarget} target
 * @param {string} value
 */
export const setOutputValue = (target, value) => {
  const el = typeof target === 'string' ? document.getElementById(target) : target;
  if(el) {
    el.textContent = value;
  }
};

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
 * @param {string | null | undefined} value
 */
const parseNumberAttr = (value) => {
  if(!value) {
    return null;
  }
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * @param {HTMLElement | null} el
 * @param {string} className
 */
const hasAutoRangeClass = (el, className) => {
  if(!el) {
    return false;
  }
  if(el.classList.contains(className)) {
    return true;
  }
  return Boolean(el.closest?.(`.${className}`));
};

/**
 * @param {HTMLInputElement | null} rangeEl
 * @param {HTMLInputElement | null} inputEl
 */
const isAutoRangeEnabled = (rangeEl, inputEl) => {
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
};

/**
 * @param {HTMLInputElement} rangeEl
 * @param {HTMLInputElement | null} inputEl
 * @param {number} baseMin
 * @param {number} baseMax
 * @returns {AutoRangeMode}
 */
const resolveAutoRangeMode = (
  rangeEl,
  inputEl,
  baseMin,
  baseMax
) => {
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
};

/**
 * @param {HTMLInputElement} rangeEl
 * @param {HTMLInputElement | null} inputEl
 */
const resolveAutoRangeBase = (rangeEl, inputEl) => {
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
};

/**
 * @param {HTMLInputElement} rangeEl
 * @param {HTMLInputElement | null} inputEl
 */
const resolveAutoRangeStep = (rangeEl, inputEl) => {
  const stepAttr = rangeEl.step && rangeEl.step !== 'any' ? rangeEl.step : inputEl?.step;
  const step = parseNumberAttr(stepAttr ?? null);
  return step && step > 0 ? step : 0;
};

/**
 * @param {HTMLInputElement} rangeEl
 * @param {HTMLInputElement | null} inputEl
 * @param {boolean} [isInt]
 */
const resolveStepperStep = (rangeEl, inputEl, isInt) => {
  const step = resolveAutoRangeStep(rangeEl, inputEl);
  if(step > 0) {
    return step;
  }
  return isInt ? 1 : 0.1;
};

/**
 * @param {number} value
 */
const niceCeil = (value) => {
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
};

/**
 * @param {HTMLInputElement | null} rangeEl
 * @param {HTMLInputElement | null} inputEl
 * @param {number} value
 * @param {AutoRangeSource} source
 */
const applyAutoRange = (
  rangeEl,
  inputEl,
  value,
  source
) => {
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
};

/**
 * @param {number} direction
 * @param {string} label
 */
const createStepperButton = (direction, label) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'geom-button slider-stepper-button';
  button.dataset.step = direction.toString();
  button.setAttribute('aria-label', label);
  return button;
};

/**
 * @param {HTMLInputElement} rangeEl
 * @param {HTMLInputElement} inputEl
 * @param {(value: number, source: AutoRangeSource) => void} applyValue
 * @param {boolean} [isInt]
 */
const bindStepperButtons = (
  rangeEl,
  inputEl,
  applyValue,
  isInt
) => {
  const container = rangeEl.closest('.slider-controls') ?? inputEl.closest('.slider-controls');
  if(!container) {
    return;
  }
  let buttons = Array.from(container.querySelectorAll('.slider-stepper-button'));
  if(!buttons.length) {
    const decButton = createStepperButton(-1, 'Decrease');
    const incButton = createStepperButton(1, 'Increase');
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
};

/**
 * Keeps free-form dimensions exact in the number field. The slider step is
 * only an editing increment. Reduce it for small parts and restore it when
 * switching back to larger geometry.
 * @param {HTMLInputElement | null} rangeEl
 * @param {HTMLInputElement | null} inputEl
 * @param {number} value Committed value in the control's units.
 */
const displayRangeValue = (rangeEl, inputEl, value) => {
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
};

/**
 * @param {InputTarget} range
 * @param {InputTarget} input
 * @param {number} value
 * @param {{ emptyWhenNotFinite?: boolean }} [options]
 */
export const setRangePairValue = (
  range,
  input,
  value,
  options
) => {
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
};

/**
 * @typedef {object} BindRangePairOptions
 * @property {boolean} [isInt]
 * @property {(value: number) => number} [clamp]
 */

/**
 * @param {InputTarget} range
 * @param {InputTarget} input
 * @param {(value: number) => void} onChange
 * @param {BindRangePairOptions} [options]
 */
export const bindRangePair = (
  range,
  input,
  onChange,
  options
) => {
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
};
