//! Normalizes, closes, and resamples planar point sets.

use crate::math::{signed_area, EPS};

/// Centers and isotropically scales a planar point set.
pub(crate) fn normalize_points(points: &[(f32, f32)]) -> Vec<(f32, f32)> {
    if points.is_empty() {
        return Vec::new();
    }
    let mut min_x = points[0].0;
    let mut max_x = points[0].0;
    let mut min_z = points[0].1;
    let mut max_z = points[0].1;
    for (x, _) in points.iter().copied() {
        if x < min_x {
            min_x = x;
        }
        if x > max_x {
            max_x = x;
        }
    }
    for (_, z) in points.iter().copied() {
        if z < min_z {
            min_z = z;
        }
        if z > max_z {
            max_z = z;
        }
    }
    let span_x = max_x - min_x;
    let span_z = max_z - min_z;
    if span_x.abs() < EPS && span_z.abs() < EPS {
        return vec![(0.5, 0.0); points.len()];
    }
    let span = span_x.max(EPS);
    points
        .iter()
        .map(|(x, z)| ((x - min_x) / span, *z / span))
        .collect()
}

/// Centers and anisotropically scales a planar point set.
pub(crate) fn normalize_points_aniso(points: &[(f32, f32)]) -> Vec<(f32, f32)> {
    if points.is_empty() {
        return Vec::new();
    }
    let mut min_x = points[0].0;
    let mut max_x = points[0].0;
    let mut min_z = points[0].1;
    let mut max_z = points[0].1;
    for (x, _) in points.iter().copied() {
        if x < min_x {
            min_x = x;
        }
        if x > max_x {
            max_x = x;
        }
    }
    for (_, z) in points.iter().copied() {
        if z < min_z {
            min_z = z;
        }
        if z > max_z {
            max_z = z;
        }
    }
    let span_x = max_x - min_x;
    let span_z = max_z - min_z;
    if span_x.abs() < EPS && span_z.abs() < EPS {
        return vec![(0.5, 0.0); points.len()];
    }
    let span_x = span_x.max(EPS);
    let span_z = span_z.max(EPS);
    let center_z = (min_z + max_z) * 0.5;
    points
        .iter()
        .map(|(x, z)| ((x - min_x) / span_x, (*z - center_z) / span_z))
        .collect()
}

