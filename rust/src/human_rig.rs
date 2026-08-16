//! Implements human skeleton rigging and mesh deformation.

use crate::human_math::{Vec2, Vec3};
use crate::math::{clamp01_u32, sign};
use std::cell::RefCell;
use std::cmp::Ordering;
use std::collections::{BTreeSet, HashMap};

#[allow(dead_code)]
const DIST_FIELD_TOL: f64 = 0.003;
const VIS_MAX_DIST: f64 = 0.002;
const INTERSECTOR_CELLS: usize = 200;

/// Builds an orthonormal basis perpendicular to a normal vector.
fn get_basis(n: Vec3) -> (Vec3, Vec3) {
    if n.length_sq() < 1.0e-16 {
        return (Vec3::new(1.0, 0.0, 0.0), Vec3::new(0.0, 1.0, 0.0));
    }
    let mut v2 = if n.x.abs() <= n.y.abs() && n.x.abs() <= n.z.abs() {
        Vec3::new(1.0, 0.0, 0.0)
    } else if n.y.abs() <= n.z.abs() {
        Vec3::new(0.0, 1.0, 0.0)
    } else {
        Vec3::new(0.0, 0.0, 1.0)
    };
    let v1 = n.cross(v2).normalize();
    v2 = n.cross(v1).normalize();
    (v1, v2)
}

/// Projects a point onto an infinite line.
fn proj_to_line(v: Vec3, l: Vec3, dir: Vec3) -> Vec3 {
    let denom = dir.length_sq();
    if denom <= 1.0e-16 {
        return l;
    }
    l.add(dir.mul((v.sub(l)).dot(dir) / denom))
}

/// Computes squared distance from a point to a segment.
fn distsq_to_seg(v: Vec3, p1: Vec3, p2: Vec3) -> f64 {
    let dir = p2.sub(p1);
    let difp2 = p2.sub(v);
    if difp2.dot(dir) < 0.0 {
        return difp2.length_sq();
    }
    let difp1 = v.sub(p1);
    let dot = difp1.dot(dir);
    if dot <= 0.0 {
        return difp1.length_sq();
    }
    let denom = dir.length_sq();
    if denom <= 1.0e-16 {
        return difp1.length_sq();
    }
    (difp1.length_sq() - dot * dot / denom).max(0.0)
}

/// Projects a point onto a finite segment.
fn proj_to_seg(v: Vec3, p1: Vec3, p2: Vec3) -> Vec3 {
    let dir = p2.sub(p1);
    if p2.sub(v).dot(dir) < 0.0 {
        return p2;
    }
    let dot = v.sub(p1).dot(dir);
    if dot <= 0.0 {
        return p1;
    }
    let denom = dir.length_sq();
    if denom <= 1.0e-16 {
        return p1;
    }
    p1.add(dir.mul(dot / denom))
}

/// Projects a point onto the closest point of a triangle.
fn proj_to_tri(from: Vec3, p1: Vec3, p2: Vec3, p3: Vec3) -> Vec3 {
    let p2p1 = p2.sub(p1);
    let p3p1 = p3.sub(p1);
    let normal = p2p1.cross(p3p1);

    if p2p1.cross(from.sub(p1)).dot(normal) >= 0.0 {
        let s2 = (p3.sub(p2)).cross(from.sub(p2)).dot(normal) >= 0.0;
        let s3 = p3p1.cross(from.sub(p3)).dot(normal) <= 0.0;
        if s2 && s3 {
            if normal.length_sq() < 1.0e-16 {
                return p1;
            }
            let dot = from.sub(p3).dot(normal);
            return from.sub(normal.mul(dot / normal.length_sq()));
        }
        if !s3 && (s2 || from.sub(p3).dot(p3p1) >= 0.0) {
            return proj_to_seg(from, p3, p1);
        }
        return proj_to_seg(from, p2, p3);
    }
    if from.sub(p1).dot(p2p1) < 0.0 {
        return proj_to_seg(from, p3, p1);
    }
    if from.sub(p2).dot(p2p1) > 0.0 {
        return proj_to_seg(from, p2, p3);
    }
    proj_to_line(from, p1, p2p1)
}

/// Stores two-dimensional axis-aligned bounds.
#[derive(Clone, Copy, Debug)]
struct Rect2 {
    empty: bool,
    lo: Vec2,
    hi: Vec2,
}

impl Rect2 {
    /// Creates empty bounds.
    fn empty() -> Self {
        Self {
            empty: true,
            lo: Vec2::new(0.0, 0.0),
            hi: Vec2::new(0.0, 0.0),
        }
    }

    /// Creates bounds containing one point.
    fn from_point(p: Vec2) -> Self {
        Self {
            empty: false,
            lo: p,
            hi: p,
        }
    }

    /// Creates bounds containing the supplied points.
    fn from_points(points: &[Vec2]) -> Self {
        let mut rect = Rect2::empty();
        for &p in points {
            rect.include_point(p);
        }
        rect
    }

    /// Expands the bounds to include a point.
    fn include_point(&mut self, p: Vec2) {
        if self.empty {
            *self = Rect2::from_point(p);
            return;
        }
        self.lo.x = self.lo.x.min(p.x);
        self.lo.y = self.lo.y.min(p.y);
        self.hi.x = self.hi.x.max(p.x);
        self.hi.y = self.hi.y.max(p.y);
    }

    /// Returns the union of two bounds.
    fn union(self, other: Rect2) -> Rect2 {
        if self.empty {
            return other;
        }
        if other.empty {
            return self;
        }
        Rect2 {
            empty: false,
            lo: Vec2::new(self.lo.x.min(other.lo.x), self.lo.y.min(other.lo.y)),
            hi: Vec2::new(self.hi.x.max(other.hi.x), self.hi.y.max(other.hi.y)),
        }
    }

    /// Checks whether the bounds contain the requested point.
    fn contains(&self, p: Vec2) -> bool {
        if self.empty {
            return false;
        }
        p.x >= self.lo.x && p.x <= self.hi.x && p.y >= self.lo.y && p.y <= self.hi.y
    }

    /// Returns the lower bound.
    fn get_lo(&self) -> Vec2 {
        self.lo
    }

    /// Returns the upper bound.
    fn get_hi(&self) -> Vec2 {
        self.hi
    }

    /// Returns the bounds size.
    fn get_size(&self) -> Vec2 {
        if self.empty {
            Vec2::new(0.0, 0.0)
        } else {
            self.hi.sub(self.lo)
        }
    }
}

/// Stores three-dimensional axis-aligned bounds.
#[derive(Clone, Copy, Debug)]
struct Rect3 {
    empty: bool,
    lo: Vec3,
    hi: Vec3,
}

impl Rect3 {
    /// Creates empty bounds.
    fn empty() -> Self {
        Self {
            empty: true,
            lo: Vec3::new(0.0, 0.0, 0.0),
            hi: Vec3::new(0.0, 0.0, 0.0),
        }
    }

    /// Creates bounds from explicit lower and upper corners.
    fn from_bounds(a: Vec3, b: Vec3) -> Self {
        let lo = Vec3::new(a.x.min(b.x), a.y.min(b.y), a.z.min(b.z));
        let hi = Vec3::new(a.x.max(b.x), a.y.max(b.y), a.z.max(b.z));
        Self {
            empty: false,
            lo,
            hi,
        }
    }

    /// Creates bounds containing one point.
    fn from_point(p: Vec3) -> Self {
        Self {
            empty: false,
            lo: p,
            hi: p,
        }
    }

