/**
 * @file Cardinal samples on a fuselage cross-section perimeter.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"

#include <algorithm>
#include <cmath>
#include <numbers>

namespace webvsp {
namespace {

constexpr float ep = section_epsilon;

/**
 * Intersection of a section ray with one of the sampled perimeter segments.
 */
struct Hit {
  float distance;
  SectionSample sample;
};

/**
 * Locates the four axial intersections of a closed cross section.
 */
struct CardinalIntersections {

  /**
   * Finds the first positive intersection along a ray, retaining the polyline segment parameter.
   * @param points Ordered sample or control point coordinates.
   * @param center Center of the section in its local plane.
   * @param dir Planar ray direction.
   * @param projected Whether to use the projected-point fallback.
   * @return The first forward intersection, or an empty optional when the ray misses.
   */
  static std::optional<Hit> ray_hit(std::span<const Point> points, Point center, Point dir, bool projected) {
    if(points.size() < 2 || !Sections::same_point(points.front(), points.back())) {
      return std::nullopt;
    }
    std::optional<Hit> best;
    for(std::size_t i = 0; i + 1 < points.size(); ++i) {
      const auto& p = points[i];
      const auto& q = points[i + 1];
      const auto y = q[0] - p[0];
      const auto z = q[1] - p[1];
      const auto cy = p[0] - center[0];
      const auto cz = p[1] - center[1];
      const auto det = projected ? dir[0] * z - dir[1] * y : dir[0] * -z + dir[1] * y;
      if(std::abs(det) < (projected ? 1.0e-8f : ep)) {
        continue;
      }
      const auto distance = projected ? (cy * z - cz * y) / det : (cy * -z + cz * y) / det;
      const auto t = projected ? (cy * dir[1] - cz * dir[0]) / det : (dir[0] * cz - dir[1] * cy) / det;
      if(distance >= 0 && t >= 0 && t <= 1 && (!best || distance < best->distance)) {
        best = Hit{distance, {i, t}};
      }
    }
    return best;
  }

  /**
   * Computes the nearest nonnegative intersection with one ellipse.
   * @param origin Ray origin.
   * @param dir Ray direction.
   * @param center Ellipse center.
   * @param ry Lateral semiaxis.
   * @param rz Vertical semiaxis.
   * @return Ray distance to the ellipse, if the ray intersects it.
   */
  static std::optional<float> ellipse_hit(Point origin, Point dir, Point center, float ry, float rz) {
    if(ry <= ep || rz <= ep) {
      return std::nullopt;
    }
    const auto [dy, dz] = dir;
    const auto cy = origin[0] - center[0];
    const auto cz = origin[1] - center[1];
    const auto iy = 1.0f / ry;
    const auto iz = 1.0f / rz;
    const auto a = (dy * dy) * iy * iy + (dz * dz) * iz * iz;
    if(std::abs(a) < ep) {
      return std::nullopt;
    }
    const auto b = 2.0f * (cy * dy * iy * iy + cz * dz * iz * iz);
    const auto c = (cy * cy) * iy * iy + (cz * cz) * iz * iz - 1.0f;
    const auto discriminant = b * b - 4.0f * a * c;
    if(discriminant < 0) {
      return std::nullopt;
    }
    const auto root = std::sqrt(discriminant);
    for(const auto t : {(-b - root) / (2.0f * a), (-b + root) / (2.0f * a)}) {
      if(t >= 0 && std::isfinite(t)) {
        return t;
      }
    }
    return std::nullopt;
  }

  /**
   * Resolves the finite ray hit on the straight edges or elliptical corners.
   * @param center Center of the section in its local plane.
   * @param dir Planar ray direction.
   * @param width Full lateral dimension in model units.
   * @param height Full vertical dimension in model units.
   * @param ry Lateral corner radius.
   * @param rz Vertical corner radius.
   * @return Ray distance to the rounded rectangle, if a hit exists.
   */
  static std::optional<float> rectangle_hit(Point center, Point dir, float width, float height, float ry, float rz) {
    if(width <= ep || height <= ep) {
      return std::nullopt;
    }
    const auto [dy, dz] = dir;
    const auto y_extent = width - ry;
    const auto z_extent = height - rz;
    const auto y_min = center[0] - y_extent;
    const auto y_max = center[0] + y_extent;
    const auto z_min = center[1] - z_extent;
    const auto z_max = center[1] + z_extent;
    std::optional<float> best;
    const auto consider = [&](float t) {
      if(t >= 0 && std::isfinite(t) && (!best || t < *best)) {
        best = t;
      }
    };
    for(const auto sign : {-1.0f, 1.0f}) {
      if(std::abs(dz) > ep) {
        const auto z_line = center[1] + sign * height;
        const auto t = (z_line - center[1]) / dz;
        const auto y = center[0] + t * dy;
        if(y >= y_min - ep && y <= y_max + ep) {
          consider(t);
        }
      }
      if(std::abs(dy) > ep) {
        const auto y_line = center[0] + sign * width;
        const auto t = (y_line - center[0]) / dy;
        const auto z = center[1] + t * dz;
        if(z >= z_min - ep && z <= z_max + ep) {
          consider(t);
        }
      }
    }
    if(ry > ep && rz > ep) {
      for(const auto sx : {1.0f, -1.0f}) {
        for(const auto sz : {1.0f, -1.0f}) {
          const Point corner{center[0] + sx * y_extent, center[1] + sz * z_extent};
          if(const auto hit = CardinalIntersections::ellipse_hit(center, dir, corner, ry, rz)) {
            const auto y = center[0] + *hit * dy;
            const auto z = center[1] + *hit * dz;
            const auto y_ok = sx > 0 ? y >= center[0] + width - ry - ep : y <= center[0] - width + ry + ep;
            const auto z_ok = sz > 0 ? z >= center[1] + height - rz - ep : z <= center[1] - height + rz + ep;
            if(y_ok && z_ok) {
              consider(*hit);
            }
          }
        }
      }
    }
    return best;
  }

