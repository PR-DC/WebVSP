/**
 * @file Hover tooltips and persistent click-to-inspect help for WebVSP.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';
import { isEditableTarget } from '../helpers.js';
import { catalog } from '../documentation.js';
import { checkHelp, controlId, helpTarget, helpText } from './help-topics.js';

/**
 * Keeps inspection mode separate from the currently displayed tooltip.
 * Inspecting controls must not start an edit, submit a form or pick geometry.
 */
export class WEBVSP_CONTEXT_HELP {

  /**
   * Whether clicks inspect controls until the user explicitly exits.
   * @type {boolean}
   */
  active = false;

  /**
   * A click or F1 pins the current explanation across pointer movement.
   * @type {boolean}
   */
  pinned = false;

  /**
   * Shared tooltip, moved into the native top layer for modal dialogs.
   * @type {HTMLElement}
   */
  panel = document.getElementById('help-panel');

  /**
   * Visible element that anchors the tooltip, including labels for hidden file inputs.
   * @type {Element|null}
   */
  anchor = null;

  /**
   * Point on a large canvas for which the control bounds alone are ambiguous.
   * @type {{x:number,y:number}|null}
   */
  point = null;

  /**
   * Delay before a pointer resting on a control displays its description.
   * @type {number|undefined}
   */
  timer;

  /**
   * Installs delegated handlers so controls created later work the same way.
   */
  constructor() {
    const button = document.getElementById('help-button');
    const toggle = () => this.setActive(!this.active);
    button.addEventListener('click', toggle);

    // Native modal dialogs make the sidebar inert. Offer the same toggle inside.
    for(const dialog of document.querySelectorAll('dialog:not(.model-editor)')) {
      const local = button.cloneNode(true);
      local.removeAttribute('id');
      local.dataset.help = 'help-button';
      local.className = 'modal-help';
      local.addEventListener('click', toggle);
      dialog.querySelector('strong, h3').before(local);
      dialog.addEventListener('close', () => {
        if(!dialog.open && (dialog.contains(this.panel) || this.active)) this.setActive(false);
      });
    }

    window.addEventListener('pointerover', (event) => {
      if(event.pointerType === 'touch' || event.buttons) return;
      const control = helpTarget(event.target);
      if(!control) return;
      // A label and its associated input may be siblings in separate cells.
      const hovered = control.contains(event.target) ? control : event.target;
      if(hovered.contains(event.relatedTarget)) return;
      if(this.active) control.classList.add('help-target');
      // Preserve specialized native tips such as mass output precision and errors.
      // Suspend redundant button titles until the pointer leaves the control.
      const title = control.title;
      const redundant = title && title === control.getAttribute('aria-label');
      if(redundant) control.removeAttribute('title');
      const leave = (out) => {
        if(hovered.contains(out.relatedTarget)) return;
        hovered.removeEventListener('pointerout', leave);
        if(redundant && !control.hasAttribute('title')) control.title = title;
        control.classList.remove('help-target');
        if(!this.pinned) this.hide();
      };
      hovered.addEventListener('pointerout', leave);
      if(this.pinned || control.matches('canvas, .scene-stats') || (title && !redundant)) return;
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.show(control, false, event), 550);
    }, true);

