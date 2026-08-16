/**
 * @file WebVSP edit panel xform module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { SymmetryParams, XFormParams } from '../types.js';
import { bindRangePair, formatMassValue, getSymmetryCopies, setRangePairValue } from '../helpers.js';

export const createEditPanelXform = (state: AppState, geometry: Geometry) => {
  const updateMassOutputs = (mass: number, volume: number, area: number) => {
    const massOutput = document.getElementById('mass-output') as HTMLInputElement | null;
    const volumeOutput = document.getElementById('mass-volume') as HTMLInputElement | null;
    const areaOutput = document.getElementById('mass-area-output') as HTMLInputElement | null;
    if(massOutput) {
      massOutput.value = formatMassValue(mass);
    }
    if(volumeOutput) {
      volumeOutput.value = formatMassValue(volume);
    }
    if(areaOutput) {
      areaOutput.value = formatMassValue(area);
    }
  };

  const snapshotXform = (params: XFormParams): XFormParams => ({
    ...params,
    symmetry: { ...params.symmetry }
  });

  const resolveScale = (value: number) => (Number.isFinite(value) && value > 0 ? value : 1);

  const updateMassPropsForXform = (id: string, prevXform: XFormParams, nextXform: XFormParams) => {
    const entry = geometry.getGeometryEntry(id);
    if(entry?.type === 'image') {
      return;
    }
    const massProps = geometry.getMassProps(id);
    if(!massProps) {
      return;
    }
    const area = Number.isFinite(massProps.area) ? massProps.area : 0;
    const volume = Number.isFinite(massProps.volume) ? massProps.volume : 0;
    const prevScale = resolveScale(prevXform.scale);
    const nextScale = resolveScale(nextXform.scale);
    const prevCopies = getSymmetryCopies(prevXform.symmetry);
    const nextCopies = getSymmetryCopies(nextXform.symmetry);
    const baseArea = prevScale > 0 && prevCopies > 0 ? area / (prevScale * prevScale * prevCopies) : 0;
    const baseVolume = prevScale > 0 && prevCopies > 0 ? volume / (prevScale * prevScale * prevScale * prevCopies) : 0;
    const pointMass = Number.isFinite(massProps.pointMass) ? Math.max(0, massProps.pointMass) : 0;
    massProps.area = baseArea * nextScale * nextScale * nextCopies;
    massProps.volume = baseVolume * nextScale * nextScale * nextScale * nextCopies;
    massProps.pointMass = pointMass;
    const baseMass = massProps.shell ? massProps.area * massProps.massArea : massProps.volume * massProps.density;
    massProps.mass = baseMass + pointMass;
    if(state.activeGeometryId === id) {
      updateMassOutputs(massProps.mass, massProps.volume, massProps.area);
    }
  };

  const setAxialCountEnabled = (enabled: boolean) => {
    const range = document.getElementById('sym-axial-n-range') as HTMLInputElement | null;
    const input = document.getElementById('sym-axial-n') as HTMLInputElement | null;
    if(range) {
      range.disabled = !enabled;
    }
    if(input) {
      input.disabled = !enabled;
    }
  };

  const applyXformToInputs = (params: XFormParams) => {
    setRangePairValue('xform-xloc-range', 'xform-xloc', params.xLoc);
    setRangePairValue('xform-yloc-range', 'xform-yloc', params.yLoc);
    setRangePairValue('xform-zloc-range', 'xform-zloc', params.zLoc);
    setRangePairValue('xform-xrot-range', 'xform-xrot', params.xRot);
    setRangePairValue('xform-yrot-range', 'xform-yrot', params.yRot);
    setRangePairValue('xform-zrot-range', 'xform-zrot', params.zRot);
    setRangePairValue('xform-rot-origin-range', 'xform-rot-origin', params.rotOriginX);
    setRangePairValue('xform-scale-range', 'xform-scale', params.scale);

    const xy = document.getElementById('sym-xy') as HTMLInputElement | null;
    const xz = document.getElementById('sym-xz') as HTMLInputElement | null;
    const yz = document.getElementById('sym-yz') as HTMLInputElement | null;
    if(xy) {
      xy.checked = params.symmetry.planarXY;
    }
    if(xz) {
      xz.checked = params.symmetry.planarXZ;
    }
    if(yz) {
      yz.checked = params.symmetry.planarYZ;
    }

    const axialRadios = Array.from(document.querySelectorAll<HTMLInputElement>("input[name='sym-axial-axis']"));
    axialRadios.forEach((radio) => {
      radio.checked = radio.value === params.symmetry.axialAxis;
    });
    setRangePairValue('sym-axial-n-range', 'sym-axial-n', params.symmetry.axialCount);
    setAxialCountEnabled(params.symmetry.axialAxis !== 'none');
  };

  const attachXformHandlers = () => {
    const sliderFields: Array<{
      key: keyof XFormParams;
      rangeId: string;
      inputId: string;
    }> = [
      { key: 'xLoc', rangeId: 'xform-xloc-range', inputId: 'xform-xloc' },
      { key: 'yLoc', rangeId: 'xform-yloc-range', inputId: 'xform-yloc' },
      { key: 'zLoc', rangeId: 'xform-zloc-range', inputId: 'xform-zloc' },
      { key: 'xRot', rangeId: 'xform-xrot-range', inputId: 'xform-xrot' },
      { key: 'yRot', rangeId: 'xform-yrot-range', inputId: 'xform-yrot' },
      { key: 'zRot', rangeId: 'xform-zrot-range', inputId: 'xform-zrot' },
      { key: 'rotOriginX', rangeId: 'xform-rot-origin-range', inputId: 'xform-rot-origin' },
      { key: 'scale', rangeId: 'xform-scale-range', inputId: 'xform-scale' }
    ];

    sliderFields.forEach(({ key, rangeId, inputId }) => {
      bindRangePair(rangeId, inputId, (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getXform(state.activeGeometryId);
        if(!params) {
          return;
        }
        const prevXform = snapshotXform(params);
        params[key] = value as never;
        applyXformToInputs(params);
        geometry.applyXformToRender(state.activeGeometryId);
        updateMassPropsForXform(state.activeGeometryId, prevXform, params);
      });
    });

    const axialRadios = Array.from(document.querySelectorAll<HTMLInputElement>("input[name='sym-axial-axis']"));
    axialRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if(!radio.checked || !state.activeGeometryId) {
          return;
        }
        const params = geometry.getXform(state.activeGeometryId);
        if(!params) {
          return;
        }
        const prevXform = snapshotXform(params);
        params.symmetry.axialAxis = radio.value as SymmetryParams['axialAxis'];
        setAxialCountEnabled(params.symmetry.axialAxis !== 'none');
        applyXformToInputs(params);
        geometry.applyXformToRender(state.activeGeometryId);
        updateMassPropsForXform(state.activeGeometryId, prevXform, params);
      });
    });

    bindRangePair(
      'sym-axial-n-range',
      'sym-axial-n',
      (value) => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getXform(state.activeGeometryId);
        if(!params) {
          return;
        }
        const prevXform = snapshotXform(params);
        params.symmetry.axialCount = value;
        geometry.applyXformToRender(state.activeGeometryId);
        updateMassPropsForXform(state.activeGeometryId, prevXform, params);
      },
      { isInt: true, clamp: (value) => Math.max(2, value) }
    );

    const symChecks: Array<{ id: string; key: 'planarXY' | 'planarXZ' | 'planarYZ' }> = [
      { id: 'sym-xy', key: 'planarXY' },
      { id: 'sym-xz', key: 'planarXZ' },
      { id: 'sym-yz', key: 'planarYZ' }
    ];
    symChecks.forEach(({ id, key }) => {
      const input = document.getElementById(id) as HTMLInputElement | null;
      input?.addEventListener('change', () => {
        if(!state.activeGeometryId) {
          return;
        }
        const params = geometry.getXform(state.activeGeometryId);
        if(!params) {
          return;
        }
        const prevXform = snapshotXform(params);
        params.symmetry[key] = input.checked;
        geometry.applyXformToRender(state.activeGeometryId);
        updateMassPropsForXform(state.activeGeometryId, prevXform, params);
      });
    });
  };

  const ensureXform = (id: string) => {
    return geometry.ensureXform(id);
  };

  return {
    applyXformToInputs,
    attachXformHandlers,
    ensureXform
  };
};
