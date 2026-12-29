/**
 * @file Linear, monotone PCHIP, and editable Bezier design curves.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#include "geometry.h"

#include <algorithm>
#include <cmath>

namespace webvsp {
namespace {

constexpr float epsilon = 1.0e-6f;

/**
 * Evaluates curve segments and limits tangents to preserve monotonicity.
 */
struct CurveInterpolation {

  /**
   * Returns the slope used by a two-point segment or at a curve boundary.
   * @param a First curve knot.
   * @param b Second curve knot.
   * @return Change in Y per unit X, or zero for coincident X coordinates.
   */
  static float linear_slope(const Point& a, const Point& b) {
    return (b[1] - a[1]) / std::max(std::abs(b[0] - a[0]), epsilon);
  }

  /**
   * Fits an endpoint tangent, limiting it to preserve the shape of the data.
   * @param left Width of the outer interval.
   * @param right Width of the adjacent interval.
   * @param left_slope Secant slope of the outer interval.
   * @param right_slope Secant slope of the adjacent interval.
   * @return Slope at the outer knot after limiting overshoot.
   */
  static float endpoint_tangent(float left, float right, float left_slope, float right_slope) {
    const auto tangent = ((2.0f * left + right) * left_slope - left * right_slope) / (left + right);
    if(std::isnan(tangent) || std::signbit(tangent) != std::signbit(left_slope)) {
      return 0.0f;
    }
    if(std::signbit(left_slope) != std::signbit(right_slope) && std::abs(tangent) > std::abs(3.0f * left_slope)) {
      return 3.0f * left_slope;
    }
    return tangent;
  }

  /**
   * Computes the knot tangents for shape-preserving cubic interpolation.
   * @param points Ordered sample or control point coordinates.
   * @return One slope per input knot.
   */
  static std::vector<float> monotone_tangents(const std::vector<Point>& points) {
    const auto count = points.size();
    std::vector<float> width(count - 1);
    std::vector<float> slope(count - 1);
    for(std::size_t i = 0; i + 1 < count; ++i) {
      width[i] = points[i + 1][0] - points[i][0];
      slope[i] = std::abs(width[i]) > epsilon ? (points[i + 1][1] - points[i][1]) / width[i] : 0;
    }
    if(count == 2) {
      return {slope[0], slope[0]};
    }
    std::vector<float> result(count);
    result.front() = CurveInterpolation::endpoint_tangent(width[0], width[1], slope[0], slope[1]);
    for(std::size_t i = 1; i + 1 < count; ++i) {
      const auto left = slope[i - 1];
      const auto right = slope[i];
      if(left != 0 && right != 0 && std::signbit(left) == std::signbit(right)) {
        const auto a = 2.0f * width[i] + width[i - 1];
        const auto b = width[i] + 2.0f * width[i - 1];
        result[i] = (a + b) / (a / left + b / right);
      }
    }
    result.back() = CurveInterpolation::endpoint_tangent(width[count - 2], width[count - 3], slope[count - 2], slope[count - 3]);
    return result;
  }

  /**
   * Evaluates a cubic Hermite segment or its derivative with respect to X.
   * @param y0 Ordinate at the start knot.
   * @param y1 Ordinate at the end knot.
   * @param m0 Slope at the start knot.
   * @param m1 Slope at the end knot.
   * @param h Width of the interval in X.
   * @param t Fraction across the interval.
   * @param derivative Whether to evaluate the derivative instead of the ordinate.
   * @return The interpolated ordinate or its derivative with respect to X.
   */
  static float hermite(float y0, float y1, float m0, float m1, float h, float t, bool derivative) {
    const auto t2 = t * t;
    if(derivative) {
      const auto h00 = 6.0f * t2 - 6.0f * t;
      const auto h10 = 3.0f * t2 - 4.0f * t + 1.0f;
      const auto h01 = -6.0f * t2 + 6.0f * t;
      const auto h11 = 3.0f * t2 - 2.0f * t;
      return (h00 * y0 + h01 * y1) / h + h10 * m0 + h11 * m1;
    }
    const auto t3 = t2 * t;
    const auto h00 = 2.0f * t3 - 3.0f * t2 + 1.0f;
    const auto h10 = t3 - 2.0f * t2 + t;
    const auto h01 = -2.0f * t3 + 3.0f * t2;
    const auto h11 = t3 - t2;
    return h00 * y0 + h10 * h * m0 + h01 * y1 + h11 * h * m1;
  }

  /**
   * Evaluates a cubic Bezier derivative with respect to its parameter.
   * @param p0 Start control value.
   * @param p1 First handle value.
   * @param p2 Second handle value.
   * @param p3 End control value.
   * @param t Fraction along the segment from 0 to 1.
   * @return Derivative of the scalar cubic with respect to its curve parameter.
   */
  static float bezier_derivative(float p0, float p1, float p2, float p3, float t) {
    const auto u = 1.0f - t;
    return 3.0f * u * u * (p1 - p0) + 6.0f * u * t * (p2 - p1) + 3.0f * t * t * (p3 - p2);
  }

