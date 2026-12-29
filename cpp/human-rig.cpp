/**
 * @file Reference surface topology and dual-quaternion deformation.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#include "human-attachment.h"

#include <algorithm>
#include <map>
#include <unordered_map>

namespace webvsp::human {
namespace {

/**
 * Four rotation components used in the skinning blend.
 */
struct Quaternion {
  double w = 1;
  Vec3 vector;

  /**
   * Forms the scalar product of rotation components.
   * @param other Other quaternion.
   * @return Scalar product of the two quaternions.
   */
  double dot(const Quaternion& other) const {
    return w * other.w + vector.x * other.vector.x + vector.y * other.vector.y + vector.z * other.vector.z;
  }

  /**
   * Multiplies the quaternion components by a blend weight.
   * @param weight Scalar blend weight.
   * @return Scaled quaternion or dual quaternion.
   */
  Quaternion scaled(double weight) const { return {w * weight, vector.mul(weight)}; }

  /**
   * Adds rotation components without normalizing the sum.
   * @param other Quaternion to add.
   * @return Componentwise quaternion sum.
   */
  Quaternion added(const Quaternion& other) const { return {w + other.w, vector.add(other.vector)}; }
};

/**
 * Represents a rigid transform and supports weighted blending in a common hemisphere.
 */
struct DualQuaternion {
  Quaternion rotation;
  Quaternion translation{0, {}};

  /**
   * Builds a dual quaternion from a rigid affine transform.
   * @param matrix Rigid affine transform.
   * @return Rotation and translation encoded as a dual quaternion.
   */
  static DualQuaternion from(const Mat4& matrix) {
    const auto [w, x, y, z, t] = matrix.to_quat_parts();
    const Vec3 v{x, y, z};
    return {{w, v}, {-0.5 * t.dot(v), {
      0.5 * (t.x * w + t.y * z - t.z * y),
      0.5 * (-t.x * z + t.y * w + t.z * x),
      0.5 * (t.x * y - t.y * x + t.z * w)
    }}};
  }

  /**
   * Multiplies the quaternion components by a blend weight.
   * @param weight Scalar blend weight.
   * @return Scaled quaternion or dual quaternion.
   */
  DualQuaternion scaled(double weight) const {
    return {rotation.scaled(weight), translation.scaled(weight)};
  }

  /**
   * Accumulates another dual quaternion componentwise.
   * @param other Dual quaternion contribution to add.
   */
  void add(const DualQuaternion& other) {
    rotation = rotation.added(other.rotation);
    translation = translation.added(other.translation);
  }

  /**
   * Applies the blended rigid transform to one vertex.
   * @param point Position before deformation.
   * @return Transformed position.
   */
  Vec3 apply(Vec3 point) const {
    const auto [w, v] = rotation;
    const auto norm = std::sqrt(w * w + v.x * v.x + v.y * v.y + v.z * v.z);
    const auto real_w = w / norm;
    const auto real = v.div(norm);
    const auto dual = translation.vector.div(norm);
    const auto offset = dual.mul(real_w).sub(real.mul(translation.w / norm)).add(real.cross(dual)).mul(2);
    return point.add(real.mul(2).cross(real.cross(point).add(point.mul(real_w)))).add(offset);
  }
};

/**
 * Directed surface edge used to build ordered vertex neighbors.
 */
struct HalfEdge {
  std::size_t vertex;
  std::size_t previous;
  std::ptrdiff_t twin = -1;
};

/**
 * Prepares normalized skin vertices and ordered neighbor rings for attachment.
 */
struct SurfaceTopology {

  /**
   * Creates an orientation-independent key for a triangle.
   * @param face Three triangle vertex indices.
   * @return Sorted vertex indices used to identify duplicate faces.
   */
  static Triangle face_key(Triangle face) {
    std::ranges::sort(face);
    return face;
  }

  /**
   * Removes pairs of coincident internal faces and preserves the reference traversal order.
   * @param faces Mutable oriented faces in their original traversal order.
   */
  static void remove_duplicate_faces(std::vector<Triangle>& faces) {
    std::map<Triangle, std::ptrdiff_t> encountered;
    std::size_t i = 0;
    while(i < faces.size()) {
      const auto key = SurfaceTopology::face_key(faces[i]);
      const auto [where, inserted] = encountered.try_emplace(key, i);
      if(inserted || where->second < 0) {
        where->second = static_cast<std::ptrdiff_t>(i);
        ++i;
        continue;
      }
      const auto other = static_cast<std::size_t>(where->second);
      where->second = -1;
      const auto new_other = faces.size() - 2;
      const auto new_current = faces.size() - 1;
      faces[other] = faces[new_other];
      faces[i] = faces[new_current];
      encountered[SurfaceTopology::face_key(faces[new_other])] = static_cast<std::ptrdiff_t>(new_other);
      faces.resize(faces.size() - 2);
      if(i > 0) {
        --i;
      }
    }
  }

