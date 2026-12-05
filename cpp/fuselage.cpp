/**
 * @file Fuselage loft, per-station skinning controls, and diagnostic guide curves.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "sections.h"
#include "geometry-math.h"

#include <algorithm>
#include <cmath>

namespace webvsp {
namespace {

constexpr float ep = vector_epsilon;
constexpr auto pi = std::numbers::pi_v<float>;
constexpr Vec3 axial{1, 0, 0};
constexpr std::array<Vec3, 4> side_rays{{{0, 0, 1}, {0, 1, 0}, {0, 0, -1}, {0, -1, 0}}};

/**
 * Four periodic cardinal inputs and their spline second derivatives.
 */
class PeriodicSpline {
  std::array<float, 4> values_{};
  std::array<float, 4> second_{};

public:
  /**
   * Solves the four-knot periodic spline by eliminating the augmented matrix.
   * @param values Four cardinal values in top, right, bottom, left order.
   */
  void set(std::array<float, 4> values) {
    values_ = values;
    std::array<std::array<float, 5>, 4> matrix{{
      {4, 1, 0, 1, 0}, {1, 4, 1, 0, 0}, {0, 1, 4, 1, 0}, {1, 0, 1, 4, 0}
    }};
    for(std::size_t i = 0; i < 4; ++i) {
      matrix[i][4] = 6.0f * (values[(i + 1) % 4] - 2.0f * values[i] + values[(i + 3) % 4]);
    }
    for(std::size_t i = 0; i < 4; ++i) {
      const auto inverse = 1.0f / matrix[i][i];
      for(std::size_t col = i; col < 5; ++col) {
        matrix[i][col] *= inverse;
      }
      for(std::size_t row = 0; row < 4; ++row) {
        if(row == i || std::abs(matrix[row][i]) < ep) {
          continue;
        }
        const auto factor = matrix[row][i];
        for(std::size_t col = i; col < 5; ++col) {
          matrix[row][col] -= factor * matrix[i][col];
        }
      }
    }
    for(std::size_t i = 0; i < 4; ++i) {
      second_[i] = matrix[i][4];
    }
  }

  /**
   * Evaluates a value in the periodic domain [0, 4].
   * @param u Parameter in cardinal intervals with period four.
   * @return The interpolated value on the wrapped periodic spline.
   */
  float evaluate(float u) const {
    if(!std::isfinite(u)) {
      return values_[0];
    }
    u = std::fmod(u, 4.0f);
    if(u < 0) {
      u += 4.0f;
    }
    if(u >= 4.0f) {
      u -= 4.0f;
    }
    const auto i = static_cast<std::size_t>(u);
    const auto next = (i + 1) % 4;
    const auto t = u - i;
    const auto q = 1.0f - t;
    const auto m0 = second_[i];
    const auto m1 = second_[next];
    return m0 * q * q * q / 6.0f + m1 * t * t * t / 6.0f
      + (values_[i] - m0 / 6.0f) * q + (values_[next] - m1 / 6.0f) * t;
  }
};

/**
 * A sampled station with its radial frame and longitudinal scale.
 */
struct Station {
  float x, width, height, y, z;
  std::uint32_t type;
  ProfileParams shape;
  std::vector<Vec3> points, radial, tangent;
  std::vector<float> u;
  std::array<SectionSample, 4> cardinals{};
  float scale = 1;

  /**
   * Checks whether a station is a collapsed nose or tail.
   * @return True when both section dimensions collapse to the pole.
   */
  bool collapsed() const { return type == 0 || (std::abs(width) < ep && std::abs(height) < ep); }
};

/**
 * Requested first and second derivatives of one station side.
 */
struct SkinControls {
  bool active = false;
  bool curvature = false;
  std::array<PeriodicSpline, 4> spline;
};

/**
 * End derivatives for all points of one longitudinal segment.
 */
struct SpanSkin {
  std::vector<Vec3> d0, d1, a0, a1;
  bool quintic = false;
};

/**
 * Returns the distance between stations, accounting for their largest radius change.
 * @param a Upstream station.
 * @param b Downstream station.
 * @return Positive scale used for longitudinal skin derivatives.
 */
