//! Builds the parametric human mesh and skeleton.

use crate::human_data::{human_data, NUM_MESH_TRI, NUM_MESH_VERT, NUM_PCS, NUM_SKEL, NUM_SKEL_VERT, NUM_VARS};
use crate::human_math::{angle, Mat4, Vec3};
use crate::human_rig::{Attachment, Mesh, MeshAlgo, MeshEdge, MeshVertex, Quat, Skeleton, Transform};
use std::collections::BTreeSet;
use std::sync::OnceLock;

const ORIGIN: usize = 0;
const BACK: usize = 1;
const WAIST: usize = 2;
const HEAD: usize = 3;
const LHIP: usize = 4;
const LKNEE: usize = 5;
const LANKLE: usize = 6;
const LTOE: usize = 7;
const RHIP: usize = 8;
const RKNEE: usize = 9;
const RANKLE: usize = 10;
const RTOE: usize = 11;
const LSHOULDER: usize = 12;
const LELBOW: usize = 13;
const LWRIST: usize = 14;
const LFINGER: usize = 15;
const RSHOULDER: usize = 16;
const RELBOW: usize = 17;
const RWRIST: usize = 18;
const RFINGER: usize = 19;
const REYE: usize = 20;
const LEYE: usize = 21;
const DES_EYE: usize = 22;
const RWRISTAX: usize = 23;
const LWRISTAX: usize = 24;

const LOWSPINE: usize = 1;
const NECK: usize = 2;
const LPELVIS: usize = 3;
const LTHIGH: usize = 4;
const LSHIN: usize = 5;
const LFOOT: usize = 6;
const RPELVIS: usize = 7;
const RTHIGH: usize = 8;
const RSHIN: usize = 9;
const RFOOT: usize = 10;
const LBICEP: usize = 12;
const LFOREARM: usize = 13;
const LHAND: usize = 14;
const RBICEP: usize = 16;
const RFOREARM: usize = 17;
const RHAND: usize = 18;
const SKULL: usize = 19;
const LORBITAL: usize = 20;
const RORBITAL: usize = 21;
const RWRISTBASE: usize = 22;
const LWRISTBASE: usize = 23;

const PREV_ARR: [i32; NUM_SKEL] = [
    -1, 0, 1, 0, 2, 4, 5, 6, 2, 8, 9, 10, 0, 12, 13, 14, 0, 16, 17, 18, 22, 22, 3,
    18, 14,
];

/// Stores requested human joint rotations.
pub(crate) struct PoseInputs {
    pub(crate) wrist_rt: f64,
    pub(crate) forearm_rt: f64,
    pub(crate) elbow_rt: f64,
    pub(crate) shoulder_abad_rt: f64,
    pub(crate) shoulder_fe_rt: f64,
    pub(crate) shoulder_ie_rt: f64,
    pub(crate) hip_abad_rt: f64,
    pub(crate) hip_fe_rt: f64,
    pub(crate) knee_rt: f64,
    pub(crate) ankle_rt: f64,
    pub(crate) wrist_lt: f64,
    pub(crate) forearm_lt: f64,
    pub(crate) elbow_lt: f64,
    pub(crate) shoulder_abad_lt: f64,
    pub(crate) shoulder_fe_lt: f64,
    pub(crate) shoulder_ie_lt: f64,
    pub(crate) hip_abad_lt: f64,
    pub(crate) hip_fe_lt: f64,
    pub(crate) knee_lt: f64,
    pub(crate) ankle_lt: f64,
    pub(crate) back: f64,
    pub(crate) waist: f64,
    pub(crate) nod: f64,
    pub(crate) rotate_head: f64,
}

/// Stores normalized anthropometric and pose inputs.
pub(crate) struct HumanInputs {
    pub(crate) gender: u8,
    pub(crate) stature: f64,
    pub(crate) bmi: f64,
    pub(crate) sit_frac: f64,
    pub(crate) age: f64,
    pub(crate) mm2ux: f64,
    pub(crate) pose: PoseInputs,
}

/// Stores generated human mesh and skeleton buffers.
pub(crate) struct HumanMeshOutput {
    pub(crate) positions: Vec<f32>,
    pub(crate) indices: Vec<u32>,
    pub(crate) volume: f64,
    pub(crate) skeleton_positions: Vec<f32>,
    pub(crate) skeleton_indices: Vec<u32>,
}