    /// Creates bounds containing the supplied points.
    fn from_points(points: &[Vec3]) -> Self {
        let mut rect = Rect3::empty();
        for &p in points {
            rect.include_point(p);
        }
        rect
    }

    /// Expands the bounds to include a point.
    fn include_point(&mut self, p: Vec3) {
        if self.empty {
            *self = Rect3::from_point(p);
            return;
        }
        self.lo.x = self.lo.x.min(p.x);
        self.lo.y = self.lo.y.min(p.y);
        self.lo.z = self.lo.z.min(p.z);
        self.hi.x = self.hi.x.max(p.x);
        self.hi.y = self.hi.y.max(p.y);
        self.hi.z = self.hi.z.max(p.z);
    }

    /// Returns the union of two bounds.
    fn union(self, other: Rect3) -> Rect3 {
        if self.empty {
            return other;
        }
        if other.empty {
            return self;
        }
        Rect3::from_bounds(
            Vec3::new(
                self.lo.x.min(other.lo.x),
                self.lo.y.min(other.lo.y),
                self.lo.z.min(other.lo.z),
            ),
            Vec3::new(
                self.hi.x.max(other.hi.x),
                self.hi.y.max(other.hi.y),
                self.hi.z.max(other.hi.z),
            ),
        )
    }

    /// Checks whether the bounds contain the requested point.
    #[allow(dead_code)]
    fn contains(&self, p: Vec3) -> bool {
        if self.empty {
            return false;
        }
        p.x >= self.lo.x
            && p.x <= self.hi.x
            && p.y >= self.lo.y
            && p.y <= self.hi.y
            && p.z >= self.lo.z
            && p.z <= self.hi.z
    }

    /// Returns the lower bound.
    #[allow(dead_code)]
    fn get_lo(&self) -> Vec3 {
        self.lo
    }

    /// Returns the upper bound.
    #[allow(dead_code)]
    fn get_hi(&self) -> Vec3 {
        self.hi
    }

    /// Returns the bounds size.
    fn get_size(&self) -> Vec3 {
        if self.empty {
            Vec3::new(0.0, 0.0, 0.0)
        } else {
            self.hi.sub(self.lo)
        }
    }

    /// Returns the center of the bounds.
    fn get_center(&self) -> Vec3 {
        self.lo.add(self.hi).mul(0.5)
    }

    /// Computes the squared distance to a point.
    fn dist_sq_to_point(&self, p: Vec3) -> f64 {
        if self.empty {
            return 0.0;
        }
        let mut out = 0.0;
        if self.lo.x > p.x {
            out += (self.lo.x - p.x) * (self.lo.x - p.x);
        } else if self.hi.x < p.x {
            out += (p.x - self.hi.x) * (p.x - self.hi.x);
        }
        if self.lo.y > p.y {
            out += (self.lo.y - p.y) * (self.lo.y - p.y);
        } else if self.hi.y < p.y {
            out += (p.y - self.hi.y) * (p.y - self.hi.y);
        }
        if self.lo.z > p.z {
            out += (self.lo.z - p.z) * (self.lo.z - p.z);
        } else if self.hi.z < p.z {
            out += (p.z - self.hi.z) * (p.z - self.hi.z);
        }
        out
    }
}

/// Stores one three-dimensional triangle.
#[derive(Clone, Copy, Debug)]
struct Tri3 {
    v1: Vec3,
    v2: Vec3,
    v3: Vec3,
}

impl Tri3 {
    /// Computes the projected bounding rectangle.
    fn bounding_rect(&self) -> Rect3 {
        Rect3::from_bounds(self.v1, self.v2).union(Rect3::from_point(self.v3))
    }

    /// Returns the sum of a point's coordinates.
    fn coord_sum(&self, dim: usize) -> f64 {
        match dim {
            0 => self.v1.x + self.v2.x + self.v3.x,
            1 => self.v1.y + self.v2.y + self.v3.y,
            _ => self.v1.z + self.v2.z + self.v3.z,
        }
    }

    /// Projects a point onto the closest indexed triangle.
    fn project(&self, v: Vec3) -> Vec3 {
        proj_to_tri(v, self.v1, self.v2, self.v3)
    }
}

/// Stores one node in the projection search tree.
#[derive(Clone, Copy, Debug)]
struct RNode {
    rect: Rect3,
    child1: i32,
    child2: i32,
}

/// Accelerates closest-point projection onto triangles.
struct ObjectProjector {
    rnodes: Vec<RNode>,
    objs: Vec<Tri3>,
}

impl ObjectProjector {
    /// Creates a new value.
    fn new(objs: Vec<Tri3>) -> Self {
        let mut orders = [Vec::new(), Vec::new(), Vec::new()];
        for d in 0..3 {
            orders[d].extend(0..objs.len());
            orders[d].sort_by(|&a, &b| {
                objs[a]
                    .coord_sum(d)
                    .partial_cmp(&objs[b].coord_sum(d))
                    .unwrap_or(Ordering::Equal)
            });
        }
        let mut projector = Self {
            rnodes: Vec::with_capacity(objs.len() * 2 - 1),
            objs,
        };
        projector.init_helper(orders, 0);
        projector
    }

    /// Projects a point onto the closest indexed triangle.
    fn project(&self, from: Vec3) -> Vec3 {
        let mut min_dist_sq = 1.0e37;
        let mut closest = Vec3::new(0.0, 0.0, 0.0);
        if self.rnodes.is_empty() {
            return closest;
        }
        let mut todo: Vec<(f64, usize)> = Vec::new();
        todo.push((self.rnodes[0].rect.dist_sq_to_point(from), 0));
        while let Some((dist, idx)) = todo.pop() {
            if dist > min_dist_sq {
                continue;
            }
            let node = &self.rnodes[idx];
            if node.child1 >= 0 {
                let c1 = node.child1 as usize;
                let c2 = node.child2 as usize;
                let d1 = self.rnodes[c1].rect.dist_sq_to_point(from);
                if d1 < min_dist_sq {
                    todo.push((d1, c1));
                }
                let d2 = self.rnodes[c2].rect.dist_sq_to_point(from);
                if d2 < min_dist_sq {
                    todo.push((d2, c2));
                }
                if todo.len() >= 2 {
                    let len = todo.len();
                    if todo[len - 1].0 > todo[len - 2].0 {
                        todo.swap(len - 1, len - 2);
                    }
                }
                continue;
            }
            let obj = &self.objs[node.child2 as usize];
            let cur = obj.project(from);
            let dist_sq = from.sub(cur).length_sq();
            if dist_sq <= min_dist_sq {
                min_dist_sq = dist_sq;
                closest = cur;
            }
        }
        closest
    }

    /// Initializes the projection helper.
    fn init_helper(&mut self, orders: [Vec<usize>; 3], cur_dim: usize) -> usize {
        let out = self.rnodes.len();
        self.rnodes.push(RNode {
            rect: Rect3::empty(),
            child1: -1,
            child2: -1,
        });
        let num = orders[0].len();
        if num == 1 {
            let obj_idx = orders[0][0];
            self.rnodes[out].rect = self.objs[obj_idx].bounding_rect();
            self.rnodes[out].child1 = -1;
            self.rnodes[out].child2 = obj_idx as i32;
            return out;
        }
        let mut left = BTreeSet::new();
        for idx in orders[cur_dim].iter().take(num / 2) {
            left.insert(*idx);
        }
        let mut orders1 = [Vec::new(), Vec::new(), Vec::new()];
        let mut orders2 = [Vec::new(), Vec::new(), Vec::new()];
        for d in 0..3 {
            for idx in &orders[d] {
                if left.contains(idx) {
                    orders1[d].push(*idx);
                } else {
                    orders2[d].push(*idx);
                }
            }
        }
        let child1 = self.init_helper(orders1, (cur_dim + 1) % 3);
        let child2 = self.init_helper(orders2, (cur_dim + 1) % 3);
        self.rnodes[out].child1 = child1 as i32;
        self.rnodes[out].child2 = child2 as i32;
        self.rnodes[out].rect = self.rnodes[child1].rect.union(self.rnodes[child2].rect);
        out
    }
}

