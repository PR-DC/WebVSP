//! Builds and samples parameterized cross-section profiles.

use js_sys::Float32Array;
use std::f32::consts::PI;

use crate::curve::{Curve, CurveType};
use crate::math::{cubic_bezier, cubic_bezier_scalar_deriv, EPS, RADIAL_EPS};
use crate::points::{
    ensure_closed_loop, normalize_points_aniso, points_from_flat, points_to_flat, strip_closed_loop,
};
use num_complex::Complex;

/// Describes an interpolated sample on a closed point loop.
#[derive(Clone, Copy)]
pub(crate) struct LoopSample {
    pub(crate) idx: usize,
    pub(crate) t: f32,
}

/// Lists supported cross-section profile types.
#[derive(Clone, Copy)]
pub(crate) enum CrossSectionType {
    Point,
    Circle,
    Ellipse,
    SuperEllipse,
    RoundedRectangle,
    GeneralFuse,
    FileFuse,
    FourSeries,
    SixSeries,
    Biconvex,
    Wedge,
    EditCurve,
    FileAirfoil,
    CstAirfoil,
    VktAirfoil,
    FourDigitMod,
    FiveDigit,
    FiveDigitMod,
    OneSixSeries,
    Ac25_773,
    Unknown,
}

impl CrossSectionType {
    /// Converts a numeric identifier to its enum value.
    pub(crate) fn from_u32(value: u32) -> Self {
        match value {
            0 => CrossSectionType::Point,
            1 => CrossSectionType::Circle,
            2 => CrossSectionType::Ellipse,
            3 => CrossSectionType::SuperEllipse,
            4 => CrossSectionType::RoundedRectangle,
            5 => CrossSectionType::GeneralFuse,
            6 => CrossSectionType::FileFuse,
            7 => CrossSectionType::FourSeries,
            8 => CrossSectionType::SixSeries,
            9 => CrossSectionType::Biconvex,
            10 => CrossSectionType::Wedge,
            11 => CrossSectionType::EditCurve,
            12 => CrossSectionType::FileAirfoil,
            13 => CrossSectionType::CstAirfoil,
            14 => CrossSectionType::VktAirfoil,
            15 => CrossSectionType::FourDigitMod,
            16 => CrossSectionType::FiveDigit,
            17 => CrossSectionType::FiveDigitMod,
            18 => CrossSectionType::OneSixSeries,
            19 => CrossSectionType::Ac25_773,
            _ => CrossSectionType::Unknown,
        }
    }

    /// Parses a cross-section type name.
    pub(crate) fn from_str(value: &str) -> Self {
        match value {
            "point" => CrossSectionType::Point,
            "circle" => CrossSectionType::Circle,
            "ellipse" => CrossSectionType::Ellipse,
            "super_ellipse" => CrossSectionType::SuperEllipse,
            "rounded_rectangle" => CrossSectionType::RoundedRectangle,
            "general_fuse" => CrossSectionType::GeneralFuse,
            "file_fuse" => CrossSectionType::FileFuse,
            "four_series" => CrossSectionType::FourSeries,
            "six_series" => CrossSectionType::SixSeries,
            "biconvex" => CrossSectionType::Biconvex,
            "wedge" => CrossSectionType::Wedge,
            "edit_curve" => CrossSectionType::EditCurve,
            "af_file" => CrossSectionType::FileAirfoil,
            "cst_airfoil" => CrossSectionType::CstAirfoil,
            "vkt_airfoil" => CrossSectionType::VktAirfoil,
            "four_digit_mod" => CrossSectionType::FourDigitMod,
            "five_digit" => CrossSectionType::FiveDigit,
            "five_digit_mod" => CrossSectionType::FiveDigitMod,
            "one_six_series" => CrossSectionType::OneSixSeries,
            "sixteen_series" => CrossSectionType::OneSixSeries,
            "ac25_773" => CrossSectionType::Ac25_773,
            _ => CrossSectionType::Unknown,
        }
    }

    /// Checks whether the cross section collapses to a point.
    pub(crate) fn is_point(self) -> bool {
        matches!(self, CrossSectionType::Point)
    }
}

/// Stores optional parameters for a cross-section shape.
#[derive(Clone, Copy)]
pub(crate) struct ShapeParams {
    pub(crate) super_n: f32,
    pub(crate) rounded_radius: f32,
}

pub(crate) const SHAPE_PARAM_STRIDE: usize = 32;
const IDX_CAMBER: usize = 0;
const IDX_CAMBER_LOC: usize = 1;
const IDX_THICKNESS: usize = 2;
const IDX_SHARP_TE: usize = 3;
const IDX_SUPER_N: usize = 4;
const IDX_ROUNDED_RADIUS: usize = 5;
const IDX_THICK_LOC: usize = 6;
const IDX_LE_RADIUS_INDEX: usize = 7;
const IDX_SIX_SERIES: usize = 8;
const IDX_SIX_SERIES_A: usize = 9;
const IDX_WEDGE_Z_CAMBER: usize = 10;
const IDX_WEDGE_SYMMETRIC: usize = 11;
const IDX_WEDGE_THICK_LOC_LOW: usize = 12;
const IDX_WEDGE_FLAT_UP: usize = 13;
const IDX_WEDGE_FLAT_LOW: usize = 14;
const IDX_WEDGE_U_FORE_UP: usize = 15;
const IDX_WEDGE_U_FORE_LOW: usize = 16;
const IDX_WEDGE_DU_UP: usize = 17;
const IDX_WEDGE_DU_LOW: usize = 18;
const IDX_GENERAL_FUSE_MAX_WIDTH_LOC: usize = 19;
const IDX_GENERAL_FUSE_CORNER_RADIUS: usize = 20;
const IDX_GENERAL_FUSE_TOP_TAN_ANGLE: usize = 21;
const IDX_GENERAL_FUSE_BOTTOM_TAN_ANGLE: usize = 22;
const IDX_GENERAL_FUSE_TOP_STRENGTH: usize = 23;
const IDX_GENERAL_FUSE_BOTTOM_STRENGTH: usize = 24;
const IDX_GENERAL_FUSE_UPPER_STRENGTH: usize = 25;
const IDX_GENERAL_FUSE_LOWER_STRENGTH: usize = 26;
const IDX_VKT_EPSILON: usize = 27;
const IDX_VKT_KAPPA: usize = 28;
const IDX_VKT_TAU: usize = 29;
const IDX_EDIT_CURVE_TYPE: usize = 30;
const IDX_AC25_COCKPIT_SIDE: usize = 31;

const DEFAULT_CAMBER: f32 = 0.0;
const DEFAULT_CAMBER_LOC: f32 = 0.2;
const DEFAULT_THICKNESS: f32 = 0.1;
const DEFAULT_SUPER_N: f32 = 2.0;
const DEFAULT_ROUNDED_RADIUS: f32 = 0.1;
const DEFAULT_THICK_LOC: f32 = 0.3;
const DEFAULT_LE_RADIUS_INDEX: f32 = 6.0;
const DEFAULT_SIX_SERIES: f32 = 63.0;
const DEFAULT_SIX_SERIES_A: f32 = 1.0;
const DEFAULT_WEDGE_Z_CAMBER: f32 = 0.0;
const DEFAULT_WEDGE_SYMMETRIC: bool = true;
const DEFAULT_WEDGE_THICK_LOC_LOW: f32 = 0.5;
const DEFAULT_WEDGE_FLAT_UP: f32 = 0.0;
const DEFAULT_WEDGE_FLAT_LOW: f32 = 0.0;
const DEFAULT_WEDGE_U_FORE_UP: f32 = 0.75;
const DEFAULT_WEDGE_U_FORE_LOW: f32 = 0.25;
const DEFAULT_WEDGE_DU_UP: f32 = 0.1;
const DEFAULT_WEDGE_DU_LOW: f32 = 0.1;
const DEFAULT_GENERAL_FUSE_MAX_WIDTH_LOC: f32 = 0.0;
const DEFAULT_GENERAL_FUSE_CORNER_RADIUS: f32 = 0.0;
const DEFAULT_GENERAL_FUSE_TOP_TAN_ANGLE: f32 = 90.0;
const DEFAULT_GENERAL_FUSE_BOTTOM_TAN_ANGLE: f32 = 90.0;
const DEFAULT_GENERAL_FUSE_TOP_STRENGTH: f32 = 0.83;
const DEFAULT_GENERAL_FUSE_BOTTOM_STRENGTH: f32 = 0.83;
const DEFAULT_GENERAL_FUSE_UPPER_STRENGTH: f32 = 0.83;
const DEFAULT_GENERAL_FUSE_LOWER_STRENGTH: f32 = 0.83;
const DEFAULT_VKT_EPSILON: f32 = 0.1;
const DEFAULT_VKT_KAPPA: f32 = 0.1;
const DEFAULT_VKT_TAU: f32 = 10.0;
const DEFAULT_EDIT_CURVE_TYPE: u32 = 0;
const DEFAULT_AC25_COCKPIT_SIDE: i32 = 1;
const CARDINAL_ANGLES: [f32; 4] = [0.5 * PI, 0.0, -0.5 * PI, PI];

/// Returns a finite parameter value or its fallback.
fn resolve_f32(value: f32, fallback: f32) -> f32 {
    if value.is_finite() {
        value
    } else {
        fallback
    }
}

/// Converts a finite numeric parameter to a Boolean value.
fn resolve_bool(value: f32, fallback: bool) -> bool {
    if value.is_finite() {
        value != 0.0
    } else {
        fallback
    }
}

/// Stores resolved parameters used to generate a cross section.
#[derive(Clone, Copy)]
pub(crate) struct CrossSectionParams {
    pub(crate) camber: f32,
    pub(crate) camber_loc: f32,
    pub(crate) thickness: f32,
    pub(crate) sharp_te: bool,
    pub(crate) super_n: f32,
    pub(crate) rounded_radius: f32,
    pub(crate) thick_loc: f32,
    pub(crate) le_radius_index: f32,
    pub(crate) six_series: i32,
    pub(crate) six_series_a: f32,
    pub(crate) wedge_z_camber: f32,
    pub(crate) wedge_symmetric: bool,
    pub(crate) wedge_thick_loc_low: f32,
    pub(crate) wedge_flat_up: f32,
    pub(crate) wedge_flat_low: f32,
    pub(crate) wedge_u_fore_up: f32,
    pub(crate) wedge_u_fore_low: f32,
    pub(crate) wedge_du_up: f32,
    pub(crate) wedge_du_low: f32,
    pub(crate) general_fuse_max_width_loc: f32,
    pub(crate) general_fuse_corner_radius: f32,
    pub(crate) general_fuse_top_tan_angle: f32,
    pub(crate) general_fuse_bottom_tan_angle: f32,
    pub(crate) general_fuse_top_strength: f32,
    pub(crate) general_fuse_bottom_strength: f32,
    pub(crate) general_fuse_upper_strength: f32,
    pub(crate) general_fuse_lower_strength: f32,
    pub(crate) vkt_epsilon: f32,
    pub(crate) vkt_kappa: f32,
    pub(crate) vkt_tau: f32,
    pub(crate) edit_curve_type: u32,
    pub(crate) ac25_cockpit_side: i32,
}

