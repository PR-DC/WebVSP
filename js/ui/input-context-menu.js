/**
 * @file Per-input reset context menu.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

/** @typedef {() => void} ResetInputCallback */

/** @type {Map<string, ResetInputCallback>} */
const resetCallbacks = new Map();
const explicitInputIds = new Set();
let automaticInputElements = new WeakMap();
let inputDefaultSession = null;
let initialized = false;
let activeCallback = null;

/**
 * Handles actions on the currently focused numeric input.
 */
class WEBVSP_INPUT_CONTEXT_MENU {

  /**
   * Registers one reset operation for an input or a linked range/input pair.
   * @param {string[]} inputIds Input element IDs sharing one parameter.
   * @param {ResetInputCallback} callback Operation that restores only this parameter.
   * @returns {void}
   */
  static registerInputReset(inputIds, callback) {
    inputIds.forEach((inputId) => {
      explicitInputIds.add(inputId);
      resetCallbacks.set(inputId, callback);
    });
  }

  /**
   * Starts a reset-default session for one active geometry. Defaults are captured
   * after its controllers populate the editor, and are not replaced by edits or
   * later tab changes.
   * @param {string} geometryId Active geometry identifier.
   * @returns {void}
   */
  static beginInputDefaultSession(geometryId) {
    if(inputDefaultSession === geometryId) return;
    automaticInputElements = new WeakMap();
    inputDefaultSession = geometryId;
  }

  /**
   * Captures the currently displayed defaults for newly rendered editor controls.
   * A geometry session is started when the editor opens; later tabs only add
   * controls that did not exist in the first rendered panel.
   * @param {ParentNode} root Editor panel or active tab root.
   * @returns {void}
   */
  static captureInputDefaults(root = document) {
    const controls = [...root.querySelectorAll('input, select, textarea')]
      .filter((element) => !element.disabled && (!element.id || !explicitInputIds.has(element.id))
        && !automaticInputElements.has(element));
    const captured = new Set();
    controls.forEach((element) => {
      if(captured.has(element)) return;
      const radio = element instanceof HTMLInputElement && element.type === 'radio' ? element : null;
      if(radio && radio.name) {
        const group = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(radio.name)}"]`)]
          .filter((item) => item.id && !item.disabled);
        const states = group.map((item) => [item.id, item.checked]);
        const callback = () => {
          group.forEach((item) => {
            item.checked = Boolean(states.find(([id]) => id === item.id)?.[1]);
          });
          group.find((item) => item.checked)?.dispatchEvent(new Event('change', { bubbles: true }));
        };
        group.forEach((item) => {
          captured.add(item);
          automaticInputElements.set(item, callback);
        });
        return;
      }
      const range = element instanceof HTMLInputElement && element.type === 'range' ? element : null;
      const paired = range ? document.getElementById(element.id.replace(/-range$/, '')) : null;
      const elements = paired ? [element, paired] : [element];
      elements.forEach((item) => captured.add(item));
      const value = range ? range.value : element instanceof HTMLInputElement && element.type === 'checkbox'
        ? element.checked : element.value;
      const callback = () => {
        if(paired instanceof HTMLInputElement) {
          element.value = String(value);
          paired.value = String(value);
          element.dispatchEvent(new Event('input', { bubbles: true }));
          return;
        }
        if(element instanceof HTMLInputElement && element.type === 'checkbox') {
          element.checked = Boolean(value);
          element.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          element.value = String(value);
          if(element instanceof HTMLInputElement && element.type === 'number') {
            element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
          } else {
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      };
      elements.forEach((item) => automaticInputElements.set(item, callback));
    });
  }

  /**
   * Dismisses the input context menu and clears the active target.
   * @returns {void}
   */
  static hide() {
    const menu = document.getElementById('input-context-menu');
    if(menu) {
      menu.hidden = true;
      menu.style.display = 'none';
    }
    activeCallback = null;
  }

  /**
   * Installs the editor-wide right-click reset menu once.
   * @returns {void}
   */
  static initInputContextMenu() {
    if(initialized) return;
    initialized = true;
    const menu = document.getElementById('input-context-menu');
    const reset = document.getElementById('input-context-reset');
    if(!menu || !reset) return;
    // The menu is rendered above the editor in the document body. Stop the
    // editor's outside-pointer handler before it can interpret a reset click as
    // a request to close the active geometry dialog.
    reset.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    document.addEventListener('contextmenu', (event) => {
      const control = event.target instanceof Element
        ? event.target.closest('input, select, textarea, [data-input-reset-target]') : null;
      const resetTargetId = control?.getAttribute('data-input-reset-target');
      const target = resetTargetId ? document.getElementById(resetTargetId) : control;
      const callback = target ? automaticInputElements.get(target) ?? resetCallbacks.get(target.id) : null;
      if(!callback || target.disabled || target.readOnly) return;
      event.preventDefault();
      activeCallback = callback;
      menu.hidden = false;
      menu.style.display = 'block';
      const left = Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8);
      const top = Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8);
      menu.style.left = `${Math.max(8, left)}px`;
      menu.style.top = `${Math.max(8, top)}px`;
    });
    reset.addEventListener('click', () => {
      activeCallback?.();
      hide();
    });
    document.addEventListener('pointerdown', (event) => {
      if(!menu.contains(event.target) && !event.target.closest('#help-button')) hide();
    });
    document.addEventListener('keydown', (event) => {
      if(event.key === 'Escape') hide();
    });
    document.addEventListener('editor-tab-change', () => {
      window.queueMicrotask(() => {
        const tab = document.querySelector('#geom-editor .editor-body .tab-panel.active');
        if(tab) captureInputDefaults(tab);
      });
    });
  }
}

const { hide } = WEBVSP_INPUT_CONTEXT_MENU;

export const {
  registerInputReset,
  beginInputDefaultSession,
  captureInputDefaults,
  initInputContextMenu
} = WEBVSP_INPUT_CONTEXT_MENU;