/// Accelerates ray intersections against a mesh.
struct Intersector {
    dir: Vec3,
    v1: Vec3,
    v2: Vec3,
    bounds: Rect2,
    points: Vec<Vec2>,
    s_normals: Vec<Vec3>,
    triangles: Vec<Vec<usize>>,
    tris: Vec<[usize; 3]>,
    verts: Vec<Vec3>,
}

impl Intersector {
    /// Creates a new value.
    fn new(mesh: &Mesh, dir: Vec3) -> Self {
        let mut intersector = Self {
            dir,
            v1: Vec3::new(0.0, 0.0, 0.0),
            v2: Vec3::new(0.0, 0.0, 0.0),
            bounds: Rect2::empty(),
            points: Vec::new(),
            s_normals: Vec::new(),
            triangles: vec![Vec::new(); INTERSECTOR_CELLS * INTERSECTOR_CELLS],
            tris: Vec::new(),
            verts: mesh.vertices.iter().map(|v| v.pos).collect(),
        };
        intersector.init(mesh);
        intersector
    }

    /// Returns the index for the requested graph point.
    fn get_index(&self, pt: Vec2) -> (usize, usize) {
        let c = pt.sub(self.bounds.get_lo()).div_vec(self.bounds.get_size());
        let mut x = (c.x * INTERSECTOR_CELLS as f64) as i32;
        let mut y = (c.x * INTERSECTOR_CELLS as f64) as i32;
        x = x.max(0).min(INTERSECTOR_CELLS as i32 - 1);
        y = y.max(0).min(INTERSECTOR_CELLS as i32 - 1);
        (x as usize, y as usize)
    }

    /// Builds the spatial grid used for ray intersection.
    fn init(&mut self, mesh: &Mesh) {
        self.dir = self.dir.normalize();
        let (v1, v2) = get_basis(self.dir);
        self.v1 = v1;
        self.v2 = v2;

        self.points = mesh
            .vertices
            .iter()
            .map(|v| Vec2::new(v.pos.dot(v1), v.pos.dot(v2)))
            .collect();
        self.bounds = Rect2::from_points(&self.points);

        let tri_count = mesh.edges.len() / 3;
        self.s_normals = vec![Vec3::new(0.0, 0.0, 0.0); tri_count];
        self.tris = Vec::with_capacity(tri_count);

        for t in 0..tri_count {
            let base = t * 3;
            let idx = [
                mesh.edges[base].vertex as usize,
                mesh.edges[base + 1].vertex as usize,
                mesh.edges[base + 2].vertex as usize,
            ];
            self.tris.push(idx);

            let mut tri_rect = Rect2::from_point(self.points[idx[0]]);
            tri_rect = tri_rect.union(Rect2::from_point(self.points[idx[1]]));
            tri_rect = tri_rect.union(Rect2::from_point(self.points[idx[2]]));

            let (fromx, fromy) = self.get_index(tri_rect.get_lo());
            let (tox, toy) = self.get_index(tri_rect.get_hi());

            for y in fromy..=toy {
                for x in fromx..=tox {
                    self.triangles[y * INTERSECTOR_CELLS + x].push(t);
                }
            }

            let v0 = self.verts[idx[0]];
            let v1 = self.verts[idx[1]];
            let v2 = self.verts[idx[2]];
            let cross = v1.sub(v0).cross(v2.sub(v0));
            let mut normal = cross.normalize();
            if normal.dot(self.dir).abs() <= 1.0e-8 {
                normal = Vec3::new(0.0, 0.0, 0.0);
            } else {
                normal = normal.div(normal.dot(self.dir));
            }
            self.s_normals[t] = normal;
        }
    }

    /// Finds ordered ray intersections with the mesh.
    fn intersect(&self, pt: Vec3, mut out_indices: Option<&mut Vec<usize>>) -> Vec<Vec3> {
        let mut out = Vec::new();
        let pt2 = Vec2::new(pt.dot(self.v1), pt.dot(self.v2));
        if !self.bounds.contains(pt2) {
            return out;
        }
        let (x, y) = self.get_index(pt2);
        let tris = &self.triangles[y * INTERSECTOR_CELLS + x];
        for &tri in tris {
            let idx = self.tris[tri];
            let mut signs = [0i32; 3];
            for j in 0..3 {
                let d1 = self.points[idx[(j + 1) % 3]].sub(self.points[idx[j]]);
                let d2 = pt2.sub(self.points[idx[j]]);
                signs[j] = sign(d1.x * d2.y - d1.y * d2.x);
            }
            if signs[0] != signs[1] || signs[1] != signs[2] {
                continue;
            }
            if let Some(indices) = out_indices.as_mut() {
                indices.push(tri);
            }
            let n = self.s_normals[tri];
            if n.length_sq() == 0.0 {
                let ctr = self
                    .verts
                    .get(idx[0])
                    .copied()
                    .unwrap_or(Vec3::new(0.0, 0.0, 0.0))
                    .add(self.verts[idx[1]])
                    .add(self.verts[idx[2]])
                    .mul(1.0 / 3.0);
                out.push(proj_to_line(ctr, pt, self.dir));
            } else {
                let v0 = self.verts[idx[0]];
                out.push(pt.add(self.dir.mul(n.dot(v0.sub(pt)))));
            }
        }
        out
    }
}

/// Stores a mesh vertex and its incident edge.
#[derive(Clone, Copy, Debug)]
pub(crate) struct MeshVertex {
    pub(crate) pos: Vec3,
    pub(crate) normal: Vec3,
    pub(crate) edge: i32,
    pub(crate) orig_vert_id: i32,
}

impl MeshVertex {
    /// Creates a new value.
    pub(crate) fn new() -> Self {
        Self {
            pos: Vec3::new(0.0, 0.0, 0.0),
            normal: Vec3::new(0.0, 0.0, 0.0),
            edge: -1,
            orig_vert_id: -999_999_999,
        }
    }
}

/// Stores one directed mesh edge.
#[derive(Clone, Copy, Debug)]
pub(crate) struct MeshEdge {
    pub(crate) vertex: i32,
    pub(crate) prev: i32,
    pub(crate) twin: i32,
}

impl MeshEdge {
    /// Creates a new value.
    pub(crate) fn new() -> Self {
        Self {
            vertex: -1,
            prev: -1,
            twin: -1,
        }
    }
}

/// Lists supported mesh-deformation algorithms.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum MeshAlgo {
    Lbs,
    Dqs,
    #[allow(dead_code)]
    Mix,
}

/// Stores vertices, edges, and topology for a riggable mesh.
#[derive(Clone, Debug)]
pub(crate) struct Mesh {
    pub(crate) vertices: Vec<MeshVertex>,
    pub(crate) edges: Vec<MeshEdge>,
    pub(crate) to_add: Vec3,
    pub(crate) scale: f64,
    pub(crate) blend_weight: f64,
    pub(crate) algo: MeshAlgo,
}

