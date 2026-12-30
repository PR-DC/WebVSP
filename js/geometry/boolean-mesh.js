/**
 * @file Triangle preparation, surface construction and solid Boolean evaluation.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

/**
 * @typedef {object} FaceSource
 * @property {string} id Original component ID.
 * @property {number} instance Zero-based source mesh, including control surfaces and symmetry copies.
 * @property {number} face Triangle index at the current tessellation.
 * @property {string} [surface] Generated cap, wall or rim.
 */

/**
 * @typedef {object} OperationMesh
 * @property {Float32Array} positions Model coordinates, three per vertex.
 * @property {Uint32Array} indices Three vertex indices per face.
 * @property {Float32Array} [normals] Per-vertex normals split at sharp edges.
 * @property {FaceSource[]} sources Transient source for every triangle.
 */

/**
 * @typedef {object} Surface
 * @property {THREE.Vector3[]} vertices Unique vertices in model coordinates.
 * @property {number[]} triangles Oriented vertex index triples.
 * @property {FaceSource[]} sources Input faces or generated surface references.
 * @property {Array<{a:number,b:number,face:number}>} boundary Directed open edges.
 * @property {number} span Bounding box diagonal in model units.
 */

/**
 * Converts render seams into shared topology before submitting oriented solids
 * to Manifold. Every operation starts from the original generated inputs.
 */
export class WEBVSP_BOOLEAN_MESH {

  /**
   * Extracts physical triangles, baking each instance transform exactly once.
   * Split normals on caps and sharp corners share the same vertex here.
   * @param {THREE.Mesh} mesh Input mesh.
   * @param {number} instance Mesh ordinal within the component.
   * @returns {Surface} Indexed topology with directed boundary edges.
   */
  static surface(mesh, instance) {
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry;
    const points = geometry.getAttribute('position');
    const index = geometry.index;
    const count = geometry.userData.physicalIndexCount ?? index?.count ?? points.count;
    const reflected = mesh.matrixWorld.determinant() < 0;
    const vertices = [];
    const triangles = [];
    const sources = [];
    const edges = new Map();
    const weld = new Map();
    const mapped = new Map();
    const bounds = new THREE.Box3().setFromBufferAttribute(points);
    const tolerance = bounds.min.distanceTo(bounds.max) * 1e-7 || Number.EPSILON;
    const vertex = (offset) => {
      const key = index ? index.getX(offset) : offset;
      if(!mapped.has(key)) {
        const point = new THREE.Vector3().fromBufferAttribute(points, key);
        const hash = point.toArray().map((x) => Math.round(x / tolerance)).join(',');
        if(!weld.has(hash)) {
          weld.set(hash, vertices.length);
          vertices.push(point.applyMatrix4(mesh.matrixWorld));
        }
        mapped.set(key, weld.get(hash));
      }
      return mapped.get(key);
    };
    const edge = (a, b, face) => {
      const key = a < b ? a + ':' + b : b + ':' + a;
      const other = edges.get(key);
      if(other === undefined) {
        edges.set(key, { a, b, face });
      } else if(!other || other.a === a) {
        throw new Error('topology');
      } else {
        edges.set(key, null);
      }
    };
    for(let i = 0; i < count; i += 3) {
      const a = vertex(i);
      const b = vertex(i + (reflected ? 2 : 1));
      const c = vertex(i + (reflected ? 1 : 2));
      if(a === b || a === c || b === c) {
        continue;
      }
      const face = sources.length;
      triangles.push(a, b, c);
      sources.push(geometry.userData.faceSources?.[i / 3] ?? { id: mesh.userData.nodeId, instance, face: i / 3 });
      edge(a, b, face);
      edge(b, c, face);
      edge(c, a, face);
    }
    if(!sources.length) {
      throw new Error('empty');
    }
    const span = new THREE.Box3().setFromPoints(vertices).getSize(new THREE.Vector3()).length();
    return { vertices, triangles, sources, boundary: [...edges.values()].filter(Boolean), span };
  }

  /**
   * Fills each simple boundary loop in its own projected plane. The shared
   * edge of each cap must traverse the original boundary in reverse.
   * @param {Surface} surface Open input, modified in place.
   * @returns {void}
   */
  static cap(surface) {
    const { vertices, triangles, boundary, sources } = surface;
    const next = new Map(boundary.map((edge) => [edge.a, edge]));
    if(next.size !== boundary.length) {
      throw new Error('topology');
    }
    while(next.size) {
      const start = next.values().next().value;
      const ring = [];
      let current = start.a;
      do {
        ring.push(current);
        const edge = next.get(current);
        if(!edge) {
          throw new Error('topology');
        }
        next.delete(current);
        current = edge.b;
      } while(current !== start.a);
      const origin = vertices[start.a];
      const normal = new THREE.Vector3();
      const delta = (i) => vertices[ring[i]].clone().sub(origin);
      for(let i = 1; i + 1 < ring.length; i += 1) {
        normal.add(delta(i).cross(delta(i + 1)));
      }
      if(!normal.lengthSq()) {
        throw new Error('topology');
      }
      const u = delta(1).normalize();
      const v = normal.normalize().cross(u).normalize();
      const loop = ring.map((_, i) => new THREE.Vector2(delta(i).dot(u), delta(i).dot(v)));
      const caps = THREE.ShapeUtils.triangulateShape(loop, []);
      if(caps.length !== ring.length - 2) {
        throw new Error('topology');
      }
      for(const [a, b, c] of caps) {
        triangles.push(ring[a], ring[c], ring[b]);
        sources.push({ ...sources[start.face], surface: 'cap' });
      }
    }
    surface.boundary = [];
  }

