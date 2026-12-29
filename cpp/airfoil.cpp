/**
 * @file NACA and CST airfoils and imported airfoil point sequences.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "profile.h"

#include <algorithm>
#include <cmath>
#include <complex>
#include <numbers>

namespace webvsp {
namespace {

constexpr auto pi = std::numbers::pi_v<float>;

/**
 * Evaluates the fore and aft polynomials of the NACA 16-series thickness.
 */
class NACA_SIXTEEN_THICKNESS {
  static constexpr float reference = 0.2f;
  static constexpr float loc = 0.5f;
  static constexpr float loc2 = loc * loc;
  static constexpr float loc3 = loc2 * loc;
  float scale;
  float a0, a1, a2, a3, d0, d1, d2, d3;

public:

  /**
   * Fits the coefficients at the maximum thickness and trailing edge.
   * @param thickness Maximum thickness-to-chord ratio.
   * @param sharp Whether to close the trailing edge.
   */
  NACA_SIXTEEN_THICKNESS(float thickness, bool sharp)
    : scale(std::max(0.0f, thickness) / reference) {
    const auto sqrt_loc = std::sqrt(loc);
    const auto radius = (1.1019f / 36.0f) * reference * reference * 4.0f * 4.0f;
    d0 = sharp ? 0.0f : 0.01f * reference;
    d1 = (0.244364095382286f - 0.677199764201376f * loc + 1.609809719636767f * loc2)
      / (1.0f - 0.672612098884539f * loc);
    d3 = (reference + d1 * loc - d1 - 2.0f * d0) / (loc3 - 3.0f * loc2 + 3.0f * loc - 1.0f);
    d2 = (3.0f * reference + 4.0f * d1 * loc - 4.0f * d1 - 6.0f * d0) / (2.0f * loc2 - 4.0f * loc + 2.0f);
    a0 = std::sqrt(2.0f * radius);
    const auto ypp = -(3.0f * reference + 2.0f * d1 * loc - 2.0f * d1 - 6.0f * d0) / (loc2 - 2.0f * loc + 1.0f);
    a3 = (4.0f * reference + 4.0f * ypp * loc2 - 3.0f * a0 * sqrt_loc) / (8.0f * loc3);
    a2 = -(sqrt_loc * reference + 4.0f * a3 * sqrt_loc * loc3 - a0 * loc) / (2.0f * sqrt_loc * loc2);
    a1 = (reference - 2.0f * a3 * loc3 - 2.0f * a2 * loc2 - 2.0f * a0 * sqrt_loc) / (2.0f * loc);
  }

  /**
   * Returns the scaled half thickness at chord position x.
   * @param x Normalized chord station.
   * @return Scaled half-thickness at the chord station.
   */
  float operator()(float x) const {
    if(x < loc) {
      const auto xx = x * x;
      return scale * (a0 * std::sqrt(x) + a1 * x + a2 * xx + a3 * (xx * x));
    }
    const auto q = 1.0f - x;
    const auto qq = q * q;
    return scale * (d0 + d1 * q + d2 * qq + d3 * (qq * q));
  }
};

/**
 * Samples section coordinates from thickness, camber and conformal mapping definitions.
 */
struct AirfoilSampling {

  /**
   * Converts ideal lift to the camber used by the existing five- and six-series models.
   * @param lift Ideal section lift coefficient.
   * @param position Chord fraction of the specified camber position.
   * @return Normalized camber inferred from the ideal lift coefficient.
   */
  static float camber_for_lift(float lift, float position) {
    if(position < 0.1f || position > 0.9f) {
      return 0;
    }
    const auto p2 = position * position;
    const auto p3 = p2 * position;
    const auto p4 = p2 * p2;
    const auto angle = std::acos(std::clamp(2.0f * position - 1.0f, -1.0f, 1.0f));
    const auto root = std::sqrt(std::max(4.0f * position - 4.0f * p2, 0.0f));
    const auto numerator = -((1.0f - 2.0f * position) * std::sin(2.0f * angle)
      + (2.0f - 4.0f * position) * angle + root * (16.0f * p2 - 16.0f * position + 4.0f)
      - 2.0f * pi * p2 + 4.0f * pi * position - 2.0f * pi);
    const auto denominator = 2.0f * p4 - 4.0f * p3 + 2.0f * p2;
    if(std::abs(denominator) < 1.0e-6f) {
      return 0;
    }
    const auto lift_for_unit_camber = numerator / denominator;
    return std::abs(lift_for_unit_camber) < 1.0e-6f ? 0 : lift / lift_for_unit_camber;
  }

