//! Generates parameterized primitive meshes.

use js_sys::Object;
use std::f32::consts::PI;

use crate::math::eval_bezier;
use crate::mesh::{build_mesh, empty_mesh, push_face};

const DEFAULT_RADIAL_SEGMENTS: usize = 32;
const DEFAULT_HEIGHT_SEGMENTS: usize = 16;

/// Generates a box mesh.
pub(crate) fn generate_box_mesh(length: f32, breadth: f32, height: f32) -> Object {
  if !length.is_finite() || !breadth.is_finite() || !height.is_finite() {
    return empty_mesh();
  }
  let length = length.max(0.1);
  let breadth = breadth.max(0.1);
  let height = height.max(0.1);
  let half_b = breadth * 0.5;
  let half_h = height * 0.5;
  let x0 = 0.0;
  let x1 = length;
  let y0 = -half_b;
  let y1 = half_b;
  let z0 = -half_h;
  let z1 = half_h;

  let mut positions = Vec::with_capacity(24 * 3);
  let mut indices = Vec::with_capacity(36);

  push_face(
    &mut positions,
    &mut indices,
    &[[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]],
  );
  push_face(
    &mut positions,
    &mut indices,
    &[[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]],
  );
  push_face(
    &mut positions,
    &mut indices,
    &[[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]],
  );
  push_face(
    &mut positions,
    &mut indices,
    &[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
  );
  push_face(
    &mut positions,
    &mut indices,
    &[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
  );
  push_face(
    &mut positions,
    &mut indices,
    &[[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]],
  );

  build_mesh(positions, indices)
}

/// Generates a cone mesh.
pub(crate) fn generate_cone_mesh(height: f32, diameter: f32) -> Object {
  if !height.is_finite() || !diameter.is_finite() {
    return empty_mesh();
  }
  let height = height.max(0.1);
  let radius = (diameter * 0.5).max(0.05);
  let radial_segments = DEFAULT_RADIAL_SEGMENTS.max(3);
  let height_segments = DEFAULT_HEIGHT_SEGMENTS.max(1);
  let ring_stride = radial_segments + 1;
  let tau = PI * 2.0;

  let mut positions =
    Vec::with_capacity((height_segments + 1) * ring_stride * 3 + (radial_segments + 2) * 3);
  let mut indices =
    Vec::with_capacity(height_segments * radial_segments * 6 + radial_segments * 3);

  for i in 0..=height_segments {
    let t = i as f32 / height_segments as f32;
    let x = height * t;
    let ring_radius = radius * (1.0 - t);
    for j in 0..=radial_segments {
      let angle = tau * (j as f32 / radial_segments as f32);
      let y = ring_radius * angle.cos();
      let z = ring_radius * angle.sin();
      positions.extend_from_slice(&[x, y, z]);
    }
  }

  for i in 0..height_segments {
    let ring_start = i * ring_stride;
    let next_ring_start = (i + 1) * ring_stride;
    for j in 0..radial_segments {
      let a = (ring_start + j) as u32;
      let b = (next_ring_start + j) as u32;
      let c = (next_ring_start + j + 1) as u32;
      let d = (ring_start + j + 1) as u32;
      indices.extend_from_slice(&[a, b, c, a, c, d]);
    }
  }

  let center_index = (positions.len() / 3) as u32;
  positions.extend_from_slice(&[0.0, 0.0, 0.0]);
  for j in 0..=radial_segments {
    let angle = tau * (j as f32 / radial_segments as f32);
    let y = radius * angle.cos();
    let z = radius * angle.sin();
    positions.extend_from_slice(&[0.0, y, z]);
  }
  let ring_start = center_index + 1;
  for j in 0..radial_segments {
    let current = ring_start + j as u32;
    let next = ring_start + (j + 1) as u32;
    indices.extend_from_slice(&[center_index, next, current]);
  }

  build_mesh(positions, indices)
}

/// Generates a disk mesh.
pub(crate) fn generate_disk_mesh(diameter: f32) -> Object {
  if !diameter.is_finite() {
    return empty_mesh();
  }
  let radius = diameter * 0.5;
  let (positions, indices) = build_disk_mesh_data(radius);
  build_mesh(positions, indices)
}

/// Builds vertex and index buffers for a disk.
pub(crate) fn build_disk_mesh_data(radius: f32) -> (Vec<f32>, Vec<u32>) {
  let radius = radius.max(0.05);
  let radial_segments = DEFAULT_RADIAL_SEGMENTS.max(3);
  let tau = PI * 2.0;

  let mut positions = Vec::with_capacity((radial_segments + 2) * 3);
  let mut indices = Vec::with_capacity(radial_segments * 3);
  positions.extend_from_slice(&[0.0, 0.0, 0.0]);
  for j in 0..=radial_segments {
    let angle = tau * (j as f32 / radial_segments as f32);
    let y = radius * angle.cos();
    let z = radius * angle.sin();
    positions.extend_from_slice(&[0.0, y, z]);
  }
  let center_index = 0u32;
  let ring_start = 1u32;
  for j in 0..radial_segments {
    let current = ring_start + j as u32;
    let next = ring_start + (j + 1) as u32;
    indices.extend_from_slice(&[center_index, current, next]);
  }

  (positions, indices)
}

/// Generates an ellipsoid mesh.
pub(crate) fn generate_ellipsoid_mesh(a_radius: f32, b_radius: f32, c_radius: f32) -> Object {
  if !a_radius.is_finite() || !b_radius.is_finite() || !c_radius.is_finite() {
    return empty_mesh();
  }
  let a_radius = a_radius.max(0.1);
  let b_radius = b_radius.max(0.1);
  let c_radius = c_radius.max(0.1);
  let width_segments = DEFAULT_RADIAL_SEGMENTS.max(3);
  let height_segments = DEFAULT_HEIGHT_SEGMENTS.max(2);
  let tau = PI * 2.0;

  let mut positions =
    Vec::with_capacity((width_segments + 1) * (height_segments + 1) * 3);
  let mut indices = Vec::with_capacity(width_segments * height_segments * 6);

  for y in 0..=height_segments {
    let v = y as f32 / height_segments as f32;
    let theta = v * PI;
    let sin_theta = theta.sin();
    let cos_theta = theta.cos();
    for x in 0..=width_segments {
      let u = x as f32 / width_segments as f32;
      let phi = u * tau;
      let sin_phi = phi.sin();
      let cos_phi = phi.cos();
      let x_pos = -cos_phi * sin_theta;
      let y_pos = cos_theta;
      let z_pos = sin_phi * sin_theta;
      positions.extend_from_slice(&[
        x_pos * a_radius + a_radius,
        y_pos * b_radius,
        z_pos * c_radius,
      ]);
    }
  }

  for y in 0..height_segments {
    for x in 0..width_segments {
      let a = (y * (width_segments + 1) + x) as u32;
      let b = ((y + 1) * (width_segments + 1) + x) as u32;
      let c = ((y + 1) * (width_segments + 1) + x + 1) as u32;
      let d = (y * (width_segments + 1) + x + 1) as u32;
      if y != 0 {
        indices.extend_from_slice(&[a, b, d]);
      }
      if y != height_segments - 1 {
        indices.extend_from_slice(&[b, c, d]);
      }
    }
  }

  build_mesh(positions, indices)
}

/// Generates a streamlined pod mesh.
pub(crate) fn generate_pod_mesh(length: f32, fine_ratio: f32) -> Object {
  if !length.is_finite() || !fine_ratio.is_finite() {
    return empty_mesh();
  }
  let length = length.max(0.1);
  let fine_ratio = fine_ratio.max(1.0);
  let radius = length / fine_ratio;

  let seg_divs = DEFAULT_HEIGHT_SEGMENTS.max(4);
  let radial_segments = DEFAULT_RADIAL_SEGMENTS.max(3);
  let ring_stride = radial_segments + 1;
  let tau = PI * 2.0;

  let p0 = [0.0, 0.0];
  let p1 = [0.05 * length, 0.95 * radius];
  let p2 = [0.20 * length, radius];
  let p3 = [0.50 * length, radius];

  let p4 = [0.50 * length, radius];
  let p5 = [0.60 * length, radius];
  let p6 = [0.95 * length, 0.3 * radius];
  let p7 = [length, 0.0];

  let mut profile: Vec<[f32; 2]> = Vec::with_capacity(seg_divs * 2 + 1);
  for i in 0..=seg_divs {
    let t = i as f32 / seg_divs as f32;
    profile.push(eval_bezier(p0, p1, p2, p3, t));
  }
  for i in 1..=seg_divs {
    let t = i as f32 / seg_divs as f32;
    profile.push(eval_bezier(p4, p5, p6, p7, t));
  }

  let mut positions = Vec::with_capacity(profile.len() * ring_stride * 3);
  let mut indices = Vec::with_capacity((profile.len() - 1) * radial_segments * 6);
  for point in &profile {
    let x = point[0];
    let r = point[1].max(0.0);
    for j in 0..=radial_segments {
      let angle = tau * (j as f32 / radial_segments as f32);
      let y = r * angle.cos();
      let z = r * angle.sin();
      positions.extend_from_slice(&[x, y, z]);
    }
  }

  for i in 0..(profile.len() - 1) {
    let ring_start = i * ring_stride;
    let next_ring_start = (i + 1) * ring_stride;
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
