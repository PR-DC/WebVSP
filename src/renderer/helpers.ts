import type { ColorRgb, HumanAnthropometricParams, SymmetryParams, XSecState } from "./types.js";

export const readBoolStorage = (key: string, fallback: boolean) => {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) {
      return fallback;
    }
    return stored === "true";
  } catch {
    return fallback;
  }
};

export const writeBoolStorage = (key: string, value: boolean) => {
  try {
    localStorage.setItem(key, value ? "true" : "false");
  } catch {}
};

export const clampRange = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const clamp01 = (value: number) => clampRange(value, 0, 1);

export const clampNonNegative = (value: number) => Math.max(0, value);

export const clampPositive = (value: number, min = 0.1) => Math.max(min, value);

export const clampRangeOr = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? clampRange(value, min, max) : fallback;

export const clampNonNegativeOr = (value: number, fallback: number) =>
  Number.isFinite(value) ? clampNonNegative(value) : fallback;

export const clampPositiveOr = (value: number, fallback: number, min = 0.1) =>
  Number.isFinite(value) ? clampPositive(value, min) : fallback;

export const clampDecimals = (value: number) => Math.min(5, Math.max(0, value));

export const roundToDecimals = (value: number, decimals: number) => {
  const safeDecimals = clampDecimals(decimals);
  const factor = Math.pow(10, safeDecimals);
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
};

export const getStepDecimals = (step: number) => {
  if (!Number.isFinite(step) || step <= 0) {
    return 0;
  }
  const text = step.toString();
  const exponentIndex = text.indexOf("e");
  if (exponentIndex >= 0) {
    const exp = Number(text.slice(exponentIndex + 1));
    if (Number.isFinite(exp) && exp < 0) {
      return clampDecimals(-exp);
    }
    return 0;
  }
  const dot = text.indexOf(".");
  if (dot < 0) {
    return 0;
  }
  return clampDecimals(text.length - dot - 1);
};

export const getLengthStep = (unit: HumanAnthropometricParams["lengthUnit"]) => {
  switch (unit) {
    case "mm":
      return 1;
    case "cm":
      return 0.1;
    case "m":
      return 0.01;
    case "in":
      return 0.1;
    case "ft":
      return 0.01;
    case "yd":
      return 0.01;
    default:
      return 0.01;
  }
};

export const getVolumeDecimals = (unit: HumanAnthropometricParams["lengthUnit"]) =>
  clampDecimals(Math.max(1, getStepDecimals(getLengthStep(unit)) * 3));

export const formatMassValue = (value: number, decimals = 4) =>
  Number.isFinite(value) ? roundToDecimals(value, decimals).toString() : "-";

export const clampIndex = (value: number, count: number) =>
  Math.min(Math.max(value, 1), count);

export const clampIndexForState = <T>(
  stateRef: { sections: T[] } | null,
  value: number
) => {
  if (!stateRef) {
    return value;
  }
  return clampIndex(value, stateRef.sections.length);
};

export const getActiveItem = <T>(stateRef: { activeIndex: number; sections: T[] }): T => {
  const index = Math.min(Math.max(stateRef.activeIndex, 0), stateRef.sections.length - 1);
  stateRef.activeIndex = index;
  return stateRef.sections[index];
};

export const getXSecBoxIndex = (xsecState: XSecState) => {
  if (xsecState.sections.length < 2) {
    return null;
  }
  return Math.min(xsecState.activeIndex, xsecState.sections.length - 2);
};

export const getSymmetryCopies = (symmetry?: SymmetryParams | null) => {
  if (!symmetry) {
    return 1;
  }
  let copies = 1;
  if (symmetry.planarXY) {
    copies *= 2;
  }
  if (symmetry.planarXZ) {
    copies *= 2;
  }
  if (symmetry.planarYZ) {
    copies *= 2;
  }
  if (symmetry.axialAxis && symmetry.axialAxis !== "none") {
    const axialCount = Number.isFinite(symmetry.axialCount)
      ? Math.max(1, Math.round(symmetry.axialCount))
      : 1;
    copies *= axialCount;
  }
  return copies;
};

