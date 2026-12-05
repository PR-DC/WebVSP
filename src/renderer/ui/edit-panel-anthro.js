/**
 * @file WebVSP edit panel anthro module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */
/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */
/** @typedef {import('../types.js').HumanAnthropometricParams} HumanAnthropometricParams */
import {
  bindRangePair,
  clampRange,
  getLengthStep,
  getStepDecimals,
  getVolumeDecimals,
  roundToDecimals,
  setRangePairValue
} from '../helpers.js';

/**
 * @param {string} rangeId
 * @param {string} inputId
 * @param {number} value
 * @param {number} decimals
 */
const setPairValueRounded = (rangeId, inputId, value, decimals) => {
  const rounded = Number.isFinite(value) ? roundToDecimals(value, decimals) : value;
  if(!Number.isFinite(rounded)) {
    return;
  }
  setRangePairValue(rangeId, inputId, rounded);
};

/**
 * @type {Record<HumanAnthropometricParams['lengthUnit'], number>}
 */
const lengthUnitToMm = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
  yd: 914.4
};

/**
 * @type {Record<HumanAnthropometricParams['massUnit'], number>}
 */
const massUnitToKg = {
  g: 0.001,
  kg: 1,
  tonne: 1000,
  lbm: 0.4535923699997481,
  slug: 14.593902999991704,
  lbfsec2in: 175.126835
};

/**
 * @param {number} value
 * @param {HumanAnthropometricParams['lengthUnit']} from
 * @param {HumanAnthropometricParams['lengthUnit']} to
 */
const convertLength = (
  value,
  from,
  to
) => value * (lengthUnitToMm[from] / lengthUnitToMm[to]);

/**
 * @param {number} value
 * @param {HumanAnthropometricParams['lengthUnit']} from
 * @param {HumanAnthropometricParams['lengthUnit']} to
 */
const convertVolume = (
  value,
  from,
  to
) => value * Math.pow(lengthUnitToMm[from] / lengthUnitToMm[to], 3);

/**
 * @param {number} value
 * @param {HumanAnthropometricParams['massUnit']} from
 * @param {HumanAnthropometricParams['massUnit']} to
 */
const convertMass = (
  value,
  from,
  to
) => value * (massUnitToKg[from] / massUnitToKg[to]);

const PCT_MIN = 0.05;
const PCT_MAX = 0.95;
const BMI_MIN = 16;
const BMI_MAX = 55;
const MASS_MIN = 0;
const MASS_MAX = 1.0e6;

const ECDF_PCTS = [0.05, 0.1, 0.15, 0.25, 0.5, 0.75, 0.85, 0.9, 0.95];
const MALE_STATURE_MM = [1634, 1662, 1680, 1706, 1756, 1808, 1837, 1854, 1881];
const FEMALE_STATURE_MM = [1498, 1527, 1543, 1568, 1619, 1664, 1690, 1707, 1735];
const MALE_BMI = [20.7, 22.2, 23.0, 24.6, 27.7, 31.6, 34.0, 36.1, 39.8];
const FEMALE_BMI = [19.6, 21.0, 22.0, 23.6, 27.7, 33.2, 36.5, 39.3, 43.3];

/**
 * @param {number} value
 */
const sign = (value) => (value > 0 ? 1 : value < 0 ? -1 : 0);

/**
 * @param {number[]} xs
 * @param {number[]} ys
 */
