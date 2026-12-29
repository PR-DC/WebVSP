/**
 * @file WebVSP edit panel xform module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').SymmetryParams} SymmetryParams */

/** @typedef {import('../types.js').XFormParams} XFormParams */
import { bindRangePair, formatMassValue, getSymmetryCopies, setRangePairValue } from '../helpers.js';

/**
 * Edits the placement, rotation and symmetry of the selected geometry.
 */
class WEBVSP_EDIT_PANEL_XFORM {

  /**
   * Binds the transform controls to the selected component.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {object}
   */
  static createEditPanelXform(state, geometry) {

    /**
     * @param {number} mass
     * @param {number} volume
     * @param {number} area
     */
    const updateMassOutputs = (mass, volume, area) => {
      const massOutput = document.getElementById('mass-output');
      const volumeOutput = document.getElementById('mass-volume');
      const areaOutput = document.getElementById('mass-area-output');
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

    /**
     * @param {XFormParams} params
     * @returns {XFormParams}
     */
    const snapshotXform = (params) => ({
      ...params,
      symmetry: { ...params.symmetry }
    });

    /**
     * @param {number} value
     */
    const resolveScale = (value) => (Number.isFinite(value) && value > 0 ? value : 1);

    /**
     * @param {string} id
     * @param {XFormParams} prevXform
     * @param {XFormParams} nextXform
     */
    const updateMassPropsForXform = (id, prevXform, nextXform) => {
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

    /**
     * @param {boolean} enabled
     */
    const setAxialCountEnabled = (enabled) => {
      const range = document.getElementById('sym-axial-n-range');
      const input = document.getElementById('sym-axial-n');
      if(range) {
        range.disabled = !enabled;
      }
      if(input) {
        input.disabled = !enabled;
      }
    };

    /**
     * @param {XFormParams} params
     */
    const applyXformToInputs = (params) => {
      setRangePairValue('xform-xloc-range', 'xform-xloc', params.xLoc);
      setRangePairValue('xform-yloc-range', 'xform-yloc', params.yLoc);
      setRangePairValue('xform-zloc-range', 'xform-zloc', params.zLoc);
      setRangePairValue('xform-xrot-range', 'xform-xrot', params.xRot);
      setRangePairValue('xform-yrot-range', 'xform-yrot', params.yRot);
      setRangePairValue('xform-zrot-range', 'xform-zrot', params.zRot);
      setRangePairValue('xform-rot-origin-range', 'xform-rot-origin', params.rotOriginX);
      setRangePairValue('xform-scale-range', 'xform-scale', params.scale);

      const xy = document.getElementById('sym-xy');
      const xz = document.getElementById('sym-xz');
      const yz = document.getElementById('sym-yz');
      if(xy) {
        xy.checked = params.symmetry.planarXY;
      }
      if(xz) {
        xz.checked = params.symmetry.planarXZ;
      }
      if(yz) {
        yz.checked = params.symmetry.planarYZ;
      }

      const axialRadios = Array.from(document.querySelectorAll("input[name='sym-axial-axis']"));
      axialRadios.forEach((radio) => {
        radio.checked = radio.value === params.symmetry.axialAxis;
      });
      setRangePairValue('sym-axial-n-range', 'sym-axial-n', params.symmetry.axialCount);
      setAxialCountEnabled(params.symmetry.axialAxis !== 'none');
    };

    const attachXformHandlers = () => {

      /**
       * @type {Array<{ key: keyof XFormParams; rangeId: string; inputId: string; }>}
       */
      const sliderFields = [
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
          params[key] = value;
          applyXformToInputs(params);
          geometry.applyXformToRender(state.activeGeometryId);
          updateMassPropsForXform(state.activeGeometryId, prevXform, params);
        });
      });

      const axialRadios = Array.from(document.querySelectorAll("input[name='sym-axial-axis']"));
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
          params.symmetry.axialAxis = radio.value;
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

      /**
       * @type {Array<{ id: string; key: 'planarXY' | 'planarXZ' | 'planarYZ' }>}
       */
      const symChecks = [
        { id: 'sym-xy', key: 'planarXY' },
        { id: 'sym-xz', key: 'planarXZ' },
        { id: 'sym-yz', key: 'planarYZ' }
      ];
      symChecks.forEach(({ id, key }) => {
        const input = document.getElementById(id);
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

    /**
     * @param {string} id
     */
    const ensureXform = (id) => {
      return geometry.ensureXform(id);
    };

    return {
      applyXformToInputs,
      attachXformHandlers,
      ensureXform
    };
  }
}

export const { createEditPanelXform } = WEBVSP_EDIT_PANEL_XFORM;
