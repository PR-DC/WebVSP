//! Provides double-precision math primitives for the human model.

/// Stores a two-dimensional vector.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Vec2 {
    pub(crate) x: f64,
    pub(crate) y: f64,
}

#[allow(dead_code)]
impl Vec2 {
    /// Creates a new value.
    pub(crate) fn new(x: f64, y: f64) -> Self {
        Self { x, y }
    }

    /// Adds the supplied value.
    pub(crate) fn add(self, other: Vec2) -> Self {
        Self::new(self.x + other.x, self.y + other.y)
    }

    /// Subtracts the supplied value.
    pub(crate) fn sub(self, other: Vec2) -> Self {
        Self::new(self.x - other.x, self.y - other.y)
    }

    /// Multiplies by the supplied value.
    pub(crate) fn mul(self, scale: f64) -> Self {
        Self::new(self.x * scale, self.y * scale)
    }

    /// Divides by the supplied scalar.
    pub(crate) fn div(self, scale: f64) -> Self {
        Self::new(self.x / scale, self.y / scale)
    }

    /// Divides by the supplied vector.
    pub(crate) fn div_vec(self, other: Vec2) -> Self {
        Self::new(self.x / other.x, self.y / other.y)
    }

    /// Computes the vector dot product.
    pub(crate) fn dot(self, other: Vec2) -> f64 {
        self.x * other.x + self.y * other.y
    }

    /// Computes the squared vector length.
    pub(crate) fn length_sq(self) -> f64 {
        self.dot(self)
    }

    /// Computes the vector length.
    pub(crate) fn length(self) -> f64 {
        self.length_sq().sqrt()
    }

    /// Normalizes the vector.
    pub(crate) fn normalize(self) -> Vec2 {
        let len = self.length();
        if len > 1.0e-16 {
            self.div(len)
        } else {
            Vec2::new(0.0, 0.0)
        }
    }
}

/// Stores a three-dimensional vector.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Vec3 {
    pub(crate) x: f64,
    pub(crate) y: f64,
    pub(crate) z: f64,
}

impl Vec3 {
    /// Creates a new value.
    pub(crate) fn new(x: f64, y: f64, z: f64) -> Self {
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
    pub(crate) fn mul(self, scale: f64) -> Self {
        Self::new(self.x * scale, self.y * scale, self.z * scale)
    }

    /// Divides by the supplied scalar.
    pub(crate) fn div(self, scale: f64) -> Self {
        Self::new(self.x / scale, self.y / scale, self.z / scale)
    }

    /// Computes the vector dot product.
    pub(crate) fn dot(self, other: Vec3) -> f64 {
        self.x * other.x + self.y * other.y + self.z * other.z
    }

    /// Computes the vector cross product.
    pub(crate) fn cross(self, other: Vec3) -> Vec3 {
        Vec3::new(
            self.y * other.z - self.z * other.y,
            self.z * other.x - self.x * other.z,
            self.x * other.y - self.y * other.x,
        )
    }

    /// Computes the squared vector length.
    pub(crate) fn length_sq(self) -> f64 {
        self.dot(self)
    }

    /// Computes the vector length.
    pub(crate) fn length(self) -> f64 {
        self.length_sq().sqrt()
    }

    /// Normalizes the vector.
    pub(crate) fn normalize(self) -> Vec3 {
        let len = self.length();
        if len > 1.0e-16 {
            self.mul(1.0 / len)
        } else {
            Vec3::new(0.0, 0.0, 0.0)
        }
    }

    /// Replaces the reference y coordinate.
    pub(crate) fn set_refy(self) -> Vec3 {
        Vec3::new(self.x, -self.y, self.z)
    }

    /// Returns a copy with a replaced y coordinate.
    pub(crate) fn with_y(self, y: f64) -> Vec3 {
        Vec3::new(self.x, y, self.z)
    }
}

/// Computes the angle between the vectors.
pub(crate) fn angle(a: Vec3, b: Vec3) -> f64 {
    let denom = a.length() * b.length();
    if denom <= 1.0e-16 {
        return 0.0;
    }
    let cosang = a.dot(b) / denom;
    if cosang >= -1.0 && cosang <= 1.0 {
        cosang.acos()
    } else if cosang < 0.0 {
        std::f64::consts::PI
    } else {
        0.0
    }
}

/// Stores a 4-by-4 transformation matrix.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Mat4 {
    pub(crate) mat: [f64; 16],
}