  /**
   * Builds the cyclic neighbor order used by the cotangent weights.
   * @param vertex_count Number of surface vertices.
   * @param triangles Surface triangles expressed as triples of vertex indices.
   * @return One cyclic neighbor list per vertex.
   */
  static Neighbors vertex_rings(std::size_t vertex_count, std::span<const Triangle> triangles) {
    std::vector<HalfEdge> edges;
    edges.reserve(triangles.size() * 3);
    for(const auto& triangle : triangles) {
      const auto start = edges.size();
      for(std::size_t i = 0; i < triangle.size(); ++i) {
        edges.push_back({triangle[i], start + (i + 2) % 3});
      }
    }

    std::vector<std::ptrdiff_t> starts(vertex_count, -1);
    std::vector<std::unordered_map<std::size_t, std::size_t>> edge_lookup(vertex_count);
    for(std::size_t i = 0; i < edges.size(); ++i) {
      const auto vertex = edges[i].vertex;
      const auto& previous = edges[edges[i].previous];
      starts[vertex] = static_cast<std::ptrdiff_t>(previous.previous);
      if(!edge_lookup[vertex].try_emplace(previous.vertex, i).second) {
        continue;
      }
      const auto twin = edge_lookup[previous.vertex].find(vertex);
      if(twin != edge_lookup[previous.vertex].end()) {
        edges[i].twin = static_cast<std::ptrdiff_t>(twin->second);
        edges[twin->second].twin = static_cast<std::ptrdiff_t>(i);
      }
    }

    Neighbors rings(vertex_count);
    for(std::size_t vertex = 0; vertex < vertex_count; ++vertex) {
      const auto start = starts[vertex];
      auto current = start;
      while(current >= 0 && rings[vertex].size() < edges.size()) {
        const auto& edge = edges[current];
        rings[vertex].push_back(edge.vertex);
        current = edges[edge.previous].twin;
        if(current == start) {
          break;
        }
      }
    }
    return rings;
  }

  /**
   * Maps the maximum mesh extent to 0.9 in the unit cube for the attachment solve.
   * @param vertices Mutable reference surface positions.
   * @param joints Reference joints transformed with the same offset and scale.
   */
  static void normalize_surface(std::span<Vec3> vertices, Joints& joints) {
    auto low = vertices.front();
    auto high = low;
    for(const auto p : vertices) {
      low = {std::min(low.x, p.x), std::min(low.y, p.y), std::min(low.z, p.z)};
      high = {std::max(high.x, p.x), std::max(high.y, p.y), std::max(high.z, p.z)};
    }
    const auto size = high.sub(low);
    const auto largest = std::max({size.x, size.y, size.z});
    if(largest <= 1e-16) {
      return;
    }
    const auto scale = 0.9 / largest;
    const auto offset = Vec3{0.5, 0.5, 0.5}.sub(low.add(high).mul(0.5).mul(scale));
    for(auto& p : vertices) {
      p = offset.add(p.mul(scale));
    }
    for(auto& p : joints) {
      p = offset.add(p.mul(scale));
    }
  }
};

}  // namespace

/**
 * Builds the rig attachment for the reference triangle mesh.
 * @param vertices Surface vertex coordinates in index order.
 * @param indices Triangle indices grouped in triples.
 * @param joints Reference joint positions in skeleton order.
 * @param parents Parent joint index for each joint.
 * @return Normalized bone weights for each surface vertex.
 */
std::vector<Weights> Skinning::attach_surface(std::span<const Vec3> vertices, std::span<const std::uint32_t> indices,
    const Joints& joints, std::span<const int> parents) {
  std::vector<Triangle> triangles;
  triangles.reserve(indices.size() / 3);
  for(std::size_t i = 0; i < indices.size(); i += 3) {
    triangles.push_back({indices[i], indices[i + 1], indices[i + 2]});
  }
  SurfaceTopology::remove_duplicate_faces(triangles);

  std::vector<bool> referenced(vertices.size());
  for(const auto& face : triangles) {
    for(const auto vertex : face) {
      referenced[vertex] = true;
    }
  }
  std::vector<std::size_t> compact_index(vertices.size());
  std::vector<Vec3> compact;
  for(std::size_t i = 0; i < referenced.size(); ++i) {
    if(referenced[i]) {
      compact_index[i] = compact.size();
      compact.push_back(vertices[i]);
    }
  }
  std::vector<Weights> result(vertices.size());
  if(compact.empty()) {
    return result;
  }
  for(auto& face : triangles) {
    for(auto& vertex : face) {
      vertex = compact_index[vertex];
    }
  }

  auto normalized_joints = joints;
  SurfaceTopology::normalize_surface(compact, normalized_joints);
  auto weights = SkinAttachment::solve_attachment(compact, triangles, SurfaceTopology::vertex_rings(compact.size(), triangles), normalized_joints, parents);
  for(std::size_t i = 0; i < referenced.size(); ++i) {
    if(referenced[i]) {
      result[i] = std::move(weights[compact_index[i]]);
    }
  }
  return result;
}

/**
 * Applies the weighted dual-quaternion blend to the surface in place.
 * @param vertices Mutable surface positions.
 * @param weights Per-vertex bone indices and influence weights.
 * @param transforms Posed bone transforms in bone order.
 */
void Skinning::deform_surface(std::span<Vec3> vertices, const std::vector<Weights>& weights,
    const std::array<Mat4, joint_count>& transforms) {
  std::array<DualQuaternion, joint_count> bones;
  std::ranges::transform(transforms, bones.begin(), DualQuaternion::from);
  for(std::size_t i = 0; i < vertices.size(); ++i) {
    const auto& influences = weights[i];
    if(influences.empty()) {
      continue;
    }
    const auto [first_bone, first_weight] = influences.front();
    const auto& reference = bones[first_bone].rotation;
    auto blended = bones[first_bone].scaled(first_weight);
    for(const auto& [bone, weight] : std::span(influences).subspan(1)) {
      const auto& transform = bones[bone];
      blended.add(transform.scaled(transform.rotation.dot(reference) < 0 ? -weight : weight));
    }
    vertices[i] = blended.apply(vertices[i]);
  }
}

}  // namespace webvsp::human
