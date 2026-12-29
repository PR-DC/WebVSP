/**
 * @file Policy-driven mesh integrity, intersection, and clearance checks.
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';
import { ConvexHull } from 'three/examples/jsm/math/ConvexHull.js';

const BVH_LEAF_TRIANGLES = 12;

/**
 * @typedef {object} BuildabilityComponent
 * @property {string} id Component identifier.
 * @property {string} label User-visible component label.
 * @property {string} type Geometry type.
 */

/**
 * @typedef {object} BuildabilityRequirement
 * @property {string} id Stable requirement identifier.
 * @property {'inside' | 'not-inside'} relation Required relationship.
 * @property {string} subject Component that is tested.
 * @property {string} container Component that defines the target region.
 * @property {'solid' | 'envelope' | 'cavity'} [region='solid'] Target region. Envelope is the
 *   container's convex outer envelope; cavity is inside that envelope but outside its solid material.
 * @property {number} [clearance=0] Minimum subject-to-container-wall distance in output units.
 */

/**
 * @typedef {object} BuildabilityPolicy
 * @property {'webvsp-buildability-policy-1'} [schema] Policy format identifier.
 * @property {BuildabilityRequirement[]} requirements Relationship requirements evaluated in order.
 */

/**
 * @typedef {object} BuildabilityOptions
 * @property {number} [scale=1] Output length units represented by one model unit.
 * @property {BuildabilityPolicy} policy User-defined relationship policy.
 * @property {BuildabilityComponent[]} components Component metadata in project order.
 */

/**
 * Tests mesh integrity, containment and clearance against the requested assembly policy.
 */
class WEBVSP_SCENE_BUILDABILITY {

  /**
   * Computes the squared minimum separation of two axis-aligned boxes.
   * @param {object} left
   * @param {object} right
   * @returns {number}
   */
  static boxDistanceSquared(left, right) {
    let squared = 0;
    for(const axis of ['x', 'y', 'z']) {
      const gap = Math.max(left.min[axis] - right.max[axis], right.min[axis] - left.max[axis], 0);
      squared += gap * gap;
    }
    return squared;
  }

  /**
   * Serializes minimum, maximum and extent as XYZ arrays, using zeros for an empty box.
   * @param {object} box
   * @returns {object}
   */
  static publicBounds(box) {
    if(box.isEmpty()) {
      return { minimum: [0, 0, 0], maximum: [0, 0, 0], size: [0, 0, 0] };
    }
    return {
      minimum: box.min.toArray(),
      maximum: box.max.toArray(),
      size: box.getSize(new THREE.Vector3()).toArray()
    };
  }

  /**
   * Partitions triangle bounds along their longest axis for proximity queries.
   * @param {object[]} triangles
   * @returns {object | null}
   */
  static buildBvh(triangles) {
    if(!triangles.length) {
      return null;
    }
    const box = new THREE.Box3();
    triangles.forEach((triangle) => box.union(triangle.box));
    if(triangles.length <= BVH_LEAF_TRIANGLES) {
      return { box, triangles };
    }
    const size = box.getSize(new THREE.Vector3());
    const axis = size.x >= size.y && size.x >= size.z ? 'x' : size.y >= size.z ? 'y' : 'z';
    const ordered = [...triangles].sort((left, right) => left.center[axis] - right.center[axis]);
    const middle = Math.floor(ordered.length / 2);
    return {
      box,
      left: buildBvh(ordered.slice(0, middle)),
      right: buildBvh(ordered.slice(middle))
    };
  }

  /**
   * Tests a finite segment against a triangle within the geometric tolerance.
   * @param {THREE.Vector3} start
   * @param {THREE.Vector3} end
   * @param {object} triangle
   * @param {number} tolerance
   * @returns {boolean}
   */
  static segmentIntersectsTriangle(start, end, triangle, tolerance) {
    const direction = new THREE.Vector3().subVectors(end, start);
    const length = direction.length();
    if(length <= tolerance) {
      return false;
    }
    direction.multiplyScalar(1 / length);
    const hit = new THREE.Ray(start, direction).intersectTriangle(
      triangle.a,
      triangle.b,
      triangle.c,
      false,
      new THREE.Vector3()
    );
    return Boolean(hit && hit.distanceToSquared(start) <= (length + tolerance) ** 2);
  }