impl Mat4 {
    /// Creates an identity value.
    pub(crate) fn identity() -> Self {
        let mut mat = [0.0; 16];
        mat[0] = 1.0;
        mat[5] = 1.0;
        mat[10] = 1.0;
        mat[15] = 1.0;
        Self { mat }
    }

    /// Applies a translation.
    pub(crate) fn translate(&mut self, v: Vec3) {
        self.translatef(v.x, v.y, v.z);
    }

    /// Applies translation from explicit coordinates.
    pub(crate) fn translatef(&mut self, x: f64, y: f64, z: f64) {
        let mut tmat = Mat4::identity();
        tmat.mat[12] = x;
        tmat.mat[13] = y;
        tmat.mat[14] = z;
        self.mat_mult(&tmat);
    }

    /// Rotates the matrix around its x axis.
    pub(crate) fn rotate_x(&mut self, angle_deg: f64) {
        let ang = angle_deg.to_radians();
        let ca = ang.cos();
        let sa = ang.sin();
        let mut tmat = Mat4::identity();
        tmat.mat[5] = ca;
        tmat.mat[6] = sa;
        tmat.mat[9] = -sa;
        tmat.mat[10] = ca;
        self.mat_mult(&tmat);
    }

    /// Rotates the matrix around its y axis.
    pub(crate) fn rotate_y(&mut self, angle_deg: f64) {
        let ang = angle_deg.to_radians();
        let ca = ang.cos();
        let sa = ang.sin();
        let mut tmat = Mat4::identity();
        tmat.mat[0] = ca;
        tmat.mat[2] = -sa;
        tmat.mat[8] = sa;
        tmat.mat[10] = ca;
        self.mat_mult(&tmat);
    }

    /// Rotates the matrix around an arbitrary axis.
    pub(crate) fn rotate_axis(&mut self, angle_rad: f64, axis: Vec3) {
        let a = axis.normalize();
        let c = angle_rad.cos();
        let s = angle_rad.sin();
        let m = 1.0 - c;
        let x = a.x;
        let y = a.y;
        let z = a.z;
        let mut tmat = Mat4::identity();
        tmat.mat[0] = x * x * m + c;
        tmat.mat[4] = y * x * m + z * s;
        tmat.mat[8] = x * z * m - y * s;
        tmat.mat[1] = x * y * m - z * s;
        tmat.mat[5] = y * y * m + c;
        tmat.mat[9] = y * z * m + x * s;
        tmat.mat[2] = x * z * m + y * s;
        tmat.mat[6] = y * z * m - x * s;
        tmat.mat[10] = z * z * m + c;
        self.mat_mult(&tmat);
    }

    /// Multiplies the transform matrices.
    pub(crate) fn mat_mult(&mut self, other: &Mat4) {
        let mut res = [0.0; 16];
        for i in 0..4 {
            for j in 0..4 {
                res[j * 4 + i] = self.mat[i] * other.mat[j * 4]
                    + self.mat[4 + i] * other.mat[j * 4 + 1]
                    + self.mat[8 + i] * other.mat[j * 4 + 2]
                    + self.mat[12 + i] * other.mat[j * 4 + 3];
            }
        }
        self.mat = res;
    }

    /// Post-multiplies the transform matrix.
    pub(crate) fn post_mult(&mut self, other: &Mat4) {
        let mut res = [0.0; 16];
        for i in 0..4 {
            for j in 0..4 {
                res[j * 4 + i] = other.mat[i] * self.mat[j * 4]
                    + other.mat[4 + i] * self.mat[j * 4 + 1]
                    + other.mat[8 + i] * self.mat[j * 4 + 2]
                    + other.mat[12 + i] * self.mat[j * 4 + 3];
            }
        }
        self.mat = res;
    }

    /// Transforms the requested point.
    pub(crate) fn xform(self, v: Vec3) -> Vec3 {
        Vec3::new(
            self.mat[0] * v.x + self.mat[4] * v.y + self.mat[8] * v.z + self.mat[12],
            self.mat[1] * v.x + self.mat[5] * v.y + self.mat[9] * v.z + self.mat[13],
            self.mat[2] * v.x + self.mat[6] * v.y + self.mat[10] * v.z + self.mat[14],
        )
    }

    /// Transforms the requested vectors.
    pub(crate) fn xform_vecs(&self, vecs: &mut [Vec3]) {
        for v in vecs.iter_mut() {
            *v = (*self).xform(*v);
        }
    }

