/**
 * @file Error notification assertions shared by the GUI runners.
 * @license LGPL-3.0-or-later
 */

/**
 * Keeps evidence of errors even when a test immediately dismisses or clears the bell.
 * The web and packaged drivers also run this class in the renderer, without imports.
 */
export class WEBVSP_NOTIFICATION_CHECKS {

  /**
   * Errors since the last assertion, in issuance order.
   * @type {import('../../js/ui/notifications.js').NotificationEntry[]}
   */
  pending = [];

  /**
   * Confirmed errors to include in the current workflow's JSON report.
   * @type {Array<{titleKey: string, messageKey: string}>}
   */
  expected = [];

  /**
   * Includes startup errors and records new ones at the point of delivery.
   * @param {import('../../js/ui/notifications.js').WEBVSP_NOTIFICATIONS} notifications Renderer history.
   */
  constructor(notifications) {
    for(const entry of [...notifications.entries].reverse()) {
      if(entry.card.classList.contains('error')) this.pending.push(entry);
    }
    const add = notifications.add.bind(notifications);
    notifications.add = (...args) => {
      const entry = add(...args);
      if(entry.card.classList.contains('error')) this.pending.push(entry);
      return entry;
    };
  }

  /**
   * Requires exactly one error from a deliberately invalid action.
   * @param {string} titleKey Expected title translation key.
   * @param {string} messageKey Expected detail translation key.
   * @returns {void}
   */
  expect(titleKey, messageKey) {
    const [entry] = this.pending;
    if(this.pending.length !== 1 || entry.titleKey !== titleKey || entry.messageKey !== messageKey) {
      throw new Error('Expected one error notification ' + titleKey + ' / ' + messageKey + ', received ' + (this.describe() || 'none'));
    }
    this.expected.push({ titleKey, messageKey });
    this.pending.length = 0;
  }

  /**
   * Reports both the stable keys and the text seen in the editor.
   * @returns {string} Unchecked notifications, one per line.
   */
  describe() {
    return this.pending.map(({ titleKey, messageKey, card }) =>
      titleKey + ' / ' + messageKey + ' — ' + card.querySelector('strong').textContent + ' — ' + card.querySelector('span').textContent
    ).join('\n');
  }

  /**
   * Fails on unaccounted errors and returns the confirmed ones for the report.
   * @returns {{expectedErrors?: Array<{titleKey: string, messageKey: string}>}} Result fields.
   */
  verify() {
    if(this.pending.length) throw new Error('Unexpected error notification\n' + this.describe());
    return this.expected.length ? { expectedErrors: this.expected.splice(0) } : {};
  }

  /**
   * Discards the completed workflow's records, including any reported failures.
   * @returns {void}
   */
  reset() {
    this.pending.length = 0;
    this.expected.length = 0;
  }
}
