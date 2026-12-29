/**
 * @file Perimeter geometry shared by the parametric lofts.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"

#include <algorithm>
#include <cmath>
#include <limits>
#include <optional>
#include <string_view>

namespace webvsp {
namespace {

constexpr std::string_view section_names[] = {
  "point", "circle", "ellipse", "super_ellipse", "rounded_rectangle", "general_fuse", "file_fuse",
  "four_series", "six_series", "biconvex", "wedge", "edit_curve", "af_file", "cst_airfoil",
  "vkt_airfoil", "four_digit_mod", "five_digit", "five_digit_mod", "one_six_series", "ac25_773", "rectangle"
};

/**
 * Matches perimeter samples and mandatory vertices between adjacent loft stations.
 */
struct SectionSampling {

  /**
   * Moves the maximum-X point to the seam, preferring the point nearest the chord centerline.
   * @param points Mutable ordered section perimeter.
   */
  static void align_trailing_edge(std::vector<Point>& points) {
    if(points.empty()) {
      return;
    }
    const auto closed = points.size() > 1 && Sections::same_point(points.front(), points.back());
    const auto seam = std::max_element(points.begin(), points.end(), [](Point a, Point b) {
      return a[0] < b[0] || (a[0] == b[0] && std::abs(a[1]) > std::abs(b[1]));
    });
    std::rotate(points.begin(), seam, points.end());
    if(closed && points.back() != points.front()) {
      points.push_back(points.front());
    }
  }

  /**
   * Scales the chord horizontally and optionally scales and centers the vertical axis separately.
   * @param points Mutable section perimeter.
   * @param split_axes Whether to normalize width and height separately.
   */
  static void normalize(std::vector<Point>& points, bool split_axes) {
    if(points.empty()) {
      return;
    }
    auto [min_x, min_z] = points.front();
    auto max_x = min_x;
    auto max_z = min_z;
    for(const auto& [x, z] : points) {
      min_x = std::min(min_x, x);
      max_x = std::max(max_x, x);
      min_z = std::min(min_z, z);
      max_z = std::max(max_z, z);
    }
    const auto width = max_x - min_x;
    const auto height = max_z - min_z;
    if(std::abs(width) < section_epsilon && std::abs(height) < section_epsilon) {
      std::fill(points.begin(), points.end(), Point{0.5f, 0});
      return;
    }
    const auto dx = std::max(width, section_epsilon);
    const auto dz = split_axes ? std::max(height, section_epsilon) : dx;
    const auto center = split_axes ? (min_z + max_z) * 0.5f : 0.0f;
    for(auto& point : points) {
      point[0] = (point[0] - min_x) / dx;
      point[1] = (point[1] - center) / dz;
    }
  }

  /**
   * Measures the length between two adjacent perimeter points.
   * @param a First perimeter sample.
   * @param b Second perimeter sample.
   * @return Euclidean distance between the two samples.
   */
  static float distance(Point a, Point b) {
    const auto x = b[0] - a[0];
    const auto z = b[1] - a[1];
    return std::sqrt(x * x + z * z);
  }

  /**
   * Interpolates along a segment using its arc length.
   * @param a Start of the segment.
   * @param b End of the segment.
   * @param length Full segment length.
   * @param offset Distance along the segment from its start.
   * @return Position at the specified distance along the segment.
   */
  static Point mix(Point a, Point b, float length, float offset) {
    const auto fraction = std::clamp(offset / std::max(length, section_epsilon), 0.0f, 1.0f);
    return {a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction};
  }

  /**
   * Resolves the renderer's packed section type to its profile family name.
   * @param type Packed cross-section type identifier.
   * @return Profile family name, or the default family for an unknown type.
   */
  static std::string_view section_name(std::uint32_t type) {
    return type < std::size(section_names) ? section_names[type] : "four_series";
  }

  /**
   * Measures the normalized turn at one closed-polyline vertex.
   * @param previous Previous perimeter vertex.
   * @param current Current perimeter vertex.
   * @param next Next perimeter vertex.
   * @return Absolute sine of the turn angle, or zero for a collapsed edge.
   */
  static float turn_measure(Point previous, Point current, Point next) {
    const Point incoming{current[0] - previous[0], current[1] - previous[1]};
    const Point outgoing{next[0] - current[0], next[1] - current[1]};
    const auto incoming_length = SectionSampling::distance(previous, current);
    const auto outgoing_length = SectionSampling::distance(current, next);
    if(incoming_length <= section_epsilon || outgoing_length <= section_epsilon) {
      return 0;
    }
    return std::abs(incoming[0] * outgoing[1] - incoming[1] * outgoing[0])
      / (incoming_length * outgoing_length);
  }

  /**
   * Finds hard corners and line/arc junctions in a sampled closed perimeter.
   * A junction is identified by a turn next to a locally straight run. Smooth
   * curves have turns on both neighboring samples and are intentionally ignored.
   * @param points Unique perimeter samples without the repeated seam.
   * @return Ordered indices of structural nodes.
   */
  static std::vector<std::size_t> structural_indices(std::span<const Point> points) {
    constexpr auto turn_epsilon = 1.0e-3f;
    if(points.size() < 3) {
      return {};
    }
    std::vector<float> turns(points.size());
    for(std::size_t i = 0; i < points.size(); ++i) {
      turns[i] = SectionSampling::turn_measure(points[(i + points.size() - 1) % points.size()], points[i],
        points[(i + 1) % points.size()]);
    }
    std::vector<std::size_t> result;
    for(std::size_t i = 0; i < points.size(); ++i) {
      if(turns[i] > turn_epsilon
        && (turns[(i + points.size() - 1) % points.size()] <= turn_epsilon
          || turns[(i + 1) % points.size()] <= turn_epsilon)) {
        result.push_back(i);
      }
    }
    return result;
  }

