//! Generates parameterized duct meshes.

use js_sys::Object;

use crate::cross_section;
use crate::math::{cubic_bezier, EPS};
use crate::mesh::{build_mesh, empty_mesh};
use crate::points::strip_closed_loop;

/// Generates a duct mesh.
pub(crate) fn generate_duct_mesh(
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
    let chord_divs = chord_divs.max(4);
    let spine_divs = usize::max((chord_divs * 2) as usize, 24);
    let spine_width = spine_width.max(0.1);
    let spine_height = spine_height.max(0.1);
    let shape = spine_shape.clamp(-1.0, 1.0);
    let half_w = 0.5 * spine_width;
    let half_h = 0.5 * spine_height;
    let top_str = 0.83_f32;
    let bot_str = 0.83_f32;
    let up_str = 0.83_f32;
    let low_str = 0.83_f32;
    let top_tan = 90.0_f32.to_radians();
    let bot_tan = 90.0_f32.to_radians();

    let tp0 = (0.0, half_h);
    let tp1 = (top_str * spine_width / 3.0, half_h);
    let tp3 = (half_w, shape * half_h);
    let x = (up_str * spine_height * top_tan.cos()) / 3.0;
    let y = (-up_str * spine_height * top_tan.sin()) / 3.0;
    let tp2 = (tp3.0 - x, tp3.1 - y);

    let bp0 = (half_w, shape * half_h);
    let x = (-low_str * spine_height * bot_tan.cos()) / 3.0;
    let y = (-low_str * spine_height * bot_tan.sin()) / 3.0;
    let bp1 = (bp0.0 + x, bp0.1 + y);
    let bp3 = (0.0, -half_h);
    let bp2 = (bot_str * spine_width / 3.0, -half_h);

    let mut bez_pnts = vec![tp0, tp1, tp2, tp3, bp1, bp2, bp3];
    let ite = 3usize;
    let nrp = bez_pnts.len();
    for i in 2..=nrp {
        let idx = nrp - i;
        let mut p = bez_pnts[idx];
        p.0 = -p.0;
        bez_pnts.push(p);
    }

    let mut roll_pnts: Vec<(f32, f32)> = Vec::with_capacity(bez_pnts.len());
    for i in ite..bez_pnts.len() {
        let p = bez_pnts[i];
        roll_pnts.push(p);
    }
    for i in 1..=ite {
        let p = bez_pnts[i];
        roll_pnts.push(p);
    }

    let segment_count = (roll_pnts.len() - 1) / 3;
    let base_divs = spine_divs / segment_count;
    let extra = spine_divs % segment_count;
    let mut spine_points: Vec<(f32, f32)> = Vec::with_capacity(spine_divs + 1);
    for seg in 0..segment_count {
        let steps = base_divs + if seg < extra { 1 } else { 0 };
        if steps == 0 {
            continue;
        }
        let base = seg * 3;
        let p0 = roll_pnts[base];
        let p1 = roll_pnts[base + 1];
        let p2 = roll_pnts[base + 2];
        let p3 = roll_pnts[base + 3];
        for i in 0..=steps {
            if seg > 0 && i == 0 {
                continue;
            }
            let t = i as f32 / steps as f32;
            spine_points.push(cubic_bezier(p0, p1, p2, p3, t));
        }
    }
    strip_closed_loop(&mut spine_points);

    let chord = chord.max(0.1);
    let thickness = thickness.max(0.0);
    let airfoil_raw = cross_section::build_naca4_cross_section(
        chord_divs as usize,
        camber,
        camber_loc,
        thickness,
        true,
    );
    let mut airfoil_points: Vec<(f32, f32)> = airfoil_raw
        .into_iter()
        .map(|(x, z)| {
            let mut z_local = z * chord;
            if invert {
                z_local = -z_local;
            }
            ((x - 0.5) * chord, z_local)
        })
        .collect();
    strip_closed_loop(&mut airfoil_points);

    if spine_points.len() < 3 || airfoil_points.len() < 3 {
        return empty_mesh();
    }

    let spine_count = spine_points.len();
    let airfoil_count = airfoil_points.len();
    let mut positions: Vec<f32> = Vec::with_capacity(spine_count * airfoil_count * 3);
    let mut center_y = 0.0;
    let mut center_z = 0.0;
    for (y, z) in spine_points.iter().copied() {
        center_y += y;
        center_z += z;
    }
    let inv_count = 1.0 / spine_count as f32;
    center_y *= inv_count;
    center_z *= inv_count;

    for i in 0..spine_count {
        let prev = spine_points[(i + spine_count - 1) % spine_count];
        let curr = spine_points[i];
        let next = spine_points[(i + 1) % spine_count];

        let mut ty = next.0 - prev.0;
        let mut tz = next.1 - prev.1;
        let mut t_len = (ty * ty + tz * tz).sqrt();
        if t_len < EPS {
            ty = next.0 - curr.0;
            tz = next.1 - curr.1;
            t_len = (ty * ty + tz * tz).sqrt();
        }
        if t_len < EPS {
            ty = 1.0;
            tz = 0.0;
            t_len = 1.0;
        }
        ty /= t_len;
        tz /= t_len;

        let mut ny = -tz;
        let mut nz = ty;
        let mut n_len = (ny * ny + nz * nz).sqrt();
        if n_len < EPS {
            ny = curr.0 - center_y;
            nz = curr.1 - center_z;
            n_len = (ny * ny + nz * nz).sqrt();
        }
        if n_len < EPS {
            ny = 1.0;
            nz = 0.0;
            n_len = 1.0;
        }
        ny /= n_len;
        nz /= n_len;

        let dy = curr.0 - center_y;
        let dz = curr.1 - center_z;
        if dy * ny + dz * nz < 0.0 {
            ny = -ny;
            nz = -nz;
        }

        for (ax, az) in airfoil_points.iter().copied() {
            positions.push(ax);
            positions.push(curr.0 + ny * az);
            positions.push(curr.1 + nz * az);
        }
    }

    let mut indices: Vec<u32> = Vec::with_capacity(spine_count * airfoil_count * 6);
    for i in 0..spine_count {
        let next_i = (i + 1) % spine_count;
        for j in 0..airfoil_count {
            let next_j = (j + 1) % airfoil_count;
            let a = (i * airfoil_count + j) as u32;
            let b = (next_i * airfoil_count + j) as u32;
            let c = (next_i * airfoil_count + next_j) as u32;
            let d = (i * airfoil_count + next_j) as u32;
            indices.extend_from_slice(&[a, b, c, a, c, d]);
        }
    }

    build_mesh(positions, indices)
}
