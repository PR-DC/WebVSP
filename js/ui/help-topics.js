/**
 * @file Resolves help for editor controls and the generated controls in their place.
 * @license LGPL-3.0-or-later
 */

import { enHelp } from '../i18n/help/en.js';

/** Scan controls even when their tab, dialog or geometry type is currently hidden. */
export const controlSelector = [
  'input:not([type=hidden])', 'select', 'textarea', 'button', 'output', 'a[href]', 'canvas',
  '[role=button]', '[role=switch]', '[role=slider]', '[role=menuitem]', '[role=tab]', '[contenteditable=true]',
  '[data-icon]', 'svg:not(.driver-overlay)', '.titlebar-icon', '.curve-point-icon', '.tree-item', '.scene-stats', '[data-help]',
  '.pcr-color-palette', '.pcr-color-chooser', '.solver-legend'
].join(',');

const descriptions = new Map();
for(const [group, text] of Object.entries(enHelp)) {
  for(const key of group.split(' ')) {
    if(descriptions.has(key)) throw new Error('Duplicate control help ' + key);
    descriptions.set(key, text);
  }
}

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
    if(id && descriptions.has(id)) return id;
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
    const key = id.replace(/-range$/, '');
    if(descriptions.has(key)) return key;
    if(key.startsWith('pose-')) return key.replace(/-(rt|lt)$/, '');
    if(/^skin-(top|bottom|left|right)-cont$/.test(key)) return 'skin-cont';
    const skin = key.match(/^skin-(top|bottom|left|right)-(angle|slew|strength|curvature)-(eq|[lr](-set)?)$/);
    if(skin) return 'skin-' + (skin[4] ? 'set' : skin[3] === 'eq' ? 'eq' : skin[2]);
    const profile = key.replace(/^propsec-airfoil-|^xsec-/, 'airfoil-');
    if(/^airfoil-cst-(upper|lower)-[0-9]+$/.test(profile)) return 'cst-coefficient';
    return profile;
  }

  /**
   * Reads the explanation used by both the inspector and the coverage test.
   * @param {Element} control Actual control.
   * @returns {string} Explanation, empty when undocumented.
   */
  static helpText(control) {
    return descriptions.get(helpTopic(control)) ?? '';
  }

  /**
   * Checks every control in the supplied document or injected subtree, including icons.
   * @param {Document|Element} root Rendered document or newly inserted control group.
   * @returns {{count:number, missing:string[]}} Number inspected and actionable selectors.
   */
  static checkHelp(root) {
    const controls = [...root.querySelectorAll(controlSelector)];
    if(root.matches?.(controlSelector)) controls.unshift(root);
    const missing = [];
    for(const element of controls) {
      const control = helpTarget(element);
      const description = control && helpText(control).trim();
      if(!description || /^(todo|tbd|placeholder)\b/i.test(description) || description === control.textContent.trim()
        || description === control.getAttribute('aria-label') || description === control.getAttribute('title')) {
        missing.push(element.id ? '#' + element.id : element.outerHTML.split('>')[0].slice(0, 160) + '>');
      }
    }
    return { count: controls.length, missing };
  }
}

export const { helpTarget, helpTopic, helpText, checkHelp } = WEBVSP_HELP_TOPICS;