  /**
   * Finds the axis-limit landmarks of a normalized perimeter.
   * The seam is handled separately by the resampler. Keeping all four planar
   * extrema is important for round and elliptical sections: a low-U resample
   * must still contain the X and Z limits so a loft cannot turn a circle into
   * an asymmetric polygon while it transitions to another section family.
   * @param points Unique perimeter samples without the repeated seam.
   * @return Ordered indices of the X/Z extrema.
   */
  static std::vector<std::size_t> axis_limit_indices(std::span<const Point> points) {
    if(points.empty()) {
      return {};
    }
    const auto pick = [&](auto compare) {
      return static_cast<std::size_t>(std::distance(points.begin(),
        std::min_element(points.begin(), points.end(), compare)));
    };
    std::vector<std::size_t> result;
    result.reserve(4);
    result.push_back(pick([](Point a, Point b) {
      return a[0] < b[0] || (a[0] == b[0] && std::abs(a[1]) < std::abs(b[1]));
    }));
    result.push_back(pick([](Point a, Point b) {
      return a[0] > b[0] || (a[0] == b[0] && std::abs(a[1]) < std::abs(b[1]));
    }));
    result.push_back(pick([](Point a, Point b) {
      return a[1] < b[1] || (a[1] == b[1] && std::abs(a[0] - 0.5f) < std::abs(b[0] - 0.5f));
    }));
    result.push_back(pick([](Point a, Point b) {
      return a[1] > b[1] || (a[1] == b[1] && std::abs(a[0] - 0.5f) < std::abs(b[0] - 0.5f));
    }));
    std::sort(result.begin(), result.end());
    result.erase(std::unique(result.begin(), result.end()), result.end());
    return result;
  }

  /**
   * Returns seam-relative indices used as mandatory correspondence anchors.
   * @param points Unique perimeter samples without the repeated seam.
   * @param policy Node policy for the profile family.
   * @return Ordered anchor indices including the seam.
   */
  static std::vector<std::size_t> anchor_indices(std::span<const Point> points, SectionNodePolicy policy) {
    if(policy == SectionNodePolicy::none) {
      return {};
    }
    // Every non-degenerate closed section keeps all four in-plane extrema.
    // Structural families add their corners and line/arc junctions below;
    // extrema are never optional because they define the section envelope.
    auto features = SectionSampling::axis_limit_indices(points);
    if(policy == SectionNodePolicy::structural || policy == SectionNodePolicy::symmetric_structural) {
      const auto structural = SectionSampling::structural_indices(points);
      features.insert(features.end(), structural.begin(), structural.end());
      std::sort(features.begin(), features.end());
      features.erase(std::unique(features.begin(), features.end()), features.end());
    }
    if(features.empty()) {
      return {};
    }
    std::vector<std::size_t> anchors{0};
    for(const auto index : features) {
      if(index != 0 && index != anchors.back()) {
        anchors.push_back(index);
      }
    }
    return anchors;
  }

  /**
   * Samples one point from a closed perimeter at an accumulated arc distance.
   * @param points Unique perimeter samples without the repeated seam.
   * @param cumulative Cumulative edge distances with one trailing total entry.
   * @param total Total perimeter length.
   * @param target Requested distance from the seam.
   * @return Interpolated perimeter point.
   */
  static Point sample_closed_distance(std::span<const Point> points, std::span<const float> cumulative,
    float total, float target) {
    if(target >= total - section_epsilon) {
      return points.front();
    }
    const auto upper = std::upper_bound(cumulative.begin(), cumulative.end(), target);
    const auto cursor = std::min<std::size_t>(
      upper == cumulative.begin() ? 0 : static_cast<std::size_t>(upper - cumulative.begin() - 1),
      points.size() - 1);
    const auto length = cumulative[cursor + 1] - cumulative[cursor];
    return SectionSampling::mix(points[cursor], points[(cursor + 1) % points.size()], length,
      target - cumulative[cursor]);
  }

