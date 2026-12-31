/**
 * @file Editor control IDs mapped to saved fields, including generated widgets.
 * @license LGPL-3.0-or-later
 */

import { topicForId, translationKey } from '../js/ui/help-topics.js';

/**
 * An explicit list keeps new or renamed controls from inheriting unrelated
 * documentation. Empty field lists represent actions, results and view state.
 */
export class WEBVSP_DOCUMENTATION_BINDINGS {

  /**
   * Control bindings indexed by stable widget ID.
   * @type {Record<string,{tool:string, key:string, fields:string[]}>}
   */
  controls = {};

  /**
   * Records a group of actions or controls with the same destination.
   * @param {string} tool Owner of the workflow.
   * @param {string} ids Space-separated control IDs.
   * @param {string[]} [fields] Model paths relative to the component or project.
   * @returns {void} Adds the controls to this catalog.
   */
  add(tool, ids, fields = []) {
    for(const id of ids.split(' ')) {
      if(Object.hasOwn(this.controls, id)) throw new Error('Duplicate control ' + id);
      const topic = topicForId(id.endsWith('-cst-upper') || id.endsWith('-cst-lower') ? id + '-0' : id);
      this.controls[id] = { tool, key: translationKey(topic), fields };
    }
  }

  /**
   * Binds related widget suffixes to one or more component-specific records.
   * @param {string} tool Tool ID.
   * @param {string} prefix Common prefix of the control IDs.
   * @param {string[]} roots Record paths.
   * @param {Record<string,string>} properties Suffix to saved property.
   * @returns {void} Registers one control for each suffix.
   */
  group(tool, prefix, roots, properties) {
    for(const [suffix, field] of Object.entries(properties)) {
      this.add(tool, prefix + suffix, roots.map((root) => root + '.' + field));
    }
  }

