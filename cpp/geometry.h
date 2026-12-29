/**
 * @file Mesh buffers and single-precision interpolation shared by the geometry generators.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include <array>
#include <cmath>
#include <cstdint>
#include <initializer_list>
#include <optional>
#include <span>
#include <string_view>
#include <utility>
#include <vector>

namespace webvsp {

/**
 * Indexed triangle mesh with consecutive X, Y, and Z coordinates.
 */
struct Mesh {
  std::vector<float> positions;
  std::vector<std::uint32_t> indices;
  /// Number of leading vertices that belong to the original loft surface.
  /// End-cap vertices and hollow-body inner walls are appended after this range.
  std::uint32_t loft_vertex_count = 0;
};

/// X and Y control-point coordinates of a scalar design curve.
using Point = std::array<float, 2>;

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

/**
 * Evaluates a packed design curve or its derivative at a scalar coordinate.
 */
struct CurveSampling {

  /// Evaluates a curve's value or first derivative given consecutive XY pairs.
  static float evaluate_curve(std::uint32_t type, std::span<const float> coordinates, float x, bool derivative);
};

/**
 * Builds indexed meshes and appends consistently wound faces and end caps.
 */
struct Geometry {

  /**
   * Appends values to a flat buffer in the supplied order.
   * @tparam T Element type of the native buffer.
   * @param buffer Destination buffer to extend.
   * @param values Input values in append order.
   */
  template<class T>
  static void append(std::vector<T>& buffer, std::initializer_list<T> values) {
    buffer.insert(buffer.end(), values);
  }

  /**
   * Reverses all existing faces while preserving the vertex and triangle order.
   * @param mesh Indexed triangle mesh whose faces should point the other way.
   */
  static void reverse_winding(Mesh& mesh) {
    for(std::size_t i = 0; i + 2 < mesh.indices.size(); i += 3) {
      std::swap(mesh.indices[i + 1], mesh.indices[i + 2]);
    }
  }

  /**
   * Closes a repeated-seam perimeter with a triangle fan. The cap receives its
   * own rim vertices so its planar normals remain sharp instead of being averaged
   * with the adjoining side surface.
   * @param mesh Mesh receiving duplicated rim vertices and cap triangles.
   * @param start First source rim vertex.
   * @param columns Rim vertex count including the repeated seam.
   * @param reverse Reverse triangle winding for the opposite end of a loft.
   */
  static void append_planar_cap(Mesh& mesh, std::uint32_t start, std::uint32_t columns, bool reverse) {
    const auto vertex_count = mesh.positions.size() / 3;
    if(columns < 3 || start > vertex_count || columns > vertex_count - start) {
      return;
    }
    std::array<float, 3> center{};
    for(std::uint32_t point = 0; point + 1 < columns; ++point) {
      const auto offset = static_cast<std::size_t>(start + point) * 3;
      center[0] += mesh.positions[offset];
      center[1] += mesh.positions[offset + 1];
      center[2] += mesh.positions[offset + 2];
    }
    const auto scale = 1.0f / static_cast<float>(columns - 1);
    const auto center_index = static_cast<std::uint32_t>(vertex_count);
    Geometry::append(mesh.positions, {center[0] * scale, center[1] * scale, center[2] * scale});
    const auto rim_start = center_index + 1;
    for(std::uint32_t point = 0; point < columns; ++point) {
      const auto offset = static_cast<std::size_t>(start + point) * 3;
      const auto x = mesh.positions[offset];
      const auto y = mesh.positions[offset + 1];
      const auto z = mesh.positions[offset + 2];
      Geometry::append(mesh.positions, {x, y, z});
    }
    for(std::uint32_t point = 0; point + 1 < columns; ++point) {
      if(reverse) {
        Geometry::append(mesh.indices, {center_index, rim_start + point + 1, rim_start + point});
      } else {
        Geometry::append(mesh.indices, {center_index, rim_start + point, rim_start + point + 1});
      }
    }
  }

