/**
 * @file Exercises geometry creation and primitive design controls through the editor.
 * @license LGPL-3.0-or-later
 */

import { measureCoordinates } from '../shape-measurement.js';
import * as THREE from 'three';

const primitiveInputs = {
  box: [['design-box-length', 8, 9], ['design-box-breadth', 9, 10], ['design-box-height', 4, 5]],
  sphere: [['design-sphere-radius', 2, 3]],
  cylinder: [['design-cylinder-length', 8, 9], ['design-cylinder-diameter', 2, 4]],
  cone: [['design-cone-height', 6, 7], ['design-cone-diameter', 3, 4]],
  disk: [['design-disk-diameter', 4, 5]],
  plane: [['design-plane-width', 6, 7], ['design-plane-height', 4, 5]],
  ellipsoid: [['design-ellipsoid-a', 2, 3], ['design-ellipsoid-b', 2, 3], ['design-ellipsoid-c', 2, 3]],
  pod: [['design-pod-length', 12, 13], ['design-pod-fine-ratio', 6, 7]],
  duct: [
    ['duct-spine-width', 4, 5], ['duct-spine-height', 3, 4], ['duct-spine-shape', 0.2, 0.4],
    ['duct-airfoil-chord', 3, 4], ['duct-airfoil-thickness', 0.23, 0.3],
    ['duct-airfoil-camber', 0.03, 0.04], ['duct-airfoil-camber-loc', 0.5, 0.6]
  ]
};

const primitiveDesignReaders = {
  box: (geometry, id) => geometry.getBoxDesignParams(id),
  sphere: (geometry, id) => geometry.getSphereDesignParams(id),
  cylinder: (geometry, id) => geometry.getCylinderDesignParams(id),
  cone: (geometry, id) => geometry.getConeDesignParams(id),
  disk: (geometry, id) => geometry.getDiskDesignParams(id),
  plane: (geometry, id) => geometry.getPlaneDesignParams(id),
  ellipsoid: (geometry, id) => geometry.getEllipsoidDesignParams(id),
  pod: (geometry, id) => geometry.getPodDesignParams(id),
  duct: (geometry, id) => geometry.getDuctDesignParams(id)
};

const primitiveValueReaders = {
  sphere: { 'design-sphere-radius': (design) => design.radius },
  box: {
    'design-box-length': (design) => design.length,
    'design-box-breadth': (design) => design.breadth,
    'design-box-height': (design) => design.height
  },
  cylinder: {
    'design-cylinder-length': (design) => design.length,
    'design-cylinder-diameter': (design) => design.diameter
  },
  cone: {
    'design-cone-height': (design) => design.height,
    'design-cone-diameter': (design) => design.diameter
  },
  disk: {
    'design-disk-diameter': (design) => design.diameter
  },
  plane: {
    'design-plane-width': (design) => design.width,
    'design-plane-height': (design) => design.height
  },
  ellipsoid: {
    'design-ellipsoid-a': (design) => design.aRadius,
    'design-ellipsoid-b': (design) => design.bRadius,
    'design-ellipsoid-c': (design) => design.cRadius
  },
  pod: {
    'design-pod-length': (design) => design.length,
    'design-pod-fine-ratio': (design) => design.fineRatio
  },
  duct: {
    'duct-spine-width': (design) => design.spine.width,
    'duct-spine-height': (design) => design.spine.height,
    'duct-spine-shape': (design) => design.spine.shape,
    'duct-airfoil-chord': (design) => design.airfoil.chord,
    'duct-airfoil-thickness': (design) => design.airfoil.thickness,
    'duct-airfoil-camber': (design) => design.airfoil.camber,
    'duct-airfoil-camber-loc': (design) => design.airfoil.camberLoc
  }
};

/**
 * Exercises primitive dimensions and checks the rendered shape and saved data.
 */
class WEBVSP_GEOMETRY_TESTS {

  /**
   * Reads the rendered mesh coordinates for the geometry comparison.
   * @param {object} geometry
   * @returns {number[]}
   */
  static positions(geometry) {
    return [...geometry.getAttribute('position').array];
  }

  /**
   * Check both sides of each cylinder rim. The caps must shade as planes and
   * the wall normals must remain radial all the way to the ends.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {THREE.BufferGeometry} mesh Local cylinder mesh.
   * @returns {void}
   */
  static assertCylinderNormals(gui, mesh) {
    const position = mesh.getAttribute('position');
    const normal = mesh.getAttribute('normal');
    const indices = mesh.getIndex().array;
    const caps = new Set();
    for(let i = 0; i < indices.length; i += 3) {
      const x = position.getX(indices[i]);
      const cap = x === position.getX(indices[i + 1]) && x === position.getX(indices[i + 2]);
      if(cap) {
        caps.add(x);
      }
      for(let j = i; j < i + 3; j += 1) {
        const vertex = indices[j];
        if(cap) {
          gui.closeTo(normal.getX(vertex), x === 0 ? -1 : 1, 'Outward flat cylinder cap', 1e-6);
        } else {
          const y = position.getY(vertex);
          const z = position.getZ(vertex);
          const radius = Math.hypot(y, z);
          gui.closeTo(normal.getX(vertex), 0, 'No rounding at cylinder rim', 1e-6);
          gui.closeTo(normal.getY(vertex), y / radius, 'Radial cylinder wall normal Y', 1e-6);
          gui.closeTo(normal.getZ(vertex), z / radius, 'Radial cylinder wall normal Z', 1e-6);
        }
      }
    }
    gui.equal(caps.size, 2, 'Cylinder has two flat caps');
  }

  /**
   * Measures a rendered mesh and rejects the common false-positive case where a
   * renderer exposes finite vertices but no useful surface.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {string} id Geometry node identifier.
   * @param {string} label Assertion label.
   * @returns {Promise<{mesh: any; points: {min: number[]; max: number[]}; extents: number[]}>}
   * Measured mesh buffers and axis-aligned extents.
   */
  static async measureShapeMesh(gui, id, label) {
    const mesh = await gui.validMesh(id, label);
    const position = mesh.getAttribute('position');
    const points = measureCoordinates(position.array, 3);
    const extents = points.max.map((value, axis) => value - points.min[axis]);
    gui.ok(extents.some((extent) => extent > 0), label + ' has no geometric extent');

    const indices = mesh.getIndex().array;
    const areaThreshold = Math.max(...extents) ** 4 * 1e-20;
    let nondegenerate = 0;
    for(let index = 0; index < indices.length; index += 3) {
      const ia = indices[index];
      const ib = indices[index + 1];
      const ic = indices[index + 2];
      const ab = [position.getX(ib) - position.getX(ia), position.getY(ib) - position.getY(ia),
        position.getZ(ib) - position.getZ(ia)];
      const ac = [position.getX(ic) - position.getX(ia), position.getY(ic) - position.getY(ia),
        position.getZ(ic) - position.getZ(ia)];
      const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0]];
      const areaSquared = cross[0] ** 2 + cross[1] ** 2 + cross[2] ** 2;
      if(areaSquared > areaThreshold) {
        nondegenerate += 1;
      }
    }
    gui.ok(nondegenerate >= indices.length / 6, label + ' is mostly degenerate triangles');
    return { mesh, points, extents };
  }

  /**
   * Checks dimensions and orientation against each primitive's documented model
   * convention. These checks intentionally use measurements from the real
   * Three.js geometry, not only the values stored in the editor state.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {string} id Geometry node identifier.
   * @param {string} type Geometry type.
   * @param {{extents: number[]}} measured Measured mesh result.
   * @returns {void}
   */
  static assertDefaultShapeContract(gui, id, type, measured) {
    const entry = gui.app.geometry.getGeometryEntry(id);
    const extent = (axis) => measured.extents[axis];
    const closeExtent = (axis, expected, label) => gui.closeTo(extent(axis), expected, label,
      2e-4 + 1e-5 * Math.abs(expected));
    gui.equal(entry.type, type, type + ' entry type matches its rendered geometry');
    switch(type) {
      case 'box': {
        const design = gui.app.geometry.getBoxDesignParams(id);
        closeExtent(0, design.length, 'Box length extent');
        closeExtent(1, design.breadth, 'Box breadth extent');
        closeExtent(2, design.height, 'Box height extent');
        gui.equal(measured.mesh.getAttribute('position').count, 24, 'Box has six independent quad faces');
        gui.equal(measured.mesh.getIndex().count, 36, 'Box has twelve triangles');
        break;
      }
      case 'sphere': {
        const { radius } = gui.app.geometry.getSphereDesignParams(id);
        for(const axis of [0, 1, 2]) {
          closeExtent(axis, 2 * radius, 'Sphere diameter');
        }
        break;
      }
      case 'cylinder': {
        const design = gui.app.geometry.getCylinderDesignParams(id);
        closeExtent(0, design.length, 'Cylinder axial extent');
        closeExtent(1, design.diameter, 'Cylinder lateral diameter');
        closeExtent(2, design.diameter, 'Cylinder vertical diameter');
        assertCylinderNormals(gui, measured.mesh);
        break;
      }
      case 'cone': {
        const design = gui.app.geometry.getConeDesignParams(id);
        closeExtent(0, design.height, 'Cone axial extent');
        closeExtent(1, design.diameter, 'Cone lateral diameter');
        closeExtent(2, design.diameter, 'Cone vertical diameter');
        break;
      }
      case 'disk': {
        const design = gui.app.geometry.getDiskDesignParams(id);
        closeExtent(0, 0, 'Disk remains planar in its axial direction');
        closeExtent(1, design.diameter, 'Disk lateral diameter');
        closeExtent(2, design.diameter, 'Disk vertical diameter');
        break;
      }
      case 'plane': {
        const { width, height } = gui.app.geometry.getPlaneDesignParams(id);
        closeExtent(0, width, 'Plane width');
        closeExtent(1, 0, 'Plane has no thickness');
        closeExtent(2, height, 'Plane height');
        gui.closeTo(measured.points.min[0], -width / 2, 'Plane is centered on X');
        gui.closeTo(measured.points.min[2], -height / 2, 'Plane is centered on Z');
        gui.equal(measured.mesh.getIndex().count, 6, 'Plane has two triangles');
        break;
      }
      case 'ellipsoid': {
        const design = gui.app.geometry.getEllipsoidDesignParams(id);
        closeExtent(0, 2 * design.aRadius, 'Ellipsoid longitudinal diameter');
        closeExtent(1, 2 * design.bRadius, 'Ellipsoid lateral diameter');
        closeExtent(2, 2 * design.cRadius, 'Ellipsoid vertical diameter');
        break;
      }
      case 'pod': {
        const design = gui.app.geometry.getPodDesignParams(id);
        closeExtent(0, design.length, 'Pod longitudinal extent');
        closeExtent(1, 2 * design.length / design.fineRatio, 'Pod lateral diameter');
        closeExtent(2, 2 * design.length / design.fineRatio, 'Pod vertical diameter');
        break;
      }
      case 'fuselage':
        closeExtent(0, entry.fuselage.design.length, 'Fuselage longitudinal extent');
        gui.ok(extent(1) > 0 && extent(2) > 0, 'Fuselage has a positive cross-section');
        break;
      case 'rocket-body': {
        const design = gui.app.geometry.getRocketBodyDesignParams(id);
        const profile = gui.app.geometry.getRocketBodyProfile(id);
        const maximumRadius = Math.max(...profile.stations.map((station) => station.radius));
        closeExtent(0, design.length, 'Rocket-body longitudinal extent');
        gui.ok(extent(1) >= 1.9 * maximumRadius, 'Rocket-body lateral diameter');
        gui.ok(extent(2) >= 1.9 * maximumRadius, 'Rocket-body vertical diameter');
        break;
      }
      case 'duct': {
        const design = gui.app.geometry.getDuctDesignParams(id);
        gui.ok(extent(0) >= design.airfoil.chord * 0.9, 'Duct preserves airfoil chord extent');
        gui.ok(extent(1) >= design.spine.width * 0.9, 'Duct preserves spine width extent');
        gui.ok(extent(2) >= design.spine.height * 0.9, 'Duct preserves spine height extent');
        break;
      }
      case 'wing':
        gui.ok(extent(0) > 0 && extent(1) > 0 && extent(2) > 0, 'Wing has three-dimensional extent');
        break;
      case 'bor': {
        const design = gui.app.geometry.getBorDesignParams(id);
        gui.ok(extent(0) > 0 && Math.max(extent(1), extent(2)) > design.diameter * 0.4,
          'Body-of-revolution has a measurable section and revolution diameter');
        break;
      }
      case 'prop': {
        const design = gui.app.geometry.getPropDesignParams(id);
        gui.ok(Math.max(...measured.extents) >= design.diameter * 0.4 && extent(0) > 0,
          'Propeller has blade or disk diameter extent');
        break;
      }
      case 'human':
        gui.ok(extent(0) > 0 && extent(1) > 0 && extent(2) > 0,
          'Human mesh has three-dimensional extent');
        gui.ok(gui.app.geometry.getHumanAnthropometricParams(id).volume > 0, 'Human volume is positive');
        break;
      case 'image': {
        const design = gui.app.geometry.getImageParams(id);
        closeExtent(0, design.width, 'Image width extent');
        closeExtent(1, 0, 'Image remains planar');
        closeExtent(2, design.height, 'Image height extent');
        break;
      }
      default:
        throw new Error('Missing measured shape contract for ' + type);
    }
  }

  /**
   * Compares the radius of every stored rocket station with the corresponding
   * rendered ring. Angular tessellation means the measured maximum can be
   * slightly below the analytic radius, so the tolerance is relative and small.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {any} mesh Rendered rocket geometry.
   * @param {number} length Rocket-body length.
   * @param {{stations: Array<{x: number; radius: number}>}} profile Rocket profile state.
   * @param {string} label Assertion label.
   * @returns {void}
   */
  static assertRocketStationRadii(gui, mesh, length, profile, label) {
    const position = mesh.getAttribute('position');
    profile.stations.forEach((station) => {
      const targetX = station.x * length;
      let actualRadius = 0;
      let matchingVertices = 0;
      for(let index = 0; index < position.count; index += 1) {
        if(Math.abs(position.getX(index) - targetX) < 1e-4) {
          matchingVertices += 1;
          actualRadius = Math.max(actualRadius, Math.hypot(position.getY(index), position.getZ(index)));
        }
      }
      gui.ok(matchingVertices > 0, label + ' is missing station x=' + station.x);
      gui.closeTo(actualRadius, station.radius, label + ' radius at x=' + station.x,
        0.03 + 0.05 * Math.max(1, station.radius));
    });
  }

  /**
   * Verifies the radius between stations, not just at station endpoints. This
   * catches a segment builder that accidentally repeats the destination radius
   * and produces the stepped nose seen in the viewport.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {any} mesh Rendered rocket geometry.
   * @param {number} length Rocket-body length.
   * @param {{stations: Array<{x: number; radius: number}>}} profile Rocket profile state.
   * @returns {void}
   */
  static assertRocketLinearInterpolation(gui, mesh, length, profile) {
    const position = mesh.getAttribute('position');
    profile.stations.slice(0, -1).forEach((from, index) => {
      const to = profile.stations[index + 1];
      const targetX = ((from.x + to.x) * 0.5) * length;
      const expectedRadius = (from.radius + to.radius) * 0.5;
      let actualRadius = 0;
      let matchingVertices = 0;
      for(let vertex = 0; vertex < position.count; vertex += 1) {
        if(Math.abs(position.getX(vertex) - targetX) < 1e-4) {
          matchingVertices += 1;
          actualRadius = Math.max(actualRadius, Math.hypot(position.getY(vertex), position.getZ(vertex)));
        }
      }
      gui.ok(matchingVertices > 0, 'Rocket linear segment is missing midpoint ' + index);
      gui.closeTo(actualRadius, expectedRadius, 'Rocket linear radius midpoint ' + index,
        0.03 + 0.05 * Math.max(1, expectedRadius));
    });
  }

  /**
   * Verifies the generated conical nose between its tip and editable shoulder.
   * This is deliberately measured from the rendered rings so a stepped or
   * duplicated destination section cannot pass by only matching station ends.
   * @param {import('./gui.js').WEBVSP_GUI} gui GUI test driver.
   * @param {any} mesh Rendered rocket geometry.
   * @param {number} length Rocket-body length.
   * @param {{noseLengthFrac: number; noseProfile: string}} design Rocket design state.
   * @param {{stations: Array<{radius: number}>}} profile Rocket profile state.
   * @returns {void}
   */
  static assertRocketNoseInterpolation(gui, mesh, length, design, profile) {
    const shoulder = profile.stations[0];
    const targetX = design.noseLengthFrac * 0.5 * length;
    const position = mesh.getAttribute('position');
    let actualRadius = 0;
    let matchingVertices = 0;
    for(let vertex = 0; vertex < position.count; vertex += 1) {
      if(Math.abs(position.getX(vertex) - targetX) < 1e-4) {
        matchingVertices += 1;
        actualRadius = Math.max(actualRadius, Math.hypot(position.getY(vertex), position.getZ(vertex)));
      }
    }
    gui.ok(matchingVertices > 0, 'Rocket nose is missing its conical midpoint');
    gui.closeTo(actualRadius, shoulder.radius * 0.5, 'Rocket conical nose midpoint radius', 0.03);
  }
}

