/**
 * @file Propeller mesh lofting, pitch and fold transforms, and disk representation.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"
#include "geometry-math.h"

#include <algorithm>
#include <cmath>
#include <limits>

namespace webvsp {
namespace {

constexpr std::size_t curve_count = 8;
constexpr std::size_t section_stride = 7;

/**
 * Column-major affine transformation. Operations post-multiply the current basis.
 */
class Transform {
  std::array<float, 16> m_{1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};

  /**
   * Post-multiplies the transform, preserving the original summation order.
   * @param b Transform to multiply on the right.
   */
  void multiply(const Transform& b) {
    std::array<float, 16> result{};
    for(std::size_t r = 0; r < 4; ++r) {
      for(std::size_t c = 0; c < 16; c += 4) {
        result[c + r] = m_[r] * b.m_[c] + m_[4 + r] * b.m_[c + 1]
          + m_[8 + r] * b.m_[c + 2] + m_[12 + r] * b.m_[c + 3];
      }
    }
    m_ = result;
  }

public:

  /**
   * Translates in the local coordinate basis.
   * @param x Local X offset.
   * @param y Local Y offset.
   * @param z Local Z offset.
   */
  void translate(float x, float y, float z) {
    Transform t;
    t.m_[12] = x;
    t.m_[13] = y;
    t.m_[14] = z;
    multiply(t);
  }

  /**
   * Rotates about one of the three local axes in degrees.
   * @param axis Local X, Y or Z axis index.
   * @param degrees Rotation angle in degrees.
   */
  void rotate(std::size_t axis, float degrees) {
    const auto angle = degrees * radians_per_degree;
    const auto c = std::cos(angle);
    const auto s = std::sin(angle);
    const auto a = (axis + 1) % 3;
    const auto b = (axis + 2) % 3;
    Transform t;
    t.m_[5 * a] = c;
    t.m_[5 * b] = c;
    t.m_[4 * a + b] = s;
    t.m_[4 * b + a] = -s;
    multiply(t);
  }

  /**
   * Rotates about the fold axis in radians.
   * @param axis Direction of the fold axis.
   * @param angle Rotation angle in radians.
   */
  void rotate_about(Vec3 axis, float angle) {
    axis = axis.normalized({0, 0, 1});
    const auto [x, y, z] = axis;
    const auto c = std::cos(angle);
    const auto s = std::sin(angle);
    const auto t = 1.0f - c;
    Transform rotation;
    rotation.m_ = {
      c + x * x * t, x * y * t + z * s, x * z * t - y * s, 0,
      y * x * t - z * s, c + y * y * t, y * z * t + x * s, 0,
      z * x * t + y * s, z * y * t - x * s, c + z * z * t, 0,
      0, 0, 0, 1
    };
    multiply(rotation);
  }

  /**
   * Transforms a direction without translating it.
   * @param v Direction in the source basis.
   * @return Vector expressed in the destination basis.
   */
  Vec3 direction(Vec3 v) const {
    return {m_[0] * v.x + m_[4] * v.y + m_[8] * v.z,
      m_[1] * v.x + m_[5] * v.y + m_[9] * v.z, m_[2] * v.x + m_[6] * v.y + m_[10] * v.z};
  }

  /**
   * Transforms a position, including the origin.
   * @param v Position in the source frame.
   * @return Position in the destination frame.
   */
  Vec3 point(Vec3 v) const {
    return direction(v) + Vec3{m_[12], m_[13], m_[14]};
  }
};

/**
 * Packed design inputs after applying the renderer's numeric defaults.
 */
struct Propeller {
  float radius, rotation, beta34, feather, precone, construction, feather_axis, feather_offset;
  float mode, fold_angle, azimuth, elevation;
  Vec3 fold_origin;
  std::size_t blades;
  bool reverse, use_beta34, cylindrical;
};

/**
 * Radius station and its normalized perimeter and local controls.
 */
struct BladeSection {
  float radius, dx, dy, angle, scale, shift;
  std::size_t divisions;
  bool circle;
  std::vector<Point> perimeter;
  /// Packed section family used to preserve mandatory nodes during lofting.
  std::uint32_t type = 0;
};

/**
 * Decodes propeller stations and transforms each blade row into model coordinates.
 */
struct BladeSampling {

  /**
   * Returns a finite packed number or its default.
   * @param v Number to validate.
   * @param fallback Default for nonfinite input.
   * @return Supplied value if finite, otherwise the fallback.
   */
  static float finite(float v, float fallback) {
    return std::isfinite(v) ? v : fallback;
  }