impl Mesh {
    /// Creates a new value.
    pub(crate) fn new() -> Self {
        Self {
            vertices: Vec::new(),
            edges: Vec::new(),
            to_add: Vec3::new(0.0, 0.0, 0.0),
            scale: 1.0,
            blend_weight: 0.5,
            algo: MeshAlgo::Lbs,
        }
    }

    /// Builds mesh-edge adjacency and boundary topology.
    pub(crate) fn compute_topology(&mut self) {
        for i in 0..self.edges.len() {
            let base = i - (i % 3);
            self.edges[i].prev = (base + (i + 2) % 3) as i32;
        }
        let mut half_edge_map: Vec<HashMap<usize, usize>> =
            vec![HashMap::new(); self.vertices.len()];
        for i in 0..self.edges.len() {
            let v1 = self.edges[i].vertex as usize;
            let prev = self.edges[i].prev as usize;
            let v2 = self.edges[prev].vertex as usize;
            self.vertices[v1].edge = self.edges[prev].prev;
            if half_edge_map[v1].contains_key(&v2) {
                continue;
            }
            half_edge_map[v1].insert(v2, i);
            if let Some(&twin) = half_edge_map[v2].get(&v1) {
                self.edges[i].twin = twin as i32;
                self.edges[twin].twin = i as i32;
            }
        }
    }

    /// Computes area-weighted mesh vertex normals.
    pub(crate) fn compute_vertex_normals(&mut self) {
        for v in self.vertices.iter_mut() {
            v.normal = Vec3::new(0.0, 0.0, 0.0);
        }
        for i in (0..self.edges.len()).step_by(3) {
            let i1 = self.edges[i].vertex as usize;
            let i2 = self.edges[i + 1].vertex as usize;
            let i3 = self.edges[i + 2].vertex as usize;
            let normal = self.vertices[i2]
                .pos
                .sub(self.vertices[i1].pos)
                .cross(self.vertices[i3].pos.sub(self.vertices[i1].pos))
                .normalize();
            self.vertices[i1].normal = self.vertices[i1].normal.add(normal);
            self.vertices[i2].normal = self.vertices[i2].normal.add(normal);
            self.vertices[i3].normal = self.vertices[i3].normal.add(normal);
        }
        for v in self.vertices.iter_mut() {
            v.normal = v.normal.normalize();
        }
    }

    /// Normalizes mesh positions to their bounding box.
    pub(crate) fn normalize_bounding_box(&mut self) {
        let positions: Vec<Vec3> = self.vertices.iter().map(|v| v.pos).collect();
        let bounding_box = Rect3::from_points(&positions);
        let size = bounding_box.get_size();
        let max_dim = size.x.max(size.y).max(size.z);
        if max_dim <= 1.0e-16 {
            return;
        }
        let cscale = 0.9 / max_dim;
        let cto_add = Vec3::new(0.5, 0.5, 0.5).sub(bounding_box.get_center().mul(cscale));
        for v in self.vertices.iter_mut() {
            v.pos = cto_add.add(v.pos.mul(cscale));
        }
        self.to_add = cto_add.add(self.to_add.mul(cscale));
        self.scale *= cscale;
    }

    /// Removes duplicate and degenerate mesh faces.
    pub(crate) fn fix_dup_faces(&mut self) {
        /// Identifies a face independent of vertex ordering.
        #[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd, Hash)]
        struct FaceKey([i32; 3]);

        impl FaceKey {
            /// Creates a new value.
            fn new(a: i32, b: i32, c: i32) -> Self {
                let mut arr = [a, b, c];
                arr.sort();
                FaceKey(arr)
            }
        }

        let mut faces: HashMap<FaceKey, i32> = HashMap::new();
        let mut i = 0usize;
        while i + 2 < self.edges.len() {
            let key = FaceKey::new(
                self.edges[i].vertex,
                self.edges[i + 1].vertex,
                self.edges[i + 2].vertex,
            );
            if let Some(&oth) = faces.get(&key) {
                if oth == -1 {
                    faces.insert(key, i as i32);
                    i += 3;
                    continue;
                }
                faces.insert(key, -1);
                if self.edges.len() < 6 {
                    break;
                }
                let new_oth = self.edges.len() - 6;
                let new_cur = self.edges.len() - 3;

                let oth = oth as usize;
                self.edges[oth] = self.edges[new_oth];
                self.edges[oth + 1] = self.edges[new_oth + 1];
                self.edges[oth + 2] = self.edges[new_oth + 2];
                self.edges[i] = self.edges[new_cur];
                self.edges[i + 1] = self.edges[new_cur + 1];
                self.edges[i + 2] = self.edges[new_cur + 2];

                let new_key = FaceKey::new(
                    self.edges[new_oth].vertex,
                    self.edges[new_oth + 1].vertex,
                    self.edges[new_oth + 2].vertex,
                );
                faces.insert(new_key, new_oth as i32);

                self.edges.truncate(self.edges.len() - 6);
                if i >= 3 {
                    i -= 3;
                }
            } else {
                faces.insert(key, i as i32);
                i += 3;
            }
        }

        let mut referenced: BTreeSet<usize> = BTreeSet::new();
        for edge in &self.edges {
            let idx = edge.vertex as usize;
            if idx < self.vertices.len() {
                referenced.insert(idx);
            }
        }
        let mut new_idxs = vec![-1i32; self.vertices.len()];
        let mut cur_idx = 0i32;
        for i in 0..self.vertices.len() {
            if referenced.contains(&i) {
                new_idxs[i] = cur_idx;
                cur_idx += 1;
            }
        }
        for edge in &mut self.edges {
            let idx = edge.vertex as usize;
            if idx < new_idxs.len() {
                edge.vertex = new_idxs[idx];
            }
        }
        for i in 0..self.vertices.len() {
            let idx = new_idxs[i];
            if idx > 0 {
                self.vertices[idx as usize] = self.vertices[i];
            }
        }
        self.vertices.resize(referenced.len(), MeshVertex::new());
    }
}

/// Caches signed distances from points to a mesh surface.
struct DistanceField {
    projector: ObjectProjector,
    intersector: Intersector,
    cache: RefCell<HashMap<u32, f64>>,
}

impl DistanceField {
    /// Creates a new value.
    fn new(mesh: &Mesh) -> Self {
        let mut triobj = Vec::new();
        for i in (0..mesh.edges.len()).step_by(3) {
            let v1 = mesh.vertices[mesh.edges[i].vertex as usize].pos;
            let v2 = mesh.vertices[mesh.edges[i + 1].vertex as usize].pos;
            let v3 = mesh.vertices[mesh.edges[i + 2].vertex as usize].pos;
            triobj.push(Tri3 { v1, v2, v3 });
        }
        let projector = ObjectProjector::new(triobj);
        let intersector = Intersector::new(mesh, Vec3::new(1.0, 0.0, 0.0));
        Self {
            projector,
            intersector,
            cache: RefCell::new(HashMap::new()),
        }
    }

    /// Returns a cached signed distance to the mesh.
    fn evaluate(&self, vec: Vec3) -> f64 {
        let key = clamp01_u32(vec.x, 1023)
            + 1024 * (clamp01_u32(vec.y, 1023) + 1024 * clamp01_u32(vec.z, 1023));
        if let Some(value) = self.cache.borrow().get(&key) {
            return *value;
        }
        let value = self.compute(vec);
        self.cache.borrow_mut().insert(key, value);
        value
    }