const {
  positions,
  assertCylinderNormals,
  measureShapeMesh,
  assertDefaultShapeContract,
  assertRocketStationRadii,
  assertRocketLinearInterpolation,
  assertRocketNoseInterpolation
} = WEBVSP_GEOMETRY_TESTS;

export const geometryTests = [
  ['The geometry selector exposes every component', async (gui) => {
    await gui.panel('geom');
    const types = [...gui.control('#add-geometry-type').options].map(({ value }) => value);
    gui.equal(types.join(','), 'wing,fuselage,rocket-body,primitive,pod,duct,prop,bor,human,image,point-mass', 'Addable components');
    gui.choose('#add-geometry-type', 'primitive');
    const shapes = [...gui.control('#add-primitive-shape').options].map(({ value }) => value);
    gui.equal(shapes.join(','), 'box,sphere,cylinder,cone,disk,plane,ellipsoid', 'Primitive shapes');
    gui.choose('#add-geometry-type', 'wing');
    gui.ok(!gui.find('#add-primitive-shape'), 'The second selector only appears for Primitive');
  }],
  ['Primitive grouping keeps each shape independently available through the API', async (gui) => {
    const { commands } = gui.app;
    const shapes = ['box', 'sphere', 'cylinder', 'cone', 'disk', 'plane', 'ellipsoid'];
    const nodes = shapes.map((shape) => commands.addGeometry(shape));
    const snapshot = commands.getSnapshot();
    commands.applySnapshot(snapshot);
    for(const [index, node] of nodes.entries()) {
      const shape = shapes[index];
      const entry = commands.getGeometry(node.id);
      gui.equal(entry.type, shape, 'API shape type');
      gui.ok(snapshot.geometries[node.id][shape].design, 'Concrete project block for ' + shape);
      const measured = await measureShapeMesh(gui, node.id, shape);
      assertDefaultShapeContract(gui, node.id, shape, measured);
    }
  }],
  ['Primitive shape changes preserve component identity and shared dimensions', async (gui) => {
    const { id } = await gui.add('cylinder');
    gui.tab('xform');
    gui.enter('#xform-xloc', 12);
    gui.tab('mass');
    gui.enter('#mass-density', 2.5);
    gui.tab('design');
    gui.enter('#design-cylinder-length', 0.004);
    gui.enter('#design-cylinder-diameter', 0.002);
    const snapshot = () => gui.app.commands.getSnapshot();
    const original = snapshot().geometries[id];
    gui.choose('#design-primitive-shape', 'cone');
    gui.equal(gui.children().find((node) => node.id === id).type, 'cone', 'Tree type changed');
    gui.equal(snapshot().geometries[id].cone.design.height, 0.004, 'Cone retains cylinder length');
    gui.ok(!snapshot().geometries[id].cylinder, 'Replaced shape is absent from the file');
    gui.key('z', { ctrlKey: true });
    await gui.wait(() => snapshot().geometries[id]?.type === 'cylinder', 'Undo primitive change');
    gui.key('y', { ctrlKey: true });
    await gui.wait(() => snapshot().geometries[id]?.type === 'cone', 'Redo primitive change');
    gui.contextMenu(gui.row(id));
    gui.click('#menu-rename');
    gui.enter('#rename-input', 'Locating pin');
    gui.tab('design');
    for(const shape of ['box', 'plane', 'ellipsoid', 'cylinder', 'disk', 'sphere']) {
      gui.choose('#design-primitive-shape', shape);
      const data = snapshot().geometries[id];
      gui.equal(data.type, shape, 'Shape stored by its concrete name');
      gui.equal(data.xform.xLoc, 12, 'Transform retained');
      gui.equal(data.massProps.density, 2.5, 'Material density retained');
      if(shape === 'box') {
        gui.closeTo(data.massProps.volume, 0.004 * 0.002 ** 2, 'Recomputed box volume', 1e-14);
      }
      gui.equal(JSON.stringify(data.appearance), JSON.stringify(original.appearance), 'Appearance retained');
      const mesh = await measureShapeMesh(gui, id, shape);
      if(shape === 'plane') {
        gui.equal(data.plane.design.width, 0.004, 'Plane inherits the box length');
        gui.equal(data.plane.design.height, 0.002, 'Plane inherits the box height');
        gui.equal(data.massProps.volume, 0, 'Plane has no volume');
      }
      gui.closeTo(mesh.extents[2], 0.002, 'Vertical extent retained', 1e-9);
      gui.closeTo(mesh.extents[1], shape === 'plane' ? 0 : 0.002, 'Lateral extent', 1e-9);
    }
    gui.app.commands.applySnapshot(snapshot());
    gui.equal(gui.children().find((node) => node.id === id)?.label, 'Locating pin', 'Custom label retained');
    gui.tab('design');
    gui.equal(gui.control('#design-primitive-shape').value, 'sphere', 'Shape restored in the editor');
    gui.equal(Number(gui.control('#design-sphere-radius').value), 0.001, 'Sphere radius after reload');
    gui.equal(gui.app.commands.setPrimitiveShape(id, 'wing'), false, 'Cannot convert a primitive to a wing');
    gui.equal(gui.app.commands.setPrimitiveShape(id, 'cylinder'), true, 'Command uses the same shape conversion');
    gui.equal(gui.control('#design-primitive-shape').value, 'cylinder', 'Editor follows shape commands');
    gui.equal(gui.app.geometry.getCylinderDesignParams(id).diameter, 0.002, 'Command preserves the diameter');
  }],
  ...['wing', 'fuselage', 'rocket-body', 'box', 'sphere', 'cylinder', 'cone', 'disk', 'plane', 'ellipsoid', 'pod', 'duct', 'prop', 'bor', 'human', 'image']
    .map((type) => ['Add and render ' + type, async (gui) => {
      const node = await gui.add(type);
      gui.equal(node.type, type, 'Component type');
      gui.ok(gui.find(gui.row(node.id)), 'Component is missing from the tree');
      if(type === 'sphere') {
        gui.tab('design');
        gui.equal(gui.control('#design-primitive-shape').value, type, 'Design shows the added primitive');
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await gui.app.bridge.test.capturePage('primitive-sphere.png');
      }
      if(type === 'image') {
        gui.tab('image');
        const canvas = document.createElement('canvas');
        canvas.width = 8;
        canvas.height = 4;
        const context = canvas.getContext('2d');
        context.fillStyle = 'orange';
        context.fillRect(0, 0, canvas.width, canvas.height);
        const png = await new Promise((resolve) => canvas.toBlob(resolve));
        gui.upload('label[for="image-file"]', '#image-file', new File([png], 'reference.png', { type: 'image/png' }));
        await gui.wait(() => gui.find('#image-file-name')?.textContent === 'reference.png', 'imported image name');
        const read = () => gui.app.geometry.getImageParams(node.id);
        gui.closeTo(read().imageAspect, 2, 'Imported image aspect ratio');
        await gui.editPair('#image-width', 12, 14, () => read().width);
        gui.closeTo(read().height, 7, 'Image height with aspect lock');
        gui.enter('#image-width', 0.0004);
        const small = await measureShapeMesh(gui, node.id, type);
        gui.closeTo(small.extents[0], 0.0004, 'Small image width', 1e-10);
        gui.closeTo(small.extents[2], 0.0002, 'Small image height with aspect lock', 1e-10);
        gui.enter('#image-width', 14);
        gui.click('#image-keep-aspect');
        gui.equal(read().keepAspect, false, 'Image aspect lock disabled');
        await gui.editPair('#image-height', 8, 9, () => read().height);
        gui.closeTo(read().width, 14, 'Independent image width');
      }
      const measured = await measureShapeMesh(gui, node.id, type);
      assertDefaultShapeContract(gui, node.id, type, measured);
    }]),
  ...Object.entries(primitiveInputs).map(([type, fields]) => ['Edit ' + type + ' with number and range controls', async (gui) => {
    const { id } = await gui.add(type);
    gui.click(gui.row(id));
    gui.tab('design');
    let before = positions(await gui.mesh(id));
    for(const [field, typed, slid] of fields) {
      const reader = primitiveValueReaders[type]?.[field];
      const designReader = primitiveDesignReaders[type];
      const readValue = reader && designReader
        ? () => reader(designReader(gui.app.geometry, id))
        : null;
      await gui.editPair('#' + field, typed, slid, readValue, async () => {
        const geometry = await gui.validMesh(id, type);
        const after = positions(geometry);
        gui.ok(after.length !== before.length || after.some((position, i) => position !== before[i]), field + ' left the rendered mesh unchanged');
        before = after;
      });
    }
    if(type === 'duct') {
      gui.click('#duct-airfoil-invert');
      const after = positions(await gui.mesh(id));
      gui.ok(after.some((position, i) => position !== before[i]), 'Duct inversion left the rendered mesh unchanged');
    }
  }]),
  ...[
    ['box', [0.002, 0.001, 0.003], [0.002, 0.001, 0.003]],
    ['sphere', [0.00025], [0.0005, 0.0005, 0.0005]],
    ['cylinder', [0.002, 0.001], [0.002, 0.001, 0.001]],
    ['cone', [0.002, 0.001], [0.002, 0.001, 0.001]],
    ['disk', [0.00025], [0, 0.00025, 0.00025]],
    ['plane', [0.000002, 0.000001], [0.000002, 0, 0.000001]],
    ['ellipsoid', [0.002, 0.001, 0.003], [0.004, 0.002, 0.006]],
    ['pod', [0.003, 6], [0.003, 0.001, 0.001]]
  ].map(([type, values, expected]) => ['Small dimensions survive editing and reload for ' + type, async (gui) => {
    const { id } = await gui.add(type);
    gui.tab('design');
    const fields = primitiveInputs[type];
    values.forEach((value, index) => gui.enter('#' + fields[index][0], value));
    const first = '#' + fields[0][0];
    for(const invalid of [0, -1]) {
      gui.enter(first, invalid);
      gui.equal(Number(gui.find(first).value), values[0], 'Invalid size restores the last positive value');
    }
    for(const stage of ['edited', 'reloaded']) {
      if(stage === 'reloaded') {
        gui.app.commands.applySnapshot(gui.app.commands.getSnapshot());
      }
      const design = primitiveDesignReaders[type](gui.app.geometry, id);
      const measured = await measureShapeMesh(gui, id, type);
      values.forEach((value, index) => gui.equal(primitiveValueReaders[type][fields[index][0]](design), value,
        stage + ' ' + fields[index][0]));
      expected.forEach((size, axis) => gui.closeTo(measured.extents[axis], size, stage + ' axis ' + axis, 1e-9));
      if(type === 'cylinder') {
        assertCylinderNormals(gui, measured.mesh);
      }
      if(type === 'plane') {
        gui.closeTo(gui.app.geometry.getMassProps(id).area, values[0] * values[1], 'Single sheet area', 1e-18);
      } else if(type !== 'disk') {
        const { total } = gui.app.commands.analyzeMassProperties({ scale: 1e-5, targetMass: 1 });
        gui.ok(total.mesh.watertight && total.volume > 0, type + ' remains a closed solid in small output units');
        if(type !== 'pod') {
          const fraction = type === 'cone' ? 0.25 : 0.5;
          gui.closeTo(total.centerOfMass[0], expected[0] * fraction * 1e-5, type + ' centroid', 1e-14);
        }
      }
    }
  }]),
  ['Plane uses shell mass and ordinary materials without an image', async (gui) => {
    const { id } = await gui.add('plane');
    gui.tab('mass');
    gui.choose('#mass-source', 'area');
    gui.enter('#mass-area', 2);
    const { total } = gui.app.commands.analyzeMassProperties({ scale: 1 });
    gui.equal(total.mesh.watertight, false, 'A plane is an open surface');
    gui.equal(total.volume, 0, 'A plane encloses no volume');
    gui.equal(total.surfaceArea, 15, 'Plane area counted once');
    gui.equal(total.mass, 30, 'Shell mass uses surface density');
    const saved = gui.app.commands.getSnapshot().geometries[id];
    gui.ok(saved.appearance.material && !saved.image, 'Independent plane material without an image block');
  }],
  ['Small wing dimensions retain a pointed tip and uniform scale', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('design');
    gui.enter('#plan-span', 0.003);
    gui.enter('#plan-root-chord', 0.002);
    gui.enter('#plan-tip-chord', 0);
    gui.tab('xform');
    gui.enter('#xform-scale', 0.0005);
    gui.app.commands.applySnapshot(gui.app.commands.getSnapshot());
    const { wing, xform } = gui.app.commands.getGeometry(id);
    gui.equal(wing.plan.rootChord, 0.002, 'Root chord');
    gui.equal(wing.plan.tipChord, 0, 'Pointed wing tip');
    gui.equal(xform.scale, 0.0005, 'Small transform scale');
    const measured = await measureShapeMesh(gui, id, 'wing');
    gui.closeTo(measured.extents[1], 0.003, 'Small span', 1e-9);
    const meshes = gui.app.scene.modules.visibility.getVisibleMeshes().filter((mesh) => mesh.userData.nodeId === id);
    gui.equal(meshes.length, 2, 'Only wing halves are pickable after reload');
    const report = gui.app.commands.analyzeMassProperties({ componentIds: [id] });
    gui.equal(report.components[0].instances.length, 2, 'Section guides do not contribute to mass');
  }],
  ['Small fuselage and rocket retain length and thin walls', async (gui) => {
    const { id: fuselage } = await gui.add('fuselage');
    gui.tab('design');
    gui.enter('#design-length', 0.004);
    gui.choose('#design-surface-type', 'thin');
    gui.tab('xsec');
    for(const index of [2, 3, 4]) {
      gui.enter('#xsec-index', index);
      gui.enter('#xsec-width', 0.0005);
      gui.enter('#xsec-height', 0.0006);
    }
    const outer = await gui.validMesh(fuselage);
    gui.enter('#xsec-wall-thickness', 2e-7);
    const { id: rocket } = await gui.add('rocket-body');
    gui.tab('design');
    gui.enter('#rocket-design-length', 0.003);
    gui.tab('xsec');
    for(const index of [1, 2]) {
      gui.enter('#rocket-station-index', index);
      gui.enter('#rocket-station-radius', 0.0002);
      gui.enter('#rocket-station-thickness', 2e-7);
    }
    gui.app.commands.applySnapshot(gui.app.commands.getSnapshot());
    const body = await measureShapeMesh(gui, fuselage, 'thin fuselage');
    gui.closeTo(body.extents[0], 0.004, 'Small fuselage length', 1e-9);
    gui.ok(body.mesh.getAttribute('position').count > outer.getAttribute('position').count,
      'Sub-microunit wall generates an inner skin');
    const tube = await measureShapeMesh(gui, rocket, 'thin rocket');
    gui.closeTo(tube.extents[0], 0.003, 'Small rocket length', 1e-9);
    gui.closeTo(tube.extents[1], 0.0004, 'Small rocket diameter', 1e-9);
  }],
  ['Small duct and propeller preserve their proportions after reload', async (gui) => {
    const { id: duct } = await gui.add('duct');
    const original = await measureShapeMesh(gui, duct, 'duct');
    gui.tab('design');
    for(const field of ['spine-width', 'spine-height', 'airfoil-chord']) {
      gui.enter('#duct-' + field, 0.0002);
    }
    const { id: prop } = await gui.add('prop');
    gui.tab('design');
    gui.enter('#prop-diameter', 0.004);
    gui.tab('modify');
    gui.enter('#propsec-scale', 0.002);
    gui.app.commands.applySnapshot(gui.app.commands.getSnapshot());
    const small = await measureShapeMesh(gui, duct, 'small duct');
    original.extents.forEach((value, axis) =>
      gui.closeTo(small.extents[axis], value * 0.0002, 'Scaled duct axis ' + axis, 1e-9));
    const sections = gui.app.geometry.getPropSectionState(prop);
    gui.equal(sections.sections[sections.activeIndex].transform.scale, 0.002, 'Small blade section scale');
    const blades = await measureShapeMesh(gui, prop, 'small propeller');
    gui.ok(Math.max(...blades.extents) < 0.005, 'Blade dimensions follow the propeller diameter');
    gui.click(gui.row(prop));
    gui.tab('design');
    gui.choose('#prop-mode', 'disk');
    const disk = await measureShapeMesh(gui, prop, 'small propeller disk');
    gui.closeTo(disk.extents[1], 0.004, 'Small propeller disk diameter', 1e-9);
  }],
  ['Small cylinder fits in both camera modes and retains its volume away from the origin', async (gui) => {
    const { id } = await gui.add('cylinder');
    gui.tab('design');
    gui.enter('#design-cylinder-length', 2e-6);
    gui.enter('#design-cylinder-diameter', 1e-6);
    gui.click('#cross-section-toggle');
    try {
      const section = gui.app.scene.modules.crossSection;
      gui.ok(section.group.children.some((child) => child.isMesh && child.visible && child.geometry.index?.count),
        'Tiny cylinder has a filled cross-section');
    } finally {
      gui.click('#cross-section-toggle');
    }
    gui.tab('xform');
    gui.enter('#xform-xloc', 10);
    gui.enter('#xform-yloc', 20);
    gui.enter('#xform-zloc', 34);
    const { commands, scene } = gui.app;
    const { total } = commands.analyzeMassProperties({ scale: 1, targetMass: 2, componentIds: [id] });
    const volume = 16 * Math.sin(Math.PI / 16) * (0.5e-6) ** 2 * 2e-6;
    gui.closeTo(total.volume, volume, 'Volume of translated 32-sided cylinder', volume * 1e-6);
    gui.closeTo(total.centerOfMass[0], 10.000001, 'Center of translated cylinder', 1e-12);
    gui.ok(total.inertiaAtCenterOfMass.ixx > 0, 'Translated cylinder retains its axial inertia');
    try {
      for(const mode of ['orthographic', 'perspective']) {
        commands.setCameraMode(mode);
        commands.fitToVisible();
        const camera = scene.modules.camera.getCamera();
        camera.updateMatrixWorld(true);
        const center = new THREE.Vector3(10.000001, 20, 34).project(camera);
        gui.ok(Math.abs(center.z) < 1 && Math.abs(center.x) < 0.01 && Math.abs(center.y) < 0.01,
          mode + ' Fit keeps the part centered and within the clipping planes');
        const edge = new THREE.Vector3(10.000002, 20, 34).project(camera);
        gui.ok(Math.hypot(edge.x, edge.y) > 0.05, mode + ' Fit fills the viewport');
      }
    } finally {
      commands.setCameraMode('perspective');
      commands.resetView();
    }
  }],
  ['Sharp edges stay aligned along a rectangular fuselage', async (gui) => {
    const { id } = await gui.add('fuselage');
    gui.tab('xsec');
    const { sections } = gui.app.geometry.getFuselageXSecState(id);
    for(let i = 1; i <= sections.length; i += 1) {
      gui.enter('#xsec-index', i);
      gui.choose('#xsec-type', 'rectangle');
      gui.enter('#xsec-width', 2);
      gui.enter('#xsec-height', 2);
    }
    // The default nose and tail have 45-degree slopes. Make the test walls straight.
    gui.tab('skinning');
    for(const station of [1, sections.length]) {
      gui.enter('#skin-index', station);
      gui.enter('#skin-top-angle-l', 0);
      gui.enter('#skin-right-angle-l', 0);
    }
    gui.tab('gen');
    // Seven divisions need an extra midpoint to retain both corners of the top edge.
    for(const [divisions, columns] of [[32, 33], [7, 9]]) {
      gui.enter('#gen-tess-chord', divisions);
      const mesh = await gui.validMesh(id);
      const p = mesh.getAttribute('position');
      const n = mesh.getAttribute('normal');
      const rows = new Map();
      for(let i = 0; i < p.count; i += 1) {
        // Hermite evaluation can differ by a float rounding step across a row.
        const x = p.getX(i).toFixed(5);
        if(!rows.has(x)) rows.set(x, new Set());
        const y = p.getY(i);
        const z = p.getZ(i);
        gui.closeTo(Math.max(Math.abs(n.getY(i)), Math.abs(n.getZ(i))), 1, 'Flat wall normal follows the Y or Z axis');
        if(Math.abs(Math.abs(y) - 1) < 1e-5 && Math.abs(Math.abs(z) - 1) < 1e-5) {
          rows.get(x).add([Math.sign(y), Math.sign(z), Math.abs(n.getY(i)) > 0.5].join(','));
        }
      }
      gui.equal(rows.size, p.count / (columns + 4), 'Examined every loft row and its four split corners');
      for(const corners of rows.values()) {
        gui.equal(corners.size, 8, 'Two independent wall normals at each of four corners');
      }
    }
    gui.tab('design');
    gui.choose('#design-surface-type', 'solid');
    await gui.validMesh(id);
    const { total } = gui.app.commands.analyzeMassProperties({});
    const length = gui.app.geometry.getFuselageDesignParams(id).length;
    gui.ok(total.mesh.watertight, 'Solid rectangular loft stays closed at split corners');
    gui.closeTo(total.volume, length * 2 * 2, 'End caps and walls enclose the full rectangular volume', 1e-4);
  }],

  ...['wing', 'bor', 'prop'].map((type) => ['Sharp edges on rectangular ' + type + ' sections', async (gui) => {
    const { id } = await gui.add(type);
    gui.tab(type === 'wing' ? 'airfoil' : 'xsec');
    const setProfiles = (family) => {
      if(type === 'wing') {
        for(const station of gui.options('#airfoil-section')) {
          gui.choose('#airfoil-section', station);
          gui.choose('#airfoil-type', family);
        }
      } else if(type === 'prop') {
        const { sections } = gui.app.geometry.getPropSectionState(id);
        for(let i = 1; i <= sections.length; i += 1) {
          gui.enter('#propsec-index', i);
          gui.choose('#propsec-airfoil-type', family);
        }
      } else {
        gui.choose('#xsec-type', family);
      }
    };
    setProfiles('rectangle');
    const mesh = await gui.validMesh(id);
    const p = mesh.getAttribute('position');
    const n = mesh.getAttribute('normal');
    const normals = new Map();
    let sharp = 0;
    for(let i = 0; i < p.count; i += 1) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',');
      const current = new THREE.Vector3().fromBufferAttribute(n, i);
      const other = normals.get(key);
      if(other && Math.abs(other.dot(current)) < 0.5 && other.lengthSq() > 0 && current.lengthSq() > 0) {
        sharp += 1;
      }
      normals.set(key, current);
    }
    gui.ok(sharp >= 4 * 16, 'Separate normals along all four rectangular edges');
    if(type === 'bor') {
      setProfiles('rounded_rectangle');
      const rounded = await gui.validMesh(id);
      gui.equal(rounded.getAttribute('position').count % 33, 0, 'Complete circular rows');
      const rings = rounded.getIndex().count / (32 * 6);
      gui.equal(rounded.getAttribute('position').count, rings * 33, 'Rounded corners retain shared normals');
      setProfiles('biconvex');
      const biconvex = await gui.validMesh(id);
      const segments = biconvex.getIndex().count / (32 * 6);
      gui.equal(biconvex.getAttribute('position').count, (segments + 2) * 33,
        'Biconvex leading and trailing edges each have two distinct rings');
    }
  }]),

  ['Sharp edges separate the rocket walls, annular rim and both flat discs', async (gui) => {
    const { id } = await gui.add('rocket-body');
    gui.tab('design');
    for(const mode of ['open', 'closed']) {
      gui.choose('#rocket-end-cap', mode);
      const mesh = await gui.validMesh(id);
      const positions = mesh.getAttribute('position');
      const normals = mesh.getAttribute('normal');
      const indices = mesh.getIndex().array;
      const planes = new Set();
      for(let i = 0; i < indices.length; i += 3) {
        const x = positions.getX(indices[i]);
        if(x === positions.getX(indices[i + 1]) && x === positions.getX(indices[i + 2])) {
          planes.add(x);
          for(let j = i; j < i + 3; j += 1) {
            gui.closeTo(Math.abs(normals.getX(indices[j])), 1, 'Aft face is flat to its rim', 1e-6);
          }
        }
      }
      gui.equal(planes.size, mode === 'open' ? 1 : 2, 'Aft planes in ' + mode + ' mode');
    }
    // The original radius-based API also exposes an open tube with a planar rim.
    const stations = new Float32Array([0, 1, 0.75, 2, 1, 0.75]);
    const tube = gui.app.state.wasmApi.generate_rocket_body(stations, 2, 16, false);
    for(const index of tube.indices.slice(-16 * 6)) {
      gui.equal(tube.positions[index * 3], 2, 'Both edges of the open rim end at the aft station');
    }
  }],

  ['Rocket nose profiles and custom points rebuild the body', async (gui) => {
    const { id } = await gui.add('rocket-body');
    const entry = gui.app.geometry.getGeometryEntry(id);
    gui.equal(entry.type, 'rocket-body', 'Rocket node initializes as rocket-body state');
    gui.ok(entry.rocketBody?.design && entry.rocketBody?.profile,
      'Rocket node did not receive dedicated design and profile state');
    const defaultMesh = await gui.validMesh(id, 'default rocket body');
    const rocketDesign = entry.rocketBody.design;
    const rocketProfile = entry.rocketBody.profile;
    gui.equal(rocketProfile.activeIndex, 0, 'Rocket XSec starts at station 1');
    gui.closeTo(rocketProfile.stations[0].x, rocketDesign.noseLengthFrac, 'Rocket shoulder follows nose length');
    const hasSymmetricSection = (profile) => profile.stations.some((station) =>
      ['circle', 'ellipse', 'super_ellipse', 'rounded_rectangle', 'rectangle'].includes(station.shape.type));
    const effectiveChordDivs = (design, profile) => {
      let divisions = Math.max(9, Math.round(design.chordDivs));
      if(hasSymmetricSection(profile)) {
        divisions += (4 - divisions % 4) % 4;
      }
      return divisions;
    };
    const generatedChordDivs = effectiveChordDivs(rocketDesign, rocketProfile);
    const derivedTessellations = [
      ...Array.from({ length: 24 }, () => 1),
      16,
      ...rocketProfile.stations.slice(1).map((station) => station.tessellation)
    ];
    const stationCount = 1 + derivedTessellations
      .slice(0, -1)
      .reduce((total, tessellation) => total + Math.max(1, Math.round(tessellation)), 0);
    const hollow = rocketProfile.stations.some((station) => station.thickness > 0);
    const ringCount = generatedChordDivs + 1;
    // Each perimeter closes against either a rim or a disc.
    const rimVertices = hollow && rocketProfile.endCap === 'open' ? 2 * ringCount : 0;
    const discVertices = rocketProfile.endCap === 'closed' ? (hollow ? 2 : 1) * (ringCount + 1) : 0;
    const capVertices = rimVertices + discVertices;
    const expectedVertices = stationCount * ringCount * (hollow ? 2 : 1) + capVertices;
    const spanIndices = (stationCount - 1) * generatedChordDivs * (hollow ? 12 : 6);
    const capIndices = generatedChordDivs * (hollow ? 6 : rocketProfile.endCap === 'closed' ? 3 : 0);
    gui.equal(defaultMesh.getAttribute('position').count, expectedVertices,
      'First rendered rocket mesh has rocket-body topology');
    gui.equal(defaultMesh.index.count, spanIndices + capIndices,
      'First rendered rocket mesh has the expected aft-cap topology');
    gui.tab('design');
    await gui.editPair('#rocket-design-length', 32, 34);
    const noseMidpointRadii = {};
    for(const profile of ['conical', 'ogive', 'elliptical', 'parabolic', 'power', 'haack', 'none']) {
      gui.choose('#rocket-nose-profile', profile);
      gui.equal(document.getElementById('rocket-nose-custom-row').hidden, profile !== 'custom',
        'Custom nose editor visibility for ' + profile);
      gui.equal(document.getElementById('rocket-nose-shape-parameter-row').hidden, profile !== 'parabolic',
        'Parabolic shape parameter visibility for ' + profile);
      const measured = await measureShapeMesh(gui, id, 'rocket nose ' + profile);
      const design = gui.app.geometry.getRocketBodyDesignParams(id);
      const rocketProfile = gui.app.geometry.getRocketBodyProfile(id);
      assertRocketStationRadii(gui, measured.mesh, design.length, rocketProfile,
        'Rocket ' + profile + ' profile');
      if(profile === 'conical') {
        assertRocketLinearInterpolation(gui, measured.mesh, design.length, rocketProfile);
        assertRocketNoseInterpolation(gui, measured.mesh, design.length, design, rocketProfile);
      }
      const position = measured.mesh.getAttribute('position');
      const targetX = design.noseLengthFrac * 0.5 * design.length;
      let midpointRadius = 0;
      let tipRadius = 0;
      for(let vertex = 0; vertex < position.count; vertex += 1) {
        if(Math.abs(position.getX(vertex)) < 1e-4) {
          tipRadius = Math.max(tipRadius, Math.hypot(position.getY(vertex), position.getZ(vertex)));
        }
        if(Math.abs(position.getX(vertex) - targetX) < 1e-4) {
          midpointRadius = Math.max(midpointRadius, Math.hypot(position.getY(vertex), position.getZ(vertex)));
        }
      }
      const expectedTipRadius = profile === 'none' ? rocketProfile.stations[0].radius : 0;
      gui.closeTo(tipRadius, expectedTipRadius, 'Rocket ' + profile + ' tip radius', 0.03);
      noseMidpointRadii[profile] = midpointRadius;
    }
    gui.ok(Math.abs(noseMidpointRadii.ogive - noseMidpointRadii.elliptical) > 0.02,
      'Rocket ogive is distinct from elliptical nose');
    gui.choose('#rocket-nose-profile', 'parabolic');
    gui.closeTo(Number(gui.find('#rocket-nose-shape-parameter').value), 1,
      'Parabolic shape parameter default');
    const parabolicBefore = positions(await gui.validMesh(id, 'rocket parabolic default'));
    await gui.editPair('#rocket-nose-shape-parameter', 0.35, 0.55);
    gui.closeTo(gui.app.geometry.getRocketBodyDesignParams(id).parabolicK, 0.55,
      'Parabolic shape parameter committed value');
    const parabolicAfter = positions(await gui.validMesh(id, 'rocket parabolic parameter'));
    gui.ok(parabolicAfter.some((value, index) => Math.abs(value - parabolicBefore[index]) > 1e-6),
      'Parabolic shape parameter changes the nose mesh');
    gui.contextMenu('#rocket-nose-shape-parameter');
    gui.click('#input-context-reset');
    gui.closeTo(gui.app.geometry.getRocketBodyDesignParams(id).parabolicK, 1,
      'Parabolic shape parameter reset');
    gui.choose('#rocket-nose-profile', 'ogive');
    gui.enter('#rocket-nose-length', 0.02);
    const shortOgiveMesh = await measureShapeMesh(gui, id, 'rocket short ogive');
    const shortOgivePosition = shortOgiveMesh.mesh.getAttribute('position');
    let shortOgiveTipRadius = 0;
    for(let vertex = 0; vertex < shortOgivePosition.count; vertex += 1) {
      if(Math.abs(shortOgivePosition.getX(vertex)) < 1e-4) {
        shortOgiveTipRadius = Math.max(shortOgiveTipRadius,
          Math.hypot(shortOgivePosition.getY(vertex), shortOgivePosition.getZ(vertex)));
      }
    }
    gui.closeTo(shortOgiveTipRadius, 0, 'Short ogive remains pointed', 0.03);
    gui.enter('#rocket-nose-length', 0.2);
    for(const blend of ['linear', 'smooth', 'cubic']) {
      gui.choose('#rocket-blend-mode', blend);
      await gui.validMesh(id, 'rocket station blend ' + blend);
    }
    gui.choose('#rocket-nose-profile', 'conical');
    await gui.editPair('#rocket-nose-length', 0.25, 0.3);
    gui.choose('#rocket-nose-profile', 'power');
    await gui.editPair('#rocket-nose-power', 1.2, 1.4);
    gui.contextMenu('#rocket-nose-length');
    gui.click('#input-context-reset');
    gui.ok(document.body.dataset.editorOpen !== 'false', 'Per-input reset kept the geometry dialog open');
    gui.closeTo(gui.app.geometry.getRocketBodyDesignParams(id).noseLengthFrac, 0.2, 'Nose length reset');
    gui.choose('#rocket-nose-profile', 'custom');
    await gui.wait(() => gui.find('#rocket-nose-curve-type'), 'rocket curve type selector');
    for(const curveType of ['linear', 'pchip', 'cedit', 'approx_cedit']) {
      gui.choose('#rocket-nose-curve-type', curveType);
      gui.equal(gui.app.geometry.getRocketBodyDesignParams(id).customNoseCurveType, curveType,
        'Rocket custom curve type committed: ' + curveType);
      const curvePoints = gui.app.geometry.getRocketBodyDesignParams(id).customNosePoints;
      gui.closeTo(curvePoints[0].x, 0, 'Rocket custom curve tip X fixed for ' + curveType);
      gui.closeTo(curvePoints[0].radius, 0, 'Rocket custom curve tip radius fixed for ' + curveType);
      gui.closeTo(curvePoints[curvePoints.length - 1].x, 1,
        'Rocket custom curve shoulder X fixed for ' + curveType);
      gui.closeTo(curvePoints[curvePoints.length - 1].radius, 1,
        'Rocket custom curve shoulder radius fixed for ' + curveType);
      await gui.validMesh(id, 'rocket custom curve type ' + curveType);
    }
    gui.choose('#rocket-nose-curve-type', 'pchip');
    const customCanvas = gui.control('#rocket-nose-editor canvas');
    customCanvas.scrollIntoView({ block: 'center', behavior: 'instant' });
    for(const zoom of ['in', 'out', 'reset']) {
      gui.click('#rocket-nose-editor [data-curve-zoom="' + zoom + '"]');
    }
    const customTable = '#rocket-nose-editor + .curve-editor-points';
    const customTableElement = document.querySelector(customTable);
    gui.ok(customTableElement, 'Rocket custom curve table was not created');
    customTableElement.scrollIntoView({ block: 'center', behavior: 'instant' });
    const pointsBeforeAdd = gui.app.geometry.getRocketBodyDesignParams(id).customNosePoints.length;
    gui.click(customTable + ' .prop-curve-add button');
    gui.equal(gui.app.geometry.getRocketBodyDesignParams(id).customNosePoints.length,
      pointsBeforeAdd + 1, 'Rocket custom curve add button inserts a point');
    for(const control of ['input:nth-of-type(1)', 'input:nth-of-type(2)', '.curve-remove-button']) {
      gui.assertDisabled(customTable + ' .prop-curve-row:nth-child(2) ' + control, true);
    }
    gui.enter(customTable + ' .prop-curve-row:nth-child(3) input:nth-of-type(1)', 0.2);
    gui.enter(customTable + ' .prop-curve-row:nth-child(3) input:nth-of-type(2)', 0.45);
    gui.click(customTable + ' .prop-curve-row:nth-child(3) .curve-remove-button');
    await gui.app.bridge.test.capturePage('rocket-design-dialog.png');
    const customMesh = await measureShapeMesh(gui, id, 'rocket nose custom');
    const customDesign = gui.app.geometry.getRocketBodyDesignParams(id);
    assertRocketStationRadii(gui, customMesh.mesh, customDesign.length, gui.app.geometry.getRocketBodyProfile(id),
      'Rocket custom profile');
    const customPosition = customMesh.mesh.getAttribute('position');
    const customMidpointX = customDesign.noseLengthFrac * 0.5 * customDesign.length;
    let customMidpointRadius = 0;
    for(let vertex = 0; vertex < customPosition.count; vertex += 1) {
      if(Math.abs(customPosition.getX(vertex) - customMidpointX) < 1e-4) {
        customMidpointRadius = Math.max(customMidpointRadius,
          Math.hypot(customPosition.getY(vertex), customPosition.getZ(vertex)));
      }
    }
    const customShoulderRadius = gui.app.geometry.getRocketBodyProfile(id).stations[0].radius;
    gui.ok(Math.abs(customMidpointRadius / customShoulderRadius - 0.75) > 0.01,
      'Rocket custom nose uses the editor curve instead of straight point-to-point interpolation');
    gui.tab('xsec');
    await gui.wait(() => document.querySelector('.editor-tab[data-tab="xsec"]')?.classList.contains('active')
      && document.getElementById('rocket-profile-panel')?.getClientRects().length > 0, 'rocket profile tab');
    gui.enter('#rocket-station-index', 1);
    gui.choose('#xsec-type', 'rectangle');
    await gui.validMesh(id, 'rocket rectangular XSec view');
    const visibleProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.equal(visibleProfile.activeIndex, 0, 'Rocket XSec editor opens at station 1');
    gui.equal(gui.find('#rocket-station-index').value, '1', 'Rocket XSec station control starts at 1');
    gui.closeTo(Number(gui.find('#rocket-station-x').value), customDesign.noseLengthFrac,
      'Rocket XSec station 1 is at the nose shoulder');
    await gui.editPair('#rocket-station-index', 2, 2);
    const aftProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.equal(aftProfile.activeIndex, 1, 'Rocket XSec selector maps station 2 to index 1');
    gui.equal(gui.find('#rocket-station-index').value, '2', 'Rocket XSec selector stays on station 2');
    gui.closeTo(Number(gui.find('#rocket-station-x').value), 1, 'Rocket XSec station 2 is at the aft end');
    const activeSectionLines = [];
    gui.app.scene.scene.traverse((object) => {
      if(object.userData.nodeId === id && object.material?.color?.getHex?.() === 0xff4b5a
        && object.visible) {
        activeSectionLines.push(object);
      }
    });
    gui.ok(activeSectionLines.length >= 2, 'Rocket XSec station 2 highlight moved in the 3D view');
    const activeSectionXs = activeSectionLines.map((line) => {
      const positions = line.geometry.getAttribute('instanceStart')
        ?? line.geometry.getAttribute('position');
      if(!positions || positions.count === 0) {
        return Number.NaN;
      }
      let total = 0;
      for(let index = 0; index < positions.count; index += 1) {
        total += positions.getX(index);
      }
      return total / positions.count + line.position.x;
    });
    gui.ok(activeSectionXs.some((x) => Math.abs(x - customDesign.length) < 1e-3),
      'Rocket XSec station 2 highlight is at the aft coordinate');
    const rocketSectionBoxes = [];
    gui.app.scene.scene.traverse((object) => {
      if(object.userData.nodeId === id && object.type === 'LineSegments'
        && object.material?.color?.getHex?.() === 0xff4b5a && object.visible) {
        rocketSectionBoxes.push(object);
      }
    });
    gui.equal(rocketSectionBoxes.length, 0,
      'Rocket XSec does not show the fuselage interpolation box overlay');
    const rocketTypeInput = gui.find('#xsec-type');
    gui.ok(rocketTypeInput?.getClientRects().length > 0, 'Rocket XSec exposes the shared shape selector');
    const beforeShapeMesh = positions(await gui.mesh(id));
    gui.choose('#xsec-type', 'rounded_rectangle');
    const roundedStation = gui.app.geometry.getRocketBodyProfile(id).stations[1];
    gui.equal(roundedStation.shape.type, 'rounded_rectangle', 'Rocket XSec stores the selected shape');
    const roundedMesh = await gui.validMesh(id, 'rocket rounded-rectangle section');
    const afterShapeMesh = positions(roundedMesh);
    gui.ok(afterShapeMesh.some((position, index) => position !== beforeShapeMesh[index]),
      'Rocket XSec shape selection changed the rendered mesh');
    const roundedDesign = gui.app.geometry.getRocketBodyDesignParams(id);
    const roundedShape = gui.app.geometry.getRocketBodyProfile(id).stations[1].shape;
    const roundedWidth = roundedShape.width;
    const roundedHeight = roundedShape.height;
    const roundedRadius = Math.min(0.5, roundedShape.roundedRectRadius ?? 0.1);
    const hasMeshPoint = (mesh, x, y, z, tolerance = 1.0e-3) => {
      const position = mesh.getAttribute('position');
      for(let vertex = 0; vertex < position.count; vertex += 1) {
        if(Math.abs(position.getX(vertex) - x) <= tolerance
          && Math.abs(position.getY(vertex) - y) <= tolerance
          && Math.abs(position.getZ(vertex) - z) <= tolerance) {
          return true;
        }
      }
      return false;
    };
    const lowTessellationParams = new Float32Array(32);
    lowTessellationParams[2] = 1;
    lowTessellationParams[5] = 0.2;
    const lowTessellationRounded = gui.app.state.wasmApi.build_cross_section_points_full(
      'rounded_rectangle', 8, lowTessellationParams, new Float32Array()
    );
    const lowTessellationPoints = [];
    for(let index = 0; index < lowTessellationRounded.length; index += 2) {
      lowTessellationPoints.push([lowTessellationRounded[index], lowTessellationRounded[index + 1]]);
    }
    const lowTessellationHasPoint = (x, z) => lowTessellationPoints.some(([pointX, pointZ]) =>
      Math.abs(pointX - x) < 1.0e-5 && Math.abs(pointZ - z) < 1.0e-5);
    gui.equal(lowTessellationPoints.length, 13,
      'Rounded rectangle raises low tessellation to fit mandatory extrema and junction nodes');
    gui.ok([
      [0.8, 0.5], [0.2, 0.5], [0.2, -0.5], [0.8, -0.5],
      [1, 0.3], [0, 0.3], [0, 0], [0, -0.3], [1, -0.3],
      [1, 0], [0.5, 0.5], [0.5, -0.5]
    ].every(([x, z]) => lowTessellationHasPoint(x, z)),
    'Rounded rectangle retains its extrema and every line-arc junction at low tessellation');
    const lowTessellationCircle = gui.app.state.wasmApi.build_cross_section_points_full(
      'circle', 6, lowTessellationParams, new Float32Array()
    );
    const lowTessellationCirclePoints = [];
    for(let index = 0; index < lowTessellationCircle.length; index += 2) {
      lowTessellationCirclePoints.push([lowTessellationCircle[index], lowTessellationCircle[index + 1]]);
    }
    const lowTessellationCircleHasPoint = (x, z) => lowTessellationCirclePoints.some(([pointX, pointZ]) =>
      Math.abs(pointX - x) < 1.0e-5 && Math.abs(pointZ - z) < 1.0e-5);
    gui.ok([
      [1, 0], [0.5, 0.5], [0, 0], [0.5, -0.5]
    ].every(([x, z]) => lowTessellationCircleHasPoint(x, z)),
    'Circle retains all four X/Z limit nodes at low tessellation');
    lowTessellationParams[2] = 0.6;
    const lowTessellationEllipse = gui.app.state.wasmApi.build_cross_section_points_full(
      'ellipse', 6, lowTessellationParams, new Float32Array()
    );
    const lowTessellationEllipsePoints = [];
    for(let index = 0; index < lowTessellationEllipse.length; index += 2) {
      lowTessellationEllipsePoints.push([lowTessellationEllipse[index], lowTessellationEllipse[index + 1]]);
    }
    const lowTessellationEllipseHasPoint = (x, z) => lowTessellationEllipsePoints.some(([pointX, pointZ]) =>
      Math.abs(pointX - x) < 1.0e-5 && Math.abs(pointZ - z) < 1.0e-5);
    gui.ok([
      [1, 0], [0.5, 0.5], [0, 0], [0.5, -0.5]
    ].every(([x, z]) => lowTessellationEllipseHasPoint(x, z)),
    'Ellipse retains all four X/Z limit nodes at low tessellation');
    lowTessellationParams[2] = 1;
    const extremaFamilies = [
      'circle', 'ellipse', 'super_ellipse', 'rectangle', 'rounded_rectangle', 'general_fuse', 'file_fuse',
      'four_series', 'six_series', 'biconvex', 'wedge', 'edit_curve', 'af_file', 'cst_airfoil',
      'vkt_airfoil', 'four_digit_mod', 'five_digit', 'five_digit_mod', 'one_six_series', 'sixteen_series',
      'ac25_773'
    ];
    for(const family of extremaFamilies) {
      const buffer = gui.app.state.wasmApi.build_cross_section_points_full(
        family, 8, lowTessellationParams, new Float32Array()
      );
      const referenceBuffer = gui.app.state.wasmApi.build_cross_section_points_full(
        family, 64, lowTessellationParams, new Float32Array()
      );
      const points = [];
      for(let index = 0; index < buffer.length; index += 2) {
        points.push([buffer[index], buffer[index + 1]]);
      }
      const reference = [];
      for(let index = 0; index < referenceBuffer.length; index += 2) {
        reference.push([referenceBuffer[index], referenceBuffer[index + 1]]);
      }
      const referenceBounds = reference.reduce((bounds, [x, z]) => ({
        minX: Math.min(bounds.minX, x),
        maxX: Math.max(bounds.maxX, x),
        minZ: Math.min(bounds.minZ, z),
        maxZ: Math.max(bounds.maxZ, z)
      }), {minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity});
      const extremaTolerance = family === 'vkt_airfoil' ? 1.0e-2 : 1.0e-4;
      const has = (predicate) => points.some(predicate);
      const retainsExtrema = has(([x]) => Math.abs(x - referenceBounds.minX) < extremaTolerance)
        && has(([x]) => Math.abs(x - referenceBounds.maxX) < extremaTolerance)
        && has(([, z]) => Math.abs(z - referenceBounds.minZ) < extremaTolerance)
        && has(([, z]) => Math.abs(z - referenceBounds.maxZ) < extremaTolerance);
      gui.ok(retainsExtrema,
        family + ' retains all four in-plane extrema');
    }
    const roundedJunctionY = roundedWidth * (0.5 - roundedRadius);
    const roundedJunctionZ = roundedHeight * 0.5;
    gui.ok(hasMeshPoint(roundedMesh, roundedDesign.length, roundedJunctionY, roundedJunctionZ)
      && hasMeshPoint(roundedMesh, roundedDesign.length, -roundedJunctionY, -roundedJunctionZ),
    'Rocket rounded rectangle retains line-arc junction nodes');
    gui.choose('#xsec-type', 'wedge');
    const wedgeMesh = await gui.validMesh(id, 'rocket wedge section');
    const wedgeShape = gui.app.geometry.getRocketBodyProfile(id).stations[1].shape;
    gui.ok(hasMeshPoint(wedgeMesh, roundedDesign.length, -wedgeShape.width * 0.2, wedgeShape.height * 0.5),
      'Rocket wedge retains its generated vertex node');
    gui.enter('#rocket-station-index', 1);
    gui.choose('#xsec-type', 'circle');
    gui.enter('#rocket-station-index', 2);
    gui.choose('#xsec-type', 'rectangle');
    const interpolatedMesh = await gui.validMesh(id, 'rocket mixed section interpolation');
    const rectangleStation = gui.app.geometry.getRocketBodyProfile(id).stations[1];
    const rectangleWireHasPoint = (y, z) => {
      let found = false;
      gui.app.scene.scene.traverse((object) => {
        if(found || object.userData.nodeId !== id || object.material?.color?.getHex?.() !== 0xff4b5a
          || !object.visible) {
          return;
        }
        const positions = object.geometry?.getAttribute?.('instanceStart');
        if(!positions) {
          return;
        }
        for(let vertex = 0; vertex < positions.count; vertex += 1) {
          if(Math.abs(positions.getX(vertex) + (object.position.x || 0) - mixedDesign.length) < 1.0e-3
            && Math.abs(positions.getY(vertex) + (object.position.y || 0) - y) < 1.0e-3
            && Math.abs(positions.getZ(vertex) + (object.position.z || 0) - z) < 1.0e-3) {
            found = true;
            return;
          }
        }
      });
      return found;
    };
    const interpolatedPosition = interpolatedMesh.getAttribute('position');
    const cornerScore = (xTarget) => {
      const points = [];
      for(let vertex = 0; vertex < interpolatedPosition.count; vertex += 1) {
        if(Math.abs(interpolatedPosition.getX(vertex) - xTarget) < 1.0e-3) {
          points.push({
            y: Math.abs(interpolatedPosition.getY(vertex)),
            z: Math.abs(interpolatedPosition.getZ(vertex))
          });
        }
      }
      const maxY = Math.max(...points.map((point) => point.y), 0);
      const maxZ = Math.max(...points.map((point) => point.z), 0);
      return Math.max(...points.map((point) => Math.min(
        maxY > 1.0e-6 ? point.y / maxY : 0,
        maxZ > 1.0e-6 ? point.z / maxZ : 0
      )), 0);
    };
    const mixedDesign = gui.app.geometry.getRocketBodyDesignParams(id);
    gui.ok(rectangleWireHasPoint(rectangleStation.shape.width * 0.5, rectangleStation.shape.height * 0.5)
      && rectangleWireHasPoint(-rectangleStation.shape.width * 0.5, -rectangleStation.shape.height * 0.5),
    'Rocket rectangle overlay retains its exact corner nodes');
    const shoulderX = mixedDesign.noseLengthFrac * mixedDesign.length;
    const transitionLength = mixedDesign.length - shoulderX;
    const midScore = cornerScore(shoulderX + transitionLength * 0.5);
    const nearEndScore = cornerScore(shoulderX + transitionLength * 0.9375);
    const endScore = cornerScore(mixedDesign.length);
    gui.ok(endScore > 0.98, 'Rocket rectangle retains its structural corner nodes');
    gui.ok(nearEndScore > midScore + 0.03,
      'Rocket cross-section perimeter morphs continuously between circle and rectangle');
    gui.tab('design');
    await gui.wait(() => document.body.dataset.activeEditorTab === 'design', 'rocket Design tab');
    gui.choose('#rocket-nose-profile', 'conical');
    gui.tab('xsec');
    await gui.wait(() => document.body.dataset.activeEditorTab === 'xsec', 'rocket XSec tab');
    gui.enter('#rocket-station-index', 1);
    gui.choose('#xsec-type', 'rectangle');
    const rectangleShoulderMesh = await gui.validMesh(id, 'rocket rectangular nose shoulder');
    const shoulderPosition = rectangleShoulderMesh.getAttribute('position');
    const noseShoulderX = mixedDesign.noseLengthFrac * mixedDesign.length;
    let shoulderMaxY = 0;
    let shoulderMaxZ = 0;
    let shoulderVertices = 0;
    for(let vertex = 0; vertex < shoulderPosition.count; vertex += 1) {
      if(Math.abs(shoulderPosition.getX(vertex) - noseShoulderX) < 1.0e-4) {
        shoulderVertices += 1;
        shoulderMaxY = Math.max(shoulderMaxY, Math.abs(shoulderPosition.getY(vertex)));
        shoulderMaxZ = Math.max(shoulderMaxZ, Math.abs(shoulderPosition.getZ(vertex)));
      }
    }
    gui.ok(shoulderVertices > 0, 'Rocket rectangular nose shoulder has mesh vertices');
    gui.closeTo(shoulderMaxY, rectangleStation.shape.width * 0.5,
      'Rocket rectangular nose shoulder width matches its section wire');
    gui.closeTo(shoulderMaxZ, rectangleStation.shape.height * 0.5,
      'Rocket rectangular nose shoulder height matches its section wire');
    const transitionRingCount = effectiveChordDivs(
      mixedDesign, gui.app.geometry.getRocketBodyProfile(id)) + 1;
    const assertRectangleOuterRing = (mesh, xTarget, width, height, label) => {
      const position = mesh.getAttribute('position');
      const points = [];
      for(let vertex = 0; vertex < position.count; vertex += 1) {
        if(Math.abs(position.getX(vertex) - xTarget) < 1.0e-4) {
          points.push([position.getY(vertex), position.getZ(vertex)]);
          if(points.length === transitionRingCount) {
            break;
          }
        }
      }
      gui.equal(points.length, transitionRingCount, label + ' has a complete outer ring');
      const halfWidth = width * 0.5;
      const halfHeight = height * 0.5;
      let maximumEdgeDeviation = 0;
      const corners = new Set();
      points.forEach(([y, z]) => {
        maximumEdgeDeviation = Math.max(maximumEdgeDeviation,
          Math.min(Math.abs(Math.abs(y) - halfWidth), Math.abs(Math.abs(z) - halfHeight)));
        if(Math.abs(Math.abs(y) - halfWidth) < 1.0e-4
          && Math.abs(Math.abs(z) - halfHeight) < 1.0e-4) {
          corners.add(Math.sign(y) + ':' + Math.sign(z));
        }
      });
      gui.closeTo(maximumEdgeDeviation, 0, label + ' contains only straight rectangle edges', 2.0e-4);
      gui.equal(corners.size, 4, label + ' contains all four rectangle corners');
    };
    assertRectangleOuterRing(rectangleShoulderMesh, noseShoulderX,
      rectangleStation.shape.width, rectangleStation.shape.height, 'Rocket rectangular nose shoulder ring');
    assertRectangleOuterRing(rectangleShoulderMesh, mixedDesign.length,
      rectangleStation.shape.width, rectangleStation.shape.height, 'Rocket rectangular aft ring');
    let noseEnvelopeViolations = 0;
    for(let vertex = 0; vertex < shoulderPosition.count; vertex += 1) {
      const x = shoulderPosition.getX(vertex);
      if(x < -1.0e-4 || x > noseShoulderX + 1.0e-4) {
        continue;
      }
      const scale = Math.max(0, Math.min(1, x / Math.max(noseShoulderX, Number.EPSILON)));
      if(Math.abs(shoulderPosition.getY(vertex)) > rectangleStation.shape.width * 0.5 * scale + 1.0e-3
        || Math.abs(shoulderPosition.getZ(vertex)) > rectangleStation.shape.height * 0.5 * scale + 1.0e-3) {
        noseEnvelopeViolations += 1;
      }
    }
    gui.equal(noseEnvelopeViolations, 0,
      'Rocket rectangular nose stays inside its conical taper envelope');
    gui.enter('#rocket-station-index', 2);
    gui.choose('#xsec-type', 'circle');
    const rectangleToCircleMesh = await gui.validMesh(id, 'rocket rectangle to circle interpolation');
    const rectangleToCirclePosition = rectangleToCircleMesh.getAttribute('position');
    const collectOuterRing = (xTarget) => {
      const ring = [];
      for(let vertex = 0; vertex < rectangleToCirclePosition.count; vertex += 1) {
        if(Math.abs(rectangleToCirclePosition.getX(vertex) - xTarget) < 1.0e-4) {
          ring.push([
            rectangleToCirclePosition.getY(vertex),
            rectangleToCirclePosition.getZ(vertex)
          ]);
          if(ring.length === transitionRingCount) {
            break;
          }
        }
      }
      return ring;
    };
    const shoulderRing = collectOuterRing(noseShoulderX);
    const aftRing = collectOuterRing(mixedDesign.length);
    const midpointRing = collectOuterRing(noseShoulderX + (mixedDesign.length - noseShoulderX) * 0.5);
    gui.equal(shoulderRing.length, transitionRingCount, 'Rectangle-to-circle shoulder ring is complete');
    gui.equal(aftRing.length, transitionRingCount, 'Rectangle-to-circle aft ring is complete');
    gui.equal(midpointRing.length, transitionRingCount, 'Rectangle-to-circle midpoint ring is complete');
    const ringSymmetryError = (ring) => Math.max(...ring.map(([y, z]) => {
      const mirrorError = (targetY, targetZ) => Math.min(...ring.map(([candidateY, candidateZ]) =>
        Math.hypot(candidateY - targetY, candidateZ - targetZ)));
      return Math.max(mirrorError(-y, z), mirrorError(y, -z));
    }));
    gui.closeTo(ringSymmetryError(shoulderRing), 0,
      'Rectangle-to-circle shoulder ring remains symmetric', 2.0e-4);
    gui.closeTo(ringSymmetryError(midpointRing), 0,
      'Rectangle-to-circle midpoint ring remains symmetric', 2.0e-4);
    gui.closeTo(ringSymmetryError(aftRing), 0,
      'Rectangle-to-circle aft ring remains symmetric', 2.0e-4);
    let maximumPointwiseDeviation = 0;
    for(let point = 0; point < transitionRingCount; point += 1) {
      const expectedY = (shoulderRing[point][0] + aftRing[point][0]) * 0.5;
      const expectedZ = (shoulderRing[point][1] + aftRing[point][1]) * 0.5;
      maximumPointwiseDeviation = Math.max(maximumPointwiseDeviation,
        Math.abs(midpointRing[point][0] - expectedY), Math.abs(midpointRing[point][1] - expectedZ));
    }
    gui.closeTo(maximumPointwiseDeviation, 0,
      'Rectangle-to-circle interpolation preserves perimeter point correspondence', 2.0e-4);
    gui.enter('#rocket-station-index', 2);
    gui.choose('#xsec-type', 'rounded_rectangle');
    await gui.editPair('#xsec-height', 3.1, 3.4);
    gui.closeTo(gui.app.geometry.getRocketBodyProfile(id).stations[1].shape.height, 3.4,
      'Rocket XSec height edits the selected shape');
    gui.tab('design');
    gui.ok(gui.find('#rocket-nose-u-row [data-i18n="field.rocketNoseU"]'),
      'Rocket nose U control is labeled in the Design tab');
    await gui.editPair('#rocket-nose-u', 12, 10);
    const reducedNoseMesh = await gui.validMesh(id, 'rocket nose U resolution');
    gui.ok(reducedNoseMesh.getAttribute('position').count < afterShapeMesh.length / 3,
      'Rocket nose Broj U changes generated nose resolution');
    gui.tab('xsec');
    await new Promise((resolve) => setTimeout(resolve, 100));
    await gui.app.bridge.test.capturePage('rocket-profile-dialog.png');
    gui.click('#rocket-station-add');
    await gui.editPair('#rocket-station-x', 0.5, 0.6);
    await gui.editPair('#rocket-station-radius', 0.2, 0.25);
    await gui.editPair('#rocket-station-thickness', 0.1, 0.12);
    await gui.editPair('#rocket-station-radius', 0.05, 0.06);
    const clampedWallProfile = gui.app.geometry.getRocketBodyProfile(id);
    const clampedWallStation = clampedWallProfile.stations[clampedWallProfile.activeIndex];
    gui.ok(clampedWallStation.thickness <= clampedWallStation.radius,
      'Rocket station radius clamps wall thickness');
    await gui.editPair('#rocket-station-radius', 1.4, 1.6);
    await gui.editPair('#rocket-station-thickness', 0.1, 0.12);
    gui.enter('#rocket-station-index', 2);
    gui.ok(gui.find('#xsec-utess'), 'Rocket shared Num U control is visible');
    gui.equal(gui.app.geometry.getRocketBodyProfile(id).activeIndex, 1, 'Rocket shared Num U targets the middle station');
    gui.equal(gui.app.geometry.getRocketBodyProfile(id).stations.length, 3, 'Rocket station add created a third station');
    const sharedRocketXSec = gui.app.geometry.modules.state.getRocketBodyXSecState(id);
    gui.equal(sharedRocketXSec.activeIndex, 1, 'Rocket shared XSec adapter keeps the selected station');
    gui.equal(sharedRocketXSec.sections.length, 3, 'Rocket shared XSec adapter exposes all stations');
    gui.ok(!gui.find('#xsec-utess').disabled, 'Rocket shared Num U is enabled for a non-final station');
    await gui.editPair('#xsec-utess', 18, 20);
    gui.contextMenu('#rocket-station-radius');
    gui.click('#input-context-reset');
    const resetProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.closeTo(resetProfile.stations[resetProfile.activeIndex].radius, 1.25, 'Station radius reset');
    gui.tab('design');
    gui.ok(gui.find('#rocket-end-cap')?.closest('[data-panel="design"]'),
      'Rocket aft-end control belongs to the Design tab');
    gui.choose('#rocket-end-cap', 'open');
    gui.equal(resetProfile.endCap, 'open', 'Rocket aft end opened');
    const openMesh = await gui.validMesh(id, 'rocket open aft end');
    const openPosition = openMesh.getAttribute('position');
    const openIndices = openMesh.index;
    const rocketLength = gui.app.geometry.getRocketBodyDesignParams(id).length;
    let openAftRimTriangles = 0;
    for(let index = 0; index + 2 < openIndices.count; index += 3) {
      const vertices = [openIndices.getX(index), openIndices.getX(index + 1), openIndices.getX(index + 2)];
      const points = vertices.map((vertex) => ({
        x: openPosition.getX(vertex),
        radius: Math.hypot(openPosition.getY(vertex), openPosition.getZ(vertex))
      }));
      if(points.every((point) => Math.abs(point.x - rocketLength) < 1.0e-4)
        && Math.min(...points.map((point) => point.radius)) > 1.0e-4
        && Math.max(...points.map((point) => point.radius))
          - Math.min(...points.map((point) => point.radius)) > 1.0e-4) {
        openAftRimTriangles += 1;
      }
    }
    gui.ok(openAftRimTriangles > 0, 'Rocket open aft end closes the tube wall with an annular rim');
    gui.choose('#rocket-end-cap', 'closed');
    gui.equal(resetProfile.endCap, 'closed', 'Rocket aft end closed');
    const closedMesh = await gui.validMesh(id, 'rocket closed aft end');
    gui.equal(closedMesh.index.count, openMesh.index.count, 'Two discs replace the annular rim without triple edges');
    const closedPosition = closedMesh.getAttribute('position');
    const lastStation = resetProfile.stations[resetProfile.stations.length - 1];
    gui.closeTo(closedPosition.getX(closedPosition.count - 2), gui.app.geometry.getRocketBodyDesignParams(id).length,
      'Rocket closed aft cap reaches the outer aft face');
    gui.closeTo(closedPosition.getX(closedPosition.count - 1),
      gui.app.geometry.getRocketBodyDesignParams(id).length - lastStation.thickness,
      'Rocket closed aft cap uses the final station wall thickness');
    gui.tab('xsec');
    gui.enter('#rocket-station-index', 1);
    const shoulderBeforeTessellation = await gui.mesh(id);
    await gui.editPair('#xsec-utess', 5, 6);
    const shoulderAfterTessellation = await gui.mesh(id);
    gui.ok(shoulderAfterTessellation.getAttribute('position').count
      < shoulderBeforeTessellation.getAttribute('position').count,
    'Rocket shoulder segment divisions affect the rendered mesh');
    gui.tab('design');
    await gui.editPair('#rocket-nose-length', 0.65, 0.7);
    const shiftedProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.closeTo(shiftedProfile.stations[0].x, 0.7, 'Rocket shoulder follows an increased nose length');
    gui.ok(shiftedProfile.stations.slice(1).every((station, index, stations) =>
      station.x > shiftedProfile.stations[0].x
        && (index === stations.length - 1 || station.x < stations[index + 1].x)),
    'Rocket body stations remain ordered after nose length change');
    await gui.validMesh(id, 'rocket body after nose length shift');
    gui.tab('xsec');
    gui.click('#rocket-station-add');
    gui.click('#rocket-station-remove');
    await gui.validMesh(id, 'rocket axial stations');
    const malformedProfile = gui.app.geometry.getGeometryEntry(id).rocketBody.profile;
    malformedProfile.stations[1].x = malformedProfile.stations[0].x;
    malformedProfile.activeIndex = 99;
    const normalizedProfile = gui.app.geometry.getRocketBodyProfile(id);
    gui.ok(normalizedProfile.stations[1].x > normalizedProfile.stations[0].x,
      'Rocket profile normalization removes duplicate axial stations');
    gui.equal(normalizedProfile.activeIndex, normalizedProfile.stations.length - 1,
      'Rocket profile normalization clamps the active station');
    await gui.validMesh(id, 'normalized rocket axial stations');
  }],
  ['Cross-section inspector clips and restores the rocket body', async (gui) => {
    const { id } = await gui.add('rocket-body');
    gui.click('#cross-section-toggle');
    await gui.wait(() => gui.find('#cross-section-panel') && gui.app.scene.modules.crossSection.getState().active,
      'cross-section inspector');
    const section = gui.app.scene.modules.crossSection;
    const panelRect = document.getElementById('cross-section-panel').getBoundingClientRect();
    gui.ok(panelRect.left > window.innerWidth * 0.5, 'Cross-section panel is not on the right');
    gui.ok(gui.app.scene.modules.core.renderer.getContext().getContextAttributes().stencil,
      'Cross-section renderer has no stencil buffer');
    gui.ok(gui.app.scene.modules.outline.composer.renderTarget1.stencilBuffer
      && gui.app.scene.modules.outline.outlineComposer.renderTarget1.stencilBuffer,
    'Cross-section composer targets have no stencil buffer');
    const positionRanges = section.getPositionRanges();
    const xRange = document.getElementById('cross-section-tx-range');
    gui.closeTo(Number(xRange.min), positionRanges.x.min, 'Section X slider follows visible bounds');
    gui.closeTo(Number(xRange.max), positionRanges.x.max, 'Section X slider follows visible bounds');
    const originalMax = Number(xRange.max);
    const centerX = section.getState().position.x;
    gui.enter('#cross-section-tx', originalMax + 10);
    gui.ok(Number(xRange.max) > originalMax, 'Section X slider did not extend beyond its initial bounds');
    gui.enter('#cross-section-tx', centerX);
    const mesh = gui.app.scene.modules.visibility.getVisibleMeshes()
      .find((candidate) => candidate.userData.nodeId === id);
    gui.ok(mesh, 'Rocket mesh was not visible');
    gui.equal(section.getState().axis, 'x', 'Rocket section defaults to axial normal');
    gui.ok(mesh.material.clippingPlanes?.length === 1, 'Rocket material was not clipped');
    gui.ok(section.group.children.length > 1, 'Section cap geometry was not created');
    const outlineGeometry = section.group.children[0].geometry;
    const outlineCount = outlineGeometry.getAttribute('instanceStart')?.count
      ?? outlineGeometry.getAttribute('position')?.count ?? 0;
    const meshPositions = mesh.geometry.getAttribute('position');
    const meshIndices = mesh.geometry.index;
    let crossingTriangles = 0;
    for(let index = 0; index + 2 < meshIndices.count; index += 3) {
      const xs = [meshIndices.getX(index), meshIndices.getX(index + 1), meshIndices.getX(index + 2)]
        .map((vertex) => meshPositions.getX(vertex));
      if(Math.min(...xs) <= section.getState().position.x && Math.max(...xs) >= section.getState().position.x) {
        crossingTriangles += 1;
      }
    }
    gui.ok(outlineCount > 0,
      'Section intersection outline was not created (' + outlineCount + ', x=' + section.getState().position.x
      + ', vertices=' + mesh.geometry.getAttribute('position').count + ', indices=' + mesh.geometry.index?.count
      + ', bounds=' + mesh.geometry.boundingBox?.min.x + ':' + mesh.geometry.boundingBox?.max.x
      + ', crossing=' + crossingTriangles + ')');
    for(const axis of ['x', 'y', 'z']) {
      gui.click('#cross-section-axis-' + axis);
      gui.equal(section.getState().axis, axis, 'Section normal axis changed to ' + axis);
    }
    gui.slide('#cross-section-tx-range', 12);
    gui.closeTo(section.getState().position.x, 12, 'Section X slider moved the plane');
    const cap = section.group.children.find((child) => child.material?.uniforms?.uDirection);
    gui.ok(cap, 'Section hatch cap was not created');
    gui.click('#cross-section-axis-x');
    const planeNormal = () => {
      const { x, y, z, w } = cap.quaternion;
      return {
        x: 2 * (x * z + w * y),
        y: 2 * (y * z - w * x),
        z: 1 - 2 * (x * x + y * y)
      };
    };
    gui.enter('#cross-section-rx', 20);
    let normal = planeNormal();
    gui.closeTo(Math.abs(normal.x), 1, 'Section X rotation keeps the X normal', 0.02);
    gui.closeTo(normal.y, 0, 'Section X rotation does not tilt toward Y', 0.02);
    gui.closeTo(normal.z, 0, 'Section X rotation does not tilt toward Z', 0.02);
    gui.enter('#cross-section-rx', 0);
    gui.enter('#cross-section-rz', 20);
    normal = planeNormal();
    gui.ok(Math.abs(normal.y) > 0.1, 'Section Z rotation tilts the X-normal plane around Z');
    gui.enter('#cross-section-rz', 0);
    const exerciseRange = async (rangeSelector) => {
      const range = gui.control(rangeSelector);
      const min = Number(range.min);
      const max = Number(range.max);
      const next = min + (max - min) * 0.6;
      range.value = String(next);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      const increase = gui.stepperSelector(rangeSelector, 1);
      const decrease = gui.stepperSelector(rangeSelector, -1);
      if(gui.find(increase)) {
        gui.click(increase);
        gui.click(decrease);
      }
    };
    for(const axis of ['x', 'y', 'z']) {
      await exerciseRange('#cross-section-t' + axis + '-range');
      await exerciseRange('#cross-section-r' + axis + '-range');
    }
    const expectedRotation = { ...section.getState().rotation };
    for(const [field, value] of [['rx', 15], ['ry', 20], ['rz', 25]]) {
      const capRotation = cap.quaternion.clone();
      gui.enter('#cross-section-' + field, value);
      expectedRotation[field.slice(1)] = value;
      for(const key of ['x', 'y', 'z']) {
        gui.closeTo(section.getState().rotation[key], expectedRotation[key],
          'Section ' + field.toUpperCase() + ' preserves rotation ' + key.toUpperCase());
      }
      gui.ok(capRotation.angleTo(cap.quaternion) > 0.1,
        'Section hatch did not follow ' + field.toUpperCase() + ' plane rotation');
    }
    const expectedPosition = { ...section.getState().position };
    for(const [field, value] of [['tx', 12], ['ty', 0.2], ['tz', 0.3]]) {
      gui.enter('#cross-section-' + field, value);
      expectedPosition[field.slice(1)] = value;
      for(const key of ['x', 'y', 'z']) {
        gui.closeTo(section.getState().position[key], expectedPosition[key],
          'Section ' + field.toUpperCase() + ' preserves position ' + key.toUpperCase());
      }
    }
    gui.click('#cross-section-flip');
    gui.equal(section.getState().flipped, true, 'Section retained-side flip did not apply');
    gui.click('#cross-section-close');
    gui.equal(section.getState().active, false, 'Section inspector did not close');
    gui.ok(!mesh.material.clippingPlanes?.length, 'Rocket material clipping was not restored');
  }],

  ['Cross-section caps follow transformed wing and rocket-body intersections', async (gui) => {
    const { id: rocketId } = await gui.add('rocket-body');
    const { id: wingId } = await gui.add('wing');
    const rocketXform = { ...gui.app.geometry.getXform(rocketId), xLoc: 4, yLoc: -1.2, zLoc: 0.7,
      xRot: 23, yRot: -37, zRot: 41 };
    const wingXform = { ...gui.app.geometry.getXform(wingId), xLoc: -2.5, yLoc: 1.4, zLoc: -0.6,
      xRot: -19, yRot: 31, zRot: -28 };
    gui.app.scene.applyXformToRender(rocketId, rocketXform);
    gui.app.scene.applyXformToRender(wingId, wingXform);
    gui.click('#cross-section-toggle');
    await gui.wait(() => gui.app.scene.modules.crossSection.getState().active, 'transformed cross-section');
    const section = gui.app.scene.modules.crossSection;
    const state = section.getState();
    const position = new THREE.Vector3(state.position.x, state.position.y, state.position.z);
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      THREE.MathUtils.degToRad(31),
      THREE.MathUtils.degToRad(-23),
      THREE.MathUtils.degToRad(47),
      'XYZ'
    ));
    section.setMatrix(new THREE.Matrix4().compose(position, rotation, new THREE.Vector3(1, 1, 1)));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, 1).applyQuaternion(rotation), position
    );
    const outline = section.group.children[0].geometry;
    const starts = outline.getAttribute('instanceStart');
    const ends = outline.getAttribute('instanceEnd');
    gui.ok(starts && ends && starts.count > 0, 'Transformed section intersection outline is empty');
    for(let index = 0; index < starts.count; index += 1) {
      for(const attribute of [starts, ends]) {
        const point = new THREE.Vector3().fromBufferAttribute(attribute, index);
        gui.closeTo(Math.abs(plane.distanceToPoint(point)), 0,
          'Transformed section outline left the cut plane', 1.0e-4);
      }
    }
    const caps = section.group.children.filter((child) => child.material?.uniforms?.uDirection && child.visible);
    gui.ok(caps.length > 0, 'Transformed section hatch cap is not visible');
    caps.forEach((cap) => {
      cap.updateMatrixWorld(true);
      const positions = cap.geometry.getAttribute('position');
      gui.ok(positions.count > 4, 'Transformed hatch cap fell back to a rectangular boundary');
      gui.ok(cap.geometry.index?.count > 0, 'Transformed hatch cap has no triangles');
      for(let index = 0; index < positions.count; index += 1) {
        const point = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(cap.matrixWorld);
        gui.closeTo(Math.abs(plane.distanceToPoint(point)), 0,
          'Transformed hatch cap left the cut plane', 1.0e-4);
      }
    });
    gui.click('#cross-section-close');
  }],

  ['Cross-section hatch triangulates a rotated wing cut', async (gui) => {
    await gui.add('wing');
    gui.click('#cross-section-toggle');
    await gui.wait(() => gui.app.scene.modules.crossSection.getState().active, 'rotated wing cross-section');
    const section = gui.app.scene.modules.crossSection;
    section.setAxis('x');
    section.setRotation({ x: 0, y: 59.2205405314, z: 0 });
    const cap = section.group.children.find((child) => child.material?.uniforms?.uDirection);
    gui.ok(cap?.visible, 'Rotated wing hatch cap is not visible');
    gui.ok(cap?.geometry.index?.count > 0, 'Rotated wing hatch cap has no triangles');
    gui.click('#cross-section-close');
  }]
];
