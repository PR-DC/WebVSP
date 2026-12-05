/**
 * @file WebVSP geometry skinning module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').SkinControl} SkinControl */
/** @typedef {import('../types.js').SkinSide} SkinSide */
/** @typedef {import('../types.js').SkinningParams} SkinningParams */
/** @typedef {import('../types.js').XSecState} XSecState */

/**
 * @param {SkinControl} control
 * @returns {SkinControl}
 */
const cloneControl = (control) => ({
  angle: control.angle,
  slew: control.slew,
  strength: control.strength,
  curvature: control.curvature,
  angleSet: control.angleSet,
  slewSet: control.slewSet,
  strengthSet: control.strengthSet,
  curvatureSet: control.curvatureSet
});

/**
 * @param {SkinSide} side
 * @returns {SkinSide}
 */
const cloneSide = (side) => ({
  continuity: side.continuity,
  left: cloneControl(side.left),
  right: cloneControl(side.right),
  equal: { ...side.equal }
});

/**
 * @param {SkinningParams} skin
 * @returns {SkinningParams}
 */
const cloneSkinning = (skin) => ({
  allSym: skin.allSym,
  tbSym: skin.tbSym,
  rlSym: skin.rlSym,
  top: cloneSide(skin.top),
  right: cloneSide(skin.right),
  bottom: cloneSide(skin.bottom),
  left: cloneSide(skin.left)
});

/**
 * @typedef {'angle' | 'slew' | 'strength' | 'curvature'} ControlKey
 */
/**
 * @typedef {'angleSet' | 'slewSet' | 'strengthSet' | 'curvatureSet'} SetKey
 */

const sides = ['top', 'right', 'bottom', 'left'];
const dirs = ['left', 'right'];

/**
 * @param {number} value
 */
const clampContinuity = (value) => Math.min(2, Math.max(0, Math.round(value)));

/**
 * @param {SkinSide} side
 */
const enforceContinuitySets = (side) => {
  if(side.continuity >= 1) {
    side.left.angleSet = true;
    side.left.slewSet = true;
    side.left.strengthSet = true;
  }
  if(side.continuity >= 2) {
    side.left.curvatureSet = true;
  }
};

/**
 * @param {SkinSide} side
 */
const applyEqualValues = (side) => {
  if(side.equal.angle) {
    side.right.angle = side.left.angle;
  }
  if(side.equal.slew) {
    side.right.slew = side.left.slew;
  }
  if(side.equal.strength) {
    side.right.strength = side.left.strength;
  }
  if(side.equal.curvature) {
    side.right.curvature = side.left.curvature;
  }
};

/**
 * @param {SkinSide} side
 */
const validateSide = (side) => {
  side.continuity = clampContinuity(side.continuity);

  side.left.strengthSet = side.left.angleSet;
  side.right.strengthSet = side.right.angleSet;
  side.left.slewSet = side.left.angleSet;
  side.right.slewSet = side.right.angleSet;

  if(side.continuity === 2) {
    if(side.left.curvatureSet) {
      side.equal.curvature = true;
      side.right.curvatureSet = true;
    } else {
      side.equal.curvature = false;
      side.right.curvatureSet = false;
    }
  }

  if(side.continuity >= 1) {
    if(side.left.angleSet) {
      side.equal.angle = true;
      side.right.angleSet = true;
    } else {
      side.equal.angle = false;
      side.right.angleSet = false;
    }
    if(side.left.strengthSet) {
      side.equal.strength = true;
      side.right.strengthSet = true;
    } else {
      side.equal.strength = false;
      side.right.strengthSet = false;
    }
    if(side.left.slewSet) {
      side.equal.slew = true;
      side.right.slewSet = true;
    } else {
      side.equal.slew = false;
      side.right.slewSet = false;
    }
  }

  if(side.equal.angle) {
    side.right.angleSet = true;
    side.right.slewSet = true;
    side.right.strengthSet = true;
    side.left.angleSet = true;
  }
  if(side.equal.slew) {
    side.right.slewSet = true;
    side.left.slewSet = true;
  }
  if(side.equal.strength) {
    side.right.strengthSet = true;
    side.left.strengthSet = true;
  }
  if(side.equal.curvature) {
    side.right.curvatureSet = true;
    side.left.curvatureSet = true;
  }
};

/**
 * @param {SkinSide} side
 * @param {SkinSide} top
 */
const copySetsFromTop = (side, top) => {
  side.continuity = top.continuity;
  side.left.angleSet = top.left.angleSet;
  side.left.slewSet = top.left.slewSet;
  side.left.strengthSet = top.left.strengthSet;
  side.left.curvatureSet = top.left.curvatureSet;
  side.right.angleSet = top.right.angleSet;
  side.right.slewSet = top.right.slewSet;
  side.right.strengthSet = top.right.strengthSet;
  side.right.curvatureSet = top.right.curvatureSet;
};