float span_scale(const Station& a, const Station& b) {
  const auto x = b.x - a.x;
  const auto y = b.y - a.y;
  const auto z = b.z - a.z;
  const auto r = 0.5f * (b.height - a.height);
  const auto w = 0.5f * (b.width - a.width);
  return std::sqrt(x * x + y * y + z * z + std::max(r * r, w * w));
}

/**
 * Extracts the cyclic angle, slew, strength and curvature controls for one longitudinal direction.
 * @param station Zero-based station index.
 * @param direction Index for the incoming or outgoing direction of the station.
 * @param values Packed skinning values.
 * @param flags Packed control-enable flags.
 * @return Skin constraints for the requested station and direction.
 */
SkinControls read_skin(std::size_t station, std::size_t direction, std::span<const float> values,
  std::span<const std::uint32_t> flags) {
  SkinControls result;
  std::array<std::array<float, 4>, 4> controls{};
  for(std::size_t side = 0; side < 4; ++side) {
    const auto offset = station * 32 + side * 8 + direction * 4;
    if(offset + 3 < values.size()) {
      std::copy_n(values.begin() + offset, 4, controls[side].begin());
    }
    const auto flag = station * 8 + side * 2 + direction;
    const auto mask = flag < flags.size() ? flags[flag] : 0;
    result.active = result.active || (mask & 3) != 0;
    result.curvature = result.curvature || (mask & 2) != 0;
  }
  for(std::size_t component = 0; component < 4; ++component) {
    const auto sign = component == 1 ? -1.0f : 1.0f;
    result.spline[component].set({controls[1][component], sign * controls[2][component],
      sign * controls[3][component], controls[0][component]});
  }
  return result;
}

/**
 * Converts skinning values into a tangent and curvature vector at a perimeter sample.
 * @param station Station whose local frame is used.
 * @param point Index of the perimeter sample.
 * @param controls Decoded skinning settings for the sample.
 * @return Tangent and second-derivative vectors in model coordinates.
 */
std::array<Vec3, 2> derivatives(const Station& station, std::size_t point, const SkinControls& controls) {
  const auto u = station.u[point];
  const auto theta = -controls.spline[0].evaluate(u) * radians_per_degree;
  const auto phi = -controls.spline[1].evaluate(u) * radians_per_degree;
  const auto strength = controls.spline[2].evaluate(u) * station.scale;
  const auto curve = controls.spline[3].evaluate(u) * station.scale;
  const auto radial = station.radial[point];
  const auto tangent = station.tangent[point];
  return {rotate_vector(rotate_vector(axial, tangent, theta), radial, phi) * strength,
    rotate_vector(rotate_vector(radial, tangent, theta), radial, phi) * curve};
}

/**
 * Interpolates skin vectors at a continuous sample between perimeter vertices.
 * @param data Perimeter vectors in sample order.
 * @param point Segment index and interpolation fraction.
 * @return Interpolated vector, clamped to the last sample at the perimeter endpoint.
 */
Vec3 sample(std::span<const Vec3> data, SectionSample point) {
  const auto i = std::min(point.index, data.size() - 1);
  const auto next = std::min(i + 1, data.size() - 1);
  return point.t <= 0 || i == next ? data[i] : data[i] * (1.0f - point.t) + data[next] * point.t;
}

/**
 * Evaluates Hermite interpolation from position, tangent and optional curvature endpoint data.
 * @param p0 Upstream perimeter point.
 * @param p1 Downstream perimeter point.
 * @param d0 Upstream tangent.
 * @param d1 Downstream tangent.
 * @param a0 Upstream second derivative.
 * @param a1 Downstream second derivative.
 * @param t Fraction along the segment from 0 to 1.
 * @param quintic Whether to apply both second-derivative constraints.
 * @return Point along the span at the requested parameter.
 */