/// Reads a raw shape parameter by index.
fn param_at(raw: &[f32], index: usize) -> f32 {
    raw.get(index).copied().unwrap_or(f32::NAN)
}

/// Resolves cross-section parameters from a packed slice.
pub(crate) fn resolve_shape_params_from_slice(raw: &[f32]) -> CrossSectionParams {
    let camber = resolve_f32(param_at(raw, IDX_CAMBER), DEFAULT_CAMBER);
    let camber_loc = resolve_f32(param_at(raw, IDX_CAMBER_LOC), DEFAULT_CAMBER_LOC);
    let thickness = resolve_f32(param_at(raw, IDX_THICKNESS), DEFAULT_THICKNESS);
    let sharp_te = resolve_bool(param_at(raw, IDX_SHARP_TE), true);
    let super_n = resolve_f32(param_at(raw, IDX_SUPER_N), DEFAULT_SUPER_N);
    let rounded_radius = resolve_f32(param_at(raw, IDX_ROUNDED_RADIUS), DEFAULT_ROUNDED_RADIUS);
    let thick_loc = resolve_f32(param_at(raw, IDX_THICK_LOC), DEFAULT_THICK_LOC);
    let le_radius_index =
        resolve_f32(param_at(raw, IDX_LE_RADIUS_INDEX), DEFAULT_LE_RADIUS_INDEX);
    let six_series = resolve_f32(param_at(raw, IDX_SIX_SERIES), DEFAULT_SIX_SERIES).round() as i32;
    let six_series_a = resolve_f32(param_at(raw, IDX_SIX_SERIES_A), DEFAULT_SIX_SERIES_A);
    let wedge_z_camber = resolve_f32(param_at(raw, IDX_WEDGE_Z_CAMBER), DEFAULT_WEDGE_Z_CAMBER);
    let wedge_symmetric =
        resolve_bool(param_at(raw, IDX_WEDGE_SYMMETRIC), DEFAULT_WEDGE_SYMMETRIC);
    let wedge_thick_loc_low =
        resolve_f32(param_at(raw, IDX_WEDGE_THICK_LOC_LOW), DEFAULT_WEDGE_THICK_LOC_LOW);
    let wedge_flat_up = resolve_f32(param_at(raw, IDX_WEDGE_FLAT_UP), DEFAULT_WEDGE_FLAT_UP);
    let wedge_flat_low = resolve_f32(param_at(raw, IDX_WEDGE_FLAT_LOW), DEFAULT_WEDGE_FLAT_LOW);
    let wedge_u_fore_up = resolve_f32(param_at(raw, IDX_WEDGE_U_FORE_UP), DEFAULT_WEDGE_U_FORE_UP);
    let wedge_u_fore_low =
        resolve_f32(param_at(raw, IDX_WEDGE_U_FORE_LOW), DEFAULT_WEDGE_U_FORE_LOW);
    let wedge_du_up = resolve_f32(param_at(raw, IDX_WEDGE_DU_UP), DEFAULT_WEDGE_DU_UP);
    let wedge_du_low = resolve_f32(param_at(raw, IDX_WEDGE_DU_LOW), DEFAULT_WEDGE_DU_LOW);
    let general_fuse_max_width_loc = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_MAX_WIDTH_LOC),
        DEFAULT_GENERAL_FUSE_MAX_WIDTH_LOC,
    );
    let general_fuse_corner_radius = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_CORNER_RADIUS),
        DEFAULT_GENERAL_FUSE_CORNER_RADIUS,
    );
    let general_fuse_top_tan_angle = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_TOP_TAN_ANGLE),
        DEFAULT_GENERAL_FUSE_TOP_TAN_ANGLE,
    );
    let general_fuse_bottom_tan_angle = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_BOTTOM_TAN_ANGLE),
        DEFAULT_GENERAL_FUSE_BOTTOM_TAN_ANGLE,
    );
    let general_fuse_top_strength = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_TOP_STRENGTH),
        DEFAULT_GENERAL_FUSE_TOP_STRENGTH,
    );
    let general_fuse_bottom_strength = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_BOTTOM_STRENGTH),
        DEFAULT_GENERAL_FUSE_BOTTOM_STRENGTH,
    );
    let general_fuse_upper_strength = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_UPPER_STRENGTH),
        DEFAULT_GENERAL_FUSE_UPPER_STRENGTH,
    );
    let general_fuse_lower_strength = resolve_f32(
        param_at(raw, IDX_GENERAL_FUSE_LOWER_STRENGTH),
        DEFAULT_GENERAL_FUSE_LOWER_STRENGTH,
    );
    let vkt_epsilon = resolve_f32(param_at(raw, IDX_VKT_EPSILON), DEFAULT_VKT_EPSILON);
    let vkt_kappa = resolve_f32(param_at(raw, IDX_VKT_KAPPA), DEFAULT_VKT_KAPPA);
    let vkt_tau = resolve_f32(param_at(raw, IDX_VKT_TAU), DEFAULT_VKT_TAU);
    let edit_curve_type =
        resolve_f32(param_at(raw, IDX_EDIT_CURVE_TYPE), DEFAULT_EDIT_CURVE_TYPE as f32) as u32;
    let ac25_cockpit_side = resolve_f32(
        param_at(raw, IDX_AC25_COCKPIT_SIDE),
        DEFAULT_AC25_COCKPIT_SIDE as f32,
    ) as i32;

    CrossSectionParams {
        camber,
        camber_loc,
        thickness,
        sharp_te,
        super_n,
        rounded_radius,
        thick_loc,
        le_radius_index,
        six_series,
        six_series_a,
        wedge_z_camber,
        wedge_symmetric,
        wedge_thick_loc_low,
        wedge_flat_up,
        wedge_flat_low,
        wedge_u_fore_up,
        wedge_u_fore_low,
        wedge_du_up,
        wedge_du_low,
        general_fuse_max_width_loc,
        general_fuse_corner_radius,
        general_fuse_top_tan_angle,
        general_fuse_bottom_tan_angle,
        general_fuse_top_strength,
        general_fuse_bottom_strength,
        general_fuse_upper_strength,
        general_fuse_lower_strength,
        vkt_epsilon,
        vkt_kappa,
        vkt_tau,
        edit_curve_type,
        ac25_cockpit_side,
    }
}

/// Resolves core cross-section parameters from explicit values.
pub(crate) fn resolve_shape_params_from_values(
    camber: f32,
    camber_loc: f32,
    thickness: f32,
    sharp_te: f32,
    super_n: f32,
    rounded_radius: f32,
) -> CrossSectionParams {
    let mut params = resolve_shape_params_from_slice(&[]);
    params.camber = resolve_f32(camber, DEFAULT_CAMBER);
    params.camber_loc = resolve_f32(camber_loc, DEFAULT_CAMBER_LOC);
    params.thickness = resolve_f32(thickness, DEFAULT_THICKNESS);
    params.sharp_te = resolve_bool(sharp_te, true);
    params.super_n = resolve_f32(super_n, DEFAULT_SUPER_N);
    params.rounded_radius = resolve_f32(rounded_radius, DEFAULT_ROUNDED_RADIUS);
    params
}

/// Calculates ideal lift coefficient for four-digit camber.
fn calc_four_digit_cli(m: f32, p: f32) -> f32 {
    if m <= 0.0 || p < 0.1 || p > 0.9 {
        return 0.0;
    }

    let p2 = p * p;
    let p3 = p2 * p;
    let p4 = p2 * p2;
    let acos_term = (2.0 * p - 1.0).clamp(-1.0, 1.0).acos();
    let sqrt_term = (4.0 * p - 4.0 * p2).max(0.0).sqrt();

    let numerator = -((m - 2.0 * m * p) * (2.0 * acos_term).sin()
        + (2.0 * m - 4.0 * m * p) * acos_term
        + sqrt_term * (16.0 * m * p2 - 16.0 * m * p + 4.0 * m)
        - 2.0 * PI * m * p2
        + 4.0 * PI * m * p
        - 2.0 * PI * m);
    let denom = 2.0 * p4 - 4.0 * p3 + 2.0 * p2;
    if denom.abs() < EPS {
        0.0
    } else {
        numerator / denom
    }
}

/// Calculates four-digit camber from ideal lift coefficient.
fn calc_four_digit_camber(cli: f32, p: f32) -> f32 {
    if p < 0.1 || p > 0.9 {
        return 0.0;
    }
    let cli1 = calc_four_digit_cli(1.0, p);
    if cli1.abs() < EPS {
        0.0
    } else {
        cli / cli1
    }
}

/// Remaps chord position to move maximum thickness.
fn remap_x_for_thick_loc(x: f32, thick_loc: f32) -> f32 {
    let m = thick_loc.clamp(0.05, 0.95);
    let ref_m = 0.3_f32;
    if (m - ref_m).abs() < 1.0e-6 {
        return x;
    }
    if x <= m {
        (x / m) * ref_m
    } else {
        1.0 - (1.0 - x) * ((1.0 - ref_m) / (1.0 - m))
    }
}

/// Evaluates the NACA four-digit thickness distribution.
fn naca4_thickness(
    x: f32,
    thickness: f32,
    sharp_te: bool,
    le_radius_index: f32,
    thick_loc: Option<f32>,
) -> f32 {
    let mut x = x.clamp(0.0, 1.0);
    if let Some(loc) = thick_loc {
        x = remap_x_for_thick_loc(x, loc);
    }
    let t = thickness.max(0.0);
    let radius_scale = (le_radius_index / 6.0).max(0.0);
    let a0 = 0.2969 * radius_scale;
    let a1 = -0.1260;
    let a2 = -0.3516;
    let a3 = 0.2843;
    let te_target = if sharp_te { 0.0 } else { 0.002 };
    let a4 = te_target - (a0 + a1 + a2 + a3);
    5.0
        * t
        * (a0 * x.sqrt() + a1 * x + a2 * x * x + a3 * x * x * x + a4 * x * x * x * x)
}

