//! Generates wing meshes from section and airfoil data.

use js_sys::{Float32Array, Object, Uint32Array};
use wasm_bindgen::JsValue;

use crate::cross_section::{
    build_cross_section_points_from_type, resolve_shape_params_from_slice, CrossSectionType,
    SHAPE_PARAM_STRIDE,
};
use crate::math::signed_area;
use crate::mesh::empty_mesh;
use crate::points::{normalize_points_chord_aligned, read_file_points, resample_sections};

const AIRFOIL_PARAM_STRIDE: usize = SHAPE_PARAM_STRIDE;

/// Generates a wing mesh from section and airfoil data.
pub(crate) fn generate_wing_mesh_with_sections(
    airfoil_types: Uint32Array,
    airfoil_params: Float32Array,
    airfoil_file_points: Float32Array,
    airfoil_file_point_counts: Uint32Array,
    airfoil_section_count: u32,
    chord_divs: u32,
    section_params: Float32Array,
    section_count: u32,
    span_divs: Uint32Array,
) -> Object {
    let airfoil_section_count = airfoil_section_count.max(2) as usize;
    let section_count = section_count.max(1) as usize;

    let raw_airfoil_types = airfoil_types.to_vec();
    let raw_airfoil_params = airfoil_params.to_vec();
    let raw_file_points = airfoil_file_points.to_vec();
    let raw_file_counts = airfoil_file_point_counts.to_vec();
    let raw_span_divs = span_divs.to_vec();

    let raw_sections = section_params.to_vec();
    if raw_sections.len() < section_count * 7 {
        return empty_mesh();
    }

    let usable_sections = usize::min(section_count, airfoil_section_count.saturating_sub(1));
    if usable_sections == 0 {
        return empty_mesh();
    }
    let usable_airfoil_section_count = usable_sections + 1;

    let mut airfoil_sections: Vec<Vec<(f32, f32)>> =
        Vec::with_capacity(usable_airfoil_section_count);
    let mut file_cursor = 0usize;
    for s in 0..usable_airfoil_section_count {
        let type_id = raw_airfoil_types.get(s).copied().unwrap_or(0);
        let cross_section_type = CrossSectionType::from_u32(type_id);
        let base = s * AIRFOIL_PARAM_STRIDE;
        let params = resolve_shape_params_from_slice(
            raw_airfoil_params
                .get(base..base + AIRFOIL_PARAM_STRIDE)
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
                | CrossSectionType::CstAirfoil
                | CrossSectionType::FileFuse
                | CrossSectionType::EditCurve
        ) || file_count == 0
        {
            file_pts.clear();
        }

        let pts =
            build_cross_section_points_from_type(cross_section_type, chord_divs, params, &file_pts);
        if pts.len() < 2 {
            return empty_mesh();
        }
        airfoil_sections.push(pts);
    }
    if file_cursor != raw_file_points.len() {
        return empty_mesh();
    }

    let ref_sign = signed_area(&airfoil_sections[0]);
    let mut normalized = Vec::with_capacity(airfoil_sections.len());
    for airfoil_section in airfoil_sections {
        let section_norm = normalize_points_chord_aligned(&airfoil_section, ref_sign, false);
        normalized.push(section_norm);
    }
    let max_points = resample_sections(&mut normalized, 4);
    if max_points < 2 {
        return empty_mesh();
    }

    let mut span_divs_per_section: Vec<usize> = Vec::with_capacity(usable_sections);
    for i in 0..usable_sections {
        let divs = raw_span_divs.get(i).copied().unwrap_or(1).max(1) as usize;
        span_divs_per_section.push(divs);
    }
    let total_rows = span_divs_per_section.iter().sum::<usize>() + 1;
    let mut positions = Vec::with_capacity(total_rows * max_points * 3);

    let mut y_offset = 0.0;
    let mut x_offset = 0.0;
    let mut z_offset = 0.0;

    for i in 0..usable_sections {
        let base = i * 7;
        let span = raw_sections[base];
        let root_chord = raw_sections[base + 1];
        let tip_chord = raw_sections[base + 2];
        let sweep_deg = raw_sections[base + 3];
        let dihedral_deg = raw_sections[base + 4];
        let twist_deg = raw_sections[base + 5];
        let twist_loc = raw_sections[base + 6];

        let sweep_rad = sweep_deg.to_radians();
        let dihedral_rad = dihedral_deg.to_radians();
        let twist_rad = twist_deg.to_radians();

        let root_airfoil = &normalized[i];
        let tip_airfoil = &normalized[i + 1];

        let span_divs = span_divs_per_section[i];
        for s in 0..=span_divs {
            if i > 0 && s == 0 {
                continue;
            }
            let frac = s as f32 / span_divs as f32;
            let y_local = span * frac;
            let y = y_offset + y_local;
            let chord = root_chord + (tip_chord - root_chord) * frac;
            let sweep_offset = sweep_rad.tan() * y_local;
            let dihedral_offset = dihedral_rad.tan() * y_local;
            let twist_center = twist_loc * chord;

            for p in 0..max_points {
                let (rx, rz) = root_airfoil[p];
                let (tx, tz) = tip_airfoil[p];
                let root_x = rx * root_chord;
                let tip_x = tx * tip_chord;
                let root_z = rz * root_chord;
                let tip_z = tz * tip_chord;

                let mut x_local = root_x + (tip_x - root_x) * frac - twist_center;
                let mut z_local = root_z + (tip_z - root_z) * frac;

                let x_rot = x_local * twist_rad.cos() + z_local * twist_rad.sin();
                let z_rot = -x_local * twist_rad.sin() + z_local * twist_rad.cos();

                x_local = x_rot + twist_center + sweep_offset + x_offset;
                z_local = z_rot + dihedral_offset + z_offset;

                positions.push(x_local);
                positions.push(y);
                positions.push(z_local);
            }
        }

        y_offset += span;
        x_offset += sweep_rad.tan() * span;
        z_offset += dihedral_rad.tan() * span;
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

    let obj = Object::new();
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("positions"), &pos_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("indices"), &idx_array);

    obj
}
