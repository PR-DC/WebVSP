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
 * Assembles primitive faces, radial rings and end caps in index order.
 */
struct PrimitiveTopology {

  /**
   * Appends a quadrilateral as two triangles with duplicated face vertices.
   * @param mesh Mesh receiving the quadrilateral vertices and indices.
   * @param points Four face vertices in winding order.
   */
  static void append_face(Mesh& mesh, const std::array<std::array<float, 3>, 4>& points) {
    const auto a = static_cast<std::uint32_t>(mesh.positions.size() / 3);
    for(const auto& point : points) {
      mesh.positions.insert(mesh.positions.end(), point.begin(), point.end());
    }
    Geometry::append(mesh.indices, {a, a + 1, a + 2, a, a + 2, a + 3});
  }

  /**
   * Appends a circular row, duplicating its seam vertex for the next strip.
   * @param mesh Mesh receiving the sampled ring.
   * @param x Longitudinal coordinate of the ring.
   * @param radius Radius in model units.
   */
  static void append_ring(Mesh& mesh, float x, float radius) {
    for(std::uint32_t i = 0; i <= radial_segments; ++i) {
      // Reuse angle zero at the seam. sin(2*pi) in float leaves a slit.
      const auto angle = tau * (static_cast<float>(i % radial_segments) / radial_segments);
      Geometry::append(mesh.positions, {x, radius * std::cos(angle), radius * std::sin(angle)});
    }
  }

  /**
   * Connects circular rings with outward-facing triangles, omitting the
   * collapsed half of each quad at a pointed end.
   * @param mesh Mesh containing two adjacent rings.
   * @param count Number of strips between rings.
   */
  static void connect_rings(Mesh& mesh, std::uint32_t count) {
    for(std::uint32_t row = 0; row < count; ++row) {
      const auto front = row * ring_stride;
      const auto back = front + ring_stride;
      // Each ring starts at Y = radius, Z = 0.
      const auto front_radius = mesh.positions[front * 3 + 1];
      const auto back_radius = mesh.positions[back * 3 + 1];
      for(std::uint32_t i = 0; i < radial_segments; ++i) {
        if(back_radius > 0) {
          Geometry::append(mesh.indices, {front + i, back + i + 1, back + i});
        }
        if(front_radius > 0) {
          Geometry::append(mesh.indices, {front + i, front + i + 1, back + i + 1});
        }
      }
    }
  }

  /**
   * Appends a circular cap around a center vertex and a newly generated rim.
   * @param mesh Mesh receiving the cap vertices and indices.
   * @param x Longitudinal coordinate of the cap.
   * @param radius Cap radius in model units.
   * @param reverse Whether to reverse the cap triangle winding.
   */
  static void append_cap(Mesh& mesh, float x, float radius, bool reverse) {
    const auto center = static_cast<std::uint32_t>(mesh.positions.size() / 3);
    Geometry::append(mesh.positions, {x, 0.0f, 0.0f});
    PrimitiveTopology::append_ring(mesh, x, radius);
    for(std::uint32_t i = 0; i < radial_segments; ++i) {
      const auto a = center + 1 + i;
      const auto b = a + 1;
      Geometry::append(mesh.indices, {center, reverse ? b : a, reverse ? a : b});
    }
  }
};

}  // namespace

/**
 * Makes the six planar faces of a box starting at X = 0.
 * @param length Extent along X.
 * @param breadth Extent along Y.
 * @param height Extent along Z.
 * @return Indexed box surface.
 */
