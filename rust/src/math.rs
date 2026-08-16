//! Provides single-precision geometry math helpers.

/// Stores a three-dimensional vector.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Vec3 {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

pub(crate) const EPS: f32 = 1.0e-6;
pub(crate) const RADIAL_EPS: f32 = EPS;

impl Vec3 {
    /// Creates a new value.
    pub(crate) fn new(x: f32, y: f32, z: f32) -> Self {
        Self { x, y, z }
    }

    /// Adds the supplied value.
    pub(crate) fn add(self, other: Vec3) -> Self {
        Self::new(self.x + other.x, self.y + other.y, self.z + other.z)
    }

    /// Subtracts the supplied value.
    pub(crate) fn sub(self, other: Vec3) -> Self {
        Self::new(self.x - other.x, self.y - other.y, self.z - other.z)
    }

    /// Multiplies by the supplied value.
    pub(crate) fn mul(self, scale: f32) -> Self {
        Self::new(self.x * scale, self.y * scale, self.z * scale)
    }

    /// Computes the vector dot product.
    pub(crate) fn dot(self, other: Vec3) -> f32 {
        self.x * other.x + self.y * other.y + self.z * other.z
    }

    /// Computes the vector cross product.
    pub(crate) fn cross(self, other: Vec3) -> Self {
        Self::new(
            self.y * other.z - self.z * other.y,
            self.z * other.x - self.x * other.z,
            self.x * other.y - self.y * other.x,
        )
    }

    /// Computes the vector length.
    pub(crate) fn length(self) -> f32 {
        self.dot(self).sqrt()
    }

    /// Normalizes the vector or returns the fallback.
    pub(crate) fn normalize_or(self, fallback: Vec3) -> Self {
        let len = self.length();
        if len > EPS {
            self.mul(1.0 / len)
        } else {
            fallback
        }
    }
}

/// Returns the sign of a floating-point value.
pub(crate) fn sign(x: f64) -> i32 {
    if x > 0.0 {
        1
    } else {
        -1
    }
}

/// Rounds a nonnegative value to an unsigned integer.
pub(crate) fn round_u32(x: f64) -> u32 {
    (x + 0.5) as u32
}

/// Maps a normalized value to a bounded unsigned integer.
pub(crate) fn clamp01_u32(x: f64, max: u32) -> u32 {
    if x <= 0.0 {
        0
    } else if x >= 1.0 {
        max
    } else {
        round_u32(x * max as f64)
    }
}

/// Rotates a vector around an axis.
pub(crate) fn rotate_vector(v: Vec3, axis: Vec3, angle: f32) -> Vec3 {
    let axis = axis.normalize_or(Vec3::new(1.0, 0.0, 0.0));
    let cos = angle.cos();
    let sin = angle.sin();
    let term1 = v.mul(cos);
    let term2 = axis.cross(v).mul(sin);
    let term3 = axis.mul(axis.dot(v) * (1.0 - cos));
    term1.add(term2).add(term3)
}

/// Evaluates scalar cubic Hermite interpolation.
pub(crate) fn cubic_hermite_scalar(
    y0: f32,
    y1: f32,
    m0: f32,
    m1: f32,
    h: f32,
    t: f32,
) -> f32 {
    let t2 = t * t;
    let t3 = t2 * t;
    let h00 = 2.0 * t3 - 3.0 * t2 + 1.0;
    let h10 = t3 - 2.0 * t2 + t;
    let h01 = -2.0 * t3 + 3.0 * t2;
    let h11 = t3 - t2;
    h00 * y0 + h10 * h * m0 + h01 * y1 + h11 * h * m1
}

/// Evaluates a scalar cubic Hermite derivative.
pub(crate) fn cubic_hermite_scalar_deriv(
    y0: f32,
    y1: f32,
    m0: f32,
    m1: f32,
    h: f32,
    t: f32,
) -> f32 {
    let t2 = t * t;
    let h00 = 6.0 * t2 - 6.0 * t;
    let h10 = 3.0 * t2 - 4.0 * t + 1.0;
    let h01 = -6.0 * t2 + 6.0 * t;
    let h11 = 3.0 * t2 - 2.0 * t;
    (h00 * y0 + h01 * y1) / h + h10 * m0 + h11 * m1
}

