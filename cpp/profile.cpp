/**
 * @file Cross-section sampling for analytic profiles.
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

constexpr auto pi = std::numbers::pi_v<float>;

constexpr float epsilon = 1.0e-6f;

/**
 * Constructs closed section outlines for the analytic profile families.
 */
struct ProfileSampling {

  /**
   * Samples an ellipse or superellipse from its rightmost point in perimeter order.
   * @param divisions Requested subdivision count.
   * @param thickness Height-to-width ratio.
   * @param exponent Superellipse shape exponent.
   * @param superellipse Whether to use the general superellipse equation.
   * @return Ordered elliptical perimeter samples.
   */
  static std::vector<Point> sample_ellipse(std::size_t divisions, float thickness, float exponent, bool superellipse) {
    const auto count = divisions * 2;
    std::vector<Point> points;
    points.reserve(count + 1);
    for(std::size_t i = 0; i <= count; ++i) {
      const auto theta = (pi * 2.0f * static_cast<float>(i)) / count;
      auto x = std::cos(theta);
      auto z = std::sin(theta);
      if(superellipse) {
        x = std::copysign(std::pow(std::abs(x), exponent), x);
        z = std::copysign(std::pow(std::abs(z), exponent), z);
      }
      points.push_back({0.5f + 0.5f * x, 0.5f * thickness * z});
    }
    return points;
  }

  /**
   * Samples a rectangle with circular corners, preserving the right-side midpoint
   * as the trailing seam used by ellipse-like profiles. Keeping this seam and
   * winding consistent is required when a loft interpolates a rectangle into a
   * circle or another cross-section family.
   * @param divisions Requested subdivision count.
   * @param thickness Height-to-width ratio.
   * @param radius Normalized corner radius.
   * @return Ordered rounded rectangle perimeter samples.
   */
  static std::vector<Point> sample_rectangle(std::size_t divisions, float thickness, float radius) {
    const auto height = 0.5f * thickness;
    const auto r = std::clamp(radius, 0.0f, std::min(0.5f, height));
    const auto pieces = r <= 1.0e-6f ? std::size_t{6} : std::size_t{9};
    // Keep an interior sample beside every rounded junction so the shared
    // structural-node detector can identify the junction even at low U.
    const auto subdivisions = std::max(divisions, r <= 1.0e-6f ? pieces : pieces * 2);
    const auto base = subdivisions / pieces;
    const auto remainder = subdivisions % pieces;
    std::vector<Point> points;
    const auto line = [&](Point a, Point b, std::size_t count) {
      for(std::size_t i = 1; i <= count; ++i) {
        const auto t = static_cast<float>(i) / count;
        points.push_back({a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t});
      }
    };
    const auto arc = [&](Point center, float from, float to, std::size_t count) {
      for(std::size_t i = 1; i <= count; ++i) {
        const auto theta = from + (to - from) * static_cast<float>(i) / count;
        points.push_back({center[0] + r * std::cos(theta), center[1] + r * std::sin(theta)});
      }
    };
    if(r <= 1.0e-6f) {
      const std::array<std::pair<Point, Point>, 6> segments{{
        {{1, 0}, {1, height}}, {{1, height}, {0, height}},
        {{0, height}, {0, 0}}, {{0, 0}, {0, -height}},
        {{0, -height}, {1, -height}}, {{1, -height}, {1, 0}}
      }};
      points.push_back(segments.front().first);
      for(std::size_t piece = 0; piece < segments.size(); ++piece) {
        const auto count = base + (piece < remainder ? 1 : 0);
        line(segments[piece].first, segments[piece].second, count);
      }
    } else {
      points.push_back({1, 0});
      const auto line_count = [&](std::size_t piece) {
        return base + (piece < remainder ? 1 : 0);
      };
      line({1, 0}, {1, height - r}, line_count(0));
      arc({1 - r, height - r}, 0, pi / 2, line_count(1));
      line({1 - r, height}, {r, height}, line_count(2));
      arc({r, height - r}, pi / 2, pi, line_count(3));
      line({0, height - r}, {0, -height + r}, line_count(4));
      arc({r, -height + r}, pi, 3 * pi / 2, line_count(5));
      line({r, -height}, {1 - r, -height}, line_count(6));
      arc({1 - r, -height + r}, -pi / 2, 0, line_count(7));
      line({1, -height + r}, {1, 0}, line_count(8));
    }
    if(points.front() != points.back()) {
      points.push_back(points.front());
    }
    return points;
  }