  /**
   * Computes squared distance between the closest points on two finite segments.
   * @param {THREE.Vector3} firstStart
   * @param {THREE.Vector3} firstEnd
   * @param {THREE.Vector3} secondStart
   * @param {THREE.Vector3} secondEnd
   * @returns {number}
   */
  static segmentDistanceSquared(firstStart, firstEnd, secondStart, secondEnd) {
    const first = new THREE.Vector3().subVectors(firstEnd, firstStart);
    const second = new THREE.Vector3().subVectors(secondEnd, secondStart);
    const offset = new THREE.Vector3().subVectors(firstStart, secondStart);
    const a = first.dot(first);
    const b = first.dot(second);
    const c = second.dot(second);
    const d = first.dot(offset);
    const e = second.dot(offset);
    const determinant = a * c - b * b;
    let firstNumerator = 0;
    let firstDenominator = determinant;
    let secondNumerator = 0;
    let secondDenominator = determinant;
    // The determinant scales with length to the fourth power.
    if(determinant <= Number.EPSILON * a * c) {
      firstNumerator = 0;
      firstDenominator = 1;
      secondNumerator = e;
      secondDenominator = c;
    } else {
      firstNumerator = b * e - c * d;
      secondNumerator = a * e - b * d;
      if(firstNumerator < 0) {
        firstNumerator = 0;
        secondNumerator = e;
        secondDenominator = c;
      } else if(firstNumerator > firstDenominator) {
        firstNumerator = firstDenominator;
        secondNumerator = e + b;
        secondDenominator = c;
      }
    }
    if(secondNumerator < 0) {
      secondNumerator = 0;
      if(-d < 0) {
        firstNumerator = 0;
      } else if(-d > a) {
        firstNumerator = firstDenominator;
      } else {
        firstNumerator = -d;
        firstDenominator = a;
      }
    } else if(secondNumerator > secondDenominator) {
      secondNumerator = secondDenominator;
      if(-d + b < 0) {
        firstNumerator = 0;
      } else if(-d + b > a) {
        firstNumerator = firstDenominator;
      } else {
        firstNumerator = -d + b;
        firstDenominator = a;
      }
    }
    const firstParameter = firstDenominator === 0 ? 0 : firstNumerator / firstDenominator;
    const secondParameter = secondDenominator === 0 ? 0 : secondNumerator / secondDenominator;
    return offset.addScaledVector(first, firstParameter).addScaledVector(second, -secondParameter).lengthSq();
  }

  /**
   * Finds the smallest squared separation of two triangles, including edge contacts.
   * @param {object} left
   * @param {object} right
   * @param {number} tolerance
   * @returns {number}
   */
  static triangleDistanceSquared(left, right, tolerance) {
    const leftEdges = [[left.a, left.b], [left.b, left.c], [left.c, left.a]];
    const rightEdges = [[right.a, right.b], [right.b, right.c], [right.c, right.a]];
    if(leftEdges.some(([start, end]) => segmentIntersectsTriangle(start, end, right.shape, tolerance))
      || rightEdges.some(([start, end]) => segmentIntersectsTriangle(start, end, left.shape, tolerance))) {
      return 0;
    }

    let minimum = Infinity;
    const closest = new THREE.Vector3();
    for(const point of [left.a, left.b, left.c]) {
      right.shape.closestPointToPoint(point, closest);
      minimum = Math.min(minimum, closest.distanceToSquared(point));
    }
    for(const point of [right.a, right.b, right.c]) {
      left.shape.closestPointToPoint(point, closest);
      minimum = Math.min(minimum, closest.distanceToSquared(point));
    }
    for(const leftEdge of leftEdges) {
      for(const rightEdge of rightEdges) {
        minimum = Math.min(minimum, segmentDistanceSquared(...leftEdge, ...rightEdge));
      }
    }
    return minimum;
  }