/**
 * @param {SkinningParams} skin
 * @param {ControlKey} key
 * @param {SetKey} setKey
 * @param {number} contRequired
 */
const crossValidate = (skin, key, setKey, contRequired) => {
  const top = skin.top;
  const right = skin.right;
  const bottom = skin.bottom;
  const left = skin.left;
  const enforce = top.continuity >= contRequired;
  if(!enforce) {
    if(top.equal[key] || right.equal[key] || bottom.equal[key] || left.equal[key]) {
      top.left[setKey] = true;
      top.right[setKey] = true;
    }
  } else {
    top.right[setKey] = top.left[setKey];
    top.equal[key] = top.left[setKey];
    right.equal[key] = top.left[setKey];
    bottom.equal[key] = top.left[setKey];
    left.equal[key] = top.left[setKey];
  }
};

/**
 * @param {SkinningParams} skin
 * @returns {SkinningParams}
 */
export const normalizeSkinningParams = (skin) => {
  const next = cloneSkinning(skin);

  next.top.continuity = clampContinuity(next.top.continuity);
  enforceContinuitySets(next.top);

  crossValidate(next, 'angle', 'angleSet', 1);
  crossValidate(next, 'slew', 'slewSet', 1);
  crossValidate(next, 'strength', 'angleSet', 1);
  crossValidate(next, 'curvature', 'curvatureSet', 2);

  validateSide(next.top);

  copySetsFromTop(next.right, next.top);
  validateSide(next.right);
  copySetsFromTop(next.bottom, next.top);
  validateSide(next.bottom);
  copySetsFromTop(next.left, next.top);
  validateSide(next.left);

  applyEqualValues(next.top);
  applyEqualValues(next.right);
  applyEqualValues(next.bottom);
  applyEqualValues(next.left);

  if(next.allSym) {
    next.right = cloneSide(next.top);
    next.bottom = cloneSide(next.top);
    next.left = cloneSide(next.top);
  } else {
    if(next.tbSym) {
      next.bottom = cloneSide(next.top);
    }
    if(next.rlSym) {
      next.left = cloneSide(next.right);
    }
  }

  return next;
};

/**
 * @param {XSecState} xsecState
 * @param {Float32Array} defaults
 */
export const applySkinningDefaults = (xsecState, defaults) => {
  const sections = xsecState.sections;
  if(!sections.length || defaults.length < sections.length * 32) {
    return;
  }

  sections.forEach((section, sectionIndex) => {
    let skin = normalizeSkinningParams(section.skinning);
    sides.forEach((sideKey, sideIndex) => {
      const side = skin[sideKey];
      dirs.forEach((dirKey, dirIndex) => {
        const control = side[dirKey];
        const valueBase = sectionIndex * 32 + sideIndex * 8 + dirIndex * 4;
        const angle = defaults[valueBase];
        const slew = defaults[valueBase + 1];
        const strength = defaults[valueBase + 2];
        const curvature = defaults[valueBase + 3];
        if(!control.angleSet && Number.isFinite(angle)) {
          control.angle = angle;
        }
        if(!control.slewSet && Number.isFinite(slew)) {
          control.slew = slew;
        }
        if(!control.strengthSet && Number.isFinite(strength)) {
          control.strength = strength;
        }
        if(!control.curvatureSet && Number.isFinite(curvature)) {
          control.curvature = curvature;
        }
      });
    });
    skin = normalizeSkinningParams(skin);
    section.skinning = skin;
  });
};

/**
 * @param {XSecState} xsecState
 */
export const buildSkinningArrays = (xsecState) => {
  const sections = xsecState.sections;
  const values = new Float32Array(sections.length * 32);
  const flags = new Uint32Array(sections.length * 8);

  sections.forEach((section, sectionIndex) => {
    const skin = normalizeSkinningParams(section.skinning);
    sides.forEach((sideKey, sideIndex) => {
      const side = skin[sideKey];
      dirs.forEach((dirKey, dirIndex) => {
        const control = side[dirKey];
        const valueBase = sectionIndex * 32 + sideIndex * 8 + dirIndex * 4;
        values[valueBase] = control.angle;
        values[valueBase + 1] = control.slew;
        values[valueBase + 2] = control.strength;
        values[valueBase + 3] = control.curvature;
        const flagBase = sectionIndex * 8 + sideIndex * 2 + dirIndex;
        let mask = 0;
        if(control.angleSet) {
          mask |= 1;
        }
        if(control.curvatureSet) {
          mask |= 2;
        }
        flags[flagBase] = mask;
      });
    });
  });

  return { values, flags };
};
