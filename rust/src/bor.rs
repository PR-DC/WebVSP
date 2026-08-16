//! Generates body-of-revolution meshes from parameterized cross sections.

use js_sys::Float32Array;
use std::f32::consts::PI;

use crate::cross_section::{
    build_cross_section_points_from_type, resolve_shape_params_from_slice, CrossSectionType,
};
use crate::math::EPS;
use crate::mesh::{build_mesh, empty_mesh};
use crate::points::{normalize_section_aniso_aligned, read_file_points};

const DEFAULT_RADIAL_SEGMENTS: usize = 32;

/// Generates a body-of-revolution mesh.
pub(crate) fn generate_bor_mesh(
    cross_section_type: u32,
    xsec_shape_params: Float32Array,
    xsec_file_points: Float32Array,
    xsec_file_point_count: u32,
    chord_divs: u32,
    width: f32,
    height: f32,
    diameter: f32,
    angle_deg: f32,
) -> js_sys::Object {
    if !width.is_finite()
        || !height.is_finite()
        || !diameter.is_finite()
        || !angle_deg.is_finite()
    {
        return empty_mesh();
    }

    let width = width.max(0.0);
    let height = height.max(0.0);
    let diameter = diameter.max(0.0);

    let cross_section_type = CrossSectionType::from_u32(cross_section_type);
    let raw_shape = xsec_shape_params.to_vec();
    let params = resolve_shape_params_from_slice(&raw_shape);
    let raw_file_points = xsec_file_points.to_vec();
    let mut cursor = 0usize;
    let file_count = xsec_file_point_count as usize;
    let mut file_pts =
        match read_file_points(&raw_file_points, &mut cursor, file_count) {
            Some(points) => points,
            None => return empty_mesh(),
        };
    if cursor != raw_file_points.len() {
        return empty_mesh();
    }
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

    let points = build_cross_section_points_from_type(
        cross_section_type,
        chord_divs,
        params,
        &file_pts,
    );
    if points.len() < 2 {
        return empty_mesh();
    }

    let mut normalized = normalize_section_aniso_aligned(&points, 0.0);
    if normalized.len() < 2 {
        return empty_mesh();
    }

    let mut closed = false;
    if normalized.len() > 2 {
        let first = normalized[0];
        let last = normalized[normalized.len() - 1];
        if (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS {
            closed = true;
            normalized.pop();
        }
    }

    let profile_len = normalized.len();
    if profile_len < 2 {
        return empty_mesh();
    }

    let radial_segments = DEFAULT_RADIAL_SEGMENTS.max(3);
    let ring_stride = radial_segments + 1;
    let tau = PI * 2.0;
    let angle = angle_deg.to_radians();
    let cos_t = angle.cos();
    let sin_t = angle.sin();
    let offset = diameter * 0.5;

    let mut positions = Vec::with_capacity(profile_len * ring_stride * 3);
    for (x_norm, z_norm) in normalized.iter().copied() {
        let x = x_norm * width;
        let y = z_norm * height;
        let x_rot = x * cos_t - y * sin_t;
        let y_rot = x * sin_t + y * cos_t + offset;
        for j in 0..=radial_segments {
            let theta = tau * (j as f32 / radial_segments as f32);
            let y_pos = y_rot * theta.cos();
            let z_pos = y_rot * theta.sin();
            positions.extend_from_slice(&[x_rot, y_pos, z_pos]);
        }
    }

    let segment_count = if closed { profile_len } else { profile_len - 1 };
    if segment_count == 0 {
        return empty_mesh();
    }

    let mut indices = Vec::with_capacity(segment_count * radial_segments * 6);
    for i in 0..segment_count {
        let next = if i + 1 < profile_len { i + 1 } else { 0 };
        let ring_start = i * ring_stride;
        let next_ring_start = next * ring_stride;
        for j in 0..radial_segments {
            let a = (ring_start + j) as u32;
            let b = (next_ring_start + j) as u32;
            let c = (next_ring_start + j + 1) as u32;
            let d = (ring_start + j + 1) as u32;
            indices.extend_from_slice(&[a, b, c, a, c, d]);
        }
    }

    build_mesh(positions, indices)
}
