/**
 * @file Sweeps a NACA four-digit profile around a closed duct spine.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "geometry.h"

#include <algorithm>
#include <cmath>
#include <numbers>

namespace webvsp {
namespace {

constexpr float epsilon = 1.0e-6f;

/**
 * Samples the closed path along which the duct section is swept.
 */
struct DuctSpine {

  /**
   * Removes the duplicate closing point before building an indexed periodic grid.
   * @param points Closed perimeter to modify in place.
   */
  static void remove_closing_point(std::vector<Point>& points) {
    if(points.size() > 2 && std::abs(points.front()[0] - points.back()[0]) <= epsilon
      && std::abs(points.front()[1] - points.back()[1]) <= epsilon) {
      points.pop_back();
    }
  }

  /**
   * Samples the four cubic spine segments, starting at the widest positive Y station.
   * @param shape Position of the spine shoulders.
   * @param width Full lateral dimension in model units.
   * @param height Full vertical dimension in model units.
   * @param divisions Requested number of spine subdivisions.
   * @return Closed planar spine samples in traversal order.
   */
  static std::vector<Point> sample_spine(float shape, float width, float height, std::uint32_t divisions) {
    constexpr float strength = 0.83f;
    constexpr float tangent = 90.0f * (std::numbers::pi_v<float> / 180.0f);
    const auto w = 0.5f * width;
    const auto h = 0.5f * height;
    const auto mid = shape * h;
    const auto horizontal = strength * width / 3.0f;
    const auto vertical_x = strength * height * std::cos(tangent) / 3.0f;
    const auto vertical_y = strength * height * std::sin(tangent) / 3.0f;

    const Point control[] = {
      {w, mid}, {w - vertical_x, mid - vertical_y}, {horizontal, -h}, {0, -h},
      {-horizontal, -h}, {-w + vertical_x, mid - vertical_y}, {-w, mid},
      {-w + vertical_x, mid + vertical_y}, {-horizontal, h}, {0, h},
      {horizontal, h}, {w - vertical_x, mid + vertical_y}, {w, mid}
    };
    std::vector<Point> spine;
    spine.reserve(divisions + 1);
    for(std::uint32_t segment = 0; segment < 4; ++segment) {
      const auto steps = divisions / 4 + (segment < divisions % 4 ? 1 : 0);
      const auto* p = control + segment * 3;
      for(std::uint32_t i = segment == 0 ? 0 : 1; i <= steps; ++i) {
        const auto t = static_cast<float>(i) / steps;
        spine.push_back({
          Geometry::bezier(p[0][0], p[1][0], p[2][0], p[3][0], t),
          Geometry::bezier(p[0][1], p[1][1], p[2][1], p[3][1], t)
        });
      }
    }
    DuctSpine::remove_closing_point(spine);
    return spine;
  }
};

}  // namespace

/**
 * Sweeps and stitches an airfoil around a closed duct spine.
 * @param spine_shape Position of the spine shoulders.
 * @param spine_width Full lateral spine dimension.
 * @param spine_height Full vertical spine dimension.
 * @param chord Section chord length.
 * @param thickness Thickness-to-chord ratio.
 * @param camber Maximum camber-to-chord ratio.
 * @param camber_loc Chord fraction at maximum camber.
 * @param invert Whether to reverse the section orientation.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @return Indexed duct surface mesh.
 */
Mesh Geometry::generate_duct_mesh(float spine_shape, float spine_width, float spine_height, float chord,
  float thickness, float camber, float camber_loc, bool invert, std::uint32_t chord_divs) {
  if(!MeshDimensions::positive_dimension(spine_width) || !MeshDimensions::positive_dimension(spine_height) || !MeshDimensions::positive_dimension(chord)) {
    return {};
  }
  chord_divs = std::max(chord_divs, std::uint32_t{4});
  const auto spine = DuctSpine::sample_spine(std::clamp(spine_shape, -1.0f, 1.0f), spine_width,
    spine_height, std::max(chord_divs * 2, std::uint32_t{24}));
  auto profile = Geometry::sample_naca_four(chord_divs, std::fmax(thickness, 0), camber, camber_loc, true);
  // The sharp trailing edge has two distinct surface normals. Keep the
  // closing sample at exactly the same point, with its own vertex index.
  profile.back() = profile.front();
  for(auto& [x, z] : profile) {
    x = (x - 0.5f) * chord;
    z *= chord;
    if(invert) {
      z = -z;
    }
  }
  const auto rows = static_cast<std::uint32_t>(spine.size());
  const auto columns = static_cast<std::uint32_t>(profile.size());
  Mesh mesh;
  mesh.positions.reserve(rows * columns * 3);
  mesh.indices.reserve(rows * (columns - 1) * 6);
  Point center{};
  for(const auto& [y, z] : spine) {
    center[0] += y;
    center[1] += z;
  }
  const auto scale = 1.0f / rows;
  center[0] *= scale;
  center[1] *= scale;

  for(std::uint32_t i = 0; i < rows; ++i) {
    const auto& previous = spine[(i + rows - 1) % rows];
    const auto& current = spine[i];
    const auto& next = spine[(i + 1) % rows];
    auto ty = next[0] - previous[0];
    auto tz = next[1] - previous[1];
    auto length = std::sqrt(ty * ty + tz * tz);
    if(length == 0) {
      ty = next[0] - current[0];
      tz = next[1] - current[1];
      length = std::sqrt(ty * ty + tz * tz);
    }
    if(length == 0) {
      ty = 1;
      tz = 0;
      length = 1;
    }
    auto ny = -(tz / length);
    auto nz = ty / length;
    auto normal_length = std::sqrt(ny * ny + nz * nz);
    if(normal_length < epsilon) {
      ny = current[0] - center[0];
      nz = current[1] - center[1];
      normal_length = std::sqrt(ny * ny + nz * nz);
    }
    if(normal_length < epsilon) {
      ny = 1;
      nz = 0;
      normal_length = 1;
    }
    ny /= normal_length;
    nz /= normal_length;
    if((current[0] - center[0]) * ny + (current[1] - center[1]) * nz < 0) {
      ny = -ny;
      nz = -nz;
    }
    for(const auto& [x, z] : profile) {
      Geometry::append(mesh.positions, {x, current[0] + ny * z, current[1] + nz * z});
    }

    const auto next_row = (i + 1) % rows;
    for(std::uint32_t j = 0; j + 1 < columns; ++j) {
      const auto next_col = j + 1;
      const auto a = i * columns + j;
      const auto b = next_row * columns + j;
      const auto c = next_row * columns + next_col;
      const auto d = i * columns + next_col;
      Geometry::append(mesh.indices, {a, b, c, a, c, d});
    }
  }
  return mesh;
}

}  // namespace webvsp
