/**
 * @file Wing control-surface loft partitioning
 * @author OpenAI Codex <codex@openai.com>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../types.js').WingControlSurface} WingControlSurface */

/** @typedef {import('../types.js').WingControlSurfaceState} WingControlSurfaceState */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */
import { clampRange } from '../helpers.js';

const EPSILON = 1.0e-7;

/** @typedef {{ x: number; y: number; z: number; eta: number; u: number; s: number }} ParamVertex */

/** @typedef {{ positions: Float32Array; indices: Uint32Array }} MeshData */

/** @typedef {{x:number, y:number, z:number}} Point */

/** @typedef {{first:number, second:number, firstVertex:ParamVertex, secondVertex:ParamVertex}} BoundaryEdge */

/**
 * Collects one skin and its sharp cut faces in model coordinates.
 */
class WEBVSP_CONTROL_SURFACE_ACCUMULATOR {

  /**
   * XYZ coordinates in model units.
   * @type {number[]}
   */
  positions = [];

  /**
   * Triangle indices in winding order.
   * @type {number[]}
   */
  indices = [];

  /**
   * Skin vertex indices keyed by loft parameters.
   * @type {Map<string, number>}
   */
  surfaceVertices = new Map();

  /**
   * Parametric skin vertices in insertion order.
   * @type {ParamVertex[]}
   */
  surfaceRecords = [];

  /**
   * Triangle incidence by undirected edge.
   * @type {Map<string, number>}
   */
  surfaceEdges = new Map();

  /**
   * Adds a skin vertex shared by matching parametric coordinates.
   * @param {ParamVertex} vertex
   * @returns {number}
   */
  addSurfaceVertex(vertex) {
    const key = [vertex.eta, vertex.u, vertex.s].map((value) => Math.round(value * 1.0e8)).join(':');
    const existing = this.surfaceVertices.get(key);
    if(existing !== undefined) {
      return existing;
    }
    const index = this.positions.length / 3;
    this.positions.push(vertex.x, vertex.y, vertex.z);
    this.surfaceVertices.set(key, index);
    this.surfaceRecords.push(vertex);
    return index;
  }

  /**
   * Records one edge of the triangulated skin.
   * @param {number} first
   * @param {number} second
   * @returns {void}
   */
  addSurfaceEdge(first, second) {
    const key = first < second ? `${first}:${second}` : `${second}:${first}`;
    this.surfaceEdges.set(key, (this.surfaceEdges.get(key) ?? 0) + 1);
  }

  /**
   * Returns topological skin-boundary edges selected in parametric space.
   * @param {(a: ParamVertex, b: ParamVertex) => boolean} predicate
   * @returns {BoundaryEdge[]}
   */
  getSurfaceBoundaryEdges(predicate) {
    const selected = [];
    this.surfaceEdges.forEach((count, key) => {
      if(count !== 1) {
        return;
      }
      const [first, second] = key.split(':').map(Number);
      const firstVertex = this.surfaceRecords[first];
      const secondVertex = this.surfaceRecords[second];
      if(firstVertex && secondVertex && predicate(firstVertex, secondVertex)) {
        selected.push({ first, second, firstVertex, secondVertex });
      }
    });
    return selected;
  }

  /**
   * Adds an independent vertex so cut faces retain a sharp render normal.
   * @param {Point} point
   * @returns {number}
   */
  addSharpVertex(point) {
    const index = this.positions.length / 3;
    this.positions.push(point.x, point.y, point.z);
    return index;
  }

  /**
   * Triangulates one clipped, convex skin polygon.
   * @param {ParamVertex[]} polygon
   * @returns {void}
   */
  addSurfacePolygon(polygon) {
    if(polygon.length < 3) {
      return;
    }
    const vertices = polygon.map((vertex) => this.addSurfaceVertex(vertex));
    for(let index = 1; index + 1 < vertices.length; index += 1) {
      const triangle = [vertices[0], vertices[index], vertices[index + 1]];
      this.indices.push(...triangle);
      this.addSurfaceEdge(triangle[0], triangle[1]);
      this.addSurfaceEdge(triangle[1], triangle[2]);
      this.addSurfaceEdge(triangle[2], triangle[0]);
    }
  }

