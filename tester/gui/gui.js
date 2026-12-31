/**
 * @file Reusable interactions and read-only observations for Electron GUI workflows.
 * @license LGPL-3.0-or-later
 */

import { WEBVSP_NOTIFICATION_CHECKS } from './notification-checks.js';

/**
 * Drives visible controls and records actions, available options and disabled states.
 */
export class WEBVSP_GUI {

  /**
   * Connects observations to the renderer that owns the GUI.
   * @param {object} app
   */
  constructor(app) {
    this.app = app;
    this.notifications = new WEBVSP_NOTIFICATION_CHECKS(app.ui.notifications);
    this.actions = new Set();
    this.inventory = new Set();
    this.disabledControls = new Set();
    this.observeControls();
  }

  /**
   * Detect English captions injected without a translation key, including widgets
   * built by dependencies. Check the empty editor before any user names exist.
   * @param {Record<string,string>} dictionary Serbian Cyrillic translations.
   * @returns {string[]} Unexpected Latin-script labels on controls.
   */
  untranslatedControls(dictionary) {
    const allowed = new Set([...Object.values(dictionary), 'HEXA', 'RGBA', 'HSLA', 'HSVA', 'CMYK',
      'Nastran / MYSTRAN · DAT, BDF, PCH', 'PostNastran / PostMystran', 'PID']);
    const missing = [];
    for(const el of document.querySelectorAll('button, label, option, input, textarea, [title], [aria-label], [role], .panel-title')) {
      if(el.closest('#language-select, #info-panel a')) continue;
      const text = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent);
      if(el.matches('input[type=button], input[type=submit], input[type=reset]')) text.push(el.value);
      for(const part of [...text, el.title, el.placeholder, el.getAttribute('aria-label'), el.getAttribute('aria-description')]) {
        const value = typeof part === 'string' && part.trim();
        // Solver material identifiers and source filenames are imported model data.
        if(el.matches('#solver select[name="property"] option') && /^\d+ · MAT\d+ \d+(?: · MAT\d+ \d+)*$/.test(value)) continue;
        if(el.matches('.solver-status') && /\.(?:dat|nas|bdf|blk|inp|pch|pun) · \d+ ms$/i.test(value)) continue;
        if(value && /[a-z]{3}/i.test(value) && !/\p{Script=Cyrillic}/u.test(value) &&
          !allowed.has(value) && !/^#[a-f0-9]{6}$/i.test(value)) missing.push((el.id || el.className || el.tagName) + ' ' + value);
      }
    }
    return [...new Set(missing)];
  }

  /**
   * Inventories static controls and choice values, including tabs that are initially hidden.
   * @returns {void}
   */
  observeControls() {
    const parents = 'button[id], select[id], input[id]:not([readonly], [type="hidden"]), textarea[id]:not([readonly])';
    for(const element of document.querySelectorAll(parents)) {
      const selector = '#' + element.id;
      this.inventory.add(selector);
      if(element instanceof HTMLSelectElement) {
        this.observeOptions(element);
      }
    }
    for(const container of document.querySelectorAll('.slider-controls.slider-stepper')) {
      const range = container.querySelector('input[type="range"][id]');
      if(range) {
        for(const button of container.querySelectorAll('.slider-stepper-button')) {
          this.inventory.add(this.stepperSelector('#' + range.id, Number(button.dataset.step)));
        }
      }
    }
    for(const editor of document.querySelectorAll('.curve-editor[id]:has(canvas)')) {
      const selector = '#' + editor.id;
      this.inventory.add(selector + ' canvas');
      for(const button of editor.querySelectorAll('[data-curve-zoom]')) {
        this.inventory.add(selector + ' [data-curve-zoom="' + button.dataset.curveZoom + '"]');
      }
      const table = selector + ' + .curve-editor-points';
      const row = table + ' .prop-curve-row:nth-child(' + (editor.id === 'prop-curve-editor' ? 3 : 2) + ')';
      for(const control of [table + ' .prop-curve-add button', row + ' input:nth-of-type(1)',
        row + ' input:nth-of-type(2)', row + ' .curve-remove-button']) {
        if(document.querySelector(control)) {
          this.inventory.add(control);
        }
      }
    }
    for(const [selector, attribute] of [
      ['.editor-tab[data-tab]', 'data-tab'],
      ['.sidebar-button[data-panel]', 'data-panel'],
      ['.panel-close[data-panel]', 'data-panel']
    ]) {
      const prefix = selector.slice(0, selector.indexOf('['));
      for(const element of document.querySelectorAll(selector)) {
        this.inventory.add(prefix + '[' + attribute + '="' + element.getAttribute(attribute) + '"]');
      }
    }
    for(const radio of document.querySelectorAll('input[type="radio"][name][value]')) {
      this.inventory.add(radio.id
        ? '#' + radio.id
        : 'input[name="' + radio.name + '"][value="' + radio.value + '"]');
    }
  }