  /**
   * Rounds a positive subdivision count and saturates it to the counter's range.
   * @param value Requested subdivision count before rounding.
   * @return Positive bounded subdivision count.
   */
  static std::size_t divisions(float value) {
    const auto rounded = std::fmax(std::round(value), 1.0f);
    return rounded >= static_cast<float>(std::numeric_limits<std::size_t>::max())
      ? std::numeric_limits<std::size_t>::max() : static_cast<std::size_t>(rounded);
  }

  /**
   * Reads propeller parameter slots without depending on the UI editor.
   * @param values Packed propeller design slots.
   * @return Decoded propeller settings with numeric defaults.
   */
  static Propeller read_prop(std::span<const float> values) {
    const auto get = [&](std::size_t i, float fallback) { return i < values.size() ? values[i] : fallback; };
    const auto number = [&](std::size_t i, float fallback) { return BladeSampling::finite(get(i, fallback), fallback); };
    const auto radius = get(0, 30) * 0.5f;
    return {radius, number(2, 0), number(3, 20), number(4, 0), number(6, 0), number(7, 0.5f), number(8, 0.5f),
      number(9, 0), number(11, 0), number(13, 0), number(17, 0), number(18, 0),
      {number(15, 0) * radius, number(14, 0.2f) * radius, number(16, 0) * radius},
      BladeSampling::divisions(number(1, 3)), get(10, 0) != 0, get(5, 1) != 0, get(12, 0) != 0};
  }

  /**
   * Linearly interpolates a row's coordinates and control values.
   * @param a Value at the start of the row span.
   * @param b Value at the end of the row span.
   * @param t Fraction along the segment from 0 to 1.
   * @return Linear interpolation between the endpoints.
   */
  static float mix(float a, float b, float t) { return a + (b - a) * t; }

  /**
   * Ensures a closed perimeter using the generator's original tolerance.
   * @param points Mutable section perimeter.
   */
  static void close_perimeter(std::vector<Point>& points) {
    if(std::abs(points.front()[0] - points.back()[0]) > section_epsilon ||
      std::abs(points.front()[1] - points.back()[1]) > section_epsilon) {
      points.push_back(points.front());
    }
  }

  /**
   * Reparameterizes the perimeter to shift its leading-edge sampling.
   * @param points Input blade section perimeter.
   * @param shift Requested leading-edge shift.
   * @return Perimeter reparameterized around the shifted leading edge.
   */
  static std::vector<Point> shift_leading_edge(std::vector<Point> points, float shift) {
    if(points.size() < 3 || std::abs(shift) < 1.0e-5f) {
      return points;
    }
    BladeSampling::close_perimeter(points);
    const auto count = points.size() - 1;
    shift = std::clamp(shift, -1.9f, 1.9f);
    std::vector<float> distances(count + 1);
    for(std::size_t i = 0; i < count; ++i) {
      const auto& a = points[i];
      const auto& b = points[(i + 1) % count];
      const auto dx = b[0] - a[0];
      const auto dz = b[1] - a[1];
      distances[i + 1] = distances[i] + std::sqrt(dx * dx + dz * dz);
    }
    const auto total = distances.back();
    if(total <= vector_epsilon) {
      return points;
    }
    std::vector<Point> result;
    result.reserve(count + 1);
    for(std::size_t i = 0; i < count; ++i) {
      const auto t = 4.0f * static_cast<float>(i) / count;
      const auto previous = t <= 2 ? t * (2.0f + shift) / 2 : (2.0f + shift) + (t - 2.0f) * (2.0f - shift) / 2;
      const auto target = (previous / 4.0f) * total;
      std::size_t j = 0;
      while(j + 2 < distances.size() && distances[j + 1] < target) {
        ++j;
      }
      const auto fraction = std::clamp((target - distances[j]) / std::max(distances[j + 1] - distances[j], vector_epsilon), 0.0f, 1.0f);
      const auto& a = points[j];
      const auto& b = points[(j + 1) % count];
      result.push_back({BladeSampling::mix(a[0], b[0], fraction), BladeSampling::mix(a[1], b[1], fraction)});
    }
    result.push_back(result.front());
    return result;
  }

