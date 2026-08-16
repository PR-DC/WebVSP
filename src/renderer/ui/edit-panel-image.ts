/**
 * @file WebVSP edit panel image module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { ImageGeometryData } from '../types.js';
import { emitHistoryCommit } from '../history.js';
import { bindNumberInputCommit } from '../helpers.js';

export const createEditPanelImage = (state: AppState, geometry: Geometry) => {
  const applyImageInputs = (params: ImageGeometryData) => {
    const fileName = document.getElementById('image-file-name');
    if(fileName) {
      fileName.textContent = params.fileName ?? '-';
    }
    const keepAspectInput = document.getElementById('image-keep-aspect') as HTMLInputElement | null;
    const widthInput = document.getElementById('image-width') as HTMLInputElement | null;
    const widthRange = document.getElementById('image-width-range') as HTMLInputElement | null;
    const heightInput = document.getElementById('image-height') as HTMLInputElement | null;
    const heightRange = document.getElementById('image-height-range') as HTMLInputElement | null;
    if(keepAspectInput) {
      keepAspectInput.checked = params.keepAspect;
    }
    if(widthInput) {
      widthInput.value = params.width.toString();
    }
    if(widthRange) {
      widthRange.value = params.width.toString();
    }
    if(heightInput) {
      heightInput.value = params.height.toString();
    }
    if(heightRange) {
      heightRange.value = params.height.toString();
    }
  };

  const attachImageHandlers = () => {
    const widthInput = document.getElementById('image-width') as HTMLInputElement | null;
    const widthRange = document.getElementById('image-width-range') as HTMLInputElement | null;
    const heightInput = document.getElementById('image-height') as HTMLInputElement | null;
    const heightRange = document.getElementById('image-height-range') as HTMLInputElement | null;
    const keepAspectInput = document.getElementById('image-keep-aspect') as HTMLInputElement | null;

    const resolveAspect = (params: ImageGeometryData) => {
      const stored = params.imageAspect;
      if(typeof stored === 'number' && Number.isFinite(stored) && stored > 0) {
        return stored;
      }
      if(params.height > 0) {
        return params.width / params.height;
      }
      return 1;
    };

    const applySize = (value: number, target: 'width' | 'height') => {
      if(!state.activeGeometryId || !Number.isFinite(value)) {
        return;
      }
      const params = geometry.getImageParams(state.activeGeometryId);
      if(!params) {
        return;
      }
      const nextValue = Math.max(0.1, value);
      const aspect = resolveAspect(params);
      if(params.keepAspect && Number.isFinite(aspect) && aspect > 0) {
        if(target === 'width') {
          params.width = nextValue;
          params.height = Math.max(0.1, nextValue / aspect);
        } else {
          params.height = nextValue;
          params.width = Math.max(0.1, nextValue * aspect);
        }
      } else {
        params[target] = nextValue;
      }
      applyImageInputs(params);
      geometry.updateGeometryMesh(state.activeGeometryId);
    };

    widthRange?.addEventListener('input', () => {
      applySize(Number.parseFloat(widthRange.value), 'width');
    });
    bindNumberInputCommit(widthInput, (value) => {
      applySize(value, 'width');
    });
    heightRange?.addEventListener('input', () => {
      applySize(Number.parseFloat(heightRange.value), 'height');
    });
    bindNumberInputCommit(heightInput, (value) => {
      applySize(value, 'height');
    });

    const fileInput = document.getElementById('image-file') as HTMLInputElement | null;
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
          const base = Math.max(10, params.width, params.height);
          params.width = base;
          params.height = aspect > 0 ? base / aspect : base;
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
          const base = Math.max(0.1, params.width);
          params.width = base;
          params.height = Math.max(0.1, base / aspect);
          applyImageInputs(params);
          geometry.updateGeometryMesh(state.activeGeometryId);
        }
      }
      emitHistoryCommit();
    });
  };

  return { applyImageInputs, attachImageHandlers };
};
