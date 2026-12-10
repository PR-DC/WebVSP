/**
 * @file WebVSP sidebar panel module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../bridge.js').WEBVSP_BRIDGE} WEBVSP_BRIDGE */

/**
 * @param {WEBVSP_BRIDGE} [bridge]
 */
export const attachSidebarHandlers = (bridge) => {
  const panelButtons = Array.from(document.querySelectorAll('.sidebar-button[data-panel]'));
  const panels = Array.from(document.querySelectorAll('.panel-window[data-panel]'));
  const closeButtons = Array.from(document.querySelectorAll('.panel-close[data-panel]'));
  /**
   * @param {string} target
   */
  const showPanel = (target) => {
    panels.forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.panel !== target);
    });
    panelButtons.forEach((button) => {
      button.classList.toggle('active', button.dataset.panel === target);
    });
  };
  /**
   * @param {string} target
   */
  const hidePanel = (target) => {
    panels.forEach((panel) => {
      if(panel.dataset.panel === target) {
        panel.classList.add('hidden');
      }
    });
    panelButtons.forEach((button) => {
      if(button.dataset.panel === target) {
        button.classList.remove('active');
      }
    });
  };
  panelButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const target = button.dataset.panel;
      if(!target) {
        return;
      }
      showPanel(target);
    });
  });
  closeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const target = button.dataset.panel;
      if(!target) {
        return;
      }
      hidePanel(target);
    });
  });
  showPanel('geom');

  /**
   * @param {string} url
   */
  const openLink = (url) => {
    if(bridge?.openExternal) {
      void bridge.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener');
    }
  };

  const githubBtn = document.getElementById('open-github');
  githubBtn?.addEventListener('click', () => {
    openLink('https://github.com/PR-DC/WebVSP');
  });

  const supportBtn = document.getElementById('open-support');
  supportBtn?.addEventListener('click', () => {
    openLink('https://pr-dc.com/webvsp-help');
  });
};