    for(const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'contextmenu']) {
      window.addEventListener(type, (event) => {
        if(!this.active) {
          if(type === 'pointerdown' || type === 'click') this.hide();
          return;
        }
        const control = helpTarget(event.target);
        if(control === button || control?.classList.contains('modal-help')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        // Disabled inputs receive pointer events but have no native click.
        if(type === 'click' || (type === 'pointerup' && control?.matches(':disabled'))) {
          this.show(control, true, event);
        }
      }, true);
    }
    window.addEventListener('keydown', (event) => {
      const key = event.key;
      const shortcut = key.toLowerCase() === 'h' && !event.ctrlKey && !event.metaKey &&
        !event.altKey && !event.shiftKey && !isEditableTarget(event.target);
      const cancel = key === 'Escape' && (this.active || this.pinned);
      const pick = this.active && (key === 'Enter' || key === ' ');
      const fit = this.active && key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey &&
        !event.altKey && !isEditableTarget(event.target);
      if(!shortcut && !cancel && !pick && !fit && key !== 'F1') {
        if(!this.pinned || !this.active) this.hide();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if(event.repeat) return;
      if(cancel) this.setActive(false);
      else if(shortcut) toggle();
      else if(fit) this.show(document.getElementById('view-fit'), true);
      else {
        const control = event.target instanceof Element && helpTarget(event.target);
        if(control && (key === 'F1' || !control.matches('#help-button, .modal-help'))) this.show(control, true);
        else toggle();
      }
    }, true);
    const update = () => {
      if(this.pinned) this.position();
      else this.hide();
    };
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    window.addEventListener('webvsp:language-change', () => this.hide());
  }

  /**
   * Switches click behavior for the sidebar and any modal toggle together.
   * @param {boolean} active True to inspect successive controls.
   * @returns {void}
   */
  setActive(active) {
    this.hide();
    this.active = active;
    document.body.classList.toggle('inspecting', active);
    document.getElementById('help-prompt').hidden = !active;
    for(const button of document.querySelectorAll('#help-button, .modal-help')) {
      button.setAttribute('aria-pressed', String(active));
    }
    if(!active) document.querySelector('.help-target')?.classList.remove('help-target');
  }

  /**
   * Removes only the tooltip. Clicking empty space leaves inspection active.
   * @returns {void}
   */
  hide() {
    window.clearTimeout(this.timer);
    this.pinned = false;
    this.anchor = null;
    this.panel.hidden = true;
    if(this.panel.parentElement !== document.body) document.body.append(this.panel);
  }

  /**
   * Adds model constraints for the active component and a localized workflow
   * example to pinned help. A slider's visual travel is not a model constraint.
   * @param {Element} control Resolved widget.
   * @returns {void} Updates only the help popup.
   */
  details(control) {
    const id = controlId(control);
    const binding = catalog.controls[id];
    if(!binding) return;
    const details = document.getElementById('help-details');
    const type = document.body.dataset.activeEditorGeomType;
    const fields = binding.fields.map((key) => catalog.fields[key]).filter((field) => !field.component || field.component === type);
    const row = (label, value) => {
      const item = document.createElement('div');
      const result = document.createElement('span');
      item.className = 'help-rule';
      item.textContent = label;
      result.textContent = String(value);
      item.append(result);
      details.append(item);
    };
    if(fields.length === 1 && ['number', 'integer'].includes(fields[0].type) && binding.editor?.type !== 'select') {
      const rule = binding.editor?.indexBase ? {} : fields[0];
      const limits = [];
      // A saved rocket nose may reach a fraction of 1, but the editor caps
      // the same dimension at 0.9. Show the intersection for typed input.
      for(const [key, strict, inclusive, exclusive, choose] of [
        ['minimum', 'exclusiveMinimum', '≥', '>', Math.max], ['maximum', 'exclusiveMaximum', '≤', '<', Math.min]
      ]) {
        const values = [rule[key], rule[strict], binding.editor?.[key], binding.editor?.[strict]].filter(Number.isFinite);
        if(!values.length) continue;
        const bound = choose(...values);
        const open = rule[strict] === bound || binding.editor?.[strict] === bound;
        limits.push((open ? exclusive : inclusive) + ' ' + bound);
      }
      if(limits.length) row(t('help.bounds'), limits.join(' · '));
      if(typeof rule.default === 'number') row(t('help.default'), rule.default);
    }
    if(/^(btn-|tutorial-|open-|restore-)|-(close|cancel)$/.test(id)) return;
    const example = document.createElement('div');
    const title = document.createElement('strong');
    example.className = 'help-example';
    title.textContent = t('help.example');
    example.append(title, document.createElement('br'), t('help.example.' + binding.tool));
    details.append(example);
  }

  /**
   * Displays one control's help without changing its value or the inspection mode.
   * @param {Element|null} control Inspected control, null for empty space.
   * @param {boolean} pinned True for click or keyboard help.
   * @param {MouseEvent} [event] Pointer location for canvas and label inspection.
   * @returns {void}
   */
  show(control, pinned, event) {
    this.hide();
    if(!control?.isConnected) return;
    const text = helpText(control);
    if(!text) return;
    const row = control.closest('.slider-row, .field');
    const label = control.labels?.[0] ?? row?.querySelector('.slider-label, label');
    const caption = label && [...label.childNodes].find((child) =>
      (child.nodeType === Node.TEXT_NODE || child.nodeName === 'SPAN') && child.textContent.trim());
    const heading = control.getAttribute('aria-label') || caption?.textContent.trim()
      || control.closest('.tree-item')?.querySelector('.tree-label')?.textContent
      || (control.matches('button, a') && control.textContent.trim()) || t('help.title');
    const modal = control.closest('dialog:modal');
    if(modal) modal.append(this.panel);
    document.getElementById('help-title').textContent = heading;
    document.getElementById('help-shortcut').textContent = control.getAttribute('aria-keyshortcuts') ?? '';
    document.getElementById('help-text').textContent = text;
    document.getElementById('help-details').replaceChildren();
    if(pinned) this.details(control);
    this.pinned = pinned;
    this.anchor = event?.target.closest('label, .slider-label') ?? control;
    this.point = control.matches('canvas') && event ? { x: event.clientX, y: event.clientY } : null;
    this.panel.hidden = false;
    this.position();
  }

  /**
   * Uses a seven-pixel gap below the control, flipping above when needed.
   * Keep the popup within the viewport on narrow displays and during scrolling.
   * @returns {void}
   */
  position() {
    if(!this.anchor?.getClientRects().length) return this.hide();
    const rect = this.anchor.getBoundingClientRect();
    const container = this.anchor.closest('.editor-body, .geom-tree, .panel-body, #notifications-list');
    const clip = container?.getBoundingClientRect();
    if(rect.bottom <= (clip?.top ?? 0) || rect.top >= (clip?.bottom ?? window.innerHeight)) return this.hide();
    const left = this.point?.x ?? rect.left;
    const top = this.point?.y ?? rect.top;
    const bottom = this.point?.y ?? rect.bottom;
    const width = this.panel.offsetWidth;
    const height = this.panel.offsetHeight;
    const x = Math.min(left, window.innerWidth - width - 8);
    const y = bottom + 7 + height <= window.innerHeight - 8 ? bottom + 7 : top - height - 7;
    this.panel.style.left = Math.max(8, x) + 'px';
    this.panel.style.top = Math.max(8, Math.min(y, window.innerHeight - height - 8)) + 'px';
  }

  /**
   * Audits static and generated controls with the same resolver used for clicks.
   * @param {Document|Element} [root=document] Document or newly rendered container.
   * @returns {{count:number, missing:string[]}} Coverage and missing selectors.
   */
  check(root = document) {
    return checkHelp(root, catalog.controls);
  }
}
