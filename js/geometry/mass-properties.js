/**
 * @file Physical-property integration for indexed triangle meshes.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

/**
 * @typedef {object} PhysicalComponent
 * @property {string} id Project tree identifier.
 * @property {string} type Geometry type, including external for standalone loads.
 * @property {string} [label] Component name in user-facing reports.
 * @property {import('../types.js').WvspGeometryData} [entry] Geometry and local construction parameters.
 * @property {import('../types.js').MassProps} [massProps] Optional override of entry.massProps.
 * @property {Array<{geometry: THREE.BufferGeometry, matrix: THREE.Matrix4}>} meshes Base mesh followed by parts and symmetry copies.
 */

/**
 * @typedef {object} MassAnalysisOptions
 * @property {import('../types.js').MassSettings} [project] Declared units and optional preset.
 * @property {number} [scale] Positive output lengths per model length. Defaults to one.
 * @property {number | null} [targetMass] Positive total mass for uniform closed-solid calibration.
 * @property {string[] | null} [componentIds] Selected tree IDs. Omit for the complete scope.
 * @property {boolean} [includeHidden] Include hidden components. Defaults to false.
 */

/**
 * @typedef {object} SkinIntegration
 * @property {number} start Local thickness at the minimum coordinate.
 * @property {number} end Local thickness at the maximum coordinate.
 * @property {number} axis Local taper coordinate index, or -1 for uniform thickness.
 * @property {number} [minimum] Lower extent of the reference geometry in model lengths.
 * @property {number} [maximum] Upper extent of the reference geometry in model lengths.
 * @property {boolean} areal Use area as the mass weight even for a tapered layer.
 * @property {number} offset Signed offset as a fraction of local gauge, zero or ±0.5.
 */

/**
 * Integrates volume and finite shell moments locally and combines transformed
 * centroidal tensors in a common system of model axes and output units.
 */
export class WEBVSP_MASS_PROPERTIES {

  /**
   * Initializes volume, area and moment accumulators at zero.
   * @returns {object}
   */
  static emptyRaw() {
    return {
      origin: [0, 0, 0],
      volume: 0,
      area: 0,
      materialVolume: 0,
      enclosedVolume: 0,
      shellMeasure: 0,
      orientationErrors: 0,
      volumeFirst: [0, 0, 0],
      areaFirst: [0, 0, 0],
      volumeSecond: { xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 },
      areaSecond: { xx: 0, yy: 0, zz: 0, xy: 0, xz: 0, yz: 0 },
      boundsMin: [Infinity, Infinity, Infinity],
      boundsMax: [-Infinity, -Infinity, -Infinity],
      vertices: 0,
      triangles: 0,
      boundaryEdges: 0,
      nonManifoldEdges: 0
    };
  }

  /**
   * Adds second moments component by component to the target accumulator.
   * @param {object} target
   * @param {object} source
   * @returns {void}
   */
  static addSecond(target, source) {
    for(const key of ['xx', 'yy', 'zz', 'xy', 'xz', 'yz']) {
      target[key] += source[key];
    }
  }

  /**
   * Totals and bounds only. Each instance integrates moments about its own origin.
   * @param {object[]} parts
   * @returns {object}
   */
  static mergeRaw(parts) {
    const result = emptyRaw();
    for(const part of parts) {
      result.volume += part.volume;
      result.area += part.area;
      result.materialVolume += part.materialVolume;
      result.enclosedVolume += part.enclosedVolume;
      result.orientationErrors += part.orientationErrors;
      for(let axis = 0; axis < 3; axis += 1) {
        result.boundsMin[axis] = Math.min(result.boundsMin[axis], part.boundsMin[axis]);
        result.boundsMax[axis] = Math.max(result.boundsMax[axis], part.boundsMax[axis]);
      }
      result.vertices += part.vertices;
      result.triangles += part.triangles;
      result.boundaryEdges += part.boundaryEdges;
      result.nonManifoldEdges += part.nonManifoldEdges;
    }
    return result;
  }

  /**
   * Integrates coordinate products over a triangle or its tetrahedron with the origin.
   * @param {number[]} a
   * @param {number[]} b
   * @param {number[]} c
   * @param {number} measure
   * @param {number} simplexDimension
   * @returns {object}
   */
  static triangleSecond(a, b, c, measure, simplexDimension) {
    const diagonalFactor = measure * 2 / ((simplexDimension + 1) * (simplexDimension + 2));
    const crossFactor = measure / ((simplexDimension + 1) * (simplexDimension + 2));
    const square = (axis) => diagonalFactor * (a[axis] ** 2 + b[axis] ** 2 + c[axis] ** 2)
      + 2 * crossFactor * (a[axis] * b[axis] + a[axis] * c[axis] + b[axis] * c[axis]);
    const mixed = (left, right) => diagonalFactor
      * (a[left] * a[right] + b[left] * b[right] + c[left] * c[right])
      + crossFactor * (
        a[left] * b[right] + b[left] * a[right]
        + a[left] * c[right] + c[left] * a[right]
        + b[left] * c[right] + c[left] * b[right]
      );
    return {
      xx: square(0), yy: square(1), zz: square(2),
      xy: mixed(0, 1), xz: mixed(0, 2), yz: mixed(1, 2)
    };
  }