    /// Computes an uncached signed distance to the mesh.
    fn compute(&self, vec: Vec3) -> f64 {
        let mut ins = 1.0;
        let isecs = self.intersector.intersect(vec, None);
        for isec in isecs {
            if isec.x > vec.x {
                ins = -ins;
            }
        }
        vec.sub(self.projector.project(vec)).length() * ins
    }
}

/// Tests line-of-sight through a signed distance field.
struct VisibilityTester<'a> {
    field: &'a DistanceField,
}

impl<'a> VisibilityTester<'a> {
    /// Checks whether two points have unobstructed line of sight.
    fn can_see(&self, v1: Vec3, v2: Vec3) -> bool {
        let at_v2 = self.field.evaluate(v2);
        let mut left = v2.sub(v1).length();
        let left_inc = left / 100.0;
        let diff = v2.sub(v1).div(100.0);
        let mut cur = v1.add(diff);
        while left >= 0.0 {
            let cur_dist = self.field.evaluate(cur);
            if cur_dist > VIS_MAX_DIST {
                return false;
            }
            if cur_dist + at_v2 + left <= VIS_MAX_DIST {
                return true;
            }
            cur = cur.add(diff);
            left -= left_inc;
        }
        true
    }
}

/// Stores the skeleton point graph and adjacency data.
#[derive(Clone, Debug)]
pub(crate) struct PtGraph {
    pub(crate) verts: Vec<Vec3>,
    pub(crate) edges: Vec<Vec<usize>>,
}

impl PtGraph {
    /// Creates a new value.
    fn new() -> Self {
        Self {
            verts: Vec::new(),
            edges: Vec::new(),
        }
    }
}

/// Stores skeleton points, graph links, and visibility data.
#[derive(Clone, Debug)]
pub(crate) struct Skeleton {
    f_graph: PtGraph,
    f_prev: Vec<i32>,
    f_sym: Vec<i32>,
    c_graph: PtGraph,
    c_prev: Vec<i32>,
    c_sym: Vec<i32>,
    c_feet: Vec<bool>,
    c_fat: Vec<bool>,
    cf_map: Vec<usize>,
    fc_map: Vec<i32>,
    fc_fraction: Vec<f64>,
    c_length: Vec<f64>,
}

impl Skeleton {
    /// Creates a new value.
    pub(crate) fn new() -> Self {
        Self {
            f_graph: PtGraph::new(),
            f_prev: Vec::new(),
            f_sym: Vec::new(),
            c_graph: PtGraph::new(),
            c_prev: Vec::new(),
            c_sym: Vec::new(),
            c_feet: Vec::new(),
            c_fat: Vec::new(),
            cf_map: Vec::new(),
            fc_map: Vec::new(),
            fc_fraction: Vec::new(),
            c_length: Vec::new(),
        }
    }

    /// Initializes graph traversal and distance data.
    pub(crate) fn init(&mut self, pts: &[Vec3], previd: &[i32]) {
        let npts = pts.len();
        self.f_graph.verts = pts.to_vec();
        self.f_graph.edges = vec![Vec::new(); npts];
        self.f_prev = previd.to_vec();
        self.f_sym = vec![-1; npts];
        for i in 0..npts {
            let prev = self.f_prev[i];
            if prev >= 0 {
                let pidx = prev as usize;
                self.f_graph.edges[i].push(pidx);
                self.f_graph.edges[pidx].push(i);
            }
        }
    }

    /// Mirrors the data to create a symmetric representation.
    pub(crate) fn make_symmetric(&mut self, name1: usize, name2: usize) {
        let (i1, i2) = if name1 > name2 {
            (name2, name1)
        } else {
            (name1, name2)
        };
        if i2 < self.f_sym.len() {
            self.f_sym[i2] = i1 as i32;
        }
    }

    /// Initializes the compressed visibility representation.
    pub(crate) fn init_compressed(&mut self) {
        self.fc_map = vec![-1; self.f_prev.len()];
        self.fc_fraction = vec![-1.0; self.f_prev.len()];
        for i in 0..self.f_prev.len() {
            if self.f_graph.edges[i].len() == 2 {
                continue;
            }
            self.fc_map[i] = self.cf_map.len() as i32;
            self.cf_map.push(i);
        }

        self.c_prev = vec![-1; self.cf_map.len()];
        self.c_sym = vec![-1; self.cf_map.len()];
        self.c_graph.verts = Vec::new();
        self.c_graph.edges = vec![Vec::new(); self.cf_map.len()];
        self.c_feet = vec![false; self.cf_map.len()];
        self.c_fat = vec![false; self.cf_map.len()];

        for (i, &full_idx) in self.cf_map.iter().enumerate() {
            self.c_graph.verts.push(self.f_graph.verts[full_idx]);
            let sym = self.f_sym[full_idx];
            if sym >= 0 {
                self.c_sym[i] = self.fc_map[sym as usize];
            }
            if i > 0 {
                let mut cur_prev = self.f_prev[full_idx] as usize;
                while self.fc_map[cur_prev] < 0 {
                    cur_prev = self.f_prev[cur_prev] as usize;
                }
                self.c_prev[i] = self.fc_map[cur_prev];
            }
        }

        for i in 1..self.c_prev.len() {
            let prev = self.c_prev[i];
            if prev >= 0 {
                let pidx = prev as usize;
                self.c_graph.edges[i].push(pidx);
                self.c_graph.edges[pidx].push(i);
            }
        }

        self.c_length = vec![0.0; self.c_prev.len()];
        for i in 1..self.c_prev.len() {
            let mut cur = self.cf_map[i];
            let mut lengths: HashMap<usize, f64> = HashMap::new();
            loop {
                let prev = self.f_prev[cur] as usize;
                let len = self.f_graph.verts[cur]
                    .sub(self.f_graph.verts[prev])
                    .length();
                lengths.insert(cur, len);
                self.c_length[i] += len;
                cur = prev;
                if self.fc_map[cur] >= 0 {
                    break;
                }
            }
            for (idx, len) in lengths {
                self.fc_fraction[idx] = len / self.c_length[i];
            }
        }
    }

    /// Applies the requested foot pose.
    pub(crate) fn set_foot(&mut self, name: usize) {
        if name < self.fc_map.len() {
            let idx = self.fc_map[name];
            if idx >= 0 {
                self.c_feet[idx as usize] = true;
            }
        }
    }

    /// Applies the requested body-fat deformation.
    pub(crate) fn set_fat(&mut self, name: usize) {
        if name < self.fc_map.len() {
            let idx = self.fc_map[name];
            if idx >= 0 {
                self.c_fat[idx as usize] = true;
            }
        }
    }

    /// Returns the attachment graph.
    pub(crate) fn f_graph(&self) -> &PtGraph {
        &self.f_graph
    }

    /// Returns the previous-node indices.
    #[allow(dead_code)]
    pub(crate) fn f_prev(&self) -> &[i32] {
        &self.f_prev
    }
}

/// Stores a quaternion rotation.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Quat {
    w: f64,
    x: f64,
    y: f64,
    z: f64,
}

impl Quat {
    /// Creates a new value.
    pub(crate) fn new(w: f64, x: f64, y: f64, z: f64) -> Self {
        Self { w, x, y, z }
    }

    /// Computes the quaternion dot product.
    fn dot(self, other: Quat) -> f64 {
        self.w * other.w + self.x * other.x + self.y * other.y + self.z * other.z
    }