/// Evaluates three-dimensional cubic Hermite interpolation.
pub(crate) fn cubic_hermite_vec3(p0: Vec3, p1: Vec3, m0: Vec3, m1: Vec3, t: f32) -> Vec3 {
    let t2 = t * t;
    let t3 = t2 * t;
    let h00 = 2.0 * t3 - 3.0 * t2 + 1.0;
    let h10 = t3 - 2.0 * t2 + t;
    let h01 = -2.0 * t3 + 3.0 * t2;
    let h11 = t3 - t2;
    p0.mul(h00)
        .add(m0.mul(h10))
        .add(p1.mul(h01))
        .add(m1.mul(h11))
}

/// Evaluates three-dimensional quintic Hermite interpolation.
pub(crate) fn quintic_hermite_vec3(
    p0: Vec3,
    p1: Vec3,
    m0: Vec3,
    m1: Vec3,
    a0: Vec3,
    a1: Vec3,
    t: f32,
) -> Vec3 {
    let t2 = t * t;
    let t3 = t2 * t;
    let t4 = t3 * t;
    let t5 = t4 * t;
    let h00 = 1.0 - 10.0 * t3 + 15.0 * t4 - 6.0 * t5;
    let h10 = t - 6.0 * t3 + 8.0 * t4 - 3.0 * t5;
    let h20 = 0.5 * t2 - 1.5 * t3 + 1.5 * t4 - 0.5 * t5;
    let h01 = 10.0 * t3 - 15.0 * t4 + 6.0 * t5;
    let h11 = -4.0 * t3 + 7.0 * t4 - 3.0 * t5;
    let h21 = 0.5 * t3 - t4 + 0.5 * t5;
    p0.mul(h00)
        .add(m0.mul(h10))
        .add(a0.mul(h20))
        .add(p1.mul(h01))
        .add(m1.mul(h11))
        .add(a1.mul(h21))
}

/// Evaluates a scalar cubic Bezier curve.
pub(crate) fn cubic_bezier_scalar(
    p0: f32,
    p1: f32,
    p2: f32,
    p3: f32,
    t: f32,
) -> f32 {
    let mt = 1.0 - t;
    let mt2 = mt * mt;
    let t2 = t * t;
    let a = mt2 * mt;
    let b = 3.0 * mt2 * t;
    let c = 3.0 * mt * t2;
    let d = t2 * t;
    p0 * a + p1 * b + p2 * c + p3 * d
}

/// Evaluates a scalar cubic Bezier derivative.
pub(crate) fn cubic_bezier_scalar_deriv(
    p0: f32,
    p1: f32,
    p2: f32,
    p3: f32,
    t: f32,
) -> f32 {
    let mt = 1.0 - t;
    3.0 * mt * mt * (p1 - p0) + 6.0 * mt * t * (p2 - p1) + 3.0 * t * t * (p3 - p2)
}

/// Evaluates a two-dimensional cubic Bezier curve.
pub(crate) fn eval_bezier(
    p0: [f32; 2],
    p1: [f32; 2],
    p2: [f32; 2],
    p3: [f32; 2],
    t: f32,
) -> [f32; 2] {
    [
        cubic_bezier_scalar(p0[0], p1[0], p2[0], p3[0], t),
        cubic_bezier_scalar(p0[1], p1[1], p2[1], p3[1], t),
    ]
}

/// Evaluates a planar cubic Bezier curve.
pub(crate) fn cubic_bezier(
    p0: (f32, f32),
    p1: (f32, f32),
    p2: (f32, f32),
    p3: (f32, f32),
    t: f32,
) -> (f32, f32) {
    (
        cubic_bezier_scalar(p0.0, p1.0, p2.0, p3.0, t),
        cubic_bezier_scalar(p0.1, p1.1, p2.1, p3.1, t),
    )
}