/// Builds raw points for a cross-section type.
pub(crate) fn build_cross_section_points_from_type(
    cross_section_type: CrossSectionType,
    chord_divs: u32,
    params: CrossSectionParams,
    file_points: &[(f32, f32)],
) -> Vec<(f32, f32)> {
    let divs = chord_divs.max(4) as usize;
    match cross_section_type {
        CrossSectionType::Point => build_point_cross_section(divs),
        CrossSectionType::Circle => build_ellipse_cross_section(divs, 1.0),
        CrossSectionType::Ellipse => build_ellipse_cross_section(divs, params.thickness),
        CrossSectionType::SuperEllipse => {
            build_super_ellipse_cross_section(divs, params.thickness, params.super_n)
        }
        CrossSectionType::RoundedRectangle => {
            build_rounded_rect_cross_section(divs, params.thickness, params.rounded_radius)
        }
        CrossSectionType::GeneralFuse => build_general_fuse_cross_section(divs, params),
        CrossSectionType::FileFuse => build_file_fuse_cross_section(divs, file_points),
        CrossSectionType::EditCurve => build_edit_curve_cross_section(divs, params, file_points),
        CrossSectionType::Ac25_773 => build_ac25_773_cross_section(params),
        CrossSectionType::Biconvex => build_biconvex_cross_section(divs, params.thickness),
        CrossSectionType::Wedge => build_wedge_cross_section(
            params.thickness,
            params.thick_loc,
            params.wedge_thick_loc_low,
            params.wedge_flat_up,
            params.wedge_flat_low,
            params.wedge_z_camber,
            params.wedge_u_fore_up,
            params.wedge_u_fore_low,
            params.wedge_du_up,
            params.wedge_du_low,
            params.wedge_symmetric,
        ),
        CrossSectionType::FourSeries => build_naca4_cross_section(
            divs,
            params.camber,
            params.camber_loc,
            params.thickness,
            params.sharp_te,
        ),
        CrossSectionType::FourDigitMod => build_naca4_mod_cross_section(
            divs,
            params.camber,
            params.camber_loc,
            params.thickness,
            params.thick_loc,
            params.le_radius_index,
            params.sharp_te,
        ),
        CrossSectionType::FiveDigit => build_naca5_cross_section(
            divs,
            params.camber,
            params.camber_loc,
            params.thickness,
            params.sharp_te,
        ),
        CrossSectionType::FiveDigitMod => build_naca5_mod_cross_section(
            divs,
            params.camber,
            params.camber_loc,
            params.thickness,
            params.thick_loc,
            params.le_radius_index,
            params.sharp_te,
        ),
        CrossSectionType::SixSeries => build_six_series_cross_section(divs, params),
        CrossSectionType::OneSixSeries => build_naca16_cross_section(
            divs,
            params.thickness,
            params.camber,
            params.sharp_te,
        ),
        CrossSectionType::FileAirfoil => {
            if file_points.len() >= 4 {
                file_points.to_vec()
            } else {
                build_naca4_cross_section(
                    divs,
                    params.camber,
                    params.camber_loc,
                    params.thickness,
                    params.sharp_te,
                )
            }
        }
        CrossSectionType::CstAirfoil => {
            if file_points.len() >= 4 {
                file_points.to_vec()
            } else {
                build_cst_airfoil_cross_section(divs)
            }
        }
        CrossSectionType::VktAirfoil => build_vkt_airfoil_cross_section(divs, params),
        CrossSectionType::Unknown => build_naca4_cross_section(
            divs,
            params.camber,
            params.camber_loc,
            params.thickness,
            params.sharp_te,
        ),
    }
}

/// Builds and normalizes points for a cross-section type.
pub(crate) fn build_cross_section_points(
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
    let file_raw = file_points.to_vec();
    let file_pts = points_from_flat(&file_raw);
    let cross_section_type = CrossSectionType::from_str(cross_section_type);
    let sharp_te = if sharp_te { 1.0 } else { 0.0 };
    let params = resolve_shape_params_from_values(
        camber,
        camber_loc,
        thickness,
        sharp_te,
        super_n,
        rounded_radius,
    );
    let points = build_cross_section_points_from_type(cross_section_type, chord_divs, params, &file_pts);
    Float32Array::from(points_to_flat(&points).as_slice())
}

/// Builds a NACA four-digit airfoil cross section.
pub(crate) fn build_naca4_cross_section(
    chord_divs: usize,
    camber: f32,
    camber_loc: f32,
    thickness: f32,
    sharp_te: bool,
) -> Vec<(f32, f32)> {
    let mut x_vals = Vec::with_capacity(chord_divs + 1);
    for i in 0..=chord_divs {
        let beta = PI * (i as f32) / (chord_divs as f32);
        let x = 0.5 * (1.0 - beta.cos());
        x_vals.push(x);
    }

    let a5 = if sharp_te { -0.1036 } else { -0.1015 };

    let mut upper = Vec::with_capacity(chord_divs + 1);
    let mut lower = Vec::with_capacity(chord_divs + 1);

    for &x in &x_vals {
        let yt = 5.0
            * thickness
            * (0.2969 * x.sqrt()
                - 0.1260 * x
                - 0.3516 * x * x
                + 0.2843 * x * x * x
                + a5 * x * x * x * x);

        let (yc, dyc_dx) = if camber <= 0.0 || camber_loc <= 0.0 || camber_loc >= 1.0 {
            (0.0, 0.0)
        } else if x < camber_loc {
            let m = camber;
            let p = camber_loc;
            (
                m / (p * p) * (2.0 * p * x - x * x),
                2.0 * m / (p * p) * (p - x),
            )
        } else {
            let m = camber;
            let p = camber_loc;
            (
                m / ((1.0 - p) * (1.0 - p)) * ((1.0 - 2.0 * p) + 2.0 * p * x - x * x),
                2.0 * m / ((1.0 - p) * (1.0 - p)) * (p - x),
            )
        };

        let theta = dyc_dx.atan();

        let xu = x - yt * theta.sin();
        let zu = yc + yt * theta.cos();
        let xl = x + yt * theta.sin();
        let zl = yc - yt * theta.cos();

        upper.push((xu, zu));
        lower.push((xl, zl));
    }

    let mut loop_pts = Vec::with_capacity(chord_divs * 2 + 1);
    for i in (0..upper.len()).rev() {
        loop_pts.push(upper[i]);
    }
    for i in 1..lower.len() {
        loop_pts.push(lower[i]);
    }

    loop_pts
}

/// Builds a modified NACA four-digit airfoil.
fn build_naca4_mod_cross_section(
    chord_divs: usize,
    camber: f32,
    camber_loc: f32,
    thickness: f32,
    thick_loc: f32,
    le_radius_index: f32,
    sharp_te: bool,
) -> Vec<(f32, f32)> {
    let mut x_vals = Vec::with_capacity(chord_divs + 1);
    for i in 0..=chord_divs {
        let beta = PI * (i as f32) / (chord_divs as f32);
        let x = 0.5 * (1.0 - beta.cos());
        x_vals.push(x);
    }

    let mut upper = Vec::with_capacity(chord_divs + 1);
    let mut lower = Vec::with_capacity(chord_divs + 1);

    for &x in &x_vals {
        let yt = naca4_thickness(
            x,
            thickness,
            sharp_te,
            le_radius_index,
            Some(thick_loc),
        );

        let (yc, dyc_dx) = if camber <= 0.0 || camber_loc <= 0.0 || camber_loc >= 1.0 {
            (0.0, 0.0)
        } else if x < camber_loc {
            let m = camber;
            let p = camber_loc;
            (
                m / (p * p) * (2.0 * p * x - x * x),
                2.0 * m / (p * p) * (p - x),
            )
        } else {
            let m = camber;
            let p = camber_loc;
            (
                m / ((1.0 - p) * (1.0 - p)) * ((1.0 - 2.0 * p) + 2.0 * p * x - x * x),
                2.0 * m / ((1.0 - p) * (1.0 - p)) * (p - x),
            )
        };

        let theta = dyc_dx.atan();
        let xu = x - yt * theta.sin();
        let zu = yc + yt * theta.cos();
        let xl = x + yt * theta.sin();
        let zl = yc - yt * theta.cos();

        upper.push((xu, zu));
        lower.push((xl, zl));
    }

    let mut loop_pts = Vec::with_capacity(chord_divs * 2 + 1);
    for i in (0..upper.len()).rev() {
        loop_pts.push(upper[i]);
    }
    for i in 1..lower.len() {
        loop_pts.push(lower[i]);
    }

    loop_pts
}

/// Builds a NACA five-digit airfoil cross section.
fn build_naca5_cross_section(
    chord_divs: usize,
    ideal_cl: f32,
    camber_loc: f32,
    thickness: f32,
    sharp_te: bool,
) -> Vec<(f32, f32)> {
    let camber = calc_four_digit_camber(ideal_cl, camber_loc);
    build_naca4_cross_section(chord_divs, camber, camber_loc, thickness, sharp_te)
}

/// Builds a modified NACA five-digit airfoil.
fn build_naca5_mod_cross_section(
    chord_divs: usize,
    ideal_cl: f32,
    camber_loc: f32,
    thickness: f32,
    thick_loc: f32,
    le_radius_index: f32,
    sharp_te: bool,
) -> Vec<(f32, f32)> {
    let camber = calc_four_digit_camber(ideal_cl, camber_loc);
    build_naca4_mod_cross_section(
        chord_divs,
        camber,
        camber_loc,
        thickness,
        thick_loc,
        le_radius_index,
        sharp_te,
    )
}

/// Builds a NACA six-series airfoil cross section.
fn build_six_series_cross_section(
    chord_divs: usize,
    params: CrossSectionParams,
) -> Vec<(f32, f32)> {
    let series = params.six_series.abs();
    let loc_digit = (series % 10).max(1) as f32;
    let camber_loc = (loc_digit / 10.0).clamp(0.1, 0.9);
    let cli = params.camber * params.six_series_a;
    let camber = calc_four_digit_camber(cli, camber_loc);
    build_naca4_cross_section(
        chord_divs,
        camber,
        camber_loc,
        params.thickness,
        true,
    )
}

/// Builds a biconvex airfoil cross section.
fn build_biconvex_cross_section(chord_divs: usize, thickness: f32) -> Vec<(f32, f32)> {
    let mut x_vals = Vec::with_capacity(chord_divs + 1);
    for i in 0..=chord_divs {
        let beta = PI * (i as f32) / (chord_divs as f32);
        let x = 0.5 * (1.0 - beta.cos());
        x_vals.push(x);
    }

    let t = thickness.max(0.0);
    let mut upper = Vec::with_capacity(chord_divs + 1);
    let mut lower = Vec::with_capacity(chord_divs + 1);
    for &x in &x_vals {
        let yt = 2.0 * t * x * (1.0 - x);
        upper.push((x, yt));
        lower.push((x, -yt));
    }

    let mut loop_pts = Vec::with_capacity(chord_divs * 2 + 1);
    for i in (0..upper.len()).rev() {
        loop_pts.push(upper[i]);
    }
    for i in 1..lower.len() {
        loop_pts.push(lower[i]);
    }
    loop_pts
}