/// Stores the reusable source mesh and skinning attachment.
struct HumanMaster {
    mesh: Mesh,
    attach: Attachment,
    vert_copy_set: BTreeSet<usize>,
}

static HUMAN_MASTER: OnceLock<HumanMaster> = OnceLock::new();

/// Generates a posed human mesh from anthropometric inputs.
pub(crate) fn generate(input: &HumanInputs) -> HumanMeshOutput {
    let master = human_master();
    let data = human_data();

    let mm2ux = if input.mm2ux.is_finite() && input.mm2ux > 0.0 {
        input.mm2ux
    } else {
        1.0
    };
    let stamm = (input.stature / mm2ux).max(1.0);
    let bmi = input.bmi;
    let sit_frac = input.sit_frac;
    let age = input.age;

    let vars = [stamm, bmi, sit_frac, age, bmi * age, 1.0];
    let score = if input.gender > 0 {
        compute_score(&data.female_coeffs, &vars)
    } else {
        compute_score(&data.male_coeffs, &vars)
    };

    let skel_verts_raw = if input.gender > 0 {
        compute_results_skel(&data.female_skel_pcs, &score, &data.female_skel_verts)
    } else {
        compute_results_skel(&data.male_skel_pcs, &score, &data.male_skel_verts)
    };
    let skel_verts = copy_verts_to_skel(&skel_verts_raw, &data.skel_indx);

    let mut t_rtwrist = Mat4::identity();
    let mut t_rtforearm = Mat4::identity();
    let mut t_rtbicep = Mat4::identity();
    let mut t_rtfoot = Mat4::identity();
    let mut t_rtshin = Mat4::identity();
    let mut t_rtthigh = Mat4::identity();
    let mut t_back = Mat4::identity();
    let mut t_waist = Mat4::identity();
    let mut t_head = Mat4::identity();
    let mut t_ltwrist = Mat4::identity();
    let mut t_ltforearm = Mat4::identity();
    let mut t_ltbicep = Mat4::identity();
    let mut t_ltfoot = Mat4::identity();
    let mut t_ltshin = Mat4::identity();
    let mut t_ltthigh = Mat4::identity();

    compute_shoulder_trans(
        &skel_verts,
        RSHOULDER,
        RELBOW,
        input.pose.shoulder_abad_rt,
        input.pose.shoulder_fe_rt,
        &mut t_rtbicep,
    );

    compute_elbow_trans(
        &skel_verts,
        RSHOULDER,
        RELBOW,
        RWRIST,
        input.pose.elbow_rt.to_radians(),
        input.pose.shoulder_ie_rt.to_radians(),
        &mut t_rtforearm,
    );
    t_rtforearm.post_mult(&t_rtbicep);

    compute_forearm_trans(
        &skel_verts,
        RELBOW,
        RWRIST,
        RWRISTAX,
        RFINGER,
        input.pose.forearm_rt.to_radians(),
        input.pose.wrist_rt.to_radians(),
        &mut t_rtwrist,
    );
    t_rtwrist.post_mult(&t_rtforearm);

    compute_shoulder_trans(
        &skel_verts,
        LSHOULDER,
        LELBOW,
        -input.pose.shoulder_abad_lt,
        input.pose.shoulder_fe_lt,
        &mut t_ltbicep,
    );

    compute_elbow_trans(
        &skel_verts,
        LSHOULDER,
        LELBOW,
        LWRIST,
        input.pose.elbow_lt.to_radians(),
        -input.pose.shoulder_ie_lt.to_radians(),
        &mut t_ltforearm,
    );
    t_ltforearm.post_mult(&t_ltbicep);

    compute_forearm_trans(
        &skel_verts,
        LELBOW,
        LWRIST,
        LWRISTAX,
        LFINGER,
        -input.pose.forearm_lt.to_radians(),
        -input.pose.wrist_lt.to_radians(),
        &mut t_ltwrist,
    );
    t_ltwrist.post_mult(&t_ltforearm);

    compute_head_trans(
        &skel_verts,
        ORIGIN,
        HEAD,
        input.pose.nod.to_radians(),
        input.pose.rotate_head.to_radians(),
        &mut t_head,
    );

    compute_back_trans(
        &skel_verts,
        ORIGIN,
        BACK,
        WAIST,
        input.pose.back.to_radians(),
        &mut t_back,
    );

    compute_waist_trans(
        &skel_verts,
        BACK,
        WAIST,
        RHIP,
        input.pose.waist.to_radians(),
        &mut t_waist,
    );
    t_waist.post_mult(&t_back);

    compute_hip_trans(
        &skel_verts,
        WAIST,
        RHIP,
        RKNEE,
        input.pose.hip_abad_rt,
        input.pose.hip_fe_rt,
        &mut t_rtthigh,
    );
    t_rtthigh.post_mult(&t_waist);

    compute_knee_trans(
        &skel_verts,
        RHIP,
        RKNEE,
        RANKLE,
        input.pose.knee_rt.to_radians(),
        &mut t_rtshin,
    );
    t_rtshin.post_mult(&t_rtthigh);

    compute_ankle_trans(
        &skel_verts,
        RKNEE,
        RANKLE,
        RTOE,
        input.pose.ankle_rt.to_radians(),
        &mut t_rtfoot,
    );
    t_rtfoot.post_mult(&t_rtshin);

    compute_hip_trans(
        &skel_verts,
        WAIST,
        LHIP,
        LKNEE,
        -input.pose.hip_abad_lt,
        input.pose.hip_fe_lt,
        &mut t_ltthigh,
    );
    t_ltthigh.post_mult(&t_waist);

    compute_knee_trans(
        &skel_verts,
        LHIP,
        LKNEE,
        LANKLE,
        input.pose.knee_lt.to_radians(),
        &mut t_ltshin,
    );
    t_ltshin.post_mult(&t_ltthigh);

    compute_ankle_trans(
        &skel_verts,
        LKNEE,
        LANKLE,
        LTOE,
        input.pose.ankle_lt.to_radians(),
        &mut t_ltfoot,
    );
    t_ltfoot.post_mult(&t_ltshin);

    let mut pose_skel = skel_verts.clone();
    pose_skel[WAIST] = t_back.xform(pose_skel[WAIST]);

    pose_skel[RHIP] = t_waist.xform(pose_skel[RHIP]);
    pose_skel[LHIP] = t_waist.xform(pose_skel[LHIP]);

    pose_skel[HEAD] = t_head.xform(pose_skel[HEAD]);
    pose_skel[REYE] = t_head.xform(pose_skel[REYE]);
    pose_skel[LEYE] = t_head.xform(pose_skel[LEYE]);
    pose_skel[DES_EYE] = t_head.xform(pose_skel[DES_EYE]);

    pose_skel[RELBOW] = t_rtbicep.xform(pose_skel[RELBOW]);
    pose_skel[RWRIST] = t_rtforearm.xform(pose_skel[RWRIST]);
    pose_skel[RWRISTAX] = t_rtforearm.xform(pose_skel[RWRISTAX]);
    pose_skel[RFINGER] = t_rtwrist.xform(pose_skel[RFINGER]);

    pose_skel[LELBOW] = t_ltbicep.xform(pose_skel[LELBOW]);
    pose_skel[LWRIST] = t_ltforearm.xform(pose_skel[LWRIST]);
    pose_skel[LWRISTAX] = t_ltforearm.xform(pose_skel[LWRISTAX]);
    pose_skel[LFINGER] = t_ltwrist.xform(pose_skel[LFINGER]);

    pose_skel[RKNEE] = t_rtthigh.xform(pose_skel[RKNEE]);
    pose_skel[RANKLE] = t_rtshin.xform(pose_skel[RANKLE]);
    pose_skel[RTOE] = t_rtfoot.xform(pose_skel[RTOE]);

    pose_skel[LKNEE] = t_ltthigh.xform(pose_skel[LKNEE]);
    pose_skel[LANKLE] = t_ltshin.xform(pose_skel[LANKLE]);
    pose_skel[LTOE] = t_ltfoot.xform(pose_skel[LTOE]);

    let mut trs = vec![Transform::identity(); NUM_SKEL];
    mat_to_trans(&t_head, &mut trs[NECK]);
    mat_to_trans(&t_head, &mut trs[SKULL]);
    mat_to_trans(&t_head, &mut trs[LORBITAL]);
    mat_to_trans(&t_head, &mut trs[RORBITAL]);

    mat_to_trans(&t_waist, &mut trs[LOWSPINE]);

    mat_to_trans(&t_waist, &mut trs[LPELVIS]);
    mat_to_trans(&t_waist, &mut trs[RPELVIS]);

    mat_to_trans(&t_rtwrist, &mut trs[RHAND]);
    mat_to_trans(&t_rtforearm, &mut trs[RWRISTBASE]);
    mat_to_trans(&t_rtforearm, &mut trs[RFOREARM]);
    mat_to_trans(&t_rtbicep, &mut trs[RBICEP]);

    mat_to_trans(&t_ltwrist, &mut trs[LHAND]);
    mat_to_trans(&t_ltforearm, &mut trs[LWRISTBASE]);
    mat_to_trans(&t_ltforearm, &mut trs[LFOREARM]);
    mat_to_trans(&t_ltbicep, &mut trs[LBICEP]);

    mat_to_trans(&t_rtfoot, &mut trs[RFOOT]);
    mat_to_trans(&t_rtshin, &mut trs[RSHIN]);
    mat_to_trans(&t_rtthigh, &mut trs[RTHIGH]);

    mat_to_trans(&t_ltfoot, &mut trs[LFOOT]);
    mat_to_trans(&t_ltshin, &mut trs[LSHIN]);
    mat_to_trans(&t_ltthigh, &mut trs[LTHIGH]);

    let mut main_verts = vec![Vec3::new(0.0, 0.0, 0.0); NUM_MESH_VERT * 2];
    if input.gender > 0 {
        compute_results_mesh(&data.female_half_pcs, &score, &data.female_half_verts, &mut main_verts);
    } else {
        compute_results_mesh(&data.male_half_pcs, &score, &data.male_half_verts, &mut main_verts);
    }

    let mut local_mesh = master.mesh.clone();
    copy_verts_to_mesh(&main_verts, &mut local_mesh, &master.vert_copy_set);
    let new_mesh = master.attach.deform(&local_mesh, &trs);
    copy_mesh_to_verts(&new_mesh, &mut main_verts, &master.vert_copy_set);

    let volume_mm3 = compute_volume(&main_verts, &data.half_tris);
    let volume = volume_mm3 * mm2ux * mm2ux * mm2ux;

    let mut tcenter = Mat4::identity();
    tcenter.translate(skel_verts[WAIST].mul(-1.0));
    let mut sc = Mat4::identity();
    sc.scale(mm2ux);
    tcenter.post_mult(&sc);

    let mut tfinal = t_waist;
    tfinal.affine_inverse();
    tcenter.mat_mult(&tfinal);
    tcenter.xform_vecs(&mut main_verts);
    tcenter.xform_vecs(&mut pose_skel);

    let mut positions = Vec::with_capacity(main_verts.len() * 3);
    for v in &main_verts {
        positions.extend_from_slice(&[v.x as f32, v.y as f32, v.z as f32]);
    }

    let mut skeleton_positions = Vec::with_capacity(pose_skel.len() * 3);
    for v in &pose_skel {
        skeleton_positions.extend_from_slice(&[v.x as f32, v.y as f32, v.z as f32]);
    }

    let mut skeleton_indices = Vec::with_capacity((NUM_SKEL - 1) * 2);
    for i in 1..NUM_SKEL {
        let prev = PREV_ARR[i];
        if prev >= 0 {
            skeleton_indices.push(prev as u32);
            skeleton_indices.push(i as u32);
        }
    }

    let mut indices = Vec::with_capacity(NUM_MESH_TRI * 6);
    for t in 0..NUM_MESH_TRI {
        let base = t * 3;
        let a = data.half_tris[base] as u32;
        let b = data.half_tris[base + 1] as u32;
        let c = data.half_tris[base + 2] as u32;
        indices.extend_from_slice(&[a, b, c]);
    }
    let offset = NUM_MESH_VERT as u32;
    for t in 0..NUM_MESH_TRI {
        let base = t * 3;
        let a = data.half_tris[base] as u32 + offset;
        let b = data.half_tris[base + 1] as u32 + offset;
        let c = data.half_tris[base + 2] as u32 + offset;
        indices.extend_from_slice(&[a, c, b]);
    }

    HumanMeshOutput {
        positions,
        indices,
        volume,
        skeleton_positions,
        skeleton_indices,
    }
}