  /**
   * Reuses local moments across rigid motion, reflected copies, density edits
   * and output unit changes. Rebuilding a part replaces its BufferGeometry.
   * @type {WeakMap<THREE.BufferGeometry, object>}
   */
  static integrals = new WeakMap();

  /**
   * Measures the space inside a station wall's exterior, including the bore.
   * The end fans close only the envelope. They never contribute wall mass.
   * @param {THREE.BufferAttribute} position Original rows before shading splits.
   * @param {{rows:number, columns:number, interleaved:boolean}} layout Rockets alternate outer and inner rings.
   * @param {THREE.Vector3} origin Nearby reference for the signed tetrahedra.
   * @returns {number} Exterior volume in cubic local lengths.
   */
  static outerVolume(position, layout, origin) {
    const { rows, columns, interleaved } = layout;
    const stride = columns * (interleaved ? 2 : 1);
    const last = (rows - 1) * stride;
    if(!Number.isInteger(columns) || last + columns > position.count) return 0;
    let signed = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const triangle = (i, j, k) => {
      a.fromBufferAttribute(position, i).sub(origin);
      b.fromBufferAttribute(position, j).sub(origin);
      c.fromBufferAttribute(position, k).sub(origin);
      signed += a.dot(b.cross(c));
    };
    for(let j = 0; j + 1 < columns; j += 1) {
      triangle(0, j, j + 1);
      triangle(last, last + j + 1, last + j);
      for(let i = j; i < last; i += stride) {
        const next = i + stride;
        if(interleaved) {
          triangle(i, next, i + 1);
          triangle(i + 1, next, next + 1);
        } else {
          triangle(i, next, next + 1);
          triangle(i, next + 1, i + 1);
        }
      }
    }
    return Math.abs(signed) / 6;
  }