Vec3 hermite(Vec3 p0, Vec3 p1, Vec3 d0, Vec3 d1, Vec3 a0, Vec3 a1, float t, bool quintic) {
  const auto t2 = t * t;
  const auto t3 = t2 * t;
  if(!quintic) {
    return p0 * (2.0f * t3 - 3.0f * t2 + 1.0f) + d0 * (t3 - 2.0f * t2 + t)
      + p1 * (-2.0f * t3 + 3.0f * t2) + d1 * (t3 - t2);
  }
  const auto t4 = t3 * t;
  const auto t5 = t4 * t;
  return p0 * (1.0f - 10.0f * t3 + 15.0f * t4 - 6.0f * t5) + d0 * (t - 6.0f * t3 + 8.0f * t4 - 3.0f * t5)
    + a0 * (0.5f * t2 - 1.5f * t3 + 1.5f * t4 - 0.5f * t5) + p1 * (10.0f * t3 - 15.0f * t4 + 6.0f * t5)
    + d1 * (-4.0f * t3 + 7.0f * t4 - 3.0f * t5) + a1 * (0.5f * t3 - t4 + 0.5f * t5);
}

/**
 * Converts derivative vectors back to the angle, slew, strength and curvature shown in the editor.
 * @param defaults Output buffer for reported control values.
 * @param tangent Longitudinal derivative at the perimeter sample.
 * @param accel Second longitudinal derivative.
 * @param radial Local radial direction.
 * @param up Local up direction.
 * @param scale Longitudinal scale for comparing derivatives.
 * @param flip Whether to report the mirrored derivative sign.
 */
void report_controls(std::vector<float>& defaults, Vec3 tangent, Vec3 accel, Vec3 radial, Vec3 up, float scale, bool flip) {
  constexpr auto degrees = 180.0f / pi;
  const auto theta = pi * 0.5f - signed_angle(tangent, radial, up);
  const auto phi = signed_angle(up, tangent, radial) - pi * 0.5f;
  const auto normal = rotate_vector(rotate_vector(radial, up, theta), radial, phi);
  const auto dot = accel.dot(normal);
  const auto sign = std::abs(dot) < ep ? 0.0f : std::copysign(1.0f, dot);
  const auto inverse = scale > 0 ? 1.0f / scale : 1.0f;
  append(defaults, {theta * degrees, (flip ? -phi : phi) * degrees, tangent.length() * inverse,
    -(accel.length() * sign) * inverse});
}

}  // namespace

/**
 * Lofts station profiles using the specified subdivision and skinning constraints.
 * @param types Packed profile types in station order.
 * @param shape Packed per-section profile settings.
 * @param file_points Flattened embedded planar profile coordinates.
 * @param file_counts Number of embedded profile points for each station.
 * @param section_count Number of stations or panels described by the supplied arrays.
 * @param chord_divs Requested number of chordwise or perimeter subdivisions.
 * @param dimensions Packed station placement and dimensions.
 * @param subdivision Longitudinal subdivision count for each span.
 * @param values Packed station skinning values.
 * @param flags Packed station skinning flags and continuity orders.
 * @return Indexed fuselage mesh, default skinning values and guide curves.
 */