/// Returns the generated human-model controller.
fn human_master() -> &'static HumanMaster {
    HUMAN_MASTER.get_or_init(|| HumanMaster::new())
}

impl HumanMaster {
    /// Creates a new value.
    fn new() -> Self {
        let data = human_data();
        let mut vert_copy_set = BTreeSet::new();
        for i in 0..NUM_MESH_VERT {
            let y = data.male_half_verts[i * 3 + 1] as f64;
            if y == -y {
                vert_copy_set.insert(i);
            }
        }

        let mut androg_half = vec![Vec3::new(0.0, 0.0, 0.0); NUM_MESH_VERT];
        for i in 0..NUM_MESH_VERT {
            let base = i * 3;
            let mx = data.male_half_verts[base] as f64;
            let my = data.male_half_verts[base + 1] as f64;
            let mz = data.male_half_verts[base + 2] as f64;
            let fx = data.female_half_verts[base] as f64;
            let fy = data.female_half_verts[base + 1] as f64;
            let fz = data.female_half_verts[base + 2] as f64;
            androg_half[i] = Vec3::new((mx + fx) * 0.5, (my + fy) * 0.5, (mz + fz) * 0.5);
        }

        let mut mesh = Mesh::new();
        mesh.algo = MeshAlgo::Dqs;
        mesh.blend_weight = 0.5;
        mesh.vertices = vec![MeshVertex::new(); NUM_MESH_VERT * 2];
        for i in 0..NUM_MESH_VERT {
            mesh.vertices[i].orig_vert_id = i as i32;
            mesh.vertices[i + NUM_MESH_VERT].orig_vert_id = (i + NUM_MESH_VERT) as i32;
        }

        copy_verts_to_mesh(&androg_half, &mut mesh, &vert_copy_set);

        mesh.edges.reserve(NUM_MESH_TRI * 6);
        for t in 0..NUM_MESH_TRI {
            let base = t * 3;
            for j in 0..3 {
                let mut edge = MeshEdge::new();
                edge.vertex = data.half_tris[base + j];
                mesh.edges.push(edge);
            }
        }
        for t in 0..NUM_MESH_TRI {
            let base = t * 3;
            for j in 0..3 {
                let k = 2 - j;
                let mut ivert = data.half_tris[base + k] as usize + NUM_MESH_VERT;
                if vert_copy_set.contains(&(data.half_tris[base + k] as usize)) {
                    ivert = data.half_tris[base + k] as usize;
                }
                let mut edge = MeshEdge::new();
                edge.vertex = ivert as i32;
                mesh.edges.push(edge);
            }
        }

        mesh.fix_dup_faces();
        mesh.compute_topology();
        mesh.compute_vertex_normals();
        mesh.normalize_bounding_box();

        let mut androg_skel = vec![Vec3::new(0.0, 0.0, 0.0); NUM_SKEL_VERT];
        for i in 0..NUM_SKEL_VERT {
            let base = i * 3;
            let mx = data.male_skel_verts[base] as f64;
            let my = data.male_skel_verts[base + 1] as f64;
            let mz = data.male_skel_verts[base + 2] as f64;
            let fx = data.female_skel_verts[base] as f64;
            let fy = data.female_skel_verts[base + 1] as f64;
            let fz = data.female_skel_verts[base + 2] as f64;
            androg_skel[i] = Vec3::new((mx + fx) * 0.5, (my + fy) * 0.5, (mz + fz) * 0.5);
        }

        let skeleton = setup_skel(&androg_skel, &data.skel_indx);

        let mut embedding = skeleton.f_graph().verts.clone();
        for v in &mut embedding {
            *v = mesh.to_add.add(v.mul(mesh.scale));
        }

        let attach = Attachment::new(&mesh, &skeleton, &embedding);

        HumanMaster {
            mesh,
            attach,
            vert_copy_set,
        }
    }
}