  /**
   * Returns the standard NACA normal section thickness.
   * @param x Normalized chord station.
   * @param thickness Maximum thickness-to-chord ratio.
   * @param sharp Whether the trailing edge closes to zero thickness.
   * @return Half-thickness at the supplied chord station.
   */
  static float standard_thickness(float x, float thickness, bool sharp) {
    const auto trailing = sharp ? -0.1036f : -0.1015f;
    return 5.0f * thickness * (0.2969f * std::sqrt(x) - 0.1260f * x
      - 0.3516f * x * x + 0.2843f * x * x * x + trailing * x * x * x * x);
  }

  /**
   * Returns modified NACA thickness after remapping the maximum thickness location.
   * @param x Normalized chord station.
   * @param params Section thickness, location and leading-edge settings.
   * @return Modified half-thickness at the supplied chord station.
   */
  static float modified_thickness(float x, const ProfileParams& params) {
    const auto location = std::clamp(params.thickness_loc, 0.05f, 0.95f);
    if(std::abs(location - 0.3f) >= 1.0e-6f) {
      x = x <= location ? (x / location) * 0.3f : 1.0f - (1.0f - x) * ((1.0f - 0.3f) / (1.0f - location));
    }
    const auto a0 = 0.2969f * std::max(params.le_radius_index / 6.0f, 0.0f);
    const auto a4 = (params.sharp ? 0.0f : 0.002f) - (a0 - 0.1260f - 0.3516f + 0.2843f);
    return 5.0f * std::max(params.thickness, 0.0f) * (a0 * std::sqrt(x) - 0.1260f * x
      - 0.3516f * x * x + 0.2843f * x * x * x + a4 * x * x * x * x);
  }

  /**
   * Returns the NACA camber position and chordwise derivative.
   * @param x Normalized chord station.
   * @param m Maximum camber-to-chord ratio.
   * @param p Chord fraction at maximum camber.
   * @return Camber ordinate and slope at the station.
   */
  static Point four_digit_camber(float x, float m, float p) {
    if(m <= 0 || p <= 0 || p >= 1) {
      return {0, 0};
    }
    if(x < p) {
      return {m / (p * p) * (2.0f * p * x - x * x), 2.0f * m / (p * p) * (p - x)};
    }
    const auto q = 1.0f - p;
    return {m / (q * q) * ((1.0f - 2.0f * p) + 2.0f * p * x - x * x), 2.0f * m / (q * q) * (p - x)};
  }

  /**
   * Returns the 16-series logarithmic camber line and its derivative.
   * @param x Normalized chord station.
   * @param lift Ideal section lift coefficient.
   * @return Camber ordinate and slope at the station.
   */
  static Point sixteen_series_camber(float x, float lift) {
    if(lift == 0) {
      return {0, 0};
    }
    const auto k = lift / (4.0f * pi);
    const auto s = std::clamp(x, 1.0e-6f, 1.0f - 1.0e-6f);
    const auto q = 1.0f - s;
    return {x <= 0 || x >= 1 ? 0 : -k * (q * std::log(q) + s * std::log(s)), k * (std::log(q) - std::log(s))};
  }