  /**
   * Offsets both sides of a sheet and joins its exposed edges. Angle-weighted
   * normals avoid a diagonal bias from triangulated quads. A one-sided backing
   * is used only for trimming, and is discarded after classification.
   * @param {Surface} surface Sheet or oriented closed shell, modified in place.
   * @param {number} thickness Total width in model units.
   * @param {boolean} [backing=false] Keep the original side at zero offset.
   * @returns {void}
   */
  static wall(surface, thickness, backing = false) {
    const { vertices, triangles, boundary, sources } = surface;
    const n = vertices.length;
    const count = triangles.length;
    const normals = vertices.map(() => new THREE.Vector3());
    const weights = new Float64Array(n);
    const direction = (a, b) => vertices[b].clone().sub(vertices[a]).normalize();
    for(let i = 0; i < count; i += 3) {
      const [a, b, c] = triangles.slice(i, i + 3);
      const normal = direction(a, b).cross(direction(a, c)).normalize();
      for(let j = 0; j < 3; j += 1) {
        const p = triangles[i + j];
        const left = direction(p, triangles[i + (j + 1) % 3]);
        const right = direction(p, triangles[i + (j + 2) % 3]);
        const weight = left.angleTo(right);
        normals[p].addScaledVector(normal, weight);
        weights[p] += weight;
      }
    }
    const outer = backing ? 0 : thickness * 0.5;
    for(let i = 0; i < n; i += 1) {
      // Miter at corners by compensating for the projection onto the adjacent faces.
      const factor = weights[i] / normals[i].lengthSq();
      if(weights[i] && !Number.isFinite(factor)) {
        throw new Error('topology');
      }
      const offset = normals[i].multiplyScalar(factor || 0);
      vertices.push(vertices[i].clone().addScaledVector(offset, outer - thickness));
      vertices[i].addScaledVector(offset, outer);
    }
    for(let i = 0; i < count; i += 3) {
      const a = triangles[i];
      const b = triangles[i + 1];
      const c = triangles[i + 2];
      if(!backing) {
        // Reject inverted inner faces and edges collapsing through the opposite
        // side. A uniform offset is not possible at every thin trailing edge.
        const inverted = direction(a, b).cross(direction(a, c))
          .dot(direction(n + a, n + b).cross(direction(n + a, n + c))) < 0;
        if(inverted || [[a, b], [b, c], [c, a]].some(([u, v]) => direction(u, v).dot(direction(n + u, n + v)) <= 0)) {
          throw new Error('thickness');
        }
      }
      triangles.push(n + c, n + b, n + a);
      sources.push({ ...sources[i / 3], surface: 'wall' });
    }
    for(const { a, b, face } of boundary) {
      triangles.push(b, a, a + n, b, a + n, b + n);
      const source = { ...sources[face], surface: 'rim' };
      sources.push(source, source);
    }
    surface.boundary = [];
  }

  /**
   * Orients a solid outward and hands source triangle ordinals to Manifold.
   * @param {object} kernel Initialized Manifold module.
   * @param {Surface} surface Closed input.
   * @param {number} id Kernel identifier for this particular mesh instance.
   * @returns {object} Caller-owned Manifold handle.
   */
  static solid(kernel, surface, id) {
    const { vertices, triangles, boundary, sources } = surface;
    if(boundary.length) {
      throw new Error('open');
    }
    let volume = 0;
    const v = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for(let i = 0; i < triangles.length; i += 3) {
      v.subVectors(vertices[triangles[i]], vertices[0]);
      a.subVectors(vertices[triangles[i + 1]], vertices[0]);
      b.subVectors(vertices[triangles[i + 2]], vertices[0]);
      volume += v.dot(a.cross(b));
    }
    if(volume < 0) {
      for(let i = 0; i < triangles.length; i += 3) {
        [triangles[i], triangles[i + 1]] = [triangles[i + 1], triangles[i]];
      }
    }
    if(!volume || !Number.isFinite(volume)) {
      throw new Error('topology');
    }
    return new kernel.Manifold(new kernel.Mesh({
      numProp: 3, vertProperties: new Float32Array(vertices.flatMap((point) => point.toArray())),
      triVerts: new Uint32Array(triangles), runIndex: new Uint32Array([0, triangles.length]),
      runOriginalID: new Uint32Array([id]), faceID: Uint32Array.from({ length: sources.length }, (_, i) => i)
    }));
  }

