/**
 * @file Dedicated rocket longitudinal profile editor.
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * @license LGPL-3.0-or-later
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {ReturnType<import('../scene/scene.js').createScene>} Scene */

/** @typedef {{ applyXSecInputs: (state: import('../types.js').XSecState) => void }} XSecSync */
import { bindRangePair, clampIndexForState, setRangePairValue } from '../helpers.js';
import { cloneCrossSectionParams, createRocketBodyProfileState } from '../geometry/geometry-defaults.js';
import { registerInputReset } from './input-context-menu.js';

/**
 * Binds rocket profile and wall parameters to the body editor.
 */
class WEBVSP_EDIT_PANEL_ROCKET {

  /**
   * Binds the rocket controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @param {Scene} scene
   * @param {XSecSync} [xsecSync]
   * @returns {object}
   */
  static createEditPanelRocket(state, geometry, scene, xsecSync) {
    const panel = () => document.getElementById('rocket-profile-panel');
    const active = () => state.activeGeometryId ? geometry.getRocketBodyProfile(state.activeGeometryId) : null;
    const update = () => {
      if(state.activeGeometryId) {
        geometry.updateGeometryMesh(state.activeGeometryId);
      }
    };
    /* const addResetButton = (inputId, getDefault, applyDefault) => {
      const input = document.getElementById(inputId);
      const label = input?.closest('.slider-row, .field')?.querySelector('.slider-label, label');
      if(!label || label.querySelector(`[data-reset-input="${inputId}"]`)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'input-reset-button';
      button.dataset.resetInput = inputId;
      button.textContent = '↺';
      button.title = 'Reset input to default';
      button.setAttribute('aria-label', 'Reset input to default');
      button.addEventListener('click', () => {
        const profile = active();
        if(profile) {
          applyDefault(profile, getDefault(profile));
          apply();
          update();
        }
      });
      label.appendChild(button);
    }; */
    const apply = () => {
      const profile = active();
      if(!profile) {
        return;
      }
      const station = profile.stations[profile.activeIndex];
      const count = document.getElementById('rocket-station-index');
      const range = document.getElementById('rocket-station-index-range');
      if(!station) {
        return;
      }
      if(count) {
        count.max = String(profile.stations.length);
        count.value = String(profile.activeIndex + 1);
      }
      if(range) {
        range.max = String(profile.stations.length);
        range.value = String(profile.activeIndex + 1);
      }
      setRangePairValue('rocket-station-x-range', 'rocket-station-x', station.x);
      setRangePairValue('rocket-station-radius-range', 'rocket-station-radius', station.radius);
      setRangePairValue('rocket-station-thickness-range', 'rocket-station-thickness', station.thickness ?? 0);
      const endCap = document.getElementById('rocket-end-cap');
      if(endCap) endCap.value = profile.endCap ?? 'closed';
      const firstOrLast = profile.activeIndex === 0 || profile.activeIndex === profile.stations.length - 1;
      ['rocket-station-x-range', 'rocket-station-x', 'rocket-station-radius-range', 'rocket-station-radius']
        .forEach((id) => { const element = document.getElementById(id); if(element) element.disabled = firstOrLast && id.includes('-x'); });
      const remove = document.getElementById('rocket-station-remove');
      if(remove) remove.disabled = profile.stations.length <= 2 || firstOrLast;
      if(state.activeGeometryId) {
        const xsecState = geometry.getRocketBodyXSecState(state.activeGeometryId);
        if(xsecState) {
          xsecSync?.applyXSecInputs(xsecState);
        }
        scene.setSectionHighlight(
          state.activeGeometryId,
          profile.activeIndex,
          panel()?.style.display !== 'none' && document.body.dataset.activeEditorTab === 'xsec'
        );
      }
    };
    const setVisible = (visible) => {
      const element = panel();
      if(element) element.style.display = visible ? 'block' : 'none';
      if(state.activeGeometryId) {
        scene.setSectionHighlight(
          state.activeGeometryId,
          active()?.activeIndex ?? null,
          visible && document.body.dataset.activeEditorTab === 'xsec'
        );
      }
    };
    const attach = () => {
      const defaults = createRocketBodyProfileState();
      registerInputReset(['rocket-station-index-range', 'rocket-station-index'], () => {
        const profile = active();
        if(profile) { profile.activeIndex = 0; apply(); }
      });
      registerInputReset(['rocket-station-x-range', 'rocket-station-x'], () => {
        const profile = active();
        if(!profile || !state.activeGeometryId) return;
        const station = profile.stations[profile.activeIndex];
        const design = geometry.getRocketBodyDesignParams(state.activeGeometryId);
        if(!station || !design) return;
        if(profile.activeIndex === 0) {
          geometry.applyRocketBodyNoseProfile(state.activeGeometryId, design.noseProfile, design.noseLengthFrac);
        } else if(profile.activeIndex === profile.stations.length - 1) {
          station.x = 1;
        } else {
          const previous = profile.stations[profile.activeIndex - 1];
          const next = profile.stations[profile.activeIndex + 1];
          station.x = (previous.x + next.x) * 0.5;
        }
        apply();
        update();
      });
      registerInputReset(['rocket-station-radius-range', 'rocket-station-radius'], () => {
        const profile = active();
        if(profile) {
          const station = profile.stations[profile.activeIndex];
          const defaultStation = defaults.stations[Math.min(profile.activeIndex, defaults.stations.length - 1)];
          if(station) {
            station.radius = defaultStation?.radius ?? 1;
            station.shape.width = station.radius * 2;
            if(station.shape.type === 'circle') {
              station.shape.height = station.shape.width;
            }
            station.thickness = Math.min(station.radius, station.thickness ?? 0);
            apply();
            update();
          }
        }
      });
      registerInputReset(['rocket-station-thickness-range', 'rocket-station-thickness'], () => {
        const profile = active();
        if(profile) {
          const station = profile.stations[profile.activeIndex];
          station.thickness = Math.min(station.radius, defaults.stations[Math.min(profile.activeIndex, 2)]?.thickness ?? 0);
          apply();
          update();
        }
      });
      const clampIndexValue = (value) => {
        const profile = active();
        return clampIndexForState(profile ? { sections: profile.stations } : null, value);
      };
      bindRangePair('rocket-station-index-range', 'rocket-station-index', (value) => {
        const profile = active();
        if(!profile) return;
        profile.activeIndex = value - 1;
        apply();
      }, { isInt: true, clamp: clampIndexValue });
      const bind = (range, input, updateValue, clamp) => bindRangePair(range, input, (value) => {
        const profile = active();
        const station = profile?.stations[profile.activeIndex];
        if(!station) return;
        updateValue(station, value);
        apply();
        update();
      }, { clamp });
      bind('rocket-station-x-range', 'rocket-station-x', (station, value) => {
        const profile = active();
        const previous = profile.stations[profile.activeIndex - 1]?.x ?? 0;
        const next = profile.stations[profile.activeIndex + 1]?.x ?? 1;
        station.x = Math.max(previous + 0.001, Math.min(next - 0.001, value));
      }, (value) => Math.max(0, Math.min(1, value)));
      bind('rocket-station-radius-range', 'rocket-station-radius', (station, value) => {
        const ratio = station.shape.width > 0 ? station.shape.height / station.shape.width : 1;
        station.radius = Math.max(0, value);
        station.shape.width = station.radius * 2;
        station.shape.height = station.shape.type === 'circle' ? station.shape.width : station.shape.width * ratio;
        station.thickness = Math.min(station.radius, station.thickness ?? 0);
      }, (value) => Math.max(0, value));
      bind('rocket-station-thickness-range', 'rocket-station-thickness', (station, value) => {
        station.thickness = Math.min(station.radius, Math.max(0, value));
      }, (value) => Math.max(0, value));
      document.getElementById('rocket-end-cap')?.addEventListener('change', (event) => {
        const profile = active();
        if(profile) {
          profile.endCap = event.target.value === 'open' ? 'open' : 'closed';
          update();
        }
      });
      registerInputReset(['rocket-end-cap'], () => {
        const profile = active();
        if(profile) { profile.endCap = 'closed'; apply(); update(); }
      });
      document.getElementById('rocket-station-add')?.addEventListener('click', () => {
        const profile = active();
        if(!profile) return;
        const index = Math.min(profile.activeIndex, profile.stations.length - 2);
        const left = profile.stations[index];
        const right = profile.stations[index + 1];
        if(!left || !right) return;
        const station = {
          id: `rocket-station-${Date.now()}`,
          x: (left.x + right.x) * 0.5,
          radius: (left.radius + right.radius) * 0.5,
          thickness: Math.min((left.radius + right.radius) * 0.5,
            (left.thickness + right.thickness) * 0.5),
          tessellation: left.tessellation,
          shape: cloneCrossSectionParams(left.shape)
        };
        profile.stations.splice(index + 1, 0, station);
        profile.activeIndex = index + 1;
        apply();
        update();
      });
      document.getElementById('rocket-station-remove')?.addEventListener('click', () => {
        const profile = active();
        if(!profile || profile.stations.length <= 2 || profile.activeIndex === 0 || profile.activeIndex === profile.stations.length - 1) return;
        profile.stations.splice(profile.activeIndex, 1);
        profile.activeIndex = Math.min(profile.activeIndex, profile.stations.length - 1);
        apply();
        update();
      });
      document.addEventListener('editor-tab-change', (event) => {
        if(state.activeGeometryId) {
          if(event.detail === 'xsec') {
            apply();
          }
          scene.setSectionHighlight(
            state.activeGeometryId,
            active()?.activeIndex ?? null,
            panel()?.style.display !== 'none' && event.detail === 'xsec'
          );
        }
      });
    };
    return { attach, apply, setVisible };
  }
}

export const { createEditPanelRocket } = WEBVSP_EDIT_PANEL_ROCKET;
