/**
 * @file Cross-section inspector panel controller.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

/** @typedef {ReturnType<import('../scene/scene.js').createScene>} Scene */
import { bindRangePair } from '../helpers.js';
import { registerInputReset } from './input-context-menu.js';

/**
 * Binds clipping plane orientation and position to the scene controls.
 */
class WEBVSP_CROSS_SECTION_PANEL {

  /**
   * Controls the transient WebCAD-style section inspector.
   * @param {Scene} scene WebVSP scene facade.
   * @returns {object}
   */
  static createCrossSectionPanel(scene) {
    const panel = document.getElementById('cross-section-panel');
    const toggle = document.getElementById('cross-section-toggle');
    const ids = {
      tx: 'cross-section-tx',
      ty: 'cross-section-ty',
      tz: 'cross-section-tz',
      rx: 'cross-section-rx',
      ry: 'cross-section-ry',
      rz: 'cross-section-rz'
    };
    const rangeIds = Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, id + '-range']));

    /** @type {ReturnType<Scene['crossSection']['getState']> | null} */
    let defaultState = null;

    const setVisible = (visible) => {
      panel?.classList.toggle('hidden', !visible);
      if(toggle) {
        toggle.setAttribute('aria-pressed', visible ? 'true' : 'false');
        toggle.classList.toggle('active', visible);
      }
    };

    const setInput = (key, value) => {
      const range = document.getElementById(rangeIds[key]);
      const input = document.getElementById(ids[key]);
      if(range instanceof HTMLInputElement) {
        range.value = String(value);
      }
      if(input instanceof HTMLInputElement) {
        input.value = String(value);
      }
    };

    const updatePositionRanges = () => {
      const ranges = scene.crossSection.getPositionRanges();
      [['tx', 'x'], ['ty', 'y'], ['tz', 'z']].forEach(([key, axis]) => {
        const range = document.getElementById(rangeIds[key]);
        const input = document.getElementById(ids[key]);
        const limits = ranges[axis];
        if(!(range instanceof HTMLInputElement) || !(input instanceof HTMLInputElement)) {
          return;
        }
        range.min = String(limits.min);
        range.max = String(limits.max);
        input.min = range.min;
        input.max = range.max;
        range.dataset.autoRangeBaseMin = range.min;
        range.dataset.autoRangeBaseMax = range.max;
      });
    };

    const applyState = () => {
      const state = scene.crossSection.getState();
      setInput('tx', state.position.x);
      setInput('ty', state.position.y);
      setInput('tz', state.position.z);
      setInput('rx', state.rotation.x);
      setInput('ry', state.rotation.y);
      setInput('rz', state.rotation.z);
      ['x', 'y', 'z'].forEach((axis) => {
        document.getElementById(`cross-section-axis-${axis}`)?.classList.toggle('active', state.axis === axis);
      });
    };

    window.addEventListener('webvsp:cross-section-change', applyState);

    const read = (id) => {
      const input = document.getElementById(id);
      const value = input instanceof HTMLInputElement ? Number.parseFloat(input.value) : 0;
      return Number.isFinite(value) ? value : 0;
    };

    const commitPosition = (key, value) => {
      const position = {
        x: read(ids.tx),
        y: read(ids.ty),
        z: read(ids.tz)
      };
      if(Number.isFinite(value)) {
        position[key] = value;
      }
      scene.crossSection.setPosition({
        x: position.x,
        y: position.y,
        z: position.z
      });
      applyState();
    };

    const commitRotation = (key, value) => {
      const rotation = {
        x: read(ids.rx),
        y: read(ids.ry),
        z: read(ids.rz)
      };
      if(Number.isFinite(value)) {
        rotation[key] = value;
      }
      scene.crossSection.setRotation({
        x: rotation.x,
        y: rotation.y,
        z: rotation.z
      });
      applyState();
    };

    Object.entries(ids).forEach(([key, id]) => {
      bindRangePair(rangeIds[key], id, (value) => {
        if(key.startsWith('t')) {
          commitPosition(key.slice(1), value);
        } else {
          commitRotation(key.slice(1), value);
        }
      });
    });

    const open = () => {
      scene.crossSection.open();
      defaultState = scene.crossSection.getState();
      updatePositionRanges();
      applyState();
      setVisible(true);
    };

    const close = () => {
      scene.crossSection.close();
      setVisible(false);
    };

    const resetPositionInput = (key) => {
      const fallback = scene.crossSection.getState();
      const state = defaultState ?? fallback;
      scene.crossSection.setPosition({
        x: key === 'tx' ? state.position.x : read(ids.tx),
        y: key === 'ty' ? state.position.y : read(ids.ty),
        z: key === 'tz' ? state.position.z : read(ids.tz)
      });
      applyState();
    };

    const resetRotationInput = (key) => {
      const fallback = scene.crossSection.getState();
      const state = defaultState ?? fallback;
      scene.crossSection.setRotation({
        x: key === 'rx' ? state.rotation.x : read(ids.rx),
        y: key === 'ry' ? state.rotation.y : read(ids.ry),
        z: key === 'rz' ? state.rotation.z : read(ids.rz)
      });
      applyState();
    };

    Object.entries(ids).forEach(([key, id]) => {
      registerInputReset([id, rangeIds[key]], () => {
        if(key.startsWith('t')) {
          resetPositionInput(key);
        } else {
          resetRotationInput(key);
        }
      });
    });
    ['x', 'y', 'z'].forEach((axis) => {
      document.getElementById(`cross-section-axis-${axis}`)?.addEventListener('click', () => {
        scene.crossSection.setAxis(axis);
        applyState();
      });
    });
    document.getElementById('cross-section-flip')?.addEventListener('click', () => {
      scene.crossSection.flip();
      applyState();
    });
    document.getElementById('cross-section-close')?.addEventListener('click', close);
    toggle?.addEventListener('click', () => {
      if(scene.crossSection.getState().active) {
        close();
      } else {
        open();
      }
    });

    return { open, close, applyState };
  }
}

export const { createCrossSectionPanel } = WEBVSP_CROSS_SECTION_PANEL;
