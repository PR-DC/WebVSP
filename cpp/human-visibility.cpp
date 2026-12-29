/**
 * @file Signed distances and line-of-sight queries for the anthropometric mesh.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#include "human-attachment.h"

#include <algorithm>
#include <numeric>
#include <unordered_map>

namespace webvsp::human {

/**
 * Projects a point onto a finite segment.
 * @param point Query position in the local coordinate frame.
 * @param start First endpoint.
 * @param end Last endpoint.
 * @return Closest point on the segment, or the first endpoint for zero length.
 */
Vec3 SkinAttachment::closest_on_segment(Vec3 point, Vec3 start, Vec3 end) {
  const auto direction = end.sub(start);
  if(end.sub(point).dot(direction) < 0) {
    return end;
  }
  const auto along = point.sub(start).dot(direction);
  const auto length_sq = direction.length_sq();
  if(along <= 0 || length_sq <= 1e-16) {
    return start;
  }
  return start.add(direction.mul(along / length_sq));
}

namespace {

/**
 * Finds the nearest point on the reference skin for bone visibility tests.
 */
struct SurfaceProjection {

  /**
   * Projects a point onto a line with a normalized direction.
   * @param point Query position in the local coordinate frame.
   * @param start Point the line passes through.
   * @param direction Unit direction of the line.
   * @return Closest point along the line.
   */
  static Vec3 closest_on_line(Vec3 point, Vec3 start, Vec3 direction) {
    const auto denominator = direction.length_sq();
    if(denominator <= 1e-16) {
      return start;
    }
    return start.add(direction.mul(point.sub(start).dot(direction) / denominator));
  }

  /**
   * Projects onto the face interior or onto the edge facing the query point.
   * @param point Query position in the local coordinate frame.
   * @param a First triangle vertex.
   * @param b Second triangle vertex.
   * @param c Third triangle vertex.
   * @return Closest point on the triangle.
   */
  static Vec3 closest_on_triangle(Vec3 point, Vec3 a, Vec3 b, Vec3 c) {
    const auto ab = b.sub(a);
    const auto ac = c.sub(a);
    const auto normal = ab.cross(ac);
    if(ab.cross(point.sub(a)).dot(normal) >= 0) {
      const auto faces_bc = c.sub(b).cross(point.sub(b)).dot(normal) >= 0;
      const auto faces_ca = ac.cross(point.sub(c)).dot(normal) <= 0;
      if(faces_bc && faces_ca) {
        const auto length_sq = normal.length_sq();
        if(length_sq < 1e-16) {
          return a;
        }
        return point.sub(normal.mul(point.sub(c).dot(normal) / length_sq));
      }
      if(!faces_ca && (faces_bc || point.sub(c).dot(ac) >= 0)) {
        return SkinAttachment::closest_on_segment(point, c, a);
      }
      return SkinAttachment::closest_on_segment(point, b, c);
    }
    if(point.sub(a).dot(ab) < 0) {
      return SkinAttachment::closest_on_segment(point, c, a);
    }
    if(point.sub(b).dot(ab) > 0) {
      return SkinAttachment::closest_on_segment(point, b, c);
    }
    return SurfaceProjection::closest_on_line(point, a, ab);
  }
};

/**
 * Axis-aligned bounding box of one or more mesh faces.
 */
struct Bounds {
  Vec3 low, high;

  /**
   * Combines two axis-aligned bounding boxes.
   * @param other Other box to include.
   * @return Smallest box containing both operands.
   */
  Bounds united(const Bounds& other) const {
    return {{std::min(low.x, other.low.x), std::min(low.y, other.low.y), std::min(low.z, other.low.z)},
      {std::max(high.x, other.high.x), std::max(high.y, other.high.y), std::max(high.z, other.high.z)}};
  }

