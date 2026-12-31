/**
 * @file Resolves help for editor controls and the generated controls in their place.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { enHelp } from '../i18n/help/en.js';

/** Scan controls even when their tab, dialog or geometry type is currently hidden. */
export const controlSelector = [
  'input:not([type=hidden])', 'select', 'textarea', 'button', 'output', 'a[href]', 'canvas',
  '[role=button]', '[role=switch]', '[role=slider]', '[role=menuitem]', '[role=tab]', '[contenteditable=true]',
  '[data-icon]', 'svg:not(.driver-overlay)', '.titlebar-icon', '.curve-point-icon', '.tree-item', '.scene-stats', '[data-help]',
  '.pcr-color-palette', '.pcr-color-chooser', '.solver-legend'
].join(',');

// Several widgets operate on the same parameter. Keep these associations
// independent of the language so translators only maintain one explanation.
const aliases = new Map([
  ['cross-section-ty', 'cross-section-tx'],
  ['cross-section-tz', 'cross-section-tx'],
  ['cross-section-ry', 'cross-section-rx'],
  ['cross-section-rz', 'cross-section-rx'],
  ['cross-section-axis-y', 'cross-section-axis-x'],
  ['cross-section-axis-z', 'cross-section-axis-x'],
  ['gen-wire-color-swatch', 'gen-wire-color'],
  ['mat-ambient-swatch', 'mat-ambient'],
  ['mat-diffuse-swatch', 'mat-diffuse'],
  ['mat-specular-swatch', 'mat-specular'],
  ['mat-emissive-swatch', 'mat-emissive'],
  ['xform-yloc', 'xform-xloc'],
  ['xform-zloc', 'xform-xloc'],
  ['xform-yrot', 'xform-xrot'],
  ['xform-zrot', 'xform-xrot'],
  ['sym-xz', 'sym-xy'],
  ['sym-yz', 'sym-xy'],
  ['sym-axial-y', 'sym-axial-x'],
  ['sym-axial-z', 'sym-axial-x'],
  ['mass-cg-y', 'mass-cg-x'],
  ['mass-cg-z', 'mass-cg-x'],
  ['mass-iyy', 'mass-ixx'],
  ['mass-izz', 'mass-ixx'],
  ['mass-ixz', 'mass-ixy'],
  ['mass-iyz', 'mass-ixy'],
  ['xsec-wall-thickness', 'design-wall-thickness'],
  ['rocket-station-thickness', 'design-wall-thickness'],
  ['boolean-cancel', 'boolean-close'],
  ['reset-input', 'input-context-reset'],
  ['sect-root-chord', 'plan-root-chord'],
  ['sect-tip-chord', 'plan-tip-chord'],
  ['sect-sweep', 'plan-sweep'],
  ['sect-dihedral', 'plan-dihedral'],
  ['sect-twist', 'plan-twist'],
  ['sect-twist-loc', 'plan-twist-loc'],
  ['design-ellipsoid-b', 'design-ellipsoid-a'],
  ['design-ellipsoid-c', 'design-ellipsoid-a'],
  ['duct-spine-height', 'duct-spine-width'],
  ['prop-import-open', 'prop-import-file'],
  ['propsec-delta-y', 'propsec-delta-x'],
  ['pose-hip-abad', 'pose-shoulder-abad'],
  ['pose-hip-fe', 'pose-shoulder-fe'],
  ['control-span-end', 'control-span-start'],
  ['control-tip-chord', 'control-root-chord'],
  ['xsec-cut', 'sect-cut'],
  ['propsec-cut', 'sect-cut'],
  ['xsec-copy', 'sect-copy'],
  ['propsec-copy', 'sect-copy'],
  ['xsec-paste', 'sect-paste'],
  ['propsec-paste', 'sect-paste'],
  ['xsec-insert', 'sect-insert'],
  ['propsec-insert', 'sect-insert'],
  ['xsec-utess', 'sect-utess'],
  ['propsec-utess', 'sect-utess'],
  ['xsec-zloc', 'xsec-yloc'],
  ['xsec-height', 'xsec-width'],
  ['xsec-type', 'airfoil-type'],
  ['duct-airfoil-thickness', 'airfoil-thickness'],
  ['duct-airfoil-camber', 'airfoil-camber'],
  ['duct-airfoil-camber-loc', 'airfoil-camber-loc'],
  ['airfoil-wedge-flat-low', 'airfoil-wedge-flat-up'],
  ['airfoil-cst-degree-lower', 'airfoil-cst-degree-upper'],
  ['airfoil-gf-bottom-tan-angle', 'airfoil-gf-top-tan-angle'],
  ['airfoil-gf-bottom-strength', 'airfoil-gf-top-strength'],
  ['airfoil-gf-upper-strength', 'airfoil-gf-top-strength'],
  ['airfoil-gf-lower-strength', 'airfoil-gf-top-strength'],
  ['image-height', 'image-width'],
  ['curve-out', 'curve-in'],
  ['step-up', 'step-down']
]);
const topics = new Set([...Object.keys(enHelp).map((key) => key.slice('tip.'.length)), ...aliases.keys()]);

