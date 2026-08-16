//! Generates skinned fuselage meshes from cross-section stations.

use js_sys::{Float32Array, Object, Uint32Array};
use wasm_bindgen::JsValue;
use std::f32::consts::PI;

use crate::cross_section::{
    build_cross_section_points_from_type, compute_section_cardinals, resolve_shape_params_from_slice,
    CrossSectionType, LoopSample, ShapeParams, SHAPE_PARAM_STRIDE,
};
use crate::math::{
    cubic_hermite_vec3, quintic_hermite_vec3, rotate_vector, signed_angle, signed_area, EPS,
    Spline4, Vec3,
};
use crate::mesh::empty_mesh;
use crate::points::{
    ensure_closed_loop, normalize_points_aniso_aligned, read_file_points, resample_sections,
    resample_points,
};

/// Stores sampled fuselage-section geometry and skinning values.
struct SectionInfo {
    points: Vec<Vec3>,
    radial: Vec<Vec3>,
    tangent: Vec<Vec3>,
    param_u: Vec<f32>,
    scale: f32,
}

/// Interpolates a three-dimensional loop sample.
fn sample_vec3(values: &[Vec3], sample: LoopSample) -> Vec3 {
    if values.is_empty() {
        return Vec3::new(0.0, 0.0, 0.0);
    }
    let idx = sample.idx.min(values.len() - 1);
    let next = if idx + 1 < values.len() { idx + 1 } else { idx };
    if sample.t <= 0.0 || idx == next {
        return values[idx];
    }
    values[idx]
        .mul(1.0 - sample.t)
        .add(values[next].mul(sample.t))
}

/// Computes fuselage skinning curvature from angle and strength.
fn compute_angle_slew_strength_curvature(
    tan: Vec3,
    uu: Vec3,
    wdir: Vec3,
    updir: Vec3,
) -> (f32, f32, f32, f32) {
    let theta = (PI * 0.5) - signed_angle(tan, wdir, updir);
    let phi = signed_angle(updir, tan, wdir) - (PI * 0.5);
    let strength = tan.length();
    let mut normal = rotate_vector(wdir, updir, theta);
    normal = rotate_vector(normal, wdir, phi);
    let uu_dot = uu.dot(normal);
    let sign = if uu_dot.abs() < EPS { 0.0 } else { uu_dot.signum() };
    let curvature = -(uu.length() * sign);
    (theta, phi, strength, curvature)
}