const computePchipSlopes = (xs, ys) => {
  const n = xs.length;
  const slopes = new Array(n).fill(0);
  if(n < 2) {
    return slopes;
  }
  /**
   * @type {number[]}
   */
  const h = new Array(n - 1);
  /**
   * @type {number[]}
   */
  const delta = new Array(n - 1);
  for(let i = 0; i < n - 1; i += 1) {
    h[i] = xs[i + 1] - xs[i];
    delta[i] = h[i] !== 0 ? (ys[i + 1] - ys[i]) / h[i] : 0;
  }
  if(n === 2) {
    slopes[0] = delta[0];
    slopes[1] = delta[0];
    return slopes;
  }
  /**
   * @param {number} h0
   * @param {number} h1
   * @param {number} d0
   * @param {number} d1
   */
  const endpointSlope = (h0, h1, d0, d1) => {
    let slope = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if(sign(slope) !== sign(d0)) {
      slope = 0;
    } else if(sign(d0) !== sign(d1) && Math.abs(slope) > Math.abs(3 * d0)) {
      slope = 3 * d0;
    }
    return slope;
  };
  slopes[0] = endpointSlope(h[0], h[1], delta[0], delta[1]);
  for(let i = 1; i < n - 1; i += 1) {
    if(delta[i - 1] === 0 || delta[i] === 0 || sign(delta[i - 1]) !== sign(delta[i])) {
      slopes[i] = 0;
      continue;
    }
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    slopes[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
  }
  slopes[n - 1] = endpointSlope(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
  return slopes;
};

/**
 * @param {number} value
 * @param {number[]} xs
 */
const findInterval = (value, xs) => {
  let low = 0;
  let high = xs.length - 1;
  while(high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if(value < xs[mid]) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return low;
};

/**
 * @param {number} value
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {number[]} slopes
 */
const evalPchip = (value, xs, ys, slopes) => {
  const n = xs.length;
  if(n === 0) {
    return 0;
  }
  if(value <= xs[0]) {
    return ys[0];
  }
  if(value >= xs[n - 1]) {
    return ys[n - 1];
  }
  const i = findInterval(value, xs);
  const h = xs[i + 1] - xs[i];
  if(h <= 0) {
    return ys[i];
  }
  const t = (value - xs[i]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * ys[i] + h10 * h * slopes[i] + h01 * ys[i + 1] + h11 * h * slopes[i + 1];
};

/**
 * @param {number} value
 * @param {number[]} xs
 * @param {number[]} ys
 * @param {number[]} slopes
 */
const invertPchip = (value, xs, ys, slopes) => {
  const n = xs.length;
  if(n === 0) {
    return 0;
  }
  if(value <= ys[0]) {
    return xs[0];
  }
  if(value >= ys[n - 1]) {
    return xs[n - 1];
  }
  let low = xs[0];
  let high = xs[n - 1];
  for(let i = 0; i < 32; i += 1) {
    const mid = 0.5 * (low + high);
    const midValue = evalPchip(mid, xs, ys, slopes);
    if(midValue < value) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return 0.5 * (low + high);
};

/**
 * @param {number[]} xs
 * @param {number[]} ys
 */
const createPchip = (xs, ys) => {
  const slopes = computePchipSlopes(xs, ys);
  return {
    evalAt: (value) => evalPchip(value, xs, ys, slopes),
    invert: (value) => invertPchip(value, xs, ys, slopes)
  };
};

const MALE_STATURE_CURVE = createPchip(ECDF_PCTS, MALE_STATURE_MM);
const FEMALE_STATURE_CURVE = createPchip(ECDF_PCTS, FEMALE_STATURE_MM);
const MALE_BMI_CURVE = createPchip(ECDF_PCTS, MALE_BMI);
const FEMALE_BMI_CURVE = createPchip(ECDF_PCTS, FEMALE_BMI);

/**
 * @param {number} value
 */
const clampPct = (value) => clampRange(value, PCT_MIN, PCT_MAX);
/**
 * @param {number} value
 */
const clampBmi = (value) => clampRange(value, BMI_MIN, BMI_MAX);
/**
 * @param {number} value
 */
const clampMass = (value) => clampRange(value, MASS_MIN, MASS_MAX);

/**
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 * @param {HumanAnthropometricParams['gender']} gender
 */
const getStatureBounds = (
  unit,
  gender
) => {
  const values = gender === 'female' ? FEMALE_STATURE_MM : MALE_STATURE_MM;
  return {
    min: convertLength(values[0], 'mm', unit),
    max: convertLength(values[values.length - 1], 'mm', unit)
  };
};

/**
 * @param {HumanAnthropometricParams['gender']} gender
 * @param {number} pct
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 */
const getStatureFromPct = (
  gender,
  pct,
  unit
) => {
  const curve = gender === 'female' ? FEMALE_STATURE_CURVE : MALE_STATURE_CURVE;
  const mm = curve.evalAt(clampPct(pct));
  return convertLength(mm, 'mm', unit);
};

/**
 * @param {HumanAnthropometricParams['gender']} gender
 * @param {number} stature
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 */
const getStaturePctFromStature = (
  gender,
  stature,
  unit
) => {
  const curve = gender === 'female' ? FEMALE_STATURE_CURVE : MALE_STATURE_CURVE;
  const mm = convertLength(stature, unit, 'mm');
  return clampPct(curve.invert(mm));
};

/**
 * @param {HumanAnthropometricParams['gender']} gender
 * @param {number} pct
 */
const getBmiFromPct = (gender, pct) => {
  const curve = gender === 'female' ? FEMALE_BMI_CURVE : MALE_BMI_CURVE;
  return clampBmi(curve.evalAt(clampPct(pct)));
};

/**
 * @param {HumanAnthropometricParams['gender']} gender
 * @param {number} bmi
 */
const getBmiPctFromBmi = (gender, bmi) => {
  const curve = gender === 'female' ? FEMALE_BMI_CURVE : MALE_BMI_CURVE;
  return clampPct(curve.invert(clampBmi(bmi)));
};

/**
 * @param {number} bmi
 * @param {number} stature
 * @param {HumanAnthropometricParams['lengthUnit']} lengthUnit
 * @param {HumanAnthropometricParams['massUnit']} massUnit
 */
const computeMassFromBmi = (
  bmi,
  stature,
  lengthUnit,
  massUnit
) => {
  const statureM = convertLength(stature, lengthUnit, 'm');
  if(!Number.isFinite(statureM) || statureM <= 0 || !Number.isFinite(bmi)) {
    return 0;
  }
  const massKg = bmi * statureM * statureM;
  return convertMass(massKg, 'kg', massUnit);
};

/**
 * @param {number} mass
 * @param {HumanAnthropometricParams['massUnit']} massUnit
 * @param {number} stature
 * @param {HumanAnthropometricParams['lengthUnit']} lengthUnit
 */
const computeBmiFromMass = (
  mass,
  massUnit,
  stature,
  lengthUnit
) => {
  const statureM = convertLength(stature, lengthUnit, 'm');
  if(!Number.isFinite(statureM) || statureM <= 0 || !Number.isFinite(mass)) {
    return 0;
  }
  const massKg = convertMass(mass, massUnit, 'kg');
  return massKg / (statureM * statureM);
};

/**
 * @param {HumanAnthropometricParams['lengthUnit']} unit
 */
const getStatureDecimals = (unit) => getStepDecimals(getLengthStep(unit));

/**
 * @param {AppState} state
 * @param {Geometry} geometry
 */
export const createEditPanelAnthro = (state, geometry) => {
  const lengthUnit = document.getElementById('anthro-length-unit');
  const massUnit = document.getElementById('anthro-mass-unit');
  const gender = document.getElementById('anthro-gender');
  const autoDensity = document.getElementById('anthro-auto-density');
  const showSkeleton = document.getElementById('anthro-show-skel');
  const volumeOutput = document.getElementById('anthro-volume');
  const statureRange = document.getElementById('anthro-stature-range');
  const statureInput = document.getElementById('anthro-stature');
  const massRange = document.getElementById('anthro-mass-range');
  const massInput = document.getElementById('anthro-mass');

  let statureMin = 0;
  let statureMax = 0;
  let massStep = 1;

  /**
   * @param {HumanAnthropometricParams['lengthUnit']} unit
   * @param {HumanAnthropometricParams['gender']} nextGender
   */
  const updateStatureBounds = (
    unit,
    nextGender
  ) => {
    const bounds = getStatureBounds(unit, nextGender);
    const step = getLengthStep(unit);
    statureMin = bounds.min;
    statureMax = bounds.max;
    if(statureRange) {
      statureRange.min = bounds.min.toString();
      statureRange.max = bounds.max.toString();
      statureRange.step = step.toString();
    }
    if(statureInput) {
      statureInput.min = bounds.min.toString();
      statureInput.max = bounds.max.toString();
      statureInput.step = step.toString();
    }
  };

  /**
   * @param {HumanAnthropometricParams} params
   */
  const updateVolumeOutput = (params) => {
    if(volumeOutput) {
      volumeOutput.value = Number.isFinite(params.volume)
        ? roundToDecimals(params.volume, getVolumeDecimals(params.lengthUnit)).toString()
        : '-';
    }
  };

  /**
   * @param {number} value
   */
  const normalizeStep = (value) => {
    if(!Number.isFinite(value) || value <= 0) {
      return 1;
    }
    const exp = Math.floor(Math.log10(value));
    const base = value / Math.pow(10, exp);
    let factor = 1;
    if(base <= 1) {
      factor = 1;
    } else if(base <= 2) {
      factor = 2;
    } else if(base <= 5) {
      factor = 5;
    } else {
      factor = 10;
    }
    return factor * Math.pow(10, exp);
  };

  /**
   * @param {HumanAnthropometricParams} params
   */
  const updateMassBounds = (params) => {
    if(!massRange && !massInput) {
      return;
    }
    const minMass = computeMassFromBmi(BMI_MIN, params.stature, params.lengthUnit, params.massUnit);
    const maxMass = computeMassFromBmi(BMI_MAX, params.stature, params.lengthUnit, params.massUnit);
    const validMin = Number.isFinite(minMass) ? minMass : MASS_MIN;
    const validMax = Number.isFinite(maxMass) ? maxMass : MASS_MAX;
    const min = Math.min(validMin, validMax);
    const max = Math.max(validMin, validMax);
    const span = max - min;
    const step = normalizeStep(span > 0 ? span / 200 : 1);
    massStep = step;
    if(massRange) {
      massRange.min = min.toString();
      massRange.max = max.toString();
      massRange.step = step.toString();
    }
    if(massInput) {
      massInput.min = min.toString();
      massInput.max = max.toString();
      massInput.step = step.toString();
    }
  };

  /**
   * @param {HumanAnthropometricParams} params
   */
  const syncFromStatureAndBmi = (params) => {
    params.stature = clampRange(params.stature, statureMin, statureMax);
    params.staturePct = getStaturePctFromStature(params.gender, params.stature, params.lengthUnit);
    params.bmi = clampBmi(params.bmi);
    params.bmiPct = getBmiPctFromBmi(params.gender, params.bmi);
    params.mass = clampMass(computeMassFromBmi(params.bmi, params.stature, params.lengthUnit, params.massUnit));
  };

  /**
   * @param {HumanAnthropometricParams} params
   */
  const refreshAnthroInputs = (params) => {
    if(lengthUnit) {
      lengthUnit.value = params.lengthUnit;
    }
    if(massUnit) {
      massUnit.value = params.massUnit;
    }
    if(gender) {
      gender.value = params.gender;
    }
    updateStatureBounds(params.lengthUnit, params.gender);
    updateMassBounds(params);
    setPairValueRounded(
      'anthro-stature-range',
      'anthro-stature',
      params.stature,
      getStatureDecimals(params.lengthUnit)
    );
    setPairValueRounded('anthro-stature-pct-range', 'anthro-stature-pct', params.staturePct, 2);
    setPairValueRounded('anthro-bmi-range', 'anthro-bmi', params.bmi, 1);
    setPairValueRounded('anthro-bmi-pct-range', 'anthro-bmi-pct', params.bmiPct, 2);
    setPairValueRounded('anthro-mass-range', 'anthro-mass', params.mass, getStepDecimals(massStep));
    setPairValueRounded('anthro-age-range', 'anthro-age', params.age, 0);
    setPairValueRounded('anthro-sitfrac-range', 'anthro-sitfrac', params.sitFrac, 2);
    if(autoDensity) {
      autoDensity.checked = params.autoDensity;
    }
    if(showSkeleton) {
      showSkeleton.checked = params.showSkeleton;
    }
  };

  /**
   * @param {string | null} geomId
   */
  const applyAnthroInputs = (geomId) => {
    if(!geomId) {
      return;
    }
    const params = geometry.getHumanAnthropometricParams(geomId);
    if(!params) {
      return;
    }
    updateStatureBounds(params.lengthUnit, params.gender);
    syncFromStatureAndBmi(params);
    refreshAnthroInputs(params);
    updateVolumeOutput(params);
  };

  const attachAnthroHandlers = () => {
    /**
     * @param {HumanAnthropometricParams} [params]
     */
    const updateMesh = (params) => {
      if(state.activeGeometryId) {
        geometry.updateGeometryMesh(state.activeGeometryId);
        const resolved = params ?? geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(resolved) {
          updateVolumeOutput(resolved);
        }
      }
    };

    lengthUnit?.addEventListener('change', () => {
      if(!state.activeGeometryId) {
        return;
      }
      const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      const nextUnit = lengthUnit.value;
      const prevUnit = params.lengthUnit;
      if(prevUnit !== nextUnit) {
        params.stature = convertLength(params.stature, prevUnit, nextUnit);
        if(Number.isFinite(params.volume)) {
          params.volume = convertVolume(params.volume, prevUnit, nextUnit);
        }
        params.lengthUnit = nextUnit;
        updateStatureBounds(nextUnit, params.gender);
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      }
    });

    massUnit?.addEventListener('change', () => {
      if(!state.activeGeometryId) {
        return;
      }
      const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      const nextUnit = massUnit.value;
      const prevUnit = params.massUnit;
      if(prevUnit !== nextUnit) {
        params.massUnit = nextUnit;
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      }
    });

    gender?.addEventListener('change', () => {
      if(!state.activeGeometryId) {
        return;
      }
      const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      params.gender = gender.value;
      updateStatureBounds(params.lengthUnit, params.gender);
      syncFromStatureAndBmi(params);
      refreshAnthroInputs(params);
      updateMesh(params);
    });

    bindRangePair(
      'anthro-stature-range',
      'anthro-stature',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.stature = clampRange(value, statureMin, statureMax);
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      },
      { clamp: (value) => clampRange(value, statureMin, statureMax) }
    );

    bindRangePair(
      'anthro-stature-pct-range',
      'anthro-stature-pct',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.staturePct = clampPct(value);
        params.stature = getStatureFromPct(params.gender, params.staturePct, params.lengthUnit);
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      },
      { clamp: clampPct }
    );

    bindRangePair(
      'anthro-bmi-range',
      'anthro-bmi',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.bmi = clampBmi(value);
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      },
      { clamp: clampBmi }
    );

    bindRangePair(
      'anthro-bmi-pct-range',
      'anthro-bmi-pct',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.bmiPct = clampPct(value);
        params.bmi = getBmiFromPct(params.gender, params.bmiPct);
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      },
      { clamp: clampPct }
    );

    bindRangePair(
      'anthro-mass-range',
      'anthro-mass',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.mass = clampMass(value);
        params.bmi = clampBmi(computeBmiFromMass(params.mass, params.massUnit, params.stature, params.lengthUnit));
        syncFromStatureAndBmi(params);
        refreshAnthroInputs(params);
        updateMesh(params);
      },
      { clamp: clampMass }
    );

    bindRangePair(
      'anthro-age-range',
      'anthro-age',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.age = clampRange(value, 18, 80);
        updateMesh(params);
      },
      { clamp: (value) => clampRange(value, 18, 80) }
    );

    bindRangePair(
      'anthro-sitfrac-range',
      'anthro-sitfrac',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        params.sitFrac = clampRange(value, 0.4, 0.6);
        updateMesh(params);
      },
      { clamp: (value) => clampRange(value, 0.4, 0.6) }
    );

    autoDensity?.addEventListener('change', () => {
      if(!state.activeGeometryId) {
        return;
      }
      const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      params.autoDensity = autoDensity.checked;
      updateMesh(params);
    });

    showSkeleton?.addEventListener('change', () => {
      if(!state.activeGeometryId) {
        return;
      }
      const params = geometry.getHumanAnthropometricParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      params.showSkeleton = showSkeleton.checked;
      updateMesh(params);
    });
  };

  return { applyAnthroInputs, attachAnthroHandlers };
};