  /**
   * Computes the squared distance to an enclosing box.
   * @param point Query position in the local coordinate frame.
   * @return Squared distance to the box, or zero inside it.
   */
  double distance_sq(Vec3 point) const {
    const auto distance = [](double p, double lo, double hi) {
      const auto side = p < lo ? lo - p : p > hi ? p - hi : 0;
      return side * side;
    };
    return distance(point.x, low.x, high.x) + distance(point.y, low.y, high.y) + distance(point.z, low.z, high.z);
  }
};

/**
 * Searches bounding boxes in increasing distance before projecting onto their triangles.
 */
class SurfaceProjector {
  using Orders = std::array<std::vector<std::size_t>, 3>;

  /**
   * Bounding hierarchy node with a child range or a triangle leaf.
   */
  struct Node {
    Bounds bound;
    std::ptrdiff_t left = -1;
    std::size_t right_or_face;
  };

  std::span<const Vec3> vertices_;
  std::span<const Triangle> triangles_;
  std::vector<Node> nodes_;

  /**
   * Partitions face orders into the lower and upper child of a bounding node.
   * @param orders Face index lists sorted along each axis.
   * @param axis Axis chosen for the split.
   * @param left_faces Scratch flags indexed by face for partitioning the current range.
   * @return Index of the new node in the bounding hierarchy.
   */
  std::size_t split(const Orders& orders, std::size_t axis, std::vector<bool>& left_faces) {
    const auto node = nodes_.size();
    nodes_.push_back({});
    if(orders[0].size() == 1) {
      const auto face = orders[0][0];
      const auto [a, b, c] = triangles_[face];
      const auto va = vertices_[a];
      const auto vb = vertices_[b];
      const auto vc = vertices_[c];
      nodes_[node] = {Bounds{va, va}.united({vb, vb}).united({vc, vc}), -1, face};
      return node;
    }

    const auto half = orders[axis].size() / 2;
    for(const auto face : std::span(orders[axis]).first(half)) {
      left_faces[face] = true;
    }
    Orders left, right;
    for(std::size_t dim = 0; dim < orders.size(); ++dim) {
      left[dim].reserve(half);
      right[dim].reserve(orders[dim].size() - half);
      for(const auto face : orders[dim]) {
        (left_faces[face] ? left[dim] : right[dim]).push_back(face);
      }
    }
    for(const auto face : left[axis]) {
      left_faces[face] = false;
    }
    const auto left_child = split(left, (axis + 1) % orders.size(), left_faces);
    const auto right_child = split(right, (axis + 1) % orders.size(), left_faces);
    nodes_[node] = {nodes_[left_child].bound.united(nodes_[right_child].bound),
      static_cast<std::ptrdiff_t>(left_child), right_child};
    return node;
  }

public:

  /**
   * Builds the surface search hierarchy from indexed triangles.
   * @param vertices Surface vertex coordinates in index order.
   * @param triangles Surface triangles expressed as triples of vertex indices.
   */
  SurfaceProjector(std::span<const Vec3> vertices, std::span<const Triangle> triangles)
    : vertices_(vertices), triangles_(triangles) {
    if(triangles.empty()) {
      return;
    }
    Orders orders;
    for(std::size_t dim = 0; dim < orders.size(); ++dim) {
      const auto coordinate = std::array{&Vec3::x, &Vec3::y, &Vec3::z}[dim];
      auto& order = orders[dim];
      order.resize(triangles.size());
      std::iota(order.begin(), order.end(), std::size_t{0});
      std::ranges::stable_sort(order, {}, [&](auto face) {
        const auto [a, b, c] = triangles[face];
        return vertices[a].*coordinate + vertices[b].*coordinate + vertices[c].*coordinate;
      });
    }
    nodes_.reserve(triangles.size() * 2 - 1);
    std::vector<bool> left_faces(triangles.size());
    split(orders, 0, left_faces);
  }

