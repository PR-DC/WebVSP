//! Exposes human geometry generation to WebAssembly.

use js_sys::{Float32Array, Object, Uint32Array};
use wasm_bindgen::JsValue;

use crate::human_mesh::{generate, HumanInputs, PoseInputs};

/// Reads a finite JavaScript array value or its fallback.
fn read_value(array: &Float32Array, index: u32, fallback: f64) -> f64 {
    if index < array.length() {
        let value = array.get_index(index) as f64;
        if value.is_finite() {
            return value;
        }
    }
    fallback
}

/// Builds a JavaScript mesh object from human geometry buffers.
fn build_human_mesh(
    positions: Vec<f32>,
    indices: Vec<u32>,
    volume: f64,
    skeleton_positions: Vec<f32>,
    skeleton_indices: Vec<u32>,
) -> Object {
    let obj = Object::new();
    let pos_array = Float32Array::from(positions.as_slice());
    let idx_array = Uint32Array::from(indices.as_slice());
    let skel_pos_array = Float32Array::from(skeleton_positions.as_slice());
    let skel_idx_array = Uint32Array::from(skeleton_indices.as_slice());

    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("positions"), &pos_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("indices"), &idx_array);
    let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("volume"), &JsValue::from_f64(volume));
    let _ = js_sys::Reflect::set(
        &obj,
        &JsValue::from_str("skeletonPositions"),
        &skel_pos_array,
    );
    let _ = js_sys::Reflect::set(
        &obj,
        &JsValue::from_str("skeletonIndices"),
        &skel_idx_array,
    );
    obj
}

/// Creates an empty human-mesh result.
fn empty_human_mesh() -> Object {
    build_human_mesh(Vec::new(), Vec::new(), 0.0, Vec::new(), Vec::new())
}

/// Generates a human mesh for the JavaScript API.
pub(crate) fn generate_human_mesh(anthropometric: Float32Array, pose: Float32Array) -> Object {
    let gender = read_value(&anthropometric, 0, 0.0);
    let stature = read_value(&anthropometric, 1, 1755.0);
    if !stature.is_finite() || stature.abs() < 1.0e-6 {
        return empty_human_mesh();
    }
    let bmi = read_value(&anthropometric, 2, 20.0);
    let sit_frac = read_value(&anthropometric, 3, 0.51);
    let age = read_value(&anthropometric, 4, 30.0);
    let mm2ux = read_value(&anthropometric, 5, 1.0);

    let rl_sym = read_value(&pose, 0, 1.0) > 0.5;

    let wrist_rt = read_value(&pose, 1, 0.0);
    let forearm_rt = read_value(&pose, 2, 0.0);
    let elbow_rt = read_value(&pose, 3, 15.0);
    let shoulder_abad_rt = read_value(&pose, 4, 0.0);
    let shoulder_fe_rt = read_value(&pose, 5, 0.0);
    let shoulder_ie_rt = read_value(&pose, 6, 0.0);
    let hip_abad_rt = read_value(&pose, 7, 0.5);
    let hip_fe_rt = read_value(&pose, 8, 2.5);
    let knee_rt = read_value(&pose, 9, 0.0);
    let ankle_rt = read_value(&pose, 10, 0.0);

    let mut wrist_lt = read_value(&pose, 11, 0.0);
    let mut forearm_lt = read_value(&pose, 12, 0.0);
    let mut elbow_lt = read_value(&pose, 13, 15.0);
    let mut shoulder_abad_lt = read_value(&pose, 14, 0.0);
    let mut shoulder_fe_lt = read_value(&pose, 15, 0.0);
    let mut shoulder_ie_lt = read_value(&pose, 16, 0.0);
    let mut hip_abad_lt = read_value(&pose, 17, 0.5);
    let mut hip_fe_lt = read_value(&pose, 18, 2.5);
    let mut knee_lt = read_value(&pose, 19, 0.0);
    let mut ankle_lt = read_value(&pose, 20, 0.0);

    let back = read_value(&pose, 21, 0.0);
    let waist = read_value(&pose, 22, 0.0);
    let nod = read_value(&pose, 23, 0.0);
    let rotate_head = read_value(&pose, 24, 0.0);

    if rl_sym {
        wrist_lt = wrist_rt;
        forearm_lt = forearm_rt;
        elbow_lt = elbow_rt;
        shoulder_abad_lt = shoulder_abad_rt;
        shoulder_fe_lt = shoulder_fe_rt;
        shoulder_ie_lt = shoulder_ie_rt;
        hip_abad_lt = hip_abad_rt;
        hip_fe_lt = hip_fe_rt;
        knee_lt = knee_rt;
        ankle_lt = ankle_rt;
    }

    let input = HumanInputs {
        gender: if gender > 0.5 { 1 } else { 0 },
        stature,
        bmi,
        sit_frac,
        age,
        mm2ux,
        pose: PoseInputs {
            wrist_rt,
            forearm_rt,
            elbow_rt,
            shoulder_abad_rt,
            shoulder_fe_rt,
            shoulder_ie_rt,
            hip_abad_rt,
            hip_fe_rt,
            knee_rt,
            ankle_rt,
            wrist_lt,
            forearm_lt,
            elbow_lt,
            shoulder_abad_lt,
            shoulder_fe_lt,
            shoulder_ie_lt,
            hip_abad_lt,
            hip_fe_lt,
            knee_lt,
            ankle_lt,
            back,
            waist,
            nod,
            rotate_head,
        },
    };

    let output = generate(&input);
    build_human_mesh(
        output.positions,
        output.indices,
        output.volume,
        output.skeleton_positions,
        output.skeleton_indices,
    )
}
