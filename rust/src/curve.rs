//! Evaluates scalar design curves and their derivatives.

use crate::math::{
    cubic_bezier_scalar, cubic_bezier_scalar_deriv, cubic_hermite_scalar,
    cubic_hermite_scalar_deriv, EPS,
};

/// Lists supported curve interpolation types.
#[derive(Clone, Copy)]
pub enum CurveType {
    Linear,
    PchipMonotone,
    CeditBezier,
}

impl CurveType {
    /// Converts a numeric identifier to its enum value.
    pub fn from_u32(value: u32) -> Self {
        match value {
            1 => CurveType::PchipMonotone,
            2 | 3 => CurveType::CeditBezier,
            _ => CurveType::Linear,
        }
    }
}

/// Stores a scalar design curve and its ordered control points.
pub struct Curve {
    kind: CurveType,
    points: Vec<(f32, f32)>,
    pchip_tangents: Vec<f32>,
}

/// Checks whether editable-curve handles are fixed.
fn is_cedit_handle_fixed(r0: f32, r1: f32, r2: f32, r3: f32) -> bool {
    let h = r3 - r0;
    if h.abs() < EPS {
        return true;
    }
    let expected1 = r0 + h / 3.0;
    let expected2 = r3 - h / 3.0;
    let tol = EPS * 10.0;
    (r1 - expected1).abs() <= tol && (r2 - expected2).abs() <= tol
}

/// Solves the Bezier parameter for an editable curve coordinate.
fn solve_cedit_t(x: f32, r0: f32, r1: f32, r2: f32, r3: f32) -> f32 {
    if (r3 - r0).abs() < EPS {
        return 0.0;
    }
    let ascending = r3 >= r0;
    let mut low = 0.0f32;
    let mut high = 1.0f32;
    for _ in 0..24 {
        let mid = (low + high) * 0.5;
        let xm = cubic_bezier_scalar(r0, r1, r2, r3, mid);
        if (xm < x) == ascending {
            low = mid;
        } else {
            high = mid;
        }
    }
    (low + high) * 0.5
}

impl Curve {
    /// Creates a new value.
    pub fn new(kind: CurveType, mut points: Vec<(f32, f32)>) -> Self {
        points.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        let pchip_tangents = if matches!(kind, CurveType::PchipMonotone) {
            compute_pchip_monotone_tangents(&points)
        } else {
            Vec::new()
        };
        Self {
            kind,
            points,
            pchip_tangents,
        }
    }

    /// Evaluates the value at the requested parameter.
    pub fn eval(&self, x: f32) -> f32 {
        if self.points.is_empty() {
            return 0.0;
        }
        if self.points.len() == 1 {
            return self.points[0].1;
        }
        let (first_x, first_y) = self.points[0];
        let (last_x, last_y) = *self.points.last().unwrap();
        if x <= first_x {
            return first_y;
        }
        if x >= last_x {
            return last_y;
        }
        let idx = find_segment_index(x, &self.points);
        let (x0, y0) = self.points[idx];
        let (x1, y1) = self.points[idx + 1];
        let h = x1 - x0;
        if h.abs() < EPS {
            return y0;
        }
        let t = (x - x0) / h;
        match self.kind {
            CurveType::Linear => y0 + (y1 - y0) * t,
            CurveType::PchipMonotone => {
                let m0 = self.pchip_tangents[idx];
                let m1 = self.pchip_tangents[idx + 1];
                cubic_hermite_scalar(y0, y1, m0, m1, h, t)
            }
            CurveType::CeditBezier => {
                let seg = (idx / 3) * 3;
                if seg + 3 >= self.points.len() {
                    return y0 + (y1 - y0) * t;
                }
                let r0 = self.points[seg].0;
                let r1 = self.points[seg + 1].0;
                let r2 = self.points[seg + 2].0;
                let r3 = self.points[seg + 3].0;
                let denom = (r3 - r0).abs().max(EPS);
                let u = if is_cedit_handle_fixed(r0, r1, r2, r3) {
                    ((x - r0) / denom).clamp(0.0, 1.0)
                } else {
                    solve_cedit_t(x, r0, r1, r2, r3)
                };
                let v0 = self.points[seg].1;
                let v1 = self.points[seg + 1].1;
                let v2 = self.points[seg + 2].1;
                let v3 = self.points[seg + 3].1;
                cubic_bezier_scalar(v0, v1, v2, v3, u)
            }
        }
    }

