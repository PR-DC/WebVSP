/**
 * @file Verifies the generated profile point controls and mouse-driven curve editor.
 * @license LGPL-3.0-or-later
 */

const editors = [
  ['wing', 'airfoil', 'airfoil', 'getWingAirfoilsState', (section) => section],
  ['fuselage', 'xsec', 'xsec', 'getFuselageXSecState', (section) => section.shape],
  ['prop', 'xsec', 'propsec-airfoil', 'getPropSectionState', (section) => section.airfoil]
];

/**
 * Drives point selection, dragging and zoom in rendered curve editors.
 */
class WEBVSP_CURVE_TESTS {

  /**
   * Locates a canvas point or blank space by the cursor feedback seen by the user.
   * @param {HTMLCanvasElement} canvas
   * @param {unknown} cursor
   * @returns {object}
   */
  static canvasTarget(canvas, cursor) {
    canvas.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const rect = canvas.getBoundingClientRect();
    const candidates = [];
    for(let y = 16; y < rect.height - 16; y += 6) {
      for(let x = 24; x < rect.width - 24; x += 6) {
        candidates.push({ x, y, distance: Math.hypot(x - rect.width / 2, y - rect.height / 2) });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    for(const candidate of candidates) {
      const x = Math.round(rect.left + candidate.x);
      const y = Math.round(rect.top + candidate.y);
      if(document.elementFromPoint(x, y) !== canvas) {
        continue;
      }
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }));
      if(canvas.style.cursor === cursor) {
        return { x, y };
      }
    }
    throw new Error('Could not locate a visible curve canvas target for ' + cursor);
  }

  /**
   * Exercises the shared canvas gestures using the rendered curve and its resulting point data.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {object} editor
   * @param {object[]} points
   * @param {string} label
   * @returns {Promise<void>}
   */
  static async exerciseCurveCanvas(gui, editor, points, label) {
    const canvas = gui.control(editor + ' canvas');
    canvas.scrollIntoView({ block: 'center', behavior: 'instant' });
    const pixels = () => canvas.toDataURL();
    for(const zoom of ['in', 'out', 'out', 'reset']) {
      const before = pixels();
      gui.click(editor + ' [data-curve-zoom="' + zoom + '"]');
      await gui.wait(() => pixels() !== before, label + ' canvas ' + zoom);
    }
    const snapshot = () => JSON.stringify(points());
    let unchanged = snapshot();
    const empty = canvasTarget(canvas, 'crosshair');
    const previousView = pixels();
    await gui.drag(empty, { x: empty.x + 22, y: empty.y + 15 });
    await gui.wait(() => pixels() !== previousView, label + ' pan');
    gui.equal(snapshot(), unchanged, label + ' panning preserves the curve');

    const point = canvasTarget(canvas, 'grab');
    await gui.drag(point, { x: point.x - 14, y: point.y + 15 });
    await gui.wait(() => snapshot() !== unchanged, label + ' pointer drag moves a profile point');
    unchanged = snapshot();
    const wheelAt = canvasTarget(canvas, 'crosshair');
    const beforeWheel = pixels();
    await gui.pointer('mouseWheel', wheelAt, { deltaY: 120, deltaX: 0 });
    await gui.wait(() => pixels() !== beforeWheel, label + ' wheel zoom');
    gui.equal(snapshot(), unchanged, label + ' zooming preserves the curve');

    const insertAt = canvasTarget(canvas, 'crosshair');
    const count = points().length;
    await gui.pointer('mouseMove', insertAt);
    for(const clickCount of [1, 2]) {
      await gui.pointer('mouseDown', insertAt, { button: 'left', clickCount });
      await gui.pointer('mouseUp', insertAt, { button: 'left', clickCount });
    }
    await gui.wait(() => points().length === count + 1, label + ' double-click adds a profile point');
    const removeAt = canvasTarget(canvas, 'grab');
    await gui.pointer('mouseDown', removeAt, { button: 'left', clickCount: 1, modifiers: ['alt'] });
    await gui.pointer('mouseUp', removeAt, { button: 'left', clickCount: 1, modifiers: ['alt'] });
    await gui.wait(() => points().length === count, label + ' Alt-click removes a profile point');
  }
}

const { canvasTarget } = WEBVSP_CURVE_TESTS;

export const { exerciseCurveCanvas } = WEBVSP_CURVE_TESTS;

const anchorRow = ' .prop-curve-row:nth-child(2)';

export const curveTests = editors.map(([type, tab, prefix, stateReader, profile]) => [
  'Curve editor table and pointer gestures for ' + type,
  async (gui) => {
    const { id } = await gui.add(type);
    gui.tab(tab);
    if(type === 'fuselage') {
      gui.enter('#xsec-index', 3);
    } else if(type === 'prop') {
      gui.enter('#propsec-index', 2);
    }

    const shape = () => {
      const state = gui.app.geometry[stateReader](id);
      return profile(state.sections[state.activeIndex]);
    };
    const points = () => shape().editCurvePoints;
    const typeSelector = '#' + prefix + '-edit-curve-type';
    const editor = '#' + prefix + '-edit-curve-editor';
    const table = editor + ' + .curve-editor-points';
    gui.choose('#' + prefix + '-type', 'edit_curve');
    gui.choose(typeSelector, 'linear');
    const initialCount = points().length;
    gui.click(table + ' .prop-curve-add button');
    gui.equal(points().length, initialCount + 1, type + ' add point');
    const original = { ...points()[0] };
    for(const [coordinate, axis, index] of [['x', 'X', 1], ['z', 'Z', 2]]) {
      const value = original[coordinate] * 0.9 + 0.01;
      gui.enter(table + anchorRow + ' input:nth-of-type(' + index + ')', value);
      gui.closeTo(points()[0][coordinate], value, type + ' table ' + axis + ' edit');
    }
    gui.click(table + anchorRow + ' .curve-remove-button');
    gui.equal(points().length, initialCount, type + ' remove point');
    gui.choose(typeSelector, 'cedit');
    const firstHandle = table + ' .prop-curve-row:nth-child(3)';
    gui.assertDisabled(firstHandle + ' .curve-remove-button');
    const handleX = points()[1].x * 0.95 + 0.01;
    gui.enter(firstHandle + ' input:nth-of-type(1)', handleX);
    gui.closeTo(points()[1].x, handleX, type + ' Bezier handle edit');
    const handleZ = points()[1].z * 0.95 + 0.01;
    gui.enter(firstHandle + ' input:nth-of-type(2)', handleZ);
    gui.closeTo(points()[1].z, handleZ, type + ' Bezier handle ordinate');
    gui.choose(typeSelector, 'linear');
    await exerciseCurveCanvas(gui, editor, points, type);
    await gui.validMesh(id);
  }
]);