  /**
   * Maps the editor, tools, preferences and derived reports.
   */
  constructor() {
    this.add('workspace', 'btn-minimize btn-maximize btn-close btn-fullscreen help-button sidebar-info close-panel');
    this.add('workspace', 'open-support open-github start-tutorial external-link tutorial-next tutorial-prev tutorial-close app-icon');
    this.add('workspace', 'input-context-reset reset-input step-down step-up');
    this.add('workspace', 'workspace-design workspace-analysis');
    this.add('render', 'workspace-render render-toggle render-close render-action render-stop render-save render-progress');
    this.add('render', 'render-camera render-add render-recall render-delete render-update', ['renderCameras']);
    this.add('render', 'render-tab-camera render-tab-light render-tab-output render-frames render-fps render-turntable render-batch');
    this.add('render', 'render-frame render-aim render-pick-focus render-x render-y render-z render-rx render-ry render-rz', ['renderCameras', 'renderLights']);
    this.add('render', 'render-store render-rigs render-rig-name render-delete-rig', ['renderPresets']);
    this.add('render', 'render-import-hdr render-remove-hdr render-hdr', ['renderEnvironments']);
    this.add('render', 'render-pixels-x render-pixels-y render-aspect render-background render-backdrop render-shadow render-brightness render-rotation render-aperture render-focus render-noise', ['renderCameras[].options']);
    this.add('render', 'render-preview render-look', ['renderCameras', 'renderLights']);
    this.add('render', 'render-light-name', ['renderLights[].name']);
    this.add('render', 'render-source render-create-light render-delete-light', ['renderLights']);
    for(const key of ['enabled', 'color', 'intensity', 'width', 'height']) {
      this.add('render', 'render-' + key, ['renderLights[].' + key]);
    }
    for(const key of ['name', 'projection', 'fov', 'engine', 'resolution', 'light', 'floor', 'exposure', 'samples']) {
      this.add('render', 'render-' + key, ['renderCameras[].' + key]);
    }
    this.add('notifications', 'notifications-button notifications-clear notifications-close remove-notice');
    this.add('settings', 'sidebar-settings toggle-grid toggle-origin solver-white theme-select camera-select language-select');
    this.add('view', 'viewport stats view-fit view-reset');
    this.add('section-view', 'cross-section-toggle cross-section-close cross-section-flip');
    for(const axis of ['x', 'y', 'z']) {
      this.add('section-view', ['t', 'r', 'axis-'].map((stem) => 'cross-section-' + stem + axis).join(' '));
    }
    this.add('files', 'sidebar-io save-wvsp load-wvsp export-stl export-glb restore-close restore-discard restore-confirm');
    this.add('files', 'import-stl import-glb', ['external']);
    this.add('files', 'export-scale', ['exportScale']);
    this.add('solver', 'import-solver solver-open solver-info solver-table solver-component solver-property solver-scale');
    this.add('solver', 'solver-edges solver-fit solver-close solver-view solver-status solver-probe solver-legend');
    this.add('model', 'sidebar-geom add-geometry-type add-primitive-shape add-geometry editor-close tab-design rename-cancel');
    this.add('model', 'tree-item tree-root', ['tree.selectedId']);
    this.add('model', 'tree-eye', ['tree.root.visible']);
    this.add('model', 'gen-name menu-rename rename-input rename-confirm', ['tree.root.label']);
    this.add('model', 'menu-delete', ['tree.root.children']);
    this.add('appearance', 'tab-gen');
    this.add('appearance', 'display-mode', ['tree.root.displayMode', 'displayMode']);
    this.add('appearance', 'gen-tess-chord', ['wing.plan', 'fuselage.design', 'rocketBody.design', 'duct.design', 'prop.design']
      .map((path) => path + '.chordDivs'));
    this.add('appearance', 'gen-wire-color gen-wire-color-swatch', ['appearance.wireColor']);
    this.add('appearance', 'material-select', ['appearance.material.name']);
    for(const key of ['ambient', 'diffuse', 'specular', 'emissive', 'alpha', 'shininess']) {
      const id = 'mat-' + key;
      this.add('appearance', ['alpha', 'shininess'].includes(key) ? id : id + ' ' + id + '-swatch', ['appearance.material.' + key]);
    }
    for(const key of ['roughness', 'metalness', 'transmission', 'ior']) {
      this.add('appearance', 'mat-' + key, ['appearance.material.' + key]);
    }
    this.add('colors', 'color-value color-palette color-hue color-preview color-opacity color-cancel color-format color-save color-hex color-clear');
    this.add('transform', 'transform-gizmo-toggle tab-xform');
    this.group('transform', 'xform-', ['xform'], {
      xloc: 'xLoc', yloc: 'yLoc', zloc: 'zLoc', xrot: 'xRot', yrot: 'yRot', zrot: 'zRot', 'rot-origin': 'rotOriginX', scale: 'scale'
    });
    this.group('transform', 'sym-', ['xform.symmetry'], {
      xy: 'planarXY', xz: 'planarXZ', yz: 'planarYZ', 'axial-n': 'axialCount', 'axial-none': 'axialAxis',
      'axial-x': 'axialAxis', 'axial-y': 'axialAxis', 'axial-z': 'axialAxis'
    });
    this.add('mass', 'tab-mass mass-rate mass-output mass-volume mass-area-output mass-material-volume');
    this.add('mass', 'mass-source', ['massProps.massSource', 'massProps.construction', 'human.anthropometric.autoDensity']);
    this.group('mass', 'mass-', ['massProps'], {
      density: 'density', area: 'massArea', assigned: 'assignedMass', priority: 'priority', point: 'pointMass',
      'cg-x': 'cgX', 'cg-y': 'cgY', 'cg-z': 'cgZ', ixx: 'ixx', iyy: 'iyy', izz: 'izz', ixy: 'ixy', ixz: 'ixz', iyz: 'iyz'
    });
    this.add('surface', 'design-surface-type', ['surfaceType', 'wing.plan.solid', 'fuselage.design.surfaceType']);
    this.group('surface', 'design-', ['massProps'], {
      thickness: 'shellThickness', preset: 'usePreset', reference: 'shellReference', flip: 'flipNormal', taper: 'taperAxis', end: 'endThickness'
    });
    this.group('surface', 'mass-', ['massSettings'], {
      material: 'material', 'project-thickness': 'shellThickness', 'project-density': 'density'
    });
    this.add('surface', 'mass-preview');
    this.add('surface', 'design-wall-thickness', ['fuselage.xsecs.sections[].wallThickness', 'rocketBody.profile.stations[].thickness']);
    this.add('cog', 'cog-toggle mass-center moment product gyration principal-moment principal-axis mass-total mass-issue');
    this.add('cog', 'cog-close cog-scope cog-selection cog-export mass-filename mass-save-ok mass-save-cancel');
    this.add('cog', 'cog-thickness cog-apply', ['massProps.shellThickness']);
    this.add('boolean', 'boolean-open boolean-edit boolean-remove boolean-close boolean-cancel boolean-apply');
    this.add('boolean', 'boolean-target-name boolean-tool-name boolean-target boolean-tool', ['tree.root.children']);
    this.add('boolean', 'boolean-summary boolean-kind', ['boolean.operation']);
    this.add('boolean', 'boolean-density', ['massProps.density']);
    this.add('boolean', 'boolean-thickness', ['boolean.thickness']);
    this.shapes();
    this.sections();
    this.blades();
    this.human();
  }

