//! Generates parameterized propeller geometry.

use js_sys::{Float32Array, Object, Uint32Array};
use crate::cross_section::{
    build_cross_section_points_from_type, resolve_shape_params_from_slice, CrossSectionType,
    SHAPE_PARAM_STRIDE,
};
use crate::curve::{Curve, CurveType};
use crate::math::{signed_area, Vec3, EPS};
use crate::mesh::{build_mesh, empty_mesh};
use crate::points::{
    ensure_closed_loop, normalize_points_chord_aligned, read_file_points, resample_points,
};
use crate::primitives::build_disk_mesh_data;

const AIRFOIL_PARAM_STRIDE: usize = SHAPE_PARAM_STRIDE;
const SECTION_PARAM_STRIDE: usize = 7;
const CURVE_COUNT: usize = 8;

const DEFAULT_DIAMETER: f32 = 30.0;
const DEFAULT_NUM_BLADES: f32 = 3.0;
const DEFAULT_ROTATE: f32 = 0.0;
const DEFAULT_BETA34: f32 = 20.0;
const DEFAULT_FEATHER: f32 = 0.0;
const DEFAULT_USE_BETA34: f32 = 1.0;
const DEFAULT_PRECONE: f32 = 0.0;
const DEFAULT_CONSTRUCT: f32 = 0.5;
const DEFAULT_FEATHER_AXIS: f32 = 0.5;
const DEFAULT_FEATHER_OFFSET: f32 = 0.0;
const DEFAULT_REVERSE: f32 = 0.0;
const DEFAULT_PROP_MODE: f32 = 0.0;
const DEFAULT_CYL_SECTIONS: f32 = 0.0;
const DEFAULT_FOLD_ANGLE: f32 = 0.0;
const DEFAULT_RAD_FOLD_AXIS: f32 = 0.2;
const DEFAULT_AXIAL_FOLD_AXIS: f32 = 0.0;
const DEFAULT_OFFSET_FOLD_AXIS: f32 = 0.0;
const DEFAULT_AZIMUTH_FOLD_DIR: f32 = 0.0;
const DEFAULT_ELEVATION_FOLD_DIR: f32 = 0.0;

/// Stores a 4-by-4 transformation matrix.
#[derive(Clone, Copy)]
struct Mat4 {
    m: [f32; 16],
}

impl Mat4 {
    /// Creates an identity value.
    fn identity() -> Self {
        let mut m = [0.0; 16];
        m[0] = 1.0;
        m[5] = 1.0;
        m[10] = 1.0;
        m[15] = 1.0;
        Self { m }
    }

    /// Post-multiplies this matrix by another transform.
    fn mul(&mut self, other: &Mat4) {
        let mut res = [0.0; 16];
        for i in 0..4 {
            for j in 0..4 {
                res[j * 4 + i] = self.m[i] * other.m[j * 4]
                    + self.m[4 + i] * other.m[j * 4 + 1]
                    + self.m[8 + i] * other.m[j * 4 + 2]
                    + self.m[12 + i] * other.m[j * 4 + 3];
            }
        }
        self.m = res;
    }

    /// Applies a translation.
    fn translate(&mut self, x: f32, y: f32, z: f32) {
        let mut t = Mat4::identity();
        t.m[12] = x;
        t.m[13] = y;
        t.m[14] = z;
        self.mul(&t);
    }


    /// Rotates the matrix around its x axis in degrees.
    fn rotate_x_deg(&mut self, ang_deg: f32) {
        let ang = ang_deg.to_radians();
        let ca = ang.cos();
        let sa = ang.sin();
        let mut t = Mat4::identity();
        t.m[5] = ca;
        t.m[6] = sa;
        t.m[9] = -sa;
        t.m[10] = ca;
        self.mul(&t);
    }

    /// Rotates the matrix around its y axis in degrees.
    fn rotate_y_deg(&mut self, ang_deg: f32) {
        let ang = ang_deg.to_radians();
        let ca = ang.cos();
        let sa = ang.sin();
        let mut t = Mat4::identity();
        t.m[0] = ca;
        t.m[2] = -sa;
        t.m[8] = sa;
        t.m[10] = ca;
        self.mul(&t);
    }

    /// Rotates the matrix around its z axis in degrees.
    fn rotate_z_deg(&mut self, ang_deg: f32) {
        let ang = ang_deg.to_radians();
        let ca = ang.cos();
        let sa = ang.sin();
        let mut t = Mat4::identity();
        t.m[0] = ca;
        t.m[1] = sa;
        t.m[4] = -sa;
        t.m[5] = ca;
        self.mul(&t);
    }

