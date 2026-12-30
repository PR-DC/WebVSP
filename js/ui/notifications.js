/**
 * @file Localized notification history for desktop and web editors.
 * @license LGPL-3.0-or-later
 */

import { t } from '../i18n.js';

/**
 * @typedef {object} NotificationOptions
 * @property {string} [source] Tool or result ID that can close its own alert after recovery.
 * @property {string} [name] Literal name to insert in the title, including user-defined names.
 * @property {string} [nameKey] Translation key for a name that follows the interface language.
 */

/**
 * @typedef {object} NotificationEntry
 * @property {string} titleKey Localized title.
 * @property {string} messageKey Localized detail.
 * @property {NotificationOptions} options Origin and title parameters.
 * @property {HTMLElement} card Entry in the scrollable history.
 */

/**
 * Shares a newest-first history across tools for the current application session.
 * Closing the panel leaves its contents available from the bell.
 */
export class WEBVSP_NOTIFICATIONS {

  /**
   * Notification history and controls.
   * @type {HTMLElement}
   */
  panel = document.getElementById('notifications-panel');

  /**
   * Non-modal panel toggle.
   * @type {HTMLButtonElement}
   */
  button = document.getElementById('notifications-button');

  /**
   * Scrollable history, with the newest card first.
   * @type {HTMLElement}
   */
  list = document.getElementById('notifications-list');

  /**
   * Messages retained across language changes.
   * @type {NotificationEntry[]}
   */
  entries = [];

  /**
   * Connects the bell, dismissal controls and language updates.
   */
  constructor() {
    this.button.addEventListener('click', () => this.toggle());
    document.getElementById('notifications-close').addEventListener('click', () => this.toggle(false));
    document.getElementById('notifications-clear').addEventListener('click', () => this.clear());
    window.addEventListener('webvsp:language-change', () => {
      for(const entry of this.entries) this.translate(entry);
    });
    document.addEventListener('pointerdown', (event) => {
      if(!this.panel.hidden && !this.panel.contains(event.target) && !this.button.contains(event.target)
        && !event.target.closest('#help-button, .modal-help') && !document.body.classList.contains('inspecting')) {
        this.toggle(false);
      }
    });
    document.addEventListener('keydown', (event) => {
      if(event.key === 'Escape' && !this.panel.hidden && !event.defaultPrevented) {
        event.preventDefault();
        this.toggle(false);
      }
    }, true);
    document.addEventListener('close', (event) => {
      if(event.target.contains(this.panel)) {
        this.toggle(false);
        document.body.append(this.panel);
      }
    }, true);
    this.updateCount();
  }

  /**
   * Adds a translated message and opens the history without moving focus.
   * @param {string} titleKey Dictionary key for the summary.
   * @param {string} messageKey Dictionary key for the detail.
   * @param {'info'|'success'|'warning'|'error'} [kind='info'] Severity and announcement priority.
   * @param {NotificationOptions} [options={}] Optional source and title parameters.
   * @returns {NotificationEntry} Handle for individual removal.
   */
  add(titleKey, messageKey, kind = 'info', options = {}) {
    const card = document.createElement('section');
    card.className = 'notification ' + kind;
    card.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    const entry = { titleKey, messageKey, options, card };
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'panel-close notification-remove';
    remove.addEventListener('click', () => this.remove(entry));
    card.append(document.createElement('strong'), document.createElement('span'), remove);
    this.translate(entry);
    this.entries.unshift(entry);
    this.toggle(true);
    this.list.prepend(card);
    this.list.scrollTop = 0;
    this.updateCount();
    return entry;
  }

  /**
   * Renders the current language and keeps untrusted component names as text.
   * @param {NotificationEntry} entry Stored notification.
   * @returns {void}
   */
  translate({ titleKey, messageKey, options, card }) {
    const name = options.nameKey ? t(options.nameKey) : options.name;
    card.querySelector('strong').textContent = t(titleKey).replace('{name}', () => name ?? '');
    card.querySelector('span').textContent = t(messageKey);
    card.querySelector('button').setAttribute('aria-label', t('notice.dismiss'));
  }

  /**
   * Shows or hides the history without destroying entries.
   * @param {boolean} [open] Omit to toggle.
   * @returns {void}
   */
  toggle(open = this.panel.hidden) {
    this.panel.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    if(open) {
      // A native modal makes the rest of the document inert, including the bell.
      const parent = document.querySelector('dialog:modal') ?? document.body;
      if(parent !== this.panel.parentElement) parent.append(this.panel);
    }
  }

  /**
   * Closes the latest alert when its source recovers, preserving history.
   * @param {string} source ID of the tool or result that recovered.
   * @returns {void}
   */
  dismiss(source) {
    if(source && this.entries[0]?.options.source === source) this.toggle(false);
  }

  /**
   * Dismisses an individual entry.
   * @param {NotificationEntry} entry Previously returned notification.
   * @returns {void}
   */
  remove(entry) {
    const index = this.entries.indexOf(entry);
    if(index < 0) return;
    this.entries.splice(index, 1);
    entry.card.remove();
    this.updateCount();
  }

  /**
   * Clears the session history.
   * @returns {void}
   */
  clear() {
    this.entries.length = 0;
    this.list.replaceChildren();
    this.updateCount();
  }

  /**
   * Updates the bell badge and empty state.
   * @returns {void}
   */
  updateCount() {
    const count = this.entries.length;
    const badge = this.button.querySelector('.notification-count');
    badge.textContent = String(count);
    badge.hidden = !count;
    document.getElementById('notifications-empty').hidden = count > 0;
    document.getElementById('notifications-clear').disabled = !count;
  }
}