  /**
   * Projects a query onto the closest triangle in the bounding hierarchy.
   * @param point Query position in the local coordinate frame.
   * @return Closest point on the surface, or the origin for an empty hierarchy.
   */
  Vec3 project(Vec3 point) const {
    if(nodes_.empty()) {
      return {};
    }
    double minimum = 1e37;
    Vec3 closest;
    std::vector<std::pair<double, std::size_t>> pending;
    pending.reserve(32);
    pending.emplace_back(nodes_[0].bound.distance_sq(point), 0);
    while(!pending.empty()) {
      const auto [distance, index] = pending.back();
      pending.pop_back();
      if(distance > minimum) {
        continue;
      }
      const auto& node = nodes_[index];
      if(node.left >= 0) {
        for(const auto child : {static_cast<std::size_t>(node.left), node.right_or_face}) {
          const auto child_distance = nodes_[child].bound.distance_sq(point);
          if(child_distance < minimum) {
            pending.emplace_back(child_distance, child);
          }
        }
        if(pending.size() >= 2 && pending.back().first > pending[pending.size() - 2].first) {
          std::iter_swap(pending.end() - 1, pending.end() - 2);
        }
        continue;
      }
      const auto [a, b, c] = triangles_[node.right_or_face];
      const auto projected = SurfaceProjection::closest_on_triangle(point, vertices_[a], vertices_[b], vertices_[c]);
      const auto projected_distance = point.sub(projected).length_sq();
      if(projected_distance <= minimum) {
        minimum = projected_distance;
        closest = projected;
      }
    }
    return closest;
  }
};

/**
 * Accelerates +X ray tests by grouping projected triangles into transverse strips.
 */
class SurfaceIntersector {
  static constexpr std::size_t strip_count = 200;
  static constexpr Vec3 direction{1, 0, 0};
  std::span<const Vec3> vertices_;
  std::span<const Triangle> triangles_;
  std::vector<Vec2> projected_;
  std::vector<Vec3> normals_;
  std::array<std::vector<std::size_t>, strip_count> strips_;
  Vec2 low_, high_;

  /**
   * Projects a position onto the transverse plane used for positive-X ray tests.
   * @param point Query position in the local coordinate frame.
   * @return Planar coordinates in Z, negative Y order.
   */
  static Vec2 project(Vec3 point) { return {point.z, -point.y}; }

  /**
   * Maps a projected coordinate to a strip index.
   * @param coordinate Coordinate along the strip axis.
   * @return Clamped zero-based strip index.
   */
  std::size_t strip(double coordinate) const {
    const auto width = high_.x - low_.x;
    if(width == 0) {
      return 0;
    }
    return static_cast<std::size_t>(std::clamp((coordinate - low_.x) / width * strip_count,
      0.0, static_cast<double>(strip_count - 1)));
  }

public:

  /**
   * Builds the strip index used by positive-X ray tests.
   * @param vertices Surface vertex coordinates in index order.
   * @param triangles Surface triangles expressed as triples of vertex indices.
   */
  SurfaceIntersector(std::span<const Vec3> vertices, std::span<const Triangle> triangles)
    : vertices_(vertices), triangles_(triangles), low_(project(vertices.front())), high_(low_) {
    projected_.reserve(vertices.size());
    for(const auto vertex : vertices) {
      const auto point = project(vertex);
      projected_.push_back(point);
      low_ = {std::min(low_.x, point.x), std::min(low_.y, point.y)};
      high_ = {std::max(high_.x, point.x), std::max(high_.y, point.y)};
    }
    normals_.reserve(triangles.size());
    for(std::size_t i = 0; i < triangles.size(); ++i) {
      const auto [a, b, c] = triangles[i];
      const auto first = strip(std::min({projected_[a].x, projected_[b].x, projected_[c].x}));
      const auto last = strip(std::max({projected_[a].x, projected_[b].x, projected_[c].x}));
      for(auto s = first; s <= last; ++s) {
        strips_[s].push_back(i);
      }
      const auto normal = vertices[b].sub(vertices[a]).cross(vertices[c].sub(vertices[a])).normalize();
      const auto along = normal.dot(direction);
      normals_.push_back(std::abs(along) <= 1e-8 ? Vec3{} : normal.div(along));
    }
  }