  /**
   * Resamples a closed perimeter while preserving detected structural nodes.
   * @param points Closed perimeter, with a repeated seam.
   * @param count Requested count including the seam.
   * @param policy Node correspondence policy for the profile family.
   * @return Resampled perimeter, or no value when no structural nodes exist.
   */
  static std::optional<std::vector<Point>> resample_structural_section(const std::vector<Point>& points,
    std::size_t count, SectionNodePolicy policy) {
    if(points.size() < 4 || count < 2 || !Sections::same_point(points.front(), points.back())) {
      return std::nullopt;
    }
    auto unique = points;
    unique.pop_back();
    if(unique.size() < 3) {
      return std::nullopt;
    }
    // A coarse rectangle can have a single edge across its full width.
    // Insert its midpoint before choosing the quarter endpoints so a corner
    // never gets moved onto the symmetry axis.
    const bool mirror_quarter = policy == SectionNodePolicy::symmetric_structural && (count - 1) % 4 == 0;
    if(mirror_quarter) {
      for(std::size_t i = 1; i < unique.size(); ++i) {
        const auto a = unique[i - 1];
        const auto b = unique[i];
        if(a[1] == b[1] && (a[0] - 0.5f) * (b[0] - 0.5f) < 0) {
          unique.insert(unique.begin() + i, Point{0.5f, a[1]});
          ++i;
        }
      }
    }
    const auto anchors = SectionSampling::anchor_indices(unique, policy);
    if(anchors.size() < 2 || count - 1 < anchors.size()) {
      return std::nullopt;
    }
    std::vector<float> cumulative(unique.size() + 1);
    for(std::size_t i = 0; i < unique.size(); ++i) {
      cumulative[i + 1] = cumulative[i] + SectionSampling::distance(unique[i], unique[(i + 1) % unique.size()]);
    }
    const auto total = cumulative.back();
    if(total <= section_epsilon) {
      return std::nullopt;
    }
    // Symmetric polygonal profiles need a common quarter topology. Keeping the
    // same canonical quarter on all four sides places rectangle axis nodes at
    // the same indices as circular profiles during a loft.
    if(mirror_quarter) {
      const auto pick = [&](auto compare) {
        return static_cast<std::size_t>(std::distance(unique.begin(),
          std::min_element(unique.begin(), unique.end(), compare)));
      };
      const auto right = pick([](Point a, Point b) {
        return a[0] > b[0] || (a[0] == b[0] && std::abs(a[1]) < std::abs(b[1]));
      });
      const auto left = pick([](Point a, Point b) {
        return a[0] < b[0] || (a[0] == b[0] && std::abs(a[1]) < std::abs(b[1]));
      });
      const auto top = pick([](Point a, Point b) {
        return a[1] > b[1] || (a[1] == b[1] && std::abs(a[0] - 0.5f) < std::abs(b[0] - 0.5f));
      });
      const auto bottom = pick([](Point a, Point b) {
        return a[1] < b[1] || (a[1] == b[1] && std::abs(a[0] - 0.5f) < std::abs(b[0] - 0.5f));
      });
      const auto forward = [uniqueCount = unique.size()](std::size_t start, std::size_t end) {
        return (end + uniqueCount - start) % uniqueCount;
      };
      const auto first = forward(right, top) < forward(right, bottom) ? top : bottom;
      const std::array<std::size_t, 4> axis{{right, first, left, first == top ? bottom : top}};
      const auto quarter = (count - 1) / 4;
      const auto axisSpan = forward(axis[0], axis[1]);
      std::vector<std::size_t> quarterAnchors;
      for(const auto anchor : anchors) {
        if(forward(axis[0], anchor) <= axisSpan) {
          quarterAnchors.push_back(anchor);
        }
      }
      std::sort(quarterAnchors.begin(), quarterAnchors.end(), [&](std::size_t a, std::size_t b) {
        return forward(axis[0], a) < forward(axis[0], b);
      });
      quarterAnchors.erase(std::unique(quarterAnchors.begin(), quarterAnchors.end()), quarterAnchors.end());
      if(quarterAnchors.size() >= 2 && quarter >= quarterAnchors.size() - 1) {
        std::vector<float> quarterSpans(quarterAnchors.size() - 1);
        for(std::size_t i = 0; i + 1 < quarterAnchors.size(); ++i) {
          quarterSpans[i] = cumulative[quarterAnchors[i + 1]] - cumulative[quarterAnchors[i]];
        }
        std::vector<std::size_t> quarterSubdivisions(quarterSpans.size(), 1);
        auto remaining = quarter - quarterSpans.size();
        while(remaining > 0) {
          // Index both arrays by span and break ties consistently at every
          // station to keep corners aligned along the loft.
          std::size_t best = 0;
          for(std::size_t i = 1; i < quarterSpans.size(); ++i) {
            if(quarterSpans[i] / quarterSubdivisions[i] > quarterSpans[best] / quarterSubdivisions[best] + section_epsilon) {
              best = i;
            }
          }
          ++quarterSubdivisions[best];
          --remaining;
        }
        std::vector<Point> quarterPoints;
        quarterPoints.reserve(quarter + 1);
        for(std::size_t i = 0; i + 1 < quarterAnchors.size(); ++i) {
          const auto startDistance = cumulative[quarterAnchors[i]];
          for(std::size_t step = 0; step < quarterSubdivisions[i]; ++step) {
            quarterPoints.push_back(SectionSampling::sample_closed_distance(unique, cumulative, total,
              startDistance + quarterSpans[i] * static_cast<float>(step) / quarterSubdivisions[i]));
          }
        }
        quarterPoints.push_back(unique[quarterAnchors.back()]);
        const auto minXIt = std::min_element(unique.begin(), unique.end(), [](Point a, Point b) { return a[0] < b[0]; });
        const auto maxXIt = std::max_element(unique.begin(), unique.end(), [](Point a, Point b) { return a[0] < b[0]; });
        const auto minZIt = std::min_element(unique.begin(), unique.end(), [](Point a, Point b) { return a[1] < b[1]; });
        const auto maxZIt = std::max_element(unique.begin(), unique.end(), [](Point a, Point b) { return a[1] < b[1]; });
        quarterPoints.front() = {(*maxXIt)[0], 0};
        quarterPoints.back() = {0.5f, first == top ? (*maxZIt)[1] : (*minZIt)[1]};
        const auto reflectHorizontal = [](Point point) { return Point{point[0], -point[1]}; };
        const auto reflectVertical = [](Point point) { return Point{1.0f - point[0], point[1]}; };
        const auto reflectBoth = [](Point point) { return Point{1.0f - point[0], -point[1]}; };
        std::vector<Point> result;
        result.reserve(count);
        result.insert(result.end(), quarterPoints.begin(), quarterPoints.end());
        for(auto i = quarterPoints.size() - 2; i > 0; --i) {
          result.push_back(reflectVertical(quarterPoints[i]));
        }
        for(const auto point : quarterPoints) {
          result.push_back(reflectBoth(point));
        }
        for(auto i = quarterPoints.size() - 2; i > 0; --i) {
          result.push_back(reflectHorizontal(quarterPoints[i]));
        }
        result.push_back(result.front());
        if(result.size() == count) {
          return result;
        }
      }
    }
    std::vector<float> spans(anchors.size());
    for(std::size_t anchor = 0; anchor < anchors.size(); ++anchor) {
      const auto start_index = anchors[anchor];
      const auto end_index = anchors[(anchor + 1) % anchors.size()];
      const auto start = cumulative[start_index];
      const auto end = end_index > start_index ? cumulative[end_index] : total;
      spans[anchor] = end - start;
    }

    // Allocate by perimeter length rather than round-robin. Round-robin makes
    // a rectangle with an odd number of line spans sample its upper and lower
    // sides differently, which breaks point correspondence during a loft into
    // a smooth section. Mirrored structural spans share an allocation whenever
    // the source perimeter is symmetric about either section axis.
    std::vector<std::size_t> subdivisions(anchors.size(), 1);
    std::vector<std::size_t> parent(anchors.size());
    for(std::size_t i = 0; i < parent.size(); ++i) {
      parent[i] = i;
    }
    const auto root = [&](std::size_t index) {
      auto result = index;
      while(parent[result] != result) {
        result = parent[result];
      }
      return result;
    };
    const auto unite = [&](std::size_t a, std::size_t b) {
      const auto rootA = root(a);
      const auto rootB = root(b);
      if(rootA != rootB) {
        parent[rootB] = rootA;
      }
    };
    const auto find_anchor = [&](Point target) {
      for(std::size_t i = 0; i < anchors.size(); ++i) {
        const auto point = unique[anchors[i]];
        if(std::abs(point[0] - target[0]) <= 1.0e-4f
          && std::abs(point[1] - target[1]) <= 1.0e-4f) {
          return i;
        }
      }
      return anchors.size();
    };
    const auto find_span = [&](std::size_t first, std::size_t second) {
      for(std::size_t i = 0; i < anchors.size(); ++i) {
        const auto next = (i + 1) % anchors.size();
        if((anchors[i] == first && anchors[next] == second)
          || (anchors[i] == second && anchors[next] == first)) {
          return i;
        }
      }
      return anchors.size();
    };
    const auto group_reflections = [&](bool flip_chord) {
      std::vector<std::size_t> mapped(anchors.size(), anchors.size());
      for(std::size_t i = 0; i < anchors.size(); ++i) {
        auto target = unique[anchors[i]];
        if(flip_chord) {
          target[0] = 1.0f - target[0];
        } else {
          target[1] = -target[1];
        }
        mapped[i] = find_anchor(target);
        if(mapped[i] == anchors.size()) {
          return;
        }
      }
      for(std::size_t i = 0; i < anchors.size(); ++i) {
        const auto next = (i + 1) % anchors.size();
        const auto mappedSpan = find_span(mapped[i], mapped[next]);
        if(mappedSpan == anchors.size()) {
          return;
        }
        unite(i, mappedSpan);
      }
    };
    // The transforms are attempted independently. If an asymmetric profile has
    // no matching landmark, that transform contributes no groups.
    group_reflections(false);
    group_reflections(true);

    std::vector<std::vector<std::size_t>> groups;
    for(std::size_t i = 0; i < anchors.size(); ++i) {
      const auto representative = root(i);
      auto group = std::find_if(groups.begin(), groups.end(), [&](const auto& values) {
        return !values.empty() && root(values.front()) == representative;
      });
      if(group == groups.end()) {
        groups.push_back({i});
      } else {
        group->push_back(i);
      }
    }
    auto remaining = count - 1 - anchors.size();
    while(remaining > 0) {
      std::size_t best = groups.size();
      std::size_t best_cost = 0;
      float best_score = -1.0f;
      for(std::size_t i = 0; i < groups.size(); ++i) {
        const auto cost = groups[i].size();
        if(cost > remaining) {
          continue;
        }
        const auto representative = groups[i].front();
        const auto score = spans[representative] / static_cast<float>(subdivisions[representative]);
        if(score > best_score + section_epsilon
          || (std::abs(score - best_score) <= section_epsilon && cost > best_cost)) {
          best = i;
          best_cost = cost;
          best_score = score;
        }
      }
      if(best == groups.size()) {
        // A requested count can leave an unpaired interval. This is only a
        // fallback for incompatible parity; every interval is still emitted.
        for(std::size_t i = 0; i < anchors.size(); ++i) {
          const auto score = spans[i] / static_cast<float>(subdivisions[i]);
          if(score > best_score) {
            best = i;
            best_cost = 1;
            best_score = score;
          }
        }
        ++subdivisions[best];
        --remaining;
        continue;
      }
      for(const auto member : groups[best]) {
        ++subdivisions[member];
      }
      remaining -= best_cost;
    }
    std::vector<Point> result;
    result.reserve(count);
    for(std::size_t anchor = 0; anchor < anchors.size(); ++anchor) {
      const auto start_index = anchors[anchor];
      const auto end_index = anchors[(anchor + 1) % anchors.size()];
      const auto start = cumulative[start_index];
      const auto end = end_index > start_index ? cumulative[end_index] : total;
      const auto span = end - start;
      for(std::size_t step = 0; step < subdivisions[anchor]; ++step) {
        const auto fraction = static_cast<float>(step) / subdivisions[anchor];
        result.push_back(SectionSampling::sample_closed_distance(unique, cumulative, total, start + span * fraction));
      }
    }
    result.push_back(result.front());
    const auto symmetric_policy = policy == SectionNodePolicy::symmetric_landmarks;
    if(symmetric_policy && (count - 1) % 4 == 0) {
      const auto unique_count = count - 1;
      const auto half = unique_count / 2;
      std::vector<Point> symmetric(result);
      const auto wrap = [unique_count](std::size_t index) {
        return index % unique_count;
      };
      const auto reflect_horizontal = [](Point point) {
        return Point{point[0], -point[1]};
      };
      const auto reflect_vertical = [](Point point) {
        return Point{1.0f - point[0], point[1]};
      };
      const auto reflect_both = [&](Point point) {
        return Point{1.0f - point[0], -point[1]};
      };
      for(std::size_t index = 0; index < unique_count; ++index) {
        const auto horizontal = wrap(unique_count - index);
        const auto vertical = wrap(half + unique_count - index);
        const auto both = wrap(half + index);
        const auto a = result[index];
        const auto b = reflect_horizontal(result[horizontal]);
        const auto c = reflect_vertical(result[vertical]);
        const auto d = reflect_both(result[both]);
        symmetric[index] = Point{
          (a[0] + b[0] + c[0] + d[0]) * 0.25f,
          (a[1] + b[1] + c[1] + d[1]) * 0.25f
        };
      }
      symmetric.back() = symmetric.front();
      return symmetric;
    }
    return result;
  }