  /**
   * Maps design inputs and wing panel controls.
   * @returns {void} Registers geometry bindings.
   */
  shapes() {
    const plan = { span: 'span', 'root-chord': 'rootChord', 'tip-chord': 'tipChord', sweep: 'sweep',
      dihedral: 'dihedral', twist: 'twist', 'twist-loc': 'twistLoc' };
    this.group('wing', 'plan-', ['wing.plan'], plan);
    this.group('panels', 'sect-', ['wing.sections.sections[]'], {
      ...plan, name: 'name', utess: 'sectUTess', 'sweep-loc': 'sweepLoc', 'sec-sweep-loc': 'secSweepLoc'
    });
    this.add('panels', 'tab-sect sect-split sect-cut sect-copy sect-paste sect-insert');
    this.add('panels', 'sect-index', ['wing.sections.activeIndex']);
    this.add('control-surfaces', 'tab-control control-surface-add control-surface-duplicate control-surface-delete');
    this.add('control-surfaces', 'control-surface-select', ['wing.controlSurfaces.activeIndex']);
    this.group('control-surfaces', 'control-', ['wing.controlSurfaces.surfaces[]'], {
      'surface-name': 'name', 'surface-kind': 'kind', 'surface-enabled': 'enabled', 'span-start': 'spanStart',
      'span-end': 'spanEnd', 'root-chord': 'rootChordFraction', 'tip-chord': 'tipChordFraction',
      thickness: 'shellThickness', deflection: 'deflection', 'gap-enabled': 'gapEnabled', gap: 'gap'
    });
    this.add('fuselage', 'design-length', ['fuselage.design.length']);
    this.group('rocket', 'rocket-', ['rocketBody.design'], {
      'design-length': 'length', 'blend-mode': 'blendMode', 'nose-profile': 'noseProfile', 'nose-length': 'noseLengthFrac',
      'nose-u': 'noseU', 'nose-shape-parameter': 'parabolicK', 'nose-power': 'powerExponent', 'nose-curve-type': 'customNoseCurveType'
    });
    this.add('rocket', 'rocket-station-add rocket-station-remove');
    this.group('rocket', 'rocket-', ['rocketBody.profile'], { 'end-cap': 'endCap', 'station-index': 'activeIndex' });
    this.group('rocket', 'rocket-station-', ['rocketBody.profile.stations[]'], { x: 'x', radius: 'radius', thickness: 'thickness' });
    this.add('primitives', 'design-primitive-shape', ['type']);
    for(const [type, keys] of Object.entries({
      box: ['length', 'breadth', 'height'], sphere: ['radius'], cone: ['height', 'diameter'], disk: ['diameter'],
      cylinder: ['length', 'diameter'], plane: ['width', 'height'], pod: ['length']
    })) {
      for(const key of keys) this.add('primitives', 'design-' + type + '-' + key, [type + '.design.' + key]);
    }
    this.group('primitives', 'design-ellipsoid-', ['ellipsoid.design'], { a: 'aRadius', b: 'bRadius', c: 'cRadius' });
    this.add('primitives', 'design-pod-fine-ratio', ['pod.design.fineRatio']);
    this.group('duct', 'duct-spine-', ['duct.design.spine'], { width: 'width', height: 'height', shape: 'shape' });
    this.group('duct', 'duct-airfoil-', ['duct.design.airfoil'], {
      chord: 'chord', invert: 'invert', thickness: 'thickness', camber: 'camber', 'camber-loc': 'camberLoc'
    });
    this.group('revolution', 'design-bor-', ['bor.design'], { diameter: 'diameter', angle: 'angle' });
    this.add('image', 'tab-image');
    this.group('image', 'image-', ['image'], { file: 'src', 'keep-aspect': 'keepAspect', width: 'width', height: 'height' });
  }