  /**
   * Searches both bounding hierarchies for the closest triangles inside the distance limit.
   * @param {object} left
   * @param {object} right
   * @param {number} maximum
   * @param {number} tolerance
   * @returns {object}
   */
  static nearestTrianglesWithin(left, right, maximum, tolerance) {
    if(!left.bvh || !right.bvh) {
      return null;
    }
    let bestSquared = (maximum + tolerance) ** 2;
    let best = null;
    const pairs = [[left.bvh, right.bvh]];
    while(pairs.length) {
      const [leftNode, rightNode] = pairs.pop();
      if(boxDistanceSquared(leftNode.box, rightNode.box) > bestSquared) {
        continue;
      }
      if(leftNode.triangles && rightNode.triangles) {
        for(const leftTriangle of leftNode.triangles) {
          for(const rightTriangle of rightNode.triangles) {
            if(boxDistanceSquared(leftTriangle.box, rightTriangle.box) > bestSquared) {
              continue;
            }
            const squared = triangleDistanceSquared(leftTriangle, rightTriangle, tolerance);
            if(squared <= bestSquared) {
              bestSquared = squared;
              best = { squared, leftFace: leftTriangle.face, rightFace: rightTriangle.face };
              if(squared <= tolerance ** 2) {
                return best;
              }
            }
          }
        }
        continue;
      }
      if(leftNode.triangles) {
        pairs.push([leftNode, rightNode.left], [leftNode, rightNode.right]);
      } else if(rightNode.triangles) {
        pairs.push([leftNode.left, rightNode], [leftNode.right, rightNode]);
      } else {
        pairs.push(
          [leftNode.left, rightNode.left],
          [leftNode.left, rightNode.right],
          [leftNode.right, rightNode.left],
          [leftNode.right, rightNode.right]
        );
      }
    }
    return best;
  }

  /**
   * Classifies a point against the solid enclosed by a mesh instance.
   * @param {object} point
   * @param {object} instance
   * @param {number} tolerance
   * @returns {boolean}
   */
  static pointInside(point, instance, tolerance) {
    if(!instance.box.containsPoint(point)) {
      return false;
    }
    const direction = new THREE.Vector3(0.9238795325, 0.3124597141, 0.2176046253).normalize();
    const ray = new THREE.Ray(point, direction);
    const distances = [];
    for(const triangle of instance.triangles) {
      const hit = ray.intersectTriangle(
        triangle.a,
        triangle.b,
        triangle.c,
        false,
        new THREE.Vector3()
      );
      if(hit) {
        const distance = hit.distanceTo(point);
        if(distance > tolerance) {
          distances.push(distance);
        }
      }
    }
    distances.sort((left, right) => left - right);
    const unique = distances.filter((distance, index) => index === 0
      || distance - distances[index - 1] > tolerance * 4);
    return unique.length % 2 === 1;
  }