export const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") {
    return true;
  }
  return Boolean(target.isContentEditable);
};

const toHexByte = (value: number) => {
  const hex = Math.round(clamp01(value) * 255)
    .toString(16)
    .padStart(2, "0");
  return hex;
};

export const normalizeHex = (value: string | null | undefined, fallback = "#4f9dff") => {
  if (!value) {
    return fallback;
  }
  let hex = value.trim().toLowerCase();
  if (!hex) {
    return fallback;
  }
  if (!hex.startsWith("#")) {
    hex = `#${hex}`;
  }
  if (hex.length === 4) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  } else if (hex.length === 9) {
    hex = hex.slice(0, 7);
  }
  if (!/^#[0-9a-f]{6}$/.test(hex)) {
    return fallback;
  }
  return hex;
};

export const rgbToHex = (color: ColorRgb) =>
  `#${toHexByte(color.r)}${toHexByte(color.g)}${toHexByte(color.b)}`;

export const hexToRgb = (value: string): ColorRgb | null => {
  const hex = normalizeHex(value, "");
  if (!hex) {
    return null;
  }
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return { r, g, b };
};

export const bindNumberInputCommit = (
  input: HTMLInputElement | null,
  onCommit: (value: number) => void
) => {
  if (!input) {
    return;
  }

  const normalize = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      return "";
    }
    if (trimmed.includes(",") && !trimmed.includes(".")) {
      return trimmed.replace(",", ".");
    }
    return trimmed;
  };

  const parseNumber = (value: string) => {
    const normalized = normalize(value);
    if (!normalized) {
      return null;
    }
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const resolveLinkedRange = () => {
    if (!input.id) {
      return null;
    }
    const candidate = document.getElementById(`${input.id}-range`);
    if (candidate instanceof HTMLInputElement && candidate.type === "range") {
      return candidate;
    }
    return null;
  };

  const resolveStep = (linkedRange: HTMLInputElement | null) => {
    const stepAttr =
      input.step && input.step !== "any" ? input.step : linkedRange?.step;
    const parsed = parseNumberAttr(stepAttr ?? null);
    if (parsed && parsed > 0) {
      return parsed;
    }
    return 1;
  };

  const resolveBound = (primary: string, fallback?: string) => {
    const direct = parseNumberAttr(primary);
    if (direct !== null) {
      return direct;
    }
    return fallback ? parseNumberAttr(fallback) : null;
  };

  const linkedRange = resolveLinkedRange();

  let lastValue: number | null = parseNumber(input.value);

  const commit = () => {
    const value = parseNumber(input.value);
    if (value === null || Object.is(value, lastValue)) {
      return;
    }
    lastValue = value;
    onCommit(value);
  };

  const stepBy = (direction: number) => {
    const step = resolveStep(linkedRange);
    const min = resolveBound(input.min, linkedRange?.min);
    const max = resolveBound(input.max, linkedRange?.max);
    const currentValue = parseNumber(input.value);
    const baseValue = currentValue ?? min ?? 0;
    let nextValue = baseValue + direction * step;
    const shouldClamp = !linkedRange || !isAutoRangeEnabled(linkedRange, input);
    if (shouldClamp) {
      if (min !== null) {
        nextValue = Math.max(min, nextValue);
      }
      if (max !== null) {
        nextValue = Math.min(max, nextValue);
      }
    }
    const decimals = getStepDecimals(step);
    nextValue = roundToDecimals(nextValue, decimals);
    input.value = nextValue.toString();
    commit();
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };

  input.addEventListener("input", () => {
    if (input.classList.contains("scrubbing")) {
      commit();
    }
  });
  input.addEventListener("focus", () => {
    const value = parseNumber(input.value);
    if (value !== null) {
      lastValue = value;
    }
  });
  input.addEventListener("blur", commit);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) {
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    if (input.type !== "number" || input.disabled || input.readOnly) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    stepBy(event.key === "ArrowUp" ? 1 : -1);
  });
};