  /**
   * Closes the material between repeated-seam outer and inner rims. Both rims
   * are duplicated so the annular cap keeps normals independent of both walls.
   * @param mesh Mesh receiving duplicated rim vertices and cap triangles.
   * @param outer First source vertex on the outer rim.
   * @param inner First source vertex on the inner rim.
   * @param columns Vertex count per rim including the repeated seam.
   * @param reverse Reverse triangle winding for the opposite end of a loft.
   */
  static void append_planar_annular_cap(Mesh& mesh, std::uint32_t outer, std::uint32_t inner,
    std::uint32_t columns, bool reverse) {
    const auto vertex_count = mesh.positions.size() / 3;
    if(columns < 2 || outer > vertex_count || columns > vertex_count - outer
      || inner > vertex_count || columns > vertex_count - inner) {
      return;
    }
    const auto outer_start = static_cast<std::uint32_t>(vertex_count);
    for(const auto start : {outer, inner}) {
      for(std::uint32_t point = 0; point < columns; ++point) {
        const auto offset = static_cast<std::size_t>(start + point) * 3;
        const auto x = mesh.positions[offset];
        const auto y = mesh.positions[offset + 1];
        const auto z = mesh.positions[offset + 2];
        Geometry::append(mesh.positions, {x, y, z});
      }
    }
    const auto inner_start = outer_start + columns;
    for(std::uint32_t point = 0; point + 1 < columns; ++point) {
      const auto outer_next = outer_start + point + 1;
      const auto inner_next = inner_start + point + 1;
      if(reverse) {
        Geometry::append(mesh.indices, {outer_start + point, inner_next, outer_next,
          outer_start + point, inner_start + point, inner_next});
      } else {
        Geometry::append(mesh.indices, {outer_start + point, outer_next, inner_next,
          outer_start + point, inner_next, inner_start + point});
      }
    }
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
  static float bezier(float p0, float p1, float p2, float p3, float t) {
    const auto u = 1.0f - t;
    const auto u2 = u * u;
    const auto t2 = t * t;
    return p0 * (u2 * u) + p1 * (3.0f * u2 * t) + p2 * (3.0f * u * t2) + p3 * (t2 * t);
  }

  /// Generates a rectangular solid whose front face is at X = 0.
  static Mesh generate_box_mesh(float length, float breadth, float height);

  /// Generates a closed solid cylinder from X = 0 to X = length, radius = diameter / 2.
  static Mesh generate_cylinder_mesh(float length, float diameter);

  /// Generates a cone whose base is in the YZ plane.
  static Mesh generate_cone_mesh(float height, float diameter);

  /// Generates a disk in the YZ plane.
  static Mesh generate_disk_mesh(float diameter);

  /// Generates an ellipsoid whose longitudinal extent is [0, 2 * a_radius].
  static Mesh generate_ellipsoid_mesh(float a_radius, float b_radius, float c_radius);

  /// Generates a streamlined pod along +X.
  static Mesh generate_pod_mesh(float length, float fine_ratio);

  /// Samples the NACA four-digit profile from the upper trailing edge around the perimeter.
  static std::vector<Point> sample_naca_four(std::size_t divisions, float thickness, float camber, float camber_loc, bool sharp);

  /// Generates a duct by sweeping a NACA section around a closed spine.
  static Mesh generate_duct_mesh(float spine_shape, float spine_width, float spine_height, float chord,
    float thickness, float camber, float camber_loc, bool invert, std::uint32_t chord_divs);

  /// Generates blades and an optional actuator disk from packed design and station data.
  static Mesh generate_propeller(std::span<const std::uint32_t> types, std::span<const float> controls, std::span<const float> shape,
    std::span<const float> files, std::span<const std::uint32_t> counts, std::uint32_t section_count, std::uint32_t chord_divs,
    std::span<const std::uint32_t> curve_types, std::span<const std::uint32_t> curve_counts,
    std::span<const float> curve_points, std::span<const float> parameters);
};

/**
 * Validates positive model dimensions without clamping small parts.
 */
struct MeshDimensions {

  /**
   * Tests a required dimension without imposing a minimum in model units.
   * @param value Length or scale passed to a single-precision generator.
   * @return True for finite positive values.
   */
  static bool positive_dimension(float value) {
    return std::isfinite(value) && value > 0;
  }
};

}  // namespace webvsp
