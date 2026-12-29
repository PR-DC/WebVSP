/**
 * @file WebVSP geometry mesh builder module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').AirfoilParams} AirfoilParams */

/** @typedef {import('../types.js').BoxDesignParams} BoxDesignParams */

/** @typedef {import('../types.js').SphereDesignParams} SphereDesignParams */

/** @typedef {import('../types.js').CylinderDesignParams} CylinderDesignParams */

/** @typedef {import('../types.js').ConeDesignParams} ConeDesignParams */

/** @typedef {import('../types.js').DiskDesignParams} DiskDesignParams */

/** @typedef {import('../types.js').PlaneDesignParams} PlaneDesignParams */

/** @typedef {import('../types.js').EllipsoidDesignParams} EllipsoidDesignParams */

/** @typedef {import('../types.js').PodDesignParams} PodDesignParams */

/** @typedef {import('../types.js').BorDesignParams} BorDesignParams */

/** @typedef {import('../types.js').HumanAnthropometricParams} HumanAnthropometricParams */

/** @typedef {import('../types.js').HumanPoseParams} HumanPoseParams */

/** @typedef {import('../types.js').DuctDesignParams} DuctDesignParams */

/** @typedef {import('../types.js').FuselageDesignParams} FuselageDesignParams */

/** @typedef {import('../types.js').RocketBodyDesignParams} RocketBodyDesignParams */

/** @typedef {import('../types.js').PropCurves} PropCurves */

/** @typedef {import('../types.js').PropDesignParams} PropDesignParams */

/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */

/** @typedef {import('../types.js').PropSectionState} PropSectionState */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */

/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */

/** @typedef {import('../types.js').WasmApi} WasmApi */

/** @typedef {import('../types.js').WingParams} WingParams */

/** @typedef {import('../types.js').CrossSectionParams} CrossSectionParams */

/** @typedef {import('../types.js').XSecState} XSecState */

/** @typedef {import('../types.js').RocketProfileState} RocketProfileState */
import {
  CROSS_SECTION_PARAM_INDEX,
  CROSS_SECTION_SHAPE_PARAM_STRIDE,
  CROSS_SECTION_TYPE_IDS
} from './cross-section-constants.js';
import { CURVE_TYPE_IDS } from './curve-constants.js';
import { buildCstAirfoilPoints, toAirfoilArray } from './geometry-airfoils.js';
import { buildSkinningArrays } from './geometry-skinning.js';
import { evaluateRocketNoseProfile } from './rocket-body-profile.js';

const AIRFOIL_PARAM_STRIDE = CROSS_SECTION_SHAPE_PARAM_STRIDE;
const PROP_CURVE_KEYS = ['chord', 'twist', 'rake', 'skew', 'sweep', 'axial', 'tangential', 'thickness'];
const ROCKET_SHAPE_NUMERIC_FIELDS = [
  'thickness', 'camber', 'camberLoc', 'superEllipseN', 'roundedRectRadius', 'thickLoc', 'leRadiusIndex',
  'sixSeries', 'sixSeriesA', 'wedgeZCamber', 'wedgeThickLocLow', 'wedgeFlatUp', 'wedgeFlatLow',
  'wedgeUForeUp', 'wedgeUForeLow', 'wedgeDuUp', 'wedgeDuLow', 'vktEpsilon', 'vktKappa', 'vktTau',
  'generalFuseMaxWidthLoc', 'generalFuseCornerRadius', 'generalFuseTopTanAngle',
  'generalFuseBottomTanAngle', 'generalFuseTopStrength', 'generalFuseBottomStrength',
  'generalFuseUpperStrength', 'generalFuseLowerStrength'
];
const ROCKET_SYMMETRIC_SECTION_TYPES = new Set([
  'circle', 'ellipse', 'super_ellipse', 'rounded_rectangle', 'rectangle'
]);

/**
 * Packs design parameters and section data for the WebAssembly mesh generators.
 */
class WEBVSP_GEOMETRY_MESH_BUILDER {