/// Computes principal-component scores from anthropometric variables.
fn compute_score(coeffs: &[f32], vars: &[f64; NUM_VARS]) -> Vec<f64> {
    let mut score = vec![0.0f64; NUM_PCS];
    for i in 0..NUM_PCS {
        let mut value = 0.0;
        for j in 0..NUM_VARS {
            value += coeffs[i * NUM_VARS + j] as f64 * vars[j];
        }
        score[i] = value;
    }
    score
}

/// Reconstructs skeleton points from principal-component scores.
fn compute_results_skel(p: &[f32], score: &[f64], ybar: &[f32]) -> Vec<Vec3> {
    let mut out = vec![Vec3::new(0.0, 0.0, 0.0); NUM_SKEL_VERT];
    for i in 0..NUM_SKEL_VERT {
        let base = i * 3;
        let mut coords = [
            ybar[base] as f64,
            ybar[base + 1] as f64,
            ybar[base + 2] as f64,
        ];
        for k in 0..3 {
            let l = (i * 3 + k) * NUM_PCS;
            let mut add = 0.0;
            for j in 0..NUM_PCS {
                add += p[l + j] as f64 * score[j];
            }
            coords[k] += add;
        }
        out[i] = Vec3::new(coords[0], coords[1], coords[2]);
    }
    out
}