/**
 * Supplies the same explanations to the inspector and the source and GUI checks.
 */
class WEBVSP_HELP_TOPICS {

  /**
   * Resolves a click on a label, icon or inner graphic to the control it represents.
   * @param {Element} target Original event target.
   * @returns {Element|null} Control or null for non-interactive layout.
   */
  static helpTarget(target) {
    const button = target.closest('button, a[href]');
    if(button) return button;
    const label = target.closest('label');
    if(label?.control && !target.matches(controlSelector)) return label.control;
    const caption = target.closest('.slider-label');
    if(caption) return caption.parentElement.querySelector('input, select');
    return target.closest(controlSelector);
  }

  /**
   * Maps equivalent widgets to a documented function. Unknown controls deliberately
   * have no fallback to their name, label or tooltip so the coverage check can fail.
   * @param {Element} control Actual control after label and icon resolution.
   * @returns {string} Catalog key, or an empty string for unknown anonymous controls.
   */
  static helpTopic(control) {
    const { id, dataset } = control;
    if(dataset.help) return dataset.help;
    if(id && topics.has(id)) return id;
    if(dataset.curveZoom) return 'curve-' + dataset.curveZoom;
    if(control.matches('.tree-visibility')) return 'tree-eye';
    if(control.matches('.tree-item')) return dataset.id === 'root' ? 'tree-root' : 'tree-item';
    if(control.matches('.editor-tab[data-tab]')) return 'tab-' + dataset.tab;
    if(control.matches('.sidebar-button[data-panel]')) return 'sidebar-' + dataset.panel;
    if(control.matches('.panel-close[data-panel]')) return 'close-panel';
    if(control.matches('.slider-stepper-button')) return dataset.step === '-1' ? 'step-down' : 'step-up';
    if(control.matches('.input-reset-button')) return 'reset-input';
    if(control.matches('.notification-remove')) return 'remove-notice';
    if(control.matches('.titlebar-icon')) return 'app-icon';
    if(control.matches('.curve-editor-canvas')) return 'curve-view';
    if(control.matches('.curve-point-icon')) return 'curve-icon';
    if(control.matches('.curve-remove-button')) return 'curve-remove';
    if(control.matches('.prop-curve-add button')) return 'curve-add';
    if(control.matches('.prop-curve-row input:nth-of-type(1)')) return 'curve-x';
    if(control.matches('.prop-curve-row input:nth-of-type(2)')) return 'curve-y';
    if(control.matches('#info-panel a, .driver-popover a')) return 'external-link';
    if(control.matches('#viewport canvas')) return 'viewport';
    if(control.matches('.scene-stats')) return 'stats';
    if(control.matches('#solver [name]')) return 'solver-' + control.getAttribute('name');
    if(control.matches('#solver canvas')) return 'solver-view';
    if(control.matches('.solver-info, .solver-status, .solver-probe, .solver-legend')) return control.classList[0];
    if(control.matches('.driver-popover-next-btn')) return 'tutorial-next';
    if(control.matches('.driver-popover-prev-btn')) return 'tutorial-prev';
    if(control.matches('.driver-popover-close-btn')) return 'tutorial-close';
    if(control.matches('.pcr-button, .pcr-result')) return 'color-value';
    if(control.matches('.pcr-color-palette')) return 'color-palette';
    if(control.matches('.pcr-color-chooser, .pcr-hue')) return 'color-hue';
    if(control.matches('.pcr-last-color, .pcr-current-color')) return 'color-preview';
    if(control.matches('.pcr-type')) return control.dataset.type === 'HEXA' ? 'color-hex' : 'color-format';
    if(control.matches('.pcr-opacity')) return 'color-opacity';
    if(control.matches('.pcr-cancel')) return 'color-cancel';
    if(control.matches('.pcr-save')) return 'color-save';
    if(control.matches('.pcr-clear')) return 'color-clear';
    return topicForId(id);
  }