/// Builds a wedge airfoil cross section.
fn build_wedge_cross_section(
    thickness: f32,
    thick_loc: f32,
    thick_loc_low: f32,
    flat_up: f32,
    flat_low: f32,
    z_camber: f32,
    _u_fore_up: f32,
    _u_fore_low: f32,
    _du_up: f32,
    _du_low: f32,
    symmetric: bool,
) -> Vec<(f32, f32)> {
    let t = thickness.max(0.0);
    let half = 0.5 * t;
    let upper_loc = thick_loc.clamp(0.0, 1.0);
    let mut lower_loc = thick_loc_low.clamp(0.0, 1.0);
    let mut flat_low = flat_low.max(0.0);
    if symmetric {
        lower_loc = upper_loc;
        flat_low = flat_up.max(0.0);
    }

    let flat_up = flat_up.max(0.0).min((1.0 - upper_loc).max(0.0));
    let flat_low = flat_low.max(0.0).min((1.0 - lower_loc).max(0.0));
    let upper_flat_x = (upper_loc + flat_up).min(1.0);
    let lower_flat_x = (lower_loc + flat_low).min(1.0);
    let camber_at = |x: f32| {
        if z_camber.abs() < EPS {
            0.0
        } else {
            let s = x.clamp(0.0, 1.0);
            z_camber * (4.0 * s * (1.0 - s))
        }
    };

    let mut pts: Vec<(f32, f32)> = Vec::with_capacity(7);
    let lower_camber = camber_at(lower_loc);
    let upper_camber = camber_at(upper_loc);
    let lower_z = -half + lower_camber;
    let upper_z = half + upper_camber;
    pts.push((1.0, camber_at(1.0)));
    if flat_low > 0.001 {
        pts.push((lower_flat_x, lower_z));
    }
    pts.push((lower_loc, lower_z));
    pts.push((0.0, camber_at(0.0)));
    pts.push((upper_loc, upper_z));
    if flat_up > 0.001 {
        pts.push((upper_flat_x, upper_z));
    }
    ensure_closed_loop(&mut pts);

    let mut lengths: Vec<f32> = Vec::with_capacity(pts.len());
    lengths.push(0.0);
    for i in 1..pts.len() {
        let dx = pts[i].0 - pts[i - 1].0;
        let dz = pts[i].1 - pts[i - 1].1;
        let seg_len = (dx * dx + dz * dz).sqrt();
        lengths.push(lengths[i - 1] + seg_len);
    }

    let total_len = *lengths.last().unwrap_or(&0.0);
    if total_len < EPS {
        return pts;
    }

    let samples = usize::max(16, (pts.len().saturating_sub(1)) * 8);
    let mut loop_pts = Vec::with_capacity(samples + 1);
    for i in 0..=samples {
        let target = total_len * (i as f32 / samples as f32);
        let mut seg = 0usize;
        while seg + 1 < lengths.len() && lengths[seg + 1] < target {
            seg += 1;
        }
        let start_len = lengths[seg];
        let end_len = lengths.get(seg + 1).copied().unwrap_or(total_len);
        let seg_len = (end_len - start_len).max(EPS);
        let t = ((target - start_len) / seg_len).clamp(0.0, 1.0);
        let p0 = pts[seg];
        let p1 = pts[(seg + 1).min(pts.len().saturating_sub(1))];
        loop_pts.push((p0.0 + (p1.0 - p0.0) * t, p0.1 + (p1.1 - p0.1) * t));
    }
    ensure_closed_loop(&mut loop_pts);
    loop_pts
}

/// Stores coefficients for the NACA 16-series thickness distribution.
struct Naca16ThicknessCoefficients {
    t_ratio: f32,
    thickness_loc: f32,
    a0: f32,
    a1: f32,
    a2: f32,
    a3: f32,
    d0: f32,
    d1: f32,
    d2: f32,
    d3: f32,
}

impl Naca16ThicknessCoefficients {
    /// Creates a new value.
    fn new(thickness: f32, sharp_te: bool) -> Self {
        let tocref = 0.2_f32;
        let mt = 0.5_f32;
        let xmtsq = mt * mt;
        let xmtcu = xmtsq * mt;
        let srxmt = mt.sqrt();
        let le_radius_indx = 4.0_f32;
        let mut rle = (1.1019_f32 / 36.0_f32) * tocref * tocref * le_radius_indx * le_radius_indx;
        if le_radius_indx > 8.0 {
            let rle8 = (1.1019_f32 / 36.0_f32) * tocref * tocref * 64.0_f32;
            let rle9 = 1.1019_f32 * tocref * tocref * 3.0_f32;
            let di = le_radius_indx - 8.0_f32;
            rle = rle8 + di * (rle9 - rle8);
        }

        let d0 = if sharp_te { 0.0 } else { 0.01_f32 * tocref };
        let c1 = 0.244364095382286_f32;
        let c2 = -0.677199764201376_f32;
        let c3 = 1.609809719636767_f32;
        let c4 = -0.672612098884539_f32;
        let d1 = (c1 + c2 * mt + c3 * xmtsq) / (1.0_f32 + c4 * mt);
        let d3 = (tocref + d1 * mt - d1 - 2.0_f32 * d0)
            / (xmtcu - 3.0_f32 * xmtsq + 3.0_f32 * mt - 1.0_f32);
        let d2 = (3.0_f32 * tocref + 4.0_f32 * d1 * mt - 4.0_f32 * d1 - 6.0_f32 * d0)
            / (2.0_f32 * xmtsq - 4.0_f32 * mt + 2.0_f32);

        let a0 = (2.0_f32 * rle).sqrt();
        let ypp = -(3.0_f32 * tocref + 2.0_f32 * d1 * mt - 2.0_f32 * d1 - 6.0_f32 * d0)
            / (xmtsq - 2.0_f32 * mt + 1.0_f32);
        let a3 =
            (4.0_f32 * tocref + 4.0_f32 * ypp * xmtsq - 3.0_f32 * a0 * srxmt)
                / (8.0_f32 * xmtcu);
        let a2 = -(srxmt * tocref + 4.0_f32 * a3 * srxmt * xmtcu - a0 * mt)
            / (2.0_f32 * srxmt * xmtsq);
        let a1 = (tocref - 2.0_f32 * a3 * xmtcu - 2.0_f32 * a2 * xmtsq - 2.0_f32 * a0 * srxmt)
            / (2.0_f32 * mt);

        Self {
            t_ratio: if thickness > 0.0 { thickness / tocref } else { 0.0 },
            thickness_loc: mt,
            a0,
            a1,
            a2,
            a3,
            d0,
            d1,
            d2,
            d3,
        }
    }

    /// Evaluates thickness at the requested chord position.
    fn thickness_at(&self, x: f32) -> f32 {
        if self.t_ratio <= 0.0 {
            return 0.0;
        }
        let x = x.clamp(0.0, 1.0);
        if x < self.thickness_loc {
            let sqrtx = x.sqrt();
            let x2 = x * x;
            let x3 = x2 * x;
            self.t_ratio * (self.a0 * sqrtx + self.a1 * x + self.a2 * x2 + self.a3 * x3)
        } else {
            let omx = 1.0_f32 - x;
            let omx2 = omx * omx;
            let omx3 = omx2 * omx;
            self.t_ratio * (self.d0 + self.d1 * omx + self.d2 * omx2 + self.d3 * omx3)
        }
    }
}

/// Evaluates the NACA 16-series camber line.
fn build_naca16_camber(x: f32, ideal_cl: f32) -> (f32, f32) {
    if ideal_cl == 0.0 {
        return (0.0, 0.0);
    }
    let k = ideal_cl / (4.0_f32 * PI);
    let x_safe = x.clamp(1.0e-6, 1.0 - 1.0e-6);
    let omx = 1.0_f32 - x_safe;
    let y = if x <= 0.0 || x >= 1.0 {
        0.0
    } else {
        -k * (omx * omx.ln() + x_safe * x_safe.ln())
    };
    let dy_dx = k * (omx.ln() - x_safe.ln());
    (y, dy_dx)
}

/// Builds a NACA 16-series airfoil cross section.
fn build_naca16_cross_section(
    chord_divs: usize,
    thickness: f32,
    ideal_cl: f32,
    sharp_te: bool,
) -> Vec<(f32, f32)> {
    let mut x_vals = Vec::with_capacity(chord_divs + 1);
    for i in 0..=chord_divs {
        let beta = PI * (i as f32) / (chord_divs as f32);
        let x = 0.5 * (1.0 - beta.cos());
        x_vals.push(x);
    }

    let thickness_coeffs = Naca16ThicknessCoefficients::new(thickness.max(0.0), sharp_te);

    let mut upper = Vec::with_capacity(chord_divs + 1);
    let mut lower = Vec::with_capacity(chord_divs + 1);
    for &x in &x_vals {
        let yt = thickness_coeffs.thickness_at(x);
        let (yc, dyc_dx) = build_naca16_camber(x, ideal_cl);
        let theta = dyc_dx.atan();

        let xu = x - yt * theta.sin();
        let zu = yc + yt * theta.cos();
        let xl = x + yt * theta.sin();
        let zl = yc - yt * theta.cos();

        upper.push((xu, zu));
        lower.push((xl, zl));
    }

    let mut loop_pts = Vec::with_capacity(chord_divs * 2 + 1);
    for i in (0..upper.len()).rev() {
        loop_pts.push(upper[i]);
    }
    for i in 1..lower.len() {
        loop_pts.push(lower[i]);
    }

    loop_pts
}

const CST_DEFAULT_COEFFS: [f32; 8] = [
    0.17098759,
    0.1572869,
    0.16231166,
    0.14362319,
    0.14921846,
    0.1372184,
    0.14072063,
    0.14110477,
];

/// Computes a binomial coefficient.
fn binomial_coeff(n: usize, k: usize) -> f32 {
    if k > n {
        return 0.0;
    }
    let mut result = 1.0;
    for i in 0..k {
        result *= (n - i) as f32 / (i + 1) as f32;
    }
    result
}

/// Evaluates the class function for a CST airfoil.
fn cst_class(x: f32) -> f32 {
    if x <= 0.0 || x >= 1.0 {
        return 0.0;
    }
    x.sqrt() * (1.0 - x)
}

/// Evaluates the Bernstein shape function for a CST airfoil.
fn cst_shape(coeffs: &[f32], x: f32) -> f32 {
    if coeffs.is_empty() {
        return 0.0;
    }
    let n = coeffs.len() - 1;
    let mut sum = 0.0;
    for (i, coeff) in coeffs.iter().copied().enumerate() {
        let binom = binomial_coeff(n, i);
        let term = binom * x.powi(i as i32) * (1.0 - x).powi((n - i) as i32);
        sum += coeff * term;
    }
    sum
}

