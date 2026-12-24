/**
 * @file Exercises geometry builder choices through their rendered controls.
 * @license LGPL-3.0-or-later
 */

const camel = (key) => key.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());

const wingDimensions = [
  ['span', 8, 9], ['root-chord', 4, 5], ['tip-chord', 1.8, 2.4],
  ['sweep', 12, 18], ['dihedral', 4, 7], ['twist', -3, -7], ['twist-loc', 0.3, 0.6]
];

const joints = ['shoulder-abad', 'shoulder-fe', 'shoulder-ie', 'elbow', 'forearm',
  'wrist', 'hip-abad', 'hip-fe', 'knee', 'ankle'];

const sourceAndWire = (gui, id) => {
  const mesh = gui.app.scene.modules.visibility.getVisibleMeshes()
    .find((candidate) => candidate.userData.nodeId === id && !candidate.userData.symmetry);
  return { mesh, wire: mesh?.parent.children.find((object) => object.isLineSegments) };
};

const wireContainsVertex = (wire, mesh, vertex) => {
  const wireIndex = wire.geometry.getIndex();
  if(wireIndex) {
    return Array.from({ length: wireIndex.count }, (_, index) => wireIndex.getX(index)).includes(vertex);
  }
  const meshPositions = mesh.getAttribute('position');
  const wirePositions = wire.geometry.getAttribute('position');
  const point = [meshPositions.getX(vertex), meshPositions.getY(vertex), meshPositions.getZ(vertex)];
  return Array.from({ length: wirePositions.count }, (_, index) => index)
    .some((index) => wirePositions.getX(index) === point[0]
      && wirePositions.getY(index) === point[1] && wirePositions.getZ(index) === point[2]);
};

