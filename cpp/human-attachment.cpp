/**
 * @file Computes skinning weights using bone visibility and heat diffusion.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#include "human-attachment.h"

#include <algorithm>
#include <optional>
#include <set>

namespace webvsp::human {
namespace {

using SparseRows = std::vector<Weights>;

/**
 * Sparse factorization and permutation used by the attachment solve.
 */
struct Cholesky {
  SparseRows lower, upper;
  std::vector<double> diagonal;
  std::vector<std::size_t> permutation;

  /**
   * Applies the forward and backward triangular solves in the factor's order.
   * @param rhs Right-hand side, overwritten with the solution.
   */
  void solve(std::span<double> rhs) const {
    std::vector<double> values(rhs.size());
    for(std::size_t i = 0; i < rhs.size(); ++i) {
      values[permutation[i]] = rhs[i];
    }
    for(std::size_t i = 0; i < values.size(); ++i) {
      for(const auto& [column, value] : lower[i]) {
        values[i] -= values[column] * value;
      }
      values[i] /= diagonal[i];
    }
    for(std::size_t i = values.size(); i-- > 0;) {
      for(const auto& [column, value] : upper[i]) {
        values[i] -= values[column] * value;
      }
      values[i] /= diagonal[i];
    }
    for(std::size_t i = 0; i < rhs.size(); ++i) {
      rhs[i] = values[permutation[i]];
    }
  }
};

/**
 * Per-vertex bone assignments and heat strengths for skin attachment.
 */
struct HeatSeed {
  std::array<bool, joint_count - 1> sources{};
  double coefficient = 0;
};

/**
 * Solves the sparse heat diffusion system for skin attachment weights.
 */
struct AttachmentSolver {

  /**
   * Eliminates lower-degree vertices first to reduce fill in the sparse factors.
   * @param rows Nonzero entries grouped by matrix row.
   * @return Permutation of the sparse matrix vertices in elimination order.
   */
  static std::vector<std::size_t> minimum_degree_order(const SparseRows& rows) {
    const auto size = rows.size();
    std::vector<std::set<std::size_t>> neighbors(size);
    std::set<std::pair<std::size_t, std::size_t>> degrees;
    for(std::size_t i = 0; i < size; ++i) {
      for(const auto& [j, value] : std::span(rows[i]).first(rows[i].size() - 1)) {
        neighbors[i].insert(j);
        neighbors[j].insert(i);
      }
    }
    for(std::size_t i = 0; i < size; ++i) {
      degrees.emplace(neighbors[i].size(), i);
    }
    std::vector<std::size_t> permutation(size);
    for(std::size_t i = 0; i < size; ++i) {
      const auto vertex = degrees.begin()->second;
      degrees.erase(degrees.begin());
      permutation[vertex] = i;
      const auto& adjacent = neighbors[vertex];
      for(const auto neighbor : adjacent) {
        degrees.erase({neighbors[neighbor].size(), neighbor});
        neighbors[neighbor].erase(vertex);
      }
      for(auto a = adjacent.begin(); a != adjacent.end(); ++a) {
        for(auto b = adjacent.begin(); b != a; ++b) {
          neighbors[*a].insert(*b);
          neighbors[*b].insert(*a);
        }
      }
      for(const auto neighbor : adjacent) {
        degrees.emplace(neighbors[neighbor].size(), neighbor);
      }
    }
    return permutation;
  }