/// Builds a class-shape-transformation airfoil.
fn build_cst_airfoil_cross_section(chord_divs: usize) -> Vec<(f32, f32)> {
    let count = chord_divs.max(8);
    let mut x_vals = Vec::with_capacity(count + 1);
    for i in 0..=count {
        let beta = PI * (i as f32) / (count as f32);
        let x = 0.5 * (1.0 - beta.cos());
        x_vals.push(x);
    }

    let upper_coeffs = CST_DEFAULT_COEFFS;
    let lower_coeffs: Vec<f32> = CST_DEFAULT_COEFFS.iter().map(|v| -v).collect();

    let mut upper = Vec::with_capacity(count + 1);
    let mut lower = Vec::with_capacity(count + 1);
    for &x in &x_vals {
        let class = cst_class(x);
        let yu = class * cst_shape(&upper_coeffs, x);
        let yl = class * cst_shape(&lower_coeffs, x);
        upper.push((x, yu));
        lower.push((x, yl));
    }

    let mut loop_pts = Vec::with_capacity(count * 2 + 1);
    for i in (0..upper.len()).rev() {
        loop_pts.push(upper[i]);
    }
    for i in 1..lower.len() {
        loop_pts.push(lower[i]);
    }
    loop_pts
}

/// Evaluates a point on a von Karman-Trefftz airfoil.
fn vkt_airfoil_point(theta: f32, epsilon: f32, kappa: f32, tau: f32) -> (f32, f32) {
    let ell = 0.25_f32;
    let a = ell * ((1.0 + epsilon).powi(2) + kappa * kappa).sqrt();
    if a.abs() < EPS {
        return (0.0, 0.0);
    }
    let beta = (ell * kappa / a).asin();
    let n = 2.0 - tau / PI;
    let mu = Complex::new(-ell * epsilon, ell * kappa);

    let xi = a * (theta - beta).cos() + mu.re;
    let eta = a * (theta - beta).sin() + mu.im;
    let zeta = Complex::new(xi, eta);

    let ell_c = Complex::new(ell, 0.0);
    let temp = (zeta - ell_c).powf(n) / (zeta + ell_c).powf(n);
    let z = Complex::new(n * ell, 0.0) * (Complex::new(1.0, 0.0) + temp)
        / (Complex::new(1.0, 0.0) - temp);
    (z.re, z.im)
}

/// Builds a von Karman-Trefftz airfoil cross section.
fn build_vkt_airfoil_cross_section(divs: usize, params: CrossSectionParams) -> Vec<(f32, f32)> {
    let mut npts = usize::max(101, divs.saturating_mul(2) + 1);
    if npts % 2 == 0 {
        npts += 1;
    }

    let epsilon = params.vkt_epsilon;
    let kappa = params.vkt_kappa;
    let tau = params.vkt_tau.to_radians();

    let mut points: Vec<(f32, f32)> = Vec::with_capacity(npts);
    let mut ile = 0usize;
    let mut dmax = -1.0f32;
    let mut te = (0.0f32, 0.0f32);

    for i in 0..(npts - 1) {
        let theta = 2.0 * PI * (1.0 - i as f32 / (npts - 1) as f32);
        let p = vkt_airfoil_point(theta, epsilon, kappa, tau);
        if i == 0 {
            te = p;
        }
        let dx = p.0 - te.0;
        let dy = p.1 - te.1;
        let d = (dx * dx + dy * dy).sqrt();
        if d > dmax {
            dmax = d;
            ile = i;
        }
        points.push(p);
    }
    points.push(points[0]);

    let le = points[ile];
    let scale = (te.0 - le.0).abs().max(EPS);
    for p in &mut points {
        p.0 = (p.0 - le.0) / scale;
        p.1 = p.1 / scale;
    }

    points
}

/// Defines one cubic Bezier segment with four control points.
type BezierSeg = [(f32, f32); 4];

const CUBIC_BEZIER_CIRCLE_CONST: f32 = 1.3324407;

/// Adds two two-dimensional vectors.
fn vec2_add(a: (f32, f32), b: (f32, f32)) -> (f32, f32) {
    (a.0 + b.0, a.1 + b.1)
}

/// Subtracts two two-dimensional vectors.
fn vec2_sub(a: (f32, f32), b: (f32, f32)) -> (f32, f32) {
    (a.0 - b.0, a.1 - b.1)
}

/// Scales a two-dimensional vector.
fn vec2_mul(a: (f32, f32), s: f32) -> (f32, f32) {
    (a.0 * s, a.1 * s)
}

/// Computes the dot product of two two-dimensional vectors.
fn vec2_dot(a: (f32, f32), b: (f32, f32)) -> f32 {
    a.0 * b.0 + a.1 * b.1
}

/// Computes the length of a two-dimensional vector.
fn vec2_len(a: (f32, f32)) -> f32 {
    (a.0 * a.0 + a.1 * a.1).sqrt()
}

/// Normalizes a two-dimensional vector.
fn vec2_norm(a: (f32, f32)) -> (f32, f32) {
    let len = vec2_len(a);
    if len > EPS {
        (a.0 / len, a.1 / len)
    } else {
        (0.0, 0.0)
    }
}

/// Evaluates a point on a cubic Bezier segment.
fn bezier_point(seg: &BezierSeg, t: f32) -> (f32, f32) {
    cubic_bezier(seg[0], seg[1], seg[2], seg[3], t)
}

/// Evaluates the derivative of a cubic Bezier segment.
fn bezier_deriv(seg: &BezierSeg, t: f32) -> (f32, f32) {
    (
        cubic_bezier_scalar_deriv(seg[0].0, seg[1].0, seg[2].0, seg[3].0, t),
        cubic_bezier_scalar_deriv(seg[0].1, seg[1].1, seg[2].1, seg[3].1, t),
    )
}

/// Finds a backward Bezier trim parameter.
fn find_trim_t_backward(seg: &BezierSeg, corner: (f32, f32), target: f32) -> Option<f32> {
    let dist_start = vec2_len(vec2_sub(bezier_point(seg, 0.0), corner));
    if dist_start < target {
        return None;
    }
    let mut low = 0.0f32;
    let mut high = 1.0f32;
    for _ in 0..24 {
        let mid = (low + high) * 0.5;
        let dist = vec2_len(vec2_sub(bezier_point(seg, mid), corner));
        if dist > target {
            low = mid;
        } else {
            high = mid;
        }
    }
    Some(high)
}

/// Finds a forward Bezier trim parameter.
fn find_trim_t_forward(seg: &BezierSeg, corner: (f32, f32), target: f32) -> Option<f32> {
    let dist_end = vec2_len(vec2_sub(bezier_point(seg, 1.0), corner));
    if dist_end < target {
        return None;
    }
    let mut low = 0.0f32;
    let mut high = 1.0f32;
    for _ in 0..24 {
        let mid = (low + high) * 0.5;
        let dist = vec2_len(vec2_sub(bezier_point(seg, mid), corner));
        if dist < target {
            low = mid;
        } else {
            high = mid;
        }
    }
    Some(high)
}

/// Builds corner-rounding arcs between Bezier segments.
fn build_rounding_arcs(
    segments: &[BezierSeg],
    joint: usize,
    radius: f32,
) -> Option<(usize, f32, f32, [BezierSeg; 2])> {
    let seg_count = segments.len();
    if seg_count == 0 || joint >= seg_count || radius <= EPS {
        return None;
    }
    let prev = (joint + seg_count - 1) % seg_count;
    let prev_seg = &segments[prev];
    let next_seg = &segments[joint];
    let corner = prev_seg[3];

    let prev_dir = vec2_norm(bezier_deriv(prev_seg, 1.0));
    let next_dir = vec2_norm(bezier_deriv(next_seg, 0.0));
    if vec2_len(prev_dir) <= EPS || vec2_len(next_dir) <= EPS {
        return None;
    }

    let dprod = vec2_dot(prev_dir, (-next_dir.0, -next_dir.1)).clamp(-1.0, 1.0);
    if dprod.abs() >= 1.0 - EPS * 10.0 {
        return None;
    }
    let theta = dprod.acos();
    let half_theta = theta * 0.5;
    let sin_half = half_theta.sin();
    if sin_half.abs() <= EPS {
        return None;
    }
    let ltrim = radius / half_theta.tan();
    if !ltrim.is_finite() {
        return None;
    }

    let tbkwd = find_trim_t_backward(prev_seg, corner, ltrim)?;
    let tfwd = find_trim_t_forward(next_seg, corner, ltrim)?;
    let fim1 = bezier_point(prev_seg, tbkwd);
    let fi = bezier_point(next_seg, tfwd);
    let fpim1 = vec2_norm(bezier_deriv(prev_seg, tbkwd));
    let fpi = vec2_norm(bezier_deriv(next_seg, tfwd));
    if vec2_len(fpim1) <= EPS || vec2_len(fpi) <= EPS {
        return None;
    }

    let mid = ((fim1.0 + fi.0) * 0.5, (fim1.1 + fi.1) * 0.5);
    let rvec = vec2_norm(vec2_sub(corner, mid));
    if vec2_len(rvec) <= EPS {
        return None;
    }
    let center = vec2_sub(corner, vec2_mul(rvec, radius / sin_half));
    let circ_mid = vec2_add(center, vec2_mul(rvec, radius));
    let circ_dir = vec2_norm(vec2_sub(fi, fim1));
    if vec2_len(circ_dir) <= EPS {
        return None;
    }

    let beta = (PI - theta) * 0.5;
    let handle = CUBIC_BEZIER_CIRCLE_CONST * (beta * 0.25).tan() * radius;
    let arc1 = [
        fim1,
        vec2_add(fim1, vec2_mul(fpim1, handle)),
        vec2_sub(circ_mid, vec2_mul(circ_dir, handle)),
        circ_mid,
    ];
    let arc2 = [
        circ_mid,
        vec2_add(circ_mid, vec2_mul(circ_dir, handle)),
        vec2_sub(fi, vec2_mul(fpi, handle)),
        fi,
    ];

    Some((prev, tbkwd, tfwd, [arc1, arc2]))
}

/// Samples a parameter range of a Bezier segment.
fn sample_bezier_range(
    out: &mut Vec<(f32, f32)>,
    seg: &BezierSeg,
    t0: f32,
    t1: f32,
    steps: usize,
    include_start: bool,
) {
    if steps == 0 {
        return;
    }
    let span = t1 - t0;
    for i in 0..=steps {
        if !include_start && i == 0 {
            continue;
        }
        let u = i as f32 / steps as f32;
        let t = t0 + span * u;
        out.push(bezier_point(seg, t));
    }
}

