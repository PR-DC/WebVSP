/**
 * @file WebVSP window controls module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { t } from '../i18n.js';

/**
 * Routes title bar actions to the desktop bridge or browser fullscreen API.
 */
class WEBVSP_WINDOW_CONTROLS {

  /**
   * Finds the active fullscreen element across supported browser APIs.
   * @returns {Element | null}
   */
  static getFullscreenElement() {
    return document.fullscreenElement ??
      (document).webkitFullscreenElement ??
      (document).mozFullScreenElement ??
      (document).msFullscreenElement ??
      null;
  }

  /**
   * Requests fullscreen display for the editor document.
   * @returns {Promise<void>}
   */
  static requestFullscreen() {
    const docEl = document.documentElement;
    return (
      docEl.requestFullscreen?.() ??
      docEl.webkitRequestFullscreen?.() ??
      docEl.mozRequestFullScreen?.() ??
      docEl.msRequestFullscreen?.() ??
      Promise.resolve()
    );
  }

  /**
   * Leaves fullscreen mode using the available browser API.
   * @returns {Promise<void>}
   */
  static exitFullscreen() {
    const doc = document;
    return (
      doc.exitFullscreen?.() ??
      doc.webkitExitFullscreen?.() ??
      doc.mozCancelFullScreen?.() ??
      doc.msExitFullscreen?.() ??
      Promise.resolve()
    );
  }

  /**
   * Updates the fullscreen label.
   * @param {HTMLElement | null} fullscreenBtn
   * @returns {void}
   */
  static updateFullscreenLabel(fullscreenBtn) {
    if(!fullscreenBtn) {
      return;
    }
    const isFull = Boolean(getFullscreenElement());
    const labelKey = isFull ? 'titlebar.exitFullscreen' : 'titlebar.fullscreen';
    const labelText = t(labelKey);
    fullscreenBtn.setAttribute('title', labelText);
    fullscreenBtn.setAttribute('aria-label', labelText);
  }

  /**
   * Connects the title bar controls to the available window API.
   * @param {object} [windowControls=window.webvsp?.windowControls]
   * @returns {void}
   */
  static initWindowControls(windowControls = window.webvsp?.windowControls) {
    const minimizeBtn = document.getElementById('btn-minimize');
    const maximizeBtn = document.getElementById('btn-maximize');
    const closeBtn = document.getElementById('btn-close');
    const fullscreenBtn = document.getElementById('btn-fullscreen');
    const titlebar = document.querySelector('.titlebar');

    if(!windowControls) {
      titlebar?.classList.add('titlebar--no-window-controls');
      fullscreenBtn?.classList.add('titlebar-fullscreen');
      fullscreenBtn?.addEventListener('click', () => {
        if(getFullscreenElement()) {
          void exitFullscreen().then(() => updateFullscreenLabel(fullscreenBtn));
        } else {
          void requestFullscreen().then(() => updateFullscreenLabel(fullscreenBtn));
        }
      });
      ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach((eventName) =>
        document.addEventListener(eventName, () => updateFullscreenLabel(fullscreenBtn))
      );
      updateFullscreenLabel(fullscreenBtn);
      return;
    }

    minimizeBtn?.addEventListener('click', () => windowControls.minimize());
    maximizeBtn?.addEventListener('click', () => windowControls.maximize());
    closeBtn?.addEventListener('click', () => windowControls.close());
  }
}

const {
  getFullscreenElement,
  requestFullscreen,
  exitFullscreen,
  updateFullscreenLabel
} = WEBVSP_WINDOW_CONTROLS;

export const { initWindowControls } = WEBVSP_WINDOW_CONTROLS;