  /**
   * Resamples a closed perimeter against a shared normalized anchor topology.
   * @param points Closed perimeter, with a repeated seam.
   * @param count Requested count including the seam.
   * @param fractions Sorted seam-relative anchor positions in [0, 1).
   * @return Resampled perimeter, or no value when the requested count cannot
   * represent all anchors.
   */
  static std::optional<std::vector<Point>> resample_shared_section(const std::vector<Point>& points,
    std::size_t count, std::span<const float> fractions) {
    if(points.size() < 4 || count < 2 || fractions.size() < 2
      || count - 1 < fractions.size() || !Sections::same_point(points.front(), points.back())) {
      return std::nullopt;
    }
    auto unique = points;
    unique.pop_back();
    if(unique.size() < 3) {
      return std::nullopt;
    }
    std::vector<float> cumulative(unique.size() + 1);
    for(std::size_t i = 0; i < unique.size(); ++i) {
      cumulative[i + 1] = cumulative[i] + SectionSampling::distance(unique[i], unique[(i + 1) % unique.size()]);
    }
    const auto total = cumulative.back();
    if(total <= section_epsilon) {
      return std::nullopt;
    }
    std::vector<float> spans(fractions.size());
    for(std::size_t i = 0; i < fractions.size(); ++i) {
      const auto fraction = fractions[i];
      if(!std::isfinite(fraction) || fraction < -section_epsilon || fraction >= 1.0f + section_epsilon) {
        return std::nullopt;
      }
      const auto end = i + 1 < fractions.size() ? fractions[i + 1] : 1.0f;
      if(end <= fraction + section_epsilon) {
        return std::nullopt;
      }
      spans[i] = end - fraction;
    }
    if(std::abs(fractions.front()) > section_epsilon) {
      return std::nullopt;
    }
    std::vector<std::vector<std::size_t>> groups;
    for(std::size_t i = 0; i < spans.size(); ++i) {
      auto group = std::find_if(groups.begin(), groups.end(), [&](const auto& members) {
        return std::abs(spans[members.front()] - spans[i]) <= 1.0e-5f;
      });
      if(group == groups.end()) {
        groups.push_back({i});
      } else {
        group->push_back(i);
      }
    }
    std::vector<std::size_t> subdivisions(fractions.size(), 1);
    auto remaining = count - 1 - fractions.size();
    while(remaining > 0) {
      std::size_t best = groups.size();
      std::size_t best_cost = 0;
      float best_score = -1.0f;
      for(std::size_t i = 0; i < groups.size(); ++i) {
        const auto cost = groups[i].size();
        if(cost > remaining) {
          continue;
        }
        const auto representative = groups[i].front();
        const auto score = spans[representative] / static_cast<float>(subdivisions[representative]);
        if(score > best_score + section_epsilon
          || (std::abs(score - best_score) <= section_epsilon && cost > best_cost)) {
          best = i;
          best_cost = cost;
          best_score = score;
        }
      }
      if(best == groups.size()) {
        break;
      }
      for(const auto member : groups[best]) {
        ++subdivisions[member];
      }
      remaining -= best_cost;
    }
    if(remaining != 0) {
      return std::nullopt;
    }
    std::vector<Point> result;
    result.reserve(count);
    for(std::size_t anchor = 0; anchor < fractions.size(); ++anchor) {
      const auto start = fractions[anchor];
      const auto end = anchor + 1 < fractions.size() ? fractions[anchor + 1] : 1.0f;
      const auto subdivision = subdivisions[anchor];
      for(std::size_t step = 0; step < subdivision; ++step) {
        const auto fraction = start + (end - start) * static_cast<float>(step) / subdivision;
        result.push_back(SectionSampling::sample_closed_distance(unique, cumulative, total, fraction * total));
      }
    }
    result.push_back(result.front());
    return result.size() == count ? std::optional{std::move(result)} : std::nullopt;
  }