    /// Rotates the matrix around an axis in radians.
    fn rotate_axis_rad(&mut self, axis: Vec3, ang: f32) {
        let axis = axis.normalize_or(Vec3::new(0.0, 0.0, 1.0));
        let c = ang.cos();
        let s = ang.sin();
        let t = 1.0 - c;
        let mut m = Mat4::identity();
        m.m[0] = c + axis.x * axis.x * t;
        m.m[1] = axis.x * axis.y * t + axis.z * s;
        m.m[2] = axis.x * axis.z * t - axis.y * s;
        m.m[4] = axis.y * axis.x * t - axis.z * s;
        m.m[5] = c + axis.y * axis.y * t;
        m.m[6] = axis.y * axis.z * t + axis.x * s;
        m.m[8] = axis.z * axis.x * t + axis.y * s;
        m.m[9] = axis.z * axis.y * t - axis.x * s;
        m.m[10] = c + axis.z * axis.z * t;
        self.mul(&m);
    }


    /// Transforms the requested point.
    fn transform(&self, v: Vec3) -> Vec3 {
        Vec3::new(
            self.m[0] * v.x + self.m[4] * v.y + self.m[8] * v.z + self.m[12],
            self.m[1] * v.x + self.m[5] * v.y + self.m[9] * v.z + self.m[13],
            self.m[2] * v.x + self.m[6] * v.y + self.m[10] * v.z + self.m[14],
        )
    }

    /// Transforms the requested direction.
    fn transform_dir(&self, v: Vec3) -> Vec3 {
        Vec3::new(
            self.m[0] * v.x + self.m[4] * v.y + self.m[8] * v.z,
            self.m[1] * v.x + self.m[5] * v.y + self.m[9] * v.z,
            self.m[2] * v.x + self.m[6] * v.y + self.m[10] * v.z,
        )
    }
}

/// Returns a finite propeller parameter or its default.
fn get_param(params: &[f32], idx: usize, default: f32) -> f32 {
    params.get(idx).copied().unwrap_or(default)
}

/// Returns a finite value or its fallback.
fn to_finite(value: f32, default: f32) -> f32 {
    if value.is_finite() {
        value
    } else {
        default
    }
}

/// Linearly interpolates between two values.
fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

/// Shifts airfoil points relative to the leading edge.
fn apply_shift_le(points: &[(f32, f32)], shift: f32) -> Vec<(f32, f32)> {
    if points.len() < 3 {
        return points.to_vec();
    }
    if shift.abs() < 1.0e-5 {
        return points.to_vec();
    }
    let mut pts = points.to_vec();
    ensure_closed_loop(&mut pts);
    let unique = pts.len().saturating_sub(1);
    if unique < 2 {
        return pts;
    }
    let shift = shift.clamp(-1.9, 1.9);
    let mut cumulative = Vec::with_capacity(unique + 1);
    cumulative.push(0.0);
    let mut total = 0.0;
    for i in 0..unique {
        let p0 = pts[i];
        let p1 = pts[(i + 1) % unique];
        let dx = p1.0 - p0.0;
        let dz = p1.1 - p0.1;
        total += (dx * dx + dz * dz).sqrt();
        cumulative.push(total);
    }
    if total <= EPS {
        return pts;
    }
    let mut res = Vec::with_capacity(unique + 1);
    for i in 0..unique {
        let t_new = 4.0 * (i as f32) / (unique as f32);
        let t_old = if t_new <= 2.0 {
            t_new * (2.0 + shift) / 2.0
        } else {
            (2.0 + shift) + (t_new - 2.0) * (2.0 - shift) / 2.0
        };
        let target = (t_old / 4.0) * total;
        let mut idx = 0usize;
        while idx + 1 < cumulative.len() && cumulative[idx + 1] < target {
            idx += 1;
        }
        let seg_len = (cumulative[idx + 1] - cumulative[idx]).max(EPS);
        let mix = ((target - cumulative[idx]) / seg_len).clamp(0.0, 1.0);
        let p0 = pts[idx];
        let p1 = pts[(idx + 1) % unique];
        res.push((p0.0 + (p1.0 - p0.0) * mix, p0.1 + (p1.1 - p0.1) * mix));
    }
    if let Some(first) = res.first().copied() {
        res.push(first);
    }
    res
}