  /**
   * Converts a numeric input and falls back when the result is not finite.
   * @param {number | undefined} value
   * @returns {number}
   */
  static toFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
  }

  /**
   * Resolves the airfoil file data.
   * @param {AirfoilParams} airfoil
   * @param {number} chordDivs
   * @returns {object}
   */
  static resolveAirfoilFileData(airfoil, chordDivs) {

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    let points = [];
    if(airfoil.type === 'edit_curve') {
      points = airfoil.editCurvePoints ?? [];
    } else if(airfoil.type === 'cst_airfoil') {
      points = buildCstAirfoilPoints(airfoil.cstUpper ?? null, airfoil.cstLower ?? null, chordDivs);
    } else {
      points = airfoil.filePoints ?? [];
    }
    return { points };
  }

  /**
   * Resolves the cross section file data.
   * @param {CrossSectionParams} shape
   * @param {number} chordDivs
   * @returns {object}
   */
  static resolveXsecFileData(shape, chordDivs) {

    /**
     * @type {Array<{ x: number; z: number }>}
     */
    let points = [];
    if(shape.type === 'edit_curve') {
      points = shape.editCurvePoints ?? [];
    } else if(shape.type === 'cst_airfoil') {
      points = buildCstAirfoilPoints(shape.cstUpper ?? null, shape.cstLower ?? null, chordDivs);
    } else {
      points = shape.filePoints ?? [];
    }
    return { points };
  }

  /**
   * Writes every renderer cross-section control into the shared WASM record.
   * @param {Float32Array} target Packed parameter buffer.
   * @param {number} base Start offset of the 32-value record.
   * @param {CrossSectionParams} shape Cross-section controls to pack.
   * @returns {void}
   */
  static writeCrossSectionShapeParams(target, base, shape) {
    target[base + CROSS_SECTION_PARAM_INDEX.camber] = toFiniteNumber(shape.camber);
    target[base + CROSS_SECTION_PARAM_INDEX.camberLoc] = toFiniteNumber(shape.camberLoc);
    target[base + CROSS_SECTION_PARAM_INDEX.thickness] = toFiniteNumber(shape.thickness);
    target[base + CROSS_SECTION_PARAM_INDEX.sharpTE] =
      typeof shape.sharpTE === 'boolean' ? (shape.sharpTE ? 1 : 0) : Number.NaN;
    target[base + CROSS_SECTION_PARAM_INDEX.superEllipseN] = toFiniteNumber(shape.superEllipseN);
    target[base + CROSS_SECTION_PARAM_INDEX.roundedRectRadius] = toFiniteNumber(shape.roundedRectRadius);
    target[base + CROSS_SECTION_PARAM_INDEX.thickLoc] = toFiniteNumber(shape.thickLoc);
    target[base + CROSS_SECTION_PARAM_INDEX.leRadiusIndex] = toFiniteNumber(shape.leRadiusIndex);
    target[base + CROSS_SECTION_PARAM_INDEX.sixSeries] = toFiniteNumber(shape.sixSeries);
    target[base + CROSS_SECTION_PARAM_INDEX.sixSeriesA] = toFiniteNumber(shape.sixSeriesA);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeZCamber] = toFiniteNumber(shape.wedgeZCamber);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeSymmetric] =
      typeof shape.wedgeSymmetric === 'boolean' ? (shape.wedgeSymmetric ? 1 : 0) : Number.NaN;
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeThickLocLow] = toFiniteNumber(shape.wedgeThickLocLow);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeFlatUp] = toFiniteNumber(shape.wedgeFlatUp);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeFlatLow] = toFiniteNumber(shape.wedgeFlatLow);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeUForeUp] = toFiniteNumber(shape.wedgeUForeUp);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeUForeLow] = toFiniteNumber(shape.wedgeUForeLow);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeDuUp] = toFiniteNumber(shape.wedgeDuUp);
    target[base + CROSS_SECTION_PARAM_INDEX.wedgeDuLow] = toFiniteNumber(shape.wedgeDuLow);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseMaxWidthLoc] = toFiniteNumber(shape.generalFuseMaxWidthLoc);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseCornerRadius] = toFiniteNumber(shape.generalFuseCornerRadius);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseTopTanAngle] = toFiniteNumber(shape.generalFuseTopTanAngle);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseBottomTanAngle] = toFiniteNumber(
      shape.generalFuseBottomTanAngle
    );
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseTopStrength] = toFiniteNumber(shape.generalFuseTopStrength);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseBottomStrength] = toFiniteNumber(
      shape.generalFuseBottomStrength
    );
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseUpperStrength] = toFiniteNumber(shape.generalFuseUpperStrength);
    target[base + CROSS_SECTION_PARAM_INDEX.generalFuseLowerStrength] = toFiniteNumber(shape.generalFuseLowerStrength);
    target[base + CROSS_SECTION_PARAM_INDEX.vktEpsilon] = toFiniteNumber(shape.vktEpsilon);
    target[base + CROSS_SECTION_PARAM_INDEX.vktKappa] = toFiniteNumber(shape.vktKappa);
    target[base + CROSS_SECTION_PARAM_INDEX.vktTau] = toFiniteNumber(shape.vktTau);
    target[base + CROSS_SECTION_PARAM_INDEX.editCurveType] = toFiniteNumber(
      typeof shape.editCurveType === 'string' ? CURVE_TYPE_IDS[shape.editCurveType] : Number.NaN
    );
    target[base + CROSS_SECTION_PARAM_INDEX.ac25CockpitSide] =
      shape.cockpitSide === 'right' ? 2 : shape.cockpitSide === 'left' ? 1 : Number.NaN;
  }

  /**
   * Builds the wing mesh from sections.
   * @param {WasmApi} wasmApi
   * @param {WingParams} params
   * @param {WingSectionState} sectionState
   * @param {AirfoilParams[]} airfoils
   * @returns {object}
   */
  static buildWingMeshFromSections(
    wasmApi,
    params,
    sectionState,
    airfoils
  ) {
    const sectionCount = sectionState.sections.length;
    const airfoilCount = sectionCount + 1;
    const airfoilTypes = new Uint32Array(airfoilCount);
    const airfoilParams = new Float32Array(airfoilCount * AIRFOIL_PARAM_STRIDE);
    const airfoilFilePointCounts = new Uint32Array(airfoilCount);

    /**
     * @type {number[]}
     */
    const airfoilFilePoints = [];
    for(let i = 0; i < airfoilCount; i += 1) {
      const airfoilSpec = airfoils[i] ?? airfoils[airfoils.length - 1] ?? airfoils[0];
      airfoilTypes[i] = CROSS_SECTION_TYPE_IDS[airfoilSpec.type] ?? CROSS_SECTION_TYPE_IDS.four_series;
      const base = i * AIRFOIL_PARAM_STRIDE;
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.camber] = toFiniteNumber(airfoilSpec.camber);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.camberLoc] = toFiniteNumber(airfoilSpec.camberLoc);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.thickness] = toFiniteNumber(airfoilSpec.thickness);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.sharpTE] =
        typeof airfoilSpec.sharpTE === 'boolean' ? (airfoilSpec.sharpTE ? 1 : 0) : Number.NaN;
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.superEllipseN] = toFiniteNumber(airfoilSpec.superEllipseN);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.roundedRectRadius] = toFiniteNumber(airfoilSpec.roundedRectRadius);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.thickLoc] = toFiniteNumber(airfoilSpec.thickLoc);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.leRadiusIndex] = toFiniteNumber(airfoilSpec.leRadiusIndex);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.sixSeries] = toFiniteNumber(airfoilSpec.sixSeries);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.sixSeriesA] = toFiniteNumber(airfoilSpec.sixSeriesA);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeZCamber] = toFiniteNumber(airfoilSpec.wedgeZCamber);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeSymmetric] =
        typeof airfoilSpec.wedgeSymmetric === 'boolean' ? (airfoilSpec.wedgeSymmetric ? 1 : 0) : Number.NaN;
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeThickLocLow] = toFiniteNumber(airfoilSpec.wedgeThickLocLow);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeFlatUp] = toFiniteNumber(airfoilSpec.wedgeFlatUp);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeFlatLow] = toFiniteNumber(airfoilSpec.wedgeFlatLow);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeUForeUp] = toFiniteNumber(airfoilSpec.wedgeUForeUp);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeUForeLow] = toFiniteNumber(airfoilSpec.wedgeUForeLow);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeDuUp] = toFiniteNumber(airfoilSpec.wedgeDuUp);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.wedgeDuLow] = toFiniteNumber(airfoilSpec.wedgeDuLow);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.vktEpsilon] = toFiniteNumber(airfoilSpec.vktEpsilon);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.vktKappa] = toFiniteNumber(airfoilSpec.vktKappa);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.vktTau] = toFiniteNumber(airfoilSpec.vktTau);
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseMaxWidthLoc] = toFiniteNumber(
        airfoilSpec.generalFuseMaxWidthLoc
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseCornerRadius] = toFiniteNumber(
        airfoilSpec.generalFuseCornerRadius
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseTopTanAngle] = toFiniteNumber(
        airfoilSpec.generalFuseTopTanAngle
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseBottomTanAngle] = toFiniteNumber(
        airfoilSpec.generalFuseBottomTanAngle
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseTopStrength] = toFiniteNumber(
        airfoilSpec.generalFuseTopStrength
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseBottomStrength] = toFiniteNumber(
        airfoilSpec.generalFuseBottomStrength
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseUpperStrength] = toFiniteNumber(
        airfoilSpec.generalFuseUpperStrength
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.generalFuseLowerStrength] = toFiniteNumber(
        airfoilSpec.generalFuseLowerStrength
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.editCurveType] = toFiniteNumber(
        typeof airfoilSpec.editCurveType === 'string' ? CURVE_TYPE_IDS[airfoilSpec.editCurveType] : Number.NaN
      );
      airfoilParams[base + CROSS_SECTION_PARAM_INDEX.ac25CockpitSide] =
        airfoilSpec.cockpitSide === 'right' ? 2 : airfoilSpec.cockpitSide === 'left' ? 1 : Number.NaN;
      const fileData = resolveAirfoilFileData(airfoilSpec, params.chordDivs);
      airfoilFilePointCounts[i] = fileData.points.length;
      for(let p = 0; p < fileData.points.length; p += 1) {
        const point = fileData.points[p];
        airfoilFilePoints.push(point.x, point.z);
      }
    }
    const airfoilFilePointsArray = new Float32Array(airfoilFilePoints);
    const spanDivs = new Uint32Array(sectionState.sections.map((section) => Math.max(1, Math.round(section.sectUTess))));
    const sectionParams = new Float32Array(sectionCount * 7);
    sectionState.sections.forEach((section, idx) => {
      const base = idx * 7;
      sectionParams[base] = section.span;
      sectionParams[base + 1] = section.rootChord;
      sectionParams[base + 2] = section.tipChord;
      sectionParams[base + 3] = section.sweep;
      sectionParams[base + 4] = section.dihedral;
      sectionParams[base + 5] = section.twist;
      sectionParams[base + 6] = section.twistLoc;
    });
    const mesh = wasmApi.generate_wing_mesh_with_sections(
      airfoilTypes,
      airfoilParams,
      airfoilFilePointsArray,
      airfoilFilePointCounts,
      airfoilCount,
      params.chordDivs,
      sectionParams,
      sectionCount,
      spanDivs,
      params.solid === true
    );
    const intervals = spanDivs.reduce((sum, count) => sum + count, 0);
    const columns = mesh.loftVertexCount / (intervals + 1);
    return {
      positions: mesh.positions,
      indices: mesh.indices,
      skinIndexCount: params.solid ? intervals * (columns - 1) * 6 : mesh.indices.length,
      loftPositions: mesh.loftVertexCount > 0
        ? mesh.positions.slice(0, mesh.loftVertexCount * 3)
        : mesh.positions
    };
  }

  /**
   * Builds the fuselage mesh from sections.
   * @param {WasmApi} wasmApi
   * @param {FuselageDesignParams} design
   * @param {XSecState} xsecState
   * @returns {object}
   */
  static buildFuselageMeshFromSections(wasmApi, design, xsecState) {
    const xsecCount = xsecState.sections.length;
    if(xsecCount < 2) {
      return { positions: new Float32Array(), indices: new Uint32Array() };
    }

    const chordDivs = Math.max(4, Math.round(design.chordDivs));
    const xsecParams = new Float32Array(xsecCount * 6);
    const xsecTypes = new Uint32Array(xsecCount);
    const xsecShapeParams = new Float32Array(xsecCount * CROSS_SECTION_SHAPE_PARAM_STRIDE);
    const xsecFilePointCounts = new Uint32Array(xsecCount);

    /**
     * @type {number[]}
     */
    const xsecFilePoints = [];
    xsecState.sections.forEach((section, idx) => {
      const base = idx * 6;
      const shape = section.shape;
      const width = Math.max(0, shape.width);
      const height = Math.max(0, shape.height);
      xsecParams[base] = section.xLoc * design.length;
      xsecParams[base + 1] = width;
      xsecParams[base + 2] = height;
      xsecParams[base + 3] = section.yLoc * design.length;
      xsecParams[base + 4] = section.zLoc * design.length;
      xsecParams[base + 5] = design.surfaceType === 'thin'
        ? Math.max(0, Number(section.wallThickness) || 0)
        : 0;
      xsecTypes[idx] = CROSS_SECTION_TYPE_IDS[shape.type] ?? CROSS_SECTION_TYPE_IDS.four_series;
      const shapeBase = idx * CROSS_SECTION_SHAPE_PARAM_STRIDE;
      writeCrossSectionShapeParams(xsecShapeParams, shapeBase, shape);
      const { points: filePoints } = resolveXsecFileData(shape, chordDivs);
      xsecFilePointCounts[idx] = filePoints.length;
      for(let i = 0; i < filePoints.length; i += 1) {
        const point = filePoints[i];
        xsecFilePoints.push(point.x, point.z);
      }
    });
    const xsecFilePointsArray = new Float32Array(xsecFilePoints);
    const spanDivs = new Uint32Array(
      xsecState.sections.slice(0, -1).map((section) => Math.max(1, Math.round(section.sectUTess)))
    );
    const skin = buildSkinningArrays(xsecState);
    const solid = design.surfaceType === 'solid' || design.surfaceType === 'thin';

    const mesh = wasmApi.generate_fuselage_mesh_with_sections(
      xsecTypes,
      xsecShapeParams,
      xsecFilePointsArray,
      xsecFilePointCounts,
      xsecCount,
      chordDivs,
      xsecParams,
      spanDivs,
      skin.values,
      skin.flags,
      solid
    );

    const rows = spanDivs.reduce((sum, n) => sum + n, 1);
    const columns = mesh.loftVertexCount / rows;
    return {
      positions: mesh.positions,
      indices: mesh.indices,
      wallLayout: design.surfaceType === 'thin' ? { rows, columns, interleaved: false } : null,
      skinIndexCount: (rows - 1) * (columns - 1) * 6,
      loftPositions: mesh.loftVertexCount > 0
        ? mesh.positions.slice(0, mesh.loftVertexCount * 3)
        : mesh.positions,
      skinDefaults: mesh.skinDefaults,
      skinGuides: mesh.skinGuides
    };
  }

  /**
   * Builds the rocket from axial stations and revolves their radii in WebAssembly.
   * @param {WasmApi} wasmApi WebAssembly API.
   * @param {RocketBodyDesignParams} design Rocket settings.
   * @param {RocketProfileState} profile Axial rocket profile.
   * @returns {{positions: Float32Array; indices: Uint32Array;
   *   wallLayout: {rows:number, columns:number, interleaved:boolean} | null}} Mesh and exterior station layout.
   */
  static buildRocketBodyMesh(wasmApi, design, profile) {
    const bodyStations = profile.stations;
    const shoulder = bodyStations[0];
    const noseLength = Math.max(0.02, Math.min(0.9, design.noseLengthFrac)) * design.length;
    const shoulderRadius = Math.max(0, Number(shoulder?.radius) || 0);
    const shoulderThickness = Math.min(shoulderRadius, Math.max(0, Number(shoulder?.thickness) || 0));
    const noseLengthRatio = shoulderRadius > 0 ? noseLength / shoulderRadius : 0;
    const noseU = Math.max(1, Math.round(design.noseU ?? 24));
    const noseStations = Array.from({ length: noseU + 1 }, (_, index) => {
      const t = index / noseU;
      const radius = shoulderRadius * evaluateRocketNoseProfile(design, t, noseLengthRatio, wasmApi);
      const shoulderShape = shoulder?.shape ?? { type: 'circle', width: shoulderRadius * 2, height: shoulderRadius * 2 };
      const shapeScale = shoulderRadius > 0 ? radius / shoulderRadius : 0;
      return {
        id: `rocket-nose-${index + 1}`,
        x: noseLength * t / design.length,
        radius,
        thickness: Math.min(radius, shoulderThickness),
        tessellation: index === noseU
          ? Math.max(1, Math.round(shoulder?.tessellation || 16))
          : 1,
        shape: {
          ...shoulderShape,
          width: Math.max(0, shoulderShape.width * shapeScale),
          height: Math.max(0, shoulderShape.height * shapeScale)
        }
      };
    });
    // The generated nose ends at the first editable body station. The body
    // station itself is retained as the shared shoulder radius, so XSec never
    // owns or exposes generated nose samples.
    const sections = [...noseStations, ...bodyStations.slice(1)];
    // A symmetric closed ring must have a complete number of mirrored quarter
    // topologies. Keep the renderer's blended profiles on that same ring so
    // the C++ kernel does not resample a pointwise section interpolation.
    let chordDivs = Math.max(9, Math.round(design.chordDivs));
    if(sections.some((section) => ROCKET_SYMMETRIC_SECTION_TYPES.has(section.shape?.type))) {
      chordDivs += (4 - chordDivs % 4) % 4;
    }
    const sectionProfiles = sections.map((section) => buildRocketCrossSectionPoints(
      wasmApi,
      section.shape,
      chordDivs,
      Math.max(0, section.shape?.width ?? section.radius * 2),
      Math.max(0, section.shape?.height ?? section.radius * 2)
    ));
    const stations = [];
    const interpolate = (field, from, to, t, index) => {
      if(design.blendMode === 'smooth') {
        t = t * t * (3 - 2 * t);
      } else if(design.blendMode === 'cubic') {
        const p0 = sections[Math.max(0, index - 2)];
        const p3 = sections[Math.min(sections.length - 1, index + 1)];
        const value0 = Number(p0?.[field] ?? from[field]) || 0;
        const value1 = Number(from[field]) || 0;
        const value2 = Number(to[field]) || 0;
        const value3 = Number(p3?.[field] ?? to[field]) || 0;
        const t2 = t * t;
        const t3 = t2 * t;
        return Math.max(0, 0.5 * ((2 * value1) + (-value0 + value2) * t
          + (2 * value0 - 5 * value1 + 4 * value2 - value3) * t2
          + (-value0 + 3 * value1 - 3 * value2 + value3) * t3));
      }
      return (Number(from[field]) || 0) * (1 - t) + (Number(to[field]) || 0) * t;
    };
    const interpolateShape = (from, to, t) => {
      const source = from?.shape ?? { type: 'circle', width: from.radius * 2, height: from.radius * 2 };
      const target = to?.shape ?? { type: 'circle', width: to.radius * 2, height: to.radius * 2 };
      const endpoint = t >= 1 ? target : source;
      const shape = { ...endpoint };
      const interpolateValue = (key) => {
        const fromValue = Number(source[key]);
        const toValue = Number(target[key]);
        if(Number.isFinite(fromValue) && Number.isFinite(toValue)) {
          shape[key] = fromValue * (1 - t) + toValue * t;
        }
      };
      ROCKET_SHAPE_NUMERIC_FIELDS.forEach(interpolateValue);
      ['sharpTE', 'wedgeSymmetric'].forEach((key) => {
        shape[key] = t >= 1 ? target[key] : source[key];
      });
      ['editCurveType', 'cockpitSide'].forEach((key) => {
        shape[key] = t >= 1 ? target[key] : source[key];
      });
      return {
        ...shape,
        type: t >= 1 ? target.type : source.type,
        width: Math.max(0, source.width * (1 - t) + target.width * t),
        height: Math.max(0, source.height * (1 - t) + target.height * t)
      };
    };
    const blendProfiles = (source, target, t) => {
      const count = Math.min(source.length, target.length);
      const profile = new Float32Array(count);
      for(let index = 0; index < count; index += 1) {
        profile[index] = source[index] * (1 - t) + target[index] * t;
      }
      return profile;
    };
    sections.forEach((section, index) => {
      if(index === 0) {
        const radius = Math.max(0, Number(section.radius) || 0);
        const thickness = Math.min(radius, Math.max(0, Number(section.thickness) || 0));
        stations.push({
          x: Math.max(0, Math.min(1, section.x)) * design.length,
          width: Math.max(0, section.shape?.width ?? radius * 2),
          height: Math.max(0, section.shape?.height ?? radius * 2),
          thickness,
          shape: section.shape ?? { type: 'circle', width: radius * 2, height: radius * 2 },
          profilePoints: sectionProfiles[0]
        });
        return;
      }
      const previous = sections[index - 1];
      const divisions = Math.max(1, Math.round(previous.tessellation || 1));
      for(let step = 1; step <= divisions; step += 1) {
        const t = step / divisions;
        const x = Math.max(0, Math.min(1, previous.x * (1 - t) + section.x * t));
        const radius = interpolate('radius', previous, section, t, index);
        const thickness = Math.min(radius, interpolate('thickness', previous, section, t, index));
        const shape = interpolateShape(previous, section, t);
        stations.push({
          x: x * design.length,
          width: shape.width,
          height: shape.height,
          thickness,
          shape,
          profilePoints: blendProfiles(sectionProfiles[index - 1], sectionProfiles[index], t)
        });
      }
    });
    const types = new Uint32Array(stations.length);
    const shapeParams = new Float32Array(stations.length * CROSS_SECTION_SHAPE_PARAM_STRIDE);
    const stationParams = new Float32Array(stations.length * 5);
    const filePointCounts = new Uint32Array(stations.length);
    const profilePointCounts = new Uint32Array(stations.length);

    /** @type {number[]} */
    const filePoints = [];

    /** @type {number[]} */
    const profilePoints = [];
    stations.forEach((station, index) => {
      const shape = station.shape;
      types[index] = CROSS_SECTION_TYPE_IDS[shape.type] ?? CROSS_SECTION_TYPE_IDS.circle;
      const shapeBase = index * CROSS_SECTION_SHAPE_PARAM_STRIDE;
      writeCrossSectionShapeParams(shapeParams, shapeBase, shape);
      const profileData = resolveXsecFileData(shape, chordDivs);
      filePointCounts[index] = profileData.points.length;
      profileData.points.forEach((point) => filePoints.push(point.x, point.z));
      const normalizedProfile = station.profilePoints ?? new Float32Array();
      profilePointCounts[index] = Math.floor(normalizedProfile.length / 2);
      normalizedProfile.forEach((coordinate) => profilePoints.push(coordinate));
      const stationBase = index * 5;
      stationParams[stationBase] = station.x;
      stationParams[stationBase + 1] = station.width;
      stationParams[stationBase + 2] = station.height;
      stationParams[stationBase + 3] = Math.min(station.thickness, station.width * 0.5, station.height * 0.5);
      stationParams[stationBase + 4] = 1;
    });
    const filePointsArray = new Float32Array(filePoints);
    const mesh = wasmApi.generate_rocket_body_sections(
      types,
      shapeParams,
      stationParams,
      stations.length,
      chordDivs,
      profile.endCap !== 'open',
      filePointsArray,
      filePointCounts,
      new Float32Array(profilePoints),
      profilePointCounts
    );
    const hollow = stations.some((station) => station.thickness > 0);
    return {
      ...mesh,
      wallLayout: hollow ? { rows: stations.length, columns: chordDivs + 1, interleaved: true } : null
    };
  }

  /**
   * Samples one Rocket Body station with the same complete profile record used by
   * the mesh kernel. The section overlay must not fall back to the old reduced
   * circle/ellipse parameter call, otherwise the red station wire can disagree
   * with the rendered body.
   * @param {WasmApi} wasmApi WebAssembly API.
   * @param {CrossSectionParams} shape Cross-section controls.
   * @param {number} divisions Requested perimeter subdivisions.
   * @param {number} width Effective station width.
   * @param {number} height Effective station height.
   * @returns {Float32Array} Alternating normalized planar coordinates.
   */
  static buildRocketCrossSectionPoints(wasmApi, shape, divisions, width, height) {
    const params = new Float32Array(CROSS_SECTION_SHAPE_PARAM_STRIDE);
    writeCrossSectionShapeParams(params, 0, shape);
    if(shape.type === 'ellipse' || shape.type === 'super_ellipse'
      || shape.type === 'rectangle' || shape.type === 'rounded_rectangle') {
      params[CROSS_SECTION_PARAM_INDEX.thickness] = width > 0 ? height / width : 1;
    }
    const { points } = resolveXsecFileData(shape, divisions);
    const filePoints = new Float32Array(points.flatMap((point) => [point.x, point.z]));
    return wasmApi.build_cross_section_points_full(shape.type, divisions, params, filePoints);
  }

  /**
   * Builds visible circular section wires for the rocket editor.
   * @param {RocketBodyDesignParams} design Rocket settings.
   * @param {RocketProfileState} profile Axial station state.
   * @param {WasmApi} wasmApi
   * @returns {Float32Array[]} One circular wire row per station.
   */
  static buildRocketBodySectionRows(wasmApi, design, profile) {
    const divisions = Math.max(9, Math.round(design.chordDivs));
    return profile.stations.map((station) => {
      const row = new Float32Array((divisions + 1) * 3);
      const x = Math.max(0, Math.min(1, station.x)) * design.length;
      const shape = station.shape ?? { type: 'circle', width: station.radius * 2, height: station.radius * 2 };
      const width = Math.max(0, shape.width);
      const height = Math.max(0, shape.height);
      const points = buildRocketCrossSectionPoints(wasmApi, shape, divisions, width, height);
      const pointCount = Math.floor(points.length / 2);
      for(let index = 0; index <= divisions; index += 1) {
        row[index * 3] = x;
        const pointIndex = pointCount > 0 ? Math.min(pointCount - 1,
          Math.round(index * (pointCount - 1) / divisions)) : 0;
        row[index * 3 + 1] = (points[pointIndex * 2] - 0.5) * width;
        row[index * 3 + 2] = points[pointIndex * 2 + 1] * height;
      }
      return row;
    });
  }

  /**
   * Builds the inner circular wires that expose rocket wall thickness at each station.
   * @param {RocketBodyDesignParams} design Rocket settings.
   * @param {RocketProfileState} profile Axial rocket profile.
   * @param {WasmApi} wasmApi
   * @returns {Float32Array[]} One inner circular wire row per station.
   */
  static buildRocketBodyInnerSectionRows(wasmApi, design, profile) {
    const divisions = Math.max(9, Math.round(design.chordDivs));
    return profile.stations.map((station) => {
      const row = new Float32Array((divisions + 1) * 3);
      const x = Math.max(0, Math.min(1, station.x)) * design.length;
      const shape = station.shape ?? { type: 'circle', width: station.radius * 2, height: station.radius * 2 };
      const radius = Math.max(0, Number(station.radius) || shape.width * 0.5);
      const thickness = Math.min(radius, Math.max(0, Number(station.thickness) || 0));
      const width = Math.max(0, shape.width - thickness * 2);
      const height = Math.max(0, shape.height - thickness * 2);
      const points = buildRocketCrossSectionPoints(wasmApi, shape, divisions, width, height);
      const pointCount = Math.floor(points.length / 2);
      for(let index = 0; index <= divisions; index += 1) {
        row[index * 3] = x;
        const pointIndex = pointCount > 0 ? Math.min(pointCount - 1,
          Math.round(index * (pointCount - 1) / divisions)) : 0;
        row[index * 3 + 1] = (points[pointIndex * 2] - 0.5) * width;
        row[index * 3 + 2] = points[pointIndex * 2 + 1] * height;
      }
      return row;
    });
  }

  /**
   * Plane primitives and reference images share the same centered XZ rectangle.
   * @param {PlaneDesignParams} params Width and height in model units.
   * @returns {{positions: Float32Array, indices: Uint32Array}} Two triangles facing local -Y.
   */
  static buildPlaneMesh(params) {
    const halfW = params.width * 0.5;
    const halfH = params.height * 0.5;

    const positions = new Float32Array([-halfW, 0, -halfH, halfW, 0, -halfH, halfW, 0, halfH, -halfW, 0, halfH]);
    const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);
    return { positions, indices };
  }

  /**
   * Builds the image plane mesh from the current design in model coordinates.
   * @param {ImageGeometryData} params
   * @returns {object}
   */
  static buildImagePlaneMesh(params) {
    return {
      ...buildPlaneMesh(params),
      uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1])
    };
  }

  /**
   * Builds the box mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {BoxDesignParams} params
   * @returns {object}
   */
  static buildBoxMesh(wasmApi, params) {
    return wasmApi.generate_box_mesh(params.length, params.breadth, params.height);
  }

  /**
   * Builds the sphere mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {SphereDesignParams} params
   * @returns {object}
   */
  static buildSphereMesh(wasmApi, params) {
    return wasmApi.generate_sphere_mesh(params.radius);
  }

  /**
   * Give each rim two normals at the same point. The WASM solid shares indices
   * across the rim, but a render vertex can carry only one normal. Split the
   * planar triangles here so the wall stays smooth right up to both flat caps.
   * @param {WasmApi} wasmApi
   * @param {CylinderDesignParams} params
   * @returns {{positions: Float32Array, indices: Uint32Array, normals: Float32Array}} Indexed render mesh.
   */
  static buildCylinderMesh(wasmApi, params) {
    const { positions, indices } = wasmApi.generate_cylinder_mesh(params.length, params.diameter);
    const points = Array.from(positions);
    const normals = [];
    const capVertices = new Map();
    for(let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1];
      const z = positions[i + 2];
      const radius = Math.hypot(y, z);
      if(radius === 0) {
        // A cap center already belongs exclusively to its end face.
        capVertices.set(i / 3, i / 3);
        normals.push(positions[i] === 0 ? -1 : 1, 0, 0);
      } else {
        normals.push(0, y / radius, z / radius);
      }
    }
    for(let i = 0; i < indices.length; i += 3) {
      const x = positions[indices[i] * 3];
      if(x !== positions[indices[i + 1] * 3] || x !== positions[indices[i + 2] * 3]) {
        continue;
      }
      for(let j = i; j < i + 3; j += 1) {
        const vertex = indices[j];
        if(!capVertices.has(vertex)) {
          capVertices.set(vertex, points.length / 3);
          points.push(x, positions[vertex * 3 + 1], positions[vertex * 3 + 2]);
          normals.push(x === 0 ? -1 : 1, 0, 0);
        }
        indices[j] = capVertices.get(vertex);
      }
    }
    return { positions: new Float32Array(points), indices, normals: new Float32Array(normals) };
  }

  /**
   * Builds the cone mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {ConeDesignParams} params
   * @returns {object}
   */
  static buildConeMesh(wasmApi, params) {
    return wasmApi.generate_cone_mesh(params.height, params.diameter);
  }

  /**
   * Builds the disk mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {DiskDesignParams} params
   * @returns {object}
   */
  static buildDiskMesh(wasmApi, params) {
    return wasmApi.generate_disk_mesh(params.diameter);
  }

  /**
   * Builds the ellipsoid mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {EllipsoidDesignParams} params
   * @returns {object}
   */
  static buildEllipsoidMesh(wasmApi, params) {
    return wasmApi.generate_ellipsoid_mesh(params.aRadius, params.bRadius, params.cRadius);
  }

  /**
   * Builds the pod mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {PodDesignParams} params
   * @returns {object}
   */
  static buildPodMesh(wasmApi, params) {
    return wasmApi.generate_pod_mesh(params.length, params.fineRatio);
  }

  /**
   * Builds the body of revolution mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {BorDesignParams} design
   * @param {XSecState} xsecState
   * @returns {object}
   */
  static buildBorMesh(wasmApi, design, xsecState) {
    const section = xsecState.sections[0];
    if(!section) {
      return { positions: new Float32Array(), indices: new Uint32Array() };
    }
    const shape = section.shape;
    const chordDivs = Math.max(4, Math.round(section.sectUTess ?? 16));
    const shapeParams = new Float32Array(CROSS_SECTION_SHAPE_PARAM_STRIDE);
    shapeParams[CROSS_SECTION_PARAM_INDEX.camber] = toFiniteNumber(shape.camber);
    shapeParams[CROSS_SECTION_PARAM_INDEX.camberLoc] = toFiniteNumber(shape.camberLoc);
    shapeParams[CROSS_SECTION_PARAM_INDEX.thickness] = toFiniteNumber(shape.thickness);
    shapeParams[CROSS_SECTION_PARAM_INDEX.sharpTE] =
      typeof shape.sharpTE === 'boolean' ? (shape.sharpTE ? 1 : 0) : Number.NaN;
    shapeParams[CROSS_SECTION_PARAM_INDEX.superEllipseN] = toFiniteNumber(shape.superEllipseN);
    shapeParams[CROSS_SECTION_PARAM_INDEX.roundedRectRadius] = toFiniteNumber(shape.roundedRectRadius);
    shapeParams[CROSS_SECTION_PARAM_INDEX.thickLoc] = toFiniteNumber(shape.thickLoc);
    shapeParams[CROSS_SECTION_PARAM_INDEX.leRadiusIndex] = toFiniteNumber(shape.leRadiusIndex);
    shapeParams[CROSS_SECTION_PARAM_INDEX.sixSeries] = toFiniteNumber(shape.sixSeries);
    shapeParams[CROSS_SECTION_PARAM_INDEX.sixSeriesA] = toFiniteNumber(shape.sixSeriesA);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeZCamber] = toFiniteNumber(shape.wedgeZCamber);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeSymmetric] =
      typeof shape.wedgeSymmetric === 'boolean' ? (shape.wedgeSymmetric ? 1 : 0) : Number.NaN;
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeThickLocLow] = toFiniteNumber(shape.wedgeThickLocLow);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeFlatUp] = toFiniteNumber(shape.wedgeFlatUp);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeFlatLow] = toFiniteNumber(shape.wedgeFlatLow);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeUForeUp] = toFiniteNumber(shape.wedgeUForeUp);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeUForeLow] = toFiniteNumber(shape.wedgeUForeLow);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeDuUp] = toFiniteNumber(shape.wedgeDuUp);
    shapeParams[CROSS_SECTION_PARAM_INDEX.wedgeDuLow] = toFiniteNumber(shape.wedgeDuLow);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseMaxWidthLoc] = toFiniteNumber(shape.generalFuseMaxWidthLoc);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseCornerRadius] = toFiniteNumber(shape.generalFuseCornerRadius);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseTopTanAngle] = toFiniteNumber(shape.generalFuseTopTanAngle);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseBottomTanAngle] = toFiniteNumber(shape.generalFuseBottomTanAngle);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseTopStrength] = toFiniteNumber(shape.generalFuseTopStrength);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseBottomStrength] = toFiniteNumber(shape.generalFuseBottomStrength);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseUpperStrength] = toFiniteNumber(shape.generalFuseUpperStrength);
    shapeParams[CROSS_SECTION_PARAM_INDEX.generalFuseLowerStrength] = toFiniteNumber(shape.generalFuseLowerStrength);
    shapeParams[CROSS_SECTION_PARAM_INDEX.vktEpsilon] = toFiniteNumber(shape.vktEpsilon);
    shapeParams[CROSS_SECTION_PARAM_INDEX.vktKappa] = toFiniteNumber(shape.vktKappa);
    shapeParams[CROSS_SECTION_PARAM_INDEX.vktTau] = toFiniteNumber(shape.vktTau);
    shapeParams[CROSS_SECTION_PARAM_INDEX.editCurveType] = toFiniteNumber(
      typeof shape.editCurveType === 'string' ? CURVE_TYPE_IDS[shape.editCurveType] : Number.NaN
    );
    shapeParams[CROSS_SECTION_PARAM_INDEX.ac25CockpitSide] =
      shape.cockpitSide === 'right' ? 2 : shape.cockpitSide === 'left' ? 1 : Number.NaN;

    const { points: filePoints } = resolveXsecFileData(shape, chordDivs);
    const filePointsArray = toAirfoilArray(filePoints);
    return wasmApi.generate_bor_mesh(
      CROSS_SECTION_TYPE_IDS[shape.type] ?? CROSS_SECTION_TYPE_IDS.four_series,
      shapeParams,
      filePointsArray,
      filePoints.length,
      chordDivs,
      Math.max(0, shape.width),
      Math.max(0, shape.height),
      design.diameter,
      design.angle
    );
  }

  /**
   * Builds the human mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {HumanAnthropometricParams} anthropometric
   * @param {HumanPoseParams} pose
   * @returns {object}
   */
  static buildHumanMesh(wasmApi, anthropometric, pose) {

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
    const mmPerUnit = lengthUnitToMm[anthropometric.lengthUnit] ?? 1;
    const mm2ux = mmPerUnit > 0 ? 1 / mmPerUnit : 1;
    const gender = anthropometric.gender === 'female' ? 1 : 0;
    const anthropometricArray = new Float32Array([
      gender,
      anthropometric.stature,
      anthropometric.bmi,
      anthropometric.sitFrac,
      anthropometric.age,
      mm2ux
    ]);
    const poseArray = new Float32Array([
      pose.rlSym ? 1 : 0,
      pose.wristRt,
      pose.forearmRt,
      pose.elbowRt,
      pose.shoulderAbadRt,
      pose.shoulderFeRt,
      pose.shoulderIeRt,
      pose.hipAbadRt,
      pose.hipFeRt,
      pose.kneeRt,
      pose.ankleRt,
      pose.wristLt,
      pose.forearmLt,
      pose.elbowLt,
      pose.shoulderAbadLt,
      pose.shoulderFeLt,
      pose.shoulderIeLt,
      pose.hipAbadLt,
      pose.hipFeLt,
      pose.kneeLt,
      pose.ankleLt,
      pose.back,
      pose.waist,
      pose.nod,
      pose.rotateHead
    ]);
    return wasmApi.generate_human_mesh(anthropometricArray, poseArray);
  }

  /**
   * Builds the duct mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {DuctDesignParams} design
   * @returns {object}
   */
  static buildDuctMesh(wasmApi, design) {
    const chordDivs = Math.max(4, Math.round(design.chordDivs ?? 16));
    const spineShapeRaw = Number(design.spine.shape);
    const spineShape = Number.isFinite(spineShapeRaw) ? Math.min(1, Math.max(-1, spineShapeRaw)) : 0;
    const thickness = Math.max(0, design.airfoil.thickness);
    const camber = design.airfoil.camber ?? 0;
    const camberLoc = design.airfoil.camberLoc ?? 0.2;
    const invert = !!design.airfoil.invert;
    return wasmApi.generate_duct_mesh(
      spineShape,
      design.spine.width,
      design.spine.height,
      design.airfoil.chord,
      thickness,
      camber,
      camberLoc,
      invert,
      chordDivs
    );
  }

  /**
   * Builds the propeller mesh from the current design in model coordinates.
   * @param {WasmApi} wasmApi
   * @param {PropDesignParams} design
   * @param {PropCurves} curves
   * @param {PropSectionState} sections
   * @param {PropMoreParams} more
   * @returns {object}
   */
  static buildPropMesh(
    wasmApi,
    design,
    curves,
    sections,
    more
  ) {
    const sectionCount = sections.sections.length;
    if(sectionCount < 2) {
      return { positions: new Float32Array(), indices: new Uint32Array(), loftPositions: new Float32Array() };
    }

    const sectionTypes = new Uint32Array(sectionCount);
    const sectionParams = new Float32Array(sectionCount * 7);
    const sectionAirfoilParams = new Float32Array(sectionCount * AIRFOIL_PARAM_STRIDE);
    const sectionFilePointCounts = new Uint32Array(sectionCount);

    /**
     * @type {number[]}
     */
    const sectionFilePoints = [];

    sections.sections.forEach((section, idx) => {
      const base = idx * 7;
      sectionParams[base] = section.radiusFrac;
      sectionParams[base + 1] = section.sectUTess;
      sectionParams[base + 2] = section.transform.deltaX;
      sectionParams[base + 3] = section.transform.deltaY;
      sectionParams[base + 4] = section.transform.theta;
      sectionParams[base + 5] = section.transform.scale;
      sectionParams[base + 6] = section.transform.shiftLE;

      const airfoil = section.airfoil;
      sectionTypes[idx] = CROSS_SECTION_TYPE_IDS[airfoil.type] ?? CROSS_SECTION_TYPE_IDS.four_series;
      const airfoilBase = idx * AIRFOIL_PARAM_STRIDE;
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.camber] = toFiniteNumber(airfoil.camber);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.camberLoc] = toFiniteNumber(airfoil.camberLoc);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.thickness] = toFiniteNumber(airfoil.thickness);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.sharpTE] =
        typeof airfoil.sharpTE === 'boolean' ? (airfoil.sharpTE ? 1 : 0) : Number.NaN;
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.superEllipseN] = toFiniteNumber(airfoil.superEllipseN);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.roundedRectRadius] = toFiniteNumber(
        airfoil.roundedRectRadius
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.thickLoc] = toFiniteNumber(airfoil.thickLoc);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.leRadiusIndex] = toFiniteNumber(airfoil.leRadiusIndex);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.sixSeries] = toFiniteNumber(airfoil.sixSeries);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.sixSeriesA] = toFiniteNumber(airfoil.sixSeriesA);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeZCamber] = toFiniteNumber(airfoil.wedgeZCamber);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeSymmetric] =
        typeof airfoil.wedgeSymmetric === 'boolean' ? (airfoil.wedgeSymmetric ? 1 : 0) : Number.NaN;
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeThickLocLow] = toFiniteNumber(
        airfoil.wedgeThickLocLow
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeFlatUp] = toFiniteNumber(airfoil.wedgeFlatUp);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeFlatLow] = toFiniteNumber(airfoil.wedgeFlatLow);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeUForeUp] = toFiniteNumber(airfoil.wedgeUForeUp);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeUForeLow] = toFiniteNumber(airfoil.wedgeUForeLow);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeDuUp] = toFiniteNumber(airfoil.wedgeDuUp);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.wedgeDuLow] = toFiniteNumber(airfoil.wedgeDuLow);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.vktEpsilon] = toFiniteNumber(airfoil.vktEpsilon);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.vktKappa] = toFiniteNumber(airfoil.vktKappa);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.vktTau] = toFiniteNumber(airfoil.vktTau);
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseMaxWidthLoc] = toFiniteNumber(
        airfoil.generalFuseMaxWidthLoc
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseCornerRadius] = toFiniteNumber(
        airfoil.generalFuseCornerRadius
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseTopTanAngle] = toFiniteNumber(
        airfoil.generalFuseTopTanAngle
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseBottomTanAngle] = toFiniteNumber(
        airfoil.generalFuseBottomTanAngle
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseTopStrength] = toFiniteNumber(
        airfoil.generalFuseTopStrength
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseBottomStrength] = toFiniteNumber(
        airfoil.generalFuseBottomStrength
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseUpperStrength] = toFiniteNumber(
        airfoil.generalFuseUpperStrength
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.generalFuseLowerStrength] = toFiniteNumber(
        airfoil.generalFuseLowerStrength
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.editCurveType] = toFiniteNumber(
        typeof airfoil.editCurveType === 'string' ? CURVE_TYPE_IDS[airfoil.editCurveType] : Number.NaN
      );
      sectionAirfoilParams[airfoilBase + CROSS_SECTION_PARAM_INDEX.ac25CockpitSide] =
        airfoil.cockpitSide === 'right' ? 2 : airfoil.cockpitSide === 'left' ? 1 : Number.NaN;

      const fileData = resolveAirfoilFileData(airfoil, design.chordDivs);
      sectionFilePointCounts[idx] = fileData.points.length;
      for(let p = 0; p < fileData.points.length; p += 1) {
        const point = fileData.points[p];
        sectionFilePoints.push(point.x, point.z);
      }
    });

    const curveTypes = new Uint32Array(PROP_CURVE_KEYS.length);
    const curvePointCounts = new Uint32Array(PROP_CURVE_KEYS.length);

    /**
     * @type {number[]}
     */
    const curvePoints = [];
    PROP_CURVE_KEYS.forEach((key, idx) => {
      const curve = curves[key];
      curveTypes[idx] = CURVE_TYPE_IDS[curve.type] ?? CURVE_TYPE_IDS.linear;
      curvePointCounts[idx] = curve.points.length;
      curve.points.forEach((point) => {
        curvePoints.push(point.r, point.value);
      });
    });

    const baseParams = [
      design.diameter,
      design.numBlades,
      design.rotate,
      design.beta34,
      design.feather,
      design.useBeta34 ? 1 : 0,
      design.precone,
      design.construct,
      design.featherAxis,
      design.featherOffset,
      design.reverse ? 1 : 0,
      design.propMode === 'both' ? 1 : design.propMode === 'disk' ? 2 : 0,
      design.cylindricalSections ? 1 : 0,
      more.foldAngle,
      more.radFoldAxis,
      more.axialFoldAxis,
      more.offsetFoldAxis,
      more.azimuthFoldDir,
      more.elevationFoldDir
    ];
    const propParams = new Float32Array(baseParams);

    const mesh = wasmApi.generate_prop_mesh(
      sectionTypes,
      sectionParams,
      sectionAirfoilParams,
      new Float32Array(sectionFilePoints),
      sectionFilePointCounts,
      sectionCount,
      design.chordDivs,
      curveTypes,
      curvePointCounts,
      new Float32Array(curvePoints),
      propParams
    );

    return {
      positions: mesh.positions,
      indices: mesh.indices,
      // The actuator disk is appended after all blade faces by the WASM generator.
      physicalIndexCount: mesh.indices.length - (design.propMode === 'both'
        ? wasmApi.generate_disk_mesh(design.diameter).indices.length : 0),
      // Section wires follow the original rows, before the shading copies and optional disk.
      loftPositions: mesh.positions.subarray(0, mesh.loftVertexCount * 3)
    };
  }
}

const {
  toFiniteNumber,
  resolveAirfoilFileData,
  resolveXsecFileData,
  writeCrossSectionShapeParams,
  buildRocketCrossSectionPoints
} = WEBVSP_GEOMETRY_MESH_BUILDER;

export const {
  buildWingMeshFromSections,
  buildFuselageMeshFromSections,
  buildRocketBodyMesh,
  buildRocketBodySectionRows,
  buildRocketBodyInnerSectionRows,
  buildPlaneMesh,
  buildImagePlaneMesh,
  buildBoxMesh,
  buildSphereMesh,
  buildCylinderMesh,
  buildConeMesh,
  buildDiskMesh,
  buildEllipsoidMesh,
  buildPodMesh,
  buildBorMesh,
  buildHumanMesh,
  buildDuctMesh,
  buildPropMesh
} = WEBVSP_GEOMETRY_MESH_BUILDER;
