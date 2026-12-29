/**
 * @file Shared cross-section parameters for the C++ profile and mesh generators.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include "geometry.h"

namespace webvsp {

/**
 * Values used by the supported cross-section generators.
 */
struct ProfileParams {
  float camber = 0;
  float camber_loc = 0.2f;
  float thickness = 0.1f;
  bool sharp = true;
  float exponent = 2;
  float corner_radius = 0.1f;
  float thickness_loc = 0.3f;
  float le_radius_index = 6;
  int six_series = 63;
  float six_series_a = 1;
  float wedge_camber = 0;
  bool wedge_symmetric = true;
  float wedge_lower_loc = 0.5f;
  float wedge_upper_flat = 0;
  float wedge_lower_flat = 0;
  float fuse_width_location = 0;
  float fuse_corner_radius = 0;
  float fuse_top_angle = 90;
  float fuse_bottom_angle = 90;
  float fuse_top_strength = 0.83f;
  float fuse_bottom_strength = 0.83f;
  float fuse_upper_strength = 0.83f;
  float fuse_lower_strength = 0.83f;
  float vkt_epsilon = 0.1f;
  float vkt_kappa = 0.1f;
  float vkt_tau = 10;
  int edit_curve_mode = 0;
  int cockpit_side = 1;
};

/**
 * Builds normalized perimeters from packed profile parameters and optional file coordinates.
 */
struct Profiles {

  /// Resolves the JavaScript shape-parameter buffer, defaulting missing and non-finite values.
  static ProfileParams read_profile_params(std::span<const float> values);

  /// Returns section points for the requested cross-section family.
  static std::vector<Point> build_profile(std::string_view name, std::uint32_t chord_divs,
    const ProfileParams& params, std::span<const Point> file = {});

  /// Samples the four general fuselage quadrants and their optional rounded joints.
  static std::vector<Point> sample_general_fuse(std::size_t divisions, const ProfileParams& params);

  /// Resamples an imported fuselage profile with shape-preserving interpolation.
  static std::optional<std::vector<Point>> sample_file_fuse(std::span<const Point> file, std::size_t divisions);

  /// Samples an editable perimeter's linear, PCHIP, or cubic segments.
  static std::optional<std::vector<Point>> sample_edit_curve(std::span<const Point> file, std::size_t divisions, int mode);

  /// Builds one of the cambered airfoil profile families.
  static std::optional<std::vector<Point>> build_airfoil_profile(std::string_view name, std::size_t divisions,
    const ProfileParams& params, std::span<const Point> file);
};

}  // namespace webvsp