/// Stores the local transform for a propeller section.
struct SectionTransform {
    delta_x: f32,
    delta_y: f32,
    theta: f32,
    scale: f32,
    shift_le: f32,
}

/// Stores geometry and transforms for one propeller section.
struct SectionData {
    radius: f32,
    sect_divs: usize,
    transform: SectionTransform,
    is_circle: bool,
    base_points: Vec<(f32, f32)>,
}


/// Generates a propeller mesh from blade sections and design curves.
pub(crate) fn generate_prop_mesh(
    section_types: Uint32Array,
    section_params: Float32Array,
    section_airfoil_params: Float32Array,
    section_file_points: Float32Array,
    section_file_point_counts: Uint32Array,
    section_count: u32,
    chord_divs: u32,
    curve_types: Uint32Array,
    curve_point_counts: Uint32Array,
    curve_points: Float32Array,
    prop_params: Float32Array,
) -> Object {
    let prop_vals = prop_params.to_vec();
    let diameter = to_finite(get_param(&prop_vals, 0, DEFAULT_DIAMETER), DEFAULT_DIAMETER);
    if !diameter.is_finite() {
        return empty_mesh();
    }
    let radius = (diameter * 0.5).max(0.05);
    let num_blades = to_finite(get_param(&prop_vals, 1, DEFAULT_NUM_BLADES), DEFAULT_NUM_BLADES)
        .round()
        .max(1.0) as usize;
    let rotate = to_finite(get_param(&prop_vals, 2, DEFAULT_ROTATE), DEFAULT_ROTATE);
    let beta34 = to_finite(get_param(&prop_vals, 3, DEFAULT_BETA34), DEFAULT_BETA34);
    let feather_input = to_finite(get_param(&prop_vals, 4, DEFAULT_FEATHER), DEFAULT_FEATHER);
    let use_beta34 = get_param(&prop_vals, 5, DEFAULT_USE_BETA34) != 0.0;
    let precone = to_finite(get_param(&prop_vals, 6, DEFAULT_PRECONE), DEFAULT_PRECONE);
    let construct = to_finite(get_param(&prop_vals, 7, DEFAULT_CONSTRUCT), DEFAULT_CONSTRUCT);
    let feather_axis =
        to_finite(get_param(&prop_vals, 8, DEFAULT_FEATHER_AXIS), DEFAULT_FEATHER_AXIS);
    let feather_offset =
        to_finite(get_param(&prop_vals, 9, DEFAULT_FEATHER_OFFSET), DEFAULT_FEATHER_OFFSET);
    let reverse = get_param(&prop_vals, 10, DEFAULT_REVERSE) != 0.0;
    let prop_mode = to_finite(get_param(&prop_vals, 11, DEFAULT_PROP_MODE), DEFAULT_PROP_MODE);
    let cylindrical_sections = get_param(&prop_vals, 12, DEFAULT_CYL_SECTIONS) != 0.0;
    let fold_angle = to_finite(get_param(&prop_vals, 13, DEFAULT_FOLD_ANGLE), DEFAULT_FOLD_ANGLE);
    let rad_fold_axis =
        to_finite(get_param(&prop_vals, 14, DEFAULT_RAD_FOLD_AXIS), DEFAULT_RAD_FOLD_AXIS);
    let axial_fold_axis =
        to_finite(get_param(&prop_vals, 15, DEFAULT_AXIAL_FOLD_AXIS), DEFAULT_AXIAL_FOLD_AXIS);
    let offset_fold_axis =
        to_finite(get_param(&prop_vals, 16, DEFAULT_OFFSET_FOLD_AXIS), DEFAULT_OFFSET_FOLD_AXIS);
    let azimuth_fold_dir = to_finite(
        get_param(&prop_vals, 17, DEFAULT_AZIMUTH_FOLD_DIR),
        DEFAULT_AZIMUTH_FOLD_DIR,
    );
    let elevation_fold_dir = to_finite(
        get_param(&prop_vals, 18, DEFAULT_ELEVATION_FOLD_DIR),
        DEFAULT_ELEVATION_FOLD_DIR,
    );

    let rev = if reverse { -1.0 } else { 1.0 };
    let include_blades = prop_mode <= 1.0;
    let include_disk = prop_mode >= 1.0;

    let mut positions: Vec<f32> = Vec::new();
    let mut indices: Vec<u32> = Vec::new();

    let raw_curve_types = curve_types.to_vec();
    let raw_curve_counts = curve_point_counts.to_vec();
    let raw_curve_points = curve_points.to_vec();
    if raw_curve_types.len() < CURVE_COUNT || raw_curve_counts.len() < CURVE_COUNT {
        return empty_mesh();
    }
    let mut curves = Vec::with_capacity(CURVE_COUNT);
    let mut cursor = 0usize;
    for i in 0..CURVE_COUNT {
        let count = raw_curve_counts[i] as usize;
        let end = cursor + count * 2;
        if end > raw_curve_points.len() {
            return empty_mesh();
        }
        let mut pts = Vec::with_capacity(count);
        for j in 0..count {
            let base = cursor + j * 2;
            let r = raw_curve_points[base];
            let v = raw_curve_points[base + 1];
            pts.push((r, v));
        }
        cursor = end;
        let kind = CurveType::from_u32(raw_curve_types[i]);
        curves.push(Curve::new(kind, pts));
    }
    if cursor != raw_curve_points.len() {
        return empty_mesh();
    }

    let chord_curve = &curves[0];
    let twist_curve = &curves[1];
    let rake_curve = &curves[2];
    let skew_curve = &curves[3];
    let sweep_curve = &curves[4];
    let axial_curve = &curves[5];
    let tangential_curve = &curves[6];
    let thickness_curve = &curves[7];

    let blade_count = num_blades;
    let mut resolved_angles = vec![0.0; blade_count];
    for i in 0..blade_count {
        resolved_angles[i] = 360.0 * (i as f32) / (blade_count as f32);
    }

    if include_blades {
        let section_count = section_count.max(2) as usize;
        let raw_section_types = section_types.to_vec();
        let raw_section_params = section_params.to_vec();
        let raw_section_airfoil_params = section_airfoil_params.to_vec();
        let raw_file_points = section_file_points.to_vec();
        let raw_file_counts = section_file_point_counts.to_vec();

        if raw_section_params.len() < section_count * SECTION_PARAM_STRIDE
            || raw_section_airfoil_params.len() < section_count * AIRFOIL_PARAM_STRIDE
        {
            return empty_mesh();
        }

        let mut sections: Vec<SectionData> = Vec::with_capacity(section_count);
        let mut file_cursor = 0usize;
        let mut ref_sign = 0.0;

        for i in 0..section_count {
            let type_id = raw_section_types.get(i).copied().unwrap_or(0);
            let cross_section_type = CrossSectionType::from_u32(type_id);
            let base = i * SECTION_PARAM_STRIDE;
            let radius_frac = raw_section_params[base];
            let sect_utess = raw_section_params[base + 1];
            let delta_x = raw_section_params[base + 2];
            let delta_y = raw_section_params[base + 3];
            let theta = raw_section_params[base + 4];
            let scale = raw_section_params[base + 5];
            let shift_le = raw_section_params[base + 6];

            let param_base = i * AIRFOIL_PARAM_STRIDE;
            let params = resolve_shape_params_from_slice(
                raw_section_airfoil_params
                    .get(param_base..param_base + AIRFOIL_PARAM_STRIDE)
                    .unwrap_or(&[]),
            );

            let file_count = raw_file_counts.get(i).copied().unwrap_or(0) as usize;
            let mut file_pts =
                match read_file_points(&raw_file_points, &mut file_cursor, file_count) {
                    Some(points) => points,
                    None => return empty_mesh(),
                };
            if !matches!(
                cross_section_type,
                CrossSectionType::FileAirfoil
                    | CrossSectionType::CstAirfoil
                    | CrossSectionType::FileFuse
                    | CrossSectionType::EditCurve
            ) || file_count == 0
            {
                file_pts.clear();
            }

            let pts = build_cross_section_points_from_type(
                cross_section_type,
                chord_divs.max(4),
                params,
                &file_pts,
            );
            if pts.len() < 2 {
                return empty_mesh();
            }
            if i == 0 {
                ref_sign = signed_area(&pts);
            }
            let normalized = normalize_points_chord_aligned(&pts, ref_sign, true);

            sections.push(SectionData {
                radius: radius_frac.clamp(0.0, 1.0),
                sect_divs: sect_utess.round().max(1.0) as usize,
                transform: SectionTransform {
                    delta_x: to_finite(delta_x, 0.0),
                    delta_y: to_finite(delta_y, 0.0),
                    theta: to_finite(theta, 0.0),
                    scale: to_finite(scale, 1.0).max(0.01),
                    shift_le: to_finite(shift_le, 0.0),
                },
                is_circle: matches!(cross_section_type, CrossSectionType::Circle),
                base_points: normalized,
            });
        }
        if file_cursor != raw_file_points.len() {
            return empty_mesh();
        }

        sections.sort_by(|a, b| {
            a.radius
                .partial_cmp(&b.radius)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        if sections.len() < 2 {
            return empty_mesh();
        }

        let mut max_points = sections.iter().map(|s| s.base_points.len()).max().unwrap_or(0);
        max_points = max_points.max(4);
        for section in sections.iter_mut() {
            section.base_points = resample_points(&section.base_points, max_points);
        }

        let r_first = sections.first().unwrap().radius;
        let r_last = sections.last().unwrap().radius.max(r_first + EPS);
        let root_chord = chord_curve.eval(r_first) * radius;
        let root_twist = twist_curve.eval(r_first);
        let root_twist_rad = root_twist.to_radians();
        let sin_root = root_twist_rad.sin();
        let cos_root = root_twist_rad.cos();

        let feather = if use_beta34 {
            if r_first <= 0.75 {
                beta34 - twist_curve.eval(0.75)
            } else {
                beta34
            }
        } else {
            feather_input
        };

        let mut feather_mat = Mat4::identity();
        feather_mat.translate(0.0, 0.0, root_chord * feather_offset);
        feather_mat.rotate_y_deg(rev * feather);

        let mut fold_axis_mat = Mat4::identity();
        fold_axis_mat.rotate_y_deg(azimuth_fold_dir);
        fold_axis_mat.rotate_x_deg(elevation_fold_dir);
        let fold_axis = fold_axis_mat.transform_dir(Vec3::new(0.0, 0.0, 1.0));
        let fold_origin = Vec3::new(
            axial_fold_axis * radius,
            rad_fold_axis * radius,
            offset_fold_axis * radius,
        );

        let total_rows = sections
            .iter()
            .take(sections.len() - 1)
            .fold(1usize, |acc, s| acc + s.sect_divs.max(1));
        let mut base_positions: Vec<Vec3> = Vec::with_capacity(total_rows * max_points);

        for i in 0..(sections.len() - 1) {
            let s0 = &sections[i];
            let s1 = &sections[i + 1];
            let divs = s0.sect_divs.max(1);
            for step in 0..=divs {
                if i > 0 && step == 0 {
                    continue;
                }
                let frac = step as f32 / divs as f32;
                let r = lerp(s0.radius, s1.radius, frac);
                let r = r.clamp(r_first, r_last);
                let chord = chord_curve.eval(r) * radius;
                let twist = twist_curve.eval(r);
                let rake = rake_curve.eval(r) * radius;
                let skew = skew_curve.eval(r) * radius;
                let sweep = sweep_curve.eval(r);
                let axial = axial_curve.eval(r) * radius;
                let tangential = tangential_curve.eval(r) * radius;
                let rake_dt = rake_curve.eval_deriv(r);
                let axial_dt = axial_curve.eval_deriv(r);
                let z_rotate = (-rake_dt - axial_dt).atan().to_degrees();
                let thickness = thickness_curve.eval(r).max(0.0);

                let delta_x = lerp(s0.transform.delta_x, s1.transform.delta_x, frac);
                let delta_y = lerp(s0.transform.delta_y, s1.transform.delta_y, frac);
                let theta = lerp(s0.transform.theta, s1.transform.theta, frac);
                let scale = lerp(s0.transform.scale, s1.transform.scale, frac).max(0.01);
                let shift_le = lerp(s0.transform.shift_le, s1.transform.shift_le, frac);

                let mut row_points: Vec<(f32, f32)> = Vec::with_capacity(max_points);
                for p in 0..max_points {
                    let (x0, z0) = s0.base_points[p];
                    let (x1, z1) = s1.base_points[p];
                    row_points.push((lerp(x0, x1, frac), lerp(z0, z1, frac)));
                }

                let mut min_z = row_points[0].1;
                let mut max_z = row_points[0].1;
                for &(_, z) in row_points.iter() {
                    if z < min_z {
                        min_z = z;
                    }
                    if z > max_z {
                        max_z = z;
                    }
                }
                let skip_thickness = if s0.is_circle && s1.is_circle {
                    true
                } else if s0.is_circle && step == 0 {
                    true
                } else if s1.is_circle && step == divs {
                    true
                } else {
                    false
                };

                if !skip_thickness {
                    let base_thickness = (max_z - min_z).abs().max(EPS);
                    let thickness_scale = if base_thickness > EPS {
                        thickness / base_thickness
                    } else {
                        1.0
                    };

                    for point in row_points.iter_mut() {
                        point.1 *= thickness_scale;
                    }
                }

                let theta_rad = theta.to_radians();
                let ctheta = theta_rad.cos();
                let stheta = theta_rad.sin();

                for point in row_points.iter_mut() {
                    let mut x = point.0 * scale;
                    let mut z = point.1 * scale;
                    let xr = x * ctheta - z * stheta;
                    let zr = x * stheta + z * ctheta;
                    x = xr + delta_x;
                    z = zr + delta_y;
                    point.0 = x;
                    point.1 = z;
                }

                let row_points = if shift_le.abs() > 1.0e-5 {
                    apply_shift_le(&row_points, shift_le)
                } else {
                    row_points
                };

                let xb = root_chord * (0.5 - feather_axis);
                let xc = -root_chord * (0.5 - construct);
                let mut pos_mat = Mat4::identity();
                pos_mat.translate(xb * sin_root, 0.0, rev * xb * cos_root);
                pos_mat.rotate_x_deg(rev * sweep);
                pos_mat.translate(0.0, r * radius, 0.0);
                pos_mat.translate(xc * sin_root, 0.0, rev * xc * cos_root);
                pos_mat.translate(axial, 0.0, rev * tangential);
                pos_mat.rotate_y_deg(rev * twist);
                pos_mat.translate(rake, 0.0, rev * skew);
                pos_mat.rotate_z_deg(z_rotate);
                pos_mat.translate(0.0, 0.0, rev * chord * (0.5 - construct));

                for (mut x, z) in row_points.into_iter() {
                    if reverse {
                        x = 1.0 - x;
                    }
                    let x_scaled = x * chord;
                    let z_scaled = z * chord;
                    let mut v = Vec3::new(z_scaled, 0.0, x_scaled - 0.5 * chord);
                    v = pos_mat.transform(v);
                    if cylindrical_sections {
                        let radial = (v.y * v.y + v.z * v.z).sqrt();
                        if radial > EPS {
                            let target = r * radius;
                            let scale = target / radial;
                            v.y *= scale;
                            v.z *= scale;
                        }
                    }
                    v = feather_mat.transform(v);
                    base_positions.push(v);
                }
            }
        }

        let row_count = total_rows.max(2);
        if row_count < 2 || max_points < 2 {
            return empty_mesh();
        }
        let base_vertex_count = base_positions.len();
        let mut base_indices = Vec::with_capacity((row_count - 1) * (max_points - 1) * 6);
        for row in 0..(row_count - 1) {
            let row_start = row * max_points;
            let next_row = (row + 1) * max_points;
            for i in 0..(max_points - 1) {
                let a = (row_start + i) as u32;
                let b = (next_row + i) as u32;
                let c = (next_row + i + 1) as u32;
                let d = (row_start + i + 1) as u32;
                if reverse {
                    base_indices.extend_from_slice(&[a, c, b, a, d, c]);
                } else {
                    base_indices.extend_from_slice(&[a, b, c, a, c, d]);
                }
            }
        }

        positions.reserve(base_vertex_count * blade_count * 3);
        indices.reserve(base_indices.len() * blade_count);

        for blade_idx in 0..blade_count {
            let fold = fold_angle;
            let mut rigid = Mat4::identity();
            rigid.rotate_x_deg(-rev * rotate);
            rigid.rotate_z_deg(precone);
            rigid.translate(fold_origin.x, fold_origin.y, fold_origin.z);
            rigid.rotate_axis_rad(fold_axis, fold.to_radians());
            rigid.translate(-fold_origin.x, -fold_origin.y, -fold_origin.z);

            let mut azim = Mat4::identity();
            azim.rotate_x_deg(-rev * resolved_angles[blade_idx]);

            let vert_offset = (positions.len() / 3) as u32;
            for v in base_positions.iter().copied() {
                let v = rigid.transform(v);
                let v = azim.transform(v);
                positions.extend_from_slice(&[v.x, v.y, v.z]);
            }
            for idx in base_indices.iter().copied() {
                indices.push(idx + vert_offset);
            }
        }
    }

    if include_disk {
        let (disk_positions, disk_indices) = build_disk_mesh_data(radius);
        let offset = (positions.len() / 3) as u32;
        positions.extend_from_slice(&disk_positions);
        for idx in disk_indices {
            indices.push(idx + offset);
        }
    }

    build_mesh(positions, indices)
}
