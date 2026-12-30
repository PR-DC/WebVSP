/**
 * @file Compares visible editor meshes with the frozen geometry baseline.
 * @license LGPL-3.0-or-later
 */

import { measureCoordinates, topologyBytes } from '../shape-measurement.js';

let baseline;

// Keep the original Rust coordinate reference. The cone and pod now have
// outward winding and one triangle per sector at each collapsed ring.
const closedTipIndices = {
  'cone/default': { length: 3072, sha256: '31d3f46433d47b5546ffe76c6f36c2c96f7ffd4621b205831860dc356add3566' },
  'pod/default': { length: 5952, sha256: 'ee87cc191758f7425cace89089cd01c6cb01c1c5e9cbbf2cdf9ab7bcd9d066a3' }
};

/**
 * Compares rendered components against the frozen geometry baselines.
 */
class WEBVSP_SHAPE_TESTS {

  /**
   * Compares the measured shape against the frozen reference data.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {string} id
   * @param {string} name
   * @returns {Promise<void>}
   */
  static async compare(gui, id, name) {
    baseline ??= fetch(new URL('../fixtures/shape-baseline.json', import.meta.url)).then((response) => {
      if(!response.ok) {
        throw new Error('Could not read shape baseline');
      }
      return response.json();
    });
    const expected = (await baseline).cases[name];
    gui.ok(expected, 'Missing frozen shape ' + name);
    const mesh = await gui.validMesh(id);
    const position = mesh.getAttribute('position');
    let coordinates = position.array;
    let indices = mesh.getIndex().array;
    if(name.startsWith('duct/')) {
      // The frozen duct wraps each row through a single trailing-edge vertex.
      // Verify both sides of the split, then compare the original geometry and winding.
      const columns = gui.app.geometry.getDuctDesignParams(id).chordDivs * 2;
      const stride = columns + 1;
      const normal = mesh.getAttribute('normal');
      for(let i = 0; i < position.count; i += stride) {
        const end = i + columns;
        for(const axis of ['getX', 'getY', 'getZ']) {
          gui.equal(position[axis](i), position[axis](end), 'Duct trailing edge stays closed');
        }
        const dot = normal.getX(i) * normal.getX(end) + normal.getY(i) * normal.getY(end)
          + normal.getZ(i) * normal.getZ(end);
        gui.ok(dot < 0, 'Duct trailing edge has independent inner and outer normals');
      }
      coordinates = coordinates.filter((_, i) => Math.floor(i / 3) % stride !== columns);
      indices = indices.map((i) => Math.floor(i / stride) * columns + (i % stride) % columns);
    }
    const points = measureCoordinates(coordinates, 3);
    gui.equal(points.count, expected.positions.count, name + ' vertex count');
    for(const metric of ['min', 'max', 'mean', 'rms', 'samples']) {
      gui.equal(points[metric].length, expected.positions[metric].length, name + ' ' + metric + ' length');
      points[metric].forEach((value, index) => {
        const reference = expected.positions[metric][index];
        gui.closeTo(value, reference, name + ' ' + metric + '[' + index + ']', 2e-5 + 1e-5 * Math.abs(reference));
      });
    }
    const topology = closedTipIndices[name] ?? expected.indices;
    gui.equal(indices.length, topology.length, name + ' index count');
    const digest = await crypto.subtle.digest('SHA-256', topologyBytes(indices));
    const hex = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
    gui.equal(hex, topology.sha256, name + ' ordered triangle connectivity');
    if(expected.volume !== undefined) {
      const actual = gui.app.geometry.getHumanAnthropometricParams(id).volume;
      gui.closeTo(actual, expected.volume, name + ' volume', 2e-5 + 1e-5 * Math.abs(expected.volume));
    }
  }
}

const { compare } = WEBVSP_SHAPE_TESTS;

