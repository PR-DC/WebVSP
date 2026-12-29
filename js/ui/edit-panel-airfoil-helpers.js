/**
 * @file WebVSP edit panel airfoil helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').AirfoilType} AirfoilType */

/** @typedef {import('../types.js').SixSeriesVariant} SixSeriesVariant */
import { CST_DEFAULT_COEFFS } from '../geometry/airfoil-constants.js';
import { bindRangePair, setRangePairValue } from '../helpers.js';

export { CST_DEFAULT_COEFFS };

const SIX_SERIES_OPTION_VALUES = ['63', '64', '65', '66', '67', '63A', '64A', '65A'];

/**
 * @typedef {(typeof SIX_SERIES_OPTION_VALUES)[number]} SixSeriesOptionValue
 */
const SIX_SERIES_OPTION_SET = new Set(SIX_SERIES_OPTION_VALUES);

/**
 * @type {SixSeriesOptionValue}
 */
const DEFAULT_SIX_SERIES_OPTION = '63';

/**
 * @type {Array<{ value: SixSeriesOptionValue; label: string }>}
 */
export const SIX_SERIES_OPTIONS = [
  { value: '63', label: '63-' },
  { value: '64', label: '64-' },
  { value: '65', label: '65-' },
  { value: '66', label: '66-' },
  { value: '67', label: '67-' },
  { value: '63A', label: '63A' },
  { value: '64A', label: '64A' },
  { value: '65A', label: '65A' }
];

/**
 * Normalizes airfoil family choices and edits CST coefficients.
 */
class WEBVSP_EDIT_PANEL_AIRFOIL_HELPERS {

  /**
   * Normalizes the selected NACA six-series designation.
   * @param {string | null | undefined} value
   * @returns {SixSeriesOptionValue}
   */
  static normalizeSixSeriesOption(value) {
    const token = (value ?? DEFAULT_SIX_SERIES_OPTION).trim().toUpperCase();
    return SIX_SERIES_OPTION_SET.has(token) ? (token) : DEFAULT_SIX_SERIES_OPTION;
  }

  /**
   * Populates the airfoil family selector with supported six-series profiles.
   * @param {HTMLSelectElement} select
   * @returns {void}
   */
  static ensureSixSeriesOptions(select) {
    if(select.options.length > 0) {
      return;
    }
    SIX_SERIES_OPTIONS.forEach((item) => {
      const option = document.createElement('option');
      option.value = item.value;
      option.textContent = item.label;
      select.appendChild(option);
    });
  }

  /**
   * Resolves the six series option.
   * @param {number | null | undefined} series
   * @param {SixSeriesVariant | null | undefined} variant
   * @returns {SixSeriesOptionValue}
   */
  static resolveSixSeriesOption(
    series,
    variant
  ) {
    const suffix = variant === 'a' ? 'A' : '';
    if(Number.isFinite(series)) {
      const rounded = Math.round(series ?? 63);
      const candidate = `${rounded}${suffix}`.toUpperCase();
      if(SIX_SERIES_OPTION_SET.has(candidate)) {
        return candidate;
      }
    }
    if(variant === 'a') {
      return '63A';
    }
    return DEFAULT_SIX_SERIES_OPTION;
  }

  /**
   * Parses the six series selection.
   * @param {string | null | undefined} value
   * @returns {{ series: number; variant: SixSeriesVariant; option: SixSeriesOptionValue }}
   */
  static parseSixSeriesSelection(
    value
  ) {
    const option = normalizeSixSeriesOption(value);
    const isA = option.endsWith('A');
    const numPart = option.replace('A', '');
    const parsed = Number.parseInt(numPart, 10);
    const series = Number.isFinite(parsed) ? parsed : 63;
    return { series, variant: isA ? 'a' : 'standard', option };
  }

  /**
   * Applies the six series selection.
   * @param {HTMLSelectElement | null} select
   * @param {number | null | undefined} series
   * @param {SixSeriesVariant | null | undefined} variant
   * @returns {void}
   */
  static applySixSeriesSelection(
    select,
    series,
    variant
  ) {
    if(!select) {
      return;
    }
    ensureSixSeriesOptions(select);
    const option = resolveSixSeriesOption(series, variant);
    const hasOption = Array.from(select.options).some((opt) => opt.value === option);
    if(!hasOption) {
      const fallback = document.createElement('option');
      fallback.value = option;
      fallback.textContent = option;
      select.appendChild(fallback);
    }
    select.value = option;
  }

