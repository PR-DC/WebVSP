/**
 * @file WebVSP number inputs module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

const getStep = (stepAttr: string) => {
  if(!stepAttr || stepAttr === 'any') {
    return 1;
  }
  const step = Number.parseFloat(stepAttr);
  if(!Number.isFinite(step) || step <= 0) {
    return 1;
  }
  return step;
};

const getStepDecimals = (stepAttr: string) => {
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
};

const clampValue = (value: number, min: number | null, max: number | null) => {
  let next = value;
  if(min !== null) {
    next = Math.max(min, next);
  }
  if(max !== null) {
    next = Math.min(max, next);
  }
  return next;
};

const snapValue = (value: number, step: number, min: number | null) => {
  if(!Number.isFinite(step) || step <= 0) {
    return value;
  }
  const base = min ?? 0;
  const steps = Math.round((value - base) / step);
  return base + steps * step;
};

const formatValue = (value: number, stepAttr: string) => {
  const decimals = getStepDecimals(stepAttr);
  if(decimals <= 0) {
    return Math.round(value).toString();
  }
  return value.toFixed(decimals);
};

const parseBound = (value: string) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const resolveLinkedRange = (input: HTMLInputElement) => {
  if(!input.id) {
    return null;
  }
  const candidate = document.getElementById(`${input.id}-range`);
  if(candidate instanceof HTMLInputElement && candidate.type === 'range') {
    return candidate;
  }
  return null;
};

const resolveBound = (primary: string, fallback?: string) => {
  const direct = parseBound(primary);
  if(direct !== null) {
    return direct;
  }
  return fallback ? parseBound(fallback) : null;
};

const resolveStepAttr = (input: HTMLInputElement, linkedRange: HTMLInputElement | null) => {
  if(input.step && input.step !== 'any') {
    return input.step;
  }
  if(linkedRange?.step) {
    return linkedRange.step;
  }
  return input.step;
};

const applyNumberLocale = (input: HTMLInputElement) => {
  if(!input.value) {
    return;
  }
  if(input.value.includes(',') && !input.value.includes('.')) {
    input.value = input.value.replace(',', '.');
  }
};

export const initNumberInputScrub = () => {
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

    const onMove = (moveEvent: PointerEvent) => {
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

    const endScrub = (upEvent: PointerEvent) => {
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
};