/// Aligns a point loop to its trailing edge.
pub(crate) fn align_to_trailing_edge(points: &[(f32, f32)]) -> Vec<(f32, f32)> {
    if points.is_empty() {
        return Vec::new();
    }
    let is_closed = if points.len() > 1 {
        let first = points[0];
        let last = points[points.len() - 1];
        (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS
    } else {
        false
    };
    let mut max_x = points[0].0;
    let mut max_index = 0usize;
    let mut best_abs_z = points[0].1.abs();
    for (idx, (x, z)) in points.iter().copied().enumerate().skip(1) {
        let abs_z = z.abs();
        if x > max_x || (x == max_x && abs_z < best_abs_z) {
            max_x = x;
            max_index = idx;
            best_abs_z = abs_z;
        }
    }
    if max_index == 0 {
        let mut aligned = points.to_vec();
        if is_closed {
            let first = aligned[0];
            if aligned.last().copied() != Some(first) {
                aligned.push(first);
            }
        }
        return aligned;
    }
    let mut aligned = Vec::with_capacity(points.len() + if is_closed { 1 } else { 0 });
    aligned.extend_from_slice(&points[max_index..]);
    aligned.extend_from_slice(&points[..max_index]);
    if is_closed {
        let first = aligned[0];
        if aligned.last().copied() != Some(first) {
            aligned.push(first);
        }
    }
    aligned
}

/// Closes a point loop when its endpoints differ.
pub(crate) fn ensure_closed_loop(points: &mut Vec<(f32, f32)>) {
    if points.len() < 2 {
        return;
    }
    let first = points[0];
    let last = points[points.len() - 1];
    if (first.0 - last.0).abs() > EPS || (first.1 - last.1).abs() > EPS {
        points.push(first);
    }
}

/// Removes a duplicated closing point from a loop.
pub(crate) fn strip_closed_loop(points: &mut Vec<(f32, f32)>) {
    if points.len() > 2 {
        let first = points[0];
        let last = points[points.len() - 1];
        if (first.0 - last.0).abs() <= EPS && (first.1 - last.1).abs() <= EPS {
            points.pop();
        }
    }
}

/// Resamples a point loop to the requested count.
pub(crate) fn resample_points(points: &[(f32, f32)], target_count: usize) -> Vec<(f32, f32)> {
    if points.len() == target_count {
        return points.to_vec();
    }
    if points.len() < 2 || target_count < 2 {
        return points.to_vec();
    }
    let is_closed = {
        let first = points[0];
        let last = points[points.len() - 1];
        (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS
    };
    if !is_closed {
        let mut distances = vec![0.0; points.len()];
        for i in 1..points.len() {
            let dx = points[i].0 - points[i - 1].0;
            let dz = points[i].1 - points[i - 1].1;
            distances[i] = distances[i - 1] + (dx * dx + dz * dz).sqrt();
        }
        let total = *distances.last().unwrap_or(&0.0);
        if total <= 0.0 {
            return vec![points[0]; target_count];
        }
        let step = total / (target_count as f32 - 1.0);
        let mut resampled = Vec::with_capacity(target_count);
        let mut cursor = 0usize;
        for i in 0..target_count {
            let target = step * i as f32;
            while cursor + 1 < distances.len() - 1 && distances[cursor + 1] < target {
                cursor += 1;
            }
            let t0 = distances[cursor];
            let t1 = distances[cursor + 1];
            let span = (t1 - t0).max(EPS);
            let mix = ((target - t0) / span).clamp(0.0, 1.0);
            let p0 = points[cursor];
            let p1 = points[cursor + 1];
            resampled.push((p0.0 + (p1.0 - p0.0) * mix, p0.1 + (p1.1 - p0.1) * mix));
        }
        return resampled;
    }
    let source = if is_closed && points.len() > 2 {
        &points[..points.len() - 1]
    } else {
        points
    };
    let mut segment_lengths = Vec::with_capacity(source.len());
    let mut total = 0.0;
    for i in 0..source.len() {
        let next = (i + 1) % source.len();
        let dx = source[next].0 - source[i].0;
        let dz = source[next].1 - source[i].1;
        let length = (dx * dx + dz * dz).sqrt();
        segment_lengths.push(length);
        total += length;
    }
    if total <= 0.0 {
        return vec![points[0]; target_count];
    }
    let unique_count = if target_count > 1 {
        target_count - 1
    } else {
        1
    };
    if unique_count < 2 {
        return vec![points[0]; target_count];
    }
    let step = total / unique_count as f32;
    let mut resampled = Vec::with_capacity(target_count);
    let mut cursor = 0usize;
    let mut cursor_start = 0.0;
    let mut cursor_len = segment_lengths[0];
    for i in 0..unique_count {
        let target = step * i as f32;
        while cursor + 1 < source.len() && cursor_start + cursor_len < target {
            cursor_start += cursor_len;
            cursor += 1;
            cursor_len = segment_lengths[cursor];
        }
        let span = cursor_len.max(EPS);
        let mix = ((target - cursor_start) / span).clamp(0.0, 1.0);
        let p0 = source[cursor];
        let p1 = source[(cursor + 1) % source.len()];
        resampled.push((p0.0 + (p1.0 - p0.0) * mix, p0.1 + (p1.1 - p0.1) * mix));
    }
    if let Some(first) = resampled.first().copied() {
        resampled.push(first);
    }
    resampled
}

/// Aligns and chord-normalizes a section.
pub(crate) fn normalize_section_chord_aligned(
    points: &[(f32, f32)],
    ref_sign: f32,
) -> Vec<(f32, f32)> {
    let mut normalized = normalize_points(points);
    if ref_sign != 0.0 && signed_area(&normalized).signum() != ref_sign.signum() {
        normalized.reverse();
    }
    align_to_trailing_edge(&normalized)
}

/// Aligns and anisotropically normalizes a section.
pub(crate) fn normalize_section_aniso_aligned(
    points: &[(f32, f32)],
    ref_sign: f32,
) -> Vec<(f32, f32)> {
    let mut normalized = normalize_points_aniso(points);
    if normalized.is_empty() {
        return normalized;
    }
    if ref_sign != 0.0 && signed_area(&normalized).signum() != ref_sign.signum() {
        normalized.reverse();
    }
    if ref_sign != 0.0 {
        return align_to_trailing_edge(&normalized);
    }
    let mut aligned = align_to_trailing_edge(&normalized);
    let mut next_idx = 1usize;
    while next_idx < aligned.len()
        && (aligned[next_idx].0 - aligned[0].0).abs() < EPS
        && (aligned[next_idx].1 - aligned[0].1).abs() < EPS
    {
        next_idx += 1;
    }
    if next_idx < aligned.len() {
        let dz = aligned[next_idx].1 - aligned[0].1;
        if dz > 0.0 {
            aligned.reverse();
            aligned = align_to_trailing_edge(&aligned);
        }
    }
    aligned
}

/// Converts flat coordinate values into planar points.
pub(crate) fn points_from_flat(raw: &[f32]) -> Vec<(f32, f32)> {
    if raw.len() < 2 || raw.len() % 2 != 0 {
        return Vec::new();
    }
    let mut pts = Vec::with_capacity(raw.len() / 2);
    for chunk in raw.chunks_exact(2) {
        pts.push((chunk[0], chunk[1]));
    }
    pts
}

/// Flattens planar points into coordinate values.
pub(crate) fn points_to_flat(points: &[(f32, f32)]) -> Vec<f32> {
    let mut flat = Vec::with_capacity(points.len() * 2);
    for (x, z) in points.iter().copied() {
        flat.push(x);
        flat.push(z);
    }
    flat
}

/// Reads one file-based point set from flat storage.
pub(crate) fn read_file_points(
    raw: &[f32],
    cursor: &mut usize,
    count: usize,
) -> Option<Vec<(f32, f32)>> {
    let end = cursor.saturating_add(count.saturating_mul(2));
    if end > raw.len() {
        return None;
    }
    let points = points_from_flat(&raw[*cursor..end]);
    *cursor = end;
    Some(points)
}

/// Aligns and chord-normalizes planar points.
pub(crate) fn normalize_points_chord_aligned(
    points: &[(f32, f32)],
    ref_sign: f32,
    close_loop: bool,
) -> Vec<(f32, f32)> {
    let mut normalized = normalize_section_chord_aligned(points, ref_sign);
    if close_loop {
        ensure_closed_loop(&mut normalized);
    }
    normalized
}

/// Aligns and anisotropically normalizes planar points.
pub(crate) fn normalize_points_aniso_aligned(
    points: &[(f32, f32)],
    ref_sign: f32,
    close_loop: bool,
) -> Vec<(f32, f32)> {
    let mut normalized = normalize_section_aniso_aligned(points, ref_sign);
    if close_loop {
        ensure_closed_loop(&mut normalized);
    }
    normalized
}

/// Resamples multiple cross sections to a common point count.
pub(crate) fn resample_sections(
    sections: &mut [Vec<(f32, f32)>],
    min_points: usize,
) -> usize {
    let mut max_points = min_points.max(2);
    for section in sections.iter() {
        max_points = max_points.max(section.len());
    }
    if max_points < 2 {
        return max_points;
    }
    for section in sections.iter_mut() {
        *section = resample_points(section, max_points);
    }
    max_points
}