  /**
   * Normalizes generated widget IDs without requiring a running renderer.
   * @param {string} id HTML ID or documentation control ID.
   * @returns {string} Topic before translation aliases are applied.
   */
  static topicForId(id) {
    const key = id.replace(/-range$/, '');
    if(topics.has(key)) return key;
    if(key.startsWith('pose-')) return key.replace(/-(rt|lt)$/, '');
    if(/^skin-(top|bottom|left|right)-cont$/.test(key)) return 'skin-cont';
    const skin = key.match(/^skin-(top|bottom|left|right)-(angle|slew|strength|curvature)-(eq|[lr](-set)?)$/);
    if(skin) return 'skin-' + (skin[4] ? 'set' : skin[3] === 'eq' ? 'eq' : skin[2]);
    const profile = key.replace(/^propsec-airfoil-|^xsec-/, 'airfoil-');
    if(/^airfoil-cst-(upper|lower)-[0-9]+$/.test(profile)) return 'cst-coefficient';
    return profile;
  }

  /**
   * Keeps per-axis, per-side and per-component bindings distinct even when
   * several controls use the same sentence in the inspector.
   * @param {Element} control Resolved editor widget.
   * @returns {string} Stable binding independent of slider and coefficient index.
   */
  static controlId(control) {
    const key = helpTopic(control);
    const id = control.id.replace(/-range$/, '');
    if(!id || topicForId(id) !== key) return key;
    return key === 'cst-coefficient' ? id.replace(/-\d+$/, '') : id;
  }

  /**
   * Resolves the common translation key used by the catalog and Info.
   * @param {string} key Normalized topic.
   * @returns {string} Dictionary key including its prefix.
   */
  static translationKey(key) {
    return 'tip.' + (aliases.get(key) ?? key);
  }

  /**
   * Reads the explanation used by both the inspector and the coverage test.
   * @param {Element} control Actual control.
   * @returns {string} Explanation, empty when undocumented.
   */
  static helpText(control) {
    const key = helpTopic(control);
    const topic = translationKey(key);
    return Object.hasOwn(enHelp, topic) ? t(topic) : '';
  }

  /**
   * Checks every control in the supplied document or injected subtree, including icons.
   * @param {Document|Element} root Rendered document or newly inserted control group.
   * @param {Record<string,object>} [bindings] Generated reference to verify alongside the explanations.
   * @returns {{count:number, missing:string[]}} Number inspected and actionable selectors.
   */
  static checkHelp(root, bindings) {
    const controls = [...root.querySelectorAll(controlSelector)];
    if(root.matches?.(controlSelector)) controls.unshift(root);
    const missing = [];
    for(const element of controls) {
      const control = helpTarget(element);
      const description = control && helpText(control).trim();
      if(!description || (bindings && bindings[controlId(control)]?.key !== translationKey(helpTopic(control)))
        || /^(todo|tbd|placeholder)\b/i.test(description) || description === control.textContent.trim()
        || description === control.getAttribute('aria-label') || description === control.getAttribute('title')) {
        missing.push(element.id ? '#' + element.id : element.outerHTML.split('>')[0].slice(0, 160) + '>');
      }
    }
    return { count: controls.length, missing };
  }
}

export const { helpTarget, helpTopic, helpText, checkHelp, controlId, topicForId, translationKey } = WEBVSP_HELP_TOPICS;
