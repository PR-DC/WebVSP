/**
 * @file WebVSP tutorial module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { driver, type Driver, type DriveStep } from 'driver.js';
import { t } from '../i18n.js';
import type { WEBVSP_APP } from '../win-app.js';
import { getGeometryNodes, selectGeometryNode } from './geometry-browser-panel.js';

const tutorialStorageKey = 'webvsp.tutorial.seen';
const splashRemovedEvent = 'webvsp:splash-removed';
const welcomeFocusClass = 'tutorial-welcome-active';
const welcomePopoverClass = 'tutorial-welcome-popover';

const setWelcomeFocus = (enabled: boolean) => {
  document.body.classList.toggle(welcomeFocusClass, enabled);
};

const openPanel = (panel: string) => {
  const button = document.querySelector<HTMLButtonElement>(`.sidebar-button[data-panel="${panel}"]`);
  button?.click();
};

const openPlanTab = () => {
  const planTab = document.querySelector<HTMLButtonElement>('.editor-tab[data-tab="plan"]');
  planTab?.click();
};

const selectAddGeometryType = (type: string) => {
  const select = document.getElementById('add-geometry-type') as HTMLSelectElement | null;
  if(!select) {
    return;
  }
  if(select.value !== type) {
    select.value = type;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
};

const findWingId = () => getGeometryNodes().find((node) => node.type === 'wing')?.id ?? null;

const ensureWingExists = () => {
  const existing = findWingId();
  if(existing) {
    return existing;
  }
  selectAddGeometryType('wing');
  const addButton = document.getElementById('add-geometry') as HTMLButtonElement | null;
  addButton?.click();
  return findWingId();
};

const ensureWingSelected = () => {
  const wingId = ensureWingExists();
  if(wingId) {
    selectGeometryNode(wingId);
  }
  return wingId;
};

const withPanel = (tour: Driver, panel: string, step: DriveStep): DriveStep => ({
  ...step,
  onHighlightStarted: (element, driverStep, opts) => {
    openPanel(panel);
    window.setTimeout(() => tour.refresh(), 50);
    step.onHighlightStarted?.(element, driverStep, opts);
  }
});

const buildSteps = (tour: Driver): DriveStep[] => [
  {
    element: '#tutorial-welcome-anchor',
    onHighlightStarted: () => setWelcomeFocus(true),
    onDeselected: () => setWelcomeFocus(false),
    popover: {
      title: t('tutorial.welcome.title'),
      description: t('tutorial.welcome.desc'),
      side: 'over',
      align: 'center',
      popoverClass: welcomePopoverClass
    }
  },
  {
    element: '.titlebar',
    popover: {
      title: t('tutorial.titlebar.title'),
      description: t('tutorial.titlebar.desc')
    }
  },
  {
    element: '.left-sidebar',
    popover: {
      title: t('tutorial.sidebar.title'),
      description: t('tutorial.sidebar.desc')
    }
  },
  withPanel(tour, 'geom', {
    element: '#geom-browser',
    popover: {
      title: t('tutorial.geomBrowser.title'),
      description: t('tutorial.geomBrowser.desc')
    }
  }),
  {
    element: '#viewport',
    popover: {
      title: t('tutorial.viewport.title'),
      description: t('tutorial.viewport.desc')
    }
  },
  withPanel(tour, 'geom', {
    element: '#add-geometry',
    onHighlightStarted: () => {
      selectAddGeometryType('wing');
      const wingId = ensureWingExists();
      if(wingId) {
        selectGeometryNode(wingId);
      }
      window.setTimeout(() => tour.refresh(), 50);
    },
    popover: {
      title: t('tutorial.addWing.title'),
      description: t('tutorial.addWing.desc')
    }
  }),
  {
    element: '#geom-editor',
    onHighlightStarted: () => {
      ensureWingSelected();
      window.setTimeout(() => tour.refresh(), 50);
    },
    popover: {
      title: t('tutorial.edit.title'),
      description: t('tutorial.edit.desc')
    }
  },
  {
    element: '#plan-span-range',
    onHighlightStarted: () => {
      ensureWingSelected();
      openPlanTab();
      window.setTimeout(() => tour.refresh(), 50);
    },
    popover: {
      title: t('tutorial.span.title'),
      description: t('tutorial.span.desc')
    }
  },
  {
    element: '#viewport',
    popover: {
      title: t('tutorial.viewport2.title'),
      description: t('tutorial.viewport2.desc')
    }
  },
  withPanel(tour, 'io', {
    element: '#io-panel',
    popover: {
      title: t('tutorial.io.title'),
      description: t('tutorial.io.desc')
    }
  }),
  withPanel(tour, 'settings', {
    element: '#settings-panel',
    popover: {
      title: t('tutorial.theme.title'),
      description: t('tutorial.theme.desc')
    }
  }),
  withPanel(tour, 'info', {
    element: '#info-panel',
    popover: {
      title: t('tutorial.restart.title'),
      description: t('tutorial.restart.desc')
    }
  })
];

const createTutorialDriver = () => {
  const tour = driver({
    animate: true,
    overlayOpacity: 0.6,
    smoothScroll: true,
    stagePadding: 6,
    stageRadius: 10,
    allowClose: true,
    showButtons: ['previous', 'next', 'close'],
    showProgress: true,
    nextBtnText: t('tutorial.next'),
    prevBtnText: t('tutorial.back'),
    doneBtnText: t('tutorial.finish'),
    progressText: '{{current}} / {{total}}',
    onDestroyed: () => {
      setWelcomeFocus(false);
      localStorage.setItem(tutorialStorageKey, 'true');
    }
  });

  tour.setSteps(buildSteps(tour));
  return tour;
};

export const startTutorial = () => {
  const tour = createTutorialDriver();
  tour.drive();
};

export const initTutorial = () => {
  const startButton = document.getElementById('start-tutorial');
  startButton?.addEventListener('click', () => {
    startTutorial();
  });

  const autoStart = () => {
    if(localStorage.getItem(tutorialStorageKey) === 'true') {
      return;
    }
    startTutorial();
  };

  if(document.getElementById('splash')) {
    window.addEventListener(splashRemovedEvent, autoStart, { once: true });
  } else {
    window.setTimeout(autoStart, 300);
  }
};

/**
 * Tutorial controller exposed through the application graph.
 */
export class WEBVSP_TUTORIAL {

  readonly app: WEBVSP_APP;

  /**
   * Creates the tutorial controller for an application instance.
   * @param app Owning global application.
   */
  constructor(app: WEBVSP_APP) {
    this.app = app;
  }

  /**
   * Initializes automatic tutorial startup behavior.
   */
  init() {
    initTutorial();
  }

  /**
   * Starts the interactive tutorial immediately.
   */
  start() {
    startTutorial();
  }
}
