/**
 * @file WebVSP edit panel pose module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */
import { bindRangePair, clampRange, setRangePairValue } from '../helpers.js';

/**
 * @typedef {'wristRt' | 'forearmRt' | 'elbowRt' | 'shoulderAbadRt' | 'shoulderFeRt' | 'shoulderIeRt' | 'hipAbadRt' | 'hipFeRt' | 'kneeRt' | 'ankleRt' | 'wristLt' | 'forearmLt' | 'elbowLt' | 'shoulderAbadLt' | 'shoulderFeLt' | 'shoulderIeLt' | 'hipAbadLt' | 'hipFeLt' | 'kneeLt' | 'ankleLt' | 'back' | 'waist' | 'nod' | 'rotateHead'} PoseKey
 */

/**
 * @typedef {object} PosePair
 * @property {PoseKey} key
 * @property {string} rangeId
 * @property {string} inputId
 * @property {number} min
 * @property {number} max
 */

/**
 * @type {PosePair[]}
 */
const rightPairs = [
  {
    key: 'shoulderAbadRt',
    rangeId: 'pose-shoulder-abad-rt-range',
    inputId: 'pose-shoulder-abad-rt',
    min: -40,
    max: 170
  },
  { key: 'shoulderFeRt', rangeId: 'pose-shoulder-fe-rt-range', inputId: 'pose-shoulder-fe-rt', min: -30, max: 180 },
  { key: 'shoulderIeRt', rangeId: 'pose-shoulder-ie-rt-range', inputId: 'pose-shoulder-ie-rt', min: -30, max: 100 },
  { key: 'elbowRt', rangeId: 'pose-elbow-rt-range', inputId: 'pose-elbow-rt', min: 0, max: 150 },
  { key: 'forearmRt', rangeId: 'pose-forearm-rt-range', inputId: 'pose-forearm-rt', min: -90, max: 90 },
  { key: 'wristRt', rangeId: 'pose-wrist-rt-range', inputId: 'pose-wrist-rt', min: -90, max: 90 },
  { key: 'hipAbadRt', rangeId: 'pose-hip-abad-rt-range', inputId: 'pose-hip-abad-rt', min: -45, max: 45 },
  { key: 'hipFeRt', rangeId: 'pose-hip-fe-rt-range', inputId: 'pose-hip-fe-rt', min: -15, max: 130 },
  { key: 'kneeRt', rangeId: 'pose-knee-rt-range', inputId: 'pose-knee-rt', min: 0, max: 140 },
  { key: 'ankleRt', rangeId: 'pose-ankle-rt-range', inputId: 'pose-ankle-rt', min: -15, max: 15 }
];

/**
 * @type {PosePair[]}
 */
const leftPairs = [
  {
    key: 'shoulderAbadLt',
    rangeId: 'pose-shoulder-abad-lt-range',
    inputId: 'pose-shoulder-abad-lt',
    min: -40,
    max: 170
  },
  { key: 'shoulderFeLt', rangeId: 'pose-shoulder-fe-lt-range', inputId: 'pose-shoulder-fe-lt', min: -30, max: 180 },
  { key: 'shoulderIeLt', rangeId: 'pose-shoulder-ie-lt-range', inputId: 'pose-shoulder-ie-lt', min: -30, max: 100 },
  { key: 'elbowLt', rangeId: 'pose-elbow-lt-range', inputId: 'pose-elbow-lt', min: 0, max: 150 },
  { key: 'forearmLt', rangeId: 'pose-forearm-lt-range', inputId: 'pose-forearm-lt', min: -90, max: 90 },
  { key: 'wristLt', rangeId: 'pose-wrist-lt-range', inputId: 'pose-wrist-lt', min: -90, max: 90 },
  { key: 'hipAbadLt', rangeId: 'pose-hip-abad-lt-range', inputId: 'pose-hip-abad-lt', min: -45, max: 45 },
  { key: 'hipFeLt', rangeId: 'pose-hip-fe-lt-range', inputId: 'pose-hip-fe-lt', min: -15, max: 130 },
  { key: 'kneeLt', rangeId: 'pose-knee-lt-range', inputId: 'pose-knee-lt', min: 0, max: 140 },
  { key: 'ankleLt', rangeId: 'pose-ankle-lt-range', inputId: 'pose-ankle-lt', min: -15, max: 15 }
];

/**
 * @type {PosePair[]}
 */
const bodyPairs = [
  { key: 'back', rangeId: 'pose-back-range', inputId: 'pose-back', min: -15, max: 45 },
  { key: 'waist', rangeId: 'pose-waist-range', inputId: 'pose-waist', min: -15, max: 45 },
  { key: 'nod', rangeId: 'pose-nod-range', inputId: 'pose-nod', min: -40, max: 50 },
  { key: 'rotateHead', rangeId: 'pose-rotate-head-range', inputId: 'pose-rotate-head', min: -80, max: 80 }
];

const leftInputIds = leftPairs.flatMap((pair) => [pair.rangeId, pair.inputId]);

/**
 * Applies human joint angles and the selected posture preset.
 */
class WEBVSP_EDIT_PANEL_POSE {

