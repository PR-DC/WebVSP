/**
 * @file Wing lofting and bodies of revolution from sampled perimeters.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"
#include "geometry-math.h"

#include <algorithm>
#include <cmath>
#include <numbers>

namespace webvsp {
namespace {

constexpr auto radians = std::numbers::pi_v<float> / 180.0f;
constexpr std::uint32_t radial_segments = 32;

/**
 * Connects two vertex rows into a triangle strip with consistent winding.
 * @param mesh Mesh receiving the triangle indices.
 * @param a Vertex index of the first row.
 * @param b Vertex index of the second row.
 * @param columns Number of vertices per row.
 */
void connect_rows(Mesh& mesh, std::uint32_t a, std::uint32_t b, std::uint32_t columns) {
  for(std::uint32_t i = 0; i + 1 < columns; ++i) {
    append(mesh.indices, {a + i, b + i, b + i + 1, a + i, b + i + 1, a + i + 1});
  }
}

/**
 * Closes one spanwise end of a loft with a planar fan. The profile already
 * repeats its seam, so the fan uses every perimeter interval exactly once.
 * @param mesh Mesh receiving the center vertex and cap indices.
 * @param start First vertex of the end row.
 * @param columns Number of vertices in the row, including the repeated seam.
 * @param reverse Reverse triangle winding for the opposite end of the loft.
 */
void append_row_cap(Mesh& mesh, std::uint32_t start, std::uint32_t columns, bool reverse) {
  if(columns < 3 || start > mesh.positions.size() / 3 || columns > mesh.positions.size() / 3 - start) {
    return;
  }
  Vec3 center{};
  for(std::uint32_t i = 0; i + 1 < columns; ++i) {
    const auto offset = static_cast<std::size_t>(start + i) * 3;
    center = center + Vec3{mesh.positions[offset], mesh.positions[offset + 1], mesh.positions[offset + 2]};
  }
  center = center * (1.0f / static_cast<float>(columns - 1));
  const auto center_index = static_cast<std::uint32_t>(mesh.positions.size() / 3);
  append(mesh.positions, {center.x, center.y, center.z});
  for(std::uint32_t i = 0; i + 1 < columns; ++i) {
    hide_shaded_wire_edge(mesh, center_index, start + i);
    hide_shaded_wire_edge(mesh, center_index, start + i + 1);
    if(reverse) {
      append(mesh.indices, {center_index, start + i + 1, start + i});
    } else {
      append(mesh.indices, {center_index, start + i, start + i + 1});
    }
  }
}

}  // namespace

/**
 * Builds an indexed wing surface from the panel and airfoil definition.
 * @param types Packed profile types in station order.
 * @param shape Packed per-section profile settings.
 * @param file_points Flattened embedded planar profile coordinates.
 * @param file_counts Number of embedded profile points for each station.
 * @param airfoil_count Number of source airfoil stations.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @param sections Packed wing panel dimensions and angles.
 * @param section_count Number of stations or panels described by the supplied arrays.
 * @param span_divs Number of spanwise subdivisions for each panel.
 * @param solid Whether to close the root and tip profiles.
 * @return Indexed wing mesh with connected spanwise rows.
 */