  /**
   * Parses a numeric value and returns null for a non-finite result.
   * @param {number | null | undefined} value
   * @returns {number | null}
   */
  static toFiniteOrNull(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  /**
   * Resolves the CST degree.
   * @param {number | null | undefined} value
   * @param {number[] | null | undefined} coeffs
   * @param {number} fallback
   * @param {number | null} peerDegree
   * @returns {number}
   */
  static resolveCstDegree(
    value,
    coeffs,
    fallback,
    peerDegree
  ) {
    const degreeValue = toFiniteOrNull(value);
    let degree = degreeValue !== null ? Math.round(degreeValue) : null;
    if(degree === null || degree < 1) {
      const len = coeffs?.length ?? 0;
      const inferred = len - 1;
      if(inferred >= 1) {
        degree = inferred;
      } else if(peerDegree !== null && peerDegree >= 1) {
        degree = peerDegree;
      } else {
        degree = fallback;
      }
    }
    return degree;
  }

  /**
   * Resizes the coefficient array to the requested polynomial degree.
   * @param {CstParams} params
   * @returns {object}
   */
  static ensureCstCoeffs(params) {
    const fallback = CST_DEFAULT_COEFFS.length - 1;
    const degreeUpper = resolveCstDegree(params.cstDegreeUpper, params.cstUpper, fallback, null);
    const degreeLower = resolveCstDegree(params.cstDegreeLower, params.cstLower, fallback, degreeUpper);
    const upperLen = Math.max(2, degreeUpper + 1);
    const lowerLen = Math.max(2, degreeLower + 1);
    const upper = Array.from({ length: upperLen }, (_, index) => {
      const existing = toFiniteOrNull(params.cstUpper?.[index]);
      if(existing !== null) {
        return existing;
      }
      return index < CST_DEFAULT_COEFFS.length ? CST_DEFAULT_COEFFS[index] : 0;
    });
    const lower = Array.from({ length: lowerLen }, (_, index) => {
      const existing = toFiniteOrNull(params.cstLower?.[index]);
      if(existing !== null) {
        return existing;
      }
      if(index < upper.length) {
        return -upper[index];
      }
      return 0;
    });
    params.cstUpper = upper;
    params.cstLower = lower;
    params.cstDegreeUpper = degreeUpper;
    params.cstDegreeLower = degreeLower;
    return { degreeUpper, degreeLower, upper, lower };
  }

  /**
   * Builds an editable input for each CST coefficient.
   * @param {{ container: HTMLElement | null; idPrefix: string; labelPrefix: string; values: number[]; onChange: (index: number, value: number) => void; }} options
   * @returns {void}
   */
  static renderCstCoeffList(options) {
    const { container, idPrefix, labelPrefix, values, onChange } = options;
    if(!container) {
      return;
    }
    container.innerHTML = '';
    values.forEach((value, index) => {
      const row = document.createElement('div');
      row.className = 'slider-row auto-range-symmetric';
      const label = document.createElement('div');
      label.className = 'slider-label';
      label.textContent = `${labelPrefix}${index}`;
      const controls = document.createElement('div');
      controls.className = 'slider-controls';
      const range = document.createElement('input');
      range.type = 'range';
      range.min = '-1';
      range.max = '1';
      range.step = '0.001';
      range.id = `${idPrefix}-${index}-range`;
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '-1';
      input.max = '1';
      input.step = '0.001';
      input.id = `${idPrefix}-${index}`;
      controls.appendChild(range);
      controls.appendChild(input);
      row.appendChild(label);
      row.appendChild(controls);
      container.appendChild(row);
      setRangePairValue(range, input, value);
      bindRangePair(range, input, (next) => onChange(index, next));
    });
  }

  /**
   * Formats the current polynomial coefficients for text editing.
   * @param {number[] | null | undefined} coeffs
   * @returns {string}
   */
  static formatCoeffList(coeffs) {
    if(!coeffs || !coeffs.length) {
      return '';
    }
    return coeffs.map((value) => value.toString()).join(', ');
  }

  /**
   * Parses the entered coefficient values for the airfoil curve.
   * @param {string} value
   * @returns {number[] | null}
   */
  static parseCoeffList(value) {
    const tokens = value
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    const coeffs = tokens.map((token) => Number.parseFloat(token)).filter((num) => Number.isFinite(num));
    return coeffs.length ? coeffs : null;
  }

  /**
   * Updates the airfoil fields visibility.
   * @param {AirfoilType} type
   * @param {AirfoilVisibilityConfig} config
   * @returns {void}
   */
  static updateAirfoilFieldsVisibility(type, config) {
    const groups = Array.from(document.querySelectorAll(config.groupSelector));
    const isSixteenSeries = type === 'sixteen_series' || type === 'one_six_series';
    const isCliType = isSixteenSeries || type === 'five_digit' || type === 'five_digit_mod' || type === 'six_series';
    const showThickness =
      type !== 'af_file' &&
      type !== 'point' &&
      type !== 'circle' &&
      type !== 'cst_airfoil' &&
      type !== 'vkt_airfoil' &&
      type !== 'general_fuse' &&
      type !== 'file_fuse' &&
      type !== 'edit_curve' &&
      type !== 'ac25_773';
    const showCamberGroup = [
      'four_series',
      'four_digit_mod',
      'five_digit',
      'five_digit_mod',
      'six_series',
      'sixteen_series',
      'one_six_series'
    ].includes(type);

    /**
     * @type {Record<string, boolean>}
     */
    const groupVisibility = {
      common: showThickness,
      four_series: showCamberGroup,
      super_ellipse: type === 'super_ellipse',
      rounded_rectangle: type === 'rounded_rectangle',
      af_file: type === 'af_file',
      thick_loc: type === 'four_digit_mod' || type === 'five_digit_mod' || type === 'wedge',
      four_digit_mod: type === 'four_digit_mod' || type === 'five_digit_mod',
      six_series: type === 'six_series',
      wedge: type === 'wedge',
      vkt_airfoil: type === 'vkt_airfoil',
      cst_airfoil: type === 'cst_airfoil',
      general_fuse: type === 'general_fuse',
      file_fuse: type === 'file_fuse',
      edit_curve: type === 'edit_curve',
      ac25_773: type === 'ac25_773'
    };

    groups.forEach((group) => {
      const groupType = group.dataset.airfoil ?? '';
      const isActive = groupVisibility[groupType] ?? groupType === type;
      group.classList.toggle('active', isActive);
    });

    const camberLabel = document.getElementById(config.camberLabelId);
    const cliLabel = document.getElementById(config.cliLabelId);
    if(camberLabel) {
      camberLabel.style.display = isCliType ? 'none' : '';
    }
    if(cliLabel) {
      cliLabel.style.display = isCliType ? '' : 'none';
    }
    const camberRange = document.getElementById(config.camberRangeId);
    const camberInput = document.getElementById(config.camberInputId);
    if(camberRange) {
      camberRange.min = '0';
      camberRange.max = isCliType ? '1' : '0.09';
      camberRange.step = isCliType ? '0.01' : '0.001';
    }
    if(camberInput) {
      camberInput.min = '0';
      camberInput.max = isCliType ? '1' : '0.09';
      camberInput.step = isCliType ? '0.01' : '0.001';
    }
    const camberLocInput = document.getElementById(config.camberLocInputId);
    const camberLocRow = camberLocInput?.closest('.slider-row');
    if(camberLocRow) {
      const showCamberLoc = ['four_series', 'four_digit_mod', 'five_digit', 'five_digit_mod'].includes(type);
      camberLocRow.style.display = showCamberLoc ? '' : 'none';
    }

    const sharpTe = document.getElementById(config.sharpTeId);
    const sharpTeRow = sharpTe?.closest('.field');
    if(sharpTeRow) {
      sharpTeRow.style.display = type === 'six_series' ? 'none' : '';
    }
  }

  /**
   * Synchronizes the wedge symmetry inputs.
   * @param {{ baseId: string; symmetric: boolean; thickLoc: number; flatUp: number; thickLocLow?: number; flatLow?: number; }} options
   * @returns {void}
   */
  static syncWedgeSymmetryInputs(options) {
    const base = options.baseId;
    const thickLocLow = options.symmetric ? options.thickLoc : (options.thickLocLow ?? options.thickLoc);
    const flatLow = options.symmetric ? options.flatUp : (options.flatLow ?? options.flatUp);
    setRangePairValue(`${base}-wedge-thick-loc-low-range`, `${base}-wedge-thick-loc-low`, thickLocLow);
    setRangePairValue(`${base}-wedge-flat-low-range`, `${base}-wedge-flat-low`, flatLow);
    const inputs = [
      document.getElementById(`${base}-wedge-thick-loc-low-range`),
      document.getElementById(`${base}-wedge-thick-loc-low`),
      document.getElementById(`${base}-wedge-flat-low-range`),
      document.getElementById(`${base}-wedge-flat-low`)
    ];
    inputs.forEach((input) => {
      if(input) {
        input.disabled = options.symmetric;
      }
    });
  }
}

const {
  normalizeSixSeriesOption,
  ensureSixSeriesOptions,
  toFiniteOrNull,
  resolveCstDegree
} = WEBVSP_EDIT_PANEL_AIRFOIL_HELPERS;

export const {
  resolveSixSeriesOption,
  parseSixSeriesSelection,
  applySixSeriesSelection,
  ensureCstCoeffs,
  renderCstCoeffList,
  formatCoeffList,
  parseCoeffList,
  updateAirfoilFieldsVisibility,
  syncWedgeSymmetryInputs
} = WEBVSP_EDIT_PANEL_AIRFOIL_HELPERS;

/**
 * @typedef {object} AirfoilVisibilityConfig
 * @property {string} groupSelector
 * @property {string} camberLabelId
 * @property {string} cliLabelId
 * @property {string} camberRangeId
 * @property {string} camberInputId
 * @property {string} camberLocInputId
 * @property {string} sharpTeId
 */

/**
 * @typedef {object} CstParams
 * @property {number | null} [cstDegreeUpper]
 * @property {number | null} [cstDegreeLower]
 * @property {number[] | null} [cstUpper]
 * @property {number[] | null} [cstLower]
 */