  /**
   * Restores mandatory source nodes after any interpolation path.
   *
   * Arc-length sampling can place a low-resolution sample very close to, but
   * not exactly on, a source extremum. The replacement is deliberately done
   * after the selected resampling strategy so all profile families share the
   * same hard guarantee, including asymmetric analytic and imported sections.
   * @param result Mutable resampled closed perimeter.
   * @param source Original closed perimeter containing the mandatory nodes.
   * @param policy Node policy for the profile family.
   */
  static void restore_mandatory_nodes(std::vector<Point>& result, std::span<const Point> source,
    SectionNodePolicy policy) {
    if(policy == SectionNodePolicy::none || policy == SectionNodePolicy::symmetric_landmarks
      || policy == SectionNodePolicy::symmetric_structural || source.size() < 4 || result.size() < 4
      || !Sections::same_point(source.front(), source.back()) || !Sections::same_point(result.front(), result.back())) {
      return;
    }
    const auto source_end = source.size() - 1;
    const auto result_end = result.size() - 1;
    if(result_end < 2) {
      return;
    }
    const auto anchors = SectionSampling::anchor_indices(source.first(source_end), policy);
    if(anchors.empty() || anchors.size() > result_end) {
      return;
    }
    std::vector<bool> used(result_end);
    for(const auto anchor : anchors) {
      const auto target = source[anchor];
      auto best = result_end;
      auto best_distance = std::numeric_limits<float>::max();
      for(std::size_t index = 0; index < result_end; ++index) {
        if(used[index]) {
          continue;
        }
        const auto dx = result[index][0] - target[0];
        const auto dz = result[index][1] - target[1];
        const auto candidate = dx * dx + dz * dz;
        if(candidate < best_distance) {
          best = index;
          best_distance = candidate;
        }
      }
      if(best < result_end) {
        result[best] = target;
        used[best] = true;
      }
    }
    result.back() = result.front();
  }
};

}  // namespace