  /**
   * Integrates the physical index range. Weld split shading vertices before
   * checking oriented edge pairs. Degenerate pole and seam triples are empty.
   * @param {THREE.BufferGeometry} geometry Local triangles.
   * @param {SkinIntegration|null} [skin] Local gauge, reference, taper and weighting.
   * @returns {object} Local moments about a nearby origin and topology diagnostics.
   */
  static integrateMesh(geometry, skin = null) {
    const cache = WEBVSP_MASS_PROPERTIES.integrals;
    const saved = cache.get(geometry) ?? {};
    const key = JSON.stringify(skin);
    const slot = skin ? 'skin' : 'body';
    if(saved[slot]?.key === key) {
      return saved[slot].raw;
    }
    const raw = emptyRaw();
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = (skin && geometry.userData.skinIndexCount != null)
      ? geometry.userData.skinIndexCount : geometry.userData.physicalIndexCount ?? index?.count ?? position?.count;
    if(!position || count < 3) {
      return raw;
    }
    const points = [];
    const bounds = new THREE.Box3();
    for(let i = 0; i < count; i += 1) {
      const id = index ? index.getX(i) : i;
      if(!points[id]) {
        const point = new THREE.Vector3().fromBufferAttribute(position, id);
        points[id] = point;
        bounds.expandByPoint(point);
        raw.vertices += 1;
      }
    }
    const origin = bounds.getCenter(new THREE.Vector3());
    raw.boundsMin = bounds.min.toArray();
    raw.boundsMax = bounds.max.toArray();
    raw.origin = origin.toArray();
    const tolerance = bounds.getSize(new THREE.Vector3()).length() * 1e-8 || 1;
    const welded = new Map();
    const ids = points.map((point) => {
      point.sub(origin);
      const name = point.toArray().map((v) => Math.round(v / tolerance)).join(',');
      if(!welded.has(name)) {
        welded.set(name, welded.size);
      }
      return welded.get(name);
    });
    const edges = new Map();
    const parents = [];
    const volumes = [];
    const root = (id) => {
      while(parents[id] !== id) {
        parents[id] = parents[parents[id]];
        id = parents[id];
      }
      return id;
    };
    const edge = (a, b, face) => {
      const hash = Math.min(a, b) * welded.size + Math.max(a, b);
      const existing = edges.get(hash);
      if(!existing) {
        edges.set(hash, { first: a, face, count: 1 });
      } else {
        parents[root(face)] = root(existing.face);
        existing.count += 1;
        if(a === existing.first) {
          raw.orientationErrors += 1;
        }
      }
    };
    let largestArea = 0;
    const normal = new THREE.Vector3();
    const side = new THREE.Vector3();
    const axis = skin?.axis;
    const rest = geometry.userData.restPositions;
    const span = axis >= 0 ? skin.maximum - skin.minimum : 0;
    for(let base = 0; base + 2 < count; base += 3) {
      const i = index ? index.getX(base) : base;
      const j = index ? index.getX(base + 1) : base + 1;
      const k = index ? index.getX(base + 2) : base + 2;
      if(ids[i] === ids[j] || ids[j] === ids[k] || ids[k] === ids[i]) {
        continue;
      }
      const a = points[i];
      const b = points[j];
      const c = points[k];
      normal.subVectors(b, a).cross(side.subVectors(c, a));
      const area = normal.length() / 2;
      if(!area) {
        continue;
      }
      const face = raw.triangles++;
      parents.push(face);
      edge(ids[i], ids[j], face);
      edge(ids[j], ids[k], face);
      edge(ids[k], ids[i], face);
      const signed = a.dot(normal) / 6;
      volumes.push(signed);
      raw.area += area;
      raw.volume += signed;
      const va = a.toArray();
      const vb = b.toArray();
      const vc = c.toArray();
      if(!skin) {
        for(let d = 0; d < 3; d += 1) {
          raw.volumeFirst[d] += signed * (va[d] + vb[d] + vc[d]) / 4;
        }
        addSecond(raw.volumeSecond, triangleSecond(va, vb, vc, signed, 3));
        continue;
      }
      const n = normal.multiplyScalar(0.5 / area).toArray();
      if(skin.offset && area > largestArea) {
        largestArea = area;
        raw.normal = n;
        raw.sample = va.map((v, d) => (v + vb[d] + vc[d]) / 3 + raw.origin[d]);
      }
      // Four barycentric samples integrate cubic polynomials exactly, including
      // the t³ term for linear taper. The thickness variance only acts along n.
      for(const [u, v, w, weight] of shellRule) {
        const p = va.map((value, d) => u * value + v * vb[d] + w * vc[d]);
        let fraction = 0;
        if(span > 0) {
          const at = rest ? u * rest[3 * i + axis] + v * rest[3 * j + axis] + w * rest[3 * k + axis]
            : raw.origin[axis] + p[axis];
          fraction = Math.max(0, Math.min(1, (at - skin.minimum) / span));
        }
        const t = skin.start + fraction * (skin.end - skin.start);
        const da = area * weight;
        const measure = skin.areal ? da : da * t;
        raw.materialVolume += da * t;
        raw.shellMeasure += measure;
        for(let d = 0; d < 3; d += 1) {
          p[d] += skin.offset * t * n[d];
          raw.areaFirst[d] += measure * p[d];
        }
        for(const [name, l, r] of entries) {
          raw.areaSecond[name] += measure * (p[l] * p[r] + t * t * n[l] * n[r] / 12);
        }
      }
    }
    const regions = new Map();
    volumes.forEach((volume, i) => {
      const id = root(i);
      const region = regions.get(id) ?? { volume: 0, open: false };
      region.volume += volume;
      regions.set(id, region);
    });
    for(const item of edges.values()) {
      if(item.count === 1) {
        raw.boundaryEdges += 1;
        regions.get(root(item.face)).open = true;
      } else if(item.count !== 2) {
        raw.nonManifoldEdges += 1;
      }
    }
    raw.regions = regions.size;
    raw.mixed = [...regions.values()].some((region) => region.open !== (raw.boundaryEdges > 0)
      || (!region.open && region.volume * raw.volume < 0));
    raw.winding = raw.volume < 0 ? -1 : 1;
    if(raw.boundaryEdges || raw.nonManifoldEdges || raw.orientationErrors) {
      raw.volume = 0;
    } else if(raw.volume < 0) {
      raw.volume *= -1;
      raw.volumeFirst = raw.volumeFirst.map((value) => -value);
      for(const name of Object.keys(raw.volumeSecond)) {
        raw.volumeSecond[name] *= -1;
      }
    }
    raw.enclosedVolume = geometry.userData.wallLayout
      ? WEBVSP_MASS_PROPERTIES.outerVolume(position, geometry.userData.wallLayout, origin)
      : skin ? saved.body.raw.volume : raw.volume;
    if(!skin) {
      raw.materialVolume = raw.volume;
    } else if(skin.areal) {
      raw.shellMeasure = raw.area;
    }
    saved[slot] = { key, raw };
    cache.set(geometry, saved);
    return raw;
  }

