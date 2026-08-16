//! Exposes WebVSP geometry generation APIs to JavaScript.

/// Provides the cross section module.
mod cross_section;
/// Provides the curve module.
mod curve;
/// Provides the body-of-revolution module.
mod bor;
/// Provides the duct module.
mod duct;
/// Provides the fuselage module.
mod fuselage;
/// Provides the human module.
mod human;
/// Provides the human data module.
mod human_data;
/// Provides the human math module.
mod human_math;
/// Provides the human mesh module.
mod human_mesh;
/// Provides the human rig module.
mod human_rig;
/// Provides the math module.
mod math;
/// Provides the mesh module.
mod mesh;
/// Provides the points module.
mod points;
/// Provides the primitives module.
mod primitives;
/// Provides the prop module.
mod prop;
/// Provides the wing module.
mod wing;

use crate::human_data::{HumanAssets, HumanData};
use js_sys::{Float32Array, Int32Array, Object, Uint32Array};
use wasm_bindgen::prelude::*;
use crate::curve::{Curve, CurveType};

/// Builds and normalizes points for a cross-section type.
#[wasm_bindgen]
pub fn build_cross_section_points(
    cross_section_type: &str,
    chord_divs: u32,
    camber: f32,
    camber_loc: f32,
    thickness: f32,
    sharp_te: bool,
    super_n: f32,
    rounded_radius: f32,
    file_points: Float32Array,
) -> Float32Array {
    cross_section::build_cross_section_points(
        cross_section_type,
        chord_divs,
        camber,
        camber_loc,
        thickness,
        sharp_te,
        super_n,
        rounded_radius,
        file_points,
    )
}

/// Generates a wing mesh from section and airfoil data.
#[wasm_bindgen]
pub fn generate_wing_mesh_with_sections(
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
    wing::generate_wing_mesh_with_sections(
        airfoil_types,
        airfoil_params,
        airfoil_file_points,
        airfoil_file_point_counts,
        airfoil_section_count,
        chord_divs,
        section_params,
        section_count,
        span_divs,
    )
}

/// Generates a fuselage mesh from cross-section stations.
#[wasm_bindgen]
pub fn generate_fuselage_mesh_with_sections(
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
    fuselage::generate_fuselage_mesh_with_sections(
        xsec_types,
        xsec_shape_params,
        xsec_file_points,
        xsec_file_point_counts,
        xsec_count,
        chord_divs,
        xsec_params,
        span_divs,
        skin_values,
        skin_flags,
    )
}

/// Generates a box mesh.
#[wasm_bindgen]
pub fn generate_box_mesh(length: f32, breadth: f32, height: f32) -> Object {
    primitives::generate_box_mesh(length, breadth, height)
}

/// Generates a cone mesh.
#[wasm_bindgen]
pub fn generate_cone_mesh(height: f32, diameter: f32) -> Object {
    primitives::generate_cone_mesh(height, diameter)
}

/// Generates a disk mesh.
#[wasm_bindgen]
pub fn generate_disk_mesh(diameter: f32) -> Object {
    primitives::generate_disk_mesh(diameter)
}

/// Generates an ellipsoid mesh.
#[wasm_bindgen]
pub fn generate_ellipsoid_mesh(a_radius: f32, b_radius: f32, c_radius: f32) -> Object {
    primitives::generate_ellipsoid_mesh(a_radius, b_radius, c_radius)
}

/// Generates a streamlined pod mesh.
#[wasm_bindgen]
pub fn generate_pod_mesh(length: f32, fine_ratio: f32) -> Object {
    primitives::generate_pod_mesh(length, fine_ratio)
}

/// Generates a body-of-revolution mesh.
#[wasm_bindgen]
pub fn generate_bor_mesh(
    cross_section_type: u32,
    xsec_shape_params: Float32Array,
    xsec_file_points: Float32Array,
    xsec_file_point_count: u32,
    chord_divs: u32,
    width: f32,
    height: f32,
    diameter: f32,
    angle_deg: f32,
) -> Object {
    bor::generate_bor_mesh(
        cross_section_type,
        xsec_shape_params,
        xsec_file_points,
        xsec_file_point_count,
        chord_divs,
        width,
        height,
        diameter,
        angle_deg,
    )
}

