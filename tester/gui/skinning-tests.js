/**
 * @file Verifies fuselage skinning continuity, symmetry, and directional controls.
 * @license LGPL-3.0-or-later
 */

const directions = ['top', 'right', 'bottom', 'left'];
const fields = [['angle', 12, -9], ['slew', 8, -6], ['strength', 1.2, 0.8], ['curvature', 0.3, -0.2]];

export const skinningTests = [
  ['Fuselage skinning edits set the expected constraints and rebuild the skin', async (gui) => {
    const { id } = await gui.add('fuselage');
    const initial = (await gui.validMesh(id)).getAttribute('position').array.slice();
    gui.tab('skinning');
    const sections = () => gui.app.geometry.getFuselageXSecState(id);
    const skin = () => sections().sections[sections().activeIndex].skinning;
    await gui.editPair('#skin-index', 2, 3, () => sections().activeIndex + 1);

    gui.choose('#skin-top-cont', '0');
    gui.equal(skin().top.continuity, 0, 'Top C0 continuity');
    for(const side of directions.slice(1)) {
      gui.assertDisabled('#skin-' + side + '-cont', true);
    }
    const symmetry = [
      ['#skin-all-sym', 'allSym', '#skin-right-angle-l'],
      ['#skin-tb-sym', 'tbSym', '#skin-bottom-angle-l'],
      ['#skin-rl-sym', 'rlSym', '#skin-left-angle-l']
    ];
    for(const [selector, key, dependent] of symmetry) {
      if(skin()[key]) {
        gui.click(selector);
      }
      gui.click(selector);
      gui.equal(skin()[key], true, key + ' enabled');
      gui.assertDisabled(dependent);
      gui.click(selector);
      gui.equal(skin()[key], false, key + ' disabled');
    }
    for(const side of directions) {
      for(const [field] of fields) {
        const selector = '#skin-' + side + '-' + field + '-eq';
        if(gui.find(selector)?.checked) {
          gui.click(selector);
          gui.equal(skin()[side].equal[field], false, side + ' ' + field + ' starts independently');
        }
      }
    }

    for(const side of directions) {
      for(const [field, leftValue, rightValue] of fields) {
        const prefix = '#skin-' + side + '-' + field;
        const flags = () => skin()[side];
        const setKey = field + 'Set';
        const equality = prefix + '-eq';
        if(side === 'top' && (field === 'angle' || field === 'curvature')) {
          if(!flags().left[setKey]) {
            gui.click(prefix + '-l-set');
          } else {
            gui.click(prefix + '-l-set');
            gui.equal(flags().left[setKey], false, field + ' left flag disabled');
            gui.click(prefix + '-l-set');
          }
        } else {
          gui.assertDisabled(prefix + '-l-set', true);
          gui.assertDisabled(prefix + '-r-set', true);
        }
        if(flags().equal[field]) {
          gui.click(equality);
        }
        if(side === 'top' && (field === 'angle' || field === 'curvature')) {
          if(flags().right[setKey]) {
            gui.click(prefix + '-r-set');
            gui.equal(flags().right[setKey], false, field + ' right flag disabled');
          }
          gui.click(prefix + '-r-set');
        }
        gui.equal(flags().left[setKey], true, side + ' ' + field + ' left values enabled');
        gui.equal(flags().right[setKey], true, side + ' ' + field + ' right values enabled');
        gui.enter(prefix + '-l', leftValue);
        gui.enter(prefix + '-r', rightValue);
        gui.closeTo(flags().left[field], leftValue, prefix + ' left value');
        gui.closeTo(flags().right[field], rightValue, prefix + ' right value');
        gui.click(equality);
        gui.equal(flags().equal[field], true, prefix + ' equality enabled');
        gui.closeTo(flags().right[field], leftValue, prefix + ' linked right value');
        gui.assertDisabled(prefix + '-r');
        gui.click(equality);
        gui.equal(flags().equal[field], false, prefix + ' equality disabled');
      }
    }

    gui.choose('#skin-top-cont', '1');
    gui.equal(skin().top.continuity, 1, 'Top C1 continuity');
    gui.equal(skin().top.equal.angle, true, 'C1 couples angle controls');
    gui.assertDisabled('#skin-top-angle-eq');
    gui.choose('#skin-top-cont', '2');
    gui.equal(skin().top.continuity, 2, 'Top C2 continuity');
    gui.equal(skin().top.equal.curvature, true, 'C2 couples curvature controls');
    gui.assertDisabled('#skin-top-curvature-eq');
    const result = (await gui.validMesh(id)).getAttribute('position').array;
    gui.ok(result.some((value, index) => value !== initial[index]), 'Skinning did not change the fuselage surface');
  }]
];