  /**
   * Rotates or reflects a local centroidal tensor using the orthogonal part
   * of a uniform transform. Length conversions also scale moments by s².
   * @param {number[][]} tensor Local inertia in model units.
   * @param {THREE.Matrix4} matrix Component-to-world transform.
   * @param {number} scale Output lengths per model length.
   * @returns {number[][]} Tensor in model axes and output units.
   */
  static transformTensor(tensor, matrix, scale) {
    const linear = new THREE.Matrix3().setFromMatrix4(matrix);
    const m = new THREE.Matrix3().set(...tensor.flat());
    const result = m.premultiply(linear).multiply(linear.transpose()).multiplyScalar(scale ** 2);
    return [0, 1, 2].map((i) => result.elements.slice(3 * i, 3 * i + 3));
  }

  /**
   * Maps local moments to an instance without integrating in world coordinates.
   * @param {object} part Local integral, transform and uniform length factor.
   * @param {number} density Mass per output area or material volume.
   * @param {string} mode Construction mode.
   * @param {number} scale Output lengths per model length.
   * @returns {object} Transformed mass state.
   */
  static instanceState(part, density, mode, scale) {
    const { raw, matrix, factor, areal } = part;
    const state = makeMassState(raw, density * factor ** (areal ? 2 : 3), mode);
    state.density = density;
    state.center = new THREE.Vector3(...state.center).applyMatrix4(matrix).multiplyScalar(scale).toArray();
    state.inertiaCenter = transformTensor(state.inertiaCenter, matrix, scale);
    const box = new THREE.Box3(new THREE.Vector3(...raw.boundsMin), new THREE.Vector3(...raw.boundsMax));
    box.applyMatrix4(matrix);
    state.raw = { ...raw, area: raw.area * factor ** 2, volume: raw.volume * factor ** 3,
      enclosedVolume: raw.enclosedVolume * factor ** 3,
      materialVolume: raw.materialVolume * factor ** 3,
      boundsMin: box.min.multiplyScalar(scale).toArray(), boundsMax: box.max.multiplyScalar(scale).toArray() };
    return state;
  }

  /**
   * Converts second moments into a mass inertia tensor at the supplied density.
   * @param {{xx:number, yy:number, zz:number, xy:number, xz:number, yz:number}} second
   * @param {number} density
   * @returns {number[][]}
   */
  static tensorFromSecond(second, density) {
    return [
      [density * (second.yy + second.zz), -density * second.xy, -density * second.xz],
      [-density * second.xy, density * (second.xx + second.zz), -density * second.yz],
      [-density * second.xz, -density * second.yz, density * (second.xx + second.yy)]
    ];
  }

  /**
   * Accumulates the entries of one inertia tensor into another.
   * @param {object} target
   * @param {object} source
   * @returns {void}
   */
  static addTensor(target, source) {
    for(let row = 0; row < 3; row += 1) {
      for(let column = 0; column < 3; column += 1) {
        target[row][column] += source[row][column];
      }
    }
  }

  /**
   * Applies the parallel axis theorem. A positive correction translates to
   * the centroid and a negative correction translates away from it.
   * @param {number[][]} origin Inertia tensor at the starting point.
   * @param {number} mass Signed mass for this correction.
   * @param {number[]} offset Displacement between reference points in output units.
   * @returns {number[][]}
   */
  static shiftTensor(origin, mass, offset) {
    const [x, y, z] = offset;
    return [
      [origin[0][0] - mass * (y * y + z * z), origin[0][1] + mass * x * y, origin[0][2] + mass * x * z],
      [origin[1][0] + mass * x * y, origin[1][1] - mass * (x * x + z * z), origin[1][2] + mass * y * z],
      [origin[2][0] + mass * x * z, origin[2][1] + mass * y * z, origin[2][2] - mass * (x * x + y * y)]
    ];
  }

