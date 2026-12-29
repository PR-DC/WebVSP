/**
 * @file WebVSP splash module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * Splash-screen lifecycle controller owned by the application.
 */
export class WEBVSP_SPLASH {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Startup overlay element when present.
   * @type {HTMLElement | null}
   */
  element;

  /**
   * Whether the startup overlay has been dismissed.
   */
  removed = false;

  /**
   * Initializes the splash-screen controller.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
    this.element = document.getElementById('splash');
  }

  /**
   * Starts the splash-screen reveal sequence.
   * @param {Promise<void>} wasmReady WebAssembly initialization promise.
   * @returns {void}
   */
  start(wasmReady) {
    if(!this.element) {
      return;
    }
    this.element.addEventListener('transitionend', () => this.remove(), { once: true });
    void this.reveal(wasmReady);
  }

  /**
   * Removes the splash screen and announces completion.
   * @returns {void}
   */
  remove() {
    if(this.removed || !this.element) {
      return;
    }
    this.removed = true;
    this.element.remove();
    window.dispatchEvent(new Event('webvsp:splash-removed'));
  }

  /**
   * Waits for startup resources before hiding the splash screen.
   * @param {Promise<void>} wasmReady WebAssembly initialization promise.
   * @returns {Promise<void>}
   */
  async reveal(wasmReady) {
    const fontsReady =
      'fonts' in document ? (document.fonts).ready.catch(() => undefined) : Promise.resolve();
    const framesReady = new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    await Promise.all([wasmReady, fontsReady, framesReady]);
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
    this.element?.classList.add('hidden');
    window.setTimeout(() => this.remove(), 1600);
  }
}