/// Computes the signed angle around a normal vector.
pub(crate) fn signed_angle(a: Vec3, b: Vec3, normal: Vec3) -> f32 {
    let a_len = a.length();
    let b_len = b.length();
    if a_len < EPS || b_len < EPS {
        return 0.0;
    }
    let a = a.mul(1.0 / a_len);
    let b = b.mul(1.0 / b_len);
    let cross = a.cross(b);
    let sin = normal.dot(cross);
    let cos = a.dot(b).clamp(-1.0, 1.0);
    sin.atan2(cos)
}

/// Computes the signed area of a planar polygon.
pub(crate) fn signed_area(points: &[(f32, f32)]) -> f32 {
    if points.len() < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..points.len() {
        let (x0, z0) = points[i];
        let (x1, z1) = points[(i + 1) % points.len()];
        sum += x0 * z1 - x1 * z0;
    }
    sum * 0.5
}

/// Solves periodic second derivatives.
fn solve_periodic_second_derivatives(values: &[f32; 4]) -> [f32; 4] {
    let mut mat = [
        [4.0, 1.0, 0.0, 1.0, 0.0],
        [1.0, 4.0, 1.0, 0.0, 0.0],
        [0.0, 1.0, 4.0, 1.0, 0.0],
        [1.0, 0.0, 1.0, 4.0, 0.0],
    ];
    let b0 = 6.0 * (values[1] - 2.0 * values[0] + values[3]);
    let b1 = 6.0 * (values[2] - 2.0 * values[1] + values[0]);
    let b2 = 6.0 * (values[3] - 2.0 * values[2] + values[1]);
    let b3 = 6.0 * (values[0] - 2.0 * values[3] + values[2]);
    mat[0][4] = b0;
    mat[1][4] = b1;
    mat[2][4] = b2;
    mat[3][4] = b3;

    for i in 0..4 {
        let mut pivot = i;
        let mut pivot_val = mat[i][i].abs();
        for r in (i + 1)..4 {
            let val = mat[r][i].abs();
            if val > pivot_val {
                pivot_val = val;
                pivot = r;
            }
        }
        if pivot_val < EPS {
            return [0.0; 4];
        }
        if pivot != i {
            mat.swap(i, pivot);
        }
        let inv = 1.0 / mat[i][i];
        for c in i..5 {
            mat[i][c] *= inv;
        }
        for r in 0..4 {
            if r == i {
                continue;
            }
            let factor = mat[r][i];
            if factor.abs() < EPS {
                continue;
            }
            for c in i..5 {
                mat[r][c] -= factor * mat[i][c];
            }
        }
    }

    [mat[0][4], mat[1][4], mat[2][4], mat[3][4]]
}

/// Stores a periodic four-value cubic spline.
pub(crate) struct Spline4 {
    values: [f32; 4],
    second: [f32; 4],
}

impl Spline4 {
    /// Creates a new value.
    pub(crate) fn new(values: [f32; 4]) -> Self {
        let second = solve_periodic_second_derivatives(&values);
        Self { values, second }
    }

    /// Evaluates the value at the requested parameter.
    pub(crate) fn eval(&self, u: f32) -> f32 {
        if !u.is_finite() {
            return self.values[0];
        }
        let mut u = u.rem_euclid(4.0);
        if u >= 4.0 {
            u -= 4.0;
        }
        let idx = u.floor() as usize;
        let t = u - idx as f32;
        let next = (idx + 1) % 4;
        let m0 = self.second[idx];
        let m1 = self.second[next];
        let y0 = self.values[idx];
        let y1 = self.values[next];
        let omt = 1.0 - t;
        m0 * omt * omt * omt / 6.0
            + m1 * t * t * t / 6.0
            + (y0 - m0 / 6.0) * omt
            + (y1 - m1 / 6.0) * t
    }
}
