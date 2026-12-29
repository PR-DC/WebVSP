/**
 * @file WebVSP edit panel prop more module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

/** @typedef {import('../state.js').AppState} AppState */

/** @typedef {import('../geometry/geometry.js').Geometry} Geometry */

/** @typedef {import('../types.js').PropMoreParams} PropMoreParams */
import { bindRangePair, setRangePairValue } from '../helpers.js';

/**
 * Binds additional propeller parameters to the active design.
 */
class WEBVSP_EDIT_PANEL_PROP_MORE {

  /**
   * Connects the additional propeller controls to the current blade design.
   * @param {AppState} state
   * @param {Geometry} geometry
   * @returns {object}
   */
  static createEditPanelPropMore(state, geometry) {

    /**
     * @param {string | null} geomId
     */
    const applyPropMoreInputs = (geomId) => {
      if(!geomId) {
        return;
      }
      const more = geometry.getPropMoreParams(geomId);
      if(!more) {
        return;
      }

      setRangePairValue('prop-fold-angle-range', 'prop-fold-angle', more.foldAngle);
      setRangePairValue('prop-fold-radial-range', 'prop-fold-radial', more.radFoldAxis);
      setRangePairValue('prop-fold-axial-range', 'prop-fold-axial', more.axialFoldAxis);
      setRangePairValue('prop-fold-offset-range', 'prop-fold-offset', more.offsetFoldAxis);
      setRangePairValue('prop-fold-azimuth-range', 'prop-fold-azimuth', more.azimuthFoldDir);
      setRangePairValue('prop-fold-elevation-range', 'prop-fold-elevation', more.elevationFoldDir);
    };

    const attachPropMoreHandlers = () => {
      const getMore = () => {
        if(!state.activeGeometryId) {
          return null;
        }
        const more = geometry.getPropMoreParams(state.activeGeometryId);
        if(!more) {
          return null;
        }
        return { more, geomId: state.activeGeometryId };
      };

      /**
       * @param {(more: PropMoreParams) => void} updater
       */
      const updateMore = (updater) => {
        const data = getMore();
        if(!data) {
          return;
        }
        updater(data.more);
        applyPropMoreInputs(data.geomId);
        geometry.updateGeometryMesh(data.geomId);
      };

      bindRangePair('prop-fold-angle-range', 'prop-fold-angle', (value) => {
        updateMore((more) => {
          more.foldAngle = value;
        });
      });

      bindRangePair('prop-fold-radial-range', 'prop-fold-radial', (value) => {
        updateMore((more) => {
          more.radFoldAxis = value;
        });
      });
      bindRangePair('prop-fold-axial-range', 'prop-fold-axial', (value) => {
        updateMore((more) => {
          more.axialFoldAxis = value;
        });
      });
      bindRangePair('prop-fold-offset-range', 'prop-fold-offset', (value) => {
        updateMore((more) => {
          more.offsetFoldAxis = value;
        });
      });
      bindRangePair('prop-fold-azimuth-range', 'prop-fold-azimuth', (value) => {
        updateMore((more) => {
          more.azimuthFoldDir = value;
        });
      });
      bindRangePair('prop-fold-elevation-range', 'prop-fold-elevation', (value) => {
        updateMore((more) => {
          more.elevationFoldDir = value;
        });
      });
    };

    return { applyPropMoreInputs, attachPropMoreHandlers };
  }
}

export const { createEditPanelPropMore } = WEBVSP_EDIT_PANEL_PROP_MORE;
