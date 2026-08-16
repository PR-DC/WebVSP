/**
 * @file WebVSP edit panel prop module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { PropDesignParams } from '../types.js';
import { bindRangePair, setOutputValue, setRangePairValue } from '../helpers.js';
import { computePropMetrics, syncBetaFeather } from '../geometry/prop-metrics.js';

type MoreSync = (geomId: string | null) => void;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const createEditPanelProp = (state: AppState, geometry: Geometry) => {
  let syncMore: MoreSync | null = null;

  const setMoreSync = (sync: MoreSync) => {
    syncMore = sync;
  };

  const formatOutput = (value: number, decimals: number) => (Number.isFinite(value) ? value.toFixed(decimals) : '-');

  const applyPropInputs = (geomId: string | null) => {
    if(!geomId) {
      return;
    }
    const design = geometry.getPropDesignParams(geomId);
    const curves = geometry.getPropCurves(geomId);
    const sections = geometry.getPropSectionState(geomId);
    if(!design || !curves || !sections) {
      return;
    }
    if(!state.wasmApi) {
      throw new Error('WASM API not initialized');
    }
    const wasmApi = state.wasmApi;

    const metrics = computePropMetrics(design, curves, sections, wasmApi);
    if(design.afLimit !== metrics.r0) {
      design.afLimit = metrics.r0;
    }
    syncBetaFeather(design, curves, metrics.rFirst, wasmApi);

    const modeSelect = document.getElementById('prop-mode') as HTMLSelectElement | null;
    if(modeSelect) {
      modeSelect.value = design.propMode;
    }

    setRangePairValue('prop-diameter-range', 'prop-diameter', design.diameter, {
      emptyWhenNotFinite: true
    });
    setRangePairValue('prop-num-blades-range', 'prop-num-blades', design.numBlades, {
      emptyWhenNotFinite: true
    });

    const cylindricalToggle = document.getElementById('prop-cylindrical') as HTMLInputElement | null;
    if(cylindricalToggle) {
      cylindricalToggle.checked = design.cylindricalSections;
    }

    const reverseToggle = document.getElementById('prop-reverse') as HTMLInputElement | null;
    if(reverseToggle) {
      reverseToggle.checked = design.reverse;
    }

    setRangePairValue('prop-rotate-range', 'prop-rotate', design.rotate, {
      emptyWhenNotFinite: true
    });

    const useBetaToggle = document.getElementById('prop-use-beta34') as HTMLInputElement | null;
    if(useBetaToggle) {
      useBetaToggle.checked = design.useBeta34;
    }

    setRangePairValue('prop-beta34-range', 'prop-beta34', design.beta34, {
      emptyWhenNotFinite: true
    });
    setRangePairValue('prop-feather-range', 'prop-feather', design.feather, {
      emptyWhenNotFinite: true
    });

    const betaRange = document.getElementById('prop-beta34-range') as HTMLInputElement | null;
    const betaInput = document.getElementById('prop-beta34') as HTMLInputElement | null;
    const featherRange = document.getElementById('prop-feather-range') as HTMLInputElement | null;
    const featherInput = document.getElementById('prop-feather') as HTMLInputElement | null;
    if(betaRange) {
      betaRange.disabled = !design.useBeta34;
    }
    if(betaInput) {
      betaInput.disabled = !design.useBeta34;
    }
    if(featherRange) {
      featherRange.disabled = design.useBeta34;
    }
    if(featherInput) {
      featherInput.disabled = design.useBeta34;
    }

    setRangePairValue('prop-precone-range', 'prop-precone', design.precone, {
      emptyWhenNotFinite: true
    });
    setRangePairValue('prop-construct-range', 'prop-construct', design.construct, {
      emptyWhenNotFinite: true
    });
    setRangePairValue('prop-feather-axis-range', 'prop-feather-axis', design.featherAxis, {
      emptyWhenNotFinite: true
    });
    setRangePairValue('prop-feather-offset-range', 'prop-feather-offset', design.featherOffset, {
      emptyWhenNotFinite: true
    });

    const afRange = document.getElementById('prop-af-limit-range') as HTMLInputElement | null;
    const afInput = document.getElementById('prop-af-limit') as HTMLInputElement | null;
    if(afRange) {
      afRange.min = metrics.rFirst.toString();
      afRange.value = metrics.r0.toString();
    }
    if(afInput) {
      afInput.min = metrics.rFirst.toString();
      afInput.value = metrics.r0.toString();
    }

    setOutputValue('prop-af-output', formatOutput(metrics.activityFactor, 2));
    setOutputValue('prop-cli-output', formatOutput(metrics.cli, 2));
    setOutputValue('prop-chord-output', formatOutput(metrics.chord, 4));
    setOutputValue('prop-tchord-output', formatOutput(metrics.tChord, 4));
    setOutputValue('prop-pchord-output', formatOutput(metrics.pChord, 4));
    setOutputValue('prop-solidity-output', formatOutput(metrics.solidity, 4));
    setOutputValue('prop-tsolidity-output', formatOutput(metrics.tSolidity, 4));
    setOutputValue('prop-psolidity-output', formatOutput(metrics.pSolidity, 4));
  };

  const attachPropHandlers = () => {
    const updateDesign = (updater: (design: PropDesignParams) => void, options?: { syncMore?: boolean }) => {
      if(!state.activeGeometryId) {
        return;
      }
      const geomId = state.activeGeometryId;
      const design = geometry.getPropDesignParams(geomId);
      if(!design) {
        return;
      }
      const prevBlades = design.numBlades;
      const prevReverse = design.reverse;
      updater(design);
      if(options?.syncMore && syncMore) {
        if(design.numBlades !== prevBlades || design.reverse !== prevReverse) {
          syncMore(geomId);
        }
      }
      applyPropInputs(geomId);
      geometry.updateGeometryMesh(geomId);
    };

    const modeSelect = document.getElementById('prop-mode') as HTMLSelectElement | null;
    modeSelect?.addEventListener('change', () => {
      updateDesign((design) => {
        design.propMode = modeSelect.value as PropDesignParams['propMode'];
      });
    });

    bindRangePair(
      'prop-diameter-range',
      'prop-diameter',
      (value) => {
        updateDesign((design) => {
          design.diameter = value;
        });
      },
      { clamp: (value) => Math.max(0.1, value) }
    );

    bindRangePair(
      'prop-num-blades-range',
      'prop-num-blades',
      (value) => {
        updateDesign(
          (design) => {
            design.numBlades = value;
          },
          { syncMore: true }
        );
      },
      { isInt: true, clamp: (value) => Math.max(1, value) }
    );

    const cylindricalToggle = document.getElementById('prop-cylindrical') as HTMLInputElement | null;
    cylindricalToggle?.addEventListener('change', () => {
      updateDesign((design) => {
        design.cylindricalSections = cylindricalToggle.checked;
      });
    });

    const reverseToggle = document.getElementById('prop-reverse') as HTMLInputElement | null;
    reverseToggle?.addEventListener('change', () => {
      updateDesign(
        (design) => {
          design.reverse = reverseToggle.checked;
        },
        { syncMore: true }
      );
    });

    bindRangePair('prop-rotate-range', 'prop-rotate', (value) => {
      updateDesign((design) => {
        design.rotate = value;
      });
    });

    const useBetaToggle = document.getElementById('prop-use-beta34') as HTMLInputElement | null;
    useBetaToggle?.addEventListener('change', () => {
      updateDesign((design) => {
        design.useBeta34 = useBetaToggle.checked;
      });
    });

    bindRangePair('prop-beta34-range', 'prop-beta34', (value) => {
      updateDesign((design) => {
        design.beta34 = value;
      });
    });

    bindRangePair('prop-feather-range', 'prop-feather', (value) => {
      updateDesign((design) => {
        design.feather = value;
      });
    });

    bindRangePair('prop-precone-range', 'prop-precone', (value) => {
      updateDesign((design) => {
        design.precone = value;
      });
    });

    bindRangePair('prop-construct-range', 'prop-construct', (value) => {
      updateDesign((design) => {
        design.construct = value;
      });
    });

    bindRangePair('prop-feather-axis-range', 'prop-feather-axis', (value) => {
      updateDesign((design) => {
        design.featherAxis = value;
      });
    });

    bindRangePair('prop-feather-offset-range', 'prop-feather-offset', (value) => {
      updateDesign((design) => {
        design.featherOffset = value;
      });
    });

    bindRangePair(
      'prop-af-limit-range',
      'prop-af-limit',
      (value) => {
        updateDesign((design) => {
          design.afLimit = value;
        });
      },
      { clamp: (value) => clamp(value, 0, 1) }
    );
  };

  return { applyPropInputs, attachPropHandlers, setMoreSync };
};
