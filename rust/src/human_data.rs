//! Stores decoded anthropometric model assets.

use std::sync::OnceLock;

pub(crate) const NUM_MESH_TRI: usize = 5768;
pub(crate) const NUM_MESH_VERT: usize = 2943;
pub(crate) const NUM_SKEL: usize = 25;
pub(crate) const NUM_SKEL_VERT: usize = 17;
pub(crate) const NUM_PCS: usize = 200;
pub(crate) const NUM_VARS: usize = 6;

/// Stores shared anthropometric model data.
pub(crate) struct HumanData {
    pub(crate) male_coeffs: Vec<f32>,
    pub(crate) female_coeffs: Vec<f32>,
    pub(crate) skel_indx: Vec<i32>,
    pub(crate) half_tris: Vec<i32>,
    pub(crate) male_skel_verts: Vec<f32>,
    pub(crate) female_skel_verts: Vec<f32>,
    pub(crate) male_skel_pcs: Vec<f32>,
    pub(crate) female_skel_pcs: Vec<f32>,
    pub(crate) male_half_verts: Vec<f32>,
    pub(crate) female_half_verts: Vec<f32>,
    pub(crate) male_half_pcs: Vec<f32>,
    pub(crate) female_half_pcs: Vec<f32>,
}

/// Stores decoded source assets for the human model.
pub(crate) struct HumanAssets {
    pub(crate) male_coeffs: Vec<f32>,
    pub(crate) female_coeffs: Vec<f32>,
    pub(crate) skel_indx: Vec<i32>,
    pub(crate) half_tris: Vec<i32>,
    pub(crate) male_skel_verts: Vec<f32>,
    pub(crate) female_skel_verts: Vec<f32>,
    pub(crate) male_skel_pcs: Vec<f32>,
    pub(crate) female_skel_pcs: Vec<f32>,
    pub(crate) male_half_verts: Vec<f32>,
    pub(crate) female_half_verts: Vec<f32>,
    pub(crate) male_half_pcs: Vec<f32>,
    pub(crate) female_half_pcs: Vec<f32>,
}

static HUMAN_DATA: OnceLock<HumanData> = OnceLock::new();

impl HumanData {
    /// Validates that an asset contains the expected number of values.
    fn assert_len(len: usize, expected: usize, label: &str) {
        if len != expected {
            panic!(
                "Invalid length for {label}: got {len}, expected {expected}"
            );
        }
    }

    /// Decodes and validates the supplied human-model assets.
    pub(crate) fn from_assets(assets: HumanAssets) -> Self {
        Self::assert_len(
            assets.male_coeffs.len(),
            NUM_PCS * NUM_VARS,
            "male_coeffs"
        );
        Self::assert_len(
            assets.female_coeffs.len(),
            NUM_PCS * NUM_VARS,
            "female_coeffs"
        );
        Self::assert_len(assets.skel_indx.len(), NUM_SKEL, "skel_indx");
        Self::assert_len(
            assets.half_tris.len(),
            NUM_MESH_TRI * 3,
            "half_tris"
        );
        Self::assert_len(
            assets.male_skel_verts.len(),
            NUM_SKEL_VERT * 3,
            "male_skel_verts"
        );
        Self::assert_len(
            assets.female_skel_verts.len(),
            NUM_SKEL_VERT * 3,
            "female_skel_verts"
        );
        Self::assert_len(
            assets.male_skel_pcs.len(),
            NUM_SKEL_VERT * 3 * NUM_PCS,
            "male_skel_pcs"
        );
        Self::assert_len(
            assets.female_skel_pcs.len(),
            NUM_SKEL_VERT * 3 * NUM_PCS,
            "female_skel_pcs"
        );
        Self::assert_len(
            assets.male_half_verts.len(),
            NUM_MESH_VERT * 3,
            "male_half_verts"
        );
        Self::assert_len(
            assets.female_half_verts.len(),
            NUM_MESH_VERT * 3,
            "female_half_verts"
        );
        Self::assert_len(
            assets.male_half_pcs.len(),
            NUM_MESH_VERT * 3 * NUM_PCS,
            "male_half_pcs"
        );
        Self::assert_len(
            assets.female_half_pcs.len(),
            NUM_MESH_VERT * 3 * NUM_PCS,
            "female_half_pcs"
        );

        Self {
            male_coeffs: assets.male_coeffs,
            female_coeffs: assets.female_coeffs,
            skel_indx: assets.skel_indx,
            half_tris: assets.half_tris,
            male_skel_verts: assets.male_skel_verts,
            female_skel_verts: assets.female_skel_verts,
            male_skel_pcs: assets.male_skel_pcs,
            female_skel_pcs: assets.female_skel_pcs,
            male_half_verts: assets.male_half_verts,
            female_half_verts: assets.female_half_verts,
            male_half_pcs: assets.male_half_pcs,
            female_half_pcs: assets.female_half_pcs,
        }
    }
}

/// Returns the shared human-model data.
pub(crate) fn human_data() -> &'static HumanData {
    HUMAN_DATA.get().expect("Human data has not been initialized.")
}

/// Replaces the shared human-model data.
pub(crate) fn set_human_data(data: HumanData) -> bool {
    HUMAN_DATA.set(data).is_ok()
}
