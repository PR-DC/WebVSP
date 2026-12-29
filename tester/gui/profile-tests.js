/**
 * @file Exercises profile parameters in the wing, fuselage, propeller, and Rocket Body editors.
 * @license LGPL-3.0-or-later
 */

const numeric = {
  thickness: 'thickness',
  camber: 'camber',
  'camber-loc': 'camberLoc',
  'thick-loc': 'thickLoc',
  'le-radius': 'leRadiusIndex',
  'six-series-a': 'sixSeriesA',
  'super-n': 'superEllipseN',
  'rr-radius': 'roundedRectRadius',
  'wedge-camber': 'wedgeZCamber',
  'wedge-flat-up': 'wedgeFlatUp',
  'wedge-thick-loc-low': 'wedgeThickLocLow',
  'wedge-flat-low': 'wedgeFlatLow',
  'vkt-epsilon': 'vktEpsilon',
  'vkt-kappa': 'vktKappa',
  'vkt-tau': 'vktTau',
  'gf-max-width-loc': 'generalFuseMaxWidthLoc',
  'gf-corner-radius': 'generalFuseCornerRadius',
  'gf-top-tan-angle': 'generalFuseTopTanAngle',
  'gf-bottom-tan-angle': 'generalFuseBottomTanAngle',
  'gf-top-strength': 'generalFuseTopStrength',
  'gf-bottom-strength': 'generalFuseBottomStrength',
  'gf-upper-strength': 'generalFuseUpperStrength',
  'gf-lower-strength': 'generalFuseLowerStrength'
};

const files = [
  ['af_file', 'file', 'airfoil.dat', '1 0\n0.7 0.1\n0.3 0.12\n0 0\n0.3 -0.08\n0.7 -0.04\n1 0\n'],
  ['file_fuse', 'fuse-file', 'section.fxs', 'OPENVSP_XSEC_FILE_V1\n1 0\n0.75 0.6\n0 1\n-1 0\n0 -1\n1 0\n']
];

const configurations = [
  ['wing', 'airfoil', 'airfoil', 'getWingAirfoilsState', (section) => section],
  ['fuselage', 'xsec', 'xsec', 'getFuselageXSecState', (section) => section.shape],
  ['prop', 'xsec', 'propsec-airfoil', 'getPropSectionState', (section) => section.airfoil],
  ['rocket-body', 'xsec', 'xsec', 'getRocketBodyXSecState', (section) => section.shape]
];

/**
 * Exercises family-specific airfoil and cross-section controls.
 */
class WEBVSP_PROFILE_TESTS {

  /**
   * Changes a rendered checkbox and verifies its resulting state.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {string} selector
   * @param {Function} readValue
   * @returns {void}
   */
  static toggle(gui, selector, readValue) {
    const initial = readValue();
    gui.click(selector);
    gui.equal(readValue(), !initial, selector + ' committed value');
    gui.click(selector);
    gui.equal(readValue(), initial, selector + ' restored value');
  }

  /**
   * Exercises the CST coefficient controls through the airfoil editor.
   * @param {import('./gui.js').WEBVSP_GUI} gui
   * @param {string} prefix
   * @param {Function} read
   * @returns {Promise<void>}
   */
  static async exerciseCst(gui, prefix, read) {
    for(const [side, key] of [['upper', 'Upper'], ['lower', 'Lower']]) {
      const degree = read()['cstDegree' + key];
      await gui.editPair(prefix + 'cst-degree-' + side, degree - 1, degree, () => read()['cstDegree' + key]);
      gui.equal(read()['cst' + key].length, degree + 1, 'CST coefficient count');
      for(let i = 0; i <= degree; i += 1) {
        await gui.varyPair(prefix + 'cst-' + side + '-' + i, () => read()['cst' + key][i]);
      }
    }
  }
}

const { toggle, exerciseCst } = WEBVSP_PROFILE_TESTS;

export const profileTests = configurations.map(([type, tab, control, stateReader, getProfile]) => [
  'Edit ' + type + ' profile controls for every offered family',
  async (gui) => {
    const { id } = await gui.add(type);
    gui.tab(tab);
    if(type === 'fuselage') {
      gui.enter('#xsec-index', 3);
    } else if(type === 'prop') {
      gui.enter('#propsec-index', 2);
    }
    const read = () => {
      const state = gui.app.geometry[stateReader](id);
      return getProfile(state.sections[state.activeIndex]);
    };
    const prefix = '#' + control + '-';
    const testedFields = new Set();
    for(const family of gui.options(prefix + 'type')) {
      gui.choose(prefix + 'type', family);
      gui.equal(read().type, family, type + ' profile family');
      for(const [suffix, key] of [['sharp-te', 'sharpTE'], ['wedge-symmetric', 'wedgeSymmetric']]) {
        if(gui.find(prefix + suffix) && !testedFields.has(suffix)) {
          toggle(gui, prefix + suffix, () => Boolean(read()[key]));
          testedFields.add(suffix);
        }
      }
      const wedge = prefix + 'wedge-symmetric';
      if(gui.find(wedge)?.checked) {
        gui.click(wedge);
        gui.equal(read().wedgeSymmetric, false, 'Independent wedge surfaces');
      }
      for(const [field, key] of Object.entries(numeric)) {
        const range = gui.find(prefix + field + '-range');
        if(range && !range.disabled && !testedFields.has(field)) {
          await gui.varyPair(prefix + field, () => read()[key]);
          testedFields.add(field);
        }
      }
      for(const [suffix, key] of [['ac25-cockpit-side', 'cockpitSide'], ['edit-curve-type', 'editCurveType']]) {
        if(gui.find(prefix + suffix)) {
          for(const value of gui.options(prefix + suffix)) {
            gui.choose(prefix + suffix, value);
            gui.equal(read()[key], value, prefix + suffix + ' committed option');
          }
        }
      }
      if(gui.find(prefix + 'six-series')) {
        for(const value of gui.options(prefix + 'six-series')) {
          gui.choose(prefix + 'six-series', value);
          gui.equal(read().sixSeries, Number.parseInt(value, 10), 'NACA 6-series designation');
          gui.equal(read().sixSeriesVariant, value.endsWith('A') ? 'a' : 'standard', 'NACA 6-series variant');
        }
      }
      if(family === 'cst_airfoil') {
        await exerciseCst(gui, prefix, read);
      }
      for(const [fileFamily, suffix, name, coordinates] of files) {
        const selector = prefix + suffix;
        if(family === fileFamily && gui.find('label[for="' + selector.slice(1) + '"]')) {
          gui.upload('label[for="' + selector.slice(1) + '"]', selector, new File([coordinates], name));
          await gui.wait(() => read().fileName === name, name + ' profile import');
          gui.ok(read().filePoints.length >= 4, 'Imported profile points');
        }
      }
      await gui.validMesh(id, type + ' ' + family);
    }
  }
]);