Mesh Geometry::generate_box_mesh(float length, float breadth, float height) {
  if(!MeshDimensions::positive_dimension(length) || !MeshDimensions::positive_dimension(breadth) || !MeshDimensions::positive_dimension(height)) {
    return {};
  }
  const auto x = length;
  const auto y = breadth * 0.5f;
  const auto z = height * 0.5f;
  Mesh mesh;
  mesh.positions.reserve(72);
  mesh.indices.reserve(36);

  PrimitiveTopology::append_face(mesh, {{{x, -y, -z}, {x, y, -z}, {x, y, z}, {x, -y, z}}});
  PrimitiveTopology::append_face(mesh, {{{0, y, -z}, {0, -y, -z}, {0, -y, z}, {0, y, z}}});
  PrimitiveTopology::append_face(mesh, {{{x, y, -z}, {0, y, -z}, {0, y, z}, {x, y, z}}});
  PrimitiveTopology::append_face(mesh, {{{0, -y, -z}, {x, -y, -z}, {x, -y, z}, {0, -y, z}}});
  PrimitiveTopology::append_face(mesh, {{{0, -y, z}, {x, -y, z}, {x, y, z}, {0, y, z}}});
  PrimitiveTopology::append_face(mesh, {{{0, y, -z}, {x, y, -z}, {x, -y, -z}, {0, -y, -z}}});
  return mesh;
}

/**
 * Makes a closed solid cylinder from X = 0 to X = length, radius = diameter / 2.
 * @param length Extent along X.
 * @param diameter Full radial diameter (Y and Z).
 * @return Indexed capped-cylinder surface.
 */
Mesh Geometry::generate_cylinder_mesh(float length, float diameter) {
  if(!MeshDimensions::positive_dimension(length) || !MeshDimensions::positive_dimension(diameter)) {
    return {};
  }
  const auto radius = diameter * 0.5f;
  // The caps share the side rings and the last sector wraps to the first.
  const std::uint32_t N = radial_segments;      // columns, seam wraps via % N
  const std::uint32_t H = height_segments;      // rows
  const auto vid = [N](std::uint32_t row, std::uint32_t col) {
    return row * N + col;
  };
  Mesh mesh;
  mesh.positions.reserve((H + 1) * N * 3 + 2 * 3);
  mesh.indices.reserve(H * N * 6 + 2 * N * 3);
  for(std::uint32_t row = 0; row <= H; ++row) {
    const auto px = length * (static_cast<float>(row) / H);
    for(std::uint32_t col = 0; col < N; ++col) {
      const auto angle = tau * static_cast<float>(col) / N;
      Geometry::append(mesh.positions, {px, radius * std::cos(angle), radius * std::sin(angle)});
    }
  }
  for(std::uint32_t row = 0; row < H; ++row) {
    for(std::uint32_t col = 0; col < N; ++col) {
      const auto next = (col + 1) % N;
      const auto a = vid(row, col), b = vid(row, next);
      const auto d = vid(row + 1, next), e = vid(row + 1, col);
      Geometry::append(mesh.indices, {a, d, e, a, b, d});
    }
  }
  const auto centerFront = static_cast<std::uint32_t>((H + 1) * N);
  const auto centerBack = static_cast<std::uint32_t>((H + 1) * N + 1);
  Geometry::append(mesh.positions, {0.0f, 0.0f, 0.0f});
  Geometry::append(mesh.positions, {length, 0.0f, 0.0f});
  for(std::uint32_t col = 0; col < N; ++col) {          // X = 0 cap, rim = row 0
    const auto a = vid(0, col), b = vid(0, (col + 1) % N);
    Geometry::append(mesh.indices, {centerFront, b, a});
  }
  for(std::uint32_t col = 0; col < N; ++col) {          // X = length cap, rim = row H
    const auto a = vid(H, col), b = vid(H, (col + 1) % N);
    Geometry::append(mesh.indices, {centerBack, a, b});
  }
  return mesh;
}

/**
 * Makes a cone with a base in the YZ plane.
 * @param height Distance from base to tip along X.
 * @param diameter Base diameter.
 * @return Indexed cone surface including the base.
 */