/// Reconstructs mesh vertices from principal-component scores.
fn compute_results_mesh(p: &[f32], score: &[f64], ybar: &[f32], out: &mut [Vec3]) {
    for i in 0..NUM_MESH_VERT {
        let base = i * 3;
        let mut coords = [
            ybar[base] as f64,
            ybar[base + 1] as f64,
            ybar[base + 2] as f64,
        ];
        for k in 0..3 {
            let l = (i * 3 + k) * NUM_PCS;
            let mut add = 0.0;
            for j in 0..NUM_PCS {
                add += p[l + j] as f64 * score[j];
            }
            coords[k] += add;
        }
        let v = Vec3::new(coords[0], coords[1], coords[2]);
        out[i] = v;
        out[i + NUM_MESH_VERT] = v.set_refy();
    }
}

/// Copies working vertices into the skeleton.
fn copy_verts_to_skel(sv: &[Vec3], skel_indx: &[i32]) -> Vec<Vec3> {
    let mut out = vec![Vec3::new(0.0, 0.0, 0.0); NUM_SKEL];
    for i in 0..NUM_SKEL {
        let mut ind = skel_indx[i];
        let mut yref = 1.0;
        if ind < 0 {
            ind = -ind;
            yref = -1.0;
        }
        let v = sv[ind as usize];
        out[i] = Vec3::new(v.x, v.y * yref, v.z);
    }
    out
}

