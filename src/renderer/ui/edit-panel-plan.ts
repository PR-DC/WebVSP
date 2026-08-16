/**
 * @file WebVSP edit panel plan module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { WingParams, WingSectionState } from '../types.js';
import { updateSectionOutputs } from '../geometry/geometry-sections.js';
import { bindRangePair, setOutputValue, setRangePairValue } from '../helpers.js';

const updateDerivedOutputs = (plan: WingParams, sectionState?: WingSectionState | null) => {
  let taper = plan.rootChord !== 0 ? plan.tipChord / plan.rootChord : 0;
  let area = 0.5 * (plan.rootChord + plan.tipChord) * plan.span;

  if(sectionState && sectionState.sections.length > 1) {
    const sections = sectionState.sections;
    const rootChord = sections[0].rootChord;
    const tipChord = sections[sections.length - 1].tipChord;
    taper = rootChord !== 0 ? tipChord / rootChord : 0;
    area = sections.reduce((sum, section) => sum + 0.5 * (section.rootChord + section.tipChord) * section.span, 0);
  }

  setOutputValue('plan-taper', taper.toFixed(3));
  setOutputValue('plan-area', area.toFixed(3));
};

export const createEditPanelPlan = (state: AppState, geometry: Geometry) => {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const updateSectionsFromPlan = (key: keyof WingParams, plan: WingParams) => {
    if(!state.activeGeometryId) {
      return;
    }
    const sectionState = geometry.getWingSectionState(state.activeGeometryId);
    if(!sectionState || sectionState.sections.length === 0) {
      return;
    }

    const sections = sectionState.sections;
    const totalSpan = sections.reduce((sum, section) => sum + section.span, 0);

    if(key === 'span' && totalSpan > 0) {
      const scale = plan.span / totalSpan;
      sections.forEach((section) => {
        section.span *= scale;
      });
      return;
    }

    if(key === 'rootChord' || key === 'tipChord') {
      let cursor = 0;
      sections.forEach((section) => {
        const startT = totalSpan > 0 ? cursor / totalSpan : 0;
        cursor += section.span;
        const endT = totalSpan > 0 ? cursor / totalSpan : 0;
        section.rootChord = lerp(plan.rootChord, plan.tipChord, startT);
        section.tipChord = lerp(plan.rootChord, plan.tipChord, endT);
      });
      return;
    }

    if(key === 'sweep' || key === 'dihedral' || key === 'twist' || key === 'twistLoc') {
      sections.forEach((section) => {
        section[key] = plan[key] as never;
      });
    }
  };

  const applyParamsToInputs = (plan: WingParams) => {
    setRangePairValue('plan-span-range', 'plan-span', plan.span);
    setRangePairValue('plan-root-chord-range', 'plan-root-chord', plan.rootChord);
    setRangePairValue('plan-tip-chord-range', 'plan-tip-chord', plan.tipChord);
    setRangePairValue('plan-sweep-range', 'plan-sweep', plan.sweep);
    setRangePairValue('plan-dihedral-range', 'plan-dihedral', plan.dihedral);
    setRangePairValue('plan-twist-range', 'plan-twist', plan.twist);
    setRangePairValue('plan-twist-loc-range', 'plan-twist-loc', plan.twistLoc);

    const sectionState = state.activeGeometryId ? geometry.getWingSectionState(state.activeGeometryId) : null;
    updateDerivedOutputs(plan, sectionState);
  };

  const updatePlanOutputsForActiveWing = () => {
    if(!state.activeGeometryId) {
      return;
    }
    const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
    if(!plan) {
      return;
    }
    const sectionState = geometry.getWingSectionState(state.activeGeometryId);
    updateDerivedOutputs(plan, sectionState);
  };

  const attachPlanHandlers = () => {
    const sliderFields: Array<{
      key: keyof WingParams;
      rangeId: string;
      inputId: string;
      isInt?: boolean;
    }> = [
      { key: 'span', rangeId: 'plan-span-range', inputId: 'plan-span' },
      { key: 'rootChord', rangeId: 'plan-root-chord-range', inputId: 'plan-root-chord' },
      { key: 'tipChord', rangeId: 'plan-tip-chord-range', inputId: 'plan-tip-chord' },
      { key: 'sweep', rangeId: 'plan-sweep-range', inputId: 'plan-sweep' },
      { key: 'dihedral', rangeId: 'plan-dihedral-range', inputId: 'plan-dihedral' },
      { key: 'twist', rangeId: 'plan-twist-range', inputId: 'plan-twist' },
      { key: 'twistLoc', rangeId: 'plan-twist-loc-range', inputId: 'plan-twist-loc' }
    ];

    sliderFields.forEach(({ key, rangeId, inputId, isInt }) => {
      const applyValue = (value: number) => {
        if(!state.activeGeometryId) {
          return;
        }
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(!plan) {
          return;
        }
        plan[key] = value as never;
        updateSectionsFromPlan(key, plan);
        applyParamsToInputs(plan);
        geometry.updateGeometryMesh(state.activeGeometryId);
      };
      bindRangePair(rangeId, inputId, applyValue, isInt ? { isInt } : undefined);
    });
  };

  const applySectionOutputs = (section: WingSectionState['sections'][number]) => {
    updateSectionOutputs(section, setOutputValue);
  };

  return {
    applyParamsToInputs,
    updatePlanOutputsForActiveWing,
    attachPlanHandlers,
    applySectionOutputs
  };
};
