export const attachSidebarHandlers = () => {
  const panelButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".sidebar-button[data-panel]")
  );
  const panels = Array.from(document.querySelectorAll<HTMLElement>(".panel-window[data-panel]"));
  const closeButtons = Array.from(
    document.querySelectorAll<HTMLButtonElement>(".panel-close[data-panel]")
  );
  const showPanel = (target: string) => {
    panels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.panel !== target);
    });
    panelButtons.forEach((button) => {
      button.classList.toggle("active", button.dataset.panel === target);
    });
  };
  const hidePanel = (target: string) => {
    panels.forEach((panel) => {
      if (panel.dataset.panel === target) {
        panel.classList.add("hidden");
      }
    });
    panelButtons.forEach((button) => {
      if (button.dataset.panel === target) {
        button.classList.remove("active");
      }
    });
  };
  panelButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.panel;
      if (!target) {
        return;
      }
      showPanel(target);
    });
  });
  closeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.panel;
      if (!target) {
        return;
      }
      hidePanel(target);
    });
  });
  showPanel("geom");

  const openExternal = window.webvsp?.openExternal;
  const openLink = (url: string) => {
    if (openExternal) {
      void openExternal(url);
    } else {
      window.open(url, "_blank", "noopener");
    }
  };

  const githubBtn = document.getElementById("open-github");
  githubBtn?.addEventListener("click", () => {
    openLink("https://github.com/PR-DC/WebVSP");
  });

  const supportBtn = document.getElementById("open-support");
  supportBtn?.addEventListener("click", () => {
    openLink("https://pr-dc.com/webvsp-help");
  });
};