  /**
   * Jacobi diagonalization for a real symmetric 3x3 tensor.
   * @param {number[][]} tensor
   * @returns {object[]}
   */
  static principalSystem(tensor) {
    const matrix = tensor.map((row) => [...row]);
    const vectors = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for(let iteration = 0; iteration < 32; iteration += 1) {
      let p = 0;
      let q = 1;
      for(const [left, right] of [[0, 2], [1, 2]]) {
        if(Math.abs(matrix[left][right]) > Math.abs(matrix[p][q])) {
          [p, q] = [left, right];
        }
      }
      if(Math.abs(matrix[p][q]) <= 1.0e-14 * Math.max(...matrix.map((row) => Math.max(...row.map(Math.abs))))) {
        break;
      }
      const angle = 0.5 * Math.atan2(2 * matrix[p][q], matrix[q][q] - matrix[p][p]);
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      const app = matrix[p][p];
      const aqq = matrix[q][q];
      const apq = matrix[p][q];
      for(let k = 0; k < 3; k += 1) {
        if(k !== p && k !== q) {
          const akp = matrix[k][p];
          const akq = matrix[k][q];
          matrix[k][p] = matrix[p][k] = cosine * akp - sine * akq;
          matrix[k][q] = matrix[q][k] = sine * akp + cosine * akq;
        }
        const vkp = vectors[k][p];
        const vkq = vectors[k][q];
        vectors[k][p] = cosine * vkp - sine * vkq;
        vectors[k][q] = sine * vkp + cosine * vkq;
      }
      matrix[p][p] = cosine * cosine * app - 2 * sine * cosine * apq + sine * sine * aqq;
      matrix[q][q] = sine * sine * app + 2 * sine * cosine * apq + cosine * cosine * aqq;
      matrix[p][q] = matrix[q][p] = 0;
    }
    return [0, 1, 2]
      .map((index) => ({ value: matrix[index][index], axis: vectors.map((row) => row[index]) }))
      .sort((a, b) => a.value - b.value);
  }

  /**
   * Converts integrated geometry into mass properties for a solid or thin shell.
   * @param {object} raw
   * @param {number} density
   * @param {string} [mode='solid']
   * @returns {object}
   */
  static makeMassState(raw, density, mode = 'solid') {
    const measure = mode === 'shell' ? raw.shellMeasure : raw.volume;
    const first = mode === 'shell' ? raw.areaFirst : raw.volumeFirst;
    const second = mode === 'shell' ? raw.areaSecond : raw.volumeSecond;
    const mass = density * measure;
    const localCenter = measure > 0 ? first.map((value) => value / measure) : [0, 0, 0];
    const center = measure > 0 ? localCenter.map((value, axis) => value + raw.origin[axis]) : [0, 0, 0];
    const inertiaCenter = shiftTensor(tensorFromSecond(second, density), mass, localCenter);
    return { raw, density, mode, mass, center, inertiaCenter };
  }

  /**
   * Combine centroidal tensors using only the distance between centers.
   * @param {object[]} states
   * @param {string} [mode='assembly']
   * @param {number} [density=null]
   * @returns {object}
   */
  static combineStates(states, mode = 'assembly', density = null) {
    const raw = mergeRaw(states.map((state) => state.raw));
    const mass = states.reduce((sum, state) => sum + state.mass, 0);
    const center = [0, 0, 0];
    // A component retains its geometric centroid even at zero density.
    const weight = (state) => mass > 0 || mode === 'assembly' ? state.mass : mode === 'shell' ? state.raw.area : state.raw.volume;
    const totalWeight = weight({ mass, raw });
    for(const state of states) {
      const fraction = totalWeight > 0 ? weight(state) / totalWeight : 0;
      for(let axis = 0; axis < 3; axis += 1) {
        center[axis] += fraction * state.center[axis];
      }
    }
    const inertiaCenter = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for(const state of states) {
      const offset = state.center.map((value, axis) => value - center[axis]);
      addTensor(inertiaCenter, shiftTensor(state.inertiaCenter, -state.mass, offset));
    }
    return { raw, density: density ?? (raw.materialVolume > 0 ? mass / raw.materialVolume : 0), mode, mass, center, inertiaCenter };
  }

  /**
   * Serializes the accumulated mass properties for project and automation reports.
   * @param {object} state
   * @returns {object}
   */
  static publicState(state) {
    const { raw, mass, center, inertiaCenter } = state;
    const principal = principalSystem(inertiaCenter);
    const finiteBounds = raw.boundsMin.every(Number.isFinite) && raw.boundsMax.every(Number.isFinite);
    const minimum = finiteBounds ? raw.boundsMin : [0, 0, 0];
    const maximum = finiteBounds ? raw.boundsMax : [0, 0, 0];
    return {
      mass,
      volume: raw.volume,
      materialVolume: raw.materialVolume,
      enclosedVolume: raw.enclosedVolume,
      radiiOfGyration: mass > 0 ? inertiaCenter.map((row, i) => Math.sqrt(Math.max(0, row[i] / mass))) : null,
      surfaceArea: raw.area,
      density: state.mode === 'shell' ? null : state.density,
      surfaceDensity: state.mode === 'shell' && raw.area ? mass / raw.area : null,
      centerOfMass: mass > 0 ? center : null,
      bounds: { minimum, maximum, size: maximum.map((value, axis) => value - minimum[axis]) },
      inertiaAtCenterOfMass: {
        ixx: inertiaCenter[0][0], iyy: inertiaCenter[1][1], izz: inertiaCenter[2][2],
        ixy: inertiaCenter[0][1], ixz: inertiaCenter[0][2], iyz: inertiaCenter[1][2]
      },
      inertiaTensorAtCenterOfMass: inertiaCenter,
      principalMoments: principal.map(({ value }) => value),
      principalAxes: principal.map(({ axis }) => axis),
      mesh: {
        vertices: raw.vertices,
        triangles: raw.triangles,
        watertight: raw.boundaryEdges === 0 && raw.nonManifoldEdges === 0 && !raw.orientationErrors && raw.volume > 0,
        boundaryEdges: raw.boundaryEdges,
        orientationErrors: raw.orientationErrors,
        nonManifoldEdges: raw.nonManifoldEdges
      }
    };
  }