  /**
   * Measures the transformed mesh and prepares its triangles for containment and clearance tests.
   * @param {object} mesh
   * @param {number} scale
   * @param {object} metadata
   * @param {number} instanceIndex
   * @returns {object}
   */
  static analyzeMesh(mesh, scale, metadata, instanceIndex) {
    mesh.updateMatrixWorld(true);
    const transform = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(mesh.matrixWorld);
    const position = mesh.geometry.getAttribute('position');
    const points = position ? Array.from({ length: position.count }, (_, index) =>
      new THREE.Vector3(position.getX(index), position.getY(index), position.getZ(index)).applyMatrix4(transform)) : [];
    const box = new THREE.Box3();
    points.filter((point) => point.toArray().every(Number.isFinite)).forEach((point) => box.expandByPoint(point));
    const diagonal = box.isEmpty() ? 0 : box.getSize(new THREE.Vector3()).length();
    const weldTolerance = diagonal * 1.0e-9 || 1;
    const contactTolerance = diagonal * 1.0e-8;
    const pointKeys = points.map((point, index) => point.toArray().every(Number.isFinite)
      ? point.toArray().map((value) => Math.round(value / weldTolerance)).join(',')
      : `invalid-${index}`);
    const index = mesh.geometry.getIndex();
    const indexCount = index ? index.count : points.length;
    const sourceTriangles = Math.floor(indexCount / 3);
    const edges = new Map();
    const triangles = [];
    let invalidTriangles = indexCount % 3 === 0 ? 0 : 1;
    let degenerateTriangles = 0;
    const addEdge = (first, second) => {
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    };
    for(let face = 0; face < sourceTriangles; face += 1) {
      const offset = face * 3;
      const ids = index
        ? [index.getX(offset), index.getX(offset + 1), index.getX(offset + 2)]
        : [offset, offset + 1, offset + 2];
      if(ids.some((id) => !Number.isInteger(id) || id < 0 || id >= points.length)
        || ids.some((id) => !points[id].toArray().every(Number.isFinite))) {
        invalidTriangles += 1;
        continue;
      }
      const [a, b, c] = ids.map((id) => points[id]);
      const keys = ids.map((id) => pointKeys[id]);
      const areaVector = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
      const degenerate = new Set(keys).size < 3
        || areaVector.lengthSq() <= diagonal ** 4 * 1.0e-24;
      if(degenerate) {
        degenerateTriangles += 1;
        continue;
      }
      addEdge(keys[0], keys[1]);
      addEdge(keys[1], keys[2]);
      addEdge(keys[2], keys[0]);
      const triangleBox = new THREE.Box3().setFromPoints([a, b, c]);
      triangles.push({
        face,
        keys,
        a,
        b,
        c,
        shape: new THREE.Triangle(a, b, c),
        box: triangleBox,
        center: triangleBox.getCenter(new THREE.Vector3())
      });
    }
    const parents = triangles.map((_, index) => index);
    const root = (index) => {
      let current = index;
      while(parents[current] !== current) {
        parents[current] = parents[parents[current]];
        current = parents[current];
      }
      return current;
    };
    const join = (left, right) => {
      const leftRoot = root(left);
      const rightRoot = root(right);
      if(leftRoot !== rightRoot) {
        parents[rightRoot] = leftRoot;
      }
    };
    const triangleByVertex = new Map();
    triangles.forEach((triangle, triangleIndex) => {
      triangle.keys.forEach((key) => {
        if(triangleByVertex.has(key)) {
          join(triangleIndex, triangleByVertex.get(key));
        } else {
          triangleByVertex.set(key, triangleIndex);
        }
      });
    });
    const sampleByRoot = new Map();
    triangles.forEach((triangle, triangleIndex) => {
      const triangleRoot = root(triangleIndex);
      if(!sampleByRoot.has(triangleRoot)) {
        sampleByRoot.set(triangleRoot, triangle.shape.getMidpoint(new THREE.Vector3()));
      }
    });
    let boundaryEdges = 0;
    let nonManifoldEdges = 0;
    for(const count of edges.values()) {
      if(count === 1) {
        boundaryEdges += 1;
      } else if(count !== 2) {
        nonManifoldEdges += 1;
      }
    }
    const nonFiniteVertices = points.filter((point) => point.toArray().some((value) => !Number.isFinite(value))).length;
    const meshState = {
      vertices: points.length,
      triangles: sourceTriangles,
      validTriangles: triangles.length,
      watertight: triangles.length > 0 && boundaryEdges === 0 && nonManifoldEdges === 0
        && degenerateTriangles === 0 && invalidTriangles === 0 && nonFiniteVertices === 0,
      boundaryEdges,
      nonManifoldEdges,
      degenerateTriangles,
      invalidTriangles,
      nonFiniteVertices
    };
    return {
      metadata,
      index: instanceIndex,
      box,
      points: points.filter((point) => point.toArray().every(Number.isFinite)),
      samples: [...sampleByRoot.values()],
      triangles,
      bvh: buildBvh(triangles),
      tolerance: contactTolerance,
      mesh: meshState,
      public: { index: instanceIndex, bounds: publicBounds(box), mesh: meshState }
    };
  }