/**
 * Compares planar section samples using the seam tolerance.
 * @param a First sample.
 * @param b Second sample.
 * @return True when the samples coincide within tolerance.
 */
bool Sections::same_point(Point a, Point b) {
  return std::abs(a[0] - b[0]) < section_epsilon && std::abs(a[1] - b[1]) < section_epsilon;
}

/**
 * Computes the minimum closed-ring size that can contain every mandatory
 * node and the repeated seam sample.
 * @param points Ordered closed perimeter samples.
 * @param policy Node correspondence policy for the profile family.
 * @return Minimum number of samples including the repeated seam, or zero when
 * the profile has no mandatory nodes.
 */
std::size_t Sections::section_required_count(std::span<const Point> points, SectionNodePolicy policy) {
  if(policy == SectionNodePolicy::none || points.size() < 4
    || !Sections::same_point(points.front(), points.back())) {
    return 0;
  }
  std::vector<Point> unique(points.begin(), points.end() - 1);
  const auto anchors = SectionSampling::anchor_indices(unique, policy);
  // Landmark families also have mandatory extrema. In particular, circles,
  // ellipses, and superellipses must retain their X/Z limits even when the
  // requested U resolution is lower than the four-axis topology.
  return anchors.size() > 1 ? anchors.size() + 1 : 0;
}

/**
 * Returns normalized perimeter positions of mandatory section nodes.
 * @param points Ordered closed perimeter samples.
 * @param policy Node policy for the profile family.
 * @return Sorted seam-relative positions in [0, 1).
 */
std::vector<float> Sections::section_anchor_fractions(std::span<const Point> points, SectionNodePolicy policy) {
  if(points.size() < 4 || !Sections::same_point(points.front(), points.back())) {
    return {};
  }
  std::vector<Point> unique(points.begin(), points.end() - 1);
  const auto anchors = SectionSampling::anchor_indices(unique, policy);
  if(anchors.empty()) {
    return {};
  }
  std::vector<float> cumulative(unique.size() + 1);
  for(std::size_t i = 0; i < unique.size(); ++i) {
    cumulative[i + 1] = cumulative[i] + SectionSampling::distance(unique[i], unique[(i + 1) % unique.size()]);
  }
  const auto total = cumulative.back();
  if(total <= section_epsilon) {
    return {};
  }
  std::vector<float> result;
  result.reserve(anchors.size());
  for(const auto anchor : anchors) {
    result.push_back(cumulative[anchor] / total);
  }
  return result;
}

/**
 * Computes the signed area inside the planar perimeter.
 * @param points Ordered sample or control point coordinates.
 * @return Signed area, with the sign determined by winding.
 */