/// Generates a fuselage mesh from cross-section stations.
pub(crate) fn generate_fuselage_mesh_with_sections(
    xsec_types: Uint32Array,
    xsec_shape_params: Float32Array,
    xsec_file_points: Float32Array,
    xsec_file_point_counts: Uint32Array,
    xsec_count: u32,
    chord_divs: u32,
    xsec_params: Float32Array,
    span_divs: Uint32Array,
    skin_values: Float32Array,
    skin_flags: Uint32Array,
) -> Object {
    let xsec_count = xsec_count.max(2) as usize;

    let raw_xsec_types = xsec_types.to_vec();
    let raw_xsec_shape_params = xsec_shape_params.to_vec();
    let raw_file_points = xsec_file_points.to_vec();
    let raw_file_counts = xsec_file_point_counts.to_vec();
    let raw_xsec_params = xsec_params.to_vec();
    let raw_span_divs = span_divs.to_vec();
    let raw_skin_values = skin_values.to_vec();
    let raw_skin_flags = skin_flags.to_vec();

    let usable_sections = xsec_count;
    if usable_sections < 2 {
        return empty_mesh();
    }

    let xsec_stride = 5;
    if raw_xsec_params.len() < usable_sections * xsec_stride {
        return empty_mesh();
    }

    let usable_segments = usable_sections - 1;
    if usable_segments == 0 {
        return empty_mesh();
    }

    let mut xsec_sections: Vec<Vec<(f32, f32)>> = Vec::with_capacity(usable_sections);
    let mut file_cursor = 0usize;
    for s in 0..usable_sections {
        let type_id = raw_xsec_types.get(s).copied().unwrap_or(0);
        let cross_section_type = CrossSectionType::from_u32(type_id);
        let shape_base = s * SHAPE_PARAM_STRIDE;
        let params = resolve_shape_params_from_slice(
            raw_xsec_shape_params
                .get(shape_base..shape_base + SHAPE_PARAM_STRIDE)
                .unwrap_or(&[]),
        );

        let file_count = raw_file_counts.get(s).copied().unwrap_or(0) as usize;
        let mut file_pts = match read_file_points(&raw_file_points, &mut file_cursor, file_count) {
            Some(points) => points,
            None => return empty_mesh(),
        };
        if !matches!(
            cross_section_type,
            CrossSectionType::FileAirfoil
                | CrossSectionType::FileFuse
                | CrossSectionType::EditCurve
                | CrossSectionType::CstAirfoil
        ) || file_count == 0
        {
            file_pts.clear();
        }

        let pts =
            build_cross_section_points_from_type(cross_section_type, chord_divs, params, &file_pts);
        if pts.len() < 2 {
            return empty_mesh();
        }
        xsec_sections.push(pts);
    }
    if file_cursor != raw_file_points.len() {
        return empty_mesh();
    }

    let mut ref_sign = 0.0;
    for section in &xsec_sections {
        let area = signed_area(section);
        if area.abs() > EPS {
            ref_sign = area;
            break;
        }
    }
    let mut normalized = Vec::with_capacity(usable_sections);
    for xsec_section in xsec_sections {
        let section_norm = normalize_points_aniso_aligned(&xsec_section, ref_sign, true);
        normalized.push(section_norm);
    }
    let max_points = resample_sections(&mut normalized, 4);
    if max_points < 2 {
        return empty_mesh();
    }

    let mut xsecs: Vec<(f32, f32, f32, f32, f32)> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let base = i * xsec_stride;
        let x = raw_xsec_params[base];
        let width = raw_xsec_params[base + 1];
        let height = raw_xsec_params[base + 2];
        let y = raw_xsec_params[base + 3];
        let z = raw_xsec_params[base + 4];
        xsecs.push((x, width, height, y, z));
    }

    let mut xsec_types_vec: Vec<CrossSectionType> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let type_id = raw_xsec_types.get(i).copied().unwrap_or(0);
        xsec_types_vec.push(CrossSectionType::from_u32(type_id));
    }

    let mut shape_params: Vec<ShapeParams> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let base = i * SHAPE_PARAM_STRIDE;
        let params = resolve_shape_params_from_slice(
            raw_xsec_shape_params
                .get(base..base + SHAPE_PARAM_STRIDE)
                .unwrap_or(&[]),
        );
        shape_params.push(ShapeParams {
            super_n: params.super_n.max(0.1),
            rounded_radius: params.rounded_radius,
        });
    }

    let mut scaled_sections: Vec<Vec<(f32, f32)>> = Vec::with_capacity(usable_sections);
    for (i, section) in normalized.iter().enumerate() {
        let (_, width, height, y_offset, z_offset) = xsecs[i];
        let scale_y = if width.abs() > EPS { width } else { 0.0 };
        let scale_z = height;
        let mut pts = Vec::with_capacity(section.len());
        for (x_norm, z_norm) in section.iter().copied() {
            let y = (x_norm - 0.5) * scale_y + y_offset;
            let z = z_norm * scale_z + z_offset;
            pts.push((y, z));
        }
        scaled_sections.push(pts);
    }
    let mut cardinal_samples: Vec<Option<[LoopSample; 4]>> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let (_, width, height, y_offset, z_offset) = xsecs[i];
        scaled_sections[i] = resample_points(&scaled_sections[i], max_points);
        ensure_closed_loop(&mut scaled_sections[i]);
        let cardinals = compute_section_cardinals(
            &scaled_sections[i],
            (y_offset, z_offset),
            xsec_types_vec[i],
            width,
            height,
            shape_params[i],
        );
        cardinal_samples.push(cardinals);
    }

    let mut scale_vec: Vec<f32> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let mut scale_l: Option<f32> = None;
        let mut scale_r: Option<f32> = None;
        let (x, width, height, y, z) = xsecs[i];

        if i > 0 {
            let (px, pwidth, pheight, py, pz) = xsecs[i - 1];
            let dx = x - px;
            let dy = y - py;
            let dz = z - pz;
            let dr = 0.5 * (height - pheight);
            let dw = 0.5 * (width - pwidth);
            let mut dr_sq = dr * dr;
            let dw_sq = dw * dw;
            if dw_sq > dr_sq {
                dr_sq = dw_sq;
            }
            scale_l = Some((dx * dx + dy * dy + dz * dz + dr_sq).sqrt());
        }
        if i + 1 < usable_sections {
            let (nx, nwidth, nheight, ny, nz) = xsecs[i + 1];
            let dx = nx - x;
            let dy = ny - y;
            let dz = nz - z;
            let dr = 0.5 * (nheight - height);
            let dw = 0.5 * (nwidth - width);
            let mut dr_sq = dr * dr;
            let dw_sq = dw * dw;
            if dw_sq > dr_sq {
                dr_sq = dw_sq;
            }
            scale_r = Some((dx * dx + dy * dy + dz * dz + dr_sq).sqrt());
        }

        let scale = match (scale_l, scale_r) {
            (Some(l), Some(r)) => l.min(r),
            (Some(l), None) => l,
            (None, Some(r)) => r,
            (None, None) => 1.0,
        };
        scale_vec.push(scale.max(1.0e-4));
    }

    let axial = Vec3::new(1.0, 0.0, 0.0);
    let mut sections: Vec<SectionInfo> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let (x, _, _, y_offset, z_offset) = xsecs[i];
        let section_points = &scaled_sections[i];
        let mut param_u = Vec::with_capacity(section_points.len());
        for (idx, (y, z)) in section_points.iter().copied().enumerate() {
            let dy = y - y_offset;
            let dz = z - z_offset;
            if dy.abs() < EPS && dz.abs() < EPS {
                param_u.push(0.0);
                continue;
            }
            let angle = dz.atan2(dy);
            let mut u = (-angle / (2.0 * PI)) * 4.0;
            if u < 0.0 {
                u += 4.0;
            }
            if idx + 1 == section_points.len() {
                param_u.push(4.0);
            } else {
                param_u.push(u);
            }
        }
        let mut points = Vec::with_capacity(max_points);
        let mut radial = Vec::with_capacity(max_points);
        let mut tangent = Vec::with_capacity(max_points);
        for (y, z) in section_points.iter().copied() {
            let dy = y - y_offset;
            let dz = z - z_offset;
            let radial_vec = Vec3::new(0.0, dy, dz).normalize_or(Vec3::new(0.0, 1.0, 0.0));
            let tangent_vec = radial_vec.cross(axial).normalize_or(Vec3::new(0.0, 0.0, 1.0));
            points.push(Vec3::new(x, y, z));
            radial.push(radial_vec);
            tangent.push(tangent_vec);
        }
        sections.push(SectionInfo {
            points,
            radial,
            tangent,
            param_u,
            scale: scale_vec[i],
        });
    }

    let mut degenerate = vec![false; usable_sections];
    for i in 0..usable_sections {
        let (_, width, height, _, _) = xsecs[i];
        degenerate[i] =
            xsec_types_vec[i].is_point() || (width.abs() < EPS && height.abs() < EPS);
    }
    for i in 0..usable_sections {
        if !degenerate[i] {
            continue;
        }
        let mut ref_idx: Option<usize> = None;
        for offset in 1..usable_sections {
            if i >= offset && !degenerate[i - offset] {
                ref_idx = Some(i - offset);
                break;
            }
            if i + offset < usable_sections && !degenerate[i + offset] {
                ref_idx = Some(i + offset);
                break;
            }
        }
        if let Some(src) = ref_idx {
            sections[i].param_u = sections[src].param_u.clone();
            sections[i].radial = sections[src].radial.clone();
            sections[i].tangent = sections[src].tangent.clone();
            if src < cardinal_samples.len() {
                cardinal_samples[i] = cardinal_samples[src];
            }
        }
    }

    let mut span_divs_per_section: Vec<usize> = Vec::with_capacity(usable_segments);
    for i in 0..usable_segments {
        let divs = raw_span_divs.get(i).copied().unwrap_or(1).max(1) as usize;
        span_divs_per_section.push(divs);
    }
    let total_rows = span_divs_per_section.iter().sum::<usize>() + 1;

    let mut default_d1: Vec<Vec<Vec3>> =
        vec![vec![Vec3::new(0.0, 0.0, 0.0); max_points]; usable_sections];
    for i in 0..usable_sections {
        for p in 0..max_points {
            let curr = sections[i].points[p];
            let deriv = if i == 0 {
                sections[i + 1].points[p].sub(curr)
            } else if i + 1 == usable_sections {
                curr.sub(sections[i - 1].points[p])
            } else {
                sections[i + 1]
                    .points[p]
                    .sub(sections[i - 1].points[p])
                    .mul(0.5)
            };
            default_d1[i][p] = deriv;
        }
    }

    let mut skin_controls: Vec<[[[f32; 4]; 2]; 4]> = vec![[[[0.0; 4]; 2]; 4]; usable_sections];
    let mut skin_masks: Vec<[[u32; 2]; 4]> = vec![[[0u32; 2]; 4]; usable_sections];
    for section_index in 0..usable_sections {
        for side in 0..4 {
            for dir in 0..2 {
                let value_base = section_index * 32 + side * 8 + dir * 4;
                if value_base + 3 < raw_skin_values.len() {
                    skin_controls[section_index][side][dir][0] = raw_skin_values[value_base];
                    skin_controls[section_index][side][dir][1] = raw_skin_values[value_base + 1];
                    skin_controls[section_index][side][dir][2] = raw_skin_values[value_base + 2];
                    skin_controls[section_index][side][dir][3] = raw_skin_values[value_base + 3];
                }
                let flag_base = section_index * 8 + side * 2 + dir;
                if flag_base < raw_skin_flags.len() {
                    skin_masks[section_index][side][dir] = raw_skin_flags[flag_base];
                }
            }
        }
    }

    let mut use_left = vec![false; usable_sections];
    let mut use_left_curve = vec![false; usable_sections];
    let mut use_right = vec![false; usable_sections];
    let mut use_right_curve = vec![false; usable_sections];
    for i in 0..usable_sections {
        let mut left_any = false;
        let mut left_curve_any = false;
        let mut right_any = false;
        let mut right_curve_any = false;
        for side in 0..4 {
            let left_mask = skin_masks[i][side][0];
            let right_mask = skin_masks[i][side][1];
            let left_angle = (left_mask & 1) != 0;
            let left_curve = (left_mask & 2) != 0;
            let right_angle = (right_mask & 1) != 0;
            let right_curve = (right_mask & 2) != 0;
            left_any = left_any || left_angle || left_curve;
            left_curve_any = left_curve_any || left_curve;
            right_any = right_any || right_angle || right_curve;
            right_curve_any = right_curve_any || right_curve;
        }
        use_left[i] = left_any;
        use_left_curve[i] = left_curve_any;
        use_right[i] = right_any;
        use_right_curve[i] = right_curve_any;
    }
    let mut left_d1: Vec<Vec<Vec3>> =
        vec![vec![Vec3::new(0.0, 0.0, 0.0); max_points]; usable_sections];
    let mut left_d2: Vec<Vec<Vec3>> =
        vec![vec![Vec3::new(0.0, 0.0, 0.0); max_points]; usable_sections];
    let mut right_d1: Vec<Vec<Vec3>> =
        vec![vec![Vec3::new(0.0, 0.0, 0.0); max_points]; usable_sections];
    let mut right_d2: Vec<Vec<Vec3>> =
        vec![vec![Vec3::new(0.0, 0.0, 0.0); max_points]; usable_sections];

    for i in 0..usable_sections {
        let controls = &skin_controls[i];
        let scale = sections[i].scale;

        let angle_left = Spline4::new([
            controls[1][0][0],
            controls[2][0][0],
            controls[3][0][0],
            controls[0][0][0],
        ]);
        let angle_right = Spline4::new([
            controls[1][1][0],
            controls[2][1][0],
            controls[3][1][0],
            controls[0][1][0],
        ]);
        let slew_left = Spline4::new([
            controls[1][0][1],
            -controls[2][0][1],
            -controls[3][0][1],
            controls[0][0][1],
        ]);
        let slew_right = Spline4::new([
            controls[1][1][1],
            -controls[2][1][1],
            -controls[3][1][1],
            controls[0][1][1],
        ]);
        let strength_left = Spline4::new([
            controls[1][0][2],
            controls[2][0][2],
            controls[3][0][2],
            controls[0][0][2],
        ]);
        let strength_right = Spline4::new([
            controls[1][1][2],
            controls[2][1][2],
            controls[3][1][2],
            controls[0][1][2],
        ]);
        let curve_left = Spline4::new([
            controls[1][0][3],
            controls[2][0][3],
            controls[3][0][3],
            controls[0][0][3],
        ]);
        let curve_right = Spline4::new([
            controls[1][1][3],
            controls[2][1][3],
            controls[3][1][3],
            controls[0][1][3],
        ]);

        for p in 0..max_points {
            let u = sections[i].param_u[p];
            let radial = sections[i].radial[p];
            let tangent = sections[i].tangent[p];

            let angle = angle_left.eval(u);
            let slew = slew_left.eval(u);
            let strength = strength_left.eval(u);
            let curve = curve_left.eval(u);

            let theta = -angle.to_radians();
            let phi = -slew.to_radians();
            let mut dir = rotate_vector(axial, tangent, theta);
            dir = rotate_vector(dir, radial, phi);
            let mut normal = rotate_vector(radial, tangent, theta);
            normal = rotate_vector(normal, radial, phi);
            left_d1[i][p] = dir.mul(strength * scale);
            left_d2[i][p] = normal.mul(curve * scale);

            let angle = angle_right.eval(u);
            let slew = slew_right.eval(u);
            let strength = strength_right.eval(u);
            let curve = curve_right.eval(u);

            let theta = -angle.to_radians();
            let phi = -slew.to_radians();
            let mut dir = rotate_vector(axial, tangent, theta);
            dir = rotate_vector(dir, radial, phi);
            let mut normal = rotate_vector(radial, tangent, theta);
            normal = rotate_vector(normal, radial, phi);
            right_d1[i][p] = dir.mul(strength * scale);
            right_d2[i][p] = normal.mul(curve * scale);
        }
    }

    let zero = Vec3::new(0.0, 0.0, 0.0);
    let mut seg_d0: Vec<Vec<Vec3>> = vec![vec![zero; max_points]; usable_segments];
    let mut seg_d1: Vec<Vec<Vec3>> = vec![vec![zero; max_points]; usable_segments];
    let mut seg_a0: Vec<Vec<Vec3>> = vec![vec![zero; max_points]; usable_segments];
    let mut seg_a1: Vec<Vec<Vec3>> = vec![vec![zero; max_points]; usable_segments];

    for i in 0..usable_segments {
        let start_use = if i == 0 { use_left[i] } else { use_right[i] };
        let start_curve = if i == 0 {
            use_left_curve[i]
        } else {
            use_right_curve[i]
        };
        let end_use = use_left[i + 1];
        let end_curve = use_left_curve[i + 1];

        for p in 0..max_points {
            let p0 = sections[i].points[p];
            let p1 = sections[i + 1].points[p];
            let d0 = if start_use {
                if i == 0 {
                    left_d1[i][p]
                } else {
                    right_d1[i][p]
                }
            } else {
                default_d1[i][p]
            };
            let d1 = if end_use {
                left_d1[i + 1][p]
            } else {
                default_d1[i + 1][p]
            };
            let curve0 = if start_curve {
                if i == 0 {
                    left_d2[i][p]
                } else {
                    right_d2[i][p]
                }
            } else {
                zero
            };
            let curve1 = if end_curve {
                left_d2[i + 1][p]
            } else {
                zero
            };
            let (a0, a1) = if start_curve || end_curve {
                (curve0, curve1)
            } else {
                let dp = p1.sub(p0);
                let a0 = dp.mul(6.0).sub(d0.mul(4.0)).sub(d1.mul(2.0));
                let a1 = dp.mul(-6.0).add(d0.mul(2.0)).add(d1.mul(4.0));
                (a0, a1)
            };

            seg_d0[i][p] = d0;
            seg_d1[i][p] = d1;
            seg_a0[i][p] = a0;
            seg_a1[i][p] = a1;
        }
    }

    let mut positions = Vec::with_capacity(total_rows * max_points * 3);

    for i in 0..usable_segments {
        let span_divs = span_divs_per_section[i];
        let start_curve = if i == 0 {
            use_left_curve[i]
        } else {
            use_right_curve[i]
        };
        let end_curve = use_left_curve[i + 1];
        let use_quintic = start_curve || end_curve;

        for s in 0..=span_divs {
            if i > 0 && s == 0 {
                continue;
            }
            let frac = s as f32 / span_divs as f32;

            for p in 0..max_points {
                let p0 = sections[i].points[p];
                let p1 = sections[i + 1].points[p];
                let d0 = seg_d0[i][p];
                let d1 = seg_d1[i][p];
                let a0 = seg_a0[i][p];
                let a1 = seg_a1[i][p];
                let pos = if use_quintic {
                    quintic_hermite_vec3(p0, p1, d0, d1, a0, a1, frac)
                } else {
                    cubic_hermite_vec3(p0, p1, d0, d1, frac)
                };

                positions.push(pos.x);
                positions.push(pos.y);
                positions.push(pos.z);
            }
        }
    }

    let mut skin_defaults = vec![0.0f32; usable_sections * 32];
    let side_targets = [3.0f32, 0.0, 1.0, 2.0];
    let side_wdir = |side_index: usize| -> Vec3 {
        match side_index {
            0 => Vec3::new(0.0, 0.0, 1.0),
            1 => Vec3::new(0.0, 1.0, 0.0),
            2 => Vec3::new(0.0, 0.0, -1.0),
            3 => Vec3::new(0.0, -1.0, 0.0),
            _ => Vec3::new(0.0, 1.0, 0.0),
        }
    };
    let find_closest = |values: &[f32], target: f32| -> usize {
        let mut best = 0usize;
        let mut best_dist = f32::MAX;
        for (idx, value) in values.iter().copied().enumerate() {
            let dist = (value - target).abs();
            if dist < best_dist {
                best = idx;
                best_dist = dist;
            }
        }
        best
    };
    let mut side_indices = vec![0usize; usable_sections * side_targets.len()];
    for i in 0..usable_sections {
        for (side_index, target) in side_targets.iter().copied().enumerate() {
            let idx = if sections[i].param_u.is_empty() {
                0
            } else {
                find_closest(&sections[i].param_u, target)
            };
            side_indices[i * side_targets.len() + side_index] = idx;
        }
    }
    for i in 0..usable_sections {
        let scale = sections[i].scale;
        let inv_scale = if scale > 0.0 { 1.0 / scale } else { 1.0 };
        for (side_index, _) in side_targets.iter().copied().enumerate() {
            let (wdir, updir, tan_left, uu_left, tan_right, uu_right) =
                if let Some(Some(samples)) = cardinal_samples.get(i) {
                    let sample = samples[side_index];
                    let wdir = sample_vec3(&sections[i].radial, sample)
                        .normalize_or(side_wdir(side_index));
                    let updir =
                        sample_vec3(&sections[i].tangent, sample).normalize_or(Vec3::new(0.0, 0.0, 1.0));
                    let (tan_left, uu_left) = if i == 0 {
                        (
                            sample_vec3(&seg_d0[0], sample),
                            sample_vec3(&seg_a0[0], sample),
                        )
                    } else {
                        (
                            sample_vec3(&seg_d1[i - 1], sample),
                            sample_vec3(&seg_a1[i - 1], sample),
                        )
                    };
                    let (tan_right, uu_right) = if i + 1 < usable_sections {
                        (
                            sample_vec3(&seg_d0[i], sample),
                            sample_vec3(&seg_a0[i], sample),
                        )
                    } else {
                        (
                            sample_vec3(&seg_d1[usable_segments - 1], sample),
                            sample_vec3(&seg_a1[usable_segments - 1], sample),
                        )
                    };
                    (wdir, updir, tan_left, uu_left, tan_right, uu_right)
                } else {
                    let p_index = side_indices[i * side_targets.len() + side_index];
                    let wdir = sections[i].radial[p_index];
                    let updir = sections[i].tangent[p_index];
                    let (tan_left, uu_left) = if i == 0 {
                        (seg_d0[0][p_index], seg_a0[0][p_index])
                    } else {
                        (seg_d1[i - 1][p_index], seg_a1[i - 1][p_index])
                    };
                    let (tan_right, uu_right) = if i + 1 < usable_sections {
                        (seg_d0[i][p_index], seg_a0[i][p_index])
                    } else {
                        (
                            seg_d1[usable_segments - 1][p_index],
                            seg_a1[usable_segments - 1][p_index],
                        )
                    };
                    (wdir, updir, tan_left, uu_left, tan_right, uu_right)
                };
            let (theta_l, phi_l, strength_l, curve_l) =
                compute_angle_slew_strength_curvature(tan_left, uu_left, wdir, updir);
            let (theta_r, phi_r, strength_r, curve_r) =
                compute_angle_slew_strength_curvature(tan_right, uu_right, wdir, updir);
            let flipslew = side_index == 2 || side_index == 3;
            let phi_l = if flipslew { -phi_l } else { phi_l };
            let phi_r = if flipslew { -phi_r } else { phi_r };
            let base = i * 32 + side_index * 8;
            skin_defaults[base] = theta_l.to_degrees();
            skin_defaults[base + 1] = phi_l.to_degrees();
            skin_defaults[base + 2] = strength_l * inv_scale;
            skin_defaults[base + 3] = curve_l * inv_scale;
            skin_defaults[base + 4] = theta_r.to_degrees();
            skin_defaults[base + 5] = phi_r.to_degrees();
            skin_defaults[base + 6] = strength_r * inv_scale;
            skin_defaults[base + 7] = curve_r * inv_scale;
        }
    }

    let mut skin_guides = vec![0.0f32; side_targets.len() * total_rows * 3];
    let mut row_index = 0usize;
    for i in 0..usable_segments {
        let span_divs = span_divs_per_section[i];
        let start_curve = if i == 0 {
            use_left_curve[i]
        } else {
            use_right_curve[i]
        };
        let end_curve = use_left_curve[i + 1];
        let use_quintic = start_curve || end_curve;

        for s in 0..=span_divs {
            if i > 0 && s == 0 {
                continue;
            }
            let frac = s as f32 / span_divs as f32;

            for (side_index, _) in side_targets.iter().copied().enumerate() {
                let sample0 = if let Some(Some(samples)) = cardinal_samples.get(i) {
                    samples[side_index]
                } else {
                    LoopSample {
                        idx: side_indices[i * side_targets.len() + side_index],
                        t: 0.0,
                    }
                };
                let sample1 = if let Some(Some(samples)) = cardinal_samples.get(i + 1) {
                    samples[side_index]
                } else {
                    LoopSample {
                        idx: side_indices[(i + 1) * side_targets.len() + side_index],
                        t: 0.0,
                    }
                };
                let p0 = sample_vec3(&sections[i].points, sample0);
                let p1 = sample_vec3(&sections[i + 1].points, sample1);
                let d0 = sample_vec3(&seg_d0[i], sample0);
                let d1 = sample_vec3(&seg_d1[i], sample1);
                let a0 = sample_vec3(&seg_a0[i], sample0);
                let a1 = sample_vec3(&seg_a1[i], sample1);
                let pos = if use_quintic {
                    quintic_hermite_vec3(p0, p1, d0, d1, a0, a1, frac)
                } else {
                    cubic_hermite_vec3(p0, p1, d0, d1, frac)
                };
                let base = (side_index * total_rows + row_index) * 3;
                skin_guides[base] = pos.x;
                skin_guides[base + 1] = pos.y;
                skin_guides[base + 2] = pos.z;
            }
            row_index += 1;
        }
    }

    let mut indices = Vec::with_capacity((total_rows - 1) * (max_points - 1) * 6);
    for row in 0..(total_rows - 1) {
        let row_start = row * max_points;
        let next_row = (row + 1) * max_points;
        for i in 0..(max_points - 1) {
            let a = (row_start + i) as u32;
            let b = (next_row + i) as u32;
            let c = (next_row + i + 1) as u32;
            let d = (row_start + i + 1) as u32;
            indices.extend_from_slice(&[a, b, c, a, c, d]);
        }
    }

    let pos_array = Float32Array::from(positions.as_slice());
    let idx_array = Uint32Array::from(indices.as_slice());
    let defaults_array = Float32Array::from(skin_defaults.as_slice());
    let guides_array = Float32Array::from(skin_guides.as_slice());

    let obj = Object::new();
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("positions"), &pos_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("indices"), &idx_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("skinDefaults"), &defaults_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("skinGuides"), &guides_array);

    obj
}