  /**
   * Identifies a component and its mirrored instance in a buildability report.
   * @param {object} instance
   * @returns {object}
   */
  static instanceReference(instance) {
    return {
      componentId: instance.metadata.id,
      label: instance.metadata.label,
      type: instance.metadata.type,
      instance: instance.index
    };
  }

  /**
   * Validates requirements and resolves referenced component IDs before mesh queries.
   * @param {object} policy
   * @param {Set<string>} knownIds
   * @returns {BuildabilityRequirement[]} Validated requirements in evaluation order.
   */
  static normalizePolicy(policy, knownIds) {
    if(!policy || typeof policy !== 'object' || Array.isArray(policy)) {
      throw new TypeError('Buildability policy must be an object.');
    }
    if(policy.schema !== undefined && policy.schema !== 'webvsp-buildability-policy-1') {
      throw new Error('Unknown buildability policy schema.');
    }
    if(!Array.isArray(policy.requirements) || !policy.requirements.length) {
      throw new Error('Buildability policy must contain at least one requirement.');
    }
    const ids = new Set();
    return policy.requirements.map((requirement, index) => {
      if(!requirement || typeof requirement !== 'object' || Array.isArray(requirement)) {
        throw new TypeError(`Buildability requirement ${index + 1} must be an object.`);
      }
      const unknown = Object.keys(requirement)
        .filter((key) => !['id', 'relation', 'subject', 'container', 'region', 'clearance'].includes(key));
      if(unknown.length) {
        throw new Error(`Unknown field(s) in buildability requirement ${index + 1}: ${unknown.join(', ')}.`);
      }
      const id = typeof requirement.id === 'string' ? requirement.id.trim() : '';
      if(!id || ids.has(id)) {
        throw new Error(`Buildability requirement IDs must be non-empty and unique: ${id || index + 1}.`);
      }
      ids.add(id);
      if(!['inside', 'not-inside'].includes(requirement.relation)) {
        throw new Error(`Buildability requirement ${id} relation must be inside or not-inside.`);
      }
      if(!['solid', 'envelope', 'cavity'].includes(requirement.region ?? 'solid')) {
        throw new Error(`Buildability requirement ${id} region must be solid, envelope, or cavity.`);
      }
      const subject = typeof requirement.subject === 'string' ? requirement.subject.trim() : '';
      const container = typeof requirement.container === 'string' ? requirement.container.trim() : '';
      const missing = [subject, container].filter((componentId) => !knownIds.has(componentId));
      if(!subject || !container || missing.length) {
        throw new Error(`Buildability requirement ${id} has unknown subject or container component IDs.`);
      }
      if(subject === container) {
        throw new Error(`Buildability requirement ${id} must use different subject and container components.`);
      }
      const clearance = Number(requirement.clearance ?? 0);
      if(!Number.isFinite(clearance) || clearance < 0) {
        throw new RangeError(`Buildability requirement ${id} clearance must be a non-negative number.`);
      }
      if(requirement.relation === 'not-inside' && clearance !== 0) {
        throw new Error(`Buildability requirement ${id} cannot apply clearance to not-inside.`);
      }
      return {
        id,
        relation: requirement.relation,
        subject,
        container,
        region: requirement.region ?? 'solid',
        clearance
      };
    });
  }

  /**
   * Checks whether the subject lies inside the convex envelope of the container.
   * @param {object} subject
   * @param {object} container
   * @returns {object}
   */
  static envelopeContains(subject, container) {
    if(!container.envelope) {
      if(container.points.length < 4) {
        container.envelope = { error: 'container-envelope-unavailable' };
      } else {
        try {
          const hull = new ConvexHull().setFromPoints(container.points);
          container.envelope = hull.faces.length
            ? { hull }
            : { error: 'container-envelope-unavailable' };
        } catch {
          container.envelope = { error: 'container-envelope-unavailable' };
        }
      }
    }
    if(container.envelope.error) {
      return { inside: false, error: container.envelope.error };
    }
    return { inside: subject.points.length > 0
      && subject.points.every((point) => container.envelope.hull.containsPoint(point)) };
  }

