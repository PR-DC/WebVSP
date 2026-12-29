/**
 * @file Single-precision vectors and loft interpolation.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */

#pragma once

#include <algorithm>
#include <cmath>
#include <numbers>

namespace webvsp {

inline constexpr auto radians_per_degree = std::numbers::pi_v<float> / 180.0f;
inline constexpr float vector_epsilon = 1.0e-6f;

/**
 * A position, tangent or direction in model coordinates.
 */
struct Vec3 {
  float x = 0;
  float y = 0;
  float z = 0;

  /**
   * Adds two coordinate vectors.
   * @param v Vector to add.
   * @return Componentwise sum.
   */
  Vec3 operator+(Vec3 v) const { return {x + v.x, y + v.y, z + v.z}; }

  /**
   * Subtracts a coordinate vector.
   * @param v Vector to subtract.
   * @return Componentwise difference.
   */
  Vec3 operator-(Vec3 v) const { return {x - v.x, y - v.y, z - v.z}; }

  /**
   * Multiplies the vector by a scalar.
   * @param s Scalar multiplier.
   * @return Scaled vector.
   */
  Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }

  /**
   * Returns the scalar product of the two vectors.
   * @param v Other vector in the product.
   * @return Scalar product of the vectors.
   */
  float dot(Vec3 v) const { return x * v.x + y * v.y + z * v.z; }

  /**
   * Returns the right-handed vector product.
   * @param v Right operand of the cross product.
   * @return Right-handed vector product.
   */
  Vec3 cross(Vec3 v) const { return {y * v.z - z * v.y, z * v.x - x * v.z, x * v.y - y * v.x}; }

  /**
   * Returns the Euclidean vector length.
   * @return Euclidean length.
   */
  float length() const { return std::sqrt(dot(*this)); }

  /**
   * Normalizes a direction or supplies the fallback for a collapsed vector.
   * @param fallback Replacement direction for a near-zero vector.
   * @return Unit vector or the supplied fallback.
   */
  Vec3 normalized(Vec3 fallback) const {
    const auto magnitude = length();
    return magnitude > vector_epsilon ? *this * (1.0f / magnitude) : fallback;
  }
};

/**
 * Rotates spatial vectors and measures signed angles around an axis.
 */
struct VectorMath {

  /**
   * Rotates a vector about the prescribed axis using Rodrigues' formula.
   * @param point Vector to rotate.
   * @param axis Unit rotation axis.
   * @param angle Signed rotation angle in radians.
   * @return Vector rotated about the specified axis.
   */
  static Vec3 rotate_vector(Vec3 point, Vec3 axis, float angle) {
    axis = axis.normalized({1, 0, 0});
    const auto c = std::cos(angle);
    const auto s = std::sin(angle);
    return point * c + axis.cross(point) * s + axis * (axis.dot(point) * (1.0f - c));
  }

  /**
   * Returns the signed angle between vectors relative to the supplied normal.
   * @param from Starting direction.
   * @param to Ending direction.
   * @param normal Normal that defines the positive rotation direction.
   * @return Signed angle in radians.
   */
  static float signed_angle(Vec3 from, Vec3 to, Vec3 normal) {
    const auto a = from.length();
    const auto b = to.length();
    if(a < vector_epsilon || b < vector_epsilon) {
      return 0;
    }
    from = from * (1.0f / a);
    to = to * (1.0f / b);
    return std::atan2(normal.dot(from.cross(to)), std::clamp(from.dot(to), -1.0f, 1.0f));
  }
};

}  // namespace webvsp
