//! Converts geometry buffers into JavaScript mesh objects.

use js_sys::{Float32Array, Object, Uint32Array};
use wasm_bindgen::JsValue;

/// Creates an empty JavaScript mesh object.
pub(crate) fn empty_mesh() -> Object {
  let pos_array = Float32Array::from([].as_slice());
  let idx_array = Uint32Array::from([].as_slice());
  let obj = Object::new();
  let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("positions"), &pos_array);
  let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("indices"), &idx_array);
  obj
}

/// Builds a JavaScript mesh object from vertex and index buffers.
pub(crate) fn build_mesh(positions: Vec<f32>, indices: Vec<u32>) -> Object {
  let pos_array = Float32Array::from(positions.as_slice());
  let idx_array = Uint32Array::from(indices.as_slice());
  let obj = Object::new();
  let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("positions"), &pos_array);
  let _ = js_sys::Reflect::set(&obj, &JsValue::from_str("indices"), &idx_array);
  obj
}

/// Appends a triangular face and its attributes.
pub(crate) fn push_face(
  positions: &mut Vec<f32>,
  indices: &mut Vec<u32>,
  verts: &[[f32; 3]; 4],
) {
  let base = (positions.len() / 3) as u32;
  for v in verts {
    positions.extend_from_slice(v);
  }
  indices.extend_from_slice(&[base, base + 1, base + 2, base, base + 2, base + 3]);
}