/// Initializes the generated skeleton.
fn setup_skel(vm: &[Vec3], skel_indx: &[i32]) -> Skeleton {
    let mut skel_pts = vec![Vec3::new(0.0, 0.0, 0.0); NUM_SKEL];
    for i in 0..NUM_SKEL {
        let mut ivert = skel_indx[i];
        let mut yref = 1.0;
        if ivert < 0 {
            ivert = -ivert;
            yref = -1.0;
        }
        let v = vm[ivert as usize];
        skel_pts[i] = Vec3::new(v.x, yref * v.y, v.z);
    }
    let mut skeleton = Skeleton::new();
    skeleton.init(&skel_pts, &PREV_ARR);

    skeleton.make_symmetric(LHIP, RHIP);
    skeleton.make_symmetric(LKNEE, RKNEE);
    skeleton.make_symmetric(LANKLE, RANKLE);
    skeleton.make_symmetric(LTOE, RTOE);
    skeleton.make_symmetric(LSHOULDER, RSHOULDER);
    skeleton.make_symmetric(LELBOW, RELBOW);
    skeleton.make_symmetric(LWRIST, RWRIST);
    skeleton.make_symmetric(LWRISTAX, RWRISTAX);
    skeleton.make_symmetric(LFINGER, RFINGER);
    skeleton.make_symmetric(LEYE, REYE);

    skeleton.init_compressed();
    skeleton.set_foot(LTOE);
    skeleton.set_foot(RTOE);

    skeleton.set_fat(WAIST);
    skeleton.set_fat(ORIGIN);
    skeleton.set_fat(DES_EYE);
    skeleton.set_fat(LEYE);
    skeleton.set_fat(REYE);

    skeleton
}

/// Copies working vertices into the output mesh.
fn copy_verts_to_mesh(vm: &[Vec3], mesh: &mut Mesh, vert_copy_set: &BTreeSet<usize>) {
    let nvert = mesh.vertices.len();
    for i in 0..nvert {
        let mut ovid = mesh.vertices[i].orig_vert_id;
        let mut refy = 1.0;
        if ovid >= NUM_MESH_VERT as i32 {
            ovid -= NUM_MESH_VERT as i32;
            if !vert_copy_set.contains(&(ovid as usize)) {
                refy = -1.0;
            }
        }
        let v = vm[ovid as usize];
        mesh.vertices[i].pos = Vec3::new(v.x, refy * v.y, v.z);
    }
}

