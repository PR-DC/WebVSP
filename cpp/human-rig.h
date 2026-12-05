/**
 * @file Reference-mesh attachment and deformation for the human model.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#pragma once

#include "human-pose.h"

#include <cstdint>
#include <utility>
#include <vector>

namespace webvsp::human {

using Weights = std::vector<std::pair<std::size_t, double>>;

/// Per-vertex bone weights in the reference surface's original vertex order.
std::vector<Weights> attach_surface(std::span<const Vec3> vertices, std::span<const std::uint32_t> triangles,
  const Joints& joints, std::span<const int> parents);

/// Applies the blended rigid bone transforms in place.
void deform_surface(std::span<Vec3> vertices, const std::vector<Weights>& weights,
  const std::array<Mat4, joint_count>& transforms);

}  // namespace webvsp::human
