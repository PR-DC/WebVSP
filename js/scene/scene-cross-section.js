/**
 * @file WebCAD-style temporary section view for the WebVSP scene.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

/**
 * @typedef {'x' | 'y' | 'z'} SectionAxis
 */

/**
 * @typedef {object} SectionState
 * @property {boolean} active
 * @property {SectionAxis} axis
 * @property {boolean} flipped
 * @property {{x: number; y: number; z: number}} position
 * @property {{x: number; y: number; z: number}} rotation Rotation in degrees.
 */

/**
 * @typedef {object} SectionPositionRanges
 * @property {{min: number; max: number}} x X-position slider limits.
 * @property {{min: number; max: number}} y Y-position slider limits.
 * @property {{min: number; max: number}} z Z-position slider limits.
 */

/**
 * @typedef {object} SectionOptions
 * @property {THREE.Scene} scene
 * @property {THREE.WebGLRenderer} renderer
 * @property {THREE.Group} geomGroup
 * @property {() => THREE.Mesh[]} getVisibleMeshes
 */

/**
 * Clips scene geometry and builds visible cut faces.
 */
class WEBVSP_SCENE_CROSS_SECTION {

  /**
   * Adds a temporary clipping plane, exact triangle intersection outline, and
   * triangulated hatch caps to the scene. The section is intentionally
   * transient; it is not stored in a .wvsp project.
   * @param {SectionOptions} options
   * @returns {object}
   */
  static createSceneCrossSection(options) {
    const { scene, renderer, geomGroup, getVisibleMeshes } = options;
    const plane = new THREE.Plane();
    const matrix = new THREE.Matrix4();
    const group = new THREE.Group();
    group.name = 'Temporary cross-section';
    group.visible = false;
    scene.add(group);

    const hatchMaterials = [0xffa629, 0xffc04a, 0xf18b16, 0xffd16a].map((tone, index) => {
      const angle = index * Math.PI / 4 + Math.PI / 8;
      return new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(tone) },
          uDirection: { value: new THREE.Vector2(Math.cos(angle), Math.sin(angle)) }
        },
        vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform vec3 uColor;',
          'uniform vec2 uDirection;',
          'void main() {',
          '  float stripe = mod(dot(gl_FragCoord.xy, uDirection), 12.0);',
          '  gl_FragColor = vec4(stripe < 2.5 ? vec3(0.0) : uColor, 1.0);',
          '}'
        ].join('\n'),
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false
      });
    });
    const outlineMaterial = new LineMaterial({
      color: 0xff4b5a,
      linewidth: 2.8,
      depthTest: false,
      depthWrite: false,
      transparent: false,
      opacity: 1
    });
    const outline = new LineSegments2(new LineSegmentsGeometry(), outlineMaterial);
    outline.name = 'Section intersection outline';
    outline.renderOrder = 10001;
    outline.frustumCulled = false;
    group.add(outline);

    /** @type {Map<THREE.Material, THREE.Plane[] | null>} */
    const savedClippingPlanes = new Map();

    /** @type {{source: THREE.Mesh; cap: THREE.Mesh; bounds: THREE.Box3}[]} */
    let pairs = [];
    let active = false;

    /** @type {SectionAxis} */
    let axis = 'x';
    let flipped = false;
    // Keep the editor's Euler components as authored values. Decomposing a
    // quaternion at the X-normal orientation (Y = 90 degrees) is gimbal-prone
    // and can display a Z edit as an X edit. The matrix remains the render
    // representation; this object is the stable six-field editor state.
    let editorRotation = { x: 0, y: 0, z: 0 };

    const axisVector = (value) => {
      if(value === 'y') {
        return new THREE.Vector3(0, 1, 0);
      }
      if(value === 'z') {
        return new THREE.Vector3(0, 0, 1);
      }
      return new THREE.Vector3(1, 0, 0);
    };

    const replaceOutlineGeometry = (positions) => {
      outline.geometry.dispose();
      const geometry = new LineSegmentsGeometry();
      geometry.setPositions(Array.from(positions));
      outline.geometry = geometry;
      const width = renderer.domElement.clientWidth || renderer.domElement.width || 1;
      const height = renderer.domElement.clientHeight || renderer.domElement.height || 1;
      outlineMaterial.resolution.set(width, height);
    };

    const clearPairs = () => {
      pairs.forEach(({ cap }) => {
        group.remove(cap);
        cap.geometry.dispose();
      });
      pairs = [];
    };

    const applyClippingMaterials = () => {
      geomGroup.traverse((object) => {
        if(!('material' in object)) {
          return;
        }
        const material = object.material;
        if(!material) {
          return;
        }
        const materials = Array.isArray(material) ? material : [material];
        materials.forEach((entry) => {
          if(!savedClippingPlanes.has(entry)) {
            savedClippingPlanes.set(entry, entry.clippingPlanes ? [...entry.clippingPlanes] : null);
          }
          entry.clippingPlanes = active ? [plane] : (savedClippingPlanes.get(entry) ?? null);
          entry.needsUpdate = true;
        });
      });
      if(!active) {
        savedClippingPlanes.clear();
      }
    };

    const sectionQuaternion = () => {
      const normal = axisVector(axis).multiplyScalar(flipped ? -1 : 1);
      return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    };

    /** Rebuilds the plane matrix from the selected axis and editor rotation. */
    const composeEditorTransform = () => {
      const position = new THREE.Vector3();
      matrix.decompose(position, new THREE.Quaternion(), new THREE.Vector3());
      const euler = new THREE.Euler(
        THREE.MathUtils.degToRad(editorRotation.x),
        THREE.MathUtils.degToRad(editorRotation.y),
        THREE.MathUtils.degToRad(editorRotation.z),
        'XYZ'
      );
      // Apply editor rotations in world-axis order, then orient the plane's
      // local +Z normal to the selected section axis. Applying the base
      // orientation first makes X/Z controls swap meaning for an X-normal cut.
      const rotation = new THREE.Quaternion().setFromEuler(euler).multiply(sectionQuaternion());
      matrix.compose(position, rotation, new THREE.Vector3(1, 1, 1));
    };

    const updatePlaneFromMatrix = () => {
      const position = new THREE.Vector3();
      const rotation = new THREE.Quaternion();
      matrix.decompose(position, rotation, new THREE.Vector3());
      const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(rotation).normalize();
      plane.setFromNormalAndCoplanarPoint(normal, position);
    };

    /** @returns {THREE.Quaternion} Current world rotation of the cut plane. */
    const getPlaneRotation = () => {
      const rotation = new THREE.Quaternion();
      matrix.decompose(new THREE.Vector3(), rotation, new THREE.Vector3());
      return rotation;
    };

    /**
     * Returns unique world-space line segments where a transformed mesh crosses
     * the active plane. Coplanar triangle faces are deliberately ignored: they
     * do not describe a boundary of the section.
     * @param {THREE.Mesh} source
     * @returns {THREE.Vector3[][]}
     */
    const collectIntersectionSegments = (source) => {
      const geometry = source.geometry;
      const positions = geometry.getAttribute('position');
      if(!positions) {
        return [];
      }
      const indices = geometry.index;
      const count = indices ? indices.count : positions.count;
      const transform = source.matrixWorld;
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const localPlane = plane.clone().applyMatrix4(new THREE.Matrix4().copy(transform).invert());
      // Intersections are computed before the object transform. Keep the
      // tolerances relative to the local mesh when working below one unit.
      if(!geometry.boundingBox) {
        geometry.computeBoundingBox();
      }
      const size = Math.min(1, geometry.boundingBox.getSize(new THREE.Vector3()).length());
      if(size === 0) {
        return [];
      }
      const epsilon = size * 1.0e-10;
      const mergeDistanceSquared = (size * 1.0e-6) ** 2;
      const segments = [];
      const segmentKeys = new Set();
      const keyForPoint = (point) => [point.x, point.y, point.z]
        .map((value) => Math.round(value * 1.0e7 / size)).join(':');
      const addHit = (hits, point) => {
        if(!hits.some((candidate) => candidate.distanceToSquared(point) < mergeDistanceSquared)) {
          hits.push(point.clone());
        }
      };
      for(let index = 0; index + 2 < count; index += 3) {
        const ia = indices ? indices.getX(index) : index;
        const ib = indices ? indices.getX(index + 1) : index + 1;
        const ic = indices ? indices.getX(index + 2) : index + 2;
        a.fromBufferAttribute(positions, ia);
        b.fromBufferAttribute(positions, ib);
        c.fromBufferAttribute(positions, ic);
        const da = localPlane.distanceToPoint(a);
        const db = localPlane.distanceToPoint(b);
        const dc = localPlane.distanceToPoint(c);
        // A section boundary must have mesh area on both sides of the plane.
        // Keep the strict-side test, but allow a vertex on the plane when the
        // other two vertices are on opposite sides. Rocket-body and fuselage
        // stations commonly put an entire ring exactly on the editor plane;
        // rejecting those zero-distance vertices would erase that section.
        const hasPositive = da > epsilon || db > epsilon || dc > epsilon;
        const hasNegative = da < -epsilon || db < -epsilon || dc < -epsilon;
        const onPlaneCount = [da, db, dc].filter((distance) => Math.abs(distance) <= epsilon).length;
        // A pair of adjacent vertices may lie exactly on a station plane.
        // That edge is still the section boundary even when the triangle lies
        // entirely on one retained side of the plane.
        if(!hasPositive && !hasNegative || (!hasPositive || !hasNegative) && onPlaneCount < 2) {
          continue;
        }
        const hits = [];
        const edge = (first, second, firstDistance, secondDistance) => {
          if(firstDistance * secondDistance < 0) {
            addHit(hits, first.clone().lerp(second, firstDistance / (firstDistance - secondDistance)));
          } else if(Math.abs(firstDistance) <= epsilon && Math.abs(secondDistance) <= epsilon) {
            addHit(hits, first);
            addHit(hits, second);
          } else if(Math.abs(firstDistance) <= epsilon && Math.abs(secondDistance) > epsilon) {
            addHit(hits, first);
          } else if(Math.abs(secondDistance) <= epsilon && Math.abs(firstDistance) > epsilon) {
            addHit(hits, second);
          }
        };
        edge(a, b, da, db);
        edge(b, c, db, dc);
        edge(c, a, dc, da);
        if(hits.length !== 2 || hits[0].distanceToSquared(hits[1]) < mergeDistanceSquared) {
          continue;
        }
        const key = [keyForPoint(hits[0]), keyForPoint(hits[1])].sort().join('|');
        if(!segmentKeys.has(key)) {
          segmentKeys.add(key);
          segments.push(hits.map((point) => point.clone().applyMatrix4(transform)));
        }
      }
      return segments;
    };

    /**
     * Joins triangle intersection segments into closed section boundaries.
     * @param {THREE.Vector3[][]} segments
     * @param {number} size Reference length in world units for joining endpoints.
     * @returns {THREE.Vector3[][]}
     */
    const makeIntersectionLoops = (segments, size) => {
      if(segments.length === 0) {
        return [];
      }
      const nodes = [];
      const nodeMap = new Map();
      const edges = [];
      const adjacency = [];
      const pointKey = (point) => [point.x, point.y, point.z]
        .map((value) => Math.round(value * 1.0e7 / size)).join(':');
      const getNode = (point) => {
        const key = pointKey(point);
        if(!nodeMap.has(key)) {
          nodeMap.set(key, nodes.length);
          nodes.push(point.clone());
          adjacency.push([]);
        }
        return nodeMap.get(key);
      };
      const edgeKeys = new Set();
      segments.forEach(([first, second]) => {
        const a = getNode(first);
        const b = getNode(second);
        const key = [a, b].sort((left, right) => left - right).join('|');
        if(a === b || edgeKeys.has(key)) {
          return;
        }
        edgeKeys.add(key);
        const edgeIndex = edges.length;
        edges.push([a, b]);
        adjacency[a].push(edgeIndex);
        adjacency[b].push(edgeIndex);
      });
      const visited = new Set();
      const loops = [];
      edges.forEach((edge, edgeIndex) => {
        if(visited.has(edgeIndex)) {
          return;
        }
        const start = edge[0];
        let current = start;
        let previousEdge = -1;
        const loop = [];
        let closed = false;
        while(loop.length <= edges.length + 1) {
          loop.push(nodes[current].clone());
          const nextEdge = adjacency[current].find((candidate) => candidate !== previousEdge
            && !visited.has(candidate));
          if(nextEdge === undefined) {
            break;
          }
          visited.add(nextEdge);
          const next = edges[nextEdge][0] === current ? edges[nextEdge][1] : edges[nextEdge][0];
          previousEdge = nextEdge;
          current = next;
          if(current === start) {
            closed = true;
            break;
          }
        }
        if(closed && loop.length >= 3) {
          loops.push(loop);
        }
      });
      return loops;
    };

    const pointInLoop = (point, loop) => {
      let inside = false;
      for(let index = 0, previous = loop.length - 1; index < loop.length; previous = index++) {
        const currentPoint = loop[index];
        const previousPoint = loop[previous];
        if((currentPoint.y > point.y) !== (previousPoint.y > point.y)
          && point.x < (previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)
            / (previousPoint.y - currentPoint.y) + currentPoint.x) {
          inside = !inside;
        }
      }
      return inside;
    };

    /**
     * Triangulates exact section loops in plane-local coordinates. This keeps
     * hatch fragments inside the actual cross-section for arbitrary object and
     * plane rotations, including hollow sections.
     * @param {THREE.Vector3[][]} segments
     * @param {THREE.Quaternion} rotation
     * @param {number} size Reference length in world units.
     * @returns {THREE.BufferGeometry}
     */
    const buildCapGeometry = (segments, rotation, size) => {
      const origin = plane.projectPoint(new THREE.Vector3(), new THREE.Vector3());
      const u = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
      const v = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
      const intersectionLoops = makeIntersectionLoops(segments, size);
      const loops = intersectionLoops.map((loop) => loop.map((point) => {
        const offset = point.clone().sub(origin);
        return new THREE.Vector2(offset.dot(u), offset.dot(v));
      })).filter((loop) => Math.abs(THREE.ShapeUtils.area(loop)) > size ** 2 * 1.0e-10);
      const infos = loops.map((loop) => ({ loop, area: Math.abs(THREE.ShapeUtils.area(loop)), parent: null }));
      infos.forEach((info) => {
        info.parent = infos.filter((candidate) => candidate !== info
          && candidate.area > info.area && pointInLoop(info.loop[0], candidate.loop))
          .sort((left, right) => left.area - right.area)[0] ?? null;
      });
      const depthOf = (info) => info.parent ? depthOf(info.parent) + 1 : 0;
      const positions = [];
      const indices = [];
      infos.filter((info) => depthOf(info) % 2 === 0).forEach((outer) => {
        const holes = infos.filter((candidate) => candidate.parent === outer && depthOf(candidate) % 2 === 1);
        const contours = [outer.loop, ...holes.map((hole) => hole.loop)];
        const offset = positions.length / 3;
        contours.forEach((contour) => contour.forEach((point) => positions.push(point.x, point.y, 0)));
        THREE.ShapeUtils.triangulateShape(outer.loop.map((point) => point.clone()),
          holes.map((hole) => hole.loop.map((point) => point.clone())))
          .forEach(([a, b, c]) => indices.push(offset + a, offset + b, offset + c));
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      if(positions.length > 0) {
        geometry.computeVertexNormals();
      }
      return geometry;
    };

    /** Rebuilds exact cap meshes after a source mesh or transform changes. */
    const rebuild = () => {
      if(!active) {
        return;
      }
      clearPairs();
      let renderOrder = 20;
      getVisibleMeshes().forEach((source) => {
        if(!source.geometry?.getAttribute('position')) {
          return;
        }
        source.updateWorldMatrix(true, false);
        const bounds = new THREE.Box3().setFromObject(source);
        if(bounds.isEmpty()) {
          return;
        }
        const cap = new THREE.Mesh(new THREE.BufferGeometry(), hatchMaterials[renderOrder % hatchMaterials.length]);
        cap.renderOrder = renderOrder;
        cap.frustumCulled = false;
        group.add(cap);
        pairs.push({ source, cap, bounds });
        renderOrder += 1;
      });
      updateCuts();
    };

    /** Updates cap placement, visibility, and the exact cut outline. */
    const updateCuts = () => {
      if(!active) {
        return;
      }
      const rotation = getPlaneRotation();
      const outlineSegments = [];
      let size = 1;

      /** @type {{source: THREE.Mesh; cap: THREE.Mesh; bounds: THREE.Box3} | null} */
      let capPair = null;
      pairs.forEach((pair) => {
        const { source, cap, bounds } = pair;
        source.updateWorldMatrix(true, false);
        bounds.setFromObject(source);
        const visible = source.visible && !bounds.isEmpty() && plane.intersectsBox(bounds);
        cap.visible = false;
        if(!visible) {
          return;
        }
        const segments = collectIntersectionSegments(source);
        if(segments.length) {
          size = Math.min(size, bounds.getSize(new THREE.Vector3()).length());
        }
        outlineSegments.push(...segments);
        capPair ??= pair;
      });
      if(capPair) {
        capPair.cap.geometry.dispose();
        capPair.cap.geometry = buildCapGeometry(outlineSegments, rotation, size);
        capPair.cap.visible = capPair.cap.geometry.getAttribute('position')?.count > 0
          && (capPair.cap.geometry.index?.count ?? 0) > 0;
        capPair.cap.position.copy(plane.projectPoint(new THREE.Vector3(), new THREE.Vector3()));
        capPair.cap.quaternion.copy(rotation);
        capPair.cap.scale.set(1, 1, 1);
      }
      const segments = [];
      outlineSegments.forEach(([first, second]) => segments.push(...first.toArray(), ...second.toArray()));
      replaceOutlineGeometry(new Float32Array(segments));
      outline.visible = active;
    };

    /**
     * Moves and rotates the section plane.
     * @param {THREE.Matrix4} nextMatrix Plane transform; local +Z is its normal.
     */
    const setMatrix = (nextMatrix) => {
      matrix.copy(nextMatrix);
      const rotation = new THREE.Quaternion();
      matrix.decompose(new THREE.Vector3(), rotation, new THREE.Vector3());
      const relativeRotation = rotation.multiply(sectionQuaternion().invert());
      const euler = new THREE.Euler().setFromQuaternion(relativeRotation, 'XYZ');
      editorRotation = {
        x: THREE.MathUtils.radToDeg(euler.x),
        y: THREE.MathUtils.radToDeg(euler.y),
        z: THREE.MathUtils.radToDeg(euler.z)
      };
      updatePlaneFromMatrix();
      if(active) {
        updateCuts();
      }
      window.dispatchEvent(new CustomEvent('webvsp:cross-section-change'));
    };

    /**
     * Positions a section plane through the visible model center.
     * @param {SectionAxis} nextAxis
     */
    const setAxis = (nextAxis) => {
      axis = nextAxis;
      composeEditorTransform();
      updatePlaneFromMatrix();
      if(active) {
        updateCuts();
      }
    };

    /** Flips the retained side of the section. */
    const flip = () => {
      flipped = !flipped;
      composeEditorTransform();
      updatePlaneFromMatrix();
      if(active) {
        updateCuts();
      }
    };

    /**
     * Sets the plane origin in world coordinates.
     * @param {{x: number; y: number; z: number}} position
     */
    const setPosition = (position) => {
      const rotation = new THREE.Quaternion();
      matrix.decompose(new THREE.Vector3(), rotation, new THREE.Vector3());
      matrix.compose(new THREE.Vector3(position.x, position.y, position.z), rotation, new THREE.Vector3(1, 1, 1));
      updatePlaneFromMatrix();
      if(active) {
        updateCuts();
      }
    };

    /**
     * Sets Euler rotation in degrees for the plane transform.
     * @param {{x: number; y: number; z: number}} rotation
     */
    const setRotation = (rotation) => {
      editorRotation = {
        x: Number.isFinite(rotation.x) ? rotation.x : editorRotation.x,
        y: Number.isFinite(rotation.y) ? rotation.y : editorRotation.y,
        z: Number.isFinite(rotation.z) ? rotation.z : editorRotation.z
      };
      composeEditorTransform();
      updatePlaneFromMatrix();
      if(active) {
        updateCuts();
      }
    };

    /** Centers the plane on the visible geometry without changing its normal. */
    const centerOnVisibleGeometry = () => {
      const bounds = getVisibleBounds();
      const center = bounds ? bounds.getCenter(new THREE.Vector3()) : new THREE.Vector3();
      setPosition(center);
    };

    /**
     * Returns the world-space bounds of the currently visible source meshes.
     * @returns {THREE.Box3 | null}
     */
    const getVisibleBounds = () => {
      const bounds = new THREE.Box3();
      getVisibleMeshes().forEach((mesh) => {
        mesh.updateWorldMatrix(true, false);
        bounds.union(new THREE.Box3().setFromObject(mesh));
      });
      return bounds.isEmpty() ? null : bounds;
    };

    /**
     * Returns padded world-space position limits for the section controls.
     * @returns {SectionPositionRanges}
     */
    const getPositionRanges = () => {
      const bounds = getVisibleBounds();
      if(!bounds) {
        return {
          x: { min: -100, max: 100 },
          y: { min: -100, max: 100 },
          z: { min: -100, max: 100 }
        };
      }
      const size = bounds.getSize(new THREE.Vector3());
      const margin = Math.max(size.x, size.y, size.z) * 0.1 || 1;
      return {
        x: { min: bounds.min.x - margin, max: bounds.max.x + margin },
        y: { min: bounds.min.y - margin, max: bounds.max.y + margin },
        z: { min: bounds.min.z - margin, max: bounds.max.z + margin }
      };
    };

    /** Opens the transient inspector. */
    const open = () => {
      active = true;
      renderer.localClippingEnabled = true;
      editorRotation = { x: 0, y: 0, z: 0 };
      setAxis(axis);
      centerOnVisibleGeometry();
      applyClippingMaterials();
      rebuild();
      group.visible = true;
    };

    /** Closes the inspector and restores each material's previous clipping state. */
    const close = () => {
      if(!active) {
        group.visible = false;
        return;
      }
      active = false;
      group.visible = false;
      applyClippingMaterials();
      renderer.localClippingEnabled = false;
      clearPairs();
      replaceOutlineGeometry(new Float32Array());
    };

    /** Refreshes section geometry after a model mesh, material, or transform changes. */
    const refresh = () => {
      if(active) {
        applyClippingMaterials();
        rebuild();
      }
    };

    /** @returns {SectionState} */
    const getState = () => {
      const position = new THREE.Vector3();
      matrix.decompose(position, new THREE.Quaternion(), new THREE.Vector3());
      return {
        active,
        axis,
        flipped,
        position: { x: position.x, y: position.y, z: position.z },
        rotation: { ...editorRotation }
      };
    };

    setAxis('x');

    return {
      group,
      open,
      close,
      refresh,
      rebuild,
      setMatrix,
      getMatrix: () => matrix.clone(),
      setAxis,
      setPosition,
      setRotation,
      flip,
      centerOnVisibleGeometry,
      getPositionRanges,
      getState
    };
  }
}

export const { createSceneCrossSection } = WEBVSP_SCENE_CROSS_SECTION;
