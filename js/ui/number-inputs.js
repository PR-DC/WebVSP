/**
 * @file WebVSP number inputs module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 * @param {string} stepAttr
 */

/**
 * Resolves input increments and applies pointer scrubbing to numeric controls.
 */
class WEBVSP_NUMBER_INPUTS {

  /**
   * Resolves the numeric increment for a scrub gesture.
   * @param {string} stepAttr
   * @returns {number}
   */
  static getStep(stepAttr) {
    if(!stepAttr || stepAttr === 'any') {
      return 1;
    }
    const step = Number.parseFloat(stepAttr);
    if(!Number.isFinite(step) || step <= 0) {
      return 1;
    }
    return step;
  }

  /**
   * Determines the decimal precision required by an input step.
   * @param {string} stepAttr
   * @returns {number}
   */
  static getStepDecimals(stepAttr) {
    if(!stepAttr || stepAttr === 'any') {
      return 0;
    }
    const expMatch = stepAttr.match(/e-(\d+)/i);
    if(expMatch) {
      return Number.parseInt(expMatch[1], 10);
    }
    const dotIndex = stepAttr.indexOf('.');
    if(dotIndex === -1) {
      return 0;
    }
    return stepAttr.length - dotIndex - 1;
  }

  /**
   * Clamps the value.
   * @param {number} value
   * @param {number | null} min
   * @param {number | null} max
   * @returns {number}
   */
  static clampValue(value, min, max) {
    let next = value;
    if(min !== null) {
      next = Math.max(min, next);
    }
    if(max !== null) {
      next = Math.min(max, next);
    }
    return next;
  }

  /**
   * Snaps the edited number to a valid increment within its limits.
   * @param {number} value
   * @param {number} step
   * @param {number | null} min
   * @returns {number}
   */
  static snapValue(value, step, min) {
    if(!Number.isFinite(step) || step <= 0) {
      return value;
    }
    const base = min ?? 0;
    const steps = Math.round((value - base) / step);
    return base + steps * step;
  }

  /**
   * Formats the value.
   * @param {number} value
   * @param {string} stepAttr
   * @returns {string}
   */
  static formatValue(value, stepAttr) {
    const decimals = getStepDecimals(stepAttr);
    if(decimals <= 0) {
      return Math.round(value).toString();
    }
    return value.toFixed(decimals);
  }

  /**
   * Parses the bound.
   * @param {string} value
   * @returns {number | null}
   */
  static parseBound(value) {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  /**
   * Resolves the linked range.
   * @param {HTMLInputElement} input
   * @returns {HTMLInputElement | null}
   */
  static resolveLinkedRange(input) {
    if(!input.id) {
      return null;
    }
    const candidate = document.getElementById(`${input.id}-range`);
    if(candidate instanceof HTMLInputElement && candidate.type === 'range') {
      return candidate;
    }
    return null;
  }

  /**
   * Looks up the numeric limit on the input or its paired range control.
   * @param {string} primary
   * @param {string} [fallback]
   * @returns {number | null}
   */
  static resolveBound(primary, fallback) {
    const direct = parseBound(primary);
    if(direct !== null) {
      return direct;
    }
    return fallback ? parseBound(fallback) : null;
  }

  /**
   * Reads the numeric increment from the input step attribute.
   * @param {HTMLInputElement} input
   * @param {HTMLInputElement | null} linkedRange
   * @returns {string}
   */
  static resolveStepAttr(input, linkedRange) {
    if(input.step && input.step !== 'any') {
      return input.step;
    }
    if(linkedRange?.step) {
      return linkedRange.step;
    }
    return input.step;
  }

  /**
   * Applies the number locale.
   * @param {HTMLInputElement} input
   * @returns {void}
   */
  static applyNumberLocale(input) {
    if(!input.value) {
      return;
    }
    if(input.value.includes(',') && !input.value.includes('.')) {
      input.value = input.value.replace(',', '.');
    }
  }

  /**
   * Enables pointer dragging on numeric inputs and commits the final value.
   * @returns {void}
   */
  static initNumberInputScrub() {
    document.addEventListener('pointerdown', (event) => {
      if(event.button !== 0) {
        return;
      }
      const target = event.target;
      if(!(target instanceof HTMLInputElement)) {
        return;
      }
      if(target.type !== 'number') {
        return;
      }
      if(target.disabled || target.readOnly) {
        return;
      }
      if(event.pointerType === 'touch') {
        return;
      }

      applyNumberLocale(target);
      const startX = event.clientX;
      const linkedRange = resolveLinkedRange(target);
      const stepAttr = resolveStepAttr(target, linkedRange);
      const step = getStep(stepAttr);
      const min = resolveBound(target.min, linkedRange?.min);
      const max = resolveBound(target.max, linkedRange?.max);
      const startValue = Number.parseFloat(target.value);
      const baseValue = Number.isFinite(startValue) ? startValue : (min ?? 0);
      let lastValue = baseValue;
      let scrubbing = false;

      /**
       * @param {PointerEvent} moveEvent
       */
      const onMove = (moveEvent) => {
        if(moveEvent.pointerId !== event.pointerId) {
          return;
        }
        const dx = moveEvent.clientX - startX;
        if(!scrubbing && Math.abs(dx) < 4) {
          return;
        }
        if(!scrubbing) {
          scrubbing = true;
          target.classList.add('scrubbing');
          target.setPointerCapture(event.pointerId);
          moveEvent.preventDefault();
        }
        const rawValue = baseValue + (dx / 5) * step;
        const snapped = snapValue(rawValue, step, min);
        const nextValue = clampValue(snapped, min, max);
        if(nextValue === lastValue) {
          return;
        }
        lastValue = nextValue;
        target.value = formatValue(nextValue, stepAttr);
        target.dispatchEvent(new Event('input', { bubbles: true }));
      };

      /**
       * @param {PointerEvent} upEvent
       */
      const endScrub = (upEvent) => {
        if(upEvent.pointerId !== event.pointerId) {
          return;
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', endScrub);
        window.removeEventListener('pointercancel', endScrub);
        if(scrubbing) {
          target.classList.remove('scrubbing');
          try {
            target.releasePointerCapture(event.pointerId);
          } catch {}
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endScrub);
      window.addEventListener('pointercancel', endScrub);
    });
  }
}

const {
  getStep,
  getStepDecimals,
  clampValue,
  snapValue,
  formatValue,
  parseBound,
  resolveLinkedRange,
  resolveBound,
  resolveStepAttr,
  applyNumberLocale
} = WEBVSP_NUMBER_INPUTS;

export const { initNumberInputScrub } = WEBVSP_NUMBER_INPUTS;