  /**
   * Collects original physical parts and symmetry instances, excluding helper lines.
   * @param {import('../types.js').GeometryRender} render Renderer component.
   * @returns {THREE.Mesh[]} Base mesh followed by parts and transformed instances.
   */
  static instances(render) {
    if(!render) {
      throw new Error('empty');
    }
    return [render.mesh, ...Array.from(render.parts?.values() ?? [], (part) => part.mesh),
      ...render.symmetry.filter((object) => object.isMesh && !object.isLine2 && !object.isLineSegments2)];
  }

  /**
   * Evaluates one node. All kernel handles are local to this evaluation.
   * For surface trims only triangles descended from the target are retained,
   * including split fragments. Cutter, temporary backing and rim faces vanish.
   * @param {object} kernel Initialized manifold-3d module.
   * @param {import('../types.js').BooleanParams} recipe Operation controls.
   * @param {import('../types.js').GeometryRender[]} operands Target and optional tool.
   * @returns {OperationMesh} Fresh mesh and triangle ancestry.
   */
  static evaluate(kernel, recipe, operands) {
    const { operation, suppressed, thickness } = recipe;
    const { instances, surface, cap, wall, solid } = WEBVSP_BOOLEAN_MESH;
    const trimming = operation === 'trim' || operation === 'trimInside';
    const inputs = (suppressed ? operands.slice(0, 1) : operands).map(instances);
    const handles = [];
    const ancestry = new Map();
    const own = (handle) => {
      handles.push(handle);
      return handle;
    };
    const combine = (solids) => solids.length === 1 ? solids[0] : own(kernel.Manifold.union(solids));
    const convert = (meshes, target) => combine(meshes.map((mesh, instance) => {
      const part = surface(mesh, instance);
      const original = part.sources.length;
      if(target && operation === 'cap') {
        cap(part);
      } else if(target && operation === 'thicken') {
        wall(part, thickness);
      } else if(target && trimming && part.boundary.length) {
        wall(part, part.span * 1e-4, true);
      }
      const key = kernel.Manifold.reserveIDs(1);
      ancestry.set(key, { sources: part.sources, keep: target ? original : 0 });
      return own(solid(kernel, part, key));
    }));
    const positions = [];
    const normals = [];
    const indices = [];
    const sources = [];
    try {
      if(suppressed) {
        inputs[0].forEach((mesh, instance) => {
          const part = surface(mesh, instance);
          const start = positions.length / 3;
          for(const point of part.vertices) {
            positions.push(point.x, point.y, point.z);
          }
          for(const i of part.triangles) {
            indices.push(start + i);
          }
          for(const source of part.sources) {
            sources.push(source);
          }
        });
      } else {
        let result = convert(inputs[0], true);
        if(inputs.length === 2) {
          const tool = convert(inputs[1], false);
          const method = operation === 'union' ? 'add' : operation === 'intersect' || operation === 'trimInside'
            ? 'intersect' : 'subtract';
          result = own(result[method](tool));
        }
        // Split sharp edges before rendering. Re-welding on input keeps this
        // shading choice independent of the topology of a later operation.
        const data = own(result.calculateNormals(45)).getMesh();
        const compact = new Map();
        for(let run = 0; run < data.runOriginalID.length; run += 1) {
          const origin = ancestry.get(data.runOriginalID[run]);
          for(let i = data.runIndex[run]; i < data.runIndex[run + 1]; i += 3) {
            const face = data.faceID[i / 3];
            if(trimming && face >= origin.keep) {
              continue;
            }
            sources.push(origin.sources[face]);
            for(let j = i; j < i + 3; j += 1) {
              const idx = data.triVerts[j];
              if(!compact.has(idx)) {
                compact.set(idx, positions.length / 3);
                const k = idx * data.numProp;
                positions.push(data.vertProperties[k], data.vertProperties[k + 1], data.vertProperties[k + 2]);
                if(data.numProp >= 6) {
                  normals.push(data.vertProperties[k + 3], data.vertProperties[k + 4], data.vertProperties[k + 5]);
                }
              }
              indices.push(compact.get(idx));
            }
          }
        }
      }
      if(!indices.length) {
        throw new Error('empty');
      }
      return {
        positions: new Float32Array(positions), indices: new Uint32Array(indices), sources,
        normals: normals.length ? new Float32Array(normals) : undefined
      };
    } finally {
      for(const handle of handles.reverse()) {
        handle.delete();
      }
    }
  }
}
