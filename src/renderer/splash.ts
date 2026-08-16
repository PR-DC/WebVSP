/**
 * @file WebVSP splash module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { WEBVSP_APP } from './win-app.js';

/**
 * Splash-screen lifecycle controller owned by the application.
 */
export class WEBVSP_SPLASH {

  readonly app: WEBVSP_APP;
  readonly element: HTMLElement | null;
  removed = false;

  /**
   * Initializes the splash-screen controller.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
    this.app = app;
    this.element = document.getElementById('splash');
  }

  /**
   * Starts the splash-screen reveal sequence.
   * @param wasmReady WebAssembly initialization promise.
   */
  start(wasmReady: Promise<void>) {
    if(!this.element) {
      return;
    }
    this.element.addEventListener('transitionend', () => this.remove(), { once: true });
    void this.reveal(wasmReady);
  }

  /**
   * Removes the splash screen and announces completion.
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
   * @param wasmReady WebAssembly initialization promise.
   */
  async reveal(wasmReady: Promise<void>) {
    const fontsReady =
      'fonts' in document ? (document.fonts as FontFaceSet).ready.catch(() => undefined) : Promise.resolve();
    const framesReady = new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    await Promise.all([wasmReady, fontsReady, framesReady]);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
    this.element?.classList.add('hidden');
    window.setTimeout(() => this.remove(), 1600);
  }
}