Mesh generate_wing_mesh(std::span<const std::uint32_t> types, std::span<const float> shape,
  std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
  std::uint32_t airfoil_count, std::uint32_t chord_divs, std::span<const float> sections,
  std::uint32_t section_count, std::span<const std::uint32_t> span_divs, bool solid) {
  constexpr std::size_t span_stride = 7;
  section_count = std::max(section_count, 1u);
  if(section_count > sections.size() / span_stride) {
    return Mesh{};
  }
  const auto panel_count = std::min(section_count, std::max(airfoil_count, 2u) - 1);
  std::vector<std::vector<Point>> profiles;
  profiles.reserve(panel_count + 1);
  std::size_t cursor = 0;
  for(std::size_t i = 0; i <= panel_count; ++i) {
    const auto type = i < types.size() ? types[i] : 0;
    const auto count = i < file_counts.size() ? file_counts[i] : 0;
    if(count > (file_points.size() - cursor) / 2) {
      return Mesh{};
    }
    const auto parameters = i < shape.size() / shape_parameter_stride
      ? shape.subspan(i * shape_parameter_stride, shape_parameter_stride) : std::span<const float>{};
    auto profile = read_section_profile(type, chord_divs, parameters, file_points.subspan(cursor, count * 2));
    if(profile.size() < 2) {
      return Mesh{};
    }
    profiles.push_back(std::move(profile));
    cursor += count * 2;
  }
  if(cursor != file_points.size()) {
    return Mesh{};
  }

  const auto reference = section_area(profiles.front());
  std::size_t columns = 4;
  for(auto& profile : profiles) {
    profile = align_chord(std::move(profile), reference);
    columns = std::max(columns, profile.size());
  }
  for(std::size_t i = 0; i < profiles.size(); ++i) {
    const auto type = i < types.size() ? types[i] : 0;
    profiles[i] = resample_section(std::move(profiles[i]), columns,
      section_node_policy(type));
  }
  std::vector<std::uint32_t> subdivisions;
  subdivisions.reserve(panel_count);
  std::uint64_t rows = 1;
  for(std::size_t i = 0; i < panel_count; ++i) {
    const auto divisions = i < span_divs.size() ? std::max(span_divs[i], 1u) : 1u;
    rows += divisions;
    subdivisions.push_back(divisions);
  }
  Mesh mesh;
  if(rows > mesh.positions.max_size() / 3 / columns
    || rows - 1 > mesh.indices.max_size() / 6 / (columns - 1)) {
    return mesh;
  }
  mesh.positions.reserve(rows * columns * 3);
  mesh.indices.reserve((rows - 1) * (columns - 1) * 6);
  float x_offset = 0;
  float y_offset = 0;
  float z_offset = 0;
  for(std::size_t i = 0; i < panel_count; ++i) {
    const auto values = sections.subspan(i * span_stride, span_stride);
    const auto span = values[0];
    const auto root_chord = values[1];
    const auto tip_chord = values[2];
    const auto sweep = std::tan(values[3] * radians);
    const auto dihedral = std::tan(values[4] * radians);
    const auto twist_cos = std::cos(values[5] * radians);
    const auto twist_sin = std::sin(values[5] * radians);
    const auto divisions = subdivisions[i];
    for(std::uint32_t row = i == 0 ? 0 : 1; row <= divisions; ++row) {
      const auto t = static_cast<float>(row) / divisions;
      const auto y = span * t;
      const auto chord = root_chord + (tip_chord - root_chord) * t;
      const auto pivot = values[6] * chord;
      for(std::size_t col = 0; col < columns; ++col) {
        const auto& [rx, rz] = profiles[i][col];
        const auto& [tx, tz] = profiles[i + 1][col];
        const auto root_x = rx * root_chord;
        const auto root_z = rz * root_chord;
        const auto x = root_x + (tx * tip_chord - root_x) * t - pivot;
        const auto z = root_z + (tz * tip_chord - root_z) * t;
        const auto rotated_x = x * twist_cos + z * twist_sin;
        const auto rotated_z = -x * twist_sin + z * twist_cos;
        append(mesh.positions, {rotated_x + pivot + sweep * y + x_offset, y_offset + y, rotated_z + dihedral * y + z_offset});
      }
    }
    x_offset += sweep * span;
    y_offset += span;
    z_offset += dihedral * span;
  }
  const auto count = static_cast<std::uint32_t>(columns);
  for(std::uint32_t row = 1; row < rows; ++row) {
    connect_rows(mesh, (row - 1) * count, row * count, count);
  }
  mesh.loft_vertex_count = static_cast<std::uint32_t>(mesh.positions.size() / 3);
  if(solid) {
    append_row_cap(mesh, 0, count, true);
    append_row_cap(mesh, static_cast<std::uint32_t>((rows - 1) * columns), count, false);
  }
  return mesh;
}

/**
 * Revolves a section perimeter about the longitudinal X axis.
 * @param type Packed shape or interpolation identifier.
 * @param shape Packed per-section profile settings.
 * @param file_points Flattened embedded planar profile coordinates.
 * @param file_count Number of supplied planar file points.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @param width Full lateral dimension in model units.
 * @param height Full vertical dimension in model units.
 * @param diameter Reference revolution diameter in model units.
 * @param angle Rotation of the input profile in its plane before the revolution, in degrees.
 * @return Indexed surface of the full revolution.
 */
Mesh generate_body_of_revolution(std::uint32_t type, std::span<const float> shape,
  std::span<const float> file_points, std::uint32_t file_count, std::uint32_t chord_divs,
  float width, float height, float diameter, float angle) {
  if(!std::isfinite(width) || !std::isfinite(height) || !std::isfinite(diameter) || !std::isfinite(angle)
    || file_points.size() % 2 != 0 || file_points.size() / 2 != file_count) {
    return Mesh{};
  }
  auto points = read_section_profile(type, chord_divs, shape, file_points);
  auto profile = align_anisotropic(std::move(points));
  const auto closed = profile.size() > 2 && same_point(profile.front(), profile.back());
  if(closed) {
    profile.pop_back();
  }
  if(profile.size() < 2) {
    return Mesh{};
  }

  width = std::max(width, 0.0f);
  height = std::max(height, 0.0f);
  const auto radius = std::max(diameter, 0.0f) * 0.5f;
  const auto cosine = std::cos(angle * radians);
  const auto sine = std::sin(angle * radians);
  constexpr auto columns = radial_segments + 1;
  const auto segments = profile.size() - (closed ? 0 : 1);
  Mesh mesh;
  if(profile.size() > mesh.positions.max_size() / 3 / columns ||
    segments > mesh.indices.max_size() / 6 / radial_segments) {
    return mesh;
  }
  mesh.positions.reserve(profile.size() * columns * 3);
  mesh.indices.reserve(segments * radial_segments * 6);
  for(const auto& [u, v] : profile) {
    const auto x = u * width;
    const auto y = v * height;
    const auto axial = x * cosine - y * sine;
    const auto radial = x * sine + y * cosine + radius;
    for(std::uint32_t i = 0; i <= radial_segments; ++i) {
      const auto theta = (std::numbers::pi_v<float> * 2.0f) * (static_cast<float>(i) / radial_segments);
      append(mesh.positions, {axial, radial * std::cos(theta), radial * std::sin(theta)});
    }
  }
  for(std::uint32_t i = 0; i < segments; ++i) {
    const auto next = static_cast<std::uint32_t>((i + 1) % profile.size());
    connect_rows(mesh, i * columns, next * columns, columns);
  }
  return mesh;
}

}  // namespace webvsp
