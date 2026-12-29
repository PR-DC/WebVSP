/**
 * @file WebVSP edit panel image module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').ImageGeometryData} ImageGeometryData */
import { emitHistoryCommit } from '../history.js';
import { bindRangePair, setRangePairValue } from '../helpers.js';

/**
 * Controls reference image placement, aspect ratio and sizing.
 */
class WEBVSP_EDIT_PANEL_IMAGE {

  /**
   * Binds the image controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {object}
   */
  static createEditPanelImage(state, geometry) {

    /**
     * @param {ImageGeometryData} params
     */
    const applyImageInputs = (params) => {
      const fileName = document.getElementById('image-file-name');
      if(fileName) {
        fileName.textContent = params.fileName ?? '-';
      }
      const keepAspectInput = document.getElementById('image-keep-aspect');
      if(keepAspectInput) {
        keepAspectInput.checked = params.keepAspect;
      }
      setRangePairValue('image-width-range', 'image-width', params.width);
      setRangePairValue('image-height-range', 'image-height', params.height);
    };

    const attachImageHandlers = () => {
      const keepAspectInput = document.getElementById('image-keep-aspect');

      /**
       * @param {ImageGeometryData} params
       */
      const resolveAspect = (params) => {
        const stored = params.imageAspect;
        if(typeof stored === 'number' && Number.isFinite(stored) && stored > 0) {
          return stored;
        }
        if(params.height > 0) {
          return params.width / params.height;
        }
        return 1;
      };

      /**
       * @param {number} value
       * @param {'width' | 'height'} target
       */
      const applySize = (value, target) => {
        if(!state.activeGeometryId || !Number.isFinite(value)) {
          return;
        }
        const params = geometry.getImageParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        const aspect = resolveAspect(params);
        if(params.keepAspect && Number.isFinite(aspect) && aspect > 0) {
          if(target === 'width') {
            params.width = value;
            params.height = value / aspect;
          } else {
            params.height = value;
            params.width = value * aspect;
          }
        } else {
          params[target] = value;
        }
        applyImageInputs(params);
        geometry.updateGeometryMesh(state.activeGeometryId);
      };

      bindRangePair('image-width-range', 'image-width', (value) => applySize(value, 'width'));
      bindRangePair('image-height-range', 'image-height', (value) => applySize(value, 'height'));

      const fileInput = document.getElementById('image-file');
      fileInput?.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if(!file || !state.activeGeometryId) {
          return;
        }
        const geomId = state.activeGeometryId;
        const params = geometry.getImageParams(geomId);
        if(!params) {
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          params.src = dataUrl;
          params.fileName = file.name;
          const img = new Image();
          img.onload = () => {
            const aspect = img.width > 0 && img.height > 0 ? img.width / img.height : 1;
            if(Number.isFinite(aspect) && aspect > 0) {
              params.imageAspect = aspect;
            }
            params.height = params.width / aspect;
            applyImageInputs(params);
            geometry.updateGeometryMesh(geomId);
            emitHistoryCommit();
          };
          img.onerror = () => {
            applyImageInputs(params);
            geometry.updateGeometryMesh(geomId);
            emitHistoryCommit();
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(file);
      });

      keepAspectInput?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getImageParams(state.activeGeometryId);
        if(!params) {
          return;
        }
        const wasKeepAspect = params.keepAspect;
        params.keepAspect = keepAspectInput.checked;
        if(!wasKeepAspect && params.keepAspect) {
          const aspect = resolveAspect(params);
          if(Number.isFinite(aspect) && aspect > 0) {
            params.height = params.width / aspect;
            applyImageInputs(params);
            geometry.updateGeometryMesh(state.activeGeometryId);
          }
        }
        emitHistoryCommit();
      });
    };

    return { applyImageInputs, attachImageHandlers };
  }
}

export const { createEditPanelImage } = WEBVSP_EDIT_PANEL_IMAGE;