  /**
   * Evaluates an editable Bezier segment, inverting its X coordinate for movable handles.
   * @param points Four planar controls in cubic Bezier order.
   * @param x Query coordinate on the X axis.
   * @param derivative Whether to evaluate the derivative instead of the ordinate.
   * @return The ordinate or slope at X on this segment.
   */
  static float editable_bezier(std::span<const Point, 4> points, float x, bool derivative) {
    const auto& [a, p0] = points[0];
    const auto& [b, p1] = points[1];
    const auto& [c, p2] = points[2];
    const auto& [d, p3] = points[3];
    const auto width = d - a;
    const auto denominator = std::max(std::abs(width), epsilon);
    const auto tolerance = 10.0f * epsilon;
    const auto fixed = std::abs(width) < epsilon
      || (std::abs(b - (a + width / 3.0f)) <= tolerance && std::abs(c - (d - width / 3.0f)) <= tolerance);
    auto t = std::clamp((x - a) / denominator, 0.0f, 1.0f);
    if(!fixed) {
      float left = 0;
      float right = 1;
      for(int i = 0; i < 24; ++i) {
        const auto middle = (left + right) * 0.5f;
        if(Geometry::bezier(a, b, c, d, middle) < x) {
          left = middle;
        } else {
          right = middle;
        }
      }
      t = (left + right) * 0.5f;
    }
    if(!derivative) {
      return Geometry::bezier(p0, p1, p2, p3, t);
    }
    const auto dx = fixed ? denominator : CurveInterpolation::bezier_derivative(a, b, c, d, t);
    return std::abs(dx) < epsilon ? 0 : CurveInterpolation::bezier_derivative(p0, p1, p2, p3, t) / dx;
  }
};

}  // namespace

/**
 * Prepares knots and cubic slopes for repeated scalar curve evaluation.
 * @param type Packed interpolation mode.
 * @param points XY knots or editable Bezier controls.
 */
DesignCurve::DesignCurve(std::uint32_t type, std::vector<Point> points) : type_(type), points_(std::move(points)) {
  std::stable_sort(points_.begin(), points_.end(), [](const Point& a, const Point& b) {
    return !std::isnan(a[0]) && (std::isnan(b[0]) || a[0] < b[0]);
  });
  if(type_ == 1 && points_.size() >= 2) {
    tangents_ = CurveInterpolation::monotone_tangents(points_);
  }
}

/**
 * Evaluates the stored design curve, including endpoint and empty-curve handling.
 * @param x Query coordinate on the X axis.
 * @param derivative Whether to evaluate the derivative instead of the ordinate.
 * @return The ordinate or slope for the requested coordinate.
 */
float DesignCurve::evaluate(float x, bool derivative) const {
  if(points_.empty()) {
    return 0;
  }
  if(points_.size() == 1) {
    return derivative ? 0 : points_[0][1];
  }

  if(x <= points_.front()[0]) {
    return derivative ? CurveInterpolation::linear_slope(points_[0], points_[1]) : points_.front()[1];
  }
  if(x >= points_.back()[0]) {
    return derivative ? CurveInterpolation::linear_slope(points_[points_.size() - 2], points_.back()) : points_.back()[1];
  }
  // Keep a right endpoint when the argument is NaN or a run contains repeated knots.
  std::size_t low = 0;
  std::size_t high = points_.size() - 1;
  while(high - low > 1) {
    const auto mid = low + (high - low) / 2;
    if(x < points_[mid][0]) {
      high = mid;
    } else {
      low = mid;
    }
  }
  const auto& [x0, y0] = points_[low];
  const auto& [x1, y1] = points_[high];
  const auto width = x1 - x0;
  if(!derivative && std::abs(width) < epsilon) {
    return y0;
  }
  if(type_ == 1) {
    const auto h = derivative ? std::max(std::abs(width), epsilon) : width;
    const auto t = (x - x0) / h;
    return CurveInterpolation::hermite(y0, y1, tangents_[low], tangents_[high], h, derivative ? std::clamp(t, 0.0f, 1.0f) : t, derivative);
  }
  const auto start = (low / 3) * 3;
  if((type_ == 2 || type_ == 3) && start + 3 < points_.size()) {
    return CurveInterpolation::editable_bezier(std::span<const Point, 4>(points_.data() + start, 4), x, derivative);
  }
  return derivative ? CurveInterpolation::linear_slope(points_[low], points_[high]) : y0 + (y1 - y0) * ((x - x0) / width);
}

/**
 * Evaluates a design curve supplied as a flat array of XY pairs.
 * @param type Packed interpolation mode.
 * @param coordinates Alternating X and Y knot coordinates.
 * @param x Query coordinate on the X axis.
 * @param derivative Whether to evaluate the derivative instead of the ordinate.
 * @return The ordinate or slope at X.
 */
float CurveSampling::evaluate_curve(std::uint32_t type, std::span<const float> coordinates, float x, bool derivative) {
  std::vector<Point> points;
  points.reserve(coordinates.size() / 2);
  for(std::size_t i = 1; i < coordinates.size(); i += 2) {
    points.push_back({coordinates[i - 1], coordinates[i]});
  }
  return DesignCurve(type, std::move(points)).evaluate(x, derivative);
}

}  // namespace webvsp