export const builderTests = [
  ['Wing section dimensions, tessellation and station name are editable', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('sect');
    gui.click('#sect-split');
    gui.click('#sect-split');
    const read = () => gui.app.geometry.getWingSectionState(id);
    const active = () => read().sections[read().activeIndex];
    await gui.editPair('#sect-index', 3, 2, () => read().activeIndex + 1);
    gui.enter('#sect-name', 'Mid-wing panel');
    gui.equal(active().name, 'Mid-wing panel', 'Wing section name');
    for(const [field, typed, slid] of [...wingDimensions,
      ['sweep-loc', 0.2, 0.4], ['sec-sweep-loc', 0.65, 0.8]]) {
      await gui.editPair('#sect-' + field, typed, slid, () => active()[camel(field)]);
    }
    await gui.editPair('#sect-utess', 9, 13, () => active().sectUTess);
    await gui.validMesh(id);
  }],

  ['Fuselage station positions, dimensions, and section operations rebuild the body', async (gui) => {
    const { id } = await gui.add('fuselage');
    gui.tab('design');
    await gui.editPair('#design-length', 12, 14, () => gui.app.geometry.getFuselageDesignParams(id).length);
    gui.tab('xsec');
    gui.enter('#xsec-index', 3);
    const read = () => gui.app.geometry.getFuselageXSecState(id);
    const active = () => read().sections[read().activeIndex];
    gui.enter('#xsec-name', 'Cabin station');
    gui.equal(active().name, 'Cabin station', 'Fuselage station name');
    gui.choose('#xsec-type', 'ellipse');
    for(const [field, key, typed, slid] of [
      ['xloc', 'xLoc', 0.4, 0.5], ['yloc', 'yLoc', 0.02, 0.04], ['zloc', 'zLoc', 0.01, 0.03],
      ['utess', 'sectUTess', 9, 13]
    ]) {
      await gui.editPair('#xsec-' + field, typed, slid, () => active()[key]);
    }
    for(const field of ['width', 'height']) {
      await gui.editPair('#xsec-' + field, 1.1, 1.3, () => active().shape[field]);
    }
    const count = read().sections.length;
    gui.click('#xsec-copy');
    gui.ok(read().clipboard, 'Fuselage copy populated the station clipboard');
    gui.click('#xsec-insert');
    gui.equal(read().sections.length, count + 1, 'Inserted fuselage station count');
    const destination = { id: active().id, width: active().shape.width, xLoc: active().xLoc };
    gui.choose('#xsec-type', 'rounded_rectangle');
    gui.click('#xsec-paste');
    gui.equal(active().shape.type, read().clipboard.shape.type, 'Pasted fuselage profile family');
    gui.equal(active().shape.width, destination.width, 'Paste preserves destination width');
    gui.equal(active().xLoc, destination.xLoc, 'Paste preserves destination position');
    gui.ok(active().id !== destination.id, 'Paste gives the replacement station a new identity');
    gui.click('#xsec-cut');
    gui.equal(read().sections.length, count, 'Cut fuselage station count');
    const mesh = await gui.validMesh(id);
    mesh.computeBoundingBox();
    gui.closeTo(mesh.boundingBox.max.x, 14, 'Rendered fuselage length');
  }],

  ['Fuselage rectangle-to-circle loft keeps section symmetry and node correspondence', async (gui) => {
    const { id } = await gui.add('fuselage');
    gui.tab('xsec');
    gui.enter('#xsec-index', 2);
    gui.choose('#xsec-type', 'rectangle');
    await gui.editPair('#xsec-width', 2, 2, () => {
      const state = gui.app.geometry.getFuselageXSecState(id);
      return state.sections[state.activeIndex].shape.width;
    });
    await gui.editPair('#xsec-height', 2, 2, () => {
      const state = gui.app.geometry.getFuselageXSecState(id);
      return state.sections[state.activeIndex].shape.height;
    });
    await gui.editPair('#xsec-utess', 2, 2, () => {
      const state = gui.app.geometry.getFuselageXSecState(id);
      return state.sections[state.activeIndex].sectUTess;
    });

    gui.enter('#xsec-index', 3);
    gui.choose('#xsec-type', 'circle');
    await gui.editPair('#xsec-width', 2, 2, () => {
      const state = gui.app.geometry.getFuselageXSecState(id);
      return state.sections[state.activeIndex].shape.width;
    });

    const state = gui.app.geometry.getFuselageXSecState(id);
    const design = gui.app.geometry.getFuselageDesignParams(id);
    const mesh = await gui.validMesh(id, 'fuselage rectangle-to-circle loft');
    const position = mesh.getAttribute('position');
    const collectRing = (x) => {
      let distance = Number.POSITIVE_INFINITY;
      const ring = [];
      for(let vertex = 0; vertex < position.count; vertex += 1) {
        const currentDistance = Math.abs(position.getX(vertex) - x);
        if(currentDistance < distance - 1.0e-5) {
          distance = currentDistance;
          ring.length = 0;
        }
        if(Math.abs(currentDistance - distance) < 1.0e-5) {
          ring.push([position.getY(vertex), position.getZ(vertex)]);
        }
      }
      return ring;
    };
    const firstX = state.sections[1].xLoc * design.length;
    const secondX = state.sections[2].xLoc * design.length;
    const rectangleRing = collectRing(firstX);
    const circleRing = collectRing(secondX);
    const midpointRing = collectRing((firstX + secondX) * 0.5);
    const distanceToSegment = (point, start, end) => {
      const dx = end[0] - start[0];
      const dz = end[1] - start[1];
      const lengthSquared = dx * dx + dz * dz;
      const t = lengthSquared > 0
        ? Math.max(0, Math.min(1, ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / lengthSquared))
        : 0;
      return Math.hypot(point[0] - (start[0] + t * dx), point[1] - (start[1] + t * dz));
    };
    const boundaryDistance = (ring, point) => Math.min(...ring.map((start, index) =>
      distanceToSegment(point, start, ring[(index + 1) % ring.length])));
    const assertSymmetric = (ring, label) => {
      gui.ok(ring.length > 8, label + ' is missing perimeter samples');
      ring.forEach(([y, z]) => {
        gui.ok(boundaryDistance(ring, [-y, z]) < 2.0e-3 && boundaryDistance(ring, [y, -z]) < 2.0e-3,
          label + ' is symmetric about both section axes at [' + y + ', ' + z + ']' +
            ' (mirrors ' + boundaryDistance(ring, [-y, z]) + ', ' + boundaryDistance(ring, [y, -z]) + ')');
      });
    };
    assertSymmetric(rectangleRing, 'Rectangle station');
    assertSymmetric(circleRing, 'Circle station');
    assertSymmetric(midpointRing, 'Rectangle-to-circle midpoint');

    const rectangleCorners = new Set();
    gui.ok(rectangleRing.some(([y, z]) => Math.abs(y + 1) < 2.0e-4 && Math.abs(z) < 2.0e-4),
      'Rectangle station retains its opposite center landmark');
    rectangleRing.forEach(([y, z]) => {
      gui.ok(Math.min(Math.abs(Math.abs(y) - 1), Math.abs(Math.abs(z) - 1)) < 2.0e-4,
        'Rectangle station contains only its four straight edges');
      if(Math.abs(Math.abs(y) - 1) < 2.0e-4 && Math.abs(Math.abs(z) - 1) < 2.0e-4) {
        rectangleCorners.add(Math.sign(y) + ':' + Math.sign(z));
      }
    });
    gui.equal(rectangleCorners.size, 4, 'Rectangle station retains all mandatory corner nodes');
    circleRing.forEach(([y, z]) => {
      gui.closeTo(Math.hypot(y, z), 1, 'Circle station remains circular', 1.0e-2);
    });
  }],

  ['Body of revolution diameter and angle controls rebuild its surface', async (gui) => {
    const { id } = await gui.add('bor');
    gui.tab('design');
    const read = () => gui.app.geometry.getBorDesignParams(id);
    for(const field of ['diameter', 'angle']) {
      await gui.varyPair('#design-bor-' + field, () => read()[field]);
    }
    await gui.validMesh(id);
  }],

  ['Wing plan inputs and sliders update the panel used for the mesh', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('plan');
    for(const [field, typed, slid] of wingDimensions) {
      await gui.editPair('#plan-' + field, typed, slid, () => gui.app.geometry.getGeometryEntry(id).wing.plan[camel(field)]);
    }
    const mesh = await gui.validMesh(id);
    mesh.computeBoundingBox();
    gui.closeTo(mesh.boundingBox.max.y, 9, 'Wing semispan');
  }],

  ['Shaded-wire preserves cap triangle fans', async (gui) => {
    const { id } = await gui.add('disk');
    const disk = await gui.validMesh(id, 'disk');
    const { wire } = sourceAndWire(gui, id);
    gui.tab('gen');
    gui.choose('#display-mode', 'shaded-wire');
    gui.ok(wire?.visible, 'Disk shaded-wire overlay is visible');
    gui.ok(wire.geometry.getAttribute('position').count > 0, 'Disk cap perimeter remains visible');
    gui.ok(wireContainsVertex(wire, disk, 0),
      'Disk shaded-wire overlay includes fan spokes from its center vertex');
  }],

  ['Wing Solid and fuselage surface types rebuild open, solid, and thin-wall surfaces', async (gui) => {
    const { id: wingId } = await gui.add('wing');
    gui.tab('plan');
    const openWing = await gui.validMesh(wingId, 'open wing');
    gui.click('#plan-solid');
    const closedWing = await gui.validMesh(wingId, 'solid wing');
    const wingPlan = gui.app.geometry.getGeometryEntry(wingId).wing.plan;
    gui.equal(wingPlan.solid, true, 'Wing Solid control');
    gui.ok(closedWing.index.count > openWing.index.count, 'Solid wing closes both open ends');
    const { wire: shadedWire } = sourceAndWire(gui, wingId);
    gui.tab('gen');
    gui.choose('#display-mode', 'shaded-wire');
    gui.ok(shadedWire?.visible, 'Solid wing shaded-wire overlay is visible');
    const openVertexCount = openWing.getAttribute('position').count;
    const appendedVertexCount = closedWing.getAttribute('position').count - openVertexCount;
    const capVertexCount = appendedVertexCount / 2;
    gui.ok(Number.isInteger(capVertexCount) && capVertexCount > 3,
      'Solid wing appends independent root and tip cap vertices');
    const capCenters = [openVertexCount, openVertexCount + capVertexCount];
    capCenters.forEach((capCenter) => {
      gui.ok(wireContainsVertex(shadedWire, closedWing, capCenter),
        'Wing shaded-wire overlay includes cap triangle fan spokes');
    });
    const normals = closedWing.getAttribute('normal');
    gui.closeTo(normals.getY(capCenters[0]), -1, 'Solid wing root faces inward along the span axis');
    gui.closeTo(normals.getY(capCenters[1]), 1, 'Solid wing tip faces outward along the span axis');
    const normalizedDot = (first, second) => {
      const ax = normals.getX(first);
      const ay = normals.getY(first);
      const az = normals.getZ(first);
      const bx = normals.getX(second);
      const by = normals.getY(second);
      const bz = normals.getZ(second);
      return (ax * bx + ay * by + az * bz)
        / (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz));
    };
    capCenters.forEach((capCenter) => {
      for(let vertex = capCenter + 1; vertex < capCenter + capVertexCount; vertex += 1) {
        if(Number.isFinite(normalizedDot(capCenter, vertex))) {
          gui.ok(normalizedDot(capCenter, vertex) > 0.999,
            'Planar wing cap has one consistent shaded normal');
        }
      }
    });
    const hasSharpRootEdge = Array.from({ length: capVertexCount - 1 }, (_, point) => point)
      .some((point) => {
        const dot = normalizedDot(point, capCenters[0] + 1 + point);
        return Number.isFinite(dot) && Math.abs(dot) < 0.95;
      });
    gui.ok(hasSharpRootEdge, 'Wing root cap normal remains sharp against the side surface');
    gui.tab('plan');
    gui.click('#plan-solid');
    gui.equal(gui.app.geometry.getGeometryEntry(wingId).wing.plan.solid, false,
      'Wing Solid control opens both ends');

    const { id: fuselageId } = await gui.add('fuselage');
    gui.click(gui.row(fuselageId));
    gui.equal(gui.app.geometry_browser.getState().selectedId, fuselageId, 'Fuselage selected for surface type control');
    gui.tab('design');
    const openFuselage = await gui.validMesh(fuselageId, 'open fuselage');
    gui.choose('#fuselage-surface-type', 'solid');
    const solidFuselage = await gui.validMesh(fuselageId, 'solid fuselage');
    const readFuselageDesign = () => gui.app.geometry.getFuselageDesignParams(fuselageId);
    gui.equal(readFuselageDesign().surfaceType, 'solid', 'Fuselage Solid surface type');
    gui.ok(solidFuselage.index.count > openFuselage.index.count, 'Solid fuselage closes both open ends');
    const { wire: fuselageWire } = sourceAndWire(gui, fuselageId);
    gui.tab('gen');
    gui.choose('#display-mode', 'shaded-wire');
    gui.ok(fuselageWire?.visible, 'Solid fuselage shaded-wire overlay is visible');
    gui.ok(solidFuselage.getAttribute('position').count > openFuselage.getAttribute('position').count,
      'Solid fuselage appends cap-specific vertices for sharp normals');
    gui.tab('design');
    gui.choose('#fuselage-surface-type', 'open');
    gui.equal(readFuselageDesign().surfaceType, 'open', 'Fuselage Open surface type');

    gui.tab('xsec');
    gui.enter('#xsec-index', 3);
    gui.ok(gui.find('#xsec-wall-thickness').disabled, 'Wall thickness is disabled for an Open fuselage');
    gui.tab('design');
    gui.choose('#fuselage-surface-type', 'thin');
    gui.tab('xsec');
    const sections = gui.app.geometry.getFuselageXSecState(fuselageId);
    const active = () => sections.sections[sections.activeIndex];
    const outerVertices = openFuselage.getAttribute('position').count;
    gui.ok(!gui.find('#xsec-wall-thickness').disabled, 'Thin wall enables wall thickness');
    await gui.editPair('#xsec-wall-thickness', 0.2, 0.3, () => active().wallThickness);
    const hollowFuselage = await gui.validMesh(fuselageId, 'thick-wall fuselage');
    gui.equal(readFuselageDesign().surfaceType, 'thin', 'Wall thickness does not change the selected surface type');
    gui.ok(hollowFuselage.getAttribute('position').count > outerVertices,
      'Positive wall thickness adds an inner fuselage surface');
  }],

  ['Choose every wing airfoil family', async (gui) => {
    const { id } = await gui.add('wing');
    gui.tab('sect');
    gui.click('#sect-split');
    gui.click('#sect-split');
    gui.click(gui.row(id));
    gui.tab('airfoil');
    const sections = gui.app.geometry.getWingAirfoilsState(id);
    const selector = '#airfoil-section';
    gui.equal(gui.options(selector).length, sections.sections.length, 'All wing stations are selectable');
    for(const station of gui.options(selector)) {
      gui.choose(selector, station);
      gui.equal(sections.activeIndex, Number(station), 'Active airfoil station');
    }
    const family = '#airfoil-type';
    for(const value of gui.options(family)) {
      gui.choose(family, value);
      gui.equal(sections.sections[sections.activeIndex].type, value, 'Wing airfoil family');
      await gui.validMesh(id, 'wing with ' + value);
    }
  }],

  ...[
    ['fuselage', 'getFuselageXSecState'],
    ['bor', 'getBorXSecState']
  ].map(([type, reader]) => ['Choose every ' + type + ' cross-section profile', async (gui) => {
    const { id } = await gui.add(type);
    gui.tab('xsec');
    const read = () => gui.app.geometry[reader](id);
    if(type === 'fuselage') {
      await gui.editPair('#xsec-index', 2, 3, () => read().activeIndex + 1);
    }
    const family = '#xsec-type';
    for(const value of gui.options(family)) {
      gui.choose(family, value);
      const sections = read();
      gui.equal(sections.sections[sections.activeIndex].shape.type, value, type + ' cross-section family');
      await gui.validMesh(id, type + ' with ' + value);
    }
  }]),

  ['Propeller mode and blade count change the mesh topology', async (gui) => {
    const { id } = await gui.add('prop');
    gui.tab('design');
    const read = () => gui.app.geometry.getPropDesignParams(id);
    const triangleCounts = {};
    const mode = '#prop-mode';
    for(const value of gui.options(mode)) {
      gui.choose(mode, value);
      gui.equal(read().propMode, value, 'Propeller mode');
      triangleCounts[value] = (await gui.validMesh(id)).getIndex().count / 3;
    }
    gui.equal(triangleCounts.both, triangleCounts.blades + triangleCounts.disk, 'Combined blade and disk triangle count');
    gui.choose(mode, 'blades');
    const original = read().numBlades;
    await gui.editPair('#prop-num-blades', 4, 5, () => read().numBlades, async (_control, value) => {
      const mesh = await gui.validMesh(id);
      gui.equal(mesh.getIndex().count / 3, triangleCounts.blades * value / original, 'Blade triangle count');
    });
    await gui.editPair('#prop-diameter', 6, 7, () => read().diameter);
  }],

  ['Human pose presets and all joint editors update the posed body', async (gui) => {
    const { id } = await gui.add('human');
    const reference = (await gui.validMesh(id)).getAttribute('position').array.slice();
    const read = () => gui.app.geometry.getHumanPoseParams(id);
    gui.tab('pose');
    const preset = '#pose-preset';
    for(const value of gui.options(preset)) {
      gui.choose(preset, value);
      gui.equal(read().presetPose, value, 'Human pose preset');
      await gui.validMesh(id);
    }
    gui.choose(preset, 'standing');
    gui.click('#pose-rlsym');
    gui.equal(read().rlSym, false, 'Independent left and right joint settings');
    for(const field of ['back', 'waist', 'nod', 'rotate-head',
      ...['rt', 'lt'].flatMap((side) => joints.map((joint) => joint + '-' + side))]) {
      await gui.editPair('#pose-' + field, 7, 12, () => read()[camel(field)]);
    }
    const posed = (await gui.validMesh(id)).getAttribute('position');
    gui.equal(posed.array.length, reference.length, 'Posing preserves vertex count');
    gui.ok(posed.array.some((value, i) => value !== reference[i]), 'Pose edits did not change the rendered body');
  }],

  ['Human units, populations, and skeleton toggle update the editor', async (gui) => {
    const { id } = await gui.add('human');
    await gui.validMesh(id);
    gui.tab('anthro');
    const read = () => gui.app.geometry.getHumanAnthropometricParams(id);
    for(const [selector, key] of [['#anthro-length-unit', 'lengthUnit'], ['#anthro-mass-unit', 'massUnit'], ['#anthro-gender', 'gender']]) {
      for(const value of gui.options(selector)) {
        gui.choose(selector, value);
        gui.equal(read()[key], value, 'Human ' + key);
        await gui.validMesh(id);
      }
    }
    const prior = read().showSkeleton;
    gui.click('#anthro-show-skel');
    gui.equal(read().showSkeleton, !prior, 'Human skeleton visibility');
  }]
];

