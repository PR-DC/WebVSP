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

namespace webvsp {
namespace {

/**
 * Moves the maximum-X point to the seam, preferring the point nearest the chord centerline.
 * @param points Mutable ordered section perimeter.
 */
void align_trailing_edge(std::vector<Point>& points) {
  if(points.empty()) {
    return;
  }
  const auto closed = points.size() > 1 && same_point(points.front(), points.back());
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
void normalize(std::vector<Point>& points, bool split_axes) {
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
  for(auto& [x, z] : points) {
    x = (x - min_x) / dx;
    z = (z - center) / dz;
  }
}

/**
 * Measures the length between two adjacent perimeter points.
 * @param a First perimeter sample.
 * @param b Second perimeter sample.
 * @return Euclidean distance between the two samples.
 */
float distance(Point a, Point b) {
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
Point mix(Point a, Point b, float length, float offset) {
  const auto fraction = std::clamp(offset / std::max(length, section_epsilon), 0.0f, 1.0f);
  return {a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction};
}

}  // namespace

/**
 * Compares planar section samples using the seam tolerance.
 * @param a First sample.
 * @param b Second sample.
 * @return True when the samples coincide within tolerance.
 */
bool same_point(Point a, Point b) {
  return std::abs(a[0] - b[0]) < section_epsilon && std::abs(a[1] - b[1]) < section_epsilon;
}

/**
 * Computes the signed area inside the planar perimeter.
 * @param points Ordered sample or control point coordinates.
 * @return Signed area, with the sign determined by winding.
 */
float section_area(std::span<const Point> points) {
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
std::vector<Point> align_chord(std::vector<Point> points, float reference_area) {
  normalize(points, false);
  if(reference_area != 0 && std::signbit(section_area(points)) != std::signbit(reference_area)) {
    std::reverse(points.begin(), points.end());
  }
  align_trailing_edge(points);
  return points;
}

/**
 * Normalizes each axis about the section center and aligns the seam.
 * @param points Ordered sample or control point coordinates.
 * @param reference_area Desired winding reference when nonzero.
 * @return The transformed perimeter.
 */
std::vector<Point> align_anisotropic(std::vector<Point> points, float reference_area) {
  normalize(points, true);
  if(reference_area != 0 && std::signbit(section_area(points)) != std::signbit(reference_area)) {
    std::reverse(points.begin(), points.end());
  }
  align_trailing_edge(points);
  if(reference_area != 0) {
    return points;
  }
  const auto begin = std::find_if(points.begin(), points.end(), [&](Point point) {
    return !same_point(point, points.front());
  });
  if(begin != points.end() && (*begin)[1] > points.front()[1]) {
    std::reverse(points.begin(), points.end());
    align_trailing_edge(points);
  }
  return points;
}

/**
 * Resamples the perimeter by arc length while retaining the seam.
 * @param points Ordered sample or control point coordinates.
 * @param count Requested count including the seam.
 * @return Resampled perimeter with the requested sample count.
 */
std::vector<Point> resample_section(std::vector<Point> points, std::size_t count) {
  if(points.size() == count || points.size() < 2 || count < 2) {
    return points;
  }
  const auto closed = same_point(points.front(), points.back());
  std::vector<Point> samples;
  samples.reserve(count);
  if(!closed) {
    std::vector<float> distances(points.size());
    for(std::size_t i = 1; i < points.size(); ++i) {
      distances[i] = distances[i - 1] + distance(points[i - 1], points[i]);
    }
    if(distances.back() <= 0) {
      return std::vector<Point>(count, points.front());
    }
    const auto step = distances.back() / (static_cast<float>(count) - 1.0f);
    std::size_t cursor = 0;
    for(std::size_t i = 0; i < count; ++i) {
      const auto target = step * i;
      while(cursor + 2 < distances.size() && distances[cursor + 1] < target) {
        ++cursor;
      }
      samples.push_back(mix(points[cursor], points[cursor + 1],
        distances[cursor + 1] - distances[cursor], target - distances[cursor]));
    }
    return samples;
  }
  if(points.size() > 2) {
    points.pop_back();
  }
  std::vector<float> lengths;
  lengths.reserve(points.size());
  float total = 0;
  for(std::size_t i = 0; i < points.size(); ++i) {
    lengths.push_back(distance(points[i], points[(i + 1) % points.size()]));
    total += lengths.back();
  }
  if(total <= 0 || count < 3) {
    return std::vector<Point>(count, points.front());
  }
  const auto step = total / (count - 1);
  std::size_t cursor = 0;
  float start = 0;
  for(std::size_t i = 0; i + 1 < count; ++i) {
    const auto target = step * i;
    while(cursor + 1 < lengths.size() && start + lengths[cursor] < target) {
      start += lengths[cursor++];
    }
    samples.push_back(mix(points[cursor], points[(cursor + 1) % points.size()], lengths[cursor], target - start));
  }
  samples.push_back(samples.front());
  return samples;
}

/**
 * Decodes a packed cross-section type and samples its profile.
 * @param type Packed shape or interpolation identifier.
 * @param divisions Requested subdivision count.
 * @param parameters Packed shape controls for the profile.
 * @param coordinates Flattened embedded X and Y coordinates.
 * @return Ordered planar perimeter.
 */
std::vector<Point> read_section_profile(std::uint32_t type, std::uint32_t divisions,
  std::span<const float> parameters, std::span<const float> coordinates) {
  constexpr std::string_view names[] = {
    "point", "circle", "ellipse", "super_ellipse", "rounded_rectangle", "general_fuse", "file_fuse",
    "four_series", "six_series", "biconvex", "wedge", "edit_curve", "af_file", "cst_airfoil",
    "vkt_airfoil", "four_digit_mod", "five_digit", "five_digit_mod", "one_six_series", "ac25_773"
  };
  const auto name = type < std::size(names) ? names[type] : "four_series";
  std::vector<Point> file;
  if(name == "file_fuse" || name == "edit_curve" || name == "af_file" || name == "cst_airfoil") {
    file.reserve(coordinates.size() / 2);
    for(std::size_t i = 1; i < coordinates.size(); i += 2) {
      file.push_back({coordinates[i - 1], coordinates[i]});
    }
  }
  return build_profile(name, divisions, read_profile_params(parameters), file);
}

}  // namespace webvsp