  /**
   * Closes nearly coincident endpoints without creating an extra sample.
   * @param points Mutable normalized perimeter.
   */
  static void close_loop(std::vector<Point>& points) {
    if(std::abs(points.front()[0] - points.back()[0]) > epsilon
      || std::abs(points.front()[1] - points.back()[1]) > epsilon) {
      points.push_back(points.front());
    }
  }

  /**
   * Samples a wedge with optional flats and parabolic camber while retaining its vertices.
   * @param divisions Requested perimeter subdivisions.
   * @param params Wedge thickness, flat and camber settings.
   * @return Normalized perimeter of the wedge section.
   */
  static std::vector<Point> sample_wedge(std::size_t divisions, const ProfileParams& params) {
    const auto half = 0.5f * std::max(params.thickness, 0.0f);
    const auto upper = std::clamp(params.thickness_loc, 0.0f, 1.0f);
    const auto lower = params.wedge_symmetric ? upper : std::clamp(params.wedge_lower_loc, 0.0f, 1.0f);
    const auto front_flat = std::clamp(params.wedge_upper_flat, 0.0f, 1.0f - upper);
    const auto back_flat = std::clamp(params.wedge_symmetric ? params.wedge_upper_flat : params.wedge_lower_flat,
      0.0f, 1.0f - lower);
    const auto camber = [&](float x) {
      return std::abs(params.wedge_camber) < epsilon ? 0.0f : params.wedge_camber * (4.0f * x * (1.0f - x));
    };
    const auto lower_z = -half + camber(lower);
    const auto upper_z = half + camber(upper);
    std::vector<Point> corners{{1, camber(1)}};
    if(back_flat > 0.001f) {
      corners.push_back({std::min(lower + back_flat, 1.0f), lower_z});
    }
    corners.insert(corners.end(), {{lower, lower_z}, {0, camber(0)}, {upper, upper_z}});
    if(front_flat > 0.001f) {
      corners.push_back({std::min(upper + front_flat, 1.0f), upper_z});
    }
    ProfileSampling::close_loop(corners);

    if(corners.size() < 2) {
      return corners;
    }
    const auto segments = corners.size() - 1;
    const auto subdivisions = std::max(divisions, segments * 2);
    const auto base = subdivisions / segments;
    const auto remainder = subdivisions % segments;
    std::vector<Point> result;
    result.reserve(subdivisions + 1);
    for(std::size_t segment = 0; segment < segments; ++segment) {
      const auto count = base + (segment < remainder ? 1 : 0);
      const auto& a = corners[segment];
      const auto& b = corners[segment + 1];
      for(std::size_t step = 0; step < count; ++step) {
        const auto t = static_cast<float>(step) / count;
        result.push_back({a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t});
      }
    }
    result.push_back(corners.back());
    return result;
  }

  /**
   * Returns the normalized, optionally mirrored AC 25.773 cockpit section.
   * @param side Cockpit orientation flag.
   * @return Normalized perimeter in the requested orientation.
   */
  static std::vector<Point> sample_cockpit(int side) {
    std::vector<Point> points{{20, 0}, {20, -10}, {10, -17}, {-30, -17}, {-60, -24.5f},
      {-70, -27}, {-95, -27}, {-120, -15}, {-120, 0}, {-120, 15}, {-80, 35}, {-60, 35},
      {-40, 35}, {20, 15}, {20, 0}};
    if(side == 2) {
      for(auto& [x, z] : points) {
        x = -x;
      }
      std::reverse(points.begin(), points.end());
    }
    const auto min_x = side == 2 ? -20.0f : -120.0f;
    for(auto& [x, z] : points) {
      x = (x - min_x) / 140.0f;
      z = (z - 4.0f) / 62.0f;
    }
    return points;
  }
};

}  // namespace

/**
 * Reads section data from the renderer's packed numeric slots.
 * @param values Packed section shape values.
 * @return Profile settings with defaults for missing slots.
 */