  /**
   * Finds the direction from the center to the analytic or sampled profile boundary.
   * @param points Ordered sample or control point coordinates.
   * @param center Center of the section in its local plane.
   * @param dir Requested planar search direction.
   * @param type Packed shape or interpolation identifier.
   * @param width Full lateral dimension in model units.
   * @param height Full vertical dimension in model units.
   * @param shape Parameters of the active section profile.
   * @return Direction from the section center toward the selected boundary.
   */
  static Point radial_direction(std::span<const Point> points, Point center, Point dir, std::uint32_t type,
    float width, float height, const ProfileParams& shape) {
    const auto half_w = 0.5f * std::abs(width);
    const auto half_h = 0.5f * std::abs(height);
    std::optional<Point> target;
    if(type >= 1 && type <= 3) {
      const auto n = type == 3 ? std::max(shape.exponent, 0.1f) : 2.0f;
      const auto term = std::pow(std::abs(dir[0]) / std::max(half_w, ep), n)
        + std::pow(std::abs(dir[1]) / std::max(half_h, ep), n);
      if(term > ep) {
        const auto t = std::pow(term, -1.0f / n);
        target = Point{center[0] + dir[0] * t, center[1] + dir[1] * t};
      }
    } else if(type == 4) {
      const auto radius = std::clamp(shape.corner_radius, 0.0f, 0.5f);
      if(const auto t = CardinalIntersections::rectangle_hit(center, dir, half_w, half_h,
        std::min(radius * std::abs(width), half_w), std::min(radius * std::abs(height), half_h))) {
        target = Point{center[0] + dir[0] * *t, center[1] + dir[1] * *t};
      }
    }
    if(!target) {
      if(const auto hit = CardinalIntersections::ray_hit(points, center, dir, true)) {
        const auto [i, t] = hit->sample;
        const auto& a = points[i];
        const auto& b = points[i + 1];
        target = Point{a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t};
      }
    }
    if(target) {
      const auto y = (*target)[0] - center[0];
      const auto z = (*target)[1] - center[1];
      const auto squared = y * y + z * z;
      if(squared > ep * ep) {
        const auto inverse = 1.0f / std::sqrt(squared);
        return {y * inverse, z * inverse};
      }
    }
    const auto inverse = 1.0f / std::sqrt(dir[0] * dir[0] + dir[1] * dir[1]);
    return {dir[0] * inverse, dir[1] * inverse};
  }
};

}  // namespace

/**
 * Locates the four skinning reference samples on a section perimeter.
 * @param points Ordered sample or control point coordinates.
 * @param center Center of the section in its local plane.
 * @param type Packed shape or interpolation identifier.
 * @param width Full lateral dimension in model units.
 * @param height Full vertical dimension in model units.
 * @param shape Parameters of the active section profile.
 * @return Samples in top, right, bottom, left order.
 */
std::array<SectionSample, 4> Sections::section_cardinals(std::span<const Point> points, Point center, std::uint32_t type,
  float width, float height, const ProfileParams& shape) {
  constexpr auto pi = std::numbers::pi_v<float>;
  constexpr std::array<float, 4> angles{pi * 0.5f, 0, -pi * 0.5f, pi};
  constexpr std::array<Point, 4> directions{{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}};
  std::array<SectionSample, 4> samples{};
  std::array<std::optional<Hit>, 4> fallback;
  for(std::size_t i = 0; i < 4; ++i) {
    fallback[i] = CardinalIntersections::ray_hit(points, center, directions[i], false);
  }
  const auto complete = std::all_of(fallback.begin(), fallback.end(), [](const auto& value) { return value.has_value(); });
  for(std::size_t i = 0; i < 4; ++i) {
    const Point dir{std::cos(angles[i]), std::sin(angles[i])};
    const auto radial = CardinalIntersections::radial_direction(points, center, dir, type, width, height, shape);
    if(const auto sample = CardinalIntersections::ray_hit(points, center, radial, false)) {
      samples[i] = sample->sample;
    } else if(complete) {
      samples[i] = fallback[i]->sample;
    }
  }
  return samples;
}

}  // namespace webvsp