    /// Evaluates the derivative at the requested parameter.
    pub fn eval_deriv(&self, x: f32) -> f32 {
        if self.points.len() < 2 {
            return 0.0;
        }
        let (first_x, _) = self.points[0];
        let (last_x, _) = *self.points.last().unwrap();
        if x <= first_x {
            return self.segment_linear_slope(0);
        }
        if x >= last_x {
            return self.segment_linear_slope(self.points.len() - 2);
        }
        let idx = find_segment_index(x, &self.points);
        match self.kind {
            CurveType::Linear => self.segment_linear_slope(idx),
            CurveType::PchipMonotone => {
                let (x0, y0) = self.points[idx];
                let (x1, y1) = self.points[idx + 1];
                let h = (x1 - x0).abs().max(EPS);
                let t = ((x - x0) / h).clamp(0.0, 1.0);
                let m0 = self.pchip_tangents[idx];
                let m1 = self.pchip_tangents[idx + 1];
                cubic_hermite_scalar_deriv(y0, y1, m0, m1, h, t)
            }
            CurveType::CeditBezier => {
                let seg = (idx / 3) * 3;
                if seg + 3 >= self.points.len() {
                    return self.segment_linear_slope(idx);
                }
                let r0 = self.points[seg].0;
                let r1 = self.points[seg + 1].0;
                let r2 = self.points[seg + 2].0;
                let r3 = self.points[seg + 3].0;
                let denom = (r3 - r0).abs().max(EPS);
                let fixed = is_cedit_handle_fixed(r0, r1, r2, r3);
                let u = if fixed {
                    ((x - r0) / denom).clamp(0.0, 1.0)
                } else {
                    solve_cedit_t(x, r0, r1, r2, r3)
                };
                let v0 = self.points[seg].1;
                let v1 = self.points[seg + 1].1;
                let v2 = self.points[seg + 2].1;
                let v3 = self.points[seg + 3].1;
                if fixed {
                    cubic_bezier_scalar_deriv(v0, v1, v2, v3, u) / denom
                } else {
                    let dx = cubic_bezier_scalar_deriv(r0, r1, r2, r3, u);
                    if dx.abs() < EPS {
                        return 0.0;
                    }
                    cubic_bezier_scalar_deriv(v0, v1, v2, v3, u) / dx
                }
            }
        }
    }

    /// Computes the slope of one linear curve segment.
    fn segment_linear_slope(&self, idx: usize) -> f32 {
        let (x0, y0) = self.points[idx];
        let (x1, y1) = self.points[idx + 1];
        let h = (x1 - x0).abs().max(EPS);
        (y1 - y0) / h
    }
}

/// Finds the curve segment containing a parameter.
fn find_segment_index(x: f32, points: &[(f32, f32)]) -> usize {
    let mut low = 0usize;
    let mut high = points.len() - 1;
    while high - low > 1 {
        let mid = (low + high) / 2;
        if x < points[mid].0 {
            high = mid;
        } else {
            low = mid;
        }
    }
    low
}

/// Computes monotone PCHIP tangents for curve points.
fn compute_pchip_monotone_tangents(points: &[(f32, f32)]) -> Vec<f32> {
    let n = points.len();
    let mut tangents = vec![0.0; n];
    if n < 2 {
        return tangents;
    }
    let mut h = vec![0.0; n - 1];
    let mut delta = vec![0.0; n - 1];
    for i in 0..(n - 1) {
        h[i] = points[i + 1].0 - points[i].0;
        if h[i].abs() > EPS {
            delta[i] = (points[i + 1].1 - points[i].1) / h[i];
        } else {
            delta[i] = 0.0;
        }
    }
    if n == 2 {
        tangents[0] = delta[0];
        tangents[1] = delta[0];
        return tangents;
    }
    let endpoint_tangent = |h0: f32, h1: f32, d0: f32, d1: f32| {
        let mut slope = ((2.0 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
        if slope.signum() != d0.signum() {
            slope = 0.0;
        } else if d0.signum() != d1.signum() && slope.abs() > (3.0 * d0).abs() {
            slope = 3.0 * d0;
        }
        slope
    };
    tangents[0] = endpoint_tangent(h[0], h[1], delta[0], delta[1]);
    for i in 1..(n - 1) {
        if delta[i - 1] == 0.0 || delta[i] == 0.0 || delta[i - 1].signum() != delta[i].signum()
        {
            tangents[i] = 0.0;
        } else {
            let w1 = 2.0 * h[i] + h[i - 1];
            let w2 = h[i] + 2.0 * h[i - 1];
            tangents[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
        }
    }
    tangents[n - 1] =
        endpoint_tangent(h[n - 2], h[n - 3], delta[n - 2], delta[n - 3]);
    tangents
}