  /**
   * Factors the sparse symmetric diffusion matrix as LLᵀ.
   * @param rows Sparse symmetric diffusion matrix by row.
   * @return The triangular factor and its elimination order.
   */
  static std::optional<Cholesky> factor(const SparseRows& rows) {
    const auto size = rows.size();
    Cholesky result{SparseRows(size), SparseRows(size), std::vector<double>(size), AttachmentSolver::minimum_degree_order(rows)};
    SparseRows permuted(size);
    for(std::size_t i = 0; i < size; ++i) {
      for(const auto& [column, value] : rows[i]) {
        const auto a = result.permutation[i];
        const auto b = result.permutation[column];
        permuted[std::max(a, b)].emplace_back(std::min(a, b), value);
      }
    }
    for(auto& row : permuted) {
      std::ranges::stable_sort(row, {}, &Weights::value_type::first);
    }

    auto& columns = result.upper;
    std::vector<double> inverse_diagonal(size);
    std::vector<bool> marked(size);
    for(std::size_t i = 0; i < size; ++i) {
      const auto& row = permuted[i];
      const auto off_diagonal = std::span(row).first(row.size() - 1);
      std::vector<std::size_t> used;
      for(const auto& [column, value] : off_diagonal) {
        marked[column] = true;
        used.push_back(column);
      }
      for(std::size_t j = 0; j < used.size(); ++j) {
        for(const auto& [column, value] : columns[used[j]]) {
          if(!marked[column]) {
            marked[column] = true;
            used.push_back(column);
          }
        }
      }
      std::ranges::sort(used);
      for(const auto col : used) {
        marked[col] = false;
        columns[col].emplace_back(i, 0);
      }
      for(const auto& [column, value] : off_diagonal) {
        columns[column].back().second = value * inverse_diagonal[column];
      }
      for(const auto col : used) {
        const auto& values = columns[col];
        for(const auto& [row_index, value] : std::span(values).first(values.size() - 1)) {
          const auto product = value * values.back().second * inverse_diagonal[row_index];
          columns[row_index].back().second -= product;
        }
      }

      auto diagonal = row.back().second;
      for(const auto col : used) {
        const auto value = columns[col].back().second;
        diagonal -= value * value;
        result.lower[i].emplace_back(col, value);
      }
      if(diagonal <= 0) {
        return std::nullopt;
      }
      result.diagonal[i] = std::sqrt(diagonal);
      inverse_diagonal[i] = 1.0 / result.diagonal[i];
    }
    return result;
  }

  /**
   * Measures the squared distance to a finite bone segment.
   * @param point Point to test.
   * @param start First endpoint of the bone.
   * @param end Last endpoint of the bone.
   * @return Squared nearest distance, including the endpoint cases.
   */
  static double distance_sq_to_segment(Vec3 point, Vec3 start, Vec3 end) {
    const auto axis = end.sub(start);
    const auto to_end = end.sub(point);
    if(to_end.dot(axis) < 0) {
      return to_end.length_sq();
    }
    const auto from_start = point.sub(start);
    const auto along = from_start.dot(axis);
    const auto length_sq = axis.length_sq();
    if(along <= 0 || length_sq <= 1e-16) {
      return from_start.length_sq();
    }
    return std::max(from_start.length_sq() - along * along / length_sq, 0.0);
  }

  /**
   * Chooses the nearest visible bones as the heat source for each vertex.
   * @param vertices Surface vertex coordinates in index order.
   * @param triangles Surface triangles expressed as triples of vertex indices.
   * @param neighbors Cyclic neighbors of each vertex.
   * @param joints Reference joint positions in skeleton order.
   * @param parents Parent joint index for each joint.
   * @return Seed bone candidates and their strengths at each vertex.
   */
  static std::vector<HeatSeed> heat_sources(std::span<const Vec3> vertices, std::span<const Triangle> triangles,
      const Neighbors& neighbors, const Joints& joints, std::span<const int> parents) {

    /**
     * Distance and visibility of one candidate bone at a surface vertex.
     */
    struct Candidate {
      std::size_t vertex, bone;
      bool sources_heat;
    };
    std::vector<HeatSeed> seeds(vertices.size());
    std::vector<Candidate> candidates;
    std::vector<Segment> segments;
    std::vector<double> minimum(vertices.size(), 1e37);
    for(std::size_t i = 0; i < vertices.size(); ++i) {
      const auto point = vertices[i];
      const auto& ring = neighbors[i];
      Vec3 normal;
      for(std::size_t j = 0; j < ring.size(); ++j) {
        const auto v1 = vertices[ring[j]].sub(point);
        const auto v2 = vertices[ring[(j + 1) % ring.size()]].sub(point);
        normal = normal.add(v1.cross(v2).normalize());
      }
      normal = normal.normalize();

      std::array<double, joint_count - 1> distance{};
      for(std::size_t j = 1; j < parents.size(); ++j) {
        distance[j - 1] = std::sqrt(AttachmentSolver::distance_sq_to_segment(point, joints[j], joints[parents[j]]));
        minimum[i] = std::min(minimum[i], distance[j - 1]);
      }
      for(std::size_t j = 1; j < parents.size(); ++j) {
        if(distance[j - 1] > minimum[i] * 1.0001) {
          continue;
        }
        const auto projected = SkinAttachment::closest_on_segment(point, joints[j], joints[parents[j]]);
        const auto inside_cone = ring.empty() || point.sub(projected).normalize().dot(normal) > 0.5;
        candidates.push_back({i, j - 1, inside_cone && distance[j - 1] <= minimum[i] * 1.00001});
        segments.push_back({point, projected});
      }
    }
    const auto visible = SkinAttachment::visible_segments(vertices, triangles, segments);
    for(std::size_t i = 0; i < candidates.size(); ++i) {
      const auto& candidate = candidates[i];
      if(visible[i] && candidate.sources_heat) {
        const auto denom = 1e-8 + minimum[candidate.vertex];
        seeds[candidate.vertex].sources[candidate.bone] = true;
        seeds[candidate.vertex].coefficient += 1.0 / (denom * denom);
      }
    }
    return seeds;
  }