  /**
   * Combines a thickness distribution and a mean camber line into perimeter points.
   * @tparam Thickness Callable supplying the thickness at a chord station.
   * @tparam Camber Callable supplying the mean-line ordinate and slope.
   * @param divisions Requested subdivision count.
   * @param thickness Callable for the normalized half-thickness.
   * @param camber Callable for the mean-line ordinate and slope.
   * @return Ordered perimeter points from the upper trailing edge to the lower trailing edge.
   */
  template<class Thickness, class Camber>
  static std::vector<Point> sample_airfoil(std::size_t divisions, Thickness thickness, Camber camber) {
    std::vector<Point> section(divisions * 2 + 1);
    for(std::size_t i = 0; i <= divisions; ++i) {
      const auto beta = pi * static_cast<float>(i) / divisions;
      const auto x = 0.5f * (1.0f - std::cos(beta));
      const auto half = thickness(x);
      const auto [y, slope] = camber(x);
      const auto theta = std::atan(slope);
      const auto dx = half * std::sin(theta);
      const auto dz = half * std::cos(theta);
      section[divisions - i] = {x - dx, y + dz};
      if(i > 0) {
        section[divisions + i] = {x + dx, y - dz};
      }
    }
    // A blunt trailing edge has two distinct endpoints. Close it with the
    // physical trailing-edge segment so every airfoil remains a closed section
    // and the shared node resampler can retain its extrema and landmarks.
    if(std::abs(section.front()[0] - section.back()[0]) > 1.0e-6f
      || std::abs(section.front()[1] - section.back()[1]) > 1.0e-6f) {
      section.push_back(section.front());
    }
    return section;
  }

  /**
   * Samples the default symmetric CST profile used when no explicit points were supplied.
   * @param divisions Requested subdivision count.
   * @return Ordered perimeter of the default symmetric CST section.
   */
  static std::vector<Point> sample_cst(std::size_t divisions) {
    constexpr std::array<float, 8> coefficients{0.17098759f, 0.1572869f, 0.16231166f, 0.14362319f,
      0.14921846f, 0.1372184f, 0.14072063f, 0.14110477f};
    const auto count = std::max<std::size_t>(divisions, 8);
    return AirfoilSampling::sample_airfoil(count, [&](float x) {
      float shape = 0;
      float binomial = 1;
      const auto q = 1.0f - x;
      for(std::size_t i = 0; i < coefficients.size(); ++i) {
        shape += coefficients[i] * (binomial * std::pow(x, static_cast<float>(i)) * std::pow(q, static_cast<float>(7 - i)));
        binomial *= static_cast<float>(7 - i) / (i + 1);
      }
      return x <= 0 || x >= 1 ? 0 : std::sqrt(x) * q * shape;
    }, [](float) { return Point{0, 0}; });
  }

  /**
   * Samples the von Karman-Trefftz conformal mapping and normalizes to the leading edge.
   * @param divisions Requested subdivision count.
   * @param params Parameters of the selected profile family.
   * @return Normalized conformal-mapping perimeter.
   */
  static std::vector<Point> sample_vkt(std::size_t divisions, const ProfileParams& params) {
    constexpr float ell = 0.25f;
    const auto e = 1.0f + params.vkt_epsilon;
    const auto a = ell * std::sqrt(e * e + params.vkt_kappa * params.vkt_kappa);
    const auto count = std::max<std::size_t>(101, divisions * 2 + 1);
    if(std::abs(a) < 1.0e-6f) {
      return std::vector<Point>(count);
    }
    const auto beta = std::asin(ell * params.vkt_kappa / a);
    const auto n = 2.0f - (params.vkt_tau * (pi / 180.0f)) / pi;
    const auto mu = std::complex<float>(-ell * params.vkt_epsilon, ell * params.vkt_kappa);
    const auto power = [n](std::complex<float> point) {
      return std::polar(std::pow(std::abs(point), n), std::arg(point) * n);
    };
    std::vector<Point> profile;
    profile.reserve(count);
    std::size_t leading = 0;
    float farthest = -1;
    for(std::size_t i = 0; i + 1 < count; ++i) {
      const auto theta = 2.0f * pi * (1.0f - static_cast<float>(i) / (count - 1));
      const auto zeta = std::polar(a, theta - beta) + mu;
      const auto transform = power(zeta - ell) / power(zeta + ell);
      const auto point = (n * ell) * (1.0f + transform) / (1.0f - transform);
      profile.push_back({point.real(), point.imag()});
      const auto dx = point.real() - profile.front()[0];
      const auto dz = point.imag() - profile.front()[1];
      const auto distance = std::sqrt(dx * dx + dz * dz);
      if(distance > farthest) {
        farthest = distance;
        leading = i;
      }
    }
    profile.push_back(profile.front());
    const auto origin = profile[leading][0];
    const auto scale = std::max(std::abs(profile.front()[0] - origin), 1.0e-6f);
    for(auto& [x, z] : profile) {
      x = (x - origin) / scale;
      z /= scale;
    }
    return profile;
  }
};

}  // namespace