  /**
   * Converts an explicitly configured SI density to project mass per cubic
   * length. Until both units are declared the preset uses model units.
   * @param {import('../types.js').MassSettings} project Project settings.
   * @returns {number} Density in model units.
   */
  static presetDensity(project) {
    const conversion = metres[project.lengthUnit] && kg[project.massUnit]
      ? metres[project.lengthUnit] ** 3 / kg[project.massUnit] : 1;
    return (project.density ?? 0) * conversion;
  }

  /**
   * Selects a physical model, retaining explicit walls and keeping actuator
   * disks out of blade measurements. Empty or ambiguous shapes remain partial.
   * @param {PhysicalComponent} item Component metadata and physical mesh instances.
   * @param {import('../types.js').MassSettings} project Project units and optional preset.
   * @param {number} scale Output lengths per model length.
   * @returns {object} Resolved inputs, measures and actionable issue codes.
   */
  static prepare(item, project, scale) {
    const { entry = {}, meshes, type } = item;
    const props = item.massProps ?? entry.massProps ?? {};
    const wall = entry.fuselage?.design?.surfaceType === 'thin' || type === 'rocket-body';
    const stations = type === 'rocket-body' ? entry.rocketBody?.profile?.stations : entry.fuselage?.xsecs?.sections;
    const gauges = wall ? stations?.map((s) => s.wallThickness ?? s.thickness ?? 0) ?? [] : [];
    const body = meshes.map(({ geometry }) => integrateMesh(geometry));
    const open = body.some((raw) => raw.boundaryEdges);
    const issues = new Set();
    const requested = props.construction ?? (props.shell ? 'shell' : 'auto');
    const recommended = type === 'prop' && entry.prop?.design?.propMode === 'disk' ? 'excluded'
      : ['plane', 'disk', 'prop'].includes(type) || (type === 'wing' && !entry.wing?.plan?.solid)
        || entry.fuselage?.design?.surfaceType === 'open' || (open && ['external', 'bor'].includes(type))
        ? 'shell' : 'solid';
    let mode = requested === 'auto' ? recommended : requested;
    const distributed = mode !== 'excluded' && mode !== 'specified';
    if(distributed && wall) {
      mode = 'solid';
      if(!gauges.some((value) => value > 0)) {
        issues.add('wall');
      }
    }
    const shell = mode === 'shell';
    const preset = shell && props.usePreset;
    const start = (preset ? project.shellThickness : props.shellThickness) || 0;
    const axis = ['x', 'y', 'z'].indexOf(props.taperAxis);
    const end = axis < 0 ? start : props.endThickness ?? 0;
    const reference = props.shellReference ?? 'mid';
    const offset = (reference === 'outer' ? -0.5 : reference === 'inner' ? 0.5 : 0) * (props.flipNormal ? -1 : 1);
    const anthro = entry.human?.anthropometric;
    const human = requested === 'auto' && anthro?.autoDensity && props.massSource !== 'assigned';
    const source = human ? 'assigned' : props.massSource ?? (props.shell ? 'area' : 'density');
    const areal = source === 'area';
    const assigned = human ? anthro.mass * kg[anthro.massUnit] / (kg[project.massUnit] || 1) : props.assignedMass;
    const density = preset ? WEBVSP_MASS_PROPERTIES.presetDensity(project) : props.density ?? 0;
    if(distributed && areal && !shell) {
      issues.add('source');
    }
    if(distributed && source === 'assigned' && !(assigned > 0)) {
      issues.add('assigned');
    }
    if(preset && source === 'density' && !density) {
      issues.add('density');
    }
    const thicknesses = [];
    const minimum = body[0]?.boundsMin[axis];
    const maximum = body[0]?.boundsMax[axis];
    if(shell && axis >= 0 && !(maximum > minimum)) {
      issues.add('taper');
    }
    const parts = meshes.map(({ geometry, matrix }, i) => {
      const factor = new THREE.Vector3().setFromMatrixColumn(matrix, 0).length() * scale;
      const id = geometry.userData.surfaceId;
      const override = id && entry.wing?.controlSurfaces?.surfaces.find((s) => s.id === id)?.shellThickness;
      const skin = { start: override || start, end: override || end, axis, minimum, maximum, areal,
        offset: offset * (body[i].volume ? body[i].winding : 1) };
      let raw = distributed ? body[i] : emptyRaw();
      if(shell) {
        // Unassigned skins are common during loft editing. Reuse the topology
        // and area of the same faces without integrating empty prisms.
        const sameFaces = geometry.userData.skinIndexCount == null || geometry.userData.skinIndexCount === geometry.index?.count;
        raw = !skin.start && !skin.end && !areal && !offset && sameFaces
          ? { ...raw, materialVolume: 0 } : integrateMesh(geometry, skin);
      }
      if(shell) {
        thicknesses.push(skin.start * factor, skin.end * factor);
        if(!(skin.start > 0)) {
          issues.add('thickness');
        }
        if(offset && (raw.nonManifoldEdges || raw.orientationErrors)) {
          issues.add('normals');
        }
      } else if(distributed && !raw.volume) {
        issues.add('closure');
      }
      if(distributed && (!raw.triangles || (type === 'external' && requested === 'auto'
        && (raw.mixed || raw.nonManifoldEdges || raw.orientationErrors || raw.regions > 1)))) {
        issues.add('review');
      }
      if(wall && distributed) {
        thicknesses.push(...gauges.map((gauge) => gauge * factor));
      }
      if(issues.has('wall')) {
        return { raw: { ...raw, materialVolume: 0 }, matrix, factor, areal };
      }
      return { raw, matrix, factor, areal, winding: body[i].volume ? body[i].winding : 1 };
    });
    if(distributed && !parts.length) {
      issues.add('review');
    }
    const measure = parts.reduce((sum, { raw, factor }) => sum
      + (areal ? raw.area * factor ** 2 : raw.materialVolume * factor ** 3), 0);
    const valid = !issues.size || (areal && issues.size === 1 && issues.has('thickness'));
    const rate = source === 'assigned' ? (measure > 0 ? assigned / measure : 0)
      : areal ? props.massArea / scale ** 2 : density / scale ** 3;
    const range = thicknesses.length ? [Math.min(...thicknesses), Math.max(...thicknesses)] : null;
    return { item, props, mode, source, parts, issues, recommended, human, range,
      reference: shell ? reference : null, material: preset ? project.material : null,
      density: distributed && valid ? rate : 0, wall, measure };
  }

