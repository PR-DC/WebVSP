/**
 * @file Internal interfaces for attaching the anthropometric mesh to its skeleton.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#pragma once

#include "human-rig.h"

namespace webvsp::human {

using Triangle = std::array<std::size_t, 3>;
using Neighbors = std::vector<std::vector<std::size_t>>;

/**
 * A finite bone segment tested against the reference human surface.
 */
struct Segment {
  Vec3 start, end;
};

/**
 * Tests bone visibility and computes per-vertex weights for the reference surface.
 */
struct SkinAttachment {

  /// Projects a point onto a finite segment.
  static Vec3 closest_on_segment(Vec3 point, Vec3 start, Vec3 end);

  /// Tests which segments stay within the skin or within its visibility tolerance.
  static std::vector<bool> visible_segments(std::span<const Vec3> vertices, std::span<const Triangle> triangles,
    std::span<const Segment> segments);

  /// Solves the attachment on a normalized reference surface with ordered vertex rings.
  static std::vector<Weights> solve_attachment(std::span<const Vec3> vertices, std::span<const Triangle> triangles,
    const Neighbors& neighbors, const Joints& joints, std::span<const int> parents);
};

}  // namespace webvsp::human
