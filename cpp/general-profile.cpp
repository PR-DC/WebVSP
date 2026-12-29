/**
 * @file General fuselage profiles with independently shaped cubic quadrants.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "profile.h"

#include <algorithm>
#include <cmath>
#include <numbers>

namespace webvsp {
namespace {

using Segment = std::array<Point, 4>;
constexpr auto epsilon = 1.0e-6f;
constexpr auto radians = std::numbers::pi_v<float> / 180.0f;

/**
 * Rounded joint with trim points and two cubic arc approximations.
 */
struct RoundedJoint {
  float previous_end;
  float next_start;
  std::array<Segment, 2> arcs;
};

/**
 * Trims and rounds the cubic segments of a general fuselage perimeter.
 */
struct ProfileJoints {

  /**
   * Combines two planar vectors with an optional scale on the second.
   * @param a First planar vector.
   * @param b Second planar vector.
   * @param scale Multiplier applied to the second vector.
   * @return First vector plus the scaled second vector.
   */
  static Point add(Point a, Point b, float scale = 1) {
    return {a[0] + b[0] * scale, a[1] + b[1] * scale};
  }

  /**
   * Returns the Euclidean length of a planar vector.
   * @param p Planar vector.
   * @return Euclidean length of the vector.
   */
  static float length(Point p) {
    return std::sqrt(p[0] * p[0] + p[1] * p[1]);
  }

  /**
   * Normalizes a direction, returning zero for a collapsed tangent.
   * @param p Planar tangent vector.
   * @return Unit vector, or a zero vector for a collapsed tangent.
   */
  static Point unit(Point p) {
    const auto magnitude = ProfileJoints::length(p);
    return magnitude > epsilon ? Point{p[0] / magnitude, p[1] / magnitude} : Point{};
  }

  /**
   * Evaluates one segment at its local parameter.
   * @param p Cubic perimeter segment.
   * @param t Fraction along the segment from 0 to 1.
   * @return Planar point on the cubic.
   */
  static Point at(const Segment& p, float t) {
    return {Geometry::bezier(p[0][0], p[1][0], p[2][0], p[3][0], t), Geometry::bezier(p[0][1], p[1][1], p[2][1], p[3][1], t)};
  }

  /**
   * Evaluates the tangent direction of a cubic segment.
   * @param p Cubic perimeter segment.
   * @param t Fraction along the segment from 0 to 1.
   * @return Planar derivative of the segment.
   */
  static Point tangent(const Segment& p, float t) {
    const auto derivative = [&](std::size_t axis) {
      const auto f = 1.0f - t;
      return 3.0f * f * f * (p[1][axis] - p[0][axis]) + 6.0f * f * t * (p[2][axis] - p[1][axis])
        + 3.0f * t * t * (p[3][axis] - p[2][axis]);
    };
    return ProfileJoints::unit({derivative(0), derivative(1)});
  }

  /**
   * Solves the trim parameter at a given distance from the common corner.
   * @param segment Segment adjacent to the corner.
   * @param corner Common endpoint of the neighboring segments.
   * @param target Requested distance from the corner.
   * @param forward Whether to search from the segment start.
   * @return Curve parameter meeting the requested trim distance, if found.
   */
  static std::optional<float> trim(const Segment& segment, Point corner, float target, bool forward) {
    if(ProfileJoints::length(ProfileJoints::add(ProfileJoints::at(segment, forward ? 1.0f : 0.0f), corner, -1)) < target) {
      return std::nullopt;
    }
    float low = 0;
    float high = 1;
    for(int i = 0; i < 24; ++i) {
      const auto mid = (low + high) * 0.5f;
      const auto distance = ProfileJoints::length(ProfileJoints::add(ProfileJoints::at(segment, mid), corner, -1));
      if(forward ? distance < target : distance > target) {
        low = mid;
      } else {
        high = mid;
      }
    }
    return high;
  }