  /**
   * Tests whether a point lies inside the closed reference mesh.
   * @param point Query position in the local coordinate frame.
   * @return True when the positive-X intersection count is odd.
   */
  bool is_inside(Vec3 point) const {
    const auto plane = project(point);
    if(plane.x < low_.x || plane.x > high_.x || plane.y < low_.y || plane.y > high_.y) {
      return false;
    }
    bool inside = false;
    for(const auto face : strips_[strip(plane.x)]) {
      const auto& triangle = triangles_[face];
      std::array<bool, 3> orientations{};
      for(std::size_t i = 0; i < triangle.size(); ++i) {
        const auto p = projected_[triangle[i]];
        const auto edge = projected_[triangle[(i + 1) % triangle.size()]].sub(p);
        const auto to_query = plane.sub(p);
        orientations[i] = edge.x * to_query.y - edge.y * to_query.x > 0;
      }
      if(orientations[0] != orientations[1] || orientations[1] != orientations[2]) {
        continue;
      }
      const auto [a, b, c] = triangle;
      const auto normal = normals_[face];
      const auto across = normal.length_sq() == 0
        ? SurfaceProjection::closest_on_line(vertices_[a].add(vertices_[b]).add(vertices_[c]).mul(1.0 / 3.0), point, direction)
        : point.add(direction.mul(normal.dot(vertices_[a].sub(point))));
      if(across.x > point.x) {
        inside = !inside;
      }
    }
    return inside;
  }
};

/**
 * Memoizes signed distances by 10-bit coordinates in normalized mesh space.
 */
class DistanceField {
  SurfaceProjector projector_;
  SurfaceIntersector intersector_;
  std::unordered_map<std::uint32_t, double> cache_;

public:

  /**
   * Initializes the signed distance field over the reference surface.
   * @param vertices Surface vertex coordinates in index order.
   * @param triangles Surface triangles expressed as triples of vertex indices.
   */
  DistanceField(std::span<const Vec3> vertices, std::span<const Triangle> triangles)
    : projector_(vertices, triangles), intersector_(vertices, triangles) {}

  /**
   * Queries the signed distance field at a point.
   * @param point Query position in the local coordinate frame.
   * @return Signed distance to the closest surface.
   */
  double evaluate(Vec3 point) {
    const auto coordinate = [](double p) { return static_cast<std::uint32_t>(std::clamp(p, 0.0, 1.0) * 1023 + 0.5); };
    const auto key = coordinate(point.x) + 1024 * (coordinate(point.y) + 1024 * coordinate(point.z));
    const auto [entry, inserted] = cache_.try_emplace(key, 0);
    if(inserted) {
      entry->second = point.sub(projector_.project(point)).length() * (intersector_.is_inside(point) ? -1 : 1);
    }
    return entry->second;
  }

  /**
   * Tests visibility along a bone or attachment segment.
   * @param segment Finite segment to test against the surface.
   * @return True if the sampled segment stays within the signed-distance tolerance.
   */
  bool can_see(const Segment& segment) {
    constexpr double tolerance = 0.002;
    const auto end_distance = evaluate(segment.end);
    const auto delta = segment.end.sub(segment.start);
    auto remaining = delta.length();
    const auto decrement = remaining / 100;
    const auto step = delta.div(100);
    auto point = segment.start.add(step);
    do {
      const auto distance = evaluate(point);
      if(distance > tolerance) {
        return false;
      }
      if(distance + end_distance + remaining <= tolerance || decrement == 0) {
        return true;
      }
      point = point.add(step);
      remaining -= decrement;
    } while(remaining >= 0);
    return true;
  }
};

}  // namespace

/**
 * Evaluates all requested segments against a shared reference surface.
 * @param vertices Surface vertex coordinates in index order.
 * @param triangles Surface triangles expressed as triples of vertex indices.
 * @param segments Finite query segments in the reference frame.
 * @return Visibility flags in the input segment order.
 */
std::vector<bool> SkinAttachment::visible_segments(std::span<const Vec3> vertices, std::span<const Triangle> triangles,
    std::span<const Segment> segments) {
  DistanceField field(vertices, triangles);
  std::vector<bool> result;
  result.reserve(segments.size());
  for(const auto& segment : segments) {
    result.push_back(field.can_see(segment));
  }
  return result;
}

}  // namespace webvsp::human
