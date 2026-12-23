/**
 * @file Mesh buffers and single-precision interpolation shared by the geometry generators.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include <array>
#include <cstdint>
#include <initializer_list>
#include <optional>
#include <span>
#include <string_view>
#include <vector>

namespace webvsp {

/**
 * Indexed triangle mesh with consecutive X, Y, and Z coordinates.
 */
struct Mesh {
  std::vector<float> positions;
  std::vector<std::uint32_t> indices;
  /// Unordered vertex-index pairs omitted from the shaded-wire overlay. This
  /// records construction edges such as planar cap fan spokes without relying
  /// on where their helper vertices occur in the position buffer.
  std::vector<std::uint32_t> hidden_wire_edges;
  /// Number of leading vertices that belong to the original loft surface.
  /// End-cap centers and hollow-body inner walls are appended after this range.
  std::uint32_t loft_vertex_count = 0;
};

/**
 * Marks one mesh edge as construction topology that should not appear in the
 * shaded-wire overlay. True wireframe mode still renders every triangle edge.
 * @param mesh Mesh receiving the hidden edge pair.
 * @param first First endpoint vertex index.
 * @param second Second endpoint vertex index.
 */
inline void hide_shaded_wire_edge(Mesh& mesh, std::uint32_t first, std::uint32_t second) {
  mesh.hidden_wire_edges.insert(mesh.hidden_wire_edges.end(), {first, second});
}

/// X and Y control-point coordinates of a scalar design curve.
using Point = std::array<float, 2>;

/**
 * Appends values to a flat buffer in the supplied order.
 * @tparam T Element type of the native buffer.
 * @param buffer Destination buffer to extend.
 * @param values Input values in append order.
 */
template<class T>
void append(std::vector<T>& buffer, std::initializer_list<T> values) {
  buffer.insert(buffer.end(), values);
}

/**
 * Evaluates a cubic Bernstein polynomial.
 * @param p0 Start control value.
 * @param p1 First handle value.
 * @param p2 Second handle value.
 * @param p3 End control value.
 * @param t Fraction along the segment from 0 to 1.
 * @return The scalar value of the cubic at the supplied parameter.
 */
inline float bezier(float p0, float p1, float p2, float p3, float t) {
  const auto u = 1.0f - t;
  const auto u2 = u * u;
  const auto t2 = t * t;
  return p0 * (u2 * u) + p1 * (3.0f * u2 * t) + p2 * (3.0f * u * t2) + p3 * (t2 * t);
}

/// Generates a rectangular solid whose front face is at X = 0.
Mesh generate_box_mesh(float length, float breadth, float height);
/// Generates a cone whose base is in the YZ plane.
Mesh generate_cone_mesh(float height, float diameter);
/// Generates a disk in the YZ plane.
Mesh generate_disk_mesh(float diameter);
/// Generates an ellipsoid whose longitudinal extent is [0, 2 * a_radius].
Mesh generate_ellipsoid_mesh(float a_radius, float b_radius, float c_radius);
/// Generates a streamlined pod along +X.
Mesh generate_pod_mesh(float length, float fine_ratio);
/// Samples the NACA four-digit profile from the upper trailing edge around the perimeter.
std::vector<Point> sample_naca_four(std::size_t divisions, float thickness, float camber, float camber_loc, bool sharp);
/// Generates a duct by sweeping a NACA section around a closed spine.
Mesh generate_duct_mesh(float spine_shape, float spine_width, float spine_height, float chord,
  float thickness, float camber, float camber_loc, bool invert, std::uint32_t chord_divs);
/// Generates blades and an optional actuator disk from packed design and station data.
Mesh generate_propeller(std::span<const std::uint32_t> types, std::span<const float> controls, std::span<const float> shape,
  std::span<const float> files, std::span<const std::uint32_t> counts, std::uint32_t section_count, std::uint32_t chord_divs,
  std::span<const std::uint32_t> curve_types, std::span<const std::uint32_t> curve_counts,
  std::span<const float> curve_points, std::span<const float> parameters);
/**
 * Stores sorted curve knots and prepares PCHIP tangents for repeated evaluation.
 */
class DesignCurve {
  std::uint32_t type_;
  std::vector<Point> points_;
  std::vector<float> tangents_;

public:
  /// Sorts the control points and initializes the selected interpolation.
  DesignCurve(std::uint32_t type, std::vector<Point> points);
  /// Evaluates the value or derivative at x.
  float evaluate(float x, bool derivative = false) const;
};
/// Evaluates a curve's value or first derivative given consecutive XY pairs.
float evaluate_curve(std::uint32_t type, std::span<const float> coordinates, float x, bool derivative);

}  // namespace webvsp
