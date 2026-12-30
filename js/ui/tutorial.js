/**
 * @file WebVSP tutorial module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { driver } from 'driver.js';

/** @typedef {import('driver.js').Driver} Driver */

/** @typedef {import('driver.js').DriveStep} DriveStep */
import { t } from '../i18n.js';

/** @typedef {import('../win-app.js').WEBVSP_APP} WEBVSP_APP */
import { getGeometryNodes, selectGeometryNode } from './geometry-browser-panel.js';

const tutorialStorageKey = 'webvsp.tutorial.seen';
const splashRemovedEvent = 'webvsp:splash-removed';
const welcomeFocusClass = 'tutorial-welcome-active';
const welcomePopoverClass = 'tutorial-welcome-popover';

/**
 * Coordinates guided steps with the selected wing, panels and editor tabs.
 */
class WEBVSP_TUTORIAL_FACTORY {

  /**
   * Sets the welcome focus.
   * @param {boolean} enabled
   * @returns {void}
   */
  static setWelcomeFocus(enabled) {
    document.body.classList.toggle(welcomeFocusClass, enabled);
  }

  /**
   * Opens the panel.
   * @param {string} panel
   * @returns {void}
   */
  static openPanel(panel) {
    const button = document.querySelector(`.sidebar-button[data-panel="${panel}"]`);
    button?.click();
  }

  /**
   * Opens the design tab.
   * @returns {void}
   */
  static openDesignTab() {
    const designTab = document.querySelector('.editor-tab[data-tab="design"]');
    designTab?.click();
  }

  /**
   * Selects the add geometry type.
   * @param {string} type
   * @returns {void}
   */
  static selectAddGeometryType(type) {
    const select = document.getElementById('add-geometry-type');
    if(!select) {
      return;
    }
    if(select.value !== type) {
      select.value = type;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  /**
   * Finds the wing ID.
   * @returns {boolean}
   */
  static findWingId() {
    return getGeometryNodes().find((node) => node.type === 'wing')?.id ?? null;
  }

  /**
   * Adds a tutorial wing when the project has no wing to edit.
   * @returns {string | null}
   */
  static ensureWingExists() {
    const existing = findWingId();
    if(existing) {
      return existing;
    }
    selectAddGeometryType('wing');
    const addButton = document.getElementById('add-geometry');
    addButton?.click();
    return findWingId();
  }

  /**
   * Selects the tutorial wing before opening its design controls.
   * @returns {string | null}
   */
  static ensureWingSelected() {
    const wingId = ensureWingExists();
    if(wingId) {
      selectGeometryNode(wingId);
    }
    return wingId;
  }

  /**
   * Opens the requested tutorial panel before activating its step.
   * @param {Driver} tour
   * @param {string} panel
   * @param {DriveStep} step
   * @returns {DriveStep}
   */
  static withPanel(tour, panel, step) {
    return {
      ...step,
      onHighlightStarted: (element, driverStep, opts) => {
        openPanel(panel);
        window.setTimeout(() => tour.refresh(), 50);
        step.onHighlightStarted?.(element, driverStep, opts);
      }
    };
  }

  /**
   * Builds the steps.
   * @param {Driver} tour
   * @returns {DriveStep[]}
   */
  static buildSteps(tour) {
    return [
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
          openDesignTab();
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
  }

  /**
   * Creates the tutorial driver.
   * @returns {object}
   */
  static createTutorialDriver() {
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
  }

  /**
   * Starts the tutorial.
   * @returns {void}
   */
  static startTutorial() {
    const tour = createTutorialDriver();
    tour.drive();
  }

  /**
   * Initializes the tutorial.
   * @returns {void}
   */
  static initTutorial() {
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
  }
}

const {
  setWelcomeFocus,
  openPanel,
  openDesignTab,
  selectAddGeometryType,
  findWingId,
  ensureWingExists,
  ensureWingSelected,
  withPanel,
  buildSteps,
  createTutorialDriver
} = WEBVSP_TUTORIAL_FACTORY;

export const { startTutorial, initTutorial } = WEBVSP_TUTORIAL_FACTORY;

/**
 * Tutorial controller exposed through the application graph.
 */
export class WEBVSP_TUTORIAL {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Creates the tutorial controller for an application instance.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Initializes automatic tutorial startup behavior.
   * @returns {void}
   */
  init() {
    initTutorial();
  }

  /**
   * Starts the interactive tutorial immediately.
   * @returns {void}
   */
  start() {
    startTutorial();
  }
}
