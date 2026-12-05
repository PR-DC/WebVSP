/**
 * @file Shared perimeter normalization and interpolation for wing and body meshes.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include "profile.h"

namespace webvsp {

inline constexpr float section_epsilon = 1.0e-6f;
inline constexpr std::size_t shape_parameter_stride = 32;

/// Returns the mathematical signed area of a perimeter.
float section_area(std::span<const Point> points);
/// Scales the chord to unit length, aligning the seam and matching the reference winding.
std::vector<Point> align_chord(std::vector<Point> points, float reference_area);
/// Scales the axes independently around the vertical center and aligns the seam.
std::vector<Point> align_anisotropic(std::vector<Point> points, float reference_area = 0);
/// Resamples a section to the requested number of points, keeping its seam.
std::vector<Point> resample_section(std::vector<Point> points, std::size_t count);
/// Tests whether endpoints match to the section tolerance.
bool same_point(Point a, Point b);
/// Reads a section profile identified by the renderer's packed type ID.
std::vector<Point> read_section_profile(std::uint32_t type, std::uint32_t divisions,
  std::span<const float> parameters, std::span<const float> coordinates);
/**
 * One interpolated point on an indexed section perimeter.
 */
struct SectionSample {
  std::size_t index = 0;
  float t = 0;
};
/// Returns top, right, bottom, and left samples on a section.
std::array<SectionSample, 4> section_cardinals(std::span<const Point> points, Point center, std::uint32_t type,
  float width, float height, const ProfileParams& shape);
/**
 * Fuselage triangles and the editor's skinning defaults and diagnostic guides.
 */
struct FuselageMesh : Mesh {
  std::vector<float> defaults;
  std::vector<float> guides;
};
/// Loft fuselage stations using cubic or quintic skin interpolation.
FuselageMesh generate_fuselage(std::span<const std::uint32_t> types, std::span<const float> shape,
  std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
  std::uint32_t section_count, std::uint32_t chord_divs, std::span<const float> dimensions,
  std::span<const std::uint32_t> subdivision, std::span<const float> values, std::span<const std::uint32_t> flags);
/// Generates a wing from at least two neighboring airfoil profiles.
Mesh generate_wing_mesh(std::span<const std::uint32_t> types, std::span<const float> shape,
  std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
  std::uint32_t airfoil_count, std::uint32_t chord_divs, std::span<const float> sections,
  std::uint32_t section_count, std::span<const std::uint32_t> span_divs);
/// Revolves the requested section around the model X axis.
Mesh generate_body_of_revolution(std::uint32_t type, std::span<const float> shape,
  std::span<const float> file_points, std::uint32_t file_count, std::uint32_t chord_divs,
  float width, float height, float diameter, float angle);

}  // namespace webvsp