Mesh Geometry::generate_cone_mesh(float height, float diameter) {
  if(!MeshDimensions::positive_dimension(height) || !MeshDimensions::positive_dimension(diameter)) {
    return {};
  }
  const auto radius = diameter * 0.5f;
  Mesh mesh;
  mesh.positions.reserve(((height_segments + 1) * ring_stride + radial_segments + 2) * 3);
  mesh.indices.reserve((height_segments * 2 + 1) * radial_segments * 3);
  for(std::uint32_t i = 0; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    PrimitiveTopology::append_ring(mesh, height * t, radius * (1.0f - t));
  }
  PrimitiveTopology::connect_rings(mesh, height_segments);
  PrimitiveTopology::append_cap(mesh, 0.0f, radius, true);
  return mesh;
}

/**
 * Makes a planar disk in the YZ plane.
 * @param diameter Full diameter in model units.
 * @return Indexed disk surface.
 */
Mesh Geometry::generate_disk_mesh(float diameter) {
  if(!MeshDimensions::positive_dimension(diameter)) {
    return {};
  }
  Mesh mesh;
  mesh.positions.reserve((radial_segments + 2) * 3);
  mesh.indices.reserve(radial_segments * 3);
  PrimitiveTopology::append_cap(mesh, 0.0f, diameter * 0.5f, false);
  return mesh;
}

/**
 * Makes an ellipsoid extending from X = 0 to twice its longitudinal semiaxis.
 * @param a_radius Longitudinal semiaxis.
 * @param b_radius Lateral semiaxis.
 * @param c_radius Vertical semiaxis.
 * @return Indexed ellipsoid surface.
 */
Mesh Geometry::generate_ellipsoid_mesh(float a_radius, float b_radius, float c_radius) {
  if(!MeshDimensions::positive_dimension(a_radius) || !MeshDimensions::positive_dimension(b_radius) || !MeshDimensions::positive_dimension(c_radius)) {
    return {};
  }
  Mesh mesh;
  mesh.positions.reserve((height_segments + 1) * ring_stride * 3);
  mesh.indices.reserve(height_segments * radial_segments * 6);
  for(std::uint32_t y = 0; y <= height_segments; ++y) {
    const auto theta = (static_cast<float>(y) / height_segments) * std::numbers::pi_v<float>;
    const auto ring_radius = y == height_segments ? 0.0f : std::sin(theta);
    const auto y_axis = std::cos(theta) * b_radius;
    for(std::uint32_t x = 0; x <= radial_segments; ++x) {
      const auto phi = (static_cast<float>(x % radial_segments) / radial_segments) * tau;
      Geometry::append(mesh.positions, {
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
        Geometry::append(mesh.indices, {a, b, a + 1});
      }
      if(y != height_segments - 1) {
        Geometry::append(mesh.indices, {b, b + 1, a + 1});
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
Mesh Geometry::generate_pod_mesh(float length, float fine_ratio) {
  if(!MeshDimensions::positive_dimension(length) || !std::isfinite(fine_ratio)) {
    return {};
  }
  const auto radius = length / std::max(fine_ratio, 1.0f);
  Mesh mesh;
  mesh.positions.reserve((height_segments * 2 + 1) * ring_stride * 3);
  mesh.indices.reserve(height_segments * 2 * radial_segments * 6);
  for(std::uint32_t i = 0; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    PrimitiveTopology::append_ring(mesh,
      Geometry::bezier(0, 0.05f * length, 0.20f * length, 0.50f * length, t),
      std::max(Geometry::bezier(0, 0.95f * radius, radius, radius, t), 0.0f));
  }
  for(std::uint32_t i = 1; i <= height_segments; ++i) {
    const auto t = static_cast<float>(i) / height_segments;
    PrimitiveTopology::append_ring(mesh,
      Geometry::bezier(0.50f * length, 0.60f * length, 0.95f * length, length, t),
      std::max(Geometry::bezier(radius, radius, 0.3f * radius, 0, t), 0.0f));
  }
  PrimitiveTopology::connect_rings(mesh, height_segments * 2);
  return mesh;
}

}  // namespace webvsp