/// Copies mesh positions into the working vertex array.
fn copy_mesh_to_verts(mesh: &Mesh, vm: &mut [Vec3], vert_copy_set: &BTreeSet<usize>) {
    let nvert = mesh.vertices.len();
    for i in 0..nvert {
        let mut ovid = mesh.vertices[i].orig_vert_id as usize;
        vm[ovid] = mesh.vertices[i].pos;
        if ovid < NUM_MESH_VERT && vert_copy_set.contains(&ovid) {
            ovid += NUM_MESH_VERT;
            vm[ovid] = mesh.vertices[i].pos;
        }
    }
}

/// Converts a transformation matrix into a rig transform.
fn mat_to_trans(mat: &Mat4, out: &mut Transform) {
    let (qw, qx, qy, qz, trans) = mat.to_quat_parts();
    *out = Transform::new(Quat::new(qw, qx, qy, qz), 1.0, trans);
}

/// Computes the head pose transformation.
fn compute_head_trans(
    skel: &[Vec3],
    iorigin: usize,
    ihead: usize,
    ang: f64,
    ang2: f64,
    out: &mut Mat4,
) {
    let porigin = skel[iorigin];
    let phead = skel[ihead];
    let axis = Vec3::new(0.0, 1.0, 0.0);
    let vneck = phead.sub(porigin).normalize();
    *out = Mat4::identity();
    out.translate(porigin);
    out.rotate_axis(ang, axis);
    out.rotate_axis(ang2, vneck);
    out.translate(porigin.mul(-1.0));
}

/// Computes the shoulder pose transformation.
fn compute_shoulder_trans(
    skel: &[Vec3],
    ishoulder: usize,
    ielbow: usize,
    ang1: f64,
    ang2: f64,
    out: &mut Mat4,
) {
    let pshoulder = skel[ishoulder];
    let pelbow = skel[ielbow];
    let mut vbicep = pelbow.sub(pshoulder);
    let mut vfwd = Vec3::new(-1.0, 0.0, 0.0);
    let outv = vbicep.cross(vfwd).normalize();
    vbicep = vbicep.normalize();
    vfwd = outv.cross(vbicep).normalize();
    let mut tstart = Mat4::identity();
    tstart.set_basis(vfwd, outv, vbicep);
    let angles = tstart.get_angles();
    *out = Mat4::identity();
    out.translate(pshoulder);
    out.rotate_x(ang1);
    out.rotate_y(ang2 - angles.y);
    out.translate(pshoulder.mul(-1.0));
}

/// Computes the elbow pose transformation.
fn compute_elbow_trans(
    skel: &[Vec3],
    ishoulder: usize,
    ielbow: usize,
    ihand: usize,
    ang: f64,
    ang2: f64,
    out: &mut Mat4,
) {
    let pshoulder = skel[ishoulder];
    let pelbow = skel[ielbow];
    let phand = skel[ihand];
    let vforearm = phand.sub(pelbow);
    let mut vbicep = pelbow.sub(pshoulder);
    let angle0 = angle(vforearm, vbicep);
    let axis = vforearm.cross(vbicep);
    vbicep = vbicep.normalize();
    *out = Mat4::identity();
    out.translate(pelbow);
    out.rotate_axis(ang2, vbicep);
    out.rotate_axis(ang - angle0, axis);
    out.translate(pelbow.mul(-1.0));
}

/// Computes the forearm pose transformation.
fn compute_forearm_trans(
    skel: &[Vec3],
    ielbow: usize,
    iwrist: usize,
    iwristax: usize,
    ifinger: usize,
    ang: f64,
    ang2: f64,
    out: &mut Mat4,
) {
    let pelbow = skel[ielbow];
    let pwrist = skel[iwrist];
    let pwristax = skel[iwristax];
    let _pfinger = skel[ifinger];
    let vforearm = pwrist.sub(pelbow).normalize();
    let vwrist = pwristax.sub(pwrist).normalize();
    *out = Mat4::identity();
    out.translate(pwrist);
    out.rotate_axis(ang, vforearm);
    out.rotate_axis(ang2, vwrist);
    out.translate(pwrist.mul(-1.0));
}