  /**
   * Applies the preset pose.
   * @param {Record<PoseKey | 'rlSym', number | boolean>} pose
   * @param {string} preset
   * @returns {void}
   */
  static applyPresetPose(pose, preset) {
    pose.rlSym = true;
    pose.back = 0;
    pose.waist = 0;
    pose.nod = 0;
    pose.rotateHead = 0;
    pose.wristRt = 0;
    pose.forearmRt = 0;
    pose.shoulderAbadRt = 0;
    pose.shoulderFeRt = 0;
    pose.ankleRt = 0;
    pose.hipAbadRt = 0.5;
    pose.hipFeRt = 2.5;
    if(preset === 'sitting') {
      pose.elbowRt = 80;
      pose.shoulderIeRt = 45;
      pose.hipFeRt = 80;
      pose.kneeRt = 80;
    } else {
      pose.elbowRt = 15;
      pose.shoulderIeRt = 0;
      pose.kneeRt = 0;
    }
    pose.wristLt = pose.wristRt;
    pose.forearmLt = pose.forearmRt;
    pose.elbowLt = pose.elbowRt;
    pose.shoulderAbadLt = pose.shoulderAbadRt;
    pose.shoulderFeLt = pose.shoulderFeRt;
    pose.shoulderIeLt = pose.shoulderIeRt;
    pose.hipAbadLt = pose.hipAbadRt;
    pose.hipFeLt = pose.hipFeRt;
    pose.kneeLt = pose.kneeRt;
    pose.ankleLt = pose.ankleRt;
  }

  /**
   * Connects joint angle controls and posture presets to the active human model.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {object}
   */
  static createEditPanelPose(state, geometry) {
    const presetSelect = document.getElementById('pose-preset');
    const rlSymToggle = document.getElementById('pose-rlsym');

    /**
     * @param {boolean} enabled
     */
    const setLeftEnabled = (enabled) => {
      leftInputIds.forEach((id) => {
        const input = document.getElementById(id);
        if(input) {
          input.disabled = !enabled;
        }
      });
    };

    /**
     * @param {string | null} geomId
     */
    const applyPoseInputs = (geomId) => {
      if(!geomId) {
        return;
      }
      const pose = geometry.getHumanPoseParams(geomId);
      if(!pose) {
        return;
      }
      if(presetSelect) {
        presetSelect.value = pose.presetPose;
      }
      if(rlSymToggle) {
        rlSymToggle.checked = pose.rlSym;
        setLeftEnabled(!pose.rlSym);
      }
      rightPairs.forEach((pair) => {
        setRangePairValue(pair.rangeId, pair.inputId, pose[pair.key]);
      });
      leftPairs.forEach((pair) => {
        setRangePairValue(pair.rangeId, pair.inputId, pose[pair.key]);
      });
      bodyPairs.forEach((pair) => {
        setRangePairValue(pair.rangeId, pair.inputId, pose[pair.key]);
      });
    };

    const attachPoseHandlers = () => {
      const updateMesh = () => {
        if(state.activeGeometryId) {
          geometry.updateGeometryMesh(state.activeGeometryId);
        }
      };

      const applyPresetSelection = () => {
        if(!state.activeGeometryId) {
          return;
        }
        const pose = geometry.getHumanPoseParams(state.activeGeometryId);
        if(!pose || !presetSelect) {
          return;
        }
        const preset = presetSelect.value;
        pose.presetPose = preset;
        applyPresetPose(pose, preset);
        applyPoseInputs(state.activeGeometryId);
        updateMesh();
      };

      presetSelect?.addEventListener('change', applyPresetSelection);

      rlSymToggle?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const pose = geometry.getHumanPoseParams(state.activeGeometryId);
        if(!pose || !rlSymToggle) {
          return;
        }
        pose.rlSym = rlSymToggle.checked;
        if(pose.rlSym) {
          leftPairs.forEach((pair, idx) => {
            const rightKey = rightPairs[idx]?.key;
            if(rightKey) {
              pose[pair.key] = pose[rightKey];
            }
          });
        }
        applyPoseInputs(state.activeGeometryId);
        updateMesh();
      });

      rightPairs.forEach((pair, idx) => {
        bindRangePair(
          pair.rangeId,
          pair.inputId,
          (value) => {
            if(!state.activeGeometryId) {
              return;
            }
            const pose = geometry.getHumanPoseParams(state.activeGeometryId);
            if(!pose) {
              return;
            }
            pose[pair.key] = value;
            if(pose.rlSym) {
              const leftKey = leftPairs[idx]?.key;
              if(leftKey) {
                pose[leftKey] = value;
              }
              applyPoseInputs(state.activeGeometryId);
            }
            updateMesh();
          },
          { clamp: (value) => clampRange(value, pair.min, pair.max) }
        );
      });

      leftPairs.forEach((pair) => {
        bindRangePair(
          pair.rangeId,
          pair.inputId,
          (value) => {
            if(!state.activeGeometryId) {
              return;
            }
            const pose = geometry.getHumanPoseParams(state.activeGeometryId);
            if(!pose) {
              return;
            }
            if(pose.rlSym) {
              return;
            }
            pose[pair.key] = value;
            updateMesh();
          },
          { clamp: (value) => clampRange(value, pair.min, pair.max) }
        );
      });

      bodyPairs.forEach((pair) => {
        bindRangePair(
          pair.rangeId,
          pair.inputId,
          (value) => {
            if(!state.activeGeometryId) {
              return;
            }
            const pose = geometry.getHumanPoseParams(state.activeGeometryId);
            if(!pose) {
              return;
            }
            pose[pair.key] = value;
            updateMesh();
          },
          { clamp: (value) => clampRange(value, pair.min, pair.max) }
        );
      });
    };

    return { applyPoseInputs, attachPoseHandlers };
  }
}

const { applyPresetPose } = WEBVSP_EDIT_PANEL_POSE;

export const { createEditPanelPose } = WEBVSP_EDIT_PANEL_POSE;
