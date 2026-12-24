/**
 * @file WebVSP geometry defaults module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').AirfoilParams} AirfoilParams */
/** @typedef {import('../types.js').CrossSectionParams} CrossSectionParams */
/** @typedef {import('../types.js').FuselageDesignParams} FuselageDesignParams */
/** @typedef {import('../types.js').RocketBodyDesignParams} RocketBodyDesignParams */
/** @typedef {import('../types.js').SphereDesignParams} SphereDesignParams */
/** @typedef {import('../types.js').BoxDesignParams} BoxDesignParams */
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
/** @typedef {import('../types.js').PropCurves} PropCurves */
/** @typedef {import('../types.js').PropDesignParams} PropDesignParams */
/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */
/** @typedef {import('../types.js').PropSection} PropSection */
/** @typedef {import('../types.js').PropSectionState} PropSectionState */
/** @typedef {import('../types.js').SkinControl} SkinControl */
/** @typedef {import('../types.js').SkinSide} SkinSide */
/** @typedef {import('../types.js').SkinningParams} SkinningParams */
/** @typedef {import('../types.js').MassProps} MassProps */
/** @typedef {import('../types.js').XSec} XSec */
/** @typedef {import('../types.js').XSecState} XSecState */
/** @typedef {import('../types.js').WingSection} WingSection */
/** @typedef {import('../types.js').WingSectionState} WingSectionState */
/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */
/** @typedef {import('../types.js').WingParams} WingParams */
/** @typedef {import('../types.js').XFormParams} XFormParams */

let nextSectionId = 1;
let nextXSecId = 1;
let nextPropSectionId = 1;

export const allocateSectionId = () => {
  const id = nextSectionId;
  nextSectionId += 1;
  return { id: `sect-${id}`, number: id };
};

/**
 * @param {number} value
 */
export const setNextSectionId = (value) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextSectionId = nextValue;
};

export const allocateXSecId = () => {
  const id = nextXSecId;
  nextXSecId += 1;
  return { id: `xsec-${id}`, number: id };
};

/**
 * @param {number} value
 */
export const setNextXSecId = (value) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextXSecId = nextValue;
};

export const allocatePropSectionId = () => {
  const id = nextPropSectionId;
  nextPropSectionId += 1;
  return { id: `psec-${id}`, number: id };
};

/**
 * @param {number} value
 */
export const setNextPropSectionId = (value) => {
  const nextValue = Math.max(1, Math.floor(value));
  nextPropSectionId = nextValue;
};

/**
 * @type {WingParams}
 */
export const wingDefaults = {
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
  solid: false,
  chordDivs: 33,
  spanDivs: 31
};

/**
 * @type {FuselageDesignParams}
 */
export const fuselageDesignDefaults = {
  length: 30,
  chordDivs: 17,
  surfaceType: 'open'
};

/**
 * @type {RocketBodyDesignParams}
 */
export const rocketBodyDesignDefaults = {
  length: 30,
  chordDivs: 17,
  noseU: 24,
  noseProfile: 'conical',
  noseLengthFrac: 0.2,
  parabolicK: 1,
  powerExponent: 0.7,
  blendMode: 'linear',
  customNoseCurveType: 'pchip',
  customNosePoints: [
    { x: 0, radius: 0 },
    { x: 0.25, radius: 0.5 },
    { x: 0.6, radius: 0.85 },
    { x: 1, radius: 1 }
  ]
};

/**
 * @type {BoxDesignParams}
 */
export const boxDesignDefaults = {
  length: 5,
  breadth: 7,
  height: 3
};

/** @type {SphereDesignParams} */
export const sphereDesignDefaults = { radius: 1 };

/**
 * @type {CylinderDesignParams}
 */
export const cylinderDesignDefaults = {
  length: 5,
  diameter: 3
};

/**
 * @type {ConeDesignParams}
 */
export const coneDesignDefaults = {
  height: 4,
  diameter: 8
};

/**
 * @type {DiskDesignParams}
 */
export const diskDesignDefaults = {
  diameter: 10
};

/** @type {PlaneDesignParams} */
export const planeDesignDefaults = { width: 5, height: 3 };

/**
 * @type {EllipsoidDesignParams}
 */
export const ellipsoidDesignDefaults = {
  aRadius: 1,
  bRadius: 1,
  cRadius: 1
};

/**
 * @type {PodDesignParams}
 */
export const podDesignDefaults = {
  length: 10,
  fineRatio: 15
};

/**
 * @type {BorDesignParams}
 */