  /**
   * Reads a blade's packed section and airfoil lists, then gives every perimeter the same point count.
   * @param types Packed profile types in station order.
   * @param controls Packed per-section blade controls.
   * @param shape Packed per-section profile settings.
   * @param files Flattened embedded airfoil points.
   * @param counts Point count for each embedded profile.
   * @param section_count Number of stations or panels described by the supplied arrays.
   * @param chord_divs Requested number of chordwise or perimeter subdivisions.
   * @return Blade stations with compatible normalized perimeters.
   */
  static std::vector<BladeSection> read_blade(std::span<const std::uint32_t> types, std::span<const float> controls,
    std::span<const float> shape, std::span<const float> files, std::span<const std::uint32_t> counts,
    std::size_t section_count, std::uint32_t chord_divs) {
    if(section_count > controls.size() / section_stride || section_count > shape.size() / shape_parameter_stride) {
      return {};
    }
    std::vector<BladeSection> stations;
    stations.reserve(section_count);
    std::size_t cursor = 0;
    float reference = 0;
    std::size_t samples = 4;
    for(std::size_t i = 0; i < section_count; ++i) {
      const auto type = i < types.size() ? types[i] : 0;
      const auto count = i < counts.size() ? counts[i] : 0;
      if(count > (files.size() - cursor) / 2) {
        return {};
      }
      auto points = Sections::read_section_profile(type, chord_divs, shape.subspan(i * shape_parameter_stride, shape_parameter_stride),
        files.subspan(cursor, count * 2));
      cursor += count * 2;
      if(points.size() < 2) {
        return {};
      }
      if(i == 0) {
        reference = Sections::section_area(points);
      }
      auto perimeter = Sections::align_chord(std::move(points), reference);
      BladeSampling::close_perimeter(perimeter);
      samples = std::max(samples, perimeter.size());
      const auto p = controls.subspan(i * section_stride, section_stride);
      if(!MeshDimensions::positive_dimension(p[5])) {
        return {};
      }
      stations.push_back({std::clamp(p[0], 0.0f, 1.0f), BladeSampling::finite(p[2], 0), BladeSampling::finite(p[3], 0), BladeSampling::finite(p[4], 0),
        p[5], BladeSampling::finite(p[6], 0), BladeSampling::divisions(p[1]), type == 1, std::move(perimeter), type});
    }
    if(cursor != files.size()) {
      return {};
    }
    std::stable_sort(stations.begin(), stations.end(), [](const BladeSection& a, const BladeSection& b) {
      return !std::isnan(a.radius) && (std::isnan(b.radius) || a.radius < b.radius);
    });
    for(auto& station : stations) {
      // Keep the established arc-length sampling for smooth blade profiles. The
      // shared structural policy is required only for families whose corners or
      // line/arc junctions are mandatory correspondence nodes.
      const auto policy = Sections::section_node_policy(station.type);
      const auto structural = policy == SectionNodePolicy::structural
        || policy == SectionNodePolicy::symmetric_structural;
      station.perimeter = Sections::resample_section(std::move(station.perimeter), samples,
        structural ? policy : SectionNodePolicy::none);
    }
    return stations;
  }

  /**
   * Samples a blade row with its section transform and thickness distribution.
   * @param a Inboard blade section.
   * @param b Outboard blade section.
   * @param t Fraction along the segment from 0 to 1.
   * @param thickness Thickness scale for the row.
   * @param circular Whether to treat the perimeter as circular.
   * @return Transformed perimeter points at the requested blade station.
   */
  static std::vector<Point> blade_row(const BladeSection& a, const BladeSection& b, float t, float thickness, bool circular) {
    std::vector<Point> row;
    row.reserve(a.perimeter.size());
    for(std::size_t i = 0; i < a.perimeter.size(); ++i) {
      row.push_back({BladeSampling::mix(a.perimeter[i][0], b.perimeter[i][0], t), BladeSampling::mix(a.perimeter[i][1], b.perimeter[i][1], t)});
    }
    if(!circular) {
      const auto [lo, hi] = std::minmax_element(row.begin(), row.end(), [](Point a, Point b) { return a[1] < b[1]; });
      const auto current = std::abs((*hi)[1] - (*lo)[1]);
      const auto factor = current > vector_epsilon ? thickness / current : 1.0f;
      for(auto& point : row) {
        point[1] *= factor;
      }
    }
    const auto dx = BladeSampling::mix(a.dx, b.dx, t);
    const auto dy = BladeSampling::mix(a.dy, b.dy, t);
    const auto theta = BladeSampling::mix(a.angle, b.angle, t) * radians_per_degree;
    const auto scale = std::lerp(a.scale, b.scale, t);
    const auto c = std::cos(theta);
    const auto s = std::sin(theta);
    for(auto& point : row) {
      const auto x = point[0] * scale;
      const auto z = point[1] * scale;
      point = {x * c - z * s + dx, x * s + z * c + dy};
    }
    const auto shift = BladeSampling::mix(a.shift, b.shift, t);
    if(std::abs(shift) > 1.0e-5f) {
      return BladeSampling::shift_leading_edge(std::move(row), shift);
    }
    return row;
  }
};

}  // namespace