  /**
   * Fits two cubic arcs tangent to adjacent perimeter segments.
   * @param previous Incoming perimeter segment.
   * @param next Outgoing perimeter segment.
   * @param radius Requested corner radius.
   * @return Rounded joint geometry, or an empty optional for an unrounded join.
   */
  static std::optional<RoundedJoint> round_joint(const Segment& previous, const Segment& next, float radius) {
    const auto corner = previous[3];
    const auto a = ProfileJoints::tangent(previous, 1);
    const auto b = ProfileJoints::tangent(next, 0);
    if(ProfileJoints::length(a) <= epsilon || ProfileJoints::length(b) <= epsilon) {
      return std::nullopt;
    }
    const auto cosine = std::clamp(a[0] * -b[0] + a[1] * -b[1], -1.0f, 1.0f);
    if(std::abs(cosine) >= 1 - epsilon * 10) {
      return std::nullopt;
    }
    const auto theta = std::acos(cosine);
    const auto half = 0.5f * theta;
    const auto sine = std::sin(half);
    if(std::abs(sine) <= epsilon) {
      return std::nullopt;
    }
    const auto offset = radius / std::tan(half);
    if(!std::isfinite(offset)) {
      return std::nullopt;
    }
    const auto previous_end = ProfileJoints::trim(previous, corner, offset, false);
    const auto next_start = ProfileJoints::trim(next, corner, offset, true);
    if(!previous_end || !next_start) {
      return std::nullopt;
    }
    const auto from = ProfileJoints::at(previous, *previous_end);
    const auto to = ProfileJoints::at(next, *next_start);
    const auto from_dir = ProfileJoints::tangent(previous, *previous_end);
    const auto to_dir = ProfileJoints::tangent(next, *next_start);
    const auto radial = ProfileJoints::unit({corner[0] - (from[0] + to[0]) * 0.5f, corner[1] - (from[1] + to[1]) * 0.5f});
    const auto direction = ProfileJoints::unit(ProfileJoints::add(to, from, -1));
    if(ProfileJoints::length(from_dir) <= epsilon || ProfileJoints::length(to_dir) <= epsilon || ProfileJoints::length(radial) <= epsilon || ProfileJoints::length(direction) <= epsilon) {
      return std::nullopt;
    }
    const auto center = ProfileJoints::add(corner, radial, -(radius / sine));
    const auto middle = ProfileJoints::add(center, radial, radius);
    const auto beta = (std::numbers::pi_v<float> - theta) * 0.5f;
    const auto handle = 1.3324407f * std::tan(beta * 0.25f) * radius;
    return RoundedJoint{*previous_end, *next_start, {
      Segment{from, ProfileJoints::add(from, from_dir, handle), ProfileJoints::add(middle, direction, -handle), middle},
      Segment{middle, ProfileJoints::add(middle, direction, handle), ProfileJoints::add(to, to_dir, -handle), to}
    }};
  }

  /**
   * Appends evenly spaced points on part of one segment.
   * @param out Destination perimeter buffer.
   * @param curve Segment to sample.
   * @param start First curve parameter.
   * @param end Last curve parameter.
   * @param count Number of subdivisions.
   * @param initial Whether to include the first sample.
   */
  static void sample_range(std::vector<Point>& out, const Segment& curve, float start, float end, std::size_t count, bool initial) {
    for(std::size_t i = initial ? 0 : 1; i <= count; ++i) {
      out.push_back(ProfileJoints::at(curve, start + (end - start) * (static_cast<float>(i) / count)));
    }
  }
};

}  // namespace

/**
 * Builds a general fuselage profile with tangent and corner controls.
 * @param divisions Requested subdivision count.
 * @param p General fuselage profile dimensions and tangent settings.
 * @return Ordered, closed planar perimeter.
 */
std::vector<Point> Profiles::sample_general_fuse(std::size_t divisions, const ProfileParams& p) {
  const auto top_tan = p.fuse_top_angle * radians;
  const auto bottom_tan = p.fuse_bottom_angle * radians;
  const Point widest{0.5f, p.fuse_width_location * 0.5f};
  const Point upper{widest[0] - p.fuse_upper_strength * std::cos(top_tan) / 3.0f,
    widest[1] - (-p.fuse_upper_strength * std::sin(top_tan) / 3.0f)};
  const Point lower{widest[0] + (-p.fuse_lower_strength * std::cos(bottom_tan) / 3.0f),
    widest[1] + (-p.fuse_lower_strength * std::sin(bottom_tan) / 3.0f)};
  const auto x = [](Point q) { return Point{q[0] + 0.5f, q[1]}; };
  const auto mirrored = [x](Point q) { return x({-q[0], q[1]}); };
  const Point top{0, 0.5f};
  const Point bottom{0, -0.5f};
  const Point top_handle{p.fuse_top_strength / 3.0f, 0.5f};
  const Point bottom_handle{p.fuse_bottom_strength / 3.0f, -0.5f};
  const std::array<Segment, 4> segments{{
    {x(bottom), mirrored(bottom_handle), mirrored(lower), mirrored(widest)},
    {mirrored(widest), mirrored(upper), mirrored(top_handle), x(top)},
    {x(top), x(top_handle), x(upper), x(widest)},
    {x(widest), x(lower), x(bottom_handle), x(bottom)}
  }};

  std::array<float, 4> start{};
  std::array<float, 4> end{1, 1, 1, 1};
  std::array<std::optional<RoundedJoint>, 4> joints;
  if(p.fuse_corner_radius > 0.001f) {
    for(const std::size_t i : {0u, 2u}) {
      const auto previous = (i + 3) % segments.size();
      joints[i] = ProfileJoints::round_joint(segments[previous], segments[i], p.fuse_corner_radius);
      if(joints[i]) {
        end[previous] = std::min(end[previous], joints[i]->previous_end);
        start[i] = std::max(start[i], joints[i]->next_start);
      }
    }
  }
  const auto count = std::max<std::size_t>(4, divisions / 4);
  std::vector<Point> result;
  for(std::size_t i = 0; i < segments.size(); ++i) {
    if(end[i] - start[i] <= epsilon) {
      continue;
    }
    ProfileJoints::sample_range(result, segments[i], start[i], end[i], count, i == 0);
    if(const auto& joint = joints[(i + 1) % segments.size()]) {
      for(const auto& arc : joint->arcs) {
        ProfileJoints::sample_range(result, arc, 0, 1, count, false);
      }
    }
  }
  if(result.size() > 1 && (std::abs(result.front()[0] - result.back()[0]) > epsilon
    || std::abs(result.front()[1] - result.back()[1]) > epsilon)) {
    result.push_back(result.front());
  }
  return result;
}

}  // namespace webvsp
