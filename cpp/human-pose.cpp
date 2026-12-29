/**
 * @file Applies anatomical joint rotations and their parent transforms.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#include "human-pose.h"

namespace webvsp::human {
namespace {

enum Joint {
  origin, back, waist = waist_joint, head,
  left_hip, left_knee, left_ankle, left_toe,
  right_hip, right_knee, right_ankle, right_toe,
  left_shoulder, left_elbow, left_wrist, left_finger,
  right_shoulder, right_elbow, right_wrist, right_finger,
  right_eye, left_eye, design_eye, right_wrist_axis, left_wrist_axis
};

enum Bone {
  lower_spine = 1, neck, left_pelvis, left_thigh, left_shin, left_foot,
  right_pelvis, right_thigh, right_shin, right_foot,
  left_bicep = 12, left_forearm, left_hand,
  right_bicep = 16, right_forearm, right_hand, skull, left_orbital, right_orbital,
  right_wrist_base, left_wrist_base
};

constexpr Vec3 lateral{0, 1, 0};

/**
 * Joint indices and side conventions for one shoulder, elbow and wrist chain.
 */
struct Arm {
  Joint shoulder, elbow, wrist, wrist_axis, finger;
  Bone bicep, forearm, wrist_base, hand;
  double mirror;
};

/**
 * Joint indices and side conventions for one hip, knee and ankle chain.
 */
struct Leg {
  Joint hip, knee, ankle, toe;
  Bone thigh, shin, foot;
  double mirror;
};

/**
 * Applies arm and leg rotations to the reference skeleton.
 */
struct LimbTransforms {

  /**
   * Uses the limb's rest direction to measure rotations against its anatomical frame.
   * @param limb Rest vector of the limb.
   * @return Angles that express the limb's rest direction in the anatomical frame.
   */
  static Vec3 limb_angles(Vec3 limb) {
    const auto out = limb.cross({-1, 0, 0}).normalize();
    limb = limb.normalize();
    Mat4 basis;
    basis.set_basis(out.cross(limb).normalize(), out, limb);
    return basis.get_angles();
  }

  /**
   * Builds a rotation around a point without moving the pivot.
   * @param pivot Point fixed by the transform.
   * @param radians Signed rotation in radians.
   * @param axis Direction of the rotation axis.
   * @return Affine transform that rotates around the pivot.
   */
  static Mat4 rotate_about(Vec3 pivot, double radians, Vec3 axis = lateral) {
    Mat4 matrix;
    matrix.translate(pivot);
    matrix.rotate_axis(radians, axis);
    matrix.translate(pivot.mul(-1));
    return matrix;
  }

  /**
   * Follows the shoulder, elbow and wrist chain, preserving its rest flexion angles.
   * @param rig Rig whose transforms and joints are updated.
   * @param rest Reference joint positions.
   * @param pose Requested arm controls in degrees.
   * @param arm Indices and conventions of the arm chain.
   */
  static void pose_arm(PosedRig& rig, const Joints& rest, const LimbPose& pose, const Arm& arm) {
    const auto shoulder = rest[arm.shoulder];
    const auto elbow = rest[arm.elbow];
    const auto wrist = rest[arm.wrist];
    const auto bicep = elbow.sub(shoulder);
    const auto forearm = wrist.sub(elbow);

    Mat4 shoulder_transform;
    shoulder_transform.translate(shoulder);
    shoulder_transform.rotate_x(arm.mirror * pose.shoulder_abduction);
    shoulder_transform.rotate_y(pose.shoulder_flexion - LimbTransforms::limb_angles(bicep).y);
    shoulder_transform.translate(shoulder.mul(-1));

    Mat4 elbow_transform;
    elbow_transform.translate(elbow);
    elbow_transform.rotate_axis(arm.mirror * pose.shoulder_rotation * degree, bicep.normalize());
    elbow_transform.rotate_axis(pose.elbow * degree - JointMath::angle(forearm, bicep), forearm.cross(bicep));
    elbow_transform.translate(elbow.mul(-1));
    elbow_transform.post_mult(shoulder_transform);

    Mat4 wrist_transform;
    wrist_transform.translate(wrist);
    wrist_transform.rotate_axis(arm.mirror * pose.forearm * degree, forearm.normalize());
    wrist_transform.rotate_axis(arm.mirror * pose.wrist * degree, rest[arm.wrist_axis].sub(wrist).normalize());
    wrist_transform.translate(wrist.mul(-1));
    wrist_transform.post_mult(elbow_transform);

    rig.joints[arm.elbow] = shoulder_transform.xform(elbow);
    rig.joints[arm.wrist] = elbow_transform.xform(wrist);
    rig.joints[arm.wrist_axis] = elbow_transform.xform(rest[arm.wrist_axis]);
    rig.joints[arm.finger] = wrist_transform.xform(rest[arm.finger]);
    rig.bones[arm.bicep] = shoulder_transform;
    rig.bones[arm.forearm] = elbow_transform;
    rig.bones[arm.wrist_base] = elbow_transform;
    rig.bones[arm.hand] = wrist_transform;
  }