/**
 * Samples the NACA four-digit section from trailing edge to trailing edge.
 * @param divisions Requested subdivision count.
 * @param thickness Thickness-to-chord ratio.
 * @param camber Maximum camber-to-chord ratio.
 * @param camber_loc Chord fraction at maximum camber.
 * @param sharp Whether to close the trailing edge.
 * @return Ordered airfoil perimeter.
 */
std::vector<Point> Geometry::sample_naca_four(std::size_t divisions, float thickness, float camber, float camber_loc, bool sharp) {
  return AirfoilSampling::sample_airfoil(divisions, [&](float x) {
    return AirfoilSampling::standard_thickness(x, thickness, sharp);
  }, [&](float x) { return AirfoilSampling::four_digit_camber(x, camber, camber_loc); });
}

/**
 * Dispatches a supported airfoil profile or uses supplied profile points.
 * @param name Profile identifier used by the model format.
 * @param divisions Requested subdivision count.
 * @param params Parameters of the selected profile family.
 * @param file Optional embedded profile coordinates.
 * @return The sampled perimeter, or an empty optional for an unsupported family.
 */
std::optional<std::vector<Point>> Profiles::build_airfoil_profile(std::string_view name, std::size_t divisions,
  const ProfileParams& params, std::span<const Point> file) {
  if(name == "cst_airfoil" || name == "af_file") {
    if(file.size() >= 4) {
      return std::vector<Point>(file.begin(), file.end());
    }
    if(name == "cst_airfoil") {
      return AirfoilSampling::sample_cst(divisions);
    }
    name = "four_series";
  }
  if(name == "four_series") {
    return Geometry::sample_naca_four(divisions, params.thickness, params.camber, params.camber_loc, params.sharp);
  }
  if(name == "four_digit_mod" || name == "five_digit_mod") {
    const auto camber = name == "four_digit_mod" ? params.camber : AirfoilSampling::camber_for_lift(params.camber, params.camber_loc);
    return AirfoilSampling::sample_airfoil(divisions, [&](float x) { return AirfoilSampling::modified_thickness(x, params); },
      [&](float x) { return AirfoilSampling::four_digit_camber(x, camber, params.camber_loc); });
  }
  if(name == "five_digit") {
    return Geometry::sample_naca_four(divisions, params.thickness, AirfoilSampling::camber_for_lift(params.camber, params.camber_loc),
      params.camber_loc, params.sharp);
  }
  if(name == "six_series") {
    const auto digit = std::max(std::abs(params.six_series % 10), 1);
    const auto location = std::clamp(digit / 10.0f, 0.1f, 0.9f);
    return Geometry::sample_naca_four(divisions, params.thickness, AirfoilSampling::camber_for_lift(params.camber * params.six_series_a, location),
      location, true);
  }
  if(name == "one_six_series" || name == "sixteen_series") {
    return AirfoilSampling::sample_airfoil(divisions, NACA_SIXTEEN_THICKNESS(params.thickness, params.sharp),
      [&](float x) { return AirfoilSampling::sixteen_series_camber(x, params.camber); });
  }
  if(name == "vkt_airfoil") {
    return AirfoilSampling::sample_vkt(divisions, params);
  }
  return std::nullopt;
}

}  // namespace webvsp