/**
 * Builds the blade surfaces and the optional actuator disk.
 * @param types Packed profile types in station order.
 * @param controls Packed per-section blade controls.
 * @param shape Packed per-section profile settings.
 * @param files Flattened embedded airfoil points.
 * @param counts Point count for each supplied profile.
 * @param section_count Number of stations or panels described by the supplied arrays.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @param curve_types Interpolation mode for each propeller design curve.
 * @param curve_counts Number of control points for each design curve.
 * @param curve_points Flattened control coordinates for the design curves.
 * @param parameters Packed propeller design controls.
 * @return Combined indexed propeller mesh.
 */
Mesh Geometry::generate_propeller(std::span<const std::uint32_t> types, std::span<const float> controls, std::span<const float> shape,
  std::span<const float> files, std::span<const std::uint32_t> counts, std::uint32_t section_count, std::uint32_t chord_divs,
  std::span<const std::uint32_t> curve_types, std::span<const std::uint32_t> curve_counts,
  std::span<const float> curve_points, std::span<const float> parameters) {
  if(curve_types.size() < curve_count || curve_counts.size() < curve_count) {
    return {};
  }
  std::vector<DesignCurve> curves;
  curves.reserve(curve_count);
  std::size_t cursor = 0;
  for(std::size_t i = 0; i < curve_count; ++i) {
    const auto count = curve_counts[i];
    if(count > (curve_points.size() - cursor) / 2) {
      return {};
    }
    std::vector<Point> knots;
    knots.reserve(count);
    for(std::size_t j = 0; j < count; ++j) {
      knots.push_back({curve_points[cursor], curve_points[cursor + 1]});
      cursor += 2;
    }
    curves.emplace_back(curve_types[i], std::move(knots));
  }
  if(cursor != curve_points.size()) {
    return {};
  }

  const auto prop = BladeSampling::read_prop(parameters);
  if(!MeshDimensions::positive_dimension(prop.radius)) {
    return {};
  }
  const auto rev = prop.reverse ? -1.0f : 1.0f;
  Mesh result;
  if(prop.mode <= 1.0f) {
    const auto blade = BladeSampling::read_blade(types, controls, shape, files, counts, std::max(section_count, 2u), chord_divs);
    if(blade.size() < 2) {
      return {};
    }
    const auto first = blade.front().radius;
    const auto last = std::max(blade.back().radius, first + vector_epsilon);
    const auto root_chord = curves[0].evaluate(first) * prop.radius;
    const auto root_twist = curves[1].evaluate(first) * radians_per_degree;
    const auto sr = std::sin(root_twist);
    const auto cr = std::cos(root_twist);
    const auto feather = prop.use_beta34 ? (first <= 0.75f ? prop.beta34 - curves[1].evaluate(0.75f) : prop.beta34) : prop.feather;
    Transform pitch;
    pitch.translate(0, 0, root_chord * prop.feather_offset);
    pitch.rotate(1, rev * feather);
    Transform fold_axis;
    fold_axis.rotate(1, prop.azimuth);
    fold_axis.rotate(0, prop.elevation);
    const auto axis = fold_axis.direction({0, 0, 1});
    Transform rigid;
    rigid.rotate(0, -rev * prop.rotation);
    rigid.rotate(2, prop.precone);
    rigid.translate(prop.fold_origin.x, prop.fold_origin.y, prop.fold_origin.z);
    rigid.rotate_about(axis, prop.fold_angle * radians_per_degree);
    rigid.translate(-prop.fold_origin.x, -prop.fold_origin.y, -prop.fold_origin.z);

    std::uint64_t rows = 1;
    for(std::size_t i = 0; i + 1 < blade.size(); ++i) {
      rows += blade[i].divisions;
    }
    const auto columns = blade.front().perimeter.size();
    if(rows > result.positions.max_size() / 3 / columns / prop.blades ||
      rows - 1 > result.indices.max_size() / 6 / (columns - 1) / prop.blades) {
      return {};
    }
    std::vector<Vec3> base;
    base.reserve(rows * columns);
    LoftCreases creases;
    for(std::size_t i = 0; i + 1 < blade.size(); ++i) {
      const auto& a = blade[i];
      const auto& b = blade[i + 1];
      const auto from = Sections::section_corners(a.type, a.perimeter);
      const auto to = Sections::section_corners(b.type, b.perimeter);
      for(std::size_t step = i == 0 ? 0 : 1; step <= a.divisions; ++step) {
        const auto t = static_cast<float>(step) / a.divisions;
        const auto r = std::clamp(BladeSampling::mix(a.radius, b.radius, t), first, last);
        const auto chord = curves[0].evaluate(r) * prop.radius;
        const auto twist = curves[1].evaluate(r);
        const auto rake = curves[2].evaluate(r) * prop.radius;
        const auto skew = curves[3].evaluate(r) * prop.radius;
        const auto sweep = curves[4].evaluate(r);
        const auto axial = curves[5].evaluate(r) * prop.radius;
        const auto tangential = curves[6].evaluate(r) * prop.radius;
        const auto z_rotate = std::atan(-curves[2].evaluate(r, true) - curves[5].evaluate(r, true)) * (180.0f / std::numbers::pi_v<float>);
        const auto thickness = std::max(curves[7].evaluate(r), 0.0f);
        const auto circular = (a.circle && b.circle) || (a.circle && step == 0) || (b.circle && step == a.divisions);

        const auto xb = root_chord * (0.5f - prop.feather_axis);
        const auto xc = -root_chord * (0.5f - prop.construction);
        Transform position;
        position.translate(xb * sr, 0, rev * xb * cr);
        position.rotate(0, rev * sweep);
        position.translate(0, r * prop.radius, 0);
        position.translate(xc * sr, 0, rev * xc * cr);
        position.translate(axial, 0, rev * tangential);
        position.rotate(1, rev * twist);
        position.translate(rake, 0, rev * skew);
        position.rotate(2, z_rotate);
        position.translate(0, 0, rev * chord * (0.5f - prop.construction));
        const auto perimeter = BladeSampling::blade_row(a, b, t, thickness, circular);
        const auto start = static_cast<std::uint32_t>(base.size());
        if(std::abs(BladeSampling::mix(a.shift, b.shift, t)) > 1.0e-5f) {
          // A leading-edge shift resamples the row, changing its corner indices.
          creases.add_row(start, Sections::section_corners(t == 1 ? b.type : a.type, perimeter));
        } else {
          creases.add_row(start, from, to, t);
        }
        for(const auto& [x, z] : perimeter) {
          auto v = position.point({z * chord, 0, (prop.reverse ? 1.0f - x : x) * chord - 0.5f * chord});
          if(prop.cylindrical) {
            const auto radial = std::sqrt(v.y * v.y + v.z * v.z);
            if(radial > 0) {
              const auto factor = (r * prop.radius) / radial;
              v.y *= factor;
              v.z *= factor;
            }
          }
          base.push_back(pitch.point(v));
        }
      }
    }
    result.positions.reserve(base.size() * prop.blades * 3);
    result.indices.reserve((rows - 1) * (columns - 1) * 6 * prop.blades);
    for(std::size_t blade_index = 0; blade_index < prop.blades; ++blade_index) {
      Transform azimuth;
      azimuth.rotate(0, -rev * (360.0f * static_cast<float>(blade_index) / prop.blades));
      const auto offset = static_cast<std::uint32_t>(result.positions.size() / 3);
      for(const auto point : base) {
        const auto v = azimuth.point(rigid.point(point));
        Geometry::append(result.positions, {v.x, v.y, v.z});
      }
      for(std::uint32_t row = 1; row < rows; ++row) {
        for(std::uint32_t i = 0; i + 1 < columns; ++i) {
          const auto a = offset + (row - 1) * static_cast<std::uint32_t>(columns) + i;
          const auto b = a + static_cast<std::uint32_t>(columns);
          if(prop.reverse) {
            Geometry::append(result.indices, {a, b + 1, b, a, a + 1, b + 1});
          } else {
            Geometry::append(result.indices, {a, b, b + 1, a, b + 1, a + 1});
          }
        }
      }
    }
    result.loft_vertex_count = static_cast<std::uint32_t>(result.positions.size() / 3);
    creases.split(result, static_cast<std::uint32_t>(columns), prop.blades);
  }
  if(prop.mode >= 1.0f) {
    const auto disk = Geometry::generate_disk_mesh(prop.radius * 2.0f);
    const auto offset = static_cast<std::uint32_t>(result.positions.size() / 3);
    result.positions.insert(result.positions.end(), disk.positions.begin(), disk.positions.end());
    for(const auto index : disk.indices) {
      result.indices.push_back(offset + index);
    }
  }
  return result;
}

}  // namespace webvsp