/// Computes the hip pose transformation.
fn compute_hip_trans(
    skel: &[Vec3],
    iwaist: usize,
    ihip: usize,
    iknee: usize,
    ang1: f64,
    ang2: f64,
    out: &mut Mat4,
) {
    let _pwaist = skel[iwaist];
    let phip = skel[ihip];
    let pknee = skel[iknee];
    let mut vthigh = pknee.sub(phip);
    let mut vfwd = Vec3::new(-1.0, 0.0, 0.0);
    let outv = vthigh.cross(vfwd).normalize();
    vthigh = vthigh.normalize();
    vfwd = outv.cross(vthigh).normalize();
    let mut tstart = Mat4::identity();
    tstart.set_basis(vfwd, outv, vthigh);
    let angles = tstart.get_angles();
    *out = Mat4::identity();
    out.translate(phip);
    out.rotate_x(ang1 - angles.x + 180.0);
    out.rotate_y(ang2 - angles.y);
    out.translate(phip.mul(-1.0));
}

/// Computes the knee pose transformation.
fn compute_knee_trans(
    skel: &[Vec3],
    _ihip: usize,
    iknee: usize,
    _iankle: usize,
    ang: f64,
    out: &mut Mat4,
) {
    let pknee = skel[iknee];
    let axis = Vec3::new(0.0, 1.0, 0.0);
    *out = Mat4::identity();
    out.translate(pknee);
    out.rotate_axis(ang, axis);
    out.translate(pknee.mul(-1.0));
}

/// Computes the ankle pose transformation.
fn compute_ankle_trans(
    skel: &[Vec3],
    iknee: usize,
    iankle: usize,
    itoe: usize,
    ang: f64,
    out: &mut Mat4,
) {
    let pknee = skel[iknee];
    let pankle = skel[iankle];
    let ptoe = skel[itoe];
    let vfoot = ptoe.sub(pankle);
    let vshin = pankle.sub(pknee);
    let axis = vfoot.cross(vshin);
    *out = Mat4::identity();
    out.translate(pankle);
    out.rotate_axis(ang, axis);
    out.translate(pankle.mul(-1.0));
}

/// Computes the back pose transformation.
fn compute_back_trans(
    skel: &[Vec3],
    iorigin: usize,
    iback: usize,
    iwaist: usize,
    ang: f64,
    out: &mut Mat4,
) {
    let porigin = skel[iorigin];
    let pback = skel[iback];
    let pwaist = skel[iwaist];
    let vupper = pback.sub(porigin);
    let vlower = pwaist.sub(pback);
    let _angle0 = angle(vlower, vupper);
    let axis = Vec3::new(0.0, 1.0, 0.0);
    *out = Mat4::identity();
    out.translate(pback);
    out.rotate_axis(-ang, axis);
    out.translate(pback.mul(-1.0));
}

/// Computes the waist pose transformation.
fn compute_waist_trans(
    skel: &[Vec3],
    iback: usize,
    iwaist: usize,
    ihip: usize,
    ang: f64,
    out: &mut Mat4,
) {
    let pback = skel[iback];
    let pwaist = skel[iwaist];
    let mut phip = skel[ihip];
    phip = phip.with_y(0.0);
    let vupper = pwaist.sub(pback);
    let vlower = phip.sub(pwaist);
    let _angle0 = angle(vlower, vupper);
    let axis = Vec3::new(0.0, 1.0, 0.0);
    *out = Mat4::identity();
    out.translate(pwaist);
    out.rotate_axis(-ang, axis);
    out.translate(pwaist.mul(-1.0));
}

/// Computes the signed tetrahedron volume.
fn tetra_volume(a: Vec3, b: Vec3, c: Vec3) -> f64 {
    let det = a.x * b.y * c.z
        + b.x * c.y * a.z
        + c.x * a.y * b.z
        - c.x * b.y * a.z
        - b.x * a.y * c.z
        - a.x * c.y * b.z;
    det / 6.0
}

/// Computes the closed human mesh volume.
fn compute_volume(verts: &[Vec3], half_tris: &[i32]) -> f64 {
    let mut volume = 0.0;
    for t in 0..NUM_MESH_TRI {
        let base = t * 3;
        let i0 = half_tris[base] as usize;
        let i1 = half_tris[base + 1] as usize;
        let i2 = half_tris[base + 2] as usize;
        volume += tetra_volume(verts[i0], verts[i1], verts[i2]);
    }
    let offset = NUM_MESH_VERT;
    for t in 0..NUM_MESH_TRI {
        let base = t * 3;
        let i0 = half_tris[base] as usize + offset;
        let i1 = half_tris[base + 2] as usize + offset;
        let i2 = half_tris[base + 1] as usize + offset;
        volume += tetra_volume(verts[i0], verts[i1], verts[i2]);
    }
    volume.abs()
}
