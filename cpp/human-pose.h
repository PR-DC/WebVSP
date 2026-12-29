/**
 * @file Joint and skinning transforms for the anthropometric model.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#pragma once

#include "human-math.h"

namespace webvsp::human {

inline constexpr std::size_t joint_count = 25;
inline constexpr std::size_t waist_joint = 2;
using Joints = std::array<Vec3, joint_count>;

/**
 * Pose of one side of the body, in degrees and in renderer input order.
 */
struct LimbPose {
  double wrist, forearm, elbow, shoulder_abduction, shoulder_flexion, shoulder_rotation;
  double hip_abduction, hip_flexion, knee, ankle;
};

/**
 * Independent limb and torso settings after applying the renderer's symmetry flag.
 */
struct Pose {
  LimbPose right, left;
  double back, waist, nod, head_rotation;
};

/**
 * Posed joint locations and transforms in the reference rig's bone order.
 */
struct PosedRig {
  Joints joints;
  std::array<Mat4, joint_count> bones;
  Mat4 waist;
};

/**
 * Transforms the reference joints into the requested body pose.
 */
struct SkeletonPose {

  /// Applies joint rotations about the model's rest-pose anatomy.
  static PosedRig pose_rig(const Joints& rest, const Pose& pose);
};

}  // namespace webvsp::human