  /**
   * Builds the diffusion matrix from cotangent edge weights and per-vertex heat sources.
   * @param vertices Surface vertex coordinates in index order.
   * @param neighbors Cyclic neighbors of each vertex.
   * @param seeds Bone heat strengths by vertex.
   * @return Sparse matrix in the original vertex order.
   */
  static SparseRows diffusion_matrix(std::span<const Vec3> vertices, const Neighbors& neighbors, std::span<HeatSeed> seeds) {
    SparseRows rows(vertices.size());
    for(std::size_t i = 0; i < vertices.size(); ++i) {
      const auto point = vertices[i];
      const auto& ring = neighbors[i];
      double area = 0;
      double sum = 0;
      for(std::size_t j = 0; j < ring.size(); ++j) {
        const auto next = vertices[ring[(j + 1) % ring.size()]];
        const auto prev = vertices[ring[(j + ring.size() - 1) % ring.size()]];
        const auto current = vertices[ring[j]];
        area += current.sub(point).cross(next.sub(point)).length();
        const auto u1 = point.sub(prev);
        const auto v1 = current.sub(prev);
        const auto u2 = point.sub(next);
        const auto v2 = current.sub(next);
        const auto cot1 = u1.dot(v1) / (1e-6 + u1.cross(v1).length());
        const auto cot2 = u2.dot(v2) / (1e-6 + u2.cross(v2).length());
        sum += cot1 + cot2;
        if(ring[j] <= i) {
          rows[i].emplace_back(ring[j], -cot1 - cot2);
        }
      }
      seeds[i].coefficient /= 1.0 / (1e-10 + area);
      rows[i].emplace_back(i, sum + seeds[i].coefficient);
      std::ranges::stable_sort(rows[i], {}, &Weights::value_type::first);
    }
    return rows;
  }
};

}  // namespace

/**
 * Solves the diffusion system and retains normalized bone influences.
 * @param vertices Surface vertex coordinates in index order.
 * @param triangles Surface triangles expressed as triples of vertex indices.
 * @param neighbors Cyclic neighbors of each vertex.
 * @param joints Reference joint positions in skeleton order.
 * @param parents Parent joint index for each joint.
 * @return Skin weights by vertex in mesh order.
 */
std::vector<Weights> SkinAttachment::solve_attachment(std::span<const Vec3> vertices, std::span<const Triangle> triangles,
    const Neighbors& neighbors, const Joints& joints, std::span<const int> parents) {
  auto seeds = AttachmentSolver::heat_sources(vertices, triangles, neighbors, joints, parents);
  const auto decomposition = AttachmentSolver::factor(AttachmentSolver::diffusion_matrix(vertices, neighbors, seeds));
  std::vector<Weights> weights(vertices.size());
  if(!decomposition) {
    return weights;
  }
  for(std::size_t bone = 0; bone + 1 < parents.size(); ++bone) {
    std::vector<double> rhs(vertices.size());
    for(std::size_t i = 0; i < vertices.size(); ++i) {
      if(seeds[i].sources[bone]) {
        rhs[i] = seeds[i].coefficient;
      }
    }
    decomposition->solve(rhs);
    for(std::size_t i = 0; i < rhs.size(); ++i) {
      if(rhs[i] > 1e-8) {
        weights[i].emplace_back(bone, std::min(rhs[i], 1.0));
      }
    }
  }
  for(auto& influences : weights) {
    double sum = 0;
    for(const auto& [bone, value] : influences) {
      sum += value;
    }
    for(auto& [bone, value] : influences) {
      value /= sum;
    }
  }
  return weights;
}

}  // namespace webvsp::human
