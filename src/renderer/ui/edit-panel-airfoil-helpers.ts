/**
 * @file WebVSP edit panel airfoil helpers module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AirfoilType, SixSeriesVariant } from '../types.js';
import { CST_DEFAULT_COEFFS } from '../geometry/airfoil-constants.js';
import { bindRangePair, setRangePairValue } from '../helpers.js';

export { CST_DEFAULT_COEFFS };

const SIX_SERIES_OPTION_VALUES = ['63', '64', '65', '66', '67', '63A', '64A', '65A'] as const;
export type SixSeriesOptionValue = (typeof SIX_SERIES_OPTION_VALUES)[number];
const SIX_SERIES_OPTION_SET = new Set<string>(SIX_SERIES_OPTION_VALUES);
const DEFAULT_SIX_SERIES_OPTION: SixSeriesOptionValue = '63';

export const SIX_SERIES_OPTIONS: Array<{ value: SixSeriesOptionValue; label: string }> = [
  { value: '63', label: '63-' },
  { value: '64', label: '64-' },
  { value: '65', label: '65-' },
  { value: '66', label: '66-' },
  { value: '67', label: '67-' },
  { value: '63A', label: '63A' },
  { value: '64A', label: '64A' },
  { value: '65A', label: '65A' }
];

const normalizeSixSeriesOption = (value: string | null | undefined): SixSeriesOptionValue => {
  const token = (value ?? DEFAULT_SIX_SERIES_OPTION).trim().toUpperCase();
  return SIX_SERIES_OPTION_SET.has(token) ? (token as SixSeriesOptionValue) : DEFAULT_SIX_SERIES_OPTION;
};

const ensureSixSeriesOptions = (select: HTMLSelectElement) => {
  if(select.options.length > 0) {
    return;
  }
  SIX_SERIES_OPTIONS.forEach((item) => {
    const option = document.createElement('option');
    option.value = item.value;
    option.textContent = item.label;
    select.appendChild(option);
  });
};

export const resolveSixSeriesOption = (
  series: number | null | undefined,
  variant: SixSeriesVariant | null | undefined
): SixSeriesOptionValue => {
  const suffix = variant === 'a' ? 'A' : '';
  if(Number.isFinite(series)) {
    const rounded = Math.round(series ?? 63);
    const candidate = `${rounded}${suffix}`.toUpperCase();
    if(SIX_SERIES_OPTION_SET.has(candidate)) {
      return candidate as SixSeriesOptionValue;
    }
  }
  if(variant === 'a') {
    return '63A';
  }
  return DEFAULT_SIX_SERIES_OPTION;
};

export const parseSixSeriesSelection = (
  value: string | null | undefined
): { series: number; variant: SixSeriesVariant; option: SixSeriesOptionValue } => {
  const option = normalizeSixSeriesOption(value);
  const isA = option.endsWith('A');
  const numPart = option.replace('A', '');
  const parsed = Number.parseInt(numPart, 10);
  const series = Number.isFinite(parsed) ? parsed : 63;
  return { series, variant: isA ? 'a' : 'standard', option };
};

export const applySixSeriesSelection = (
  select: HTMLSelectElement | null,
  series: number | null | undefined,
  variant: SixSeriesVariant | null | undefined
) => {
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
};

type AirfoilVisibilityConfig = {
  groupSelector: string;
  camberLabelId: string;
  cliLabelId: string;
  camberRangeId: string;
  camberInputId: string;
  camberLocInputId: string;
  sharpTeId: string;
};

type CstParams = {
  cstDegreeUpper?: number | null;
  cstDegreeLower?: number | null;
  cstUpper?: number[] | null;
  cstLower?: number[] | null;
};

const toFiniteOrNull = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const resolveCstDegree = (
  value: number | null | undefined,
  coeffs: number[] | null | undefined,
  fallback: number,
  peerDegree: number | null
) => {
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
};

export const ensureCstCoeffs = (params: CstParams) => {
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
};

export const renderCstCoeffList = (options: {
  container: HTMLElement | null;
  idPrefix: string;
  labelPrefix: string;
  values: number[];
  onChange: (index: number, value: number) => void;
}) => {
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
};

export const formatCoeffList = (coeffs: number[] | null | undefined) => {
  if(!coeffs || !coeffs.length) {
    return '';
  }
  return coeffs.map((value) => value.toString()).join(', ');
};

export const parseCoeffList = (value: string) => {
  const tokens = value
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const coeffs = tokens.map((token) => Number.parseFloat(token)).filter((num) => Number.isFinite(num));
  return coeffs.length ? coeffs : null;
};

export const updateAirfoilFieldsVisibility = (type: AirfoilType, config: AirfoilVisibilityConfig) => {
  const groups = Array.from(document.querySelectorAll<HTMLElement>(config.groupSelector));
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
  const groupVisibility: Record<string, boolean> = {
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
  const camberRange = document.getElementById(config.camberRangeId) as HTMLInputElement | null;
  const camberInput = document.getElementById(config.camberInputId) as HTMLInputElement | null;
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
  const camberLocRow = camberLocInput?.closest('.slider-row') as HTMLElement | null;
  if(camberLocRow) {
    const showCamberLoc = ['four_series', 'four_digit_mod', 'five_digit', 'five_digit_mod'].includes(type);
    camberLocRow.style.display = showCamberLoc ? '' : 'none';
  }

  const sharpTe = document.getElementById(config.sharpTeId) as HTMLInputElement | null;
  const sharpTeRow = sharpTe?.closest('.field') as HTMLElement | null;
  if(sharpTeRow) {
    sharpTeRow.style.display = type === 'six_series' ? 'none' : '';
  }
};

export const syncWedgeSymmetryInputs = (options: {
  baseId: string;
  symmetric: boolean;
  thickLoc: number;
  flatUp: number;
  thickLocLow?: number;
  flatLow?: number;
}) => {
  const base = options.baseId;
  const thickLocLow = options.symmetric ? options.thickLoc : (options.thickLocLow ?? options.thickLoc);
  const flatLow = options.symmetric ? options.flatUp : (options.flatLow ?? options.flatUp);
  setRangePairValue(`${base}-wedge-thick-loc-low-range`, `${base}-wedge-thick-loc-low`, thickLocLow);
  setRangePairValue(`${base}-wedge-flat-low-range`, `${base}-wedge-flat-low`, flatLow);
  const inputs = [
    document.getElementById(`${base}-wedge-thick-loc-low-range`) as HTMLInputElement | null,
    document.getElementById(`${base}-wedge-thick-loc-low`) as HTMLInputElement | null,
    document.getElementById(`${base}-wedge-flat-low-range`) as HTMLInputElement | null,
    document.getElementById(`${base}-wedge-flat-low`) as HTMLInputElement | null
  ];
  inputs.forEach((input) => {
    if(input) {
      input.disabled = options.symmetric;
    }
  });
};
