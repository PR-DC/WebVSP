/**
 * @file Wing control-surface editor tab
 * @author OpenAI Codex <codex@openai.com>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').WingControlSurface} WingControlSurface */

/** @typedef {import('../types.js').WingControlSurfaceState} WingControlSurfaceState */
import { bindNumberInputCommit, bindRangePair, setRangePairValue } from '../helpers.js';
import { emitHistoryCommit, emitHistorySchedule } from '../history.js';
import { t } from '../i18n.js';

/**
 * Binds the wing panel to the same editing operations exposed to automation.
 */
export class WEBVSP_CONTROL_SURFACE_PANEL {

  /**
   * Current geometry selection.
   * @type {AppState}
   */
  state;

  /**
   * Public editing controller.
   * @type {Geometry['controlSurfaces']}
   */
  controls;

  /**
   * Connects the control-surface panel to the selected wing and its editor.
   * @param {AppState} state Live editor state.
   * @param {Geometry} geometry Application geometry controller.
   */
  constructor(state, geometry) {
    this.state = state;
    this.controls = geometry.controlSurfaces;
    this.controls.onChange = (id, data, action) => {
      if(id === state.activeGeometryId) {
        this.applyControlSurfaceInputs(data);
      }
      if(action === 'update' || action === 'select') {
        emitHistorySchedule();
      } else {
        emitHistoryCommit();
      }
    };
  }

  /**
   * Refreshes the control-surface status and overlap diagnostics for the selected wing.
   * @param {WingControlSurfaceState} controlState
   * @returns {void}
   */
  updateStatus(controlState) {
    const status = document.getElementById('control-surface-status');
    if(!status) {
      return;
    }
    if(controlState.surfaces.length === 0) {
      status.textContent = t('control.status.empty');
      return;
    }
    const overlaps = this.controls.overlaps(controlState);
    status.textContent = overlaps.length
      ? t('control.status.overlap')
      : t('control.status.parts').replace('{count}',
        String(controlState.surfaces.filter((surface) => surface.enabled).length));
  }

  /**
   * Synchronizes the selected wing editor.
   * @param {WingControlSurfaceState} controlState Wing records and selection.
   * @returns {void}
   */
  applyControlSurfaceInputs(controlState) {
    const select = document.getElementById('control-surface-select');
    const editor = document.getElementById('control-surface-editor');
    const nameInput = document.getElementById('control-surface-name');
    const kindInput = document.getElementById('control-surface-kind');
    const enabledInput = document.getElementById('control-surface-enabled');
    const gapEnabledInput = document.getElementById('control-gap-enabled');
    if(select instanceof HTMLSelectElement) {
      select.replaceChildren(...controlState.surfaces.map((surface, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = surface.name;
        return option;
      }));
      select.disabled = controlState.surfaces.length === 0;
      select.value = controlState.activeIndex >= 0 ? String(controlState.activeIndex) : '';
    }
    const active = controlState.activeIndex >= 0
      ? controlState.surfaces[controlState.activeIndex] ?? null
      : null;
    editor.querySelectorAll('input, select, button').forEach((element) => {
      element.disabled = !active;
    });
    const duplicate = document.getElementById('control-surface-duplicate');
    const remove = document.getElementById('control-surface-delete');
    if(duplicate) duplicate.disabled = !active;
    if(remove) remove.disabled = !active;
    if(!active) {
      this.updateStatus(controlState);
      return;
    }
    if(document.activeElement !== nameInput) nameInput.value = active.name;
    if(kindInput instanceof HTMLSelectElement) kindInput.value = active.kind;
    if(enabledInput instanceof HTMLInputElement) enabledInput.checked = active.enabled;
    if(gapEnabledInput instanceof HTMLInputElement) gapEnabledInput.checked = active.gapEnabled;
    setRangePairValue('control-span-start-range', 'control-span-start', active.spanStart);
    setRangePairValue('control-span-end-range', 'control-span-end', active.spanEnd);
    setRangePairValue('control-root-chord-range', 'control-root-chord', active.rootChordFraction);
    setRangePairValue('control-tip-chord-range', 'control-tip-chord', active.tipChordFraction);
    document.getElementById('control-thickness').value = active.shellThickness || 0;
    setRangePairValue('control-deflection-range', 'control-deflection', active.deflection);
    setRangePairValue('control-gap-range', 'control-gap', active.gap);
    const gapRange = document.getElementById('control-gap-range');
    const gapInput = document.getElementById('control-gap');
    if(gapRange) gapRange.disabled = !active.gapEnabled;
    if(gapInput) gapInput.disabled = !active.gapEnabled;
    this.updateStatus(controlState);
  }

  /**
   * Attaches listeners once during editor initialization.
   * @returns {void}
   */
  attachControlSurfaceHandlers() {
    const controls = this.controls;
    const select = document.getElementById('control-surface-select');
    const name = document.getElementById('control-surface-name');
    bindNumberInputCommit(document.getElementById('control-thickness'), (value) => {
      controls.edit(this.state.activeGeometryId, 'update', { shellThickness: Math.max(0, value) });
    });
    const fields = [
      ['spanStart', 'control-span-start-range', 'control-span-start'],
      ['spanEnd', 'control-span-end-range', 'control-span-end'],
      ['rootChordFraction', 'control-root-chord-range', 'control-root-chord'],
      ['tipChordFraction', 'control-tip-chord-range', 'control-tip-chord'],
      ['deflection', 'control-deflection-range', 'control-deflection'],
      ['gap', 'control-gap-range', 'control-gap']
    ];
    fields.forEach(([key, rangeId, inputId]) => {
      bindRangePair(rangeId, inputId, (value) => {
        controls.edit(this.state.activeGeometryId, 'update', { [key]: value });
      });
    });
    select.addEventListener('change', () => {
      const id = this.state.activeGeometryId;
      controls.edit(id, 'select', {}, controls.get(id).surfaces[select.selectedIndex].id);
    });
    name.addEventListener('input', () => {
      if(name.value.trim()) {
        controls.edit(this.state.activeGeometryId, 'update', { name: name.value });
      }
    });
    name.addEventListener('blur', () => {
      const data = this.state.geometryById.get(this.state.activeGeometryId)?.wing?.controlSurfaces;
      name.value = data?.surfaces[data.activeIndex]?.name ?? '';
    });
    for(const [elementId, key] of [
      ['control-surface-kind', 'kind'],
      ['control-surface-enabled', 'enabled'],
      ['control-gap-enabled', 'gapEnabled']
    ]) {
      const input = document.getElementById(elementId);
      input.addEventListener('change', () => {
        controls.edit(this.state.activeGeometryId, 'update', {
          [key]: input.type === 'checkbox' ? input.checked : input.value
        });
      });
    }
    for(const action of ['add', 'duplicate', 'delete']) {
      document.getElementById('control-surface-' + action).addEventListener('click', () => {
        controls.edit(this.state.activeGeometryId, action,
          action === 'duplicate' ? { name: name.value + ' ' + t('action.copy') } : {});
      });
    }
  }
}