type InputTarget = string | HTMLInputElement | null;
type OutputTarget = string | HTMLElement | null;

const resolveInputTarget = (target: InputTarget) => {
  if (!target) {
    return null;
  }
  return typeof target === "string"
    ? (document.getElementById(target) as HTMLInputElement | null)
    : target;
};

export const setInputValue = (
  target: InputTarget,
  value: string | number | boolean,
  options?: { emptyWhenNotFinite?: boolean }
) => {
  const input = resolveInputTarget(target);
  if (!input) {
    return;
  }
  if (input.type === "checkbox" || input.type === "radio") {
    if (typeof value === "boolean") {
      input.checked = value;
    } else if (typeof value === "number") {
      input.checked = value !== 0;
    } else {
      input.checked = value === "true";
    }
    return;
  }
  if (typeof value === "number") {
    if (options?.emptyWhenNotFinite && !Number.isFinite(value)) {
      input.value = "";
      return;
    }
    input.value = value.toString();
    return;
  }
  input.value = value.toString();
};

export const setOutputValue = (target: OutputTarget, value: string) => {
  const el = typeof target === "string" ? document.getElementById(target) : target;
  if (el) {
    el.textContent = value;
  }
};

type AutoRangeMode = "symmetric" | "min";
type AutoRangeSource = "range" | "input" | "set";

const AUTO_RANGE_CLASS = "auto-range";
const AUTO_RANGE_SYM_CLASS = "auto-range-symmetric";
const AUTO_RANGE_MIN_CLASS = "auto-range-min";