  /**
   * Tests the subject against the container’s actual material boundary.
   * @param {object} subject
   * @param {object} container
   * @param {number} tolerance
   * @returns {object}
   */
  static solidContains(subject, container, tolerance) {
    if(!container.mesh.watertight) {
      return { inside: false, error: 'container-not-watertight' };
    }
    if(!subject.samples.length) {
      return { inside: false, error: 'subject-mesh-empty' };
    }
    const membership = subject.samples.map((point) => pointInside(point, container, tolerance));
    return {
      inside: membership.every(Boolean),
      outside: membership.every((value) => !value)
    };
  }

  /**
   * Applies the selected solid, cavity or envelope containment rule.
   * @param {object} subject
   * @param {object} container
   * @param {string} region
   * @param {number} tolerance
   * @returns {object}
   */
  static regionContains(subject, container, region, tolerance) {
    if(region === 'solid') {
      return solidContains(subject, container, tolerance);
    }
    const envelope = envelopeContains(subject, container);
    if(region === 'envelope' || !envelope.inside || envelope.error) {
      return envelope;
    }
    const solid = solidContains(subject, container, tolerance);
    if(solid.error) {
      return solid;
    }
    return { inside: envelope.inside && solid.outside };
  }

  /**
   * Evaluates a containment requirement for one subject and container instance.
   * @param {object} subject
   * @param {object} container
   * @param {object} requirement
   * @returns {object}
   */
  static evaluatePair(subject, container, requirement) {
    const tolerance = Math.max(subject.tolerance, container.tolerance);
    const nearest = nearestTrianglesWithin(subject, container, requirement.clearance, tolerance);
    const distance = nearest ? Math.sqrt(nearest.squared) : null;
    const contact = nearest !== null && nearest.squared <= tolerance ** 2;
    const membership = regionContains(subject, container, requirement.region, tolerance);
    const clearancePassed = requirement.clearance === 0 || nearest === null
      || distance + tolerance >= requirement.clearance;
    const failures = [];
    if(membership.error) {
      failures.push(membership.error);
    }
    if(requirement.relation === 'inside') {
      if(!membership.inside && !membership.error) {
        failures.push('outside-required-region');
      }
      if(contact) {
        failures.push('surface-contact');
      }
      if(!clearancePassed) {
        failures.push('insufficient-clearance');
      }
    } else if(membership.inside && !contact) {
      failures.push('unexpected-containment');
    }
    return {
      subject: instanceReference(subject),
      container: instanceReference(container),
      insideRegion: membership.inside,
      surfaceContact: contact,
      clearance: {
        required: requirement.clearance,
        passed: clearancePassed,
        measured: distance,
        ...(distance === null && requirement.clearance > 0
          ? { measuredAtLeast: requirement.clearance } : {})
      },
      passed: failures.length === 0,
      failures,
      ...(nearest ? { faces: [nearest.leftFace, nearest.rightFace] } : {})
    };
  }

  /**
   * Records an unmet requirement with its diagnostic code and message.
   * @param {object} requirement
   * @param {string} code
   * @param {string} message
   * @returns {object}
   */
  static missingRequirementReport(requirement, code, message) {
    return {
      ...requirement,
      passed: false,
      subjects: [],
      issues: [{ code, message }]
    };
  }

  /**
   * Tests the declared relationship across the relevant component instances.
   * @param {object} requirement
   * @param {Map<string, object[]>} instancesByComponent
   * @returns {object}
   */
  static evaluateRequirement(requirement, instancesByComponent) {
    const subjects = instancesByComponent.get(requirement.subject) ?? [];
    const containers = instancesByComponent.get(requirement.container) ?? [];
    if(!subjects.length) {
      return missingRequirementReport(requirement, 'subject-not-visible',
        `Subject component ${requirement.subject} has no visible mesh instances.`);
    }
    if(!containers.length) {
      return missingRequirementReport(requirement, 'container-not-visible',
        `Container component ${requirement.container} has no visible mesh instances.`);
    }
    const subjectReports = subjects.map((subject) => {
      const candidates = containers.map((container) => evaluatePair(subject, container, requirement));
      const passed = requirement.relation === 'inside'
        ? candidates.some((candidate) => candidate.passed)
        : candidates.every((candidate) => candidate.passed);
      return { subject: instanceReference(subject), passed, containers: candidates };
    });
    const issues = subjectReports.filter(({ passed }) => !passed).map((subjectReport) => {
      const candidate = subjectReport.containers
        .reduce((best, current) => !best || current.failures.length < best.failures.length ? current : best, null);
      return {
        code: candidate?.failures[0] ?? 'requirement-failed',
        subject: subjectReport.subject,
        message: `Requirement ${requirement.id} failed for ${requirement.subject}[${subjectReport.subject.instance}].`
      };
    });
    return {
      ...requirement,
      passed: subjectReports.every(({ passed }) => passed),
      subjects: subjectReports,
      issues
    };
  }