/// Samples Bezier segments joined by rounding arcs.
fn sample_rounded_bezier_segments(
    segments: &[BezierSeg],
    joint_radii: &[f32],
    samples_per_seg: usize,
) -> Vec<(f32, f32)> {
    let seg_count = segments.len();
    if seg_count == 0 {
        return Vec::new();
    }
    let mut seg_start = vec![0.0f32; seg_count];
    let mut seg_end = vec![1.0f32; seg_count];
    let mut arcs: Vec<Option<[BezierSeg; 2]>> = vec![None; seg_count];
    for joint in 0..seg_count {
        let radius = joint_radii.get(joint).copied().unwrap_or(0.0);
        if radius <= EPS {
            continue;
        }
        if let Some((prev, tbkwd, tfwd, arc_pair)) =
            build_rounding_arcs(segments, joint, radius)
        {
            seg_end[prev] = seg_end[prev].min(tbkwd);
            seg_start[joint] = seg_start[joint].max(tfwd);
            arcs[joint] = Some(arc_pair);
        }
    }

    let arc_samples = samples_per_seg.max(4);
    let mut pts: Vec<(f32, f32)> = Vec::with_capacity(seg_count * samples_per_seg + 1);
    for seg in 0..seg_count {
        let start = seg_start[seg];
        let end = seg_end[seg];
        if end - start <= EPS {
            continue;
        }
        let include_start = seg == 0;
        sample_bezier_range(&mut pts, &segments[seg], start, end, samples_per_seg, include_start);

        let next_joint = (seg + 1) % seg_count;
        if let Some(arc_pair) = &arcs[next_joint] {
            sample_bezier_range(&mut pts, &arc_pair[0], 0.0, 1.0, arc_samples, false);
            sample_bezier_range(&mut pts, &arc_pair[1], 0.0, 1.0, arc_samples, false);
        }
    }
    pts
}

/// Builds a general fuselage cross section.
fn build_general_fuse_cross_section(divs: usize, params: CrossSectionParams) -> Vec<(f32, f32)> {
    let width = 1.0_f32;
    let height = 1.0_f32;
    let max_loc = params.general_fuse_max_width_loc;
    let top_tan = params.general_fuse_top_tan_angle.to_radians();
    let bot_tan = params.general_fuse_bottom_tan_angle.to_radians();

    let tp0 = (0.0, height * 0.5);
    let tp1 = (params.general_fuse_top_strength * width / 3.0, height * 0.5);
    let tp3 = (width * 0.5, max_loc * height * 0.5);
    let tp2 = (
        tp3.0 - params.general_fuse_upper_strength * height * top_tan.cos() / 3.0,
        tp3.1 - (-params.general_fuse_upper_strength * height * top_tan.sin() / 3.0),
    );

    let bp0 = tp3;
    let bp1 = (
        bp0.0 + (-params.general_fuse_lower_strength * height * bot_tan.cos() / 3.0),
        bp0.1 + (-params.general_fuse_lower_strength * height * bot_tan.sin() / 3.0),
    );
    let bp3 = (0.0, -height * 0.5);
    let bp2 = (bp3.0 + params.general_fuse_bottom_strength * width / 3.0, bp3.1);

    let mut bez_pnts = vec![tp0, tp1, tp2, tp3, bp1, bp2, bp3];
    let ite = bez_pnts.len().saturating_sub(1);
    let nrp = bez_pnts.len();
    for i in 2..=nrp {
        let p = bez_pnts[nrp - i];
        bez_pnts.push((-p.0, p.1));
    }

    let offset = width * 0.5;
    let mut roll_pnts: Vec<(f32, f32)> = Vec::with_capacity(bez_pnts.len());
    for i in ite..bez_pnts.len() {
        roll_pnts.push((bez_pnts[i].0 + offset, bez_pnts[i].1));
    }
    for i in 1..=ite {
        roll_pnts.push((bez_pnts[i].0 + offset, bez_pnts[i].1));
    }

    let seg_count = (roll_pnts.len().saturating_sub(1) / 3).max(1);
    let samples_per_seg = usize::max(4, divs / seg_count.max(1));
    let mut segments: Vec<BezierSeg> = Vec::with_capacity(seg_count);
    for seg in 0..seg_count {
        let base = seg * 3;
        segments.push([
            roll_pnts[base],
            roll_pnts[base + 1],
            roll_pnts[base + 2],
            roll_pnts[base + 3],
        ]);
    }

    let corner_radius = (params.general_fuse_corner_radius * height).max(0.0);
    let mut joint_radii = vec![0.0f32; seg_count];
    if corner_radius > 0.001 {
        for joint in [0usize, 2usize] {
            if joint < seg_count {
                joint_radii[joint] = corner_radius;
            }
        }
    }
    let mut pts = sample_rounded_bezier_segments(&segments, &joint_radii, samples_per_seg);
    ensure_closed_loop(&mut pts);
    pts
}

/// Builds editable-curve control points from anchors.
fn build_cedit_ctrl_from_anchors(anchors: &[(f32, f32)]) -> Vec<(f32, f32)> {
    let count = anchors.len();
    if count < 2 {
        return anchors.to_vec();
    }
    let mut tangents: Vec<(f32, f32)> = Vec::with_capacity(count);
    for i in 0..count {
        let prev = anchors[(i + count - 1) % count];
        let next = anchors[(i + 1) % count];
        tangents.push(((next.0 - prev.0) * 0.5, (next.1 - prev.1) * 0.5));
    }
    let mut ctrl: Vec<(f32, f32)> = Vec::with_capacity(count * 3 + 1);
    for i in 0..count {
        let p0 = anchors[i];
        let p1 = anchors[(i + 1) % count];
        let t0 = tangents[i];
        let t1 = tangents[(i + 1) % count];
        let h1 = (p0.0 + t0.0 / 3.0, p0.1 + t0.1 / 3.0);
        let h2 = (p1.0 - t1.0 / 3.0, p1.1 - t1.1 / 3.0);
        if i == 0 {
            ctrl.push(p0);
        }
        ctrl.push(h1);
        ctrl.push(h2);
        ctrl.push(p1);
    }
    ctrl
}

/// Builds a fuselage cross section from file points.
fn build_file_fuse_cross_section(divs: usize, file_points: &[(f32, f32)]) -> Vec<(f32, f32)> {
    if file_points.len() < 3 {
        return build_ellipse_cross_section(divs, 1.0);
    }
    let mut pts = file_points.to_vec();
    ensure_closed_loop(&mut pts);
    if pts.len() < 4 {
        return build_ellipse_cross_section(divs, 1.0);
    }
    let npts = pts.len() - 1;
    let mut arclen: Vec<f32> = Vec::with_capacity(npts + 1);
    arclen.push(0.0);

    let mut ibot = 0usize;
    let mut itop = 0usize;
    for i in 0..npts {
        let (x, z) = pts[i];
        if z < 0.0 && x.abs() < pts[ibot].0.abs() {
            ibot = i;
        }
        if z > 0.0 && x.abs() < pts[itop].0.abs() {
            itop = i;
        }
        if i > 0 {
            let prev = pts[i - 1];
            let dx = x - prev.0;
            let dz = z - prev.1;
            let mut ds = (dx * dx + dz * dz).sqrt();
            if ds < 1.0e-8 {
                ds = 1.0 / npts as f32;
            }
            arclen.push(arclen[i - 1] + ds);
        }
    }
    let last = pts[npts - 1];
    let first = pts[0];
    let dx = first.0 - last.0;
    let dz = first.1 - last.1;
    let mut ds = (dx * dx + dz * dz).sqrt();
    if ds < 1.0e-8 {
        ds = 1.0 / npts as f32;
    }
    arclen.push(arclen[npts - 1] + ds);

    let total = *arclen.last().unwrap_or(&0.0);
    if total <= EPS {
        return build_ellipse_cross_section(divs, 1.0);
    }

    let mut u_vals = vec![0.0f32; arclen.len()];
    let mut ileft = ibot.saturating_mul(2);
    if ileft >= npts {
        ileft = ileft % npts;
    }
    let use_quadrants = ibot < ileft && ileft < itop && itop < arclen.len();
    if use_quadrants {
        let arcend1 = arclen[ibot];
        let arcend2 = arclen[ileft];
        let arcend3 = arclen[itop];
        let len1 = if arcend1 > EPS { 1.0 / arcend1 } else { 0.0 };
        let len2 = if (arcend2 - arcend1).abs() > EPS {
            1.0 / (arcend2 - arcend1)
        } else {
            0.0
        };
        let len3 = if (arcend3 - arcend2).abs() > EPS {
            1.0 / (arcend3 - arcend2)
        } else {
            0.0
        };
        let len4 = if (total - arcend3).abs() > EPS {
            1.0 / (total - arcend3)
        } else {
            0.0
        };

        for i in 0..=ibot {
            u_vals[i] = arclen[i] * len1;
        }
        for i in (ibot + 1)..=ileft {
            u_vals[i] = 1.0 + (arclen[i] - arcend1) * len2;
        }
        for i in (ileft + 1)..=itop {
            u_vals[i] = 2.0 + (arclen[i] - arcend2) * len3;
        }
        for i in (itop + 1)..u_vals.len() {
            u_vals[i] = 3.0 + (arclen[i] - arcend3) * len4;
        }
    } else {
        for i in 0..u_vals.len() {
            u_vals[i] = (4.0 * arclen[i] / total).clamp(0.0, 4.0);
        }
    }

    let mut curve_x_pts = Vec::with_capacity(u_vals.len());
    let mut curve_z_pts = Vec::with_capacity(u_vals.len());
    for (idx, u) in u_vals.iter().copied().enumerate() {
        let (x, z) = pts[idx];
        curve_x_pts.push((u, x));
        curve_z_pts.push((u, z));
    }
    let curve_x = Curve::new(CurveType::PchipMonotone, curve_x_pts);
    let curve_z = Curve::new(CurveType::PchipMonotone, curve_z_pts);
    let samples = usize::max(16, divs.saturating_mul(2));
    let mut out = Vec::with_capacity(samples + 1);
    for i in 0..=samples {
        let u = 4.0 * i as f32 / samples as f32;
        out.push((curve_x.eval(u), curve_z.eval(u)));
    }
    ensure_closed_loop(&mut out);
    out
}

