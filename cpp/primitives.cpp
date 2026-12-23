/**
 * @file Primitive mesh generation for WebVSP.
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

constexpr std::uint32_t radial_segments = 32;
constexpr std::uint32_t height_segments = 16;
constexpr auto ring_stride = radial_segments + 1;
constexpr float tau = std::numbers::pi_v<float> * 2.0f;

/**
 * Appends a quadrilateral as two triangles with duplicated face vertices.
 * @param mesh Mesh receiving the quadrilateral vertices and indices.
 * @param points Four face vertices in winding order.
 */
void append_face(Mesh& mesh, const std::array<std::array<float, 3>, 4>& points) {
  const auto a = static_cast<std::uint32_t>(mesh.positions.size() / 3);
  for(const auto& point : points) {
    mesh.positions.insert(mesh.positions.end(), point.begin(), point.end());
  }
  append(mesh.indices, {a, a + 1, a + 2, a, a + 2, a + 3});
}

/**
 * Appends a circular row, duplicating its seam vertex for the next strip.
 * @param mesh Mesh receiving the sampled ring.
 * @param x Longitudinal coordinate of the ring.
 * @param radius Radius in model units.
 */
void append_ring(Mesh& mesh, float x, float radius) {
  for(std::uint32_t i = 0; i <= radial_segments; ++i) {
    const auto angle = tau * (static_cast<float>(i) / radial_segments);
    append(mesh.positions, {x, radius * std::cos(angle), radius * std::sin(angle)});
  }
}

/**
 * Connects consecutive circular rings using the generator's winding order.
 * @param mesh Mesh containing two adjacent rings.
 * @param count Number of samples in each ring, including the seam.
 */
void connect_rings(Mesh& mesh, std::uint32_t count) {
  for(std::uint32_t row = 0; row < count; ++row) {
    const auto front = row * ring_stride;
    const auto back = front + ring_stride;
    for(std::uint32_t i = 0; i < radial_segments; ++i) {
      append(mesh.indices, {front + i, back + i, back + i + 1, front + i, back + i + 1, front + i + 1});
    }
  }
}

/**
 * Appends a circular cap around a center vertex and a newly generated rim.
 * @param mesh Mesh receiving the cap vertices and indices.
 * @param radius Cap radius in model units.
 * @param reverse Whether to reverse the cap triangle winding.
 */
void append_cap(Mesh& mesh, float radius, bool reverse) {
  const auto center = static_cast<std::uint32_t>(mesh.positions.size() / 3);
  append(mesh.positions, {0.0f, 0.0f, 0.0f});
  append_ring(mesh, 0.0f, radius);
  for(std::uint32_t i = 0; i < radial_segments; ++i) {
    const auto a = center + 1 + i;
    const auto b = a + 1;
    hide_shaded_wire_edge(mesh, center, a);
    hide_shaded_wire_edge(mesh, center, b);
    append(mesh.indices, {center, reverse ? b : a, reverse ? a : b});
  }
}

}  // namespace

/**
 * Makes the six planar faces of a box starting at X = 0.
 * @param length Extent along X.
 * @param breadth Extent along Y.
 * @param height Extent along Z.
 * @return Indexed box surface.
 */
Mesh generate_box_mesh(float length, float breadth, float height) {
  if(!std::isfinite(length) || !std::isfinite(breadth) || !std::isfinite(height)) {
    return {};
  }
  const auto x = std::max(length, 0.1f);
  const auto y = std::max(breadth, 0.1f) * 0.5f;
  const auto z = std::max(height, 0.1f) * 0.5f;
  Mesh mesh;
  mesh.positions.reserve(72);
  mesh.indices.reserve(36);

  append_face(mesh, {{{x, -y, -z}, {x, y, -z}, {x, y, z}, {x, -y, z}}});
  append_face(mesh, {{{0, y, -z}, {0, -y, -z}, {0, -y, z}, {0, y, z}}});
  append_face(mesh, {{{x, y, -z}, {0, y, -z}, {0, y, z}, {x, y, z}}});
  append_face(mesh, {{{0, -y, -z}, {x, -y, -z}, {x, -y, z}, {0, -y, z}}});
  append_face(mesh, {{{0, -y, z}, {x, -y, z}, {x, y, z}, {0, y, z}}});
  append_face(mesh, {{{0, y, -z}, {x, y, -z}, {x, -y, -z}, {0, -y, -z}}});
  return mesh;
}

/**
 * Makes a cone with a base in the YZ plane.
 * @param height Distance from base to tip along X.
 * @param diameter Base diameter.
 * @return Indexed cone surface including the base.
 */
