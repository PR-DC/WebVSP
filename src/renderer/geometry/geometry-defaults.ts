/**
 * @file WebVSP geometry defaults module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type {
  AirfoilParams,
  CrossSectionParams,
  FuselageDesignParams,
  BoxDesignParams,
  ConeDesignParams,
  DiskDesignParams,
  EllipsoidDesignParams,
  PodDesignParams,
  BorDesignParams,
  HumanAnthropometricParams,
  HumanPoseParams,
  DuctDesignParams,
  PropCurves,
  PropDesignParams,
  PropMoreParams,
  PropSection,
  PropSectionState,
  SkinControl,
  SkinSide,
  SkinningParams,
  MassProps,
  XSec,
  XSecState,
  WingSection,
  WingSectionState,
  ImageGeometryData,
  WingParams,
  XFormParams
} from '../types.js';

let nextSectionId = 1;
let nextXSecId = 1;
let nextPropSectionId = 1;

export const allocateSectionId = () => {
  const id = nextSectionId;
  nextSectionId += 1;
  return { id: `sect-${id}`, number: id };
};

export const setNextSectionId = (value: number) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextSectionId = nextValue;
};

export const allocateXSecId = () => {
  const id = nextXSecId;
  nextXSecId += 1;
  return { id: `xsec-${id}`, number: id };
};

export const setNextXSecId = (value: number) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextXSecId = nextValue;
};

export const allocatePropSectionId = () => {
  const id = nextPropSectionId;
  nextPropSectionId += 1;
  return { id: `psec-${id}`, number: id };
};

export const setNextPropSectionId = (value: number) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextPropSectionId = nextValue;
};

export const wingDefaults: WingParams = {
  span: 9,
  rootChord: 4,
  tipChord: 1,
  sweep: 30,
  dihedral: 0,
  twist: 0,
  twistLoc: 0.25,
  camber: 0,
  camberLoc: 0.2,
  thickness: 0.1,
  sharpTE: true,
  chordDivs: 33,
  spanDivs: 31
};

export const fuselageDesignDefaults: FuselageDesignParams = {
  length: 30,
  chordDivs: 17
};

export const boxDesignDefaults: BoxDesignParams = {
  length: 5,
  breadth: 7,
  height: 3
};

export const coneDesignDefaults: ConeDesignParams = {
  height: 4,
  diameter: 8
};

export const diskDesignDefaults: DiskDesignParams = {
  diameter: 10
};

export const ellipsoidDesignDefaults: EllipsoidDesignParams = {
  aRadius: 1,
  bRadius: 1,
  cRadius: 1
};

export const podDesignDefaults: PodDesignParams = {
  length: 10,
  fineRatio: 15
};

export const borDesignDefaults: BorDesignParams = {
  diameter: 2,
  angle: 0
};

export const humanAnthropometricDefaults: HumanAnthropometricParams = {
  lengthUnit: 'm',
  massUnit: 'kg',
  gender: 'male',
  stature: 1.755,
  staturePct: 0.5,
  bmi: 20,
  bmiPct: 0.5,
  mass: 61.6,
  volume: 0,
  autoDensity: true,
  age: 30,
  sitFrac: 0.51,
  showSkeleton: false
};

export const humanPoseDefaults: HumanPoseParams = {
  presetPose: 'standing',
  rlSym: true,
  wristRt: 0,
  forearmRt: 0,
  elbowRt: 15,
  shoulderAbadRt: 0,
  shoulderFeRt: 0,
  shoulderIeRt: 0,
  hipAbadRt: 0.5,
  hipFeRt: 2.5,
  kneeRt: 0,
  ankleRt: 0,
  wristLt: 0,
  forearmLt: 0,
  elbowLt: 15,
  shoulderAbadLt: 15,
  shoulderFeLt: 1,
  shoulderIeLt: 0,
  hipAbadLt: 0.5,
  hipFeLt: 2.5,
  kneeLt: 0,
  ankleLt: 0,
  back: 0,
  waist: 0,
  nod: 0,
  rotateHead: 0
};

export const ductDesignDefaults: DuctDesignParams = {
  spine: {
    width: 1,
    height: 1,
    shape: 0
  },
  airfoil: {
    chord: 1,
    thickness: 0.2,
    camber: 0,
    camberLoc: 0.2,
    invert: false
  },
  chordDivs: 33
};

export const propDesignDefaults: PropDesignParams = {
  diameter: 30,
  numBlades: 3,
  rotate: 0,
  beta34: 20,
  feather: 0,
  useBeta34: true,
  precone: 0,
  construct: 0.5,
  featherAxis: 0.5,
  featherOffset: 0,
  reverse: false,
  cylindricalSections: false,
  propMode: 'blades',
  afLimit: 0.2,
  chordDivs: 33
};

const makePropCurve = (type: PropCurves['chord']['type'], points: Array<[number, number]>) => ({
  type,
  points: points.map(([r, value]) => ({ r, value }))
});

export const propCurvesDefaults: PropCurves = {
  chord: makePropCurve('cedit', [
    [0.2, 0.08],
    [0.3333333, 0.15],
    [0.4666667, 0.2],
    [0.6, 0.2],
    [0.7166667, 0.2],
    [0.8333333, 0.2],
    [0.95, 0.2],
    [0.9666667, 0.2],
    [0.9833333, 0.2],
    [1.0, 0.13]
  ]),
  twist: makePropCurve('pchip', [
    [0.2, 46.75],
    [0.75, 20],
    [1.0, 13]
  ]),
  rake: makePropCurve('linear', [
    [0.2, 0],
    [1.0, 0]
  ]),
  skew: makePropCurve('linear', [
    [0.2, 0],
    [1.0, 0]
  ]),
  sweep: makePropCurve('linear', [
    [0.2, 0],
    [1.0, 0]
  ]),
  axial: makePropCurve('linear', [
    [0.2, 0],
    [1.0, 0]
  ]),
  tangential: makePropCurve('linear', [
    [0.2, 0],
    [1.0, 0]
  ]),
  thickness: makePropCurve('cedit', [
    [0.2, 0.5],
    [0.2333333, 0.3],
    [0.2666667, 0.225],
    [0.3, 0.2],
    [0.4, 0.125],
    [0.5, 0.115],
    [0.6, 0.1],
    [0.7333333, 0.075],
    [0.8666667, 0.055],
    [1.0, 0.03]
  ]),
  cli: makePropCurve('cedit', [
    [0.2, 0],
    [0.2666667, 0.7],
    [0.3333333, 0.7],
    [0.4, 0.7],
    [0.4666667, 0.7],
    [0.5333333, 0.7],
    [0.6, 0.7],
    [0.7333333, 0.7],
    [0.8666667, 0.7],
    [1.0, 0.2]
  ])
};

export const propMoreDefaults: PropMoreParams = {
  foldAngle: 0,
  radFoldAxis: 0.2,
  axialFoldAxis: 0,
  offsetFoldAxis: 0,
  azimuthFoldDir: 0,
  elevationFoldDir: 0
};

export const massPropsDefaults: MassProps = {
  density: 1,
  massArea: 1,
  shell: false,
  priority: 0,
  pointMass: 0,
  cgX: 0,
  cgY: 0,
  cgZ: 0,
  ixx: 0,
  iyy: 0,
  izz: 0,
  ixy: 0,
  ixz: 0,
  iyz: 0,
  mass: 0,
  volume: 0,
  area: 0
};

export const imageDefaults: ImageGeometryData = {
  src: null,
  fileName: null,
  width: 10,
  height: 10,
  keepAspect: true,
  imageAspect: null
};

export const xformDefaults: XFormParams = {
  xLoc: 0,
  yLoc: 0,
  zLoc: 0,
  xRot: 0,
  yRot: 0,
  zRot: 0,
  rotOriginX: 0,
  scale: 1,
  symmetry: {
    planarXY: false,
    planarXZ: true,
    planarYZ: false,
    axialAxis: 'none',
    axialCount: 2
  }
};

export const airfoilDefaults: AirfoilParams = {
  type: 'four_series',
  thickness: 0.1,
  camber: 0,
  camberLoc: 0.2,
  sharpTE: true,
  superEllipseN: 2,
  roundedRectRadius: 0.1,
  thickLoc: 0.3,
  leRadiusIndex: 6,
  sixSeries: 63,
  sixSeriesA: 1,
  sixSeriesVariant: 'standard',
  wedgeZCamber: 0,
  wedgeSymmetric: true,
  wedgeThickLocLow: 0.5,
  wedgeFlatUp: 0,
  wedgeFlatLow: 0,
  wedgeUForeUp: 0.75,
  wedgeUForeLow: 0.25,
  wedgeDuUp: 0.1,
  wedgeDuLow: 0.1,
  vktEpsilon: 0.1,
  vktKappa: 0.1,
  vktTau: 10,
  cstDegreeUpper: null,
  cstDegreeLower: null,
  cstUpper: null,
  cstLower: null,
  generalFuseMaxWidthLoc: 0,
  generalFuseCornerRadius: 0,
  generalFuseTopTanAngle: 90,
  generalFuseBottomTanAngle: 90,
  generalFuseTopStrength: 0.83,
  generalFuseBottomStrength: 0.83,
  generalFuseUpperStrength: 0.83,
  generalFuseLowerStrength: 0.83,
  editCurveType: 'cedit',
  editCurvePoints: null,
  cockpitSide: 'left',
  fileName: null,
  filePoints: null
};

export const crossSectionDefaults: CrossSectionParams = {
  type: 'ellipse',
  width: 1,
  height: 1,
  thickness: 1,
  camber: 0,
  camberLoc: 0.2,
  sharpTE: true,
  superEllipseN: 2,
  roundedRectRadius: 0.1,
  thickLoc: 0.3,
  leRadiusIndex: 6,
  sixSeries: 63,
  sixSeriesA: 1,
  sixSeriesVariant: 'standard',
  wedgeZCamber: 0,
  wedgeSymmetric: true,
  wedgeThickLocLow: 0.5,
  wedgeFlatUp: 0,
  wedgeFlatLow: 0,
  wedgeUForeUp: 0.75,
  wedgeUForeLow: 0.25,
  wedgeDuUp: 0.1,
  wedgeDuLow: 0.1,
  vktEpsilon: 0.1,
  vktKappa: 0.1,
  vktTau: 10,
  cstDegreeUpper: null,
  cstDegreeLower: null,
  cstUpper: null,
  cstLower: null,
  generalFuseMaxWidthLoc: 0,
  generalFuseCornerRadius: 0,
  generalFuseTopTanAngle: 90,
  generalFuseBottomTanAngle: 90,
  generalFuseTopStrength: 0.83,
  generalFuseBottomStrength: 0.83,
  generalFuseUpperStrength: 0.83,
  generalFuseLowerStrength: 0.83,
  editCurveType: 'cedit',
  editCurvePoints: null,
  cockpitSide: 'left',
  fileName: null,
  filePoints: null
};

const createSkinControl = (): SkinControl => ({
  angle: 0,
  slew: 0,
  strength: 1,
  curvature: 0,
  angleSet: true,
  slewSet: true,
  strengthSet: true,
  curvatureSet: false
});

const cloneSkinControl = (source: SkinControl): SkinControl => ({
  angle: source.angle,
  slew: source.slew,
  strength: source.strength,
  curvature: source.curvature,
  angleSet: source.angleSet,
  slewSet: source.slewSet,
  strengthSet: source.strengthSet,
  curvatureSet: source.curvatureSet
});

const createSkinSide = (): SkinSide => ({
  continuity: 0,
  left: createSkinControl(),
  right: createSkinControl(),
  equal: {
    angle: true,
    slew: false,
    strength: false,
    curvature: false
  }
});

export const createSkinningParams = (): SkinningParams => ({
  allSym: false,
  tbSym: true,
  rlSym: true,
  top: createSkinSide(),
  right: createSkinSide(),
  bottom: createSkinSide(),
  left: createSkinSide()
});

export const cloneSkinningParams = (source: SkinningParams): SkinningParams => ({
  allSym: source.allSym,
  tbSym: source.tbSym,
  rlSym: source.rlSym,
  top: {
    continuity: source.top.continuity,
    left: cloneSkinControl(source.top.left),
    right: cloneSkinControl(source.top.right),
    equal: { ...source.top.equal }
  },
  right: {
    continuity: source.right.continuity,
    left: cloneSkinControl(source.right.left),
    right: cloneSkinControl(source.right.right),
    equal: { ...source.right.equal }
  },
  bottom: {
    continuity: source.bottom.continuity,
    left: cloneSkinControl(source.bottom.left),
    right: cloneSkinControl(source.bottom.right),
    equal: { ...source.bottom.equal }
  },
  left: {
    continuity: source.left.continuity,
    left: cloneSkinControl(source.left.left),
    right: cloneSkinControl(source.left.right),
    equal: { ...source.left.equal }
  }
});

export const createSectionFromWing = (params: WingParams, name?: string): WingSection => {
  const { id, number } = allocateSectionId();
  return {
    id,
    name: name ?? `Section ${number}`,
    span: params.span,
    rootChord: params.rootChord,
    tipChord: params.tipChord,
    sweep: params.sweep,
    sweepLoc: 0.25,
    secSweepLoc: 0.25,
    dihedral: params.dihedral,
    twist: params.twist,
    twistLoc: params.twistLoc,
    sectUTess: 16
  };
};

export const createSectionState = (params: WingParams): WingSectionState => ({
  sections: [createSectionFromWing(params, 'Section 1')],
  activeIndex: 0,
  clipboard: null
});

export const createSeedAirfoilParams = (params: WingParams): AirfoilParams => {
  const airfoil = cloneAirfoilDefaults();
  airfoil.thickness = params.thickness;
  airfoil.camber = params.camber;
  airfoil.camberLoc = params.camberLoc;
  airfoil.sharpTE = params.sharpTE;
  return airfoil;
};

export const createPropSection = ({
  radiusFrac,
  sectUTess = 12,
  airfoil,
  name
}: {
  radiusFrac: number;
  sectUTess?: number;
  airfoil: AirfoilParams;
  name?: string;
}): PropSection => {
  const { id, number } = allocatePropSectionId();
  return {
    id,
    name: name ?? `Section ${number}`,
    radiusFrac,
    sectUTess,
    airfoil: cloneAirfoilParams(airfoil),
    transform: {
      deltaX: 0,
      deltaY: 0,
      theta: 0,
      scale: 1,
      shiftLE: 0
    }
  };
};

export const createPropSectionState = (): PropSectionState => {
  const rootAirfoil = cloneAirfoilDefaults();
  rootAirfoil.type = 'ellipse';
  rootAirfoil.thickness = 0.5;
  const midAirfoil = cloneAirfoilDefaults();
  midAirfoil.type = 'sixteen_series';
  midAirfoil.thickness = 0.14407;
  midAirfoil.camber = 0.7;
  const tipAirfoil = cloneAirfoilDefaults();
  tipAirfoil.type = 'sixteen_series';
  tipAirfoil.thickness = 0.03;
  tipAirfoil.camber = 0.2;
  const rootSection = createPropSection({ radiusFrac: 0.2, airfoil: rootAirfoil, name: 'Section 1' });
  rootSection.transform.scale = 1.2;
  return {
    sections: [
      rootSection,
      createPropSection({ radiusFrac: 0.4, airfoil: midAirfoil, name: 'Section 2' }),
      createPropSection({ radiusFrac: 1.0, airfoil: tipAirfoil, name: 'Section 3' })
    ],
    activeIndex: 0,
    clipboard: null
  };
};

export const cloneWingPlanDefaults = (): WingParams => ({ ...wingDefaults });

export const createXSec = ({
  xLoc,
  yLoc = 0,
  zLoc = 0,
  width,
  height,
  type,
  sectUTess = 16,
  name
}: {
  xLoc: number;
  yLoc?: number;
  zLoc?: number;
  width: number;
  height: number;
  type: CrossSectionParams['type'];
  sectUTess?: number;
  name?: string;
}): XSec => {
  const { id, number } = allocateXSecId();
  const shape = cloneCrossSectionDefaults();
  shape.type = type;
  shape.width = width;
  shape.height = height;
  return {
    id,
    name: name ?? `XSec ${number}`,
    xLoc,
    yLoc,
    zLoc,
    sectUTess,
    shape,
    skinning: createSkinningParams()
  };
};

export const createFuselageXSecState = (): XSecState => {
  const sections = [
    createXSec({ xLoc: 0, width: 0, height: 0, type: 'point' }),
    createXSec({ xLoc: 0.25, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 0.5, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 0.75, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 1.0, width: 0, height: 0, type: 'point' })
  ];
  const applyEndSkin = (section: XSec, angle: number) => {
    section.skinning.top.left.angle = angle;
    section.skinning.top.left.strength = 0.75;
    section.skinning.right.left.angle = angle;
    section.skinning.right.left.strength = 0.75;
  };
  if(sections.length > 0) {
    applyEndSkin(sections[0], 45);
    applyEndSkin(sections[sections.length - 1], -45);
  }
  return {
    sections,
    activeIndex: 0,
    clipboard: null
  };
};

export const createBorXSecState = (): XSecState => ({
  sections: [createXSec({ xLoc: 0, width: 1, height: 1, type: 'circle' })],
  activeIndex: 0,
  clipboard: null
});

export const cloneFuselageDesignDefaults = (): FuselageDesignParams => ({
  ...fuselageDesignDefaults
});

export const cloneBoxDesignDefaults = (): BoxDesignParams => ({
  ...boxDesignDefaults
});

export const cloneConeDesignDefaults = (): ConeDesignParams => ({
  ...coneDesignDefaults
});

export const cloneDiskDesignDefaults = (): DiskDesignParams => ({
  ...diskDesignDefaults
});

export const cloneEllipsoidDesignDefaults = (): EllipsoidDesignParams => ({
  ...ellipsoidDesignDefaults
});

export const clonePodDesignDefaults = (): PodDesignParams => ({
  ...podDesignDefaults
});

export const cloneBorDesignDefaults = (): BorDesignParams => ({
  ...borDesignDefaults
});

export const clonePropDesignDefaults = (): PropDesignParams => ({
  ...propDesignDefaults
});

const clonePropCurve = (curve: PropCurves['chord']): PropCurves['chord'] => ({
  type: curve.type,
  points: curve.points.map((point) => ({ ...point }))
});

export const clonePropCurvesDefaults = (): PropCurves => ({
  chord: clonePropCurve(propCurvesDefaults.chord),
  twist: clonePropCurve(propCurvesDefaults.twist),
  rake: clonePropCurve(propCurvesDefaults.rake),
  skew: clonePropCurve(propCurvesDefaults.skew),
  sweep: clonePropCurve(propCurvesDefaults.sweep),
  axial: clonePropCurve(propCurvesDefaults.axial),
  tangential: clonePropCurve(propCurvesDefaults.tangential),
  thickness: clonePropCurve(propCurvesDefaults.thickness),
  cli: clonePropCurve(propCurvesDefaults.cli)
});

export const clonePropMoreDefaults = (): PropMoreParams => ({
  foldAngle: propMoreDefaults.foldAngle,
  radFoldAxis: propMoreDefaults.radFoldAxis,
  axialFoldAxis: propMoreDefaults.axialFoldAxis,
  offsetFoldAxis: propMoreDefaults.offsetFoldAxis,
  azimuthFoldDir: propMoreDefaults.azimuthFoldDir,
  elevationFoldDir: propMoreDefaults.elevationFoldDir
});

export const cloneMassPropsDefaults = (): MassProps => ({
  ...massPropsDefaults
});

export const cloneHumanAnthropometricDefaults = (): HumanAnthropometricParams => ({
  ...humanAnthropometricDefaults
});

export const cloneHumanPoseDefaults = (): HumanPoseParams => ({
  ...humanPoseDefaults
});

export const cloneDuctDesignDefaults = (): DuctDesignParams => ({
  spine: { ...ductDesignDefaults.spine },
  airfoil: { ...ductDesignDefaults.airfoil },
  chordDivs: ductDesignDefaults.chordDivs
});

const cloneXSec = (source: XSec): XSec => ({
  ...source,
  shape: cloneCrossSectionParams(source.shape),
  skinning: cloneSkinningParams(source.skinning)
});

const clonePropSection = (source: PropSection): PropSection => ({
  ...source,
  airfoil: cloneAirfoilParams(source.airfoil),
  transform: { ...source.transform }
});

export const cloneXSecState = (source: XSecState): XSecState => ({
  sections: source.sections.map((section) => cloneXSec(section)),
  activeIndex: Math.min(Math.max(source.activeIndex, 0), Math.max(0, source.sections.length - 1)),
  clipboard: source.clipboard ? cloneXSec(source.clipboard) : null
});

export const clonePropSectionState = (source: PropSectionState): PropSectionState => ({
  sections: source.sections.map((section) => clonePropSection(section)),
  activeIndex: Math.min(Math.max(source.activeIndex, 0), Math.max(0, source.sections.length - 1)),
  clipboard: source.clipboard ? clonePropSection(source.clipboard) : null
});

export const cloneImageDefaults = (): ImageGeometryData => ({
  ...imageDefaults
});

export const cloneXformDefaults = (): XFormParams => ({
  ...xformDefaults,
  symmetry: {
    planarXY: false,
    planarXZ: false,
    planarYZ: false,
    axialAxis: 'none',
    axialCount: xformDefaults.symmetry.axialCount
  }
});

export const cloneWingXformDefaults = (): XFormParams => ({
  ...xformDefaults,
  symmetry: { ...xformDefaults.symmetry }
});

export const cloneAirfoilDefaults = (): AirfoilParams => ({
  ...airfoilDefaults,
  cstUpper: airfoilDefaults.cstUpper ? [...airfoilDefaults.cstUpper] : null,
  cstLower: airfoilDefaults.cstLower ? [...airfoilDefaults.cstLower] : null,
  editCurvePoints: null,
  filePoints: null
});

export const cloneAirfoilParams = (source: AirfoilParams): AirfoilParams => ({
  ...source,
  cstUpper: source.cstUpper ? [...source.cstUpper] : null,
  cstLower: source.cstLower ? [...source.cstLower] : null,
  editCurvePoints: source.editCurvePoints ? source.editCurvePoints.map((pt) => ({ ...pt })) : null,
  filePoints: source.filePoints ? source.filePoints.map((pt) => ({ ...pt })) : null
});

export const cloneCrossSectionDefaults = (): CrossSectionParams => ({
  ...crossSectionDefaults,
  cstUpper: crossSectionDefaults.cstUpper ? [...crossSectionDefaults.cstUpper] : null,
  cstLower: crossSectionDefaults.cstLower ? [...crossSectionDefaults.cstLower] : null,
  editCurvePoints: null,
  filePoints: null
});

export const cloneCrossSectionParams = (source: CrossSectionParams): CrossSectionParams => ({
  ...source,
  cstUpper: source.cstUpper ? [...source.cstUpper] : null,
  cstLower: source.cstLower ? [...source.cstLower] : null,
  editCurvePoints: source.editCurvePoints ? source.editCurvePoints.map((pt) => ({ ...pt })) : null,
  filePoints: source.filePoints ? source.filePoints.map((pt) => ({ ...pt })) : null
});