  /**
   * Distinguishes profile families, their station arrays and the generated
   * side, derivative and coefficient inputs.
   * @returns {void} Registers section bindings.
   */
  sections() {
    const bodies = ['fuselage.xsecs', 'bor.xsecs'];
    const stations = bodies.map((root) => root + '.sections[]');
    this.add('sections', 'tab-xsec xsec-cut xsec-copy xsec-paste xsec-insert');
    this.add('sections', 'xsec-index', ['fuselage.xsecs.activeIndex']);
    this.add('sections', 'xsec-name', ['fuselage.xsecs.sections[].name']);
    this.add('sections', 'xsec-utess', ['fuselage.xsecs.sections[].sectUTess', 'rocketBody.profile.stations[].tessellation']);
    this.group('sections', 'xsec-', [stations[0]], { xloc: 'xLoc', yloc: 'yLoc', zloc: 'zLoc', 'wall-thickness': 'wallThickness' });
    const shapes = [...stations, 'rocketBody.profile.stations[]'].map((root) => root + '.shape');
    this.group('sections', 'xsec-', shapes, { width: 'width', height: 'height' });
    this.add('airfoil', 'tab-airfoil');
    this.add('airfoil', 'airfoil-section', ['wing.airfoils.activeIndex']);
    for(const [prefix, paths] of Object.entries({
      'airfoil-': ['wing.airfoils.sections[]'], 'propsec-airfoil-': ['prop.sections.sections[].airfoil'], 'xsec-': shapes
    })) {
      this.group('airfoil', prefix, paths, {
        type: 'type', thickness: 'thickness', camber: 'camber', 'camber-loc': 'camberLoc', 'sharp-te': 'sharpTE',
        'thick-loc': 'thickLoc', 'le-radius': 'leRadiusIndex', 'six-series-a': 'sixSeriesA',
        'wedge-camber': 'wedgeZCamber', 'wedge-flat-up': 'wedgeFlatUp', 'wedge-flat-low': 'wedgeFlatLow',
        'wedge-symmetric': 'wedgeSymmetric', 'wedge-thick-loc-low': 'wedgeThickLocLow', 'vkt-epsilon': 'vktEpsilon',
        'vkt-kappa': 'vktKappa', 'vkt-tau': 'vktTau', 'cst-degree-upper': 'cstDegreeUpper', 'cst-degree-lower': 'cstDegreeLower',
        'cst-upper': 'cstUpper', 'cst-lower': 'cstLower', 'gf-max-width-loc': 'generalFuseMaxWidthLoc',
        'gf-corner-radius': 'generalFuseCornerRadius', 'gf-top-tan-angle': 'generalFuseTopTanAngle',
        'gf-bottom-tan-angle': 'generalFuseBottomTanAngle', 'gf-top-strength': 'generalFuseTopStrength',
        'gf-bottom-strength': 'generalFuseBottomStrength', 'gf-upper-strength': 'generalFuseUpperStrength',
        'gf-lower-strength': 'generalFuseLowerStrength', 'fuse-file': 'filePoints', 'edit-curve-type': 'editCurveType',
        'ac25-cockpit-side': 'cockpitSide', 'super-n': 'superEllipseN', 'rr-radius': 'roundedRectRadius', file: 'filePoints'
      });
      this.add('airfoil', prefix + 'six-series', paths.flatMap((path) => [path + '.sixSeries', path + '.sixSeriesVariant']));
    }
    this.add('skinning', 'tab-skinning');
    this.add('skinning', 'skin-index', ['fuselage.xsecs.activeIndex']);
    const skin = stations[0] + '.skinning';
    this.group('skinning', 'skin-', [skin], { 'all-sym': 'allSym', 'tb-sym': 'tbSym', 'rl-sym': 'rlSym' });
    for(const side of ['top', 'bottom', 'left', 'right']) {
      const prefix = 'skin-' + side + '-';
      const path = skin + '.' + side + '.';
      this.add('skinning', prefix + 'cont', [path + 'continuity']);
      for(const axis of ['angle', 'strength', 'slew', 'curvature']) {
        this.add('skinning', prefix + axis + '-eq', [path + 'equal.' + axis]);
        for(const half of ['left', 'right']) {
          const key = prefix + axis + '-' + half[0];
          this.add('skinning', key, [path + half + '.' + axis]);
          this.add('skinning', key + '-set', [path + half + '.' + axis + 'Set']);
        }
      }
    }
    this.add('curves', 'curve-view curve-in curve-out curve-reset curve-add curve-remove curve-icon');
    const curves = ['chord', 'twist', 'rake', 'skew', 'sweep', 'axial', 'tangential', 'thickness', 'cli'];
    this.group('curves', 'curve-', curves.map((key) => 'prop.curves.' + key + '.points[]'), { x: 'r', y: 'value' });
  }

