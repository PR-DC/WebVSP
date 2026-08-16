/**
 * @file WebVSP edit panel pose module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import { bindRangePair, clampRange, setRangePairValue } from '../helpers.js';

type PoseKey =
  | 'wristRt'
  | 'forearmRt'
  | 'elbowRt'
  | 'shoulderAbadRt'
  | 'shoulderFeRt'
  | 'shoulderIeRt'
  | 'hipAbadRt'
  | 'hipFeRt'
  | 'kneeRt'
  | 'ankleRt'
  | 'wristLt'
  | 'forearmLt'
  | 'elbowLt'
  | 'shoulderAbadLt'
  | 'shoulderFeLt'
  | 'shoulderIeLt'
  | 'hipAbadLt'
  | 'hipFeLt'
  | 'kneeLt'
  | 'ankleLt'
  | 'back'
  | 'waist'
  | 'nod'
  | 'rotateHead';

type PosePair = {
  key: PoseKey;
  rangeId: string;
  inputId: string;
  min: number;
  max: number;
};

const rightPairs: PosePair[] = [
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

const leftPairs: PosePair[] = [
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

const bodyPairs: PosePair[] = [
  { key: 'back', rangeId: 'pose-back-range', inputId: 'pose-back', min: -15, max: 45 },
  { key: 'waist', rangeId: 'pose-waist-range', inputId: 'pose-waist', min: -15, max: 45 },
  { key: 'nod', rangeId: 'pose-nod-range', inputId: 'pose-nod', min: -40, max: 50 },
  { key: 'rotateHead', rangeId: 'pose-rotate-head-range', inputId: 'pose-rotate-head', min: -80, max: 80 }
];

const leftInputIds = leftPairs.flatMap((pair) => [pair.rangeId, pair.inputId]);

const applyPresetPose = (pose: Record<PoseKey | 'rlSym', number | boolean>, preset: string) => {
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
  pose.wristLt = pose.wristRt as number;
  pose.forearmLt = pose.forearmRt as number;
  pose.elbowLt = pose.elbowRt as number;
  pose.shoulderAbadLt = pose.shoulderAbadRt as number;
  pose.shoulderFeLt = pose.shoulderFeRt as number;
  pose.shoulderIeLt = pose.shoulderIeRt as number;
  pose.hipAbadLt = pose.hipAbadRt as number;
  pose.hipFeLt = pose.hipFeRt as number;
  pose.kneeLt = pose.kneeRt as number;
  pose.ankleLt = pose.ankleRt as number;
};

export const createEditPanelPose = (state: AppState, geometry: Geometry) => {
  const presetSelect = document.getElementById('pose-preset') as HTMLSelectElement | null;
  const rlSymToggle = document.getElementById('pose-rlsym') as HTMLInputElement | null;

  const setLeftEnabled = (enabled: boolean) => {
    leftInputIds.forEach((id) => {
      const input = document.getElementById(id) as HTMLInputElement | null;
      if(input) {
        input.disabled = !enabled;
      }
    });
  };

  const applyPoseInputs = (geomId: string | null) => {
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
      const preset = presetSelect.value as typeof pose.presetPose;
      pose.presetPose = preset;
      applyPresetPose(pose as unknown as Record<PoseKey | 'rlSym', number | boolean>, preset);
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
};