  /**
   * Adds a planar cut face as a center fan with a requested outward normal.
   * @param {Point[]} points
   * @param {Point} targetNormal
   * @returns {void}
   */
  addSharpCap(points, targetNormal) {
    const polygon = WEBVSP_CONTROL_SURFACE_MESH.removeConsecutiveDuplicates(points);
    if(polygon.length < 3) {
      return;
    }
    const center = polygon.reduce((sum, point) => ({
      x: sum.x + point.x / polygon.length,
      y: sum.y + point.y / polygon.length,
      z: sum.z + point.z / polygon.length
    }), { x: 0, y: 0, z: 0 });
    let ordered = polygon;
    const first = WEBVSP_CONTROL_SURFACE_MESH.vectorBetween(center, polygon[0]);
    const second = WEBVSP_CONTROL_SURFACE_MESH.vectorBetween(center, polygon[1]);
    if(WEBVSP_CONTROL_SURFACE_MESH.dot(WEBVSP_CONTROL_SURFACE_MESH.cross(first, second), targetNormal) < 0) {
      ordered = [...polygon].reverse();
    }
    const centerId = this.addSharpVertex(center);
    const ids = ordered.map((point) => this.addSharpVertex(point));
    for(let index = 0; index < ids.length; index += 1) {
      this.indices.push(centerId, ids[index], ids[(index + 1) % ids.length]);
    }
  }

  /**
   * Packs the accumulated coordinates and triangle indices into typed mesh buffers.
   * @returns {MeshData} Typed indexed geometry owned by the caller.
   */
  toMeshData() {
    return {
      positions: new Float32Array(this.positions),
      indices: new Uint32Array(this.indices)
    };
  }
}

/**
 * Partitions regular wing lofts using semispan (eta), chord (u) and profile (s) fractions.
 */
export class WEBVSP_CONTROL_SURFACE_MESH {

