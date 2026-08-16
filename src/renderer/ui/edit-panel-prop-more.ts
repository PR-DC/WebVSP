/**
 * @file WebVSP edit panel prop more module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { PropMoreParams } from '../types.js';
import { bindRangePair, setRangePairValue } from '../helpers.js';

export const createEditPanelPropMore = (state: AppState, geometry: Geometry) => {
  const applyPropMoreInputs = (geomId: string | null) => {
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

    const updateMore = (updater: (more: PropMoreParams) => void) => {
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
};