    /// Normalizes the quaternion.
    #[allow(dead_code)]
    fn normalize(self) -> Quat {
        let norm = (self.w * self.w + self.x * self.x + self.y * self.y + self.z * self.z).sqrt();
        if norm <= 1.0e-16 {
            return Quat::new(1.0, 0.0, 0.0, 0.0);
        }
        Quat::new(self.w / norm, self.x / norm, self.y / norm, self.z / norm)
    }

    /// Multiplies two quaternions.
    #[allow(dead_code)]
    fn mul(self, other: Quat) -> Quat {
        Quat::new(
            self.w * other.w - self.x * other.x - self.y * other.y - self.z * other.z,
            self.w * other.x + self.x * other.w + self.y * other.z - self.z * other.y,
            self.w * other.y + self.y * other.w + self.z * other.x - self.x * other.z,
            self.w * other.z + self.z * other.w + self.x * other.y - self.y * other.x,
        )
    }

    /// Rotates a vector by the quaternion.
    fn rotate(self, v: Vec3) -> Vec3 {
        let qv = Vec3::new(self.x, self.y, self.z);
        v.add(qv.mul(2.0).cross(qv.cross(v).add(v.mul(self.w))))
    }
}

/// Stores rotation, uniform scale, and translation.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Transform {
    rot: Quat,
    scale: f64,
    trans: Vec3,
}

impl Transform {
    /// Creates a new value.
    pub(crate) fn new(rot: Quat, scale: f64, trans: Vec3) -> Self {
        Self { rot, scale, trans }
    }

    /// Creates an identity value.
    pub(crate) fn identity() -> Self {
        Self {
            rot: Quat::new(1.0, 0.0, 0.0, 0.0),
            scale: 1.0,
            trans: Vec3::new(0.0, 0.0, 0.0),
        }
    }

    /// Applies the rotation, scale, and translation to a point.
    pub(crate) fn apply(self, v: Vec3) -> Vec3 {
        self.rot.rotate(v.mul(self.scale)).add(self.trans)
    }

    /// Returns the rotation component.
    fn rot(self) -> Quat {
        self.rot
    }

    /// Returns the translation component.
    fn trans(self) -> Vec3 {
        self.trans
    }
}

/// Stores a dual quaternion used for rigid mesh deformation.
#[derive(Clone, Copy, Debug)]
struct DualQuat {
    real: Quat,
    dual: Quat,
}

impl DualQuat {
    /// Creates an identity value.
    fn identity() -> Self {
        DualQuat::from_rot_trans(Quat::new(1.0, 0.0, 0.0, 0.0), Vec3::new(0.0, 0.0, 0.0))
    }

    /// Creates a dual quaternion from rotation and translation.
    fn from_rot_trans(q: Quat, t: Vec3) -> Self {
        let w = -0.5 * (t.x * q.x + t.y * q.y + t.z * q.z);
        let i = 0.5 * (t.x * q.w + t.y * q.z - t.z * q.y);
        let j = 0.5 * (-t.x * q.z + t.y * q.w + t.z * q.x);
        let k = 0.5 * (t.x * q.y - t.y * q.x + t.z * q.w);
        DualQuat {
            real: q,
            dual: Quat::new(w, i, j, k),
        }
    }

    /// Adds two dual quaternions component-wise.
    fn add(self, other: DualQuat) -> DualQuat {
        DualQuat {
            real: Quat::new(
                self.real.w + other.real.w,
                self.real.x + other.real.x,
                self.real.y + other.real.y,
                self.real.z + other.real.z,
            ),
            dual: Quat::new(
                self.dual.w + other.dual.w,
                self.dual.x + other.dual.x,
                self.dual.y + other.dual.y,
                self.dual.z + other.dual.z,
            ),
        }
    }

    /// Scales both parts of the dual quaternion.
    fn mul(self, scalar: f64) -> DualQuat {
        DualQuat {
            real: Quat::new(
                self.real.w * scalar,
                self.real.x * scalar,
                self.real.y * scalar,
                self.real.z * scalar,
            ),
            dual: Quat::new(
                self.dual.w * scalar,
                self.dual.x * scalar,
                self.dual.y * scalar,
                self.dual.z * scalar,
            ),
        }
    }

    /// Returns the normalized rotation.
    fn rotation(self) -> Quat {
        self.real
    }

    /// Transforms the requested point.
    fn transform_point(self, p: Vec3) -> Vec3 {
        let norm = (self.real.w * self.real.w
            + self.real.x * self.real.x
            + self.real.y * self.real.y
            + self.real.z * self.real.z)
            .sqrt();
        let q0 = Quat::new(
            self.real.w / norm,
            self.real.x / norm,
            self.real.y / norm,
            self.real.z / norm,
        );
        let qe = Quat::new(
            self.dual.w / norm,
            self.dual.x / norm,
            self.dual.y / norm,
            self.dual.z / norm,
        );
        let v0 = Vec3::new(q0.x, q0.y, q0.z);
        let ve = Vec3::new(qe.x, qe.y, qe.z);
        let trans = ve
            .mul(q0.w)
            .sub(v0.mul(qe.w))
            .add(v0.cross(ve))
            .mul(2.0);
        q0.rotate(p).add(trans)
    }
}

/// Checks whether a vector lies inside the constraint cone.
fn vector_in_cone(v: Vec3, ns: &[Vec3]) -> bool {
    if ns.is_empty() {
        return true;
    }
    let mut avg = Vec3::new(0.0, 0.0, 0.0);
    for &n in ns {
        avg = avg.add(n);
    }
    v.normalize().dot(avg.normalize()) > 0.5
}

/// Stores a sparse symmetric positive-definite matrix.
struct SPDMatrix {
    m: Vec<Vec<(usize, f64)>>,
}

impl SPDMatrix {
    /// Creates a new value.
    fn new(m: Vec<Vec<(usize, f64)>>) -> Self {
        Self { m }
    }

    /// Computes a fill-reducing matrix permutation.
    fn compute_perm(&self) -> Vec<usize> {
        let sz = self.m.len();
        let mut neighbors: Vec<BTreeSet<usize>> = vec![BTreeSet::new(); sz];
        for i in 0..sz {
            let row = &self.m[i];
            for &(j, _) in row.iter().take(row.len().saturating_sub(1)) {
                neighbors[i].insert(j);
                neighbors[j].insert(i);
            }
        }
        let mut neighbor_size: BTreeSet<(usize, usize)> = BTreeSet::new();
        for i in 0..sz {
            neighbor_size.insert((neighbors[i].len(), i));
        }
        let mut out = Vec::with_capacity(sz);
        while let Some(&(deg, cur)) = neighbor_size.iter().next() {
            neighbor_size.remove(&(deg, cur));
            out.push(cur);
            let nb: Vec<usize> = neighbors[cur].iter().copied().collect();
            for &n in &nb {
                neighbor_size.remove(&(neighbors[n].len(), n));
            }
            for &n in &nb {
                neighbors[n].remove(&cur);
            }
            for i in 0..nb.len() {
                for j in 0..i {
                    let a = nb[i];
                    let b = nb[j];
                    if !neighbors[a].contains(&b) {
                        neighbors[a].insert(b);
                        neighbors[b].insert(a);
                    }
                }
            }
            for &n in &nb {
                neighbor_size.insert((neighbors[n].len(), n));
            }
        }
        let mut perm = out.clone();
        for i in 0..sz {
            perm[out[i]] = i;
        }
        perm
    }