  /**
   * Joins independent indexed meshes for component-level mass accounting.
   * Render and export ownership remain separate.
   * @param {Array<{positions: Float32Array; indices: Uint32Array}>} meshes
   * @returns {MeshData} Combined mass integration buffers.
   */
  static combineMeshes(meshes) {
    const positionCount = meshes.reduce((sum, mesh) => sum + mesh.positions.length, 0);
    const indexCount = meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0);
    const positions = new Float32Array(positionCount);
    const indices = new Uint32Array(indexCount);
    let positionOffset = 0;
    let indexOffset = 0;
    let vertexOffset = 0;
    meshes.forEach((mesh) => {
      positions.set(mesh.positions, positionOffset);
      for(let index = 0; index < mesh.indices.length; index += 1) {
        indices[indexOffset + index] = mesh.indices[index] + vertexOffset;
      }
      positionOffset += mesh.positions.length;
      indexOffset += mesh.indices.length;
      vertexOffset += mesh.positions.length / 3;
    });
    return { positions, indices };
  }

  /**
   * Linear interpolation of a loft vertex, including its surface parameters.
   * @param {ParamVertex} a
   * @param {ParamVertex} b
   * @param {number} t
   * @returns {ParamVertex}
   */
  static interpolateVertex(a, b, t) {
    return ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      eta: a.eta + (b.eta - a.eta) * t,
      u: a.u + (b.u - a.u) * t,
      s: a.s + (b.s - a.s) * t
    });
  }

  /**
   * Splits a convex polygon against one linear half-plane.
   * Positive constraint values are inside.
   * @param {ParamVertex[]} polygon
   * @param {(vertex: ParamVertex) => number} constraint
   * @returns {{inside: ParamVertex[], outside: ParamVertex[]}} Fragments sharing the cut vertices.
   */
  static splitPolygon(polygon, constraint) {

    /** @type {ParamVertex[]} */
    const inside = [];

    /** @type {ParamVertex[]} */
    const outside = [];
    if(!polygon.length) {
      return { inside, outside };
    }
    let previous = polygon[polygon.length - 1];
    let previousValue = constraint(previous);
    let previousInside = previousValue >= -EPSILON;
    for(const current of polygon) {
      const currentValue = constraint(current);
      const currentInside = currentValue >= -EPSILON;
      if(currentInside !== previousInside) {
        const denominator = previousValue - currentValue;
        const t = Math.abs(denominator) > EPSILON ? previousValue / denominator : 0.5;
        const crossing = this.interpolateVertex(previous, current, clampRange(t, 0, 1));
        inside.push(crossing);
        outside.push(crossing);
      }
      (currentInside ? inside : outside).push(current);
      previous = current;
      previousValue = currentValue;
      previousInside = currentInside;
    }
    return { inside, outside };
  }

  /**
   * Keeps the intersection of the half-planes.
   * @param {ParamVertex[]} polygon
   * @param {Array<(vertex: ParamVertex) => number>} constraints
   * @returns {ParamVertex[]}
   */
  static clipConvex(polygon, constraints) {
    let current = polygon;
    for(const constraint of constraints) {
      current = this.splitPolygon(current, constraint).inside;
      if(current.length < 3) {
        return [];
      }
    }
    return current;
  }

  /**
   * Subtracts one convex region while retaining convex outside fragments.
   * @param {ParamVertex[]} polygon
   * @param {Array<(vertex: ParamVertex) => number>} constraints
   * @returns {ParamVertex[][]} Retained polygons split at every cut to avoid T-junctions.
   */
  static subtractConvex(polygon, constraints) {
    let candidates = [{ polygon, inside: true }];
    for(const constraint of constraints) {

      /** @type {Array<{ polygon: ParamVertex[]; inside: boolean }>} */
      const next = [];
      candidates.forEach((candidate) => {
        const split = this.splitPolygon(candidate.polygon, constraint);
        if(split.outside.length >= 3) {
          next.push({ polygon: split.outside, inside: false });
        }
        if(split.inside.length >= 3) {
          next.push({ polygon: split.inside, inside: candidate.inside });
        }
      });
      candidates = next;
    }
    return candidates.filter((candidate) => !candidate.inside).map((candidate) => candidate.polygon);
  }

  /**
   * Displacement in model coordinates.
   * @param {Point} a
   * @param {Point} b
   * @returns {Point}
   */
  static vectorBetween(a, b) {
    return ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
  }

  /**
   * Scalar product of two vectors.
   * @param {Point} a
   * @param {Point} b
   * @returns {number}
   */
  static dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  /**
   * Right-handed vector product.
   * @param {Point} a
   * @param {Point} b
   * @returns {Point}
   */
  static cross(a, b) {
    return ({
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    });
  }

  /**
   * Returns a unit direction or the zero vector.
   * @param {Point} value
   * @returns {Point}
   */
  static normalize(value) {
    const magnitude = Math.hypot(value.x, value.y, value.z) || 1;
    return { x: value.x / magnitude, y: value.y / magnitude, z: value.z / magnitude };
  }

  /**
   * Orders selected boundary edges into their connected vertex chains.
   * @param {BoundaryEdge[]} edges
   * @returns {ParamVertex[][]}
   */
  static buildBoundaryChains(edges) {
    const adjacency = new Map();
    const records = new Map();
    edges.forEach(({ first, second, firstVertex, secondVertex }) => {
      records.set(first, firstVertex);
      records.set(second, secondVertex);
      if(!adjacency.has(first)) adjacency.set(first, []);
      if(!adjacency.has(second)) adjacency.set(second, []);
      adjacency.get(first).push(second);
      adjacency.get(second).push(first);
    });
    const edgeKey = (first, second) => first < second ? `${first}:${second}` : `${second}:${first}`;
    const unused = new Set(edges.map(({ first, second }) => edgeKey(first, second)));
    const starts = [...adjacency.keys()].sort((first, second) =>
      (adjacency.get(first).length === 1 ? -1 : 1) - (adjacency.get(second).length === 1 ? -1 : 1));
    const chains = [];
    while(unused.size) {
      const start = starts.find((candidate) => adjacency.get(candidate)
        .some((neighbor) => unused.has(edgeKey(candidate, neighbor))));
      if(start === undefined) break;
      const chain = [start];
      let previous = -1;
      let current = start;
      while(true) {
        const next = adjacency.get(current).find((candidate) => candidate !== previous
          && unused.has(edgeKey(current, candidate)));
        if(next === undefined) break;
        unused.delete(edgeKey(current, next));
        chain.push(next);
        previous = current;
        current = next;
      }
      chains.push(chain.map((index) => records.get(index)));
    }
    return chains;
  }

  /**
   * Removes coincident neighbors around the closed profile.
   * @param {{x:number,y:number,z:number}[]} points
   * @returns {Point[]}
   */
  static removeConsecutiveDuplicates(points) {
    return points.filter((point, index) => {
      const previous = points[(index + points.length - 1) % points.length];
      return Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) > EPSILON;
    });
  }

  /**
   * Converts the regular WASM loft rows into explicit surface parameters.
   * @param {Float32Array} loftPositions
   * @param {number[]} rowEtas
   * @returns {ParamVertex[][]}
   */
  static buildGrid(loftPositions, rowEtas) {
    const columns = loftPositions.length / 3 / rowEtas.length;
    if(!Number.isInteger(columns) || columns < 4) {
      return [];
    }
    return rowEtas.map((eta, rowIndex) => {
      const offset = rowIndex * columns * 3;
      const points = Array.from({ length: columns }, (_, column) => ({
        x: loftPositions[offset + column * 3],
        y: loftPositions[offset + column * 3 + 1],
        z: loftPositions[offset + column * 3 + 2]
      }));
      const trailing = points[0];
      let leadingIndex = 1;
      let leadingDistance = -1;
      points.forEach((point, index) => {
        const distance = (point.x - trailing.x) ** 2 + (point.z - trailing.z) ** 2;
        if(distance > leadingDistance) {
          leadingDistance = distance;
          leadingIndex = index;
        }
      });
      const leading = points[leadingIndex];
      const chord = { x: trailing.x - leading.x, z: trailing.z - leading.z };
      const chordSquared = Math.max(EPSILON, chord.x * chord.x + chord.z * chord.z);
      return points.map((point, column) => ({
        ...point,
        eta,
        u: clampRange(((point.x - leading.x) * chord.x + (point.z - leading.z) * chord.z) / chordSquared, 0, 1),
        s: column / (columns - 1)
      }));
    });
  }

  /**
   * Builds physical semispan fractions for every generated loft row.
   * @param {WingSectionState['sections']} sections
   * @param {number[]} divisions
   * @returns {number[]}
   */
  static buildRowEtas(sections, divisions) {
    const totalSpan = sections.reduce((sum, section) => sum + section.span, 0);
    if(totalSpan <= 0) {
      return [];
    }
    const etas = [0];
    let cursor = 0;
    sections.forEach((section, sectionIndex) => {
      const count = Math.max(1, Math.round(divisions[sectionIndex] ?? section.sectUTess ?? 1));
      for(let row = 1; row <= count; row += 1) {
        etas.push((cursor + section.span * row / count) / totalSpan);
      }
      cursor += section.span;
    });
    return etas;
  }

  /**
   * Returns all original loft triangles with their span/chord parameters.
   * @param {ParamVertex[][]} grid
   * @returns {ParamVertex[][]}
   */
  static buildSkinTriangles(grid) {

    /** @type {ParamVertex[][]} */
    const triangles = [];
    for(let row = 0; row + 1 < grid.length; row += 1) {
      for(let column = 0; column + 1 < grid[row].length; column += 1) {
        const a = grid[row][column];
        const b = grid[row + 1][column];
        const c = grid[row + 1][column + 1];
        const d = grid[row][column + 1];
        triangles.push([a, b, c], [a, c, d]);
      }
    }
    return triangles;
  }

  /**
   * Finds bracketing row indices and interpolation weight.
   * @param {ParamVertex[][]} grid
   * @param {number} eta
   * @returns {number[]}
   */
  static findRowInterval(grid, eta) {
    if(eta <= grid[0][0].eta + EPSILON) {
      return [0, 0, 0];
    }
    const last = grid.length - 1;
    if(eta >= grid[last][0].eta - EPSILON) {
      return [last, last, 0];
    }
    for(let row = 0; row < last; row += 1) {
      const start = grid[row][0].eta;
      const end = grid[row + 1][0].eta;
      if(eta >= start - EPSILON && eta <= end + EPSILON) {
        return [row, row + 1, (eta - start) / Math.max(EPSILON, end - start)];
      }
    }
    return [last, last, 0];
  }

  /**
   * Interpolates a complete profile row at an arbitrary semispan fraction.
   * @param {ParamVertex[][]} grid
   * @param {number} eta
   * @returns {ParamVertex[]}
   */
  static sampleRow(grid, eta) {
    const [first, second, t] = this.findRowInterval(grid, eta);
    return grid[first].map((vertex, column) => this.interpolateVertex(vertex, grid[second][column], t));
  }

  /**
   * Samples one side of an airfoil row at a requested chord fraction.
   * @param {ParamVertex[]} row
   * @param {number} chordFraction
   * @param {boolean} upper
   * @returns {ParamVertex}
   */
  static sampleSide(row, chordFraction, upper) {
    let leadingIndex = 0;
    row.forEach((vertex, index) => {
      if(vertex.u < row[leadingIndex].u) {
        leadingIndex = index;
      }
    });
    const start = upper ? 0 : leadingIndex;
    const end = upper ? leadingIndex : row.length - 1;
    let nearest = row[start];
    for(let index = start; index < end; index += 1) {
      const a = row[index];
      const b = row[index + 1];
      if((chordFraction - a.u) * (chordFraction - b.u) <= EPSILON) {
        const denominator = b.u - a.u;
        const t = Math.abs(denominator) > EPSILON ? (chordFraction - a.u) / denominator : 0;
        return this.interpolateVertex(a, b, clampRange(t, 0, 1));
      }
      if(Math.abs(a.u - chordFraction) < Math.abs(nearest.u - chordFraction)) {
        nearest = a;
      }
    }
    return { ...nearest, u: chordFraction };
  }

  /**
   * Averages profile points at the given semispan fraction.
   * @param {ParamVertex[][]} grid
   * @param {number} eta
   * @returns {Point}
   */
  static sectionCenter(grid, eta) {
    const row = this.sampleRow(grid, eta);
    const sum = row.reduce((result, point) => ({
      x: result.x + point.x / row.length,
      y: result.y + point.y / row.length,
      z: result.z + point.z / row.length
    }), { x: 0, y: 0, z: 0 });
    return sum;
  }

  /**
   * Local outward span direction, including sweep and dihedral.
   * @param {ParamVertex[][]} grid
   * @param {number} eta
   * @returns {Point}
   */
  static spanDirection(grid, eta) {
    const delta = 1.0e-4;
    const first = this.sectionCenter(grid, clampRange(eta - delta, 0, 1));
    const second = this.sectionCenter(grid, clampRange(eta + delta, 0, 1));
    return this.normalize(this.vectorBetween(first, second));
  }

  /**
   * Local leading-to-trailing chord direction at a semispan fraction.
   * @param {ParamVertex[][]} grid
   * @param {number} eta
   * @returns {Point}
   */
  static chordDirection(grid, eta) {
    const row = this.sampleRow(grid, eta);
    const upperLeading = this.sampleSide(row, 0, true);
    const lowerLeading = this.sampleSide(row, 0, false);
    const upperTrailing = this.sampleSide(row, 1, true);
    const lowerTrailing = this.sampleSide(row, 1, false);
    const leading = {
      x: (upperLeading.x + lowerLeading.x) * 0.5,
      y: (upperLeading.y + lowerLeading.y) * 0.5,
      z: (upperLeading.z + lowerLeading.z) * 0.5
    };
    const trailing = {
      x: (upperTrailing.x + lowerTrailing.x) * 0.5,
      y: (upperTrailing.y + lowerTrailing.y) * 0.5,
      z: (upperTrailing.z + lowerTrailing.z) * 0.5
    };
    return this.normalize(this.vectorBetween(leading, trailing));
  }

  /**
   * Adds a spanwise cut cap using every vertex created by skin clipping.
   * @param {WEBVSP_CONTROL_SURFACE_ACCUMULATOR} mesh
   * @param {number} eta
   * @param {number} hinge
   * @param {Point} targetNormal
   * @returns {void}
   */
  static addSpanCap(mesh, eta, hinge, targetNormal) {
    const edges = mesh.getSurfaceBoundaryEdges((first, second) =>
      Math.abs(first.eta - eta) < 1.0e-6 && Math.abs(second.eta - eta) < 1.0e-6
        && first.u >= hinge - 1.0e-5 && second.u >= hinge - 1.0e-5);
    const chains = this.buildBoundaryChains(edges).map((chain) =>
      chain[0].s <= chain[chain.length - 1].s ? chain : [...chain].reverse());
    const points = chains.sort((first, second) => first[0].s - second[0].s).flat();
    mesh.addSharpCap(points, targetNormal);
  }

  /**
   * Adds the two-sided hinge cut wall using the exact clipped-skin boundary.
   * @param {WEBVSP_CONTROL_SURFACE_ACCUMULATOR} mesh
   * @param {ParamVertex[][]} grid
   * @param {number} start
   * @param {number} end
   * @param {(eta: number) => number} hingeAt
   * @param {number} outwardSign
   * @returns {void}
   */
  static addHingeWall(mesh, grid, start, end, hingeAt, outwardSign) {
    const onHinge = (vertex) => vertex.eta >= start - 1.0e-6 && vertex.eta <= end + 1.0e-6
      && Math.abs(vertex.u - hingeAt(vertex.eta)) < 1.0e-4;
    const chains = this.buildBoundaryChains(mesh.getSurfaceBoundaryEdges((first, second) =>
      onHinge(first) && onHinge(second)));
    const upper = chains.find((chain) => chain.reduce((sum, vertex) => sum + vertex.s, 0) / chain.length < 0.5) ?? [];
    const lower = chains.find((chain) => chain.reduce((sum, vertex) => sum + vertex.s, 0) / chain.length >= 0.5) ?? [];
    if(upper.length && upper[0].eta > upper[upper.length - 1].eta) upper.reverse();
    if(lower.length && lower[0].eta < lower[lower.length - 1].eta) lower.reverse();
    const chord = this.chordDirection(grid, (start + end) * 0.5);
    mesh.addSharpCap([...upper, ...lower], {
      x: chord.x * outwardSign,
      y: chord.y * outwardSign,
      z: chord.z * outwardSign
    });
  }

  /**
   * Interpolates local chord in model units at a semispan fraction.
   * @param {WingSectionState['sections']} sections
   * @param {number} eta
   * @returns {number}
   */
  static chordAt(sections, eta) {
    const totalSpan = sections.reduce((sum, section) => sum + section.span, 0);
    const target = eta * totalSpan;
    let cursor = 0;
    for(const section of sections) {
      if(target <= cursor + section.span + EPSILON) {
        const t = clampRange((target - cursor) / Math.max(EPSILON, section.span), 0, 1);
        return section.rootChord + (section.tipChord - section.rootChord) * t;
      }
      cursor += section.span;
    }
    return sections[sections.length - 1]?.tipChord ?? 1;
  }

  /**
   * Builds the effective part and cavity bounds for one saved surface.
   * @param {WingControlSurface} surface
   * @param {WingSectionState['sections']} sections
   * @param {number} totalSpan
   * @returns {object}
   */
  static buildBounds(surface, sections, totalSpan) {
    const gap = surface.gapEnabled ? surface.gap : 0;
    const halfSpanGap = Math.min(gap / Math.max(EPSILON, totalSpan) * 0.5,
      (surface.spanEnd - surface.spanStart) * 0.49);
    const partStart = surface.spanStart + halfSpanGap;
    const partEnd = surface.spanEnd - halfSpanGap;
    const holeStart = clampRange(surface.spanStart - halfSpanGap, 0, 1);
    const holeEnd = clampRange(surface.spanEnd + halfSpanGap, 0, 1);
    const sourceHingeAt = (eta) => {
      const t = (eta - surface.spanStart) / Math.max(EPSILON, surface.spanEnd - surface.spanStart);
      const controlChord = surface.rootChordFraction
        + (surface.tipChordFraction - surface.rootChordFraction) * t;
      return 1 - controlChord;
    };
    const startGap = Math.min(gap / Math.max(EPSILON, this.chordAt(sections, surface.spanStart)) * 0.5,
      surface.rootChordFraction * 0.49);
    const endGap = Math.min(gap / Math.max(EPSILON, this.chordAt(sections, surface.spanEnd)) * 0.5,
      surface.tipChordFraction * 0.49);
    const chordGapAt = (eta) => {
      const t = (eta - surface.spanStart) / Math.max(EPSILON, surface.spanEnd - surface.spanStart);
      return startGap + (endGap - startGap) * t;
    };
    return {
      surface,
      partStart,
      partEnd,
      holeStart,
      holeEnd,
      partHingeAt: (eta) => clampRange(sourceHingeAt(eta) + chordGapAt(eta), 0, 0.9999),
      holeHingeAt: (eta) => clampRange(sourceHingeAt(eta) - chordGapAt(eta), 0, 0.9999)
    };
  }

  /**
   * Returns the three linear constraints for a trailing-edge region.
   * @param {number} start
   * @param {number} end
   * @param {(eta: number) => number} hingeAt
   * @returns {Array<(vertex: ParamVertex) => number>}
   */
  static regionConstraints(start, end, hingeAt) {
    return [
      (vertex) => vertex.eta - start,
      (vertex) => end - vertex.eta,
      (vertex) => vertex.u - hingeAt(vertex.eta)
    ];
  }

  /**
   * Rotates all vertices around the straight three-dimensional hinge axis.
   * @param {MeshData} mesh
   * @param {ParamVertex[][]} grid
   * @param {number} start
   * @param {number} end
   * @param {(eta: number) => number} hingeAt
   * @param {number} degrees
   * @returns {void}
   */
  static deflectMesh(mesh, grid, start, end, hingeAt, degrees) {
    if(Math.abs(degrees) < EPSILON || mesh.positions.length === 0) {
      return;
    }
    const hingeCenter = (eta) => {
      const row = this.sampleRow(grid, eta);
      const hinge = hingeAt(eta);
      const upper = this.sampleSide(row, hinge, true);
      const lower = this.sampleSide(row, hinge, false);
      return {
        x: (upper.x + lower.x) * 0.5,
        y: (upper.y + lower.y) * 0.5,
        z: (upper.z + lower.z) * 0.5
      };
    };
    const origin = hingeCenter(start);
    const axis = this.normalize(this.vectorBetween(origin, hingeCenter(end)));
    const angle = degrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    for(let index = 0; index < mesh.positions.length; index += 3) {
      const relative = {
        x: mesh.positions[index] - origin.x,
        y: mesh.positions[index + 1] - origin.y,
        z: mesh.positions[index + 2] - origin.z
      };
      const axisCross = this.cross(axis, relative);
      const axisDot = this.dot(axis, relative);
      mesh.positions[index] = origin.x + relative.x * cosine + axisCross.x * sine
        + axis.x * axisDot * (1 - cosine);
      mesh.positions[index + 1] = origin.y + relative.y * cosine + axisCross.y * sine
        + axis.y * axisDot * (1 - cosine);
      mesh.positions[index + 2] = origin.z + relative.z * cosine + axisCross.z * sine
        + axis.z * axisDot * (1 - cosine);
    }
  }

  /**
   * Cuts enabled control surfaces from a regular wing loft and closes every new cut face.
   * The remaining wing and each movable surface are returned as independent indexed meshes.
   * @param {{ loftPositions: Float32Array; sectionState: WingSectionState; controlState: WingControlSurfaceState; solid: boolean }} input
   * @returns {{ main: MeshData; parts: Array<{ id: string; label: string; mesh: MeshData }> }}
   */
  static partition({
    loftPositions,
    sectionState,
    controlState,
    solid
  }) {
    const sections = sectionState.sections;
    const divisions = sections.map((section) => Math.max(1, Math.round(section.sectUTess)));
    const rowEtas = this.buildRowEtas(sections, divisions);
    const grid = rowEtas.length ? this.buildGrid(loftPositions, rowEtas) : [];
    if(grid.length < 2) {
      return { main: { positions: new Float32Array(), indices: new Uint32Array() }, parts: [] };
    }
    const totalSpan = sections.reduce((sum, section) => sum + section.span, 0);
    const bounds = controlState.surfaces.filter((surface) => surface.enabled)
      .map((surface) => this.buildBounds(surface, sections, totalSpan));
    const triangles = this.buildSkinTriangles(grid);
    const mainMesh = new WEBVSP_CONTROL_SURFACE_ACCUMULATOR();

    triangles.forEach((triangle) => {
      let fragments = [triangle];
      bounds.forEach((bound) => {
        const constraints = this.regionConstraints(bound.holeStart, bound.holeEnd, bound.holeHingeAt);
        fragments = fragments.flatMap((fragment) => this.subtractConvex(fragment, constraints));
      });
      fragments.forEach((fragment) => mainMesh.addSurfacePolygon(fragment));
    });

    bounds.forEach((bound) => {
      if(bound.holeStart > EPSILON) {
        this.addSpanCap(mainMesh, bound.holeStart, bound.holeHingeAt(bound.holeStart),
          this.spanDirection(grid, bound.holeStart));
      }
      if(bound.holeEnd < 1 - EPSILON) {
        const direction = this.spanDirection(grid, bound.holeEnd);
        this.addSpanCap(mainMesh, bound.holeEnd, bound.holeHingeAt(bound.holeEnd),
          { x: -direction.x, y: -direction.y, z: -direction.z });
      }
      this.addHingeWall(mainMesh, grid, bound.holeStart, bound.holeEnd, bound.holeHingeAt, 1);
    });

    if(solid) {
      for(const [eta, sign] of [[0, -1], [1, 1]]) {
        const direction = this.spanDirection(grid, eta);
        const polygon = this.buildBoundaryChains(mainMesh.getSurfaceBoundaryEdges((first, second) =>
          Math.abs(first.eta - eta) < 1.0e-6 && Math.abs(second.eta - eta) < 1.0e-6))
          .map((chain) => chain[0].s <= chain[chain.length - 1].s ? chain : [...chain].reverse())
          .sort((first, second) => first[0].s - second[0].s).flat();
        mainMesh.addSharpCap(polygon,
          { x: direction.x * sign, y: direction.y * sign, z: direction.z * sign });
      }
    }

    const parts = bounds.map((bound) => {
      const partMesh = new WEBVSP_CONTROL_SURFACE_ACCUMULATOR();
      const constraints = this.regionConstraints(bound.partStart, bound.partEnd, bound.partHingeAt);
      triangles.forEach((triangle) => {
        const clipped = this.clipConvex(triangle, constraints);
        if(clipped.length >= 3) {
          partMesh.addSurfacePolygon(clipped);
        }
      });
      const startDirection = this.spanDirection(grid, bound.partStart);
      const endDirection = this.spanDirection(grid, bound.partEnd);
      this.addSpanCap(partMesh, bound.partStart, bound.partHingeAt(bound.partStart),
        { x: -startDirection.x, y: -startDirection.y, z: -startDirection.z });
      this.addSpanCap(partMesh, bound.partEnd, bound.partHingeAt(bound.partEnd), endDirection);
      this.addHingeWall(partMesh, grid, bound.partStart, bound.partEnd, bound.partHingeAt, -1);
      const mesh = partMesh.toMeshData();
      this.deflectMesh(mesh, grid, bound.partStart, bound.partEnd, bound.partHingeAt, bound.surface.deflection);
      return { id: bound.surface.id, label: bound.surface.name, mesh };
    });

    return { main: mainMesh.toMeshData(), parts };
  }
}