export const borDesignDefaults = {
  diameter: 2,
  angle: 0
};

/**
 * @type {HumanAnthropometricParams}
 */
export const humanAnthropometricDefaults = {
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

/**
 * @type {HumanPoseParams}
 */
export const humanPoseDefaults = {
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

/**
 * @type {DuctDesignParams}
 */
export const ductDesignDefaults = {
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

/**
 * @type {PropDesignParams}
 */
export const propDesignDefaults = {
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

/**
 * @param {PropCurves['chord']['type']} type
 * @param {Array<[number, number]>} points
 */
const makePropCurve = (type, points) => ({
  type,
  points: points.map(([r, value]) => ({ r, value }))
});

/**
 * @type {PropCurves}
 */
export const propCurvesDefaults = {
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

/**
 * @type {PropMoreParams}
 */
export const propMoreDefaults = {
  foldAngle: 0,
  radFoldAxis: 0.2,
  axialFoldAxis: 0,
  offsetFoldAxis: 0,
  azimuthFoldDir: 0,
  elevationFoldDir: 0
};

/**
 * @type {MassProps}
 */
export const massPropsDefaults = {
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

/**
 * @type {ImageGeometryData}
 */
export const imageDefaults = {
  src: null,
  fileName: null,
  width: 10,
  height: 10,
  keepAspect: true,
  imageAspect: null
};

/**
 * @type {XFormParams}
 */
export const xformDefaults = {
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

/**
 * @type {AirfoilParams}
 */
export const airfoilDefaults = {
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

/**
 * @type {CrossSectionParams}
 */
export const crossSectionDefaults = {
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

/**
 * @returns {SkinControl}
 */
const createSkinControl = () => ({
  angle: 0,
  slew: 0,
  strength: 1,
  curvature: 0,
  angleSet: true,
  slewSet: true,
  strengthSet: true,
  curvatureSet: false
});

/**
 * @param {SkinControl} source
 * @returns {SkinControl}
 */
const cloneSkinControl = (source) => ({
  angle: source.angle,
  slew: source.slew,
  strength: source.strength,
  curvature: source.curvature,
  angleSet: source.angleSet,
  slewSet: source.slewSet,
  strengthSet: source.strengthSet,
  curvatureSet: source.curvatureSet
});

/**
 * @returns {SkinSide}
 */
const createSkinSide = () => ({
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

/**
 * @returns {SkinningParams}
 */
export const createSkinningParams = () => ({
  allSym: false,
  tbSym: true,
  rlSym: true,
  top: createSkinSide(),
  right: createSkinSide(),
  bottom: createSkinSide(),
  left: createSkinSide()
});

/**
 * @param {SkinningParams} source
 * @returns {SkinningParams}
 */
export const cloneSkinningParams = (source) => ({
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

/**
 * @param {WingParams} params
 * @param {string} [name]
 * @returns {WingSection}
 */
export const createSectionFromWing = (params, name) => {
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

/**
 * @param {WingParams} params
 * @returns {WingSectionState}
 */
export const createSectionState = (params) => ({
  sections: [createSectionFromWing(params, 'Section 1')],
  activeIndex: 0,
  clipboard: null
});

/**
 * @param {WingParams} params
 * @returns {AirfoilParams}
 */
export const createSeedAirfoilParams = (params) => {
  const airfoil = cloneAirfoilDefaults();
  airfoil.thickness = params.thickness;
  airfoil.camber = params.camber;
  airfoil.camberLoc = params.camberLoc;
  airfoil.sharpTE = params.sharpTE;
  return airfoil;
};

/**
 * @param {{ radiusFrac: number; sectUTess?: number; airfoil: AirfoilParams; name?: string; }} options
 * @returns {PropSection}
 */
export const createPropSection = ({
  radiusFrac,
  sectUTess = 12,
  airfoil,
  name
}) => {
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

/**
 * @returns {PropSectionState}
 */
export const createPropSectionState = () => {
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

/**
 * @returns {WingParams}
 */
export const cloneWingPlanDefaults = () => ({ ...wingDefaults });

/**
 * @param {{ xLoc: number; yLoc?: number; zLoc?: number; width: number; height: number; type: CrossSectionParams['type']; sectUTess?: number; name?: string; }} options
 * @returns {XSec}
 */
export const createXSec = ({
  xLoc,
  yLoc = 0,
  zLoc = 0,
  width,
  height,
  type,
  sectUTess = 16,
  name
}) => {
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
    wallThickness: 0,
    sectUTess,
    shape,
    skinning: createSkinningParams()
  };
};

/**
 * @returns {XSecState}
 */
export const createFuselageXSecState = () => {
  const sections = [
    createXSec({ xLoc: 0, width: 0, height: 0, type: 'point' }),
    createXSec({ xLoc: 0.25, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 0.5, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 0.75, width: 2.5, height: 3.0, type: 'ellipse' }),
    createXSec({ xLoc: 1.0, width: 0, height: 0, type: 'point' })
  ];
  /**
   * @param {XSec} section
   * @param {number} angle
   */
  const applyEndSkin = (section, angle) => {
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

/**
 * Creates the dedicated longitudinal rocket profile. Unlike fuselage XSecs,
 * these records contain only axial position and radius. The nose is generated
 * from Design-tab settings and the first editable station is its shoulder.
 * @returns {import('../types.js').RocketProfileState}
 */
export const createRocketBodyProfileState = () => ({
  stations: [
    {
      id: 'rocket-station-1',
      x: 0.2,
      radius: 1.25,
      thickness: 0.05,
      tessellation: 16,
      shape: { ...cloneCrossSectionDefaults(), type: 'circle', width: 2.5, height: 2.5 }
    },
    {
      id: 'rocket-station-2',
      x: 1,
      radius: 1.25,
      thickness: 0.05,
      tessellation: 16,
      shape: { ...cloneCrossSectionDefaults(), type: 'circle', width: 2.5, height: 2.5 }
    }
  ],
  activeIndex: 0,
  endCap: 'closed'
});

/**
 * @returns {XSecState}
 */
export const createBorXSecState = () => ({
  sections: [createXSec({ xLoc: 0, width: 1, height: 1, type: 'circle' })],
  activeIndex: 0,
  clipboard: null
});

/**
 * @returns {FuselageDesignParams}
 */
export const cloneFuselageDesignDefaults = () => ({
  ...fuselageDesignDefaults
});

/** @returns {RocketBodyDesignParams} */
export const cloneRocketBodyDesignDefaults = () => ({
  ...rocketBodyDesignDefaults,
  customNosePoints: rocketBodyDesignDefaults.customNosePoints.map((point) => ({ ...point }))
});

/** @returns {BoxDesignParams} Independent editable dimensions. */
export const cloneBoxDesignDefaults = () => ({ ...boxDesignDefaults });

/** @returns {SphereDesignParams} Independent editable dimensions. */
export const cloneSphereDesignDefaults = () => ({ ...sphereDesignDefaults });

/** @returns {CylinderDesignParams} Independent editable dimensions. */
export const cloneCylinderDesignDefaults = () => ({ ...cylinderDesignDefaults });

/** @returns {ConeDesignParams} Independent editable dimensions. */
export const cloneConeDesignDefaults = () => ({ ...coneDesignDefaults });

/** @returns {DiskDesignParams} Independent editable dimensions. */
export const cloneDiskDesignDefaults = () => ({ ...diskDesignDefaults });

/** @returns {PlaneDesignParams} Independent editable dimensions. */
export const clonePlaneDesignDefaults = () => ({ ...planeDesignDefaults });

/** @returns {EllipsoidDesignParams} Independent editable dimensions. */
export const cloneEllipsoidDesignDefaults = () => ({ ...ellipsoidDesignDefaults });

/**
 * @returns {PodDesignParams}
 */
export const clonePodDesignDefaults = () => ({
  ...podDesignDefaults
});

/**
 * @returns {BorDesignParams}
 */
export const cloneBorDesignDefaults = () => ({
  ...borDesignDefaults
});

/**
 * @returns {PropDesignParams}
 */
export const clonePropDesignDefaults = () => ({
  ...propDesignDefaults
});

/**
 * @param {PropCurves['chord']} curve
 * @returns {PropCurves['chord']}
 */
const clonePropCurve = (curve) => ({
  type: curve.type,
  points: curve.points.map((point) => ({ ...point }))
});

/**
 * @returns {PropCurves}
 */
export const clonePropCurvesDefaults = () => ({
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

/**
 * @returns {PropMoreParams}
 */
export const clonePropMoreDefaults = () => ({
  foldAngle: propMoreDefaults.foldAngle,
  radFoldAxis: propMoreDefaults.radFoldAxis,
  axialFoldAxis: propMoreDefaults.axialFoldAxis,
  offsetFoldAxis: propMoreDefaults.offsetFoldAxis,
  azimuthFoldDir: propMoreDefaults.azimuthFoldDir,
  elevationFoldDir: propMoreDefaults.elevationFoldDir
});

/**
 * @returns {MassProps}
 */
export const cloneMassPropsDefaults = () => ({
  ...massPropsDefaults
});

/**
 * @returns {HumanAnthropometricParams}
 */
export const cloneHumanAnthropometricDefaults = () => ({
  ...humanAnthropometricDefaults
});

/**
 * @returns {HumanPoseParams}
 */
export const cloneHumanPoseDefaults = () => ({
  ...humanPoseDefaults
});

/**
 * @returns {DuctDesignParams}
 */
export const cloneDuctDesignDefaults = () => ({
  spine: { ...ductDesignDefaults.spine },
  airfoil: { ...ductDesignDefaults.airfoil },
  chordDivs: ductDesignDefaults.chordDivs
});

/**
 * @param {XSec} source
 * @returns {XSec}
 */
const cloneXSec = (source) => ({
  ...source,
  shape: cloneCrossSectionParams(source.shape),
  skinning: cloneSkinningParams(source.skinning)
});

/**
 * @param {PropSection} source
 * @returns {PropSection}
 */
const clonePropSection = (source) => ({
  ...source,
  airfoil: cloneAirfoilParams(source.airfoil),
  transform: { ...source.transform }
});

/**
 * @param {XSecState} source
 * @returns {XSecState}
 */
export const cloneXSecState = (source) => ({
  sections: source.sections.map((section) => cloneXSec(section)),
  activeIndex: Math.min(Math.max(source.activeIndex, 0), Math.max(0, source.sections.length - 1)),
  clipboard: source.clipboard ? cloneXSec(source.clipboard) : null
});

/**
 * @param {PropSectionState} source
 * @returns {PropSectionState}
 */
export const clonePropSectionState = (source) => ({
  sections: source.sections.map((section) => clonePropSection(section)),
  activeIndex: Math.min(Math.max(source.activeIndex, 0), Math.max(0, source.sections.length - 1)),
  clipboard: source.clipboard ? clonePropSection(source.clipboard) : null
});

/**
 * @returns {ImageGeometryData}
 */
export const cloneImageDefaults = () => ({
  ...imageDefaults
});

/**
 * @returns {XFormParams}
 */
export const cloneXformDefaults = () => ({
  ...xformDefaults,
  symmetry: {
    planarXY: false,
    planarXZ: false,
    planarYZ: false,
    axialAxis: 'none',
    axialCount: xformDefaults.symmetry.axialCount
  }
});

/**
 * @returns {XFormParams}
 */
export const cloneWingXformDefaults = () => ({
  ...xformDefaults,
  symmetry: { ...xformDefaults.symmetry }
});

/**
 * @returns {AirfoilParams}
 */
export const cloneAirfoilDefaults = () => ({
  ...airfoilDefaults,
  cstUpper: airfoilDefaults.cstUpper ? [...airfoilDefaults.cstUpper] : null,
  cstLower: airfoilDefaults.cstLower ? [...airfoilDefaults.cstLower] : null,
  editCurvePoints: null,
  filePoints: null
});

/**
 * @param {AirfoilParams} source
 * @returns {AirfoilParams}
 */
export const cloneAirfoilParams = (source) => ({
  ...source,
  cstUpper: source.cstUpper ? [...source.cstUpper] : null,
  cstLower: source.cstLower ? [...source.cstLower] : null,
  editCurvePoints: source.editCurvePoints ? source.editCurvePoints.map((pt) => ({ ...pt })) : null,
  filePoints: source.filePoints ? source.filePoints.map((pt) => ({ ...pt })) : null
});

/**
 * @returns {CrossSectionParams}
 */
export const cloneCrossSectionDefaults = () => ({
  ...crossSectionDefaults,
  cstUpper: crossSectionDefaults.cstUpper ? [...crossSectionDefaults.cstUpper] : null,
  cstLower: crossSectionDefaults.cstLower ? [...crossSectionDefaults.cstLower] : null,
  editCurvePoints: null,
  filePoints: null
});

/**
 * @param {CrossSectionParams} source
 * @returns {CrossSectionParams}
 */
export const cloneCrossSectionParams = (source) => ({
  ...source,
  cstUpper: source.cstUpper ? [...source.cstUpper] : null,
  cstLower: source.cstLower ? [...source.cstLower] : null,
  editCurvePoints: source.editCurvePoints ? source.editCurvePoints.map((pt) => ({ ...pt })) : null,
  filePoints: source.filePoints ? source.filePoints.map((pt) => ({ ...pt })) : null
});
