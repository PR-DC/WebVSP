/**
 * @file WebVSP types module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type * as THREE from 'three';
import type { GeometryState } from './ui/geometry-browser-panel.js';
import type { GeometryType } from './geometry/geometry-types.js';

export type DisplayMode = 'solid' | 'wireframe' | 'shaded-wire';
export type CameraMode = 'perspective' | 'orthographic';
export type ThemeName = 'dark' | 'light';

export type ColorRgb = {
  r: number;
  g: number;
  b: number;
};

export type GeometryMaterial = {
  name: string;
  ambient: ColorRgb;
  diffuse: ColorRgb;
  specular: ColorRgb;
  emissive: ColorRgb;
  alpha: number;
  shininess: number;
};

export type GeometryAppearance = {
  wireColor: string;
  material: GeometryMaterial;
};

export type SixSeriesVariant = 'standard' | 'a';

export type MassProps = {
  density: number;
  massArea: number;
  shell: boolean;
  priority: number;
  pointMass: number;
  cgX: number;
  cgY: number;
  cgZ: number;
  ixx: number;
  iyy: number;
  izz: number;
  ixy: number;
  ixz: number;
  iyz: number;
  mass: number;
  volume: number;
  area: number;
};

export type SymmetryParams = {
  planarXY: boolean;
  planarXZ: boolean;
  planarYZ: boolean;
  axialAxis: 'none' | 'x' | 'y' | 'z';
  axialCount: number;
};

export type XFormParams = {
  xLoc: number;
  yLoc: number;
  zLoc: number;
  xRot: number;
  yRot: number;
  zRot: number;
  rotOriginX: number;
  scale: number;
  symmetry: SymmetryParams;
};

export type GeometryRender = {
  group: THREE.Group;
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  baseMaterial?: THREE.MeshPhongMaterial | THREE.MeshBasicMaterial;
  wireMaterial?: THREE.MeshBasicMaterial;
  wire?: THREE.LineSegments;
  sectionWires?: THREE.Object3D[];
  sectionRows?: Float32Array[];
  sectionBox?: THREE.LineSegments;
  skinGuides?: THREE.Object3D[];
  skinGuideRows?: Float32Array[];
  skinGuidesEnabled?: boolean;
  activeSectionIndex?: number | null;
  activeSectionEnabled?: boolean;
  activeSectionBoxIndex?: number | null;
  activeSectionBoxEnabled?: boolean;
  displayMode?: DisplayMode | null;
  symmetry: THREE.Object3D[];
  wireColor?: string;
  materialParams?: GeometryMaterial;
  materialMode?: 'lit' | 'unlit';
  texture?: THREE.Texture | null;
  textureSrc?: string | null;
};

export type AirfoilType =
  | 'four_series'
  | 'four_digit_mod'
  | 'five_digit'
  | 'five_digit_mod'
  | 'six_series'
  | 'one_six_series'
  | 'sixteen_series'
  | 'biconvex'
  | 'wedge'
  | 'cst_airfoil'
  | 'vkt_airfoil'
  | 'point'
  | 'circle'
  | 'ellipse'
  | 'super_ellipse'
  | 'rounded_rectangle'
  | 'general_fuse'
  | 'file_fuse'
  | 'edit_curve'
  | 'ac25_773'
  | 'af_file';

export type AirfoilParams = {
  type: AirfoilType;
  thickness?: number;
  camber?: number;
  camberLoc?: number;
  sharpTE?: boolean;
  superEllipseN?: number;
  roundedRectRadius?: number;
  thickLoc?: number;
  leRadiusIndex?: number;
  sixSeries?: number;
  sixSeriesA?: number;
  sixSeriesVariant?: SixSeriesVariant;
  wedgeZCamber?: number;
  wedgeSymmetric?: boolean;
  wedgeThickLocLow?: number;
  wedgeFlatUp?: number;
  wedgeFlatLow?: number;
  wedgeUForeUp?: number;
  wedgeUForeLow?: number;
  wedgeDuUp?: number;
  wedgeDuLow?: number;
  vktEpsilon?: number;
  vktKappa?: number;
  vktTau?: number;
  cstDegreeUpper?: number | null;
  cstDegreeLower?: number | null;
  cstUpper?: number[] | null;
  cstLower?: number[] | null;
  generalFuseMaxWidthLoc?: number;
  generalFuseCornerRadius?: number;
  generalFuseTopTanAngle?: number;
  generalFuseBottomTanAngle?: number;
  generalFuseTopStrength?: number;
  generalFuseBottomStrength?: number;
  generalFuseUpperStrength?: number;
  generalFuseLowerStrength?: number;
  editCurveType?: CurveType;
  editCurvePoints?: Array<{ x: number; z: number }> | null;
  cockpitSide?: 'left' | 'right';
  fileName?: string | null;
  filePoints?: Array<{ x: number; z: number }> | null;
};

export type CrossSectionType = AirfoilType | 'general_fuse' | 'file_fuse' | 'edit_curve' | 'ac25_773';

export type CrossSectionParams = {
  type: CrossSectionType;
  width: number;
  height: number;
  thickness?: number;
  camber?: number;
  camberLoc?: number;
  sharpTE?: boolean;
  superEllipseN?: number;
  roundedRectRadius?: number;
  thickLoc?: number;
  leRadiusIndex?: number;
  sixSeries?: number;
  sixSeriesA?: number;
  sixSeriesVariant?: SixSeriesVariant;
  wedgeZCamber?: number;
  wedgeSymmetric?: boolean;
  wedgeThickLocLow?: number;
  wedgeFlatUp?: number;
  wedgeFlatLow?: number;
  wedgeUForeUp?: number;
  wedgeUForeLow?: number;
  wedgeDuUp?: number;
  wedgeDuLow?: number;
  vktEpsilon?: number;
  vktKappa?: number;
  vktTau?: number;
  cstDegreeUpper?: number | null;
  cstDegreeLower?: number | null;
  cstUpper?: number[] | null;
  cstLower?: number[] | null;
  generalFuseMaxWidthLoc?: number;
  generalFuseCornerRadius?: number;
  generalFuseTopTanAngle?: number;
  generalFuseBottomTanAngle?: number;
  generalFuseTopStrength?: number;
  generalFuseBottomStrength?: number;
  generalFuseUpperStrength?: number;
  generalFuseLowerStrength?: number;
  editCurveType?: CurveType;
  editCurvePoints?: Array<{ x: number; z: number }> | null;
  cockpitSide?: 'left' | 'right';
  fileName?: string | null;
  filePoints?: Array<{ x: number; z: number }> | null;
};

export type WingParams = {
  span: number;
  rootChord: number;
  tipChord: number;
  sweep: number;
  dihedral: number;
  twist: number;
  twistLoc: number;
  camber: number;
  camberLoc: number;
  thickness: number;
  sharpTE: boolean;
  chordDivs: number;
  spanDivs: number;
};

export type WingSection = {
  id: string;
  name: string;
  span: number;
  rootChord: number;
  tipChord: number;
  sweep: number;
  sweepLoc: number;
  secSweepLoc: number;
  dihedral: number;
  twist: number;
  twistLoc: number;
  sectUTess: number;
};

export type WingSectionNumericKey =
  | 'span'
  | 'rootChord'
  | 'tipChord'
  | 'sweep'
  | 'sweepLoc'
  | 'secSweepLoc'
  | 'dihedral'
  | 'twist'
  | 'twistLoc';

export type WingSectionState = {
  sections: WingSection[];
  activeIndex: number;
  clipboard: WingSection | null;
};

export type AirfoilsState = {
  sections: AirfoilParams[];
  activeIndex: number;
};

export type FuselageDesignParams = {
  length: number;
  chordDivs: number;
};

export type BoxDesignParams = {
  length: number;
  breadth: number;
  height: number;
};

export type ConeDesignParams = {
  height: number;
  diameter: number;
};

export type DiskDesignParams = {
  diameter: number;
};

export type EllipsoidDesignParams = {
  aRadius: number;
  bRadius: number;
  cRadius: number;
};

export type PodDesignParams = {
  length: number;
  fineRatio: number;
};

export type BorDesignParams = {
  diameter: number;
  angle: number;
};

export type HumanLengthUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft' | 'yd';
export type HumanMassUnit = 'g' | 'kg' | 'tonne' | 'lbm' | 'slug' | 'lbfsec2in';
export type HumanGender = 'male' | 'female';
export type HumanPresetPose = 'standing' | 'sitting';

export type HumanAnthropometricParams = {
  lengthUnit: HumanLengthUnit;
  massUnit: HumanMassUnit;
  gender: HumanGender;
  stature: number;
  staturePct: number;
  bmi: number;
  bmiPct: number;
  mass: number;
  volume: number;
  autoDensity: boolean;
  age: number;
  sitFrac: number;
  showSkeleton: boolean;
};

export type HumanPoseParams = {
  presetPose: HumanPresetPose;
  rlSym: boolean;
  wristRt: number;
  forearmRt: number;
  elbowRt: number;
  shoulderAbadRt: number;
  shoulderFeRt: number;
  shoulderIeRt: number;
  hipAbadRt: number;
  hipFeRt: number;
  kneeRt: number;
  ankleRt: number;
  wristLt: number;
  forearmLt: number;
  elbowLt: number;
  shoulderAbadLt: number;
  shoulderFeLt: number;
  shoulderIeLt: number;
  hipAbadLt: number;
  hipFeLt: number;
  kneeLt: number;
  ankleLt: number;
  back: number;
  waist: number;
  nod: number;
  rotateHead: number;
};

export type DuctSpineParams = {
  width: number;
  height: number;
  shape: number;
};

export type DuctAirfoilParams = {
  chord: number;
  thickness: number;
  camber: number;
  camberLoc: number;
  invert: boolean;
};

export type DuctDesignParams = {
  spine: DuctSpineParams;
  airfoil: DuctAirfoilParams;
  chordDivs: number;
};

export type PropMode = 'blades' | 'both' | 'disk';
export type CurveType = 'linear' | 'pchip' | 'cedit' | 'approx_cedit';
export type CurvePoint = {
  r: number;
  value: number;
};
export type Curve = {
  type: CurveType;
  points: CurvePoint[];
};

export type PropCurves = {
  chord: Curve;
  twist: Curve;
  rake: Curve;
  skew: Curve;
  sweep: Curve;
  axial: Curve;
  tangential: Curve;
  thickness: Curve;
  cli: Curve;
};

export type PropSectionTransform = {
  deltaX: number;
  deltaY: number;
  theta: number;
  scale: number;
  shiftLE: number;
};

export type PropSection = {
  id: string;
  name: string;
  radiusFrac: number;
  sectUTess: number;
  airfoil: AirfoilParams;
  transform: PropSectionTransform;
};

export type PropSectionState = {
  sections: PropSection[];
  activeIndex: number;
  clipboard: PropSection | null;
};

export type PropDesignParams = {
  diameter: number;
  numBlades: number;
  rotate: number;
  beta34: number;
  feather: number;
  useBeta34: boolean;
  precone: number;
  construct: number;
  featherAxis: number;
  featherOffset: number;
  reverse: boolean;
  cylindricalSections: boolean;
  propMode: PropMode;
  afLimit: number;
  chordDivs: number;
};

export type PropMoreParams = {
  foldAngle: number;
  radFoldAxis: number;
  axialFoldAxis: number;
  offsetFoldAxis: number;
  azimuthFoldDir: number;
  elevationFoldDir: number;
};
export type SkinControl = {
  angle: number;
  slew: number;
  strength: number;
  curvature: number;
  angleSet: boolean;
  slewSet: boolean;
  strengthSet: boolean;
  curvatureSet: boolean;
};

export type SkinSide = {
  continuity: number;
  left: SkinControl;
  right: SkinControl;
  equal: {
    angle: boolean;
    slew: boolean;
    strength: boolean;
    curvature: boolean;
  };
};

export type SkinningParams = {
  allSym: boolean;
  tbSym: boolean;
  rlSym: boolean;
  top: SkinSide;
  right: SkinSide;
  bottom: SkinSide;
  left: SkinSide;
};

export type XSec = {
  id: string;
  name: string;
  xLoc: number;
  yLoc: number;
  zLoc: number;
  sectUTess: number;
  shape: CrossSectionParams;
  skinning: SkinningParams;
};

export type XSecState = {
  sections: XSec[];
  activeIndex: number;
  clipboard: XSec | null;
};

export type ImageGeometryData = {
  src: string | null;
  fileName: string | null;
  width: number;
  height: number;
  keepAspect: boolean;
  imageAspect: number | null;
};

export type ExternalGeometryData = {
  format: 'stl' | 'glb';
  fileName: string | null;
  positions: number[];
  indices: number[];
};

export type WingGeometryData = {
  plan: WingParams;
  sections: WingSectionState;
  airfoils: AirfoilsState;
};

export type FuselageGeometryData = {
  design: FuselageDesignParams;
  xsecs: XSecState;
};

export type BoxGeometryData = {
  design: BoxDesignParams;
};

export type ConeGeometryData = {
  design: ConeDesignParams;
};

export type DiskGeometryData = {
  design: DiskDesignParams;
};

export type EllipsoidGeometryData = {
  design: EllipsoidDesignParams;
};

export type PodGeometryData = {
  design: PodDesignParams;
};

export type BorGeometryData = {
  design: BorDesignParams;
  xsecs: XSecState;
};

export type HumanGeometryData = {
  anthropometric: HumanAnthropometricParams;
  pose: HumanPoseParams;
};

export type DuctGeometryData = {
  design: DuctDesignParams;
};

export type PropGeometryData = {
  design: PropDesignParams;
  curves: PropCurves;
  sections: PropSectionState;
  more: PropMoreParams;
};

export type WvspGeometryData = {
  type?: GeometryType;
  xform?: XFormParams;
  appearance?: GeometryAppearance;
  massProps?: MassProps;
  wing?: WingGeometryData;
  fuselage?: FuselageGeometryData;
  box?: BoxGeometryData;
  cone?: ConeGeometryData;
  disk?: DiskGeometryData;
  ellipsoid?: EllipsoidGeometryData;
  pod?: PodGeometryData;
  bor?: BorGeometryData;
  human?: HumanGeometryData;
  duct?: DuctGeometryData;
  prop?: PropGeometryData;
  image?: ImageGeometryData;
  external?: ExternalGeometryData;
};

export type WvspFile = {
  version: 1;
  tree: GeometryState;
  geometries: Record<string, WvspGeometryData>;
  displayMode?: DisplayMode;
};

export type WasmApi = {
  default: () => Promise<void>;
  build_cross_section_points: (
    crossSectionType: string,
    chordDivs: number,
    camber: number,
    camberLoc: number,
    thickness: number,
    sharpTE: boolean,
    superN: number,
    roundedRadius: number,
    filePoints: Float32Array
  ) => Float32Array;
  generate_wing_mesh_with_sections: (
    airfoilTypes: Uint32Array,
    airfoilParams: Float32Array,
    airfoilFilePoints: Float32Array,
    airfoilFilePointCounts: Uint32Array,
    airfoilCount: number,
    chordDivs: number,
    sectionParams: Float32Array,
    sectionCount: number,
    spanDivs: Uint32Array
  ) => { positions: Float32Array; indices: Uint32Array };
  generate_fuselage_mesh_with_sections: (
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
  ) => {
    positions: Float32Array;
    indices: Uint32Array;
    skinDefaults?: Float32Array;
    skinGuides?: Float32Array;
  };
  generate_box_mesh: (
    length: number,
    breadth: number,
    height: number
  ) => { positions: Float32Array; indices: Uint32Array };
  generate_cone_mesh: (height: number, diameter: number) => { positions: Float32Array; indices: Uint32Array };
  generate_disk_mesh: (diameter: number) => { positions: Float32Array; indices: Uint32Array };
  generate_ellipsoid_mesh: (
    aRadius: number,
    bRadius: number,
    cRadius: number
  ) => { positions: Float32Array; indices: Uint32Array };
  generate_pod_mesh: (length: number, fineRatio: number) => { positions: Float32Array; indices: Uint32Array };
  generate_bor_mesh: (
    crossSectionType: number,
    xsecShapeParams: Float32Array,
    xsecFilePoints: Float32Array,
    xsecFilePointCount: number,
    chordDivs: number,
    width: number,
    height: number,
    diameter: number,
    angle: number
  ) => { positions: Float32Array; indices: Uint32Array };
  generate_duct_mesh: (
    spineShape: number,
    spineWidth: number,
    spineHeight: number,
    chord: number,
    thickness: number,
    camber: number,
    camberLoc: number,
    invert: boolean,
    chordDivs: number
  ) => { positions: Float32Array; indices: Uint32Array };
  generate_prop_mesh: (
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
  ) => { positions: Float32Array; indices: Uint32Array };
  evaluate_curve_value: (curveType: number, points: Float32Array, r: number) => number;
  evaluate_curve_deriv: (curveType: number, points: Float32Array, r: number) => number;
  generate_human_mesh: (
    anthropometric: Float32Array,
    pose: Float32Array
  ) => {
    positions: Float32Array;
    indices: Uint32Array;
    volume: number;
    skeletonPositions: Float32Array;
    skeletonIndices: Uint32Array;
  };
  init_human_data: (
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
  ) => boolean;
};