  /**
   * Maps propeller import, design, radial curves, station modifiers and folding.
   * @returns {void} Registers propeller bindings.
   */
  blades() {
    this.add('prop-import', 'prop-import-open prop-import-file prop-import-apply prop-import-cancel');
    this.group('prop-import', 'prop-import-', ['prop.design'], { diameter: 'diameter', blades: 'numBlades' });
    this.group('propeller', 'prop-', ['prop.design'], {
      mode: 'propMode', diameter: 'diameter', 'num-blades': 'numBlades', cylindrical: 'cylindricalSections', reverse: 'reverse',
      rotate: 'rotate', 'use-beta34': 'useBeta34', beta34: 'beta34', feather: 'feather', precone: 'precone',
      construct: 'construct', 'feather-axis': 'featherAxis', 'feather-offset': 'featherOffset', 'af-limit': 'afLimit'
    });
    this.add('blade', 'tab-blade tab-modify prop-curve-select prop-curve-approx prop-curve-reset-thick');
    this.add('blade', 'prop-curve-type', ['chord', 'twist', 'rake', 'skew', 'sweep', 'axial', 'tangential', 'thickness', 'cli']
      .map((name) => 'prop.curves.' + name + '.type'));
    this.add('blade', 'propsec-cut propsec-copy propsec-paste propsec-insert');
    this.add('blade', 'propsec-index', ['prop.sections.activeIndex']);
    this.group('blade', 'propsec-', ['prop.sections.sections[]'], { name: 'name', radius: 'radiusFrac', utess: 'sectUTess' });
    this.group('blade', 'propsec-', ['prop.sections.sections[].transform'], {
      'delta-x': 'deltaX', 'delta-y': 'deltaY', theta: 'theta', scale: 'scale', 'shift-le': 'shiftLE'
    });
    this.add('fold', 'tab-more');
    this.group('fold', 'prop-fold-', ['prop.more'], {
      angle: 'foldAngle', radial: 'radFoldAxis', axial: 'axialFoldAxis', offset: 'offsetFoldAxis',
      azimuth: 'azimuthFoldDir', elevation: 'elevationFoldDir'
    });
  }

  /**
   * Maps body dimensions, posture and sided joint controls.
   * @returns {void} Registers human bindings.
   */
  human() {
    this.add('human', 'tab-anthro');
    this.group('human', 'anthro-', ['human.anthropometric'], {
      gender: 'gender', stature: 'stature', 'stature-pct': 'staturePct', bmi: 'bmi', 'bmi-pct': 'bmiPct', mass: 'mass',
      volume: 'volume', 'auto-density': 'autoDensity', age: 'age', sitfrac: 'sitFrac', 'show-skel': 'showSkeleton'
    });
    this.add('pose', 'tab-pose');
    this.group('pose', 'pose-', ['human.pose'], { preset: 'presetPose', rlsym: 'rlSym', back: 'back', waist: 'waist',
      nod: 'nod', 'rotate-head': 'rotateHead' });
    for(const joint of ['shoulder-abad', 'shoulder-fe', 'shoulder-ie', 'elbow', 'forearm', 'wrist', 'hip-abad', 'hip-fe', 'knee', 'ankle']) {
      for(const side of ['Rt', 'Lt']) {
        const field = joint.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()) + side;
        this.add('pose', 'pose-' + joint + '-' + side.toLowerCase(), ['human.pose.' + field]);
      }
    }
  }
}
