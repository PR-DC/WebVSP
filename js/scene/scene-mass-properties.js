/**
 * @file Physical-property integration for visible indexed triangle meshes.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';

/**
 * Integrates volume and surface moments for visible meshes in the output coordinate system.
 */
class WEBVSP_SCENE_MASS_PROPERTIES {

  /**
   * Initializes volume, area and moment accumulators at zero.
   * @returns {object}
   */
  static emptyRaw() {
    return {
      origin: [0, 0, 0],
      volume: 0,
      area: 0,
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
   * @param {object} a
   * @param {object} b
   * @param {object} c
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
   * Integrates one transformed mesh as both a closed volume and a surface shell.
   * @param {object} mesh
   * @param {number} scale
   * @returns {object}
   */
  static integrateMesh(mesh, scale) {
    const raw = emptyRaw();
    const position = mesh.geometry.getAttribute('position');
    if(!position || position.count < 3) {
      return raw;
    }
    mesh.updateMatrixWorld(true);
    const transform = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(mesh.matrixWorld);
    const points = Array.from({ length: position.count }, (_, index) =>
      new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index)).applyMatrix4(transform));
    raw.vertices = points.length;
    for(const point of points) {
      for(let axis = 0; axis < 3; axis += 1) {
        raw.boundsMin[axis] = Math.min(raw.boundsMin[axis], point.getComponent(axis));
        raw.boundsMax[axis] = Math.max(raw.boundsMax[axis], point.getComponent(axis));
      }
    }
    const boundsSize = Math.hypot(...raw.boundsMax.map((value, axis) => value - raw.boundsMin[axis]));
    // Use a nearby tetrahedron origin. Subtracting nearly equal world-space
    // volumes loses both the mass and the centroid of small translated parts.
    raw.origin = raw.boundsMin.map((min, axis) => min + (raw.boundsMax[axis] - min) / 2);
    const origin = new THREE.Vector3().fromArray(raw.origin);
    for(const point of points) {
      point.sub(origin);
    }
    const weldTolerance = boundsSize * 1.0e-9 || 1;
    const pointKeys = points.map((point) => point.toArray()
      .map((value) => Math.round(value / weldTolerance)).join(','));

    const index = mesh.geometry.getIndex();
    const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3);
    const edges = new Map();
    const edge = (a, b) => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    };
    for(let triangle = 0; triangle < triangleCount; triangle += 1) {
      const base = triangle * 3;
      const ids = index
        ? [index.getX(base), index.getX(base + 1), index.getX(base + 2)]
        : [base, base + 1, base + 2];
      if(ids.some((id) => id < 0 || id >= points.length)) {
        continue;
      }
      const [a, b, c] = ids.map((id) => points[id]);
      edge(pointKeys[ids[0]], pointKeys[ids[1]]);
      edge(pointKeys[ids[1]], pointKeys[ids[2]]);
      edge(pointKeys[ids[2]], pointKeys[ids[0]]);
      raw.triangles += 1;

      const cross = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const area = cross.length() * 0.5;
      raw.area += area;
      for(let axis = 0; axis < 3; axis += 1) {
        raw.areaFirst[axis] += area * (a.getComponent(axis) + b.getComponent(axis) + c.getComponent(axis)) / 3;
      }
      addSecond(raw.areaSecond, triangleSecond(a.toArray(), b.toArray(), c.toArray(), area, 2));

      const signedVolume = a.dot(new THREE.Vector3().crossVectors(b, c)) / 6;
      raw.volume += signedVolume;
      for(let axis = 0; axis < 3; axis += 1) {
        raw.volumeFirst[axis] += signedVolume
          * (a.getComponent(axis) + b.getComponent(axis) + c.getComponent(axis)) / 4;
      }
      addSecond(raw.volumeSecond, triangleSecond(a.toArray(), b.toArray(), c.toArray(), signedVolume, 3));
    }
    for(const count of edges.values()) {
      if(count === 1) {
        raw.boundaryEdges += 1;
      } else if(count !== 2) {
        raw.nonManifoldEdges += 1;
      }
    }
    if(raw.volume < 0) {
      raw.volume *= -1;
      raw.volumeFirst = raw.volumeFirst.map((value) => -value);
      for(const key of Object.keys(raw.volumeSecond)) {
        raw.volumeSecond[key] *= -1;
      }
    }
    return raw;
  }

  /**
   * Converts second moments into a mass inertia tensor at the supplied density.
   * @param {number[][]} second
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
      .map((index) => ({ value: Math.max(0, matrix[index][index]), axis: vectors.map((row) => row[index]) }))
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
    const measure = mode === 'shell' ? raw.area : raw.volume;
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
   * @param {object} states
   * @param {string} [mode='assembly']
   * @param {number} [density=null]
   * @returns {object}
   */
  static combineStates(states, mode = 'assembly', density = null) {
    const raw = mergeRaw(states.map((state) => state.raw));
    const mass = states.reduce((sum, state) => sum + state.mass, 0);
    const center = [0, 0, 0];
    // A component retains its geometric centroid even at zero density.
    const weight = (state) => mode === 'assembly' ? state.mass : mode === 'shell' ? state.raw.area : state.raw.volume;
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
    return { raw, density: density ?? (raw.volume > 0 ? mass / raw.volume : 0), mode, mass, center, inertiaCenter };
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
      surfaceArea: raw.area,
      density: state.mode === 'shell' ? null : state.density,
      surfaceDensity: state.mode === 'shell' ? state.density : null,
      centerOfMass: center,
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
        watertight: raw.boundaryEdges === 0 && raw.nonManifoldEdges === 0 && raw.volume > 0,
        boundaryEdges: raw.boundaryEdges,
        nonManifoldEdges: raw.nonManifoldEdges
      }
    };
  }

  /**
   * Computes scaled geometry and mass properties for total, component, and symmetry-instance levels.
   * @param {Map<string, import('../types.js').GeometryRender>} renderByNode
   * @param {{scale?: number, targetMass?: number | null, componentIds?: string[] | null,
   *   components: Array<{id: string, label: string, type: string, massProps?: import('../types.js').MassProps}>}} options
   * @returns {object}
   */
  static analyzeSceneMassProperties(renderByNode, options) {
    const scale = Number(options.scale ?? 1);
    if(!Number.isFinite(scale) || scale <= 0) {
      throw new RangeError('Analysis scale must be a positive number.');
    }
    const requested = options.componentIds?.length ? new Set(options.componentIds) : null;
    const known = new Set(options.components.map(({ id }) => id));
    const unknown = requested ? [...requested].filter((id) => !known.has(id)) : [];
    if(unknown.length) {
      throw new Error('Unknown component ID(s): ' + unknown.join(', '));
    }

    const prepared = [];
    for(const metadata of options.components) {
      if(requested && !requested.has(metadata.id)) {
        continue;
      }
      const render = renderByNode.get(metadata.id);
      if(!render?.mesh.visible) {
        continue;
      }
      const meshes = [
        render.mesh,
        ...Array.from(render.parts?.values() ?? []).map((part) => part.mesh).filter((mesh) => mesh.visible),
        ...render.symmetry.filter((object) => object instanceof THREE.Mesh && object.visible)
      ];
      const instances = meshes.map((mesh) => integrateMesh(mesh, scale));
      if(instances.length) {
        prepared.push({ metadata, instances });
      }
    }
    if(!prepared.length) {
      throw new Error('The selected component set has no visible triangle geometry.');
    }
    const geometricVolume = prepared.flatMap(({ instances }) => instances)
      .reduce((sum, raw) => sum + raw.volume, 0);
    const targetMass = options.targetMass == null ? null : Number(options.targetMass);
    if(targetMass !== null && (!Number.isFinite(targetMass) || targetMass <= 0)) {
      throw new RangeError('Target mass must be a positive number.');
    }
    if(targetMass !== null && geometricVolume <= 0) {
      throw new Error('A positive target mass requires closed geometry with non-zero volume.');
    }
    const uniformDensity = targetMass === null ? null : targetMass / geometricVolume;

    const componentStates = [];
    const components = prepared.map(({ metadata, instances }) => {
      const shell = targetMass === null && metadata.massProps?.shell === true;
      const density = uniformDensity ?? (shell
        ? Math.max(0, Number(metadata.massProps?.massArea) || 0) / (scale ** 2)
        : Math.max(0, Number(metadata.massProps?.density) || 0) / (scale ** 3));
      const mode = shell ? 'shell' : 'solid';
      const instanceStates = instances.map((raw) => makeMassState(raw, density, mode));
      const state = combineStates(instanceStates, mode, density);
      componentStates.push(state);
      return {
        id: metadata.id,
        label: metadata.label,
        type: metadata.type,
        ...publicState(state),
        instances: instanceStates.map((instance, index) => ({
          index,
          ...publicState(instance)
        }))
      };
    });
    const totalState = combineStates(componentStates);
    const total = publicState(totalState);
    if(targetMass !== null) {
      total.mass = targetMass;
      total.density = uniformDensity;
    }
    return {
      schema: 'webvsp-physical-properties-1',
      units: {
        length: 'output-unit', area: 'output-unit^2', volume: 'output-unit^3', mass: 'caller-defined',
        density: 'mass/output-unit^3', inertia: 'mass*output-unit^2'
      },
      scaleOutputUnitsPerModelUnit: scale,
      selection: requested ? [...requested] : 'all-visible-components',
      densityAssignment: targetMass === null
        ? 'component mass settings'
        : { mode: 'uniform-solid', targetMass, density: uniformDensity },
      total,
      components
    };
  }
}

const {
  emptyRaw,
  addSecond,
  mergeRaw,
  triangleSecond,
  integrateMesh,
  tensorFromSecond,
  addTensor,
  shiftTensor,
  principalSystem,
  makeMassState,
  combineStates,
  publicState
} = WEBVSP_SCENE_MASS_PROPERTIES;

export const { analyzeSceneMassProperties } = WEBVSP_SCENE_MASS_PROPERTIES;