float Sections::section_area(std::span<const Point> points) {
  if(points.size() < 3) {
    return 0;
  }
  float sum = 0;
  for(std::size_t i = 0; i < points.size(); ++i) {
    const auto& a = points[i];
    const auto& b = points[(i + 1) % points.size()];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum * 0.5f;
}

/**
 * Normalizes the chord, aligns the seam, and matches the reference winding.
 * @param points Ordered sample or control point coordinates.
 * @param reference_area Signed area whose sign defines the target winding.
 * @return The transformed perimeter.
 */
std::vector<Point> Sections::align_chord(std::vector<Point> points, float reference_area) {
  SectionSampling::normalize(points, false);
  if(reference_area != 0 && std::signbit(Sections::section_area(points)) != std::signbit(reference_area)) {
    std::reverse(points.begin(), points.end());
  }
  SectionSampling::align_trailing_edge(points);
  return points;
}

/**
 * Normalizes each axis about the section center and aligns the seam.
 * @param points Ordered sample or control point coordinates.
 * @param reference_area Desired winding reference when nonzero.
 * @return The transformed perimeter.
 */
std::vector<Point> Sections::align_anisotropic(std::vector<Point> points, float reference_area) {
  SectionSampling::normalize(points, true);
  if(reference_area != 0 && std::signbit(Sections::section_area(points)) != std::signbit(reference_area)) {
    std::reverse(points.begin(), points.end());
  }
  SectionSampling::align_trailing_edge(points);
  if(reference_area != 0) {
    return points;
  }
  const auto begin = std::find_if(points.begin(), points.end(), [&](Point point) {
    return !Sections::same_point(point, points.front());
  });
  if(begin != points.end() && (*begin)[1] > points.front()[1]) {
    std::reverse(points.begin(), points.end());
    SectionSampling::align_trailing_edge(points);
  }
  return points;
}

/**
 * Resamples the perimeter by arc length while retaining the seam.
 * @param points Ordered sample or control point coordinates.
 * @param count Requested count including the seam.
 * @param policy Node correspondence policy for the profile family.
 * @param anchor_fractions Shared normalized perimeter anchors used for loft correspondence.
 * @return Resampled perimeter with the requested sample count.
 */
std::vector<Point> Sections::resample_section(std::vector<Point> points, std::size_t count,
  SectionNodePolicy policy, std::span<const float> anchor_fractions) {
  const auto source = points;
  const auto finalize = [&](std::vector<Point> result) {
    SectionSampling::restore_mandatory_nodes(result, source, policy);
    return result;
  };
  const auto symmetric_policy = policy == SectionNodePolicy::symmetric_landmarks
    || policy == SectionNodePolicy::symmetric_structural;
  const auto canonical_symmetric = symmetric_policy && count > 1 && (count - 1) % 4 == 0;
  if((points.size() == count && !canonical_symmetric) || points.size() < 2 || count < 2) {
    return finalize(std::move(points));
  }
  if(!anchor_fractions.empty()) {
    if(const auto result = SectionSampling::resample_shared_section(points, count, anchor_fractions)) {
      return finalize(*result);
    }
  }
  if(policy != SectionNodePolicy::none) {
    if(const auto result = SectionSampling::resample_structural_section(points, count, policy)) {
      return finalize(*result);
    }
  }
  const auto closed = Sections::same_point(points.front(), points.back());
  std::vector<Point> samples;
  samples.reserve(count);
  if(!closed) {
    std::vector<float> distances(points.size());
    for(std::size_t i = 1; i < points.size(); ++i) {
      distances[i] = distances[i - 1] + SectionSampling::distance(points[i - 1], points[i]);
    }
    if(distances.back() <= 0) {
      return finalize(std::vector<Point>(count, points.front()));
    }
    const auto step = distances.back() / (static_cast<float>(count) - 1.0f);
    std::size_t cursor = 0;
    for(std::size_t i = 0; i < count; ++i) {
      const auto target = step * i;
      while(cursor + 2 < distances.size() && distances[cursor + 1] < target) {
        ++cursor;
      }
      samples.push_back(SectionSampling::mix(points[cursor], points[cursor + 1],
        distances[cursor + 1] - distances[cursor], target - distances[cursor]));
    }
    return finalize(std::move(samples));
  }
  if(points.size() > 2) {
    points.pop_back();
  }
  std::vector<float> lengths;
  lengths.reserve(points.size());
  float total = 0;
  for(std::size_t i = 0; i < points.size(); ++i) {
    lengths.push_back(SectionSampling::distance(points[i], points[(i + 1) % points.size()]));
    total += lengths.back();
  }
  if(total <= 0 || count < 3) {
    return finalize(std::vector<Point>(count, points.front()));
  }
  const auto step = total / (count - 1);
  std::size_t cursor = 0;
  float start = 0;
  for(std::size_t i = 0; i + 1 < count; ++i) {
    const auto target = step * i;
    while(cursor + 1 < lengths.size() && start + lengths[cursor] < target) {
      start += lengths[cursor++];
    }
    samples.push_back(SectionSampling::mix(points[cursor], points[(cursor + 1) % points.size()], lengths[cursor], target - start));
  }
  samples.push_back(samples.front());
  return finalize(std::move(samples));
}

/**
 * Resolves the correspondence policy for a profile family.
 * @param name Profile family name.
 * @return Node policy used when resampling the family.
 */
SectionNodePolicy Sections::section_node_policy(std::string_view name) {
  if(name == "rectangle") {
    return SectionNodePolicy::symmetric_structural;
  }
  if(name == "rounded_rectangle") {
    return SectionNodePolicy::symmetric_structural;
  }
  if(name == "wedge"
    || name == "general_fuse" || name == "file_fuse" || name == "edit_curve"
    || name == "af_file" || name == "ac25_773") {
    return SectionNodePolicy::structural;
  }
  if(name == "circle" || name == "ellipse" || name == "super_ellipse") {
    return SectionNodePolicy::symmetric_landmarks;
  }
  if(name == "biconvex"
    || name == "four_series" || name == "six_series" || name == "four_digit_mod"
    || name == "five_digit" || name == "five_digit_mod" || name == "one_six_series"
    || name == "sixteen_series" || name == "cst_airfoil" || name == "vkt_airfoil") {
    return SectionNodePolicy::landmarks;
  }
  return SectionNodePolicy::none;
}

/**
 * Resolves the correspondence policy for a packed profile type.
 * @param type Packed cross-section type identifier.
 * @return Node policy used when resampling the family.
 */
SectionNodePolicy Sections::section_node_policy(std::uint32_t type) {
  return Sections::section_node_policy(SectionSampling::section_name(type));
}

/**
 * Finds sharp perimeter turns before the section is scaled or swept. Smooth
 * profile families keep continuous shading even at coarse tessellation.
 * @param type Packed section family.
 * @param profile Normalized perimeter including the repeated seam when closed.
 * @param wrap Whether the last strip connects directly to the first vertex, as in a revolution.
 * @return Corner indices in ascending order.
 */
SectionCorners Sections::section_corners(std::uint32_t type, std::span<const Point> profile, bool wrap) {
  const auto name = SectionSampling::section_name(type);
  const auto policy = Sections::section_node_policy(name);
  SectionCorners corners;
  const bool airfoil = policy == SectionNodePolicy::landmarks;
  if(!airfoil && policy != SectionNodePolicy::structural && policy != SectionNodePolicy::symmetric_structural) {
    return corners;
  }
  const bool polygon = name == "wedge" || name == "ac25_773";
  for(std::uint32_t i = wrap ? 0 : 1; i + 1 < profile.size(); ++i) {
    const auto& a = profile[i == 0 ? profile.size() - 2 : i - 1];
    const auto& b = profile[i];
    const auto& c = profile[i + 1];
    if(airfoil) {
      // The two parabolic sides of a biconvex section meet at a cusp.
      if(name == "biconvex" && (i == 0 || (b[0] < a[0] && b[0] < c[0]))) {
        corners.push_back(i);
        continue;
      }
      // Only the trailing seam and either end of a blunt closure can be
      // sharp on the remaining analytic airfoils. Ignore closure roundoff.
      if(i > 1 && i + 2 != profile.size()) {
        continue;
      }
      if(Sections::same_point(a, b) || Sections::same_point(b, c)) {
        continue;
      }
    }
    const auto dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
    const auto scale = SectionSampling::distance(a, b) * SectionSampling::distance(b, c);
    // Preserve even shallow corners of polygonal profiles. Rectangular
    // fillets stay smooth. For unclassified turns use a 60-degree threshold.
    bool sharp = dot <= 0.5f * scale;
    if(polygon) {
      sharp = dot < 0 || SectionSampling::turn_measure(a, b, c) > 1.0e-3f;
    } else if(policy == SectionNodePolicy::symmetric_structural) {
      sharp = std::abs(dot) <= 1.0e-4f * scale;
    }
    if(scale > 0 && sharp) {
      corners.push_back(i);
    }
  }
  return corners;
}

/**
 * Copies positions exactly so a shading discontinuity never opens a gap.
 * @param mesh Mesh receiving the additional vertices.
 * @param start First source vertex.
 * @param count Number of vertices to duplicate.
 * @return First index of the new vertices.
 */
std::uint32_t Sections::copy_vertices(Mesh& mesh, std::uint32_t start, std::uint32_t count) {
  const auto first = static_cast<std::uint32_t>(mesh.positions.size() / 3);
  for(std::size_t i = start * 3; i < (start + count) * 3; i += 3) {
    Geometry::append(mesh.positions, {mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]});
  }
  return first;
}