    /// Computes the inverse affine transformation.
    pub(crate) fn affine_inverse(&mut self) {
        let mut res = [0.0; 16];
        res[0] = self.mat[0];
        res[4] = self.mat[1];
        res[8] = self.mat[2];
        res[1] = self.mat[4];
        res[5] = self.mat[5];
        res[9] = self.mat[6];
        res[2] = self.mat[8];
        res[6] = self.mat[9];
        res[10] = self.mat[10];
        res[15] = 1.0;
        res[12] = -res[0] * self.mat[12] - res[4] * self.mat[13] - res[8] * self.mat[14];
        res[13] = -res[1] * self.mat[12] - res[5] * self.mat[13] - res[9] * self.mat[14];
        res[14] = -res[2] * self.mat[12] - res[6] * self.mat[13] - res[10] * self.mat[14];
        self.mat = res;
    }

    /// Scales the transform.
    pub(crate) fn scale(&mut self, scale: f64) {
        self.mat[0] *= scale;
        self.mat[5] *= scale;
        self.mat[10] *= scale;
    }

    /// Returns the transform Euler angles.
    pub(crate) fn get_angles(&self) -> Vec3 {
        let mut angles = Vec3::new(0.0, 0.0, 0.0);
        if self.mat[8].abs() != 1.0 {
            angles.y = self.mat[8].asin();
            let cos_y = angles.y.cos();
            angles.x = -(self.mat[9] / cos_y).atan2(self.mat[10] / cos_y);
            angles.z = -(self.mat[4] / cos_y).atan2(self.mat[0] / cos_y);
        } else if self.mat[8] == 1.0 {
            angles.y = std::f64::consts::FRAC_PI_2;
            angles.x = self.mat[1].atan2(self.mat[5]);
            angles.z = 0.0;
        } else if self.mat[8] == -1.0 {
            angles.y = -std::f64::consts::FRAC_PI_2;
            angles.x = self.mat[6].atan2(self.mat[2]);
            angles.z = 0.0;
        }
        Vec3::new(
            angles.x.to_degrees(),
            angles.y.to_degrees(),
            angles.z.to_degrees(),
        )
    }

    /// Replaces the transform basis.
    pub(crate) fn set_basis(&mut self, xdir: Vec3, ydir: Vec3, zdir: Vec3) {
        for i in 0..3 {
            self.mat[i] = [xdir.x, xdir.y, xdir.z][i];
            self.mat[i + 4] = [ydir.x, ydir.y, ydir.z][i];
            self.mat[i + 8] = [zdir.x, zdir.y, zdir.z][i];
        }
    }

    /// Converts the transform rotation to quaternion components.
    pub(crate) fn to_quat_parts(&self) -> (f64, f64, f64, f64, Vec3) {
        let tx = self.mat[12];
        let ty = self.mat[13];
        let tz = self.mat[14];

        let trace = self.mat[0] + self.mat[5] + self.mat[10];
        if trace > 0.0 {
            let s = 0.5 / (trace + 1.0).sqrt();
            let qw = 0.25 / s;
            let qx = (self.mat[6] - self.mat[9]) * s;
            let qy = (self.mat[8] - self.mat[2]) * s;
            let qz = (self.mat[1] - self.mat[4]) * s;
            return (qw, qx, qy, qz, Vec3::new(tx, ty, tz));
        }

        if self.mat[0] > self.mat[5] && self.mat[0] > self.mat[10] {
            let s = 2.0 * (1.0 + self.mat[0] - self.mat[5] - self.mat[10]).sqrt();
            let qw = (self.mat[6] - self.mat[9]) / s;
            let qx = 0.25 * s;
            let qy = (self.mat[4] + self.mat[1]) / s;
            let qz = (self.mat[8] + self.mat[2]) / s;
            return (qw, qx, qy, qz, Vec3::new(tx, ty, tz));
        }

        if self.mat[5] > self.mat[10] {
            let s = 2.0 * (1.0 + self.mat[5] - self.mat[0] - self.mat[10]).sqrt();
            let qw = (self.mat[8] - self.mat[2]) / s;
            let qx = (self.mat[4] + self.mat[1]) / s;
            let qy = 0.25 * s;
            let qz = (self.mat[9] + self.mat[6]) / s;
            return (qw, qx, qy, qz, Vec3::new(tx, ty, tz));
        }

        let s = 2.0 * (1.0 + self.mat[10] - self.mat[0] - self.mat[5]).sqrt();
        let qw = (self.mat[1] - self.mat[4]) / s;
        let qx = (self.mat[8] + self.mat[2]) / s;
        let qy = (self.mat[9] + self.mat[6]) / s;
        let qz = 0.25 * s;
        (qw, qx, qy, qz, Vec3::new(tx, ty, tz))
    }
}