ProfileParams Profiles::read_profile_params(std::span<const float> values) {
  ProfileParams params;
  const auto finite = [&](std::size_t index, float fallback) {
    return index < values.size() && std::isfinite(values[index]) ? values[index] : fallback;
  };
  params.camber = finite(0, params.camber);
  params.camber_loc = finite(1, params.camber_loc);
  params.thickness = finite(2, params.thickness);
  params.sharp = finite(3, params.sharp) != 0.0f;
  params.exponent = finite(4, params.exponent);
  params.corner_radius = finite(5, params.corner_radius);
  params.thickness_loc = finite(6, params.thickness_loc);
  params.le_radius_index = finite(7, params.le_radius_index);
  const auto series = std::round(finite(8, params.six_series));
  params.six_series = static_cast<int>(std::fmod(series, 10.0f));
  params.six_series_a = finite(9, params.six_series_a);
  params.wedge_camber = finite(10, params.wedge_camber);
  params.wedge_symmetric = finite(11, params.wedge_symmetric) != 0.0f;
  params.wedge_lower_loc = finite(12, params.wedge_lower_loc);
  params.wedge_upper_flat = finite(13, params.wedge_upper_flat);
  params.wedge_lower_flat = finite(14, params.wedge_lower_flat);
  params.fuse_width_location = finite(19, params.fuse_width_location);
  params.fuse_corner_radius = finite(20, params.fuse_corner_radius);
  params.fuse_top_angle = finite(21, params.fuse_top_angle);
  params.fuse_bottom_angle = finite(22, params.fuse_bottom_angle);
  params.fuse_top_strength = finite(23, params.fuse_top_strength);
  params.fuse_bottom_strength = finite(24, params.fuse_bottom_strength);
  params.fuse_upper_strength = finite(25, params.fuse_upper_strength);
  params.fuse_lower_strength = finite(26, params.fuse_lower_strength);
  params.vkt_epsilon = finite(27, params.vkt_epsilon);
  params.vkt_kappa = finite(28, params.vkt_kappa);
  params.vkt_tau = finite(29, params.vkt_tau);
  const auto mode = std::round(finite(30, params.edit_curve_mode));
  params.edit_curve_mode = mode >= 1 && mode <= 3 ? static_cast<int>(mode) : 0;
  params.cockpit_side = std::round(finite(31, params.cockpit_side)) == 2 ? 2 : 1;
  return params;
}

/**
 * Selects the cross-section generator and produces its planar perimeter.
 * @param name Profile identifier used by the model format.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @param params Shape controls for the selected family.
 * @param file Optional embedded file or edit-curve data.
 * @return Sampled cross section or the family fallback.
 */
std::vector<Point> Profiles::build_profile(std::string_view name, std::uint32_t chord_divs,
  const ProfileParams& params, std::span<const Point> file) {
  const auto divisions = std::max<std::size_t>(chord_divs, 4);
  if(divisions > (std::vector<Point>().max_size() - 1) / 2) {
    return std::vector<Point>{};
  }
  if(auto result = Profiles::build_airfoil_profile(name, divisions, params, file)) {
    return std::move(*result);
  }
  const auto height = std::max(params.thickness, 0.0f);
  if(name == "point") {
    return std::vector<Point>(divisions * 2);
  }
  if(name == "circle" || name == "ellipse" || name == "super_ellipse") {
    const auto exponent = std::max(params.exponent, 0.1f);
    return ProfileSampling::sample_ellipse(divisions, name == "circle" ? 1.0f : height, 2.0f / exponent, name == "super_ellipse");
  }
  if(name == "rectangle" || name == "rounded_rectangle") {
    return ProfileSampling::sample_rectangle(divisions, height, name == "rectangle" ? 0.0f : params.corner_radius);
  }
  if(name == "biconvex") {
    std::vector<Point> section(divisions * 2 + 1);
    for(std::size_t i = 0; i <= divisions; ++i) {
      const auto beta = pi * static_cast<float>(i) / divisions;
      const auto x = 0.5f * (1.0f - std::cos(beta));
      const auto z = 2.0f * height * x * (1.0f - x);
      section[divisions - i] = {x, z};
      if(i > 0) {
        section[divisions + i] = {x, -z};
      }
    }
    return section;
  }
  if(name == "wedge") {
    return ProfileSampling::sample_wedge(divisions, params);
  }
  if(name == "ac25_773") {
    return ProfileSampling::sample_cockpit(params.cockpit_side);
  }
  if(name == "file_fuse" || name == "edit_curve") {
    auto imported = name == "file_fuse" ? Profiles::sample_file_fuse(file, divisions)
      : Profiles::sample_edit_curve(file, divisions, params.edit_curve_mode);
    if(imported) {
      return std::move(*imported);
    }
    return ProfileSampling::sample_ellipse(divisions, 1.0f, 1.0f, false);
  }
  if(name == "general_fuse") {
    return Profiles::sample_general_fuse(divisions, params);
  }
  return Geometry::sample_naca_four(divisions, params.thickness, params.camber, params.camber_loc, params.sharp);
}

}  // namespace webvsp