/// Generates a duct mesh.
#[wasm_bindgen]
pub fn generate_duct_mesh(
    spine_shape: f32,
    spine_width: f32,
    spine_height: f32,
    chord: f32,
    thickness: f32,
    camber: f32,
    camber_loc: f32,
    invert: bool,
    chord_divs: u32,
) -> Object {
    duct::generate_duct_mesh(
        spine_shape,
        spine_width,
        spine_height,
        chord,
        thickness,
        camber,
        camber_loc,
        invert,
        chord_divs,
    )
}

/// Generates a propeller mesh from blade sections and design curves.
#[wasm_bindgen]
pub fn generate_prop_mesh(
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
    prop::generate_prop_mesh(
        section_types,
        section_params,
        section_airfoil_params,
        section_file_points,
        section_file_point_counts,
        section_count,
        chord_divs,
        curve_types,
        curve_point_counts,
        curve_points,
        prop_params,
    )
}

/// Builds a design curve from a flat point array.
fn curve_from_flat_points(curve_type: u32, points: Float32Array) -> Curve {
    let len = points.length() as usize;
    let mut data = vec![0.0f32; len];
    points.copy_to(&mut data);
    let mut pairs = Vec::with_capacity(len / 2);
    for chunk in data.chunks_exact(2) {
        pairs.push((chunk[0], chunk[1]));
    }
    Curve::new(CurveType::from_u32(curve_type), pairs)
}

/// Evaluates a design-curve value for JavaScript.
#[wasm_bindgen]
pub fn evaluate_curve_value(curve_type: u32, points: Float32Array, r: f32) -> f32 {
    let curve = curve_from_flat_points(curve_type, points);
    curve.eval(r)
}

/// Evaluates a design-curve derivative for JavaScript.
#[wasm_bindgen]
pub fn evaluate_curve_deriv(curve_type: u32, points: Float32Array, r: f32) -> f32 {
    let curve = curve_from_flat_points(curve_type, points);
    curve.eval_deriv(r)
}

/// Generates a human mesh for the JavaScript API.
#[wasm_bindgen]
pub fn generate_human_mesh(anthropometric: Float32Array, pose: Float32Array) -> Object {
    human::generate_human_mesh(anthropometric, pose)
}

/// Copies a JavaScript Float32Array into a Rust vector.
fn float32_array_to_vec(array: &Float32Array) -> Vec<f32> {
    let len = array.length() as usize;
    let mut buffer = vec![0.0f32; len];
    array.copy_to(&mut buffer);
    buffer
}

/// Copies a JavaScript Int32Array into a Rust vector.
fn int32_array_to_vec(array: &Int32Array) -> Vec<i32> {
    let len = array.length() as usize;
    let mut buffer = vec![0i32; len];
    array.copy_to(&mut buffer);
    buffer
}

/// Initializes shared human-model assets.
#[wasm_bindgen]
pub fn init_human_data(
    male_coeffs: &Float32Array,
    female_coeffs: &Float32Array,
    male_skel_verts: &Float32Array,
    female_skel_verts: &Float32Array,
    male_skel_pcs: &Float32Array,
    female_skel_pcs: &Float32Array,
    male_half_verts: &Float32Array,
    female_half_verts: &Float32Array,
    male_half_pcs: &Float32Array,
    female_half_pcs: &Float32Array,
    skel_indx: &Int32Array,
    half_tris: &Int32Array,
) -> bool {
    let human = HumanData::from_assets(HumanAssets {
        male_coeffs: float32_array_to_vec(male_coeffs),
        female_coeffs: float32_array_to_vec(female_coeffs),
        skel_indx: int32_array_to_vec(skel_indx),
        half_tris: int32_array_to_vec(half_tris),
        male_skel_verts: float32_array_to_vec(male_skel_verts),
        female_skel_verts: float32_array_to_vec(female_skel_verts),
        male_skel_pcs: float32_array_to_vec(male_skel_pcs),
        female_skel_pcs: float32_array_to_vec(female_skel_pcs),
        male_half_verts: float32_array_to_vec(male_half_verts),
        female_half_verts: float32_array_to_vec(female_half_verts),
        male_half_pcs: float32_array_to_vec(male_half_pcs),
        female_half_pcs: float32_array_to_vec(female_half_pcs),
    });
    human_data::set_human_data(human)
}