    /// Factors the symmetric positive-definite matrix.
    fn factor(&self) -> Option<MyLLTMatrix> {
        let sz = self.m.len();
        let mut out = MyLLTMatrix::new(sz);
        out.perm = self.compute_perm();

        let mut pm = vec![Vec::new(); sz];
        for i in 0..sz {
            for &(col, val) in &self.m[i] {
                let ni = out.perm[i];
                let nidx = out.perm[col];
                if ni >= nidx {
                    pm[ni].push((nidx, val));
                } else {
                    pm[nidx].push((ni, val));
                }
            }
        }
        for row in &mut pm {
            row.sort_by_key(|p| p.0);
        }

        let mut cols: Vec<Vec<(usize, f64)>> = vec![Vec::new(); sz];
        let mut dinv = vec![0.0; sz];
        let mut added = vec![false; sz];

        for i in 0..sz {
            let mut columns_added: Vec<usize> = Vec::new();
            for &(col, _) in pm[i].iter().take(pm[i].len().saturating_sub(1)) {
                added[col] = true;
                columns_added.push(col);
            }
            let mut in_ca = 0usize;
            while in_ca < columns_added.len() {
                let idx = columns_added[in_ca];
                in_ca += 1;
                for &(cur_col, _) in &cols[idx] {
                    if !added[cur_col] {
                        added[cur_col] = true;
                        columns_added.push(cur_col);
                    }
                }
            }
            columns_added.sort();

            for &col in &columns_added {
                added[col] = false;
                cols[col].push((i, 0.0));
            }

            for &(col, val) in pm[i].iter().take(pm[i].len().saturating_sub(1)) {
                if let Some(last) = cols[col].last_mut() {
                    last.1 = val * dinv[col];
                }
            }

            for &idx in &columns_added {
                let csz = cols[idx].len().saturating_sub(1);
                for k in 0..csz {
                    let tidx = cols[idx][k].0;
                    let prod = cols[idx][k].1 * cols[idx].last().unwrap().1 * dinv[tidx];
                    if let Some(last) = cols[tidx].last_mut() {
                        last.1 -= prod;
                    }
                }
            }

            if pm[i].is_empty() {
                return None;
            }
            out.diag[i] = pm[i].last().unwrap().1;
            for &col in &columns_added {
                let val = cols[col].last().unwrap().1;
                out.diag[i] -= val * val;
                out.m[i].push((col, val));
            }
            if out.diag[i] <= 0.0 {
                return None;
            }
            out.diag[i] = out.diag[i].sqrt();
            dinv[i] = 1.0 / out.diag[i];
        }

        out.init_mt();
        Some(out)
    }
}

/// Stores a sparse Cholesky factorization.
struct MyLLTMatrix {
    m: Vec<Vec<(usize, f64)>>,
    mt: Vec<Vec<(usize, f64)>>,
    diag: Vec<f64>,
    perm: Vec<usize>,
}

impl MyLLTMatrix {
    /// Creates a new value.
    fn new(sz: usize) -> Self {
        Self {
            m: vec![Vec::new(); sz],
            mt: vec![Vec::new(); sz],
            diag: vec![0.0; sz],
            perm: vec![0; sz],
        }
    }

    /// Initializes the transposed factor matrix.
    fn init_mt(&mut self) {
        self.mt = vec![Vec::new(); self.m.len()];
        for (i, row) in self.m.iter().enumerate() {
            for &(col, val) in row {
                self.mt[col].push((i, val));
            }
        }
    }

    /// Solves the linear system.
    fn solve(&self, b: &mut Vec<f64>) -> bool {
        if b.len() != self.m.len() {
            return false;
        }
        let mut bp = vec![0.0; b.len()];
        for i in 0..b.len() {
            bp[self.perm[i]] = b[i];
        }
        for i in 0..bp.len() {
            for &(col, val) in &self.m[i] {
                bp[i] -= bp[col] * val;
            }
            bp[i] /= self.diag[i];
        }
        for i in (0..bp.len()).rev() {
            for &(col, val) in &self.mt[i] {
                bp[i] -= bp[col] * val;
            }
            bp[i] /= self.diag[i];
        }
        for i in 0..b.len() {
            b[i] = bp[self.perm[i]];
        }
        true
    }
}

/// Stores skinning weights that attach a mesh to a skeleton.
pub(crate) struct Attachment {
    #[allow(dead_code)]
    weights: Vec<Vec<f64>>,
    nzweights: Vec<Vec<(usize, f64)>>,
}

