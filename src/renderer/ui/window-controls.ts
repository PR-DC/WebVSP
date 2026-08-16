/**
 * @file WebVSP window controls module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { t } from '../i18n.js';

const getFullscreenElement = () =>
  document.fullscreenElement ??
  (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement ??
  (document as Document & { mozFullScreenElement?: Element }).mozFullScreenElement ??
  (document as Document & { msFullscreenElement?: Element }).msFullscreenElement ??
  null;

const requestFullscreen = () => {
  const docEl = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    mozRequestFullScreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };
  return (
    docEl.requestFullscreen?.() ??
    docEl.webkitRequestFullscreen?.() ??
    docEl.mozRequestFullScreen?.() ??
    docEl.msRequestFullscreen?.() ??
    Promise.resolve()
  );
};

const exitFullscreen = () => {
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
    mozCancelFullScreen?: () => Promise<void> | void;
    msExitFullscreen?: () => Promise<void> | void;
  };
  return (
    doc.exitFullscreen?.() ??
    doc.webkitExitFullscreen?.() ??
    doc.mozCancelFullScreen?.() ??
    doc.msExitFullscreen?.() ??
    Promise.resolve()
  );
};

const updateFullscreenLabel = (fullscreenBtn: HTMLElement | null) => {
  if(!fullscreenBtn) {
    return;
  }
  const isFull = Boolean(getFullscreenElement());
  const labelKey = isFull ? 'titlebar.exitFullscreen' : 'titlebar.fullscreen';
  const labelText = t(labelKey);
  fullscreenBtn.setAttribute('title', labelText);
  fullscreenBtn.setAttribute('aria-label', labelText);
};

export const initWindowControls = (windowControls = window.webvsp?.windowControls) => {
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
};