  /**
   * Evaluates user-defined component containment and fit requirements against visible generated geometry.
   * Every subject symmetry instance must fit at least one container instance for `inside`; `not-inside`
   * requires every subject instance not to be fully contained by any container instance. A solid region is
   * the closed mesh material, envelope is its convex outer hull, and cavity is envelope minus solid. Surface
   * contact always fails `inside`; positive clearance additionally enforces a minimum wall separation. The
   * scene is not mutated.
   * @param {Map<string, import('../types.js').GeometryRender>} renderByNode Scene render records.
   * @param {BuildabilityOptions} options Policy and component metadata.
   * @returns {object} JSON-compatible buildability report.
   */
  static checkSceneBuildability(renderByNode, options) {
    const scale = Number(options.scale ?? 1);
    if(!Number.isFinite(scale) || scale <= 0) {
      throw new RangeError('Buildability scale must be a positive number.');
    }
    const knownIds = new Set(options.components.map(({ id }) => id));
    const requirements = normalizePolicy(options.policy, knownIds);
    const involvedIds = new Set(requirements.flatMap(({ subject, container }) => [subject, container]));
    const instancesByComponent = new Map();
    const components = [];
    for(const metadata of options.components) {
      if(!involvedIds.has(metadata.id)) {
        continue;
      }
      const render = renderByNode.get(metadata.id);
      const meshes = render?.mesh.visible
        ? [render.mesh, ...Array.from(render.parts?.values() ?? []).map((part) => part.mesh).filter((mesh) => mesh.visible),
          ...render.symmetry.filter((object) => object instanceof THREE.Mesh && object.visible)]
        : [];
      const instances = meshes.map((mesh, index) => analyzeMesh(mesh, scale, metadata, index));
      instancesByComponent.set(metadata.id, instances);
      components.push({ ...metadata, instances: instances.map((instance) => instance.public) });
    }

    const reports = requirements.map((requirement) => evaluateRequirement(requirement, instancesByComponent));
    const issues = reports.flatMap((report) => report.issues.map((issue) => ({
      requirementId: report.id,
      relation: report.relation,
      region: report.region,
      ...issue
    })));
    const passed = reports.filter((report) => report.passed).length;
    return {
      schema: 'webvsp-buildability-1',
      units: { length: 'output-unit' },
      scaleOutputUnitsPerModelUnit: scale,
      policy: { schema: 'webvsp-buildability-policy-1', requirements },
      summary: {
        passed: passed === reports.length,
        requirements: reports.length,
        requirementsPassed: passed,
        requirementsFailed: reports.length - passed,
        issues: issues.length
      },
      components,
      requirements: reports,
      issues
    };
  }
}

const {
  boxDistanceSquared,
  publicBounds,
  buildBvh,
  segmentIntersectsTriangle,
  segmentDistanceSquared,
  triangleDistanceSquared,
  nearestTrianglesWithin,
  pointInside,
  analyzeMesh,
  instanceReference,
  normalizePolicy,
  envelopeContains,
  solidContains,
  regionContains,
  evaluatePair,
  missingRequirementReport,
  evaluateRequirement
} = WEBVSP_SCENE_BUILDABILITY;

export const { checkSceneBuildability } = WEBVSP_SCENE_BUILDABILITY;

// Closest points on two finite segments, including parallel and zero-length cases.