/**
 * A corner persists through a blend while its source section contributes.
 * Smooth endpoints therefore rejoin without a crease in the next span.
 * @param start First vertex of this row.
 * @param from Start section corners.
 * @param to End section corners, omitted for an already sampled row.
 * @param t Interpolation fraction in [0, 1], defaulting to the start row.
 */
void LoftCreases::add_row(std::uint32_t start, const SectionCorners& from, const SectionCorners& to, float t) {
  if(t < 1) {
    for(const auto index : from) {
      vertices.push_back(start + index);
    }
  }
  if(t > 0) {
    for(const auto index : to) {
      vertices.push_back(start + index);
    }
  }
}

/**
 * Splits the outgoing side of each crease after building the regular loft
 * strips and before appending caps. Adjacent rows have the same repeated
 * seam, so each triangle spans exactly two consecutive perimeter columns.
 * @param mesh Indexed side surfaces with the original row layout.
 * @param columns Number of vertices per row including the repeated seam.
 * @param copies Identical row layouts in the mesh, e.g. blade count or two wall surfaces.
 */
void LoftCreases::split(Mesh& mesh, std::uint32_t columns, std::size_t copies) const {
  if(vertices.empty()) {
    return;
  }
  std::vector<std::uint32_t> outgoing(mesh.positions.size() / 3);
  const auto stride = static_cast<std::uint32_t>(outgoing.size() / copies);
  for(std::size_t copy = 0; copy < copies; ++copy) {
    const auto offset = static_cast<std::uint32_t>(copy) * stride;
    for(const auto local : vertices) {
      const auto vertex = offset + local;
      if(!outgoing[vertex]) {
        outgoing[vertex] = Sections::copy_vertices(mesh, vertex, 1);
      }
    }
  }
  for(std::size_t i = 0; i < mesh.indices.size(); i += 3) {
    const auto column = std::min({mesh.indices[i] % columns, mesh.indices[i + 1] % columns,
      mesh.indices[i + 2] % columns});
    for(std::size_t j = i; j < i + 3; ++j) {
      auto& vertex = mesh.indices[j];
      if(outgoing[vertex] && vertex % columns == column) {
        vertex = outgoing[vertex];
      }
    }
  }
}

/**
 * Decodes a packed cross-section type and samples its profile.
 * @param type Packed shape or interpolation identifier.
 * @param divisions Requested subdivision count.
 * @param parameters Packed shape controls for the profile.
 * @param coordinates Flattened embedded X and Y coordinates.
 * @return Ordered planar perimeter.
 */
std::vector<Point> Sections::read_section_profile(std::uint32_t type, std::uint32_t divisions,
  std::span<const float> parameters, std::span<const float> coordinates) {
  const auto name = SectionSampling::section_name(type);
  std::vector<Point> file;
  if(name == "file_fuse" || name == "edit_curve" || name == "af_file" || name == "cst_airfoil") {
    file.reserve(coordinates.size() / 2);
    for(std::size_t i = 1; i < coordinates.size(); i += 2) {
      file.push_back({coordinates[i - 1], coordinates[i]});
    }
  }
  return Profiles::build_profile(name, divisions, Profiles::read_profile_params(parameters), file);
}

}  // namespace webvsp