FuselageMesh generate_fuselage(std::span<const std::uint32_t> types, std::span<const float> shape,
  std::span<const float> file_points, std::span<const std::uint32_t> file_counts,
  std::uint32_t section_count, std::uint32_t chord_divs, std::span<const float> dimensions,
  std::span<const std::uint32_t> subdivision, std::span<const float> values, std::span<const std::uint32_t> flags) {
  constexpr std::size_t dimension_stride = 5;
  section_count = std::max(section_count, 2u);
  if(section_count > dimensions.size() / dimension_stride) {
    return {};
  }
  const auto segments = section_count - 1;
  std::vector<Station> stations;
  std::vector<std::vector<Point>> profiles;
  stations.reserve(section_count);
  profiles.reserve(section_count);
  std::size_t cursor = 0;
  float reference = 0;
  for(std::size_t i = 0; i < section_count; ++i) {
    const auto type = i < types.size() ? types[i] : 0;
    const auto count = i < file_counts.size() ? file_counts[i] : 0;
    if(count > (file_points.size() - cursor) / 2) {
      return {};
    }
    const auto params = i < shape.size() / shape_parameter_stride
      ? shape.subspan(i * shape_parameter_stride, shape_parameter_stride) : std::span<const float>{};
    auto profile = read_section_profile(type, chord_divs, params, file_points.subspan(cursor, count * 2));
    cursor += count * 2;
    if(profile.size() < 2) {
      return {};
    }
    if(reference == 0) {
      const auto area = section_area(profile);
      reference = std::abs(area) > ep ? area : 0;
    }
    profiles.push_back(std::move(profile));
    const auto p = dimensions.subspan(i * dimension_stride, dimension_stride);
    stations.push_back({p[0], p[1], p[2], p[3], p[4], type, read_profile_params(params)});
  }
  if(cursor != file_points.size()) {
    return {};
  }
  std::size_t columns = 4;
  const auto close = [](std::vector<Point>& points) {
    if(std::abs(points.front()[0] - points.back()[0]) > ep || std::abs(points.front()[1] - points.back()[1]) > ep) {
      points.push_back(points.front());
    }
  };
  for(auto& profile : profiles) {
    profile = align_anisotropic(std::move(profile), reference);
    close(profile);
    columns = std::max(columns, profile.size());
  }
  for(std::size_t i = 0; i < section_count; ++i) {
    auto& station = stations[i];
    auto scaled = resample_section(std::move(profiles[i]), columns);
    const auto width = std::abs(station.width) > ep ? station.width : 0;
    for(auto& [y, z] : scaled) {
      y = (y - 0.5f) * width + station.y;
      z = z * station.height + station.z;
    }
    close(scaled);
    station.cardinals = section_cardinals(scaled, {station.y, station.z}, station.type,
      station.width, station.height, station.shape);
    auto scale = i > 0 ? span_scale(stations[i - 1], station) : span_scale(station, stations[i + 1]);
    if(i > 0 && i + 1 < section_count) {
      scale = std::min(scale, span_scale(station, stations[i + 1]));
    }
    station.scale = std::max(scale, 1.0e-4f);

    for(std::size_t j = 0; j < scaled.size(); ++j) {
      const auto [y, z] = scaled[j];
      const auto dy = y - station.y;
      const auto dz = z - station.z;
      float u = 0;
      if(!(std::abs(dy) < ep && std::abs(dz) < ep)) {
        u = (-std::atan2(dz, dy) / (2.0f * pi)) * 4.0f;
        if(u < 0) {
          u += 4.0f;
        }
        if(j + 1 == scaled.size()) {
          u = 4.0f;
        }
      }
      const auto radial = Vec3{0, dy, dz}.normalized({0, 1, 0});
      station.points.push_back({station.x, y, z});
      station.radial.push_back(radial);
      station.tangent.push_back(radial.cross(axial).normalized({0, 0, 1}));
      station.u.push_back(u);
    }
  }
  for(std::size_t i = 0; i < section_count; ++i) {
    auto& station = stations[i];
    if(!station.collapsed()) {
      continue;
    }
    for(std::size_t offset = 1; offset < section_count; ++offset) {
      const auto previous = i >= offset && !stations[i - offset].collapsed();
      if(previous || (i + offset < section_count && !stations[i + offset].collapsed())) {
        const auto& nearest = stations[previous ? i - offset : i + offset];
        station.u = nearest.u;
        station.radial = nearest.radial;
        station.tangent = nearest.tangent;
        station.cardinals = nearest.cardinals;
        break;
      }
    }
  }

  const auto default_slope = [&](std::size_t station, std::size_t point) {
    const auto previous = station > 0 ? station - 1 : station;
    const auto next = std::min<std::size_t>(station + 1, section_count - 1);
    return (stations[next].points[point] - stations[previous].points[point]) * (next - previous == 2 ? 0.5f : 1.0f);
  };
  std::vector<SpanSkin> skins;
  skins.reserve(segments);
  std::vector<std::uint32_t> divs;
  divs.reserve(segments);
  std::uint64_t rows = 1;
  for(std::size_t i = 0; i < segments; ++i) {
    const auto n = i < subdivision.size() ? std::max(subdivision[i], 1u) : 1u;
    rows += n;
    divs.push_back(n);
  }
  FuselageMesh mesh;
  if(rows > mesh.positions.max_size() / 3 / columns || rows > mesh.guides.max_size() / 12
    || rows - 1 > mesh.indices.max_size() / 6 / (columns - 1)) {
    return mesh;
  }
  for(std::size_t i = 0; i < segments; ++i) {
    const auto left = read_skin(i, i == 0 ? 0 : 1, values, flags);
    const auto right = read_skin(i + 1, 0, values, flags);
    SpanSkin skin;
    skin.quintic = left.curvature || right.curvature;
    for(std::size_t j = 0; j < columns; ++j) {
      const auto d0 = derivatives(stations[i], j, left);
      const auto d1 = derivatives(stations[i + 1], j, right);
      const auto before = left.active ? d0[0] : default_slope(i, j);
      const auto after = right.active ? d1[0] : default_slope(i + 1, j);
      const auto delta = stations[i + 1].points[j] - stations[i].points[j];
      skin.d0.push_back(before);
      skin.d1.push_back(after);
      skin.a0.push_back(skin.quintic ? (left.curvature ? d0[1] : Vec3{}) : delta * 6.0f - before * 4.0f - after * 2.0f);
      skin.a1.push_back(skin.quintic ? (right.curvature ? d1[1] : Vec3{}) : delta * -6.0f + before * 2.0f + after * 4.0f);
    }
    skins.push_back(std::move(skin));
  }

  mesh.positions.reserve(rows * columns * 3);
  mesh.guides.resize(rows * 12);
  std::size_t row = 0;
  for(std::size_t i = 0; i < segments; ++i) {
    const auto& before = stations[i];
    const auto& after = stations[i + 1];
    const auto& skin = skins[i];
    for(std::uint32_t j = i == 0 ? 0 : 1; j <= divs[i]; ++j, ++row) {
      const auto t = static_cast<float>(j) / divs[i];
      for(std::size_t k = 0; k < columns; ++k) {
        const auto p = hermite(before.points[k], after.points[k], skin.d0[k], skin.d1[k], skin.a0[k], skin.a1[k], t, skin.quintic);
        append(mesh.positions, {p.x, p.y, p.z});
      }
      for(std::size_t k = 0; k < 4; ++k) {
        const auto a = before.cardinals[k];
        const auto b = after.cardinals[k];
        const auto p = hermite(sample(before.points, a), sample(after.points, b), sample(skin.d0, a), sample(skin.d1, b),
          sample(skin.a0, a), sample(skin.a1, b), t, skin.quintic);
        const auto index = (k * rows + row) * 3;
        mesh.guides[index] = p.x;
        mesh.guides[index + 1] = p.y;
        mesh.guides[index + 2] = p.z;
      }
    }
  }
  mesh.defaults.reserve(section_count * 32);
  for(std::size_t i = 0; i < section_count; ++i) {
    const auto& station = stations[i];
    const auto& left = skins[i > 0 ? i - 1 : 0];
    const auto& right = skins[i < segments ? i : segments - 1];
    for(std::size_t side = 0; side < 4; ++side) {
      const auto point = station.cardinals[side];
      const auto radial = sample(station.radial, point).normalized(side_rays[side]);
      const auto up = sample(station.tangent, point).normalized({0, 0, 1});
      report_controls(mesh.defaults, sample(i > 0 ? left.d1 : left.d0, point), sample(i > 0 ? left.a1 : left.a0, point),
        radial, up, station.scale, side >= 2);
      report_controls(mesh.defaults, sample(i < segments ? right.d0 : right.d1, point), sample(i < segments ? right.a0 : right.a1, point),
        radial, up, station.scale, side >= 2);
    }
  }
  mesh.indices.reserve((rows - 1) * (columns - 1) * 6);
  const auto count = static_cast<std::uint32_t>(columns);
  for(std::uint32_t i = 1; i < rows; ++i) {
    for(std::uint32_t j = 0; j + 1 < count; ++j) {
      const auto a = (i - 1) * count + j;
      const auto b = a + count;
      append(mesh.indices, {a, b, b + 1, a, b + 1, a + 1});
    }
  }
  return mesh;
}

}  // namespace webvsp
