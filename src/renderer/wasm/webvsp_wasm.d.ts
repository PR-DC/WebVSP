/**
 * @file WebVSP webvsp wasm type declarations
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

export {};

declare module './wasm/webvsp_wasm.js' {
  export default function init(): Promise<void>;
  export function build_cross_section_points(
    crossSectionType: string,
    chordDivs: number,
    camber: number,
    camberLoc: number,
    thickness: number,
    sharpTE: boolean,
    superN: number,
    roundedRadius: number,
    filePoints: Float32Array
  ): Float32Array;
  export function generate_wing_mesh_with_sections(
    airfoilTypes: Uint32Array,
    airfoilParams: Float32Array,
    airfoilFilePoints: Float32Array,
    airfoilFilePointCounts: Uint32Array,
    airfoilCount: number,
    chordDivs: number,
    sectionParams: Float32Array,
    sectionCount: number,
    spanDivs: Uint32Array
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_fuselage_mesh_with_sections(
    xsecTypes: Uint32Array,
    xsecShapeParams: Float32Array,
    xsecFilePoints: Float32Array,
    xsecFilePointCounts: Uint32Array,
    xsecCount: number,
    chordDivs: number,
    xsecParams: Float32Array,
    spanDivs: Uint32Array,
    skinValues: Float32Array,
    skinFlags: Uint32Array
  ): {
    positions: Float32Array;
    indices: Uint32Array;
    skinDefaults?: Float32Array;
    skinGuides?: Float32Array;
  };
  export function generate_box_mesh(
    length: number,
    breadth: number,
    height: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_cone_mesh(
    height: number,
    diameter: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_disk_mesh(diameter: number): { positions: Float32Array; indices: Uint32Array };
  export function generate_ellipsoid_mesh(
    aRadius: number,
    bRadius: number,
    cRadius: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_pod_mesh(
    length: number,
    fineRatio: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_bor_mesh(
    crossSectionType: number,
    xsecShapeParams: Float32Array,
    xsecFilePoints: Float32Array,
    xsecFilePointCount: number,
    chordDivs: number,
    width: number,
    height: number,
    diameter: number,
    angle: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_human_mesh(
    anthropometric: Float32Array,
    pose: Float32Array
  ): {
    positions: Float32Array;
    indices: Uint32Array;
    volume: number;
    skeletonPositions: Float32Array;
    skeletonIndices: Uint32Array;
  };
  export function init_human_data(
    maleCoeffs: Float32Array,
    femaleCoeffs: Float32Array,
    maleSkelVerts: Float32Array,
    femaleSkelVerts: Float32Array,
    maleSkelPcs: Float32Array,
    femaleSkelPcs: Float32Array,
    maleHalfVerts: Float32Array,
    femaleHalfVerts: Float32Array,
    maleHalfPcs: Float32Array,
    femaleHalfPcs: Float32Array,
    skelIndex: Int32Array,
    halfTris: Int32Array
  ): boolean;
  export function generate_duct_mesh(
    spineShape: number,
    spineWidth: number,
    spineHeight: number,
    chord: number,
    thickness: number,
    camber: number,
    camberLoc: number,
    invert: boolean,
    chordDivs: number
  ): { positions: Float32Array; indices: Uint32Array };
  export function generate_prop_mesh(
    sectionTypes: Uint32Array,
    sectionParams: Float32Array,
    sectionAirfoilParams: Float32Array,
    sectionFilePoints: Float32Array,
    sectionFilePointCounts: Uint32Array,
    sectionCount: number,
    chordDivs: number,
    curveTypes: Uint32Array,
    curvePointCounts: Uint32Array,
    curvePoints: Float32Array,
    propParams: Float32Array
  ): { positions: Float32Array; indices: Uint32Array };
  export function evaluate_curve_value(curveType: number, points: Float32Array, r: number): number;
  export function evaluate_curve_deriv(curveType: number, points: Float32Array, r: number): number;
}