  /**
   * Applies the hip, knee and ankle rotations after the waist transform.
   * @param rig Rig whose transforms and joints are updated.
   * @param rest Reference joint positions.
   * @param pose Requested leg controls in degrees.
   * @param leg Indices and conventions of the leg chain.
   */
  static void pose_leg(PosedRig& rig, const Joints& rest, const LimbPose& pose, const Leg& leg) {
    const auto hip = rest[leg.hip];
    const auto knee = rest[leg.knee];
    const auto ankle = rest[leg.ankle];
    const auto toe = rest[leg.toe];
    const auto angles = LimbTransforms::limb_angles(knee.sub(hip));

    Mat4 hip_transform;
    hip_transform.translate(hip);
    hip_transform.rotate_x(leg.mirror * pose.hip_abduction - angles.x + 180.0);
    hip_transform.rotate_y(pose.hip_flexion - angles.y);
    hip_transform.translate(hip.mul(-1));
    hip_transform.post_mult(rig.waist);

    auto knee_transform = LimbTransforms::rotate_about(knee, pose.knee * degree);
    knee_transform.post_mult(hip_transform);

    auto ankle_transform = LimbTransforms::rotate_about(ankle, pose.ankle * degree, toe.sub(ankle).cross(ankle.sub(knee)));
    ankle_transform.post_mult(knee_transform);

    rig.joints[leg.knee] = hip_transform.xform(knee);
    rig.joints[leg.ankle] = knee_transform.xform(ankle);
    rig.joints[leg.toe] = ankle_transform.xform(toe);
    rig.bones[leg.thigh] = hip_transform;
    rig.bones[leg.shin] = knee_transform;
    rig.bones[leg.foot] = ankle_transform;
  }
};

}  // namespace

/**
 * Applies trunk and limb pose settings to the reference skeleton.
 * @param rest Reference joint positions in bone order.
 * @param pose Independent limb and torso controls.
 * @return Joint positions and deformation matrices for the posed rig.
 */
PosedRig SkeletonPose::pose_rig(const Joints& rest, const Pose& pose) {
  PosedRig rig{rest, {}, {}};
  const auto back_transform = LimbTransforms::rotate_about(rest[back], -pose.back * degree);
  rig.waist = LimbTransforms::rotate_about(rest[waist], -pose.waist * degree);
  rig.waist.post_mult(back_transform);

  rig.joints[waist] = back_transform.xform(rest[waist]);
  rig.joints[right_hip] = rig.waist.xform(rest[right_hip]);
  rig.joints[left_hip] = rig.waist.xform(rest[left_hip]);
  rig.bones[lower_spine] = rig.waist;
  rig.bones[left_pelvis] = rig.waist;
  rig.bones[right_pelvis] = rig.waist;

  Mat4 head_transform;
  head_transform.translate(rest[origin]);
  head_transform.rotate_axis(pose.nod * degree, lateral);
  head_transform.rotate_axis(pose.head_rotation * degree, rest[head].sub(rest[origin]).normalize());
  head_transform.translate(rest[origin].mul(-1));
  for(const auto joint : {head, right_eye, left_eye, design_eye}) {
    rig.joints[joint] = head_transform.xform(rest[joint]);
  }
  for(const auto bone : {neck, skull, left_orbital, right_orbital}) {
    rig.bones[bone] = head_transform;
  }

  LimbTransforms::pose_arm(rig, rest, pose.right, {right_shoulder, right_elbow, right_wrist, right_wrist_axis, right_finger,
    right_bicep, right_forearm, right_wrist_base, right_hand, 1});
  LimbTransforms::pose_arm(rig, rest, pose.left, {left_shoulder, left_elbow, left_wrist, left_wrist_axis, left_finger,
    left_bicep, left_forearm, left_wrist_base, left_hand, -1});
  LimbTransforms::pose_leg(rig, rest, pose.right, {right_hip, right_knee, right_ankle, right_toe,
    right_thigh, right_shin, right_foot, 1});
  LimbTransforms::pose_leg(rig, rest, pose.left, {left_hip, left_knee, left_ankle, left_toe,
    left_thigh, left_shin, left_foot, -1});
  return rig;
}

}  // namespace webvsp::human