const parseNumberAttr = (value: string | null | undefined) => {
  if (!value) {
    return null;
  }
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const hasAutoRangeClass = (el: HTMLElement | null, className: string) => {
  if (!el) {
    return false;
  }
  if (el.classList.contains(className)) {
    return true;
  }
  return Boolean(el.closest?.(`.${className}`));
};

const isAutoRangeEnabled = (
  rangeEl: HTMLInputElement | null,
  inputEl: HTMLInputElement | null
) => {
  const candidates = [rangeEl, inputEl].filter(Boolean) as HTMLInputElement[];
  if (!candidates.length) {
    return false;
  }
  return candidates.some(
    (el) =>
      hasAutoRangeClass(el, AUTO_RANGE_CLASS) ||
      hasAutoRangeClass(el, AUTO_RANGE_SYM_CLASS) ||
      hasAutoRangeClass(el, AUTO_RANGE_MIN_CLASS)
  );
};

const resolveAutoRangeMode = (
  rangeEl: HTMLInputElement,
  inputEl: HTMLInputElement | null,
  baseMin: number,
  baseMax: number
): AutoRangeMode => {
  if (
    hasAutoRangeClass(rangeEl, AUTO_RANGE_SYM_CLASS) ||
    hasAutoRangeClass(inputEl, AUTO_RANGE_SYM_CLASS)
  ) {
    return "symmetric";
  }
  if (
    hasAutoRangeClass(rangeEl, AUTO_RANGE_MIN_CLASS) ||
    hasAutoRangeClass(inputEl, AUTO_RANGE_MIN_CLASS)
  ) {
    return "min";
  }
  if (baseMin < 0 && baseMax > 0) {
    return "symmetric";
  }
  return "min";
};

const resolveAutoRangeBase = (
  rangeEl: HTMLInputElement,
  inputEl: HTMLInputElement | null
) => {
  const storedMin = parseNumberAttr(rangeEl.dataset.autoRangeBaseMin);
  const storedMax = parseNumberAttr(rangeEl.dataset.autoRangeBaseMax);
  if (storedMin !== null && storedMax !== null) {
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

const resolveAutoRangeStep = (
  rangeEl: HTMLInputElement,
  inputEl: HTMLInputElement | null
) => {
  const stepAttr = rangeEl.step && rangeEl.step !== "any" ? rangeEl.step : inputEl?.step;
  const step = parseNumberAttr(stepAttr ?? null);
  return step && step > 0 ? step : 0;
};

const resolveStepperStep = (
  rangeEl: HTMLInputElement,
  inputEl: HTMLInputElement | null,
  isInt?: boolean
) => {
  const step = resolveAutoRangeStep(rangeEl, inputEl);
  if (step > 0) {
    return step;
  }
  return isInt ? 1 : 0.1;
};

const niceCeil = (value: number) => {
  const abs = Math.abs(value);
  if (!Number.isFinite(abs) || abs <= 0) {
    return 0;
  }
  const exp = Math.floor(Math.log10(abs));
  const pow = Math.pow(10, exp);
  const scaled = abs / pow;
  let nice = 1;
  if (scaled > 1) {
    nice = 2;
  }
  if (scaled > 2) {
    nice = 5;
  }
  if (scaled > 5) {
    nice = 10;
  }
  return nice * pow;
};

const applyAutoRange = (
  rangeEl: HTMLInputElement | null,
  inputEl: HTMLInputElement | null,
  value: number,
  source: AutoRangeSource
) => {
  if (!rangeEl || !isAutoRangeEnabled(rangeEl, inputEl)) {
    return;
  }
  if (!Number.isFinite(value)) {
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

  if (source === "range") {
    if (mode === "symmetric") {
      if (value < currentMax - edgeTol && value > currentMin + edgeTol) {
        return;
      }
      const baseAbs = Math.max(Math.abs(baseMin), Math.abs(baseMax));
      const limit = Math.max(baseAbs, niceCeil(Math.abs(value) * 1.0001));
      nextMin = -limit;
      nextMax = limit;
    } else {
      if (value < currentMax - edgeTol) {
        return;
      }
      const limit = Math.max(baseMax, niceCeil(value * 1.0001));
      nextMin = baseMin;
      nextMax = limit;
    }
  } else {
    if (mode === "symmetric") {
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

  if (nextMin === currentMin && nextMax === currentMax) {
    return;
  }
  rangeEl.min = nextMin.toString();
  rangeEl.max = nextMax.toString();
  if (inputEl) {
    inputEl.min = rangeEl.min;
    inputEl.max = rangeEl.max;
  }
};

const createStepperButton = (direction: number, label: string) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "geom-button slider-stepper-button";
  button.dataset.step = direction.toString();
  button.setAttribute("aria-label", label);
  return button;
};

const bindStepperButtons = (
  rangeEl: HTMLInputElement,
  inputEl: HTMLInputElement,
  applyValue: (value: number, source: AutoRangeSource) => void,
  isInt?: boolean
) => {
  const container =
    rangeEl.closest(".slider-controls") ?? inputEl.closest(".slider-controls");
  if (!container) {
    return;
  }
  let buttons = Array.from(
    container.querySelectorAll<HTMLButtonElement>(".slider-stepper-button")
  );
  if (!buttons.length) {
    const decButton = createStepperButton(-1, "Decrease");
    const incButton = createStepperButton(1, "Increase");
    rangeEl.insertAdjacentElement("beforebegin", decButton);
    rangeEl.insertAdjacentElement("afterend", incButton);
    buttons = [decButton, incButton];
  }
  if (!buttons.length) {
    return;
  }
  container.classList.add("slider-stepper");
  buttons.forEach((button) => {
    button.classList.add("geom-button", "slider-stepper-button");
    if (button.dataset.stepperBound === "true") {
      return;
    }
    button.dataset.stepperBound = "true";
    const direction = parseNumberAttr(button.dataset.step);
    if (direction === null) {
      return;
    }
    const stepOnce = () => {
      if (rangeEl.disabled || inputEl.disabled) {
        return false;
      }
      const step = resolveStepperStep(rangeEl, inputEl, isInt);
      if (!step) {
        return false;
      }
      const currentValue =
        parseNumberAttr(inputEl.value) ??
        parseNumberAttr(rangeEl.value) ??
        parseNumberAttr(rangeEl.min) ??
        0;
      applyValue(currentValue + direction * step, "input");
      return true;
    };
    let holdTimeout: number | null = null;
    let holdInterval: number | null = null;
    const clearHold = () => {
      if (holdTimeout !== null) {
        window.clearTimeout(holdTimeout);
        holdTimeout = null;
      }
      if (holdInterval !== null) {
        window.clearInterval(holdInterval);
        holdInterval = null;
      }
    };
    const startHold = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      if (!stepOnce()) {
        return;
      }
      clearHold();
      holdTimeout = window.setTimeout(() => {
        holdInterval = window.setInterval(() => {
          if (!stepOnce()) {
            clearHold();
          }
        }, 60);
      }, 320);
      button.setPointerCapture?.(event.pointerId);
    };
    const stopHold = () => {
      clearHold();
    };
    button.addEventListener("pointerdown", startHold);
    button.addEventListener("pointerup", stopHold);
    button.addEventListener("pointerleave", stopHold);
    button.addEventListener("pointercancel", stopHold);
    button.addEventListener("lostpointercapture", stopHold);
    button.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        stepOnce();
      }
    });
  });
};

export const setRangePairValue = (
  range: InputTarget,
  input: InputTarget,
  value: number,
  options?: { emptyWhenNotFinite?: boolean }
) => {
  const rangeEl = resolveInputTarget(range);
  const inputEl = resolveInputTarget(input);
  if (!rangeEl && !inputEl) {
    return;
  }
  if (rangeEl) {
    applyAutoRange(rangeEl, inputEl, value, "set");
  }
  if (options?.emptyWhenNotFinite && !Number.isFinite(value)) {
    if (rangeEl) {
      rangeEl.value = "";
    }
    if (inputEl) {
      inputEl.value = "";
    }
    return;
  }
  const text = value.toString();
  if (rangeEl) {
    rangeEl.value = text;
  }
  if (inputEl) {
    inputEl.value = text;
  }
};

export type BindRangePairOptions = {
  isInt?: boolean;
  clamp?: (value: number) => number;
};

export const bindRangePair = (
  range: InputTarget,
  input: InputTarget,
  onChange: (value: number) => void,
  options?: BindRangePairOptions
) => {
  const rangeEl = resolveInputTarget(range);
  const inputEl = resolveInputTarget(input);
  if (!rangeEl || !inputEl) {
    return;
  }
  let isRangePointerDown = false;
  let pendingAutoRange: number | null = null;
  const flushAutoRange = () => {
    if (pendingAutoRange === null) {
      return;
    }
    applyAutoRange(rangeEl, inputEl, pendingAutoRange, "range");
    pendingAutoRange = null;
  };
  const autoRangeValue = (value: number, source: AutoRangeSource) => {
    if (source === "range" && isRangePointerDown) {
      pendingAutoRange = value;
      return;
    }
    pendingAutoRange = null;
    applyAutoRange(rangeEl, inputEl, value, source);
  };
  const stopRangePointer = () => {
    if (!isRangePointerDown) {
      return;
    }
    isRangePointerDown = false;
    flushAutoRange();
  };
  rangeEl.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) {
      return;
    }
    isRangePointerDown = true;
    pendingAutoRange = null;
  });
  ["pointerup", "pointercancel", "pointerleave", "lostpointercapture"].forEach((name) => {
    rangeEl.addEventListener(name, stopRangePointer);
  });
  const applyValue = (value: number, source: AutoRangeSource) => {
    if (!Number.isFinite(value)) {
      return;
    }
    let nextValue = options?.clamp ? options.clamp(value) : value;
    if (options?.isInt) {
      nextValue = Math.round(nextValue);
    }
    autoRangeValue(nextValue, source);
    onChange(nextValue);
    rangeEl.value = nextValue.toString();
    inputEl.value = nextValue.toString();
  };
  rangeEl.addEventListener("input", () => {
    applyValue(Number.parseFloat(rangeEl.value), "range");
  });
  bindNumberInputCommit(inputEl, (value) => {
    applyValue(value, "input");
  });
  bindStepperButtons(rangeEl, inputEl, applyValue, options?.isInt);
};