  /**
   * Combines distributed material and one local point per component. Only
   * specified loads carry an intrinsic tensor in addition to their point mass.
   * @param {object} prepared Geometry and resolved mass inputs.
   * @param {number|null} uniformDensity Optional target mass calibration.
   * @param {number} scale Output lengths per model length.
   * @returns {object} Aggregate state and report row.
   */
  static componentState(prepared, uniformDensity, scale) {
    const { item, props, mode, source, parts, issues, recommended, range, reference, material, wall, human } = prepared;
    const density = uniformDensity ?? prepared.density;
    const instances = parts.map((part) => instanceState(part, density, mode, scale));
    let state = combineStates(instances, mode, density);
    const pointMass = mode !== 'excluded' && uniformDensity === null ? props.pointMass ?? 0 : 0;
    if(mode === 'specified' && !pointMass) {
      issues.add('assigned');
    }
    if(pointMass > 0) {
      const matrix = parts[0]?.matrix ?? new THREE.Matrix4();
      const center = new THREE.Vector3(props.cgX, props.cgY, props.cgZ).applyMatrix4(matrix).multiplyScalar(scale).toArray();
      const point = { ...makeMassState(emptyRaw(), 0), mass: pointMass, center };
      if(mode === 'specified') {
        const { ixx = 0, iyy = 0, izz = 0, ixy = 0, ixz = 0, iyz = 0 } = props;
        const tensor = [[ixx, ixy, ixz], [ixy, iyy, iyz], [ixz, iyz, izz]];
        const [a, b, c] = principalSystem(tensor).map(({ value }) => value);
        if(a < -1e-10 * c || c > (a + b) * (1 + 1e-10)) {
          issues.add('tensor');
        }
        // Retain supplied data for spreadsheet reconciliation. A nonphysical
        // tensor makes both the component and the exported total partial.
        point.inertiaCenter = transformTensor(tensor, matrix, scale);
      }
      state = { ...combineStates([state, point]), mode, density };
    }
    const first = parts[0];
    const normal = first?.raw.normal && {
      origin: new THREE.Vector3(...first.raw.sample).applyMatrix4(first.matrix).multiplyScalar(scale).toArray(),
      direction: new THREE.Vector3(...first.raw.normal).transformDirection(first.matrix)
        .multiplyScalar((props.flipNormal ? -1 : 1) * (first.winding ?? 1)).toArray()
    };
    const row = {
      normal, id: item.id, label: item.label, type: item.type, ...publicState(state),
      complete: !issues.size, issues: [...issues], recommended,
      construction: mode, wall, massSource: source, pointMass, material, reference,
      massModel: mode === 'excluded' || mode === 'specified' ? mode
        : human ? 'anthropometric' : (wall ? 'wall' : mode) + '-' + source,
      thickness: range && range[0] === range[1] ? range[0] : null, thicknessRange: range,
      density: source === 'area' || ['specified', 'excluded'].includes(mode) ? null : density,
      surfaceDensity: mode === 'shell' && state.raw.area ? (state.mass - pointMass) / state.raw.area : null,
      instances: instances.map((instance, index) => ({ index, ...publicState(instance) }))
    };
    return { state, row };
  }

