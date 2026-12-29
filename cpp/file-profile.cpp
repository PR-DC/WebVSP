/**
 * @file Profiles built from imported fuselage points and editable control polygons.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "profile.h"

#include <algorithm>
#include <cmath>

namespace webvsp {
namespace {

constexpr float epsilon = 1.0e-6f;

/**
 * Interpolates imported and editable profile coordinates in perimeter order.
 */
struct FileProfileSampling {

  /**
   * Compares seam endpoints, including exact repeated closing coordinates.
   * @param a First perimeter endpoint.
   * @param b Last perimeter endpoint.
   * @return True if the two points coincide within the seam tolerance.
   */
  static bool closed(Point a, Point b) {
    return std::abs(a[0] - b[0]) <= epsilon && std::abs(a[1] - b[1]) <= epsilon;
  }

  /**
   * Closes the profile when the input omits its duplicate endpoint.
   * @param points Planar perimeter to close in place.
   */
  static void close(std::vector<Point>& points) {
    if(!FileProfileSampling::closed(points.front(), points.back())) {
      points.push_back(points.front());
    }
  }

  /**
   * Interpolates each planar axis along a common PCHIP parameter.
   * @param points Ordered sample or control point coordinates.
   * @param u Parameter at each source point.
   * @param divisions Requested subdivision count.
   * @param end Last parameter used for sampling.
   * @return Interpolated planar coordinates in traversal order.
   */
  static std::vector<Point> sample_pchip(std::span<const Point> points, std::span<const float> u,
    std::size_t divisions, float end) {
    std::vector<Point> x, z;
    x.reserve(points.size());
    z.reserve(points.size());
    for(std::size_t i = 0; i < points.size(); ++i) {
      x.push_back({u[i], points[i][0]});
      z.push_back({u[i], points[i][1]});
    }
    const DesignCurve x_curve(1, std::move(x));
    const DesignCurve z_curve(1, std::move(z));
    const auto count = std::max<std::size_t>(16, divisions * 2);
    std::vector<Point> out;
    out.reserve(count + 1);
    for(std::size_t i = 0; i <= count; ++i) {
      const auto t = end * static_cast<float>(i) / count;
      out.push_back({x_curve.evaluate(t), z_curve.evaluate(t)});
    }
    FileProfileSampling::close(out);
    return out;
  }

  /**
   * Builds periodic cubic handles using centered tangents at the supplied anchors.
   * @param anchors Successive points used as cubic segment endpoints.
   * @return Cubic controls formed from the periodic anchors.
   */
  static std::vector<Point> bezier_controls(std::span<const Point> anchors) {
    const auto count = anchors.size();
    std::vector<Point> tangents;
    tangents.reserve(count);
    for(std::size_t i = 0; i < count; ++i) {
      const auto& previous = anchors[(i + count - 1) % count];
      const auto& next = anchors[(i + 1) % count];
      tangents.push_back({(next[0] - previous[0]) * 0.5f, (next[1] - previous[1]) * 0.5f});
    }
    std::vector<Point> controls{anchors.front()};
    controls.reserve(count * 3 + 1);
    for(std::size_t i = 0; i < count; ++i) {
      const auto next = (i + 1) % count;
      const auto& a = anchors[i];
      const auto& b = anchors[next];
      const auto& ta = tangents[i];
      const auto& tb = tangents[next];
      controls.insert(controls.end(), {{a[0] + ta[0] / 3, a[1] + ta[1] / 3},
        {b[0] - tb[0] / 3, b[1] - tb[1] / 3}, b});
    }
    return controls;
  }

  /**
   * Samples contiguous cubic segments while preserving their existing seams.
   * @param control Packed planar controls for contiguous cubic segments.
   * @param divisions Requested subdivision count.
   * @return Sampled points along the supplied cubic segments.
   */
  static std::vector<Point> sample_segments(std::span<const Point> control, std::size_t divisions) {
    const auto segments = (control.size() - 1) / 3;
    const auto samples = std::max<std::size_t>(4, divisions * 2 / segments);
    std::vector<Point> out;
    out.reserve(samples * segments + 1);
    for(std::size_t segment = 0; segment < segments; ++segment) {
      const auto* p = control.data() + segment * 3;
      for(std::size_t i = segment == 0 ? 0 : 1; i <= samples; ++i) {
        const auto t = static_cast<float>(i) / samples;
        out.push_back({Geometry::bezier(p[0][0], p[1][0], p[2][0], p[3][0], t),
          Geometry::bezier(p[0][1], p[1][1], p[2][1], p[3][1], t)});
      }
    }
    FileProfileSampling::close(out);
    return out;
  }
};

}  // namespace