export const shapeTests = [
  ...['box', 'cone', 'disk', 'ellipsoid', 'pod', 'bor', 'duct', 'fuselage'].map((type) =>
    ['Frozen shape from the ' + type + ' Add control', async (gui) => {
      const { id } = await gui.add(type);
      await compare(gui, id, type + '/default');
    }]),
  ['Frozen tapered wing configured in the Plan tab', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('design');
    for(const [field, value] of [['span', 7], ['root-chord', 3.5], ['tip-chord', 1.75],
      ['sweep', 27], ['dihedral', 6], ['twist', -3]]) {
      gui.enter('#plan-' + field, value);
    }
    await compare(gui, id, 'wing/tapered');
  }],
  ['Frozen inverted duct configured in the Design tab', async (gui) => {
    const { id } = await gui.add('duct');
    gui.tab('gen');
    gui.enter('#gen-tess-chord', 25);
    gui.tab('design');
    for(const [field, value] of [['spine-shape', 0.7], ['spine-width', 4], ['spine-height', 1],
      ['airfoil-chord', 1], ['airfoil-thickness', 0.13], ['airfoil-camber', 0.04], ['airfoil-camber-loc', 0.4]]) {
      gui.enter('#duct-' + field, value);
    }
    gui.click('#duct-airfoil-invert');
    const design = gui.app.geometry.getDuctDesignParams(id);
    gui.equal(design.spine.width, 4, 'Duct width after editing ' + JSON.stringify(design));
    await compare(gui, id, 'duct/asymmetric-inverted');
  }],
  ['Frozen rotated body of revolution from the Design and XSec tabs', async (gui) => {
    const { id } = await gui.add('bor');
    gui.tab('design');
    gui.enter('#design-bor-diameter', 4.6);
    gui.enter('#design-bor-angle', 30);
    gui.tab('xsec');
    gui.choose('#xsec-type', 'ellipse');
    for(const [field, value] of [['width', 3.1], ['height', 0.9]]) {
      gui.enter('#xsec-' + field, value);
    }
    await compare(gui, id, 'bor/rotated');
  }],
  ['Frozen propeller shapes selected through the mode control', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    for(const mode of gui.options('#prop-mode')) {
      gui.choose('#prop-mode', mode);
      await compare(gui, id, 'propeller/' + mode);
    }
  }],
  ['Frozen folded reverse propeller from the modeling controls', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    gui.enter('#prop-num-blades', 2);
    gui.click('#prop-reverse');
    gui.click('#prop-cylindrical');
    gui.enter('#prop-precone', 8);
    gui.tab('more');
    gui.enter('#prop-fold-angle', 18);
    gui.enter('#prop-fold-axial', 0.2);
    gui.enter('#prop-fold-azimuth', 15);
    gui.equal(gui.app.geometry.getPropDesignParams(id).numBlades, 2, 'Folded propeller blade count');
    await compare(gui, id, 'propeller/folding-reversed');
  }],
  ['Frozen standing and asymmetric body from pose controls', async (gui) => {
    const { id } = await gui.add('human');
    await gui.validMesh(id);
    await compare(gui, id, 'human/male/standing');

    gui.tab('pose');
    gui.click('#pose-rlsym');
    for(const [field, angle] of [
      ['shoulder-abad-lt', 15], ['shoulder-fe-lt', 1], ['elbow-lt', 72], ['hip-fe-rt', 34], ['knee-rt', 56], ['nod', -13]
    ]) {
      gui.enter('#pose-' + field, angle);
    }
    await compare(gui, id, 'human/male/asymmetric');
  }],
  ['Frozen human shapes from a loaded project', async (gui) => {
    await gui.app.bridge.test.openFixture('human-baselines');
    await gui.panel('io');
    gui.click('#load-wvsp');
    const nodes = await gui.wait(() => gui.children().length === 4 && gui.children(), 'four loaded human components');
    for(const { id } of nodes) {
      await compare(gui, id, 'human/' + id.replace('-', '/'));
    }
  }],
  ['Legacy human projects preserve their original mesh and volume', async (gui) => {
    const { id } = await gui.add('human');
    const meters = (await gui.validMesh(id)).getAttribute('position').array.slice();
    const read = () => gui.app.geometry.getHumanAnthropometricParams(id);
    const cubicMeters = read().volume;
    const previous = gui.app.commands.getSnapshot();
    Object.assign(previous.geometries[id].human.anthropometric, { lengthUnit: 'cm', stature: 175.5 });
    gui.app.commands.applySnapshot(previous);
    gui.closeTo(read().stature, 175.5, 'Stature in centimeters');
    const centimeters = (await gui.validMesh(id)).getAttribute('position').array;
    gui.equal(centimeters.length, meters.length, 'Unit change preserves vertex count');
    meters.forEach((value, index) => gui.closeTo(centimeters[index], value * 100, 'Scaled coordinate ' + index, 2e-4));
    gui.closeTo(read().volume, cubicMeters * 1e6, 'Volume in cubic centimeters', 0.05);
  }]
];