  /**
   * Evaluates the requested scope in common model axes.
   * @param {PhysicalComponent[]} items Components with local geometry and instance matrices.
   * @param {MassAnalysisOptions} options Project units, output scale, scope and optional target mass.
   * @returns {object} Mass, centroid, inertia tensor and diagnostics by component and for the assembly.
   */
  static analyze(items, options = {}) {
    const project = options.project ?? {};
    const scale = Number(options.scale ?? 1);
    if(!Number.isFinite(scale) || scale <= 0) {
      throw new RangeError('Analysis scale must be a positive number.');
    }
    if(!items.length) {
      throw new Error('The selected component set has no visible triangle geometry.');
    }
    const prepared = items.map((item) => WEBVSP_MASS_PROPERTIES.prepare(item, project, scale));
    const targetMass = options.targetMass == null ? null : Number(options.targetMass);
    if(targetMass !== null && (!Number.isFinite(targetMass) || targetMass <= 0)) {
      throw new RangeError('Target mass must be a positive number.');
    }
    if(targetMass !== null && prepared.some(({ mode, issues, measure }) => mode !== 'solid' || issues.size || !measure)) {
      throw new Error('A positive target mass requires closed geometry with non-zero volume.');
    }
    const uniformDensity = targetMass === null ? null : targetMass / prepared.reduce((sum, p) => sum + p.measure, 0);
    const results = prepared.map((part) => WEBVSP_MASS_PROPERTIES.componentState(part, uniformDensity, scale));
    const components = results.map(({ row }) => row);
    const total = publicState(combineStates(results.map(({ state }) => state)));
    total.complete = components.every((row) => row.complete);
    total.unresolved = components.filter((row) => !row.complete).map((row) => row.id);
    if(targetMass !== null) {
      total.mass = targetMass;
      total.density = uniformDensity;
    }
    const length = scale === 1 ? project.lengthUnit ?? 'model' : 'output-unit';
    const mass = project.massUnit ?? 'model';
    return {
      schema: 'webvsp-physical-properties-1',
      units: { length, mass, area: length + '^2', volume: length + '^3',
        density: mass + '/' + length + '^3', inertia: mass + '*' + length + '^2' },
      scaleOutputUnitsPerModelUnit: scale,
      selection: options.componentIds?.length ? options.componentIds : options.includeHidden ? 'all-components' : 'all-visible-components',
      densityAssignment: targetMass === null
        ? 'component mass settings'
        : { mode: 'uniform-solid', targetMass, density: uniformDensity },
      total, components
    };
  }
}

const metres = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 };
const kg = { kg: 1, g: 0.001, lbm: 0.45359237, tonne: 1000, slug: 14.593903, lbfsec2in: 175.126835 };
const entries = [['xx', 0, 0], ['yy', 1, 1], ['zz', 2, 2], ['xy', 0, 1], ['xz', 0, 2], ['yz', 1, 2]];
const shellRule = [
  [1 / 3, 1 / 3, 1 / 3, -27 / 48],
  [0.6, 0.2, 0.2, 25 / 48],
  [0.2, 0.6, 0.2, 25 / 48],
  [0.2, 0.2, 0.6, 25 / 48]
];

const {
  emptyRaw,
  addSecond,
  mergeRaw,
  triangleSecond,
  integrateMesh,
  transformTensor,
  instanceState,
  tensorFromSecond,
  addTensor,
  shiftTensor,
  principalSystem,
  makeMassState,
  combineStates,
  publicState
} = WEBVSP_MASS_PROPERTIES;