/**
 * Normalizes and resamples a section imported from a file.
 * @param file Imported planar perimeter coordinates.
 * @param divisions Requested subdivision count.
 * @return Sampled perimeter in the shared section convention.
 */
std::optional<std::vector<Point>> Profiles::sample_file_fuse(std::span<const Point> file, std::size_t divisions) {
  if(file.size() < 3) {
    return std::nullopt;
  }
  std::vector<Point> points(file.begin(), file.end());
  FileProfileSampling::close(points);
  if(points.size() < 4) {
    return std::nullopt;
  }
  const auto count = points.size() - 1;
  std::vector<float> lengths(points.size());
  std::size_t bottom = 0;
  std::size_t top = 0;
  for(std::size_t i = 0; i <= count; ++i) {
    const auto [x, z] = i == count ? points.front() : points[i];
    if(i < count) {
      if(z < 0 && std::abs(x) < std::abs(points[bottom][0])) {
        bottom = i;
      }
      if(z > 0 && std::abs(x) < std::abs(points[top][0])) {
        top = i;
      }
    }
    if(i > 0) {
      const auto dx = x - points[i - 1][0];
      const auto dz = z - points[i - 1][1];
      const auto length = std::sqrt(dx * dx + dz * dz);
      lengths[i] = lengths[i - 1] + (length < 1.0e-8f ? 1.0f / count : length);
    }
  }
  const auto total = lengths.back();
  if(total <= epsilon) {
    return std::nullopt;
  }
  const auto left = (bottom * 2) % count;
  std::vector<float> parameters(points.size());
  if(bottom < left && left < top) {
    const std::array<std::size_t, 5> ends{0, bottom, left, top, count};
    for(std::size_t quadrant = 0; quadrant < 4; ++quadrant) {
      const auto end = ends[quadrant + 1];
      const auto start = ends[quadrant];
      const auto span = lengths[end] - lengths[start];
      const auto scale = std::abs(span) > epsilon ? 1.0f / span : 0.0f;
      for(std::size_t i = quadrant == 0 ? 0 : start + 1; i <= end; ++i) {
        parameters[i] = quadrant + (lengths[i] - lengths[start]) * scale;
      }
    }
  } else {
    for(std::size_t i = 0; i < parameters.size(); ++i) {
      parameters[i] = std::clamp(4.0f * lengths[i] / total, 0.0f, 4.0f);
    }
  }
  return FileProfileSampling::sample_pchip(points, parameters, divisions, 4.0f);
}

/**
 * Resamples an editable perimeter with the selected interpolation.
 * @param file Embedded editable perimeter controls.
 * @param divisions Requested subdivision count.
 * @param mode Interpolation mode for the editable curve.
 * @return Sampled perimeter, including its closing seam.
 */
std::optional<std::vector<Point>> Profiles::sample_edit_curve(std::span<const Point> file, std::size_t divisions, int mode) {
  if(file.size() < 2) {
    return std::nullopt;
  }
  std::vector<Point> points(file.begin(), file.end());
  FileProfileSampling::close(points);
  if(mode == 1) {
    const auto step = 1.0f / (points.size() - 1);
    std::vector<float> parameters(points.size());
    for(std::size_t i = 0; i < points.size(); ++i) {
      parameters[i] = i * step;
    }
    return FileProfileSampling::sample_pchip(points, parameters, divisions, 1.0f);
  }
  if(mode == 2 || mode == 3) {
    if(points.size() < 4 || (points.size() - 1) % 3 != 0) {
      if(points.size() > 2 && FileProfileSampling::closed(points.front(), points.back())) {
        points.pop_back();
      }
      points = FileProfileSampling::bezier_controls(points);
    }
    return FileProfileSampling::sample_segments(points, divisions);
  }
  std::vector<Point> controls{points.front()};
  controls.reserve((points.size() - 1) * 3 + 1);
  for(std::size_t i = 1; i < points.size(); ++i) {
    const auto& a = points[i - 1];
    const auto& b = points[i];
    const auto dx = (b[0] - a[0]) / 3;
    const auto dz = (b[1] - a[1]) / 3;
    controls.insert(controls.end(), {{a[0] + dx, a[1] + dz}, {a[0] + 2 * dx, a[1] + 2 * dz}, b});
  }
  return FileProfileSampling::sample_segments(controls, divisions);
}

}  // namespace webvsp