Mesh generate_cone_mesh(float height, float diameter) {
  if(!std::isfinite(height) || !std::isfinite(diameter)) {
    return {};
  }
  height = std::max(height, 0.1f);
  const auto radius = std::max(diameter * 0.5f, 0.05f);
  Mesh mesh;
  mesh.positions.reserve(((height_segments + 1) * ring_stride + radial_segments + 2) * 3);
  mesh.indices.reserve((height_segments * 2 + 1) * radial_segments * 3);
  for(std::uint32_t i = 0; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    append_ring(mesh, height * t, radius * (1.0f - t));
  }
  connect_rings(mesh, height_segments);
  append_cap(mesh, radius, true);
  return mesh;
}

/**
 * Makes a planar disk in the YZ plane.
 * @param diameter Full diameter in model units.
 * @return Indexed disk surface.
 */
Mesh generate_disk_mesh(float diameter) {
  if(!std::isfinite(diameter)) {
    return {};
  }
  Mesh mesh;
  mesh.positions.reserve((radial_segments + 2) * 3);
  mesh.indices.reserve(radial_segments * 3);
  append_cap(mesh, std::max(diameter * 0.5f, 0.05f), false);
  return mesh;
}

/**
 * Makes an ellipsoid extending from X = 0 to twice its longitudinal semiaxis.
 * @param a_radius Longitudinal semiaxis.
 * @param b_radius Lateral semiaxis.
 * @param c_radius Vertical semiaxis.
 * @return Indexed ellipsoid surface.
 */
Mesh generate_ellipsoid_mesh(float a_radius, float b_radius, float c_radius) {
  if(!std::isfinite(a_radius) || !std::isfinite(b_radius) || !std::isfinite(c_radius)) {
    return {};
  }
  a_radius = std::max(a_radius, 0.1f);
  b_radius = std::max(b_radius, 0.1f);
  c_radius = std::max(c_radius, 0.1f);
  Mesh mesh;
  mesh.positions.reserve((height_segments + 1) * ring_stride * 3);
  mesh.indices.reserve(height_segments * radial_segments * 6);
  for(std::uint32_t y = 0; y <= height_segments; ++y) {
    const auto theta = (static_cast<float>(y) / height_segments) * std::numbers::pi_v<float>;
    const auto ring_radius = std::sin(theta);
    const auto y_axis = std::cos(theta) * b_radius;
    for(std::uint32_t x = 0; x <= radial_segments; ++x) {
      const auto phi = (static_cast<float>(x) / radial_segments) * tau;
      append(mesh.positions, {
        -std::cos(phi) * ring_radius * a_radius + a_radius,
        y_axis,
        std::sin(phi) * ring_radius * c_radius
      });
    }
  }
  for(std::uint32_t y = 0; y < height_segments; ++y) {
    for(std::uint32_t x = 0; x < radial_segments; ++x) {
      const auto a = y * ring_stride + x;
      const auto b = a + ring_stride;
      if(y != 0) {
        append(mesh.indices, {a, b, a + 1});
      }
      if(y != height_segments - 1) {
        append(mesh.indices, {b, b + 1, a + 1});
      }
    }
  }
  return mesh;
}

/**
 * Builds the streamlined pod surface along the longitudinal axis.
 * @param length Full pod length.
 * @param fine_ratio Ratio used to obtain the maximum radius as length divided by fineness.
 * @return Indexed pod surface.
 */
Mesh generate_pod_mesh(float length, float fine_ratio) {
  if(!std::isfinite(length) || !std::isfinite(fine_ratio)) {
    return {};
  }
  length = std::max(length, 0.1f);
  const auto radius = length / std::max(fine_ratio, 1.0f);
  Mesh mesh;
  mesh.positions.reserve((height_segments * 2 + 1) * ring_stride * 3);
  mesh.indices.reserve(height_segments * 2 * radial_segments * 6);
  for(std::uint32_t i = 0; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    append_ring(mesh,
      bezier(0, 0.05f * length, 0.20f * length, 0.50f * length, t),
      std::max(bezier(0, 0.95f * radius, radius, radius, t), 0.0f));
  }
  for(std::uint32_t i = 1; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    append_ring(mesh,
      bezier(0.50f * length, 0.60f * length, 0.95f * length, length, t),
      std::max(bezier(radius, radius, 0.3f * radius, 0, t), 0.0f));
  }
  connect_rings(mesh, height_segments * 2);
  return mesh;
}

}  // namespace webvsp
