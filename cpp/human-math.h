/**
 * @file Double-precision geometry for the anthropometric model and its rig.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @license LGPL-3.0-or-later
 */
#pragma once

#include <array>
#include <cmath>
#include <numbers>
#include <span>

namespace webvsp::human {

inline constexpr auto degree = std::numbers::pi_v<double> / 180.0;

/**
 * A planar projection in the rig's normalized coordinates.
 */
struct Vec2 {
  double x = 0, y = 0;

  /**
   * Subtracts another vector componentwise.
   * @param v Vector to subtract.
   * @return Difference vector.
   */
  Vec2 sub(Vec2 v) const { return {x - v.x, y - v.y}; }
};

/**
 * A three-dimensional position, tangent or offset.
 */
struct Vec3 {
  double x = 0, y = 0, z = 0;

  /**
   * Adds another vector componentwise.
   * @param v Vector to add.
   * @return Sum of the vectors.
   */
  Vec3 add(Vec3 v) const { return {x + v.x, y + v.y, z + v.z}; }

  /**
   * Subtracts another vector componentwise.
   * @param v Vector to subtract.
   * @return Difference vector.
   */
  Vec3 sub(Vec3 v) const { return {x - v.x, y - v.y, z - v.z}; }

  /**
   * Multiplies each component by a scalar.
   * @param k Scalar multiplier.
   * @return Scaled vector.
   */
  Vec3 mul(double k) const { return {x * k, y * k, z * k}; }

  /**
   * Divides each component by a scalar.
   * @param k Nonzero scalar divisor.
   * @return Scaled vector.
   */
  Vec3 div(double k) const { return {x / k, y / k, z / k}; }

  /**
   * Forms the scalar product with another vector.
   * @param v Other vector.
   * @return Sum of the componentwise products.
   */
  double dot(Vec3 v) const { return x * v.x + y * v.y + z * v.z; }

  /**
   * Forms the right-handed vector product.
   * @param v Right operand of the product.
   * @return Vector perpendicular to both operands.
   */
  Vec3 cross(Vec3 v) const { return {y * v.z - z * v.y, z * v.x - x * v.z, x * v.y - y * v.x}; }

  /**
   * Computes the squared Euclidean norm.
   * @return Squared vector length.
   */
  double length_sq() const { return dot(*this); }

  /**
   * Computes the Euclidean norm.
   * @return Vector length.
   */
  double length() const { return std::sqrt(length_sq()); }

  /**
   * Normalizes the vector with a guard for near-zero length.
   * @return Unit direction, or the zero vector for a collapsed input.
   */
  Vec3 normalize() const {
    const auto norm = length();
    return norm > 1e-16 ? mul(1.0 / norm) : Vec3{};
  }

  /**
   * Reflects the vector through the XZ plane.
   * @return Vector with the sign of its Y component reversed.
   */
  Vec3 set_refy() const { return {x, -y, z}; }
};

/**
 * Rotation quaternion components and the separate translation of an affine matrix.
 */
struct QuaternionParts {
  double w, x, y, z;
  Vec3 translation;
};

/**
 * Column-major affine transformation matrix.
 */
struct Mat4 {
  std::array<double, 16> mat{1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};

  /**
   * Multiplies the current matrix by a transform from the right.
   * @param other Transform to multiply on the right.
   */
  void mat_mult(const Mat4& other) { mat = product(*this, other); }

  /**
   * Multiplies the current matrix by a transform from the left.
   * @param other Transform to multiply on the left.
   */
  void post_mult(const Mat4& other) { mat = product(other, *this); }

  /**
   * Post-multiplies the transform by a local translation.
   * @param v Translation in the local basis.
   */
  void translate(Vec3 v) { translatef(v.x, v.y, v.z); }

  /**
   * Post-multiplies the transform by a local translation.
   * @param x Local X offset.
   * @param y Local Y offset.
   * @param z Local Z offset.
   */
  void translatef(double x, double y, double z) {
    Mat4 t;
    t.mat[12] = x;
    t.mat[13] = y;
    t.mat[14] = z;
    mat_mult(t);
  }

  /**
   * Post-multiplies the transform by a rotation about local X.
   * @param degrees Signed rotation in degrees.
   */
  void rotate_x(double degrees) {
    const auto c = std::cos(degrees * degree);
    const auto s = std::sin(degrees * degree);
    Mat4 t;
    t.mat[5] = c;
    t.mat[6] = s;
    t.mat[9] = -s;
    t.mat[10] = c;
    mat_mult(t);
  }

  /**
   * Post-multiplies the transform by a rotation about local Y.
   * @param degrees Signed rotation in degrees.
   */
  void rotate_y(double degrees) {
    const auto c = std::cos(degrees * degree);
    const auto s = std::sin(degrees * degree);
    Mat4 t;
    t.mat[0] = c;
    t.mat[2] = -s;
    t.mat[8] = s;
    t.mat[10] = c;
    mat_mult(t);
  }

  /**
   * Post-multiplies the transform by a rotation around an arbitrary axis.
   * @param radians Signed rotation in radians.
   * @param axis Direction of the rotation axis.
   */
  void rotate_axis(double radians, Vec3 axis) {
    const auto [x, y, z] = axis.normalize();
    const auto c = std::cos(radians);
    const auto s = std::sin(radians);
    const auto m = 1.0 - c;
    Mat4 t;
    t.mat = {
      x * x * m + c, x * y * m - z * s, x * z * m + y * s, 0,
      y * x * m + z * s, y * y * m + c, y * z * m - x * s, 0,
      x * z * m - y * s, y * z * m + x * s, z * z * m + c, 0,
      0, 0, 0, 1
    };
    mat_mult(t);
  }