/// Builds an editable-curve cross section.
fn build_edit_curve_cross_section(
    divs: usize,
    params: CrossSectionParams,
    file_points: &[(f32, f32)],
) -> Vec<(f32, f32)> {
    if file_points.len() < 2 {
        return build_ellipse_cross_section(divs, 1.0);
    }

    let curve_mode = match params.edit_curve_type {
        1 => 1,
        2 | 3 => 2,
        _ => 0,
    };

    if curve_mode == 1 {
        let mut ctrl: Vec<(f32, f32)> = file_points.to_vec();
        ensure_closed_loop(&mut ctrl);
        let count = ctrl.len();
        if count < 2 {
            return build_ellipse_cross_section(divs, 1.0);
        }

        let step = 1.0_f32 / (count - 1) as f32;
        let mut curve_x_pts = Vec::with_capacity(count);
        let mut curve_z_pts = Vec::with_capacity(count);
        for (i, (x, z)) in ctrl.iter().copied().enumerate() {
            let u = i as f32 * step;
            curve_x_pts.push((u, x));
            curve_z_pts.push((u, z));
        }

        let curve_x = Curve::new(CurveType::PchipMonotone, curve_x_pts);
        let curve_z = Curve::new(CurveType::PchipMonotone, curve_z_pts);
        let samples = usize::max(16, divs.saturating_mul(2));
        let mut pts = Vec::with_capacity(samples + 1);
        for i in 0..=samples {
            let u = i as f32 / samples as f32;
            let x = curve_x.eval(u);
            let z = curve_z.eval(u);
            pts.push((x, z));
        }
        ensure_closed_loop(&mut pts);
        return pts;
    }

    if curve_mode == 2 {
        let mut ctrl: Vec<(f32, f32)> = file_points.to_vec();
        ensure_closed_loop(&mut ctrl);

        if ctrl.len() < 4 || (ctrl.len() - 1) % 3 != 0 {
            let mut anchors = ctrl;
            strip_closed_loop(&mut anchors);
            if anchors.len() < 2 {
                return build_ellipse_cross_section(divs, 1.0);
            }
            ctrl = build_cedit_ctrl_from_anchors(&anchors);
        }

        let seg_count = (ctrl.len().saturating_sub(1) / 3).max(1);
        let mut segments: Vec<BezierSeg> = Vec::with_capacity(seg_count);
        for seg in 0..seg_count {
            let base = seg * 3;
            if base + 3 >= ctrl.len() {
                break;
            }
            segments.push([ctrl[base], ctrl[base + 1], ctrl[base + 2], ctrl[base + 3]]);
        }
        let samples_per_seg =
            usize::max(4, divs.saturating_mul(2) / segments.len().max(1));
        let mut pts = Vec::with_capacity(samples_per_seg.saturating_mul(segments.len() + 1));
        for (seg_index, seg) in segments.iter().enumerate() {
            sample_bezier_range(&mut pts, seg, 0.0, 1.0, samples_per_seg, seg_index == 0);
        }
        ensure_closed_loop(&mut pts);
        return pts;
    }

    let mut ctrl: Vec<(f32, f32)> = file_points.to_vec();
    ensure_closed_loop(&mut ctrl);
    let count = ctrl.len();
    if count < 2 {
        return build_ellipse_cross_section(divs, 1.0);
    }
    let seg_count = count - 1;
    let mut segments: Vec<BezierSeg> = Vec::with_capacity(seg_count);
    for i in 0..seg_count {
        let p0 = ctrl[i];
        let p3 = ctrl[i + 1];
        let dx = (p3.0 - p0.0) / 3.0;
        let dz = (p3.1 - p0.1) / 3.0;
        segments.push([
            p0,
            (p0.0 + dx, p0.1 + dz),
            (p0.0 + 2.0 * dx, p0.1 + 2.0 * dz),
            p3,
        ]);
    }
    let samples_per_seg =
        usize::max(4, divs.saturating_mul(2) / segments.len().max(1));
    let mut pts = Vec::with_capacity(samples_per_seg.saturating_mul(segments.len() + 1));
    for (seg_index, seg) in segments.iter().enumerate() {
        sample_bezier_range(&mut pts, seg, 0.0, 1.0, samples_per_seg, seg_index == 0);
    }
    ensure_closed_loop(&mut pts);
    pts
}

/// Builds an AC 25.773 cockpit cross section.
fn build_ac25_773_cross_section(params: CrossSectionParams) -> Vec<(f32, f32)> {
    let mut pts: Vec<(f32, f32)> = vec![
        (20.0, 0.0),
        (20.0, -10.0),
        (10.0, -17.0),
        (-30.0, -17.0),
        (-60.0, -24.5),
        (-70.0, -27.0),
        (-95.0, -27.0),
        (-120.0, -15.0),
        (-120.0, 0.0),
        (-120.0, 15.0),
        (-80.0, 35.0),
        (-60.0, 35.0),
        (-40.0, 35.0),
        (20.0, 15.0),
        (20.0, 0.0),
    ];

    if params.ac25_cockpit_side == 2 {
        for p in &mut pts {
            p.0 = -p.0;
        }
        pts.reverse();
    }

    let mut norm = normalize_points_aniso(&pts);
    ensure_closed_loop(&mut norm);
    norm
}

/// Builds an elliptical cross section.
fn build_ellipse_cross_section(divs: usize, thickness: f32) -> Vec<(f32, f32)> {
    let count = usize::max(8, divs.saturating_mul(2));
    let t = thickness.max(0.0);
    let mut points = Vec::with_capacity(count + 1);
    for i in 0..=count {
        let theta = (PI * 2.0 * i as f32) / (count as f32);
        let x = 0.5 + 0.5 * theta.cos();
        let z = 0.5 * t * theta.sin();
        points.push((x, z));
    }
    points
}

/// Builds a superellipse cross section.
fn build_super_ellipse_cross_section(
    divs: usize,
    thickness: f32,
    exponent: f32,
) -> Vec<(f32, f32)> {
    let count = usize::max(8, divs.saturating_mul(2));
    let t = thickness.max(0.0);
    let n = exponent.max(0.1);
    let mut points = Vec::with_capacity(count + 1);
    for i in 0..=count {
        let theta = (PI * 2.0 * i as f32) / (count as f32);
        let cos = theta.cos();
        let sin = theta.sin();
        let x = 0.5 + 0.5 * cos.signum() * cos.abs().powf(2.0 / n);
        let z = 0.5 * t * sin.signum() * sin.abs().powf(2.0 / n);
        points.push((x, z));
    }
    points
}

/// Builds a rounded-rectangle cross section.
fn build_rounded_rect_cross_section(divs: usize, thickness: f32, radius: f32) -> Vec<(f32, f32)> {
    let count = usize::max(4, divs);
    let t = thickness.max(0.0);
    let half_w: f32 = 0.5;
    let half_h = 0.5 * t;
    let r = radius.max(0.0).min(half_w.min(half_h));
    let mut points: Vec<(f32, f32)> = Vec::new();

    let arc_steps = usize::max(2, (count + 3) / 4);
    let line_steps = usize::max(1, (count + 3) / 4);

    let add_arc = |points: &mut Vec<(f32, f32)>,
                   cx: f32,
                   cz: f32,
                   start: f32,
                   end: f32,
                   include_start: bool| {
        for i in 0..=arc_steps {
            if !include_start && i == 0 {
                continue;
            }
            let theta = start + (end - start) * (i as f32) / (arc_steps as f32);
            points.push((cx + r * theta.cos(), cz + r * theta.sin()));
        }
    };

    let add_line = |points: &mut Vec<(f32, f32)>,
                    x0: f32,
                    z0: f32,
                    x1: f32,
                    z1: f32,
                    include_start: bool| {
        for i in 0..=line_steps {
            if !include_start && i == 0 {
                continue;
            }
            let t = i as f32 / (line_steps as f32);
            points.push((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t));
        }
    };

    if r <= EPS {
        add_line(&mut points, 1.0, -half_h, 0.0, -half_h, true);
        add_line(&mut points, 0.0, -half_h, 0.0, half_h, false);
        add_line(&mut points, 0.0, half_h, 1.0, half_h, false);
        add_line(&mut points, 1.0, half_h, 1.0, -half_h, false);
        if let Some(first) = points.first().copied() {
            if points.last().copied() != Some(first) {
                points.push(first);
            }
        }
        return points;
    }

    add_line(&mut points, 1.0 - r, -half_h, r, -half_h, true);
    add_arc(&mut points, r, -half_h + r, -PI / 2.0, -PI, false);
    add_line(&mut points, 0.0, -half_h + r, 0.0, half_h - r, false);
    add_arc(&mut points, r, half_h - r, PI, PI / 2.0, false);
    add_line(&mut points, r, half_h, 1.0 - r, half_h, false);
    add_arc(&mut points, 1.0 - r, half_h - r, PI / 2.0, 0.0, false);
    add_line(&mut points, 1.0, half_h - r, 1.0, -half_h + r, false);
    add_arc(&mut points, 1.0 - r, -half_h + r, 0.0, -PI / 2.0, false);
    if let Some(first) = points.first().copied() {
        if points.last().copied() != Some(first) {
            points.push(first);
        }
    }
    points
}

/// Builds a degenerate point cross section.
fn build_point_cross_section(divs: usize) -> Vec<(f32, f32)> {
    let count = usize::max(4, divs.saturating_mul(2));
    vec![(0.0, 0.0); count]
}