builderTests.push(['Human measurements and computed anthropometric outputs update together', async (gui) => {
  const { id } = await gui.add('human');
  await gui.validMesh(id);
  gui.tab('anthro');
  gui.choose('#anthro-length-unit', 'cm');
  const read = () => gui.app.geometry.getHumanAnthropometricParams(id);
  for(const [field, key, typed, slid] of [
    ['stature', 'stature', 172, 180], ['stature-pct', 'staturePct', 0.3, 0.6],
    ['bmi', 'bmi', 23, 29], ['bmi-pct', 'bmiPct', 0.3, 0.6],
    ['age', 'age', 35, 50], ['sitfrac', 'sitFrac', 0.48, 0.54]
  ]) {
    await gui.editPair('#anthro-' + field, typed, slid, () => read()[key]);
  }
  gui.assertHidden('#anthro-auto-density');
  const priorBmi = read().bmi;
  for(const value of [70, 80]) {
    const range = gui.find('#anthro-mass-range');
    const step = Number(range.step);
    const min = Number(range.min);
    const mass = Number((min + step * Math.round((value - min) / step)).toFixed(7));
    if(value === 70) {
      gui.enter('#anthro-mass', mass);
    } else {
      gui.slide('#anthro-mass-range', mass);
    }
    gui.closeTo(read().mass, mass, 'Edited anthropometric mass', 1e-4);
  }
  gui.ok(Math.abs(read().bmi - priorBmi) > 0.01, 'Changing mass did not update BMI');
  await gui.exerciseSteppers('#anthro-mass-range', () => read().mass);
  gui.ok(Number(gui.find('#anthro-volume').value) > 0, 'Human volume output');
  await gui.validMesh(id);
}]);