  /**
   * Applies the affine rotation and translation to a point.
   * @param v Position in the source frame.
   * @return Point in the destination frame.
   */
  Vec3 xform(Vec3 v) const {
    return {mat[0] * v.x + mat[4] * v.y + mat[8] * v.z + mat[12],
      mat[1] * v.x + mat[5] * v.y + mat[9] * v.z + mat[13],
      mat[2] * v.x + mat[6] * v.y + mat[10] * v.z + mat[14]};
  }

  /**
   * Transforms a buffer of points in place.
   * @param points Mutable positions in the source frame.
   */
  void xform_vecs(std::span<Vec3> points) const {
    for(auto& point : points) {
      point = xform(point);
    }
  }

  /**
   * Inverts the rotation and translation of a rigid transform.
   */
  void affine_inverse() {
    std::array<double, 16> inverse{
      mat[0], mat[4], mat[8], 0, mat[1], mat[5], mat[9], 0, mat[2], mat[6], mat[10], 0, 0, 0, 0, 1
    };
    for(std::size_t axis = 0; axis < 3; ++axis) {
      inverse[12 + axis] = -inverse[axis] * mat[12] - inverse[4 + axis] * mat[13] - inverse[8 + axis] * mat[14];
    }
    mat = inverse;
  }

  /**
   * Multiplies the three diagonal basis terms by a scale factor.
   * @param value Scale applied to the X, Y, and Z diagonal terms.
   */
  void scale(double value) {
    mat[0] *= value;
    mat[5] *= value;
    mat[10] *= value;
  }

  /**
   * Extracts the Euler angles used by the rig.
   * @return Three rotations in radians.
   */
  Vec3 get_angles() const {
    Vec3 result;
    if(std::abs(mat[8]) != 1.0) {
      result.y = std::asin(mat[8]);
      const auto c = std::cos(result.y);
      result.x = -std::atan2(mat[9] / c, mat[10] / c);
      result.z = -std::atan2(mat[4] / c, mat[0] / c);
    } else if(mat[8] == 1.0) {
      result.y = std::numbers::pi_v<double> / 2;
      result.x = std::atan2(mat[1], mat[5]);
    } else {
      result.y = -std::numbers::pi_v<double> / 2;
      result.x = std::atan2(mat[6], mat[2]);
    }
    return result.mul(180.0 / std::numbers::pi_v<double>);
  }

  /**
   * Sets the three basis columns of the affine matrix.
   * @param x First basis vector.
   * @param y Second basis vector.
   * @param z Third basis vector.
   */
  void set_basis(Vec3 x, Vec3 y, Vec3 z) {
    mat[0] = x.x; mat[1] = x.y; mat[2] = x.z;
    mat[4] = y.x; mat[5] = y.y; mat[6] = y.z;
    mat[8] = z.x; mat[9] = z.y; mat[10] = z.z;
  }

  /**
   * Converts the rotation to a quaternion using its most stable diagonal term.
   * @return Rotation quaternion and the separately stored translation.
   */
  QuaternionParts to_quat_parts() const {
    const Vec3 t{mat[12], mat[13], mat[14]};
    const auto trace = mat[0] + mat[5] + mat[10];
    if(trace > 0) {
      const auto s = 0.5 / std::sqrt(trace + 1.0);
      return {0.25 / s, (mat[6] - mat[9]) * s, (mat[8] - mat[2]) * s, (mat[1] - mat[4]) * s, t};
    }
    if(mat[0] > mat[5] && mat[0] > mat[10]) {
      const auto s = 2.0 * std::sqrt(1.0 + mat[0] - mat[5] - mat[10]);
      return {(mat[6] - mat[9]) / s, 0.25 * s, (mat[4] + mat[1]) / s, (mat[8] + mat[2]) / s, t};
    }
    if(mat[5] > mat[10]) {
      const auto s = 2.0 * std::sqrt(1.0 + mat[5] - mat[0] - mat[10]);
      return {(mat[8] - mat[2]) / s, (mat[4] + mat[1]) / s, 0.25 * s, (mat[9] + mat[6]) / s, t};
    }
    const auto s = 2.0 * std::sqrt(1.0 + mat[10] - mat[0] - mat[5]);
    return {(mat[1] - mat[4]) / s, (mat[8] + mat[2]) / s, (mat[9] + mat[6]) / s, 0.25 * s, t};
  }

private:

  /**
   * Multiplies two column-major affine matrices.
   * @param a Left transform.
   * @param b Right transform.
   * @return Product in the supplied multiplication order.
   */
  static std::array<double, 16> product(const Mat4& a, const Mat4& b) {
    std::array<double, 16> out{};
    for(std::size_t row = 0; row < 4; ++row) {
      for(std::size_t col = 0; col < 16; col += 4) {
        out[col + row] = a.mat[row] * b.mat[col] + a.mat[4 + row] * b.mat[col + 1]
          + a.mat[8 + row] * b.mat[col + 2] + a.mat[12 + row] * b.mat[col + 3];
      }
    }
    return out;
  }
};

/**
 * Measures the angle between two limb vectors in radians.
 */
struct JointMath {

  /**
   * Returns the unsigned angle in radians, including the original bounds handling.
   * @param a First vector.
   * @param b Second vector.
   * @return Unsigned angle in radians, or zero for a collapsed input.
   */
  static double angle(Vec3 a, Vec3 b) {
    const auto norm = a.length() * b.length();
    if(norm <= 1e-16) {
      return 0;
    }
    const auto cosine = a.dot(b) / norm;
    if(cosine >= -1 && cosine <= 1) {
      return std::acos(cosine);
    }
    return cosine < 0 ? std::numbers::pi_v<double> : 0;
  }
};

}  // namespace webvsp::human