impl Attachment {
    /// Computes mesh-to-skeleton skinning weights.
    pub(crate) fn new(mesh: &Mesh, skeleton: &Skeleton, embedding: &[Vec3]) -> Self {
        let nv = mesh.vertices.len();
        let bones = skeleton.f_graph.verts.len().saturating_sub(1);
        if nv == 0 || bones == 0 {
            return Attachment {
                weights: vec![Vec::new(); nv],
                nzweights: vec![Vec::new(); nv],
            };
        }

        let mut edges: Vec<Vec<usize>> = vec![Vec::new(); nv];
        for i in 0..nv {
            let start = mesh.vertices[i].edge;
            if start < 0 {
                continue;
            }
            let start = start as usize;
            let mut cur = start;
            loop {
                edges[i].push(mesh.edges[cur].vertex as usize);
                let prev = mesh.edges[cur].prev as usize;
                cur = mesh.edges[prev].twin as usize;
                if cur == start {
                    break;
                }
            }
        }

        let distance_field = DistanceField::new(mesh);
        let tester = VisibilityTester {
            field: &distance_field,
        };

        let mut bone_dists = vec![vec![-1.0f64; bones]; nv];
        let mut bone_vis = vec![vec![false; bones]; nv];
        let mut min_dist = vec![1.0e37f64; nv];

        for i in 0..nv {
            let c_pos = mesh.vertices[i].pos;
            let mut normals = Vec::new();
            if !edges[i].is_empty() {
                for j in 0..edges[i].len() {
                    let nj = (j + 1) % edges[i].len();
                    let v1 = mesh.vertices[edges[i][j]].pos.sub(c_pos);
                    let v2 = mesh.vertices[edges[i][nj]].pos.sub(c_pos);
                    normals.push(v1.cross(v2).normalize());
                }
            }

            for j in 1..=bones {
                let v1 = embedding[j];
                let v2 = embedding[skeleton.f_prev[j] as usize];
                let dist = distsq_to_seg(c_pos, v1, v2).sqrt();
                bone_dists[i][j - 1] = dist;
                min_dist[i] = min_dist[i].min(dist);
            }

            for j in 1..=bones {
                if bone_dists[i][j - 1] > min_dist[i] * 1.0001 {
                    continue;
                }
                let v1 = embedding[j];
                let v2 = embedding[skeleton.f_prev[j] as usize];
                let p = proj_to_seg(c_pos, v1, v2);
                bone_vis[i][j - 1] = tester.can_see(c_pos, p) && vector_in_cone(c_pos.sub(p), &normals);
            }
        }

        let mut a: Vec<Vec<(usize, f64)>> = vec![Vec::new(); nv];
        let mut d = vec![0.0f64; nv];
        let mut h = vec![0.0f64; nv];
        let mut closest = vec![0usize; nv];

        for i in 0..nv {
            let c_pos = mesh.vertices[i].pos;
            for j in 0..edges[i].len() {
                let nj = (j + 1) % edges[i].len();
                let v1 = mesh.vertices[edges[i][j]].pos.sub(c_pos);
                let v2 = mesh.vertices[edges[i][nj]].pos.sub(c_pos);
                d[i] += v1.cross(v2).length();
            }
            d[i] = 1.0 / (1.0e-10 + d[i]);

            let mut min_dist = 1.0e37;
            for j in 0..bones {
                if bone_dists[i][j] < min_dist {
                    min_dist = bone_dists[i][j];
                    closest[i] = j;
                }
            }

            for j in 0..bones {
                if bone_vis[i][j] && bone_dists[i][j] <= min_dist * 1.00001 {
                    let denom = 1.0e-8 + bone_dists[i][closest[i]];
                    h[i] += 1.0 / (denom * denom);
                }
            }

            let mut sum = 0.0;
            for j in 0..edges[i].len() {
                let nj = (j + 1) % edges[i].len();
                let pj = (j + edges[i].len() - 1) % edges[i].len();
                let v1 = mesh.vertices[i]
                    .pos
                    .sub(mesh.vertices[edges[i][pj]].pos);
                let v2 = mesh.vertices[edges[i][j]]
                    .pos
                    .sub(mesh.vertices[edges[i][pj]].pos);
                let v3 = mesh.vertices[i]
                    .pos
                    .sub(mesh.vertices[edges[i][nj]].pos);
                let v4 = mesh.vertices[edges[i][j]]
                    .pos
                    .sub(mesh.vertices[edges[i][nj]].pos);

                let cot1 = v1.dot(v2) / (1.0e-6 + v1.cross(v2).length());
                let cot2 = v3.dot(v4) / (1.0e-6 + v3.cross(v4).length());
                sum += cot1 + cot2;

                let edge_idx = edges[i][j];
                if edge_idx > i {
                    continue;
                }
                a[i].push((edge_idx, -cot1 - cot2));
            }
            a[i].push((i, sum + h[i] / d[i]));
            a[i].sort_by_key(|p| p.0);
        }

        let spd = SPDMatrix::new(a);
        let a_inv = match spd.factor() {
            Some(mat) => mat,
            None => {
                return Attachment {
                    weights: vec![vec![0.0; bones]; nv],
                    nzweights: vec![Vec::new(); nv],
                };
            }
        };

        let mut nzweights: Vec<Vec<(usize, f64)>> = vec![Vec::new(); nv];
        for j in 0..bones {
            let mut rhs = vec![0.0f64; nv];
            for i in 0..nv {
                if bone_vis[i][j] && bone_dists[i][j] <= bone_dists[i][closest[i]] * 1.00001 {
                    rhs[i] = h[i] / d[i];
                }
            }
            let mut rhs_solve = rhs;
            if !a_inv.solve(&mut rhs_solve) {
                continue;
            }
            for i in 0..nv {
                let mut val = rhs_solve[i];
                if val > 1.0 {
                    val = 1.0;
                }
                if val > 1.0e-8 {
                    nzweights[i].push((j, val));
                }
            }
        }

        let mut weights = vec![vec![0.0f64; bones]; nv];
        for i in 0..nv {
            let mut sum = 0.0;
            for &(_, w) in &nzweights[i] {
                sum += w;
            }
            if sum <= 1.0e-16 {
                continue;
            }
            for (bone, w) in nzweights[i].iter_mut() {
                let value = *w / sum;
                *w = value;
                weights[i][*bone] = value;
            }
        }

        Attachment { weights, nzweights }
    }

    /// Deforms the mesh with the supplied transforms.
    pub(crate) fn deform(&self, mesh: &Mesh, transforms: &[Transform]) -> Mesh {
        let mut out = match mesh.algo {
            MeshAlgo::Dqs => self.dual_quaternion(mesh, transforms),
            MeshAlgo::Mix => self.mixed_blend(mesh, transforms),
            MeshAlgo::Lbs => self.linear_blend(mesh, transforms),
        };
        out.compute_vertex_normals();
        out
    }

    /// Applies linear-blend skinning.
    fn linear_blend(&self, mesh: &Mesh, transforms: &[Transform]) -> Mesh {
        let mut out = mesh.clone();
        for i in 0..out.vertices.len() {
            let mut new_pos = Vec3::new(0.0, 0.0, 0.0);
            for &(bone, weight) in &self.nzweights[i] {
                new_pos = new_pos.add(transforms[bone].apply(out.vertices[i].pos).mul(weight));
            }
            out.vertices[i].pos = new_pos;
        }
        out
    }

    /// Applies dual-quaternion skinning.
    fn dual_quaternion(&self, mesh: &Mesh, transforms: &[Transform]) -> Mesh {
        let mut out = mesh.clone();
        for i in 0..out.vertices.len() {
            let mut dquat_blend = DualQuat::identity();
            let nbones = self.nzweights[i].len();
            let mut q0 = Quat::new(1.0, 0.0, 0.0, 0.0);
            if nbones > 0 {
                let dq = DualQuat::from_rot_trans(
                    transforms[self.nzweights[i][0].0].rot(),
                    transforms[self.nzweights[i][0].0].trans(),
                );
                dquat_blend = dq.mul(self.nzweights[i][0].1);
                q0 = dq.rotation();
            }
            for j in 1..nbones {
                let mut w = self.nzweights[i][j].1;
                let dq = if w <= 0.0 {
                    DualQuat::identity()
                } else {
                    DualQuat::from_rot_trans(
                        transforms[self.nzweights[i][j].0].rot(),
                        transforms[self.nzweights[i][j].0].trans(),
                    )
                };
                if dq.rotation().dot(q0) < 0.0 {
                    w *= -1.0;
                }
                dquat_blend = dquat_blend.add(dq.mul(w));
            }
            out.vertices[i].pos = dquat_blend.transform_point(out.vertices[i].pos);
        }
        out
    }

    /// Applies mixed linear and dual-quaternion skinning.
    fn mixed_blend(&self, mesh: &Mesh, transforms: &[Transform]) -> Mesh {
        let mut out = mesh.clone();
        for i in 0..out.vertices.len() {
            let mut dquat_blend = DualQuat::identity();
            let nbones = self.nzweights[i].len();
            let mut q0 = Quat::new(1.0, 0.0, 0.0, 0.0);
            let mut new_pos = Vec3::new(0.0, 0.0, 0.0);
            if nbones > 0 {
                let dq = DualQuat::from_rot_trans(
                    transforms[self.nzweights[i][0].0].rot(),
                    transforms[self.nzweights[i][0].0].trans(),
                );
                dquat_blend = dq.mul(self.nzweights[i][0].1);
                q0 = dq.rotation();
                new_pos = new_pos.add(
                    transforms[self.nzweights[i][0].0]
                        .apply(out.vertices[i].pos)
                        .mul(self.nzweights[i][0].1),
                );
            }
            for j in 1..nbones {
                let mut w = self.nzweights[i][j].1;
                let dq = if w <= 0.0 {
                    DualQuat::identity()
                } else {
                    DualQuat::from_rot_trans(
                        transforms[self.nzweights[i][j].0].rot(),
                        transforms[self.nzweights[i][j].0].trans(),
                    )
                };
                if dq.rotation().dot(q0) < 0.0 {
                    w *= -1.0;
                }
                dquat_blend = dquat_blend.add(dq.mul(w));
                new_pos = new_pos.add(
                    transforms[self.nzweights[i][j].0]
                        .apply(out.vertices[i].pos)
                        .mul(w),
                );
            }
            let dq_pos = dquat_blend.transform_point(out.vertices[i].pos);
            out.vertices[i].pos = new_pos
                .mul(out.blend_weight as f64)
                .add(dq_pos.mul(1.0 - out.blend_weight as f64));
        }
        out
    }
}