  /**
   * Records selectable values before a choice can rebuild a dynamic menu.
   * @param {HTMLSelectElement} select
   * @returns {string[]}
   */
  observeOptions(select) {
    const options = [...select.options].filter((option) => !option.matches(':disabled'));
    for(const option of options) {
      this.inventory.add('#' + select.id + '=' + option.value);
    }
    return options.map(({ value }) => value);
  }

  /**
   * Finds the first visible element that matches the selector.
   * @param {string} selector
   * @returns {HTMLElement | undefined}
   */
  find(selector) {
    return [...document.querySelectorAll(selector)].find((element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
  }

  /**
   * Requires a visible and, for an action, enabled control.
   * @param {string} selector
   * @returns {HTMLElement}
   */
  control(selector) {
    const element = this.find(selector);
    this.ok(element && !element.matches(':disabled, [aria-disabled="true"]'), 'Unavailable control ' + selector);
    this.actions.add(element.id ? '#' + element.id : selector);
    return element;
  }

  /**
   * Activates a rendered button, checkbox, tree entry, or tab.
   * @param {string} selector
   * @returns {void}
   */
  click(selector) {
    this.control(selector).click();
  }

  /**
   * Changes a select through its renderer event and verifies the option exists.
   * @param {string} selector
   * @param {unknown} value
   * @returns {void}
   */
  choose(selector, value) {
    const select = this.control(selector);
    this.ok(this.observeOptions(select).includes(value), selector + ' has no enabled option ' + value);
    this.actions.add(selector + '=' + value);
    select.value = value;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Types into an input and commits via the same Enter and focus events as editing.
   * @param {string} selector
   * @param {unknown} value
   * @returns {void}
   */
  enter(selector, value) {
    const input = this.control(selector);
    let focused = false;
    const recordFocus = () => { focused = true; };
    input.addEventListener('focus', recordFocus, { once: true });
    input.focus();
    input.removeEventListener('focus', recordFocus);
    // Chromium can focus an input without emitting focus while the test window is in the background.
    if(!focused) {
      input.dispatchEvent(new FocusEvent('focus'));
    }
    input.value = String(value);
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: String(value) }));
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }));
    if(document.activeElement === input) {
      input.blur();
    }
  }

  /**
   * Moves a range control to a new value and emits its input and change events.
   * @param {string} selector
   * @param {unknown} value
   * @returns {void}
   */
  slide(selector, value) {
    const range = this.control(selector);
    range.focus();
    range.value = String(value);
    this.closeTo(Number(range.value), value, selector + ' range value');
    range.dispatchEvent(new Event('input', { bubbles: true }));
    range.dispatchEvent(new Event('change', { bubbles: true }));
    range.blur();
  }

  /**
   * Commits a number input and its slider, checking both the paired display and the resulting value.
   * @param {string} selector
   * @param {number} typed
   * @param {number} slid
   * @param {Function} readValue
   * @param {Function} changed
   * @returns {Promise<void>}
   */
  async editPair(selector, typed, slid, readValue, changed) {
    const range = selector + '-range';
    for(const [control, value, action] of [[selector, typed, 'enter'], [range, slid, 'slide']]) {
      this[action](control, value);
      await this.wait(() => Number(this.find(selector)?.value) === value, selector + ' value ' + value);
      this.closeTo(Number(this.find(range)?.value), value, range + ' synchronized value');
      if(readValue) {
        this.closeTo(readValue(), value, selector + ' committed value');
      }
      await changed?.(control, value);
    }
    await this.exerciseSteppers(range, readValue);
  }

  /**
   * Identifies the generated stepper button beside a specific range.
   * @param {string} range
   * @param {number} direction
   * @returns {string}
   */
  stepperSelector(range, direction) {
    return '.slider-controls:has(' + range + ') .slider-stepper-button[data-step="' + direction + '"]';
  }

  /**
   * Activates both generated stepper buttons by keyboard and checks both committed values.
   * @param {string} range
   * @param {Function} readValue
   * @returns {Promise<void>}
   */
  async exerciseSteppers(range, readValue) {
    const increase = this.stepperSelector(range, 1);
    if(!this.find(increase)) {
      return;
    }
    const slider = this.find(range);
    const inputSelector = range.slice(0, -'-range'.length);
    const value = Number(this.find(inputSelector).value);
    const step = Number(slider.step);
    const direction = value + step <= Number(slider.max) + 1e-8 ? 1 : -1;
    for(const [offset, expected] of [[direction, value + direction * step], [-direction, value]]) {
      const button = this.control(this.stepperSelector(range, offset));
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      this.closeTo(Number(this.find(inputSelector).value), expected, inputSelector + ' stepper output');
      if(readValue) {
        this.closeTo(readValue(), expected, inputSelector + ' stepper committed value');
      }
    }
  }

  /**
   * Chooses legal stepped values inside the current slider bounds.
   * @param {string} selector
   * @param {Function} readValue
   * @param {Function} changed
   * @returns {Promise<void>}
   */
  async varyPair(selector, readValue, changed) {
    const range = this.find(selector + '-range');
    this.ok(range && !range.disabled, 'Unavailable range ' + selector);
    const min = Number(range.min);
    const max = Number(range.max);
    const step = Number(range.step);
    const count = Math.floor((max - min) / step + 1e-8);
    this.ok(Number.isFinite(count) && count >= 2 && step > 0, 'Insufficient range for ' + selector);
    const current = Number(range.value);
    const values = [0.34, 0.47, 0.62, 0, 1].map((fraction) =>
      Number((min + step * Math.round(count * fraction)).toFixed(10)));
    const [typed, slid] = [...new Set(values)].filter((value) => Math.abs(value - current) > step * 0.01);
    await this.editPair(selector, typed, slid, readValue, changed);
  }

  /**
   * Reads option values for a select in the visible editor.
   * @param {string} selector
   * @returns {string[]}
   */
  options(selector) {
    const select = this.find(selector);
    this.ok(select?.options, 'Unavailable select ' + selector);
    return this.observeOptions(select);
  }

  /**
   * Checks controls whose presentation is intentionally read-only in this editor.
   * @param {string} selector
   * @param {boolean} [record=false]
   * @returns {void}
   */
  assertDisabled(selector, record = false) {
    const element = this.find(selector);
    this.ok(element?.disabled, selector + ' should be visible and disabled');
    if(record) {
      this.disabledControls.add(selector);
      if(element instanceof HTMLSelectElement) {
        for(const { value } of element.options) {
          this.disabledControls.add(selector + '=' + value);
        }
      }
    }
  }

  /**
   * Verifies a mode has deliberately hidden a control present in the markup.
   * @param {string} selector
   * @returns {void}
   */
  assertHidden(selector) {
    this.ok(document.querySelector(selector) && !this.find(selector), selector + ' should be present and hidden');
    this.disabledControls.add(selector);
    if(selector.endsWith('-range')) {
      for(const direction of [-1, 1]) {
        const stepper = this.stepperSelector(selector, direction);
        if(document.querySelector(stepper)) {
          this.ok(!this.find(stepper), stepper + ' should also be hidden');
          this.disabledControls.add(stepper);
        }
      }
    }
  }

  /**
   * Activates the visible picker and supplies a fixture at the browser file-selection boundary.
   * @param {string} trigger
   * @param {string} selector
   * @param {File|File[]} file
   * @returns {void}
   */
  upload(trigger, selector, file) {
    const input = document.querySelector(selector);
    this.ok(input instanceof HTMLInputElement && input.type === 'file', 'Missing file input ' + selector);
    let opened = false;
    const chooseFile = (event) => {
      event.preventDefault();
      opened = true;
    };
    input.addEventListener('click', chooseFile, { once: true });
    try {
      this.click(trigger);
      this.ok(opened, trigger + ' did not open its file picker');
    } finally {
      input.removeEventListener('click', chooseFile);
    }
    this.actions.add(selector);
    const selection = new DataTransfer();
    for(const item of [file].flat()) {
      selection.items.add(item);
    }
    input.files = selection.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Opens a visible row context menu through the browser event handler.
   * @param {string} selector
   * @returns {void}
   */
  contextMenu(selector) {
    const row = this.control(selector);
    const bounds = row.getBoundingClientRect();
    row.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, button: 2, clientX: bounds.left + 5, clientY: bounds.top + 5
    }));
  }

  /**
   * Sends the requested key to the same target as normal keyboard handling.
   * @param {string} key
   * @param {object} [options={}]
   * @returns {void}
   */
  key(key, options = {}) {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...options }));
  }

  /**
   * Sends trusted pointer events to the Electron window, allowing canvas pointer capture.
   * @param {string} type
   * @param {object} position
   * @param {object} [options={}]
   * @returns {Promise<void>}
   */
  async pointer(type, position, options = {}) {
    const pressed = type === 'mouseDown' && options.button ? { modifiers: [options.button + 'ButtonDown'] } : {};
    await this.app.bridge.test.pointer({
      type, x: Math.round(position.x), y: Math.round(position.y), ...pressed, ...options
    });
    // IPC resolves when the main process queues sendInputEvent, not when Chromium
    // delivers it to the renderer. Wait through a frame before inspecting capture
    // state or sending the next event in a drag sequence.
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  /**
   * Checks that a window-coordinate pointer can reach the given element.
   * @param {HTMLElement} element
   * @param {object} point
   * @returns {void}
   */
  checkPointerTarget(element, point) {
    const hit = document.elementFromPoint(Math.round(point.x), Math.round(point.y));
    this.ok(element.contains(hit), 'Pointer cannot reach ' + (element.id || element.className)
      + ' at ' + Math.round(point.x) + ',' + Math.round(point.y) + ' (hit ' + (hit?.id || hit?.className || hit?.tagName) + ')');
  }

  /**
   * Clicks a reachable target using trusted window pointer events.
   * @param {HTMLElement} element
   * @param {object} point
   * @returns {Promise<void>}
   */
  async clickAt(element, point) {
    this.checkPointerTarget(element, point);
    await this.pointer('mouseMove', point);
    await this.pointer('mouseDown', point, { button: 'left', clickCount: 1 });
    await this.pointer('mouseUp', point, { button: 'left', clickCount: 1 });
  }

  /**
   * Grabs a native range thumb, checks the live value during movement, and releases it.
   * @param {string} selector
   * @returns {Promise<number>}
   */
  async dragSlider(selector) {
    const slider = this.control(selector);
    slider.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = slider.getBoundingClientRect();
    const thumbWidth = parseFloat(getComputedStyle(slider).getPropertyValue('--slider-thumb-width'));
    const initial = Number(slider.value);
    const span = Number(slider.max) - Number(slider.min);
    const fraction = (initial - Number(slider.min)) / span;
    const point = (position) => ({
      x: rect.left + thumbWidth / 2 + position * (rect.width - thumbWidth),
      y: rect.top + rect.height / 2
    });
    const from = point(fraction);
    const to = point(fraction < 0.5 ? 0.78 : 0.22);
    this.checkPointerTarget(slider, from);
    this.checkPointerTarget(slider, to);
    let trustedInput = false;
    const recordInput = (event) => { trustedInput ||= event.isTrusted; };
    slider.addEventListener('input', recordInput);
    await this.pointer('mouseMove', from, { nativeRange: true });
    await this.pointer('mouseDown', from, { nativeRange: true, button: 'left', clickCount: 1 });
    try {
      this.equal(Number(slider.value), initial, selector + ' grab preserves the thumb value');
      // Keep each move within the current thumb as Chromium updates its position.
      const held = { nativeRange: true, modifiers: ['leftButtonDown'] };
      const distance = to.x - from.x;
      const steps = Math.ceil(Math.abs(distance) / 3);
      for(let step = 1; step <= steps; step += 1) {
        await this.pointer('mouseMove', { x: from.x + distance * step / steps, y: from.y }, held);
      }
      await this.wait(() => trustedInput && Math.abs(Number(slider.value) - initial) > 0.1 * span, selector + ' updates while dragging');
    } finally {
      await this.pointer('mouseUp', to, { nativeRange: true, button: 'left', clickCount: 1 });
      slider.removeEventListener('input', recordInput);
    }
    return Number(slider.value);
  }

  /**
   * Drags a rendered target through window coordinates and releases the captured pointer.
   * @param {object} from
   * @param {object} to
   * @param {string} [button='left']
   * @returns {Promise<void>}
   */
  async drag(from, to, button = 'left') {
    await this.pointer('mouseMove', from);
    await this.pointer('mouseDown', from, { button, clickCount: 1 });
    await this.pointer('mouseMove', to, { modifiers: [button + 'ButtonDown'] });
    await this.pointer('mouseUp', to, { button, clickCount: 1 });
  }

  /**
   * Waits for state exposed by the GUI or the resulting application output.
   * @param {Function} predicate
   * @param {string} description
   * @param {number} [timeout=4000]
   * @returns {Promise<unknown>}
   */
  async wait(predicate, description, timeout = 4000) {
    const started = performance.now();
    for(;;) {
      const result = await predicate();
      if(result) {
        return result;
      }
      if(performance.now() - started >= timeout) {
        throw new Error('Timed out waiting for ' + description);
      }
      await new Promise((resolve) => window.setTimeout(resolve, 16));
    }
  }

  /**
   * Waits until Electron persists the requested output from its Save or Export workflow.
   * @param {string} kind
   * @returns {Promise<unknown>}
   */
  async artifact(kind) {
    return this.wait(() => this.app.bridge.test.readArtifact(kind), kind + ' file', 10000);
  }

  /**
   * Asserts an expected condition for the currently running case.
   * @param {unknown} value
   * @param {string} message
   * @returns {void}
   */
  ok(value, message) {
    if(!value) {
      throw new Error(message);
    }
  }

  /**
   * Asserts an exact value.
   * @param {unknown} actual
   * @param {unknown} expected
   * @param {string} message
   * @returns {void}
   */
  equal(actual, expected, message) {
    this.ok(Object.is(actual, expected), message + '. Expected ' + String(expected) + ', received ' + String(actual));
  }

  /**
   * Asserts a numerical result with an absolute tolerance.
   * @param {unknown} actual
   * @param {unknown} expected
   * @param {string} message
   * @param {number} [tolerance=1e-5]
   * @returns {void}
   */
  closeTo(actual, expected, message, tolerance = 1e-5) {
    this.ok(Math.abs(actual - expected) <= tolerance, message + '. Expected ' + expected + ', received ' + actual);
  }

  /**
   * Opens a sidebar panel using its visible toggle.
   * @param {string} name
   * @returns {Promise<unknown>}
   */
  async panel(name) {
    const panel = '.panel-window[data-panel="' + name + '"]';
    if(!this.find(panel)) {
      this.click('.sidebar-button[data-panel="' + name + '"]');
    }
    return this.wait(() => this.find(panel), name + ' panel');
  }

  /**
   * Reads the geometry tree after a GUI action.
   * @returns {object[]}
   */
  children() {
    return this.app.geometry_browser.getState().root.children;
  }

  /**
   * Adds a geometry using the editor selector and button.
   * @param {string} type
   * @returns {Promise<unknown>}
   */
  async add(type) {
    await this.panel('geom');
    const ids = new Set(this.children().map(({ id }) => id));
    const primitive = [...document.querySelectorAll('#add-primitive-shape option')].some((option) => option.value === type);
    this.choose('#add-geometry-type', primitive ? 'primitive' : type);
    if(primitive) {
      this.choose('#add-primitive-shape', type);
    }
    this.click('#add-geometry');
    return this.wait(() => this.children().find(({ id }) => !ids.has(id)), type + ' geometry');
  }

  /**
   * Selects a geometry through its rendered tree row.
   * @param {string} id
   * @returns {string}
   */
  row(id) {
    return '.tree-item[data-id="' + CSS.escape(id) + '"]';
  }

  /**
   * Deletes all root components through their GUI context menus.
   * @returns {Promise<void>}
   */
  async clear() {
    if(!this.children().length) {
      return;
    }
    await this.panel('geom');
    // Dissolving a construction can promote its operands back to the root.
    while(this.children().length) {
      const { id } = this.children().at(-1);
      this.contextMenu(this.row(id));
      this.click('#menu-delete');
      await this.wait(() => !this.children().some((node) => node.id === id), 'deletion of ' + id);
    }
  }

  /**
   * Opens a geometry editor tab using its button.
   * @param {string} name
   * @returns {void}
   */
  tab(name) {
    this.click('.editor-tab[data-tab="' + name + '"]');
  }

  /**
   * Reads the real Three.js geometry created by the renderer.
   * @param {string} id
   * @returns {Promise<unknown>}
   */
  async mesh(id) {
    return this.wait(() => {
      const mesh = this.app.scene.modules.visibility.getVisibleMeshes()
        .find((object) => object.userData.nodeId === id && !object.userData.symmetry);
      const geometry = mesh?.geometry;
      return geometry?.getAttribute('position')?.count > 0 && geometry;
    }, 'rendered mesh for ' + id, 10000);
  }

  /**
   * Finds open edges after welding coincident vertices across sharp faces.
   * @param {import('three').BufferGeometry} geometry Indexed rendered geometry.
   * @param {number} [precision] Position rounding step in model units.
   * @returns {string[]} Noncollapsed edges used by only one triangle.
   */
  boundaryEdges(geometry, precision = 1.0e-5) {
    const positions = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const pointKey = (vertex) => [positions.getX(vertex), positions.getY(vertex), positions.getZ(vertex)]
      .map((value) => Math.round(value / precision)).join(':');
    const edges = new Map();
    const addEdge = (first, second) => {
      const ends = [pointKey(first), pointKey(second)].sort();
      const key = ends.join('|');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    };
    for(let offset = 0; offset < index.count; offset += 3) {
      const vertices = [index.getX(offset), index.getX(offset + 1), index.getX(offset + 2)];
      addEdge(vertices[0], vertices[1]);
      addEdge(vertices[1], vertices[2]);
      addEdge(vertices[2], vertices[0]);
    }
    return Array.from(edges.entries()).filter(([key, count]) => {
      const [first, second] = key.split('|');
      return count === 1 && first !== second;
    }).map(([key]) => key);
  }

  /**
   * Confirms a rendered indexed mesh contains finite coordinates and in-bounds triangles.
   * @param {string} id
   * @param {string} [label=id]
   * @returns {Promise<unknown>}
   */
  async validMesh(id, label = id) {
    const mesh = await this.mesh(id);
    const vertex = mesh.getAttribute('position');
    const index = mesh.getIndex();
    this.ok(vertex.array.every(Number.isFinite), label + ' has non-finite coordinates');
    this.ok(index?.count > 0 && index.count % 3 === 0 && index.array.every((i) => i < vertex.count),
      label + ' has missing or invalid triangles');
    return mesh;
  }
}
