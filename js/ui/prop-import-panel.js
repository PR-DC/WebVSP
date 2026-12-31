/**
 * @file Reviews a blade definition before replacing the selected propeller geometry.
 * @license LGPL-3.0-or-later
 */

import { WEBVSP_PROP_IMPORT } from '../geometry/prop-import.js';
import { t } from '../i18n.js';

/**
 * File picker and import review shared by the desktop and browser editors.
 */
export class WEBVSP_PROP_IMPORT_PANEL {

  /**
   * Binds the native file picker, preview and one undoable replacement.
   * @param {import('../state.js').AppState} state Active project.
   * @param {import('../geometry/geometry.js').Geometry} geometry Geometry controller.
   * @param {ReturnType<import('./edit-panel.js').createEditPanel>} panel Editor controls.
   * @param {ReturnType<import('../history.js').createHistoryManager>} history Project history.
   * @param {import('./notifications.js').WEBVSP_NOTIFICATIONS} notifications Shared message history.
   */
  constructor(state, geometry, panel, history, notifications) {
    const element = (key) => document.getElementById('prop-import-' + key);
    const dialog = document.getElementById('prop-import');
    const input = element('file');
    const diameter = element('diameter');
    const blades = element('blades');
    const open = element('open');
    const showError = (err) => {
      const key = ['format', 'stations', 'size'].includes(err.message) ? err.message : 'invalid';
      const control = dialog.open ? diameter : open;
      notifications.add('propImport.title', 'propImport.' + key, 'error');
      control.dataset.i18nTitle = 'propImport.' + key;
      control.title = t(control.dataset.i18nTitle);
      control.setAttribute('aria-invalid', 'true');
    };

    element('open').addEventListener('click', () => input.click());
    element('cancel').addEventListener('click', () => dialog.close());
    input.addEventListener('change', async () => {
      const files = Array.from(input.files);
      input.value = '';
      const id = state.activeGeometryId;
      const entry = state.geometryById.get(id);
      if(!files.length || !entry?.prop) {
        return;
      }
      const active = () => id === state.activeGeometryId && state.geometryById.get(id) === entry;
      element('open').disabled = true;
      element('review').hidden = true;
      element('apply').hidden = true;
      element('name').textContent = '';
      element('source').textContent = '';
      for(const control of [open, diameter]) {
        control.removeAttribute('aria-invalid');
        delete control.dataset.i18nTitle;
        control.removeAttribute('title');
      }
      try {
        const sources = await Promise.all(files.map(async (file) => ({ name: file.name, text: await file.text() })));
        if(!active()) {
          return;
        }
        const table = WEBVSP_PROP_IMPORT.parse(sources);
        const missing = table.rows.filter((row) => !row.airfoil);
        const assumed = missing.filter((row) => row.thickness === undefined).length;
        element('name').textContent = table.name;
        element('source').textContent = [
          table.format, t('field.numSections') + ' ' + table.rows.length
        ].join(' · ');
        diameter.value = table.diameter;
        blades.value = table.blades ?? entry.prop.design.numBlades;
        element('source').title = [
          missing.length && (missing.length + '/' + table.rows.length + ' ' + t('propImport.approximate')),
          assumed && t('propImport.defaultThickness'),
          missing.length && table.format === 'QBlade HAWT' && t('propImport.companions'),
          table.format === 'APC PE0' && t('propImport.hub')
        ].filter(Boolean).join('\n');
        element('review').hidden = false;
        element('apply').hidden = false;

        const form = dialog.querySelector('form');
        const apply = (event) => {
          event.preventDefault();
          if(!active()) {
            dialog.close();
            return;
          }
          try {
            const next = WEBVSP_PROP_IMPORT.build(table, entry.prop, diameter.valueAsNumber, blades.valueAsNumber);
            history.commitNow();
            const previous = entry.prop;
            const refresh = () => {
              panel.propDesignUi.applyPropInputs(id);
              panel.propSectionsUi.applyPropSectionInputs(entry.prop.sections);
              panel.propBladeUi.applyPropBladeInputs(id, { preserveView: false });
              panel.propMoreUi.applyPropMoreInputs(id);
              geometry.updateGeometryMesh(id);
            };
            try {
              entry.prop = next;
              refresh();
              history.commitNow();
            } catch(err) {
              entry.prop = previous;
              refresh();
              throw err;
            }
            dialog.close();
          } catch(err) {
            showError(err);
          }
        };
        // Chromium queues close events. A quick reopen must keep the new
        // file's submit handler even if the preceding dialog just closed.
        form.onsubmit = apply;
        dialog.addEventListener('close', () => {
          if(!dialog.open && form.onsubmit === apply) {
            form.onsubmit = null;
            element('source').textContent = '';
            element('source').removeAttribute('title');
          }
        }, { once: true });
      } catch(err) {
        showError(err);
      } finally {
        element('open').disabled = false;
      }
      if(active() && !element('review').hidden) {
        dialog.showModal();
      }
    });
  }
}