/// Computes cross-section samples at cardinal angles.
fn compute_cardinal_samples(
    points: &[(f32, f32)],
    center: (f32, f32),
) -> Option<[LoopSample; 4]> {
    if points.len() < 2 {
        return None;
    }
    let (cy, cz) = center;
    let is_closed = {
        let first = points[0];
        let last = points[points.len() - 1];
        (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS
    };
    if !is_closed {
        return None;
    }
    let count = points.len().saturating_sub(1);
    if count < 2 {
        return None;
    }

    let dirs = [(0.0f32, 1.0f32), (1.0, 0.0), (0.0, -1.0), (-1.0, 0.0)];
    let mut samples = [LoopSample { idx: 0, t: 0.0 }; 4];

    for (side_idx, (dir_y, dir_z)) in dirs.iter().copied().enumerate() {
        let mut best_s = f32::MAX;
        let mut best_idx = None;
        let mut best_t = 0.0f32;
        for i in 0..count {
            let (y0, z0) = points[i];
            let (y1, z1) = points[i + 1];
            let sy = y1 - y0;
            let sz = z1 - z0;
            let det = dir_y * -sz + dir_z * sy;
            if det.abs() < EPS {
                continue;
            }
            let dy = y0 - cy;
            let dz = z0 - cz;
            let s = (dy * -sz + dz * sy) / det;
            let t = (dir_y * dz - dir_z * dy) / det;
            if s >= 0.0 && t >= 0.0 && t <= 1.0 && s < best_s {
                best_s = s;
                best_idx = Some(i);
                best_t = t;
            }
        }
        let idx = best_idx?;
        samples[side_idx] = LoopSample { idx, t: best_t };
    }

    Some(samples)
}

/// Finds a sampled cross-section intersection along a ray.
fn find_ray_intersection_sample(
    points: &[(f32, f32)],
    center: (f32, f32),
    dir: (f32, f32),
) -> Option<LoopSample> {
    if points.len() < 2 {
        return None;
    }
    let is_closed = {
        let first = points[0];
        let last = points[points.len() - 1];
        (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS
    };
    if !is_closed {
        return None;
    }
    let count = points.len().saturating_sub(1);
    if count < 1 {
        return None;
    }

    let (cy, cz) = center;
    let mut best_s = f32::MAX;
    let mut best: Option<LoopSample> = None;
    for i in 0..count {
        let (y0, z0) = points[i];
        let (y1, z1) = points[i + 1];
        let sy = y1 - y0;
        let sz = z1 - z0;
        let det = dir.0 * -sz + dir.1 * sy;
        if det.abs() < EPS {
            continue;
        }
        let dy = y0 - cy;
        let dz = z0 - cz;
        let s = (dy * -sz + dz * sy) / det;
        let t = (dir.0 * dz - dir.1 * dy) / det;
        if s >= 0.0 && t >= 0.0 && t <= 1.0 && s < best_s {
            best_s = s;
            best = Some(LoopSample { idx: i, t });
        }
    }
    best
}

/// Computes a ray intersection with a line segment.
fn ray_segment_intersection(
    center: (f32, f32),
    dir: (f32, f32),
    p0: (f32, f32),
    p1: (f32, f32),
) -> Option<(f32, f32)> {
    let sy = p1.0 - p0.0;
    let sz = p1.1 - p0.1;
    let ry = p0.0 - center.0;
    let rz = p0.1 - center.1;
    let denom = dir.0 * sz - dir.1 * sy;
    if denom.abs() < 1.0e-8 {
        return None;
    }
    let t = (ry * sz - rz * sy) / denom;
    let u = (ry * dir.1 - rz * dir.0) / denom;
    if t >= 0.0 && u >= 0.0 && u <= 1.0 {
        Some((t, u))
    } else {
        None
    }
}

/// Finds a radial boundary point on a sampled cross section.
fn radial_point_from_points(
    points: &[(f32, f32)],
    center: (f32, f32),
    angle: f32,
) -> Option<(f32, f32)> {
    if points.len() < 2 {
        return None;
    }
    let is_closed = {
        let first = points[0];
        let last = points[points.len() - 1];
        (first.0 - last.0).abs() < EPS && (first.1 - last.1).abs() < EPS
    };
    if !is_closed {
        return None;
    }
    let count = points.len().saturating_sub(1);
    if count < 1 {
        return None;
    }

    let dir = (angle.cos(), angle.sin());
    let mut best_t = f32::MAX;
    let mut best_point = None;
    for i in 0..count {
        let p0 = points[i];
        let p1 = points[i + 1];
        if let Some((t, u)) = ray_segment_intersection(center, dir, p0, p1) {
            if t < best_t {
                best_t = t;
                let y = p0.0 + (p1.0 - p0.0) * u;
                let z = p0.1 + (p1.1 - p0.1) * u;
                best_point = Some((y, z));
            }
        }
    }
    best_point
}

/// Computes a radial boundary point on a superellipse.
fn radial_point_superellipse(
    center: (f32, f32),
    half_w: f32,
    half_h: f32,
    exponent: f32,
    angle: f32,
) -> Option<(f32, f32)> {
    let dy = angle.cos();
    let dz = angle.sin();
    let a = half_w.abs().max(RADIAL_EPS);
    let b = half_h.abs().max(RADIAL_EPS);
    let n = exponent.max(0.1);
    let term = (dy.abs() / a).powf(n) + (dz.abs() / b).powf(n);
    if term <= RADIAL_EPS {
        return None;
    }
    let t = term.powf(-1.0 / n);
    Some((center.0 + dy * t, center.1 + dz * t))
}

/// Computes a ray intersection with an ellipse.
fn ray_ellipse_intersection(
    center: (f32, f32),
    dir: (f32, f32),
    ellipse_center: (f32, f32),
    radius_y: f32,
    radius_z: f32,
) -> Option<f32> {
    if radius_y <= RADIAL_EPS || radius_z <= RADIAL_EPS {
        return None;
    }
    let dy = dir.0;
    let dz = dir.1;
    let cy = center.0 - ellipse_center.0;
    let cz = center.1 - ellipse_center.1;
    let inv_ry = 1.0 / radius_y;
    let inv_rz = 1.0 / radius_z;
    let a = (dy * dy) * inv_ry * inv_ry + (dz * dz) * inv_rz * inv_rz;
    if a.abs() < RADIAL_EPS {
        return None;
    }
    let b = 2.0 * (cy * dy * inv_ry * inv_ry + cz * dz * inv_rz * inv_rz);
    let c = (cy * cy) * inv_ry * inv_ry + (cz * cz) * inv_rz * inv_rz - 1.0;
    let disc = b * b - 4.0 * a * c;
    if disc < 0.0 {
        return None;
    }
    let sqrt = disc.sqrt();
    let t0 = (-b - sqrt) / (2.0 * a);
    let t1 = (-b + sqrt) / (2.0 * a);
    let mut best: Option<f32> = None;
    for t in [t0, t1] {
        if t >= 0.0 && t.is_finite() {
            best = Some(best.map_or(t, |current: f32| current.min(t)));
        }
    }
    best
}

/// Computes a radial boundary point on a rounded rectangle.
fn radial_point_rounded_rect(
    center: (f32, f32),
    half_w: f32,
    half_h: f32,
    radius_y: f32,
    radius_z: f32,
    angle: f32,
) -> Option<(f32, f32)> {
    let dy = angle.cos();
    let dz = angle.sin();
    if half_w <= RADIAL_EPS || half_h <= RADIAL_EPS {
        return None;
    }

    let mut best_t: Option<f32> = None;
    let y_min = center.0 - (half_w - radius_y);
    let y_max = center.0 + (half_w - radius_y);
    let z_min = center.1 - (half_h - radius_z);
    let z_max = center.1 + (half_h - radius_z);

    let mut consider = |t: f32| {
        if t >= 0.0 && t.is_finite() {
            best_t = Some(best_t.map_or(t, |current: f32| current.min(t)));
        }
    };

    if dz.abs() > RADIAL_EPS {
        for sign in [-1.0f32, 1.0] {
            let z_line = center.1 + sign * half_h;
            let t = (z_line - center.1) / dz;
            if t >= 0.0 {
                let y = center.0 + t * dy;
                if y >= y_min - RADIAL_EPS && y <= y_max + RADIAL_EPS {
                    consider(t);
                }
            }
        }
    }
    if dy.abs() > RADIAL_EPS {
        for sign in [-1.0f32, 1.0] {
            let y_line = center.0 + sign * half_w;
            let t = (y_line - center.0) / dy;
            if t >= 0.0 {
                let z = center.1 + t * dz;
                if z >= z_min - RADIAL_EPS && z <= z_max + RADIAL_EPS {
                    consider(t);
                }
            }
        }
    }

    if radius_y > RADIAL_EPS && radius_z > RADIAL_EPS {
        let corners = [
            (1.0f32, 1.0f32),
            (-1.0, 1.0),
            (-1.0, -1.0),
            (1.0, -1.0),
        ];
        for (sx, sz) in corners {
            let corner_center = (
                center.0 + sx * (half_w - radius_y),
                center.1 + sz * (half_h - radius_z),
            );
            if let Some(t) =
                ray_ellipse_intersection(center, (dy, dz), corner_center, radius_y, radius_z)
            {
                let y = center.0 + t * dy;
                let z = center.1 + t * dz;
                let y_ok = if sx > 0.0 {
                    y >= center.0 + half_w - radius_y - RADIAL_EPS
                } else {
                    y <= center.0 - half_w + radius_y + RADIAL_EPS
                };
                let z_ok = if sz > 0.0 {
                    z >= center.1 + half_h - radius_z - RADIAL_EPS
                } else {
                    z <= center.1 - half_h + radius_z + RADIAL_EPS
                };
                if y_ok && z_ok {
                    consider(t);
                }
            }
        }
    }

    best_t.map(|t| (center.0 + dy * t, center.1 + dz * t))
}

/// Evaluates the cross-section radius at a polar angle.
fn eval_cross_section_radial(
    points: &[(f32, f32)],
    center: (f32, f32),
    cross_section_type: CrossSectionType,
    width: f32,
    height: f32,
    shape: ShapeParams,
    angle: f32,
) -> Option<(f32, f32)> {
    let half_w = 0.5 * width.abs();
    let half_h = 0.5 * height.abs();
    let analytic = match cross_section_type {
        CrossSectionType::Circle | CrossSectionType::Ellipse => {
            radial_point_superellipse(center, half_w, half_h, 2.0, angle)
        }
        CrossSectionType::SuperEllipse => {
            radial_point_superellipse(center, half_w, half_h, shape.super_n, angle)
        }
        CrossSectionType::RoundedRectangle => {
            let radius = shape.rounded_radius.max(0.0).min(0.5);
            let radius_y = (radius * width.abs()).min(half_w);
            let radius_z = (radius * height.abs()).min(half_h);
            radial_point_rounded_rect(center, half_w, half_h, radius_y, radius_z, angle)
        }
        CrossSectionType::Point => None,
        _ => radial_point_from_points(points, center, angle),
    };
    if analytic.is_some() {
        analytic
    } else {
        radial_point_from_points(points, center, angle)
    }
}

/// Samples a cross section at evenly spaced polar angles.
fn sample_cross_section_radial(
    points: &[(f32, f32)],
    center: (f32, f32),
    cross_section_type: CrossSectionType,
    width: f32,
    height: f32,
    shape: ShapeParams,
    angle: f32,
) -> Option<LoopSample> {
    let dir = eval_cross_section_radial(
        points,
        center,
        cross_section_type,
        width,
        height,
        shape,
        angle,
    )
    .and_then(|target| {
        let dy = target.0 - center.0;
        let dz = target.1 - center.1;
        let len_sq = dy * dy + dz * dz;
        if len_sq <= RADIAL_EPS * RADIAL_EPS {
            None
        } else {
            let inv_len = len_sq.sqrt().recip();
            Some((dy * inv_len, dz * inv_len))
        }
    })
    .or_else(|| {
        let dy = angle.cos();
        let dz = angle.sin();
        let len_sq = dy * dy + dz * dz;
        if len_sq <= RADIAL_EPS * RADIAL_EPS {
            None
        } else {
            let inv_len = len_sq.sqrt().recip();
            Some((dy * inv_len, dz * inv_len))
        }
    })?;
    find_ray_intersection_sample(points, center, dir)
}

/// Computes the four cardinal points of a cross section.
pub(crate) fn compute_section_cardinals(
    points: &[(f32, f32)],
    center: (f32, f32),
    cross_section_type: CrossSectionType,
    width: f32,
    height: f32,
    shape: ShapeParams,
) -> Option<[LoopSample; 4]> {
    let mut samples = [LoopSample { idx: 0, t: 0.0 }; 4];
    let mut missing: Vec<usize> = Vec::new();
    for (side_idx, angle) in CARDINAL_ANGLES.iter().copied().enumerate() {
        if let Some(sample) = sample_cross_section_radial(
            points,
            center,
            cross_section_type,
            width,
            height,
            shape,
            angle,
        ) {
            samples[side_idx] = sample;
        } else {
            missing.push(side_idx);
        }
    }
    if missing.is_empty() {
        return Some(samples);
    }
    if let Some(fallback) = compute_cardinal_samples(points, center) {
        for side_idx in missing.iter().copied() {
            samples[side_idx] = fallback[side_idx];
        }
        return Some(samples);
    }
    if points.len() < 2 {
        return None;
    }
    for side_idx in missing {
        samples[side_idx] = LoopSample { idx: 0, t: 0.0 };
    }
    Some(samples)
}
