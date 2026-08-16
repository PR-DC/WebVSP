/**
 * @file WebVSP edit panel sections module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import type { AppState } from '../state.js';
import type { Geometry } from '../geometry/geometry.js';
import type { createScene } from '../scene/scene.js';
import type { AirfoilsState, WingSection, WingSectionNumericKey, WingSectionState, WingParams } from '../types.js';
import { emitHistoryCommit } from '../history.js';
import { allocateSectionId } from '../geometry/geometry-defaults.js';
import { getActiveSection } from '../geometry/geometry-sections.js';
import { bindRangePair, clampIndexForState, setRangePairValue } from '../helpers.js';
import { updateActiveSectionHighlight } from './edit-panel-section-helpers.js';
import { updateActiveWingMesh } from './edit-panel-wing-helpers.js';

type Scene = ReturnType<typeof createScene>;

type PlanUi = {
  applySectionOutputs: (section: WingSectionState['sections'][number]) => void;
  updatePlanOutputsForActiveWing: () => void;
  applyParamsToInputs: (params: WingParams) => void;
};

type AirfoilUi = {
  applyAirfoilsInputs: (state: AirfoilsState) => void;
};

export const createEditPanelSections = (
  state: AppState,
  geometry: Geometry,
  scene: Scene,
  planUi: PlanUi,
  airfoilUi: AirfoilUi
) => {
  const isSectionsTabActive = () =>
    document.body.dataset.activeEditorTab === 'sect' && document.body.dataset.editorOpen !== 'false';

  const updateSectionBoxHighlight = (enabled: boolean) => {
    updateActiveSectionHighlight(
      state,
      (geomId) => geometry.getWingSectionState(geomId),
      (geomId, activeIndex, active) => scene.setSectionBoxHighlight(geomId, activeIndex, active),
      enabled
    );
  };

  const applySectionInputs = (sectionState: WingSectionState) => {
    const section = getActiveSection(sectionState);
    const countEl = document.getElementById('sect-count');
    if(countEl) {
      countEl.textContent = sectionState.sections.length.toString();
    }

    const indexRange = document.getElementById('sect-index-range') as HTMLInputElement | null;
    const indexInput = document.getElementById('sect-index') as HTMLInputElement | null;
    if(indexRange) {
      indexRange.max = sectionState.sections.length.toString();
      indexRange.value = (sectionState.activeIndex + 1).toString();
    }
    if(indexInput) {
      indexInput.max = sectionState.sections.length.toString();
      indexInput.value = (sectionState.activeIndex + 1).toString();
    }

    const nameInput = document.getElementById('sect-name') as HTMLInputElement | null;
    if(nameInput) {
      nameInput.value = section.name;
    }

    setRangePairValue('sect-span-range', 'sect-span', section.span);
    setRangePairValue('sect-root-chord-range', 'sect-root-chord', section.rootChord);
    setRangePairValue('sect-tip-chord-range', 'sect-tip-chord', section.tipChord);
    setRangePairValue('sect-sweep-range', 'sect-sweep', section.sweep);
    setRangePairValue('sect-sweep-loc-range', 'sect-sweep-loc', section.sweepLoc);
    setRangePairValue('sect-sec-sweep-loc-range', 'sect-sec-sweep-loc', section.secSweepLoc);
    setRangePairValue('sect-twist-range', 'sect-twist', section.twist);
    setRangePairValue('sect-twist-loc-range', 'sect-twist-loc', section.twistLoc);
    setRangePairValue('sect-dihedral-range', 'sect-dihedral', section.dihedral);

    setRangePairValue('sect-utess-range', 'sect-utess', section.sectUTess);

    planUi.applySectionOutputs(section);
    planUi.updatePlanOutputsForActiveWing();
    if(state.activeGeometryId) {
      const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
      if(plan) {
        const sections = sectionState.sections;
        const first = sections[0] ?? section;
        const last = sections[sections.length - 1] ?? section;
        plan.span = sections.reduce((sum, current) => sum + current.span, 0);
        plan.rootChord = first.rootChord;
        plan.tipChord = last.tipChord;
        plan.sweep = section.sweep;
        plan.dihedral = section.dihedral;
        plan.twist = section.twist;
        plan.twistLoc = section.twistLoc;
        planUi.applyParamsToInputs(plan);
      }
    }

    if(state.activeGeometryId && state.lastSectionIndex !== sectionState.activeIndex) {
      const airfoilState = geometry.getWingAirfoilsState(state.activeGeometryId);
      if(airfoilState) {
        const desiredIndex = Math.min(sectionState.activeIndex + 1, airfoilState.sections.length - 1);
        airfoilState.activeIndex = desiredIndex;
        airfoilUi.applyAirfoilsInputs(airfoilState);
      }
      state.lastSectionIndex = sectionState.activeIndex;
    }
    updateSectionBoxHighlight(isSectionsTabActive());
  };

  const attachSectionHandlers = () => {
    const getActiveSectionState = () => {
      if(!state.activeGeometryId) {
        return null;
      }
      return geometry.getWingSectionState(state.activeGeometryId);
    };

    const updateSectionMesh = () => {
      updateActiveWingMesh(state, geometry);
    };

    const clampIndexValue = (value: number) => {
      return clampIndexForState(getActiveSectionState(), value);
    };

    bindRangePair(
      'sect-index-range',
      'sect-index',
      (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        sectionState.activeIndex = value - 1;
        applySectionInputs(sectionState);
      },
      { isInt: true, clamp: clampIndexValue }
    );

    const sectionNameInput = document.getElementById('sect-name') as HTMLInputElement | null;
    sectionNameInput?.addEventListener('input', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState) {
        return;
      }
      const section = getActiveSection(sectionState);
      section.name = sectionNameInput.value;
    });

    const applySectionField = (key: WingSectionNumericKey, value: number) => {
      const sectionState = getActiveSectionState();
      if(!sectionState) {
        return;
      }
      const section = getActiveSection(sectionState);
      section[key] = value as never;
      if(key === 'rootChord' && sectionState.activeIndex > 0) {
        sectionState.sections[sectionState.activeIndex - 1].tipChord = section.rootChord;
      } else if(key === 'tipChord' && sectionState.activeIndex < sectionState.sections.length - 1) {
        sectionState.sections[sectionState.activeIndex + 1].rootChord = section.tipChord;
      }
      if(state.activeGeometryId && sectionState.sections.length === 1) {
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(plan) {
          plan.span = section.span;
          plan.rootChord = section.rootChord;
          plan.tipChord = section.tipChord;
          plan.sweep = section.sweep;
          plan.dihedral = section.dihedral;
          plan.twist = section.twist;
          plan.twistLoc = section.twistLoc;
          planUi.applyParamsToInputs(plan as never);
        }
      }
      applySectionInputs(sectionState);
      updateSectionMesh();
    };

    const sectionFields: Array<{
      key: WingSectionNumericKey;
      rangeId: string;
      inputId: string;
      isInt?: boolean;
    }> = [
      { key: 'span', rangeId: 'sect-span-range', inputId: 'sect-span' },
      { key: 'rootChord', rangeId: 'sect-root-chord-range', inputId: 'sect-root-chord' },
      { key: 'tipChord', rangeId: 'sect-tip-chord-range', inputId: 'sect-tip-chord' },
      { key: 'sweep', rangeId: 'sect-sweep-range', inputId: 'sect-sweep' },
      { key: 'sweepLoc', rangeId: 'sect-sweep-loc-range', inputId: 'sect-sweep-loc' },
      { key: 'secSweepLoc', rangeId: 'sect-sec-sweep-loc-range', inputId: 'sect-sec-sweep-loc' },
      { key: 'twist', rangeId: 'sect-twist-range', inputId: 'sect-twist' },
      { key: 'twistLoc', rangeId: 'sect-twist-loc-range', inputId: 'sect-twist-loc' },
      { key: 'dihedral', rangeId: 'sect-dihedral-range', inputId: 'sect-dihedral' }
    ];

    sectionFields.forEach(({ key, rangeId, inputId, isInt }) => {
      bindRangePair(
        rangeId,
        inputId,
        (value) => {
          applySectionField(key, value);
        },
        isInt ? { isInt } : undefined
      );
    });

    bindRangePair(
      'sect-utess-range',
      'sect-utess',
      (value) => {
        const sectionState = getActiveSectionState();
        if(!sectionState) {
          return;
        }
        const section = getActiveSection(sectionState);
        section.sectUTess = value;
        applySectionInputs(sectionState);
        updateSectionMesh();
      },
      { isInt: true, clamp: (value) => Math.max(1, value) }
    );

    const splitBtn = document.getElementById('sect-split');
    splitBtn?.addEventListener('click', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState) {
        return;
      }
      const section = getActiveSection(sectionState);
      const sectionInsertIndex = sectionState.activeIndex + 1;
      const midChord = section.rootChord + (section.tipChord - section.rootChord) * 0.5;
      const firstId = allocateSectionId().id;
      const secondId = allocateSectionId().id;
      const first: WingSection = {
        ...section,
        id: firstId,
        name: `${section.name} A`,
        span: section.span * 0.5,
        tipChord: midChord
      };
      const second: WingSection = {
        ...section,
        id: secondId,
        name: `${section.name} B`,
        span: section.span * 0.5,
        rootChord: midChord
      };
      sectionState.sections.splice(sectionState.activeIndex, 1, first, second);
      applySectionInputs(sectionState);
      if(state.activeGeometryId) {
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(plan) {
          planUi.applyParamsToInputs(plan);
        }
      }
      if(state.activeGeometryId) {
        geometry.insertWingAirfoil(state.activeGeometryId, sectionInsertIndex, sectionInsertIndex);
      }
      updateSectionMesh();
      emitHistoryCommit();
    });

    const cutBtn = document.getElementById('sect-cut');
    cutBtn?.addEventListener('click', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState || sectionState.sections.length <= 1) {
        return;
      }
      const removedIndex = sectionState.activeIndex;
      sectionState.sections.splice(sectionState.activeIndex, 1);
      sectionState.activeIndex = Math.max(0, sectionState.activeIndex - 1);
      if(removedIndex > 0 && removedIndex < sectionState.sections.length) {
        sectionState.sections[removedIndex - 1].tipChord = sectionState.sections[removedIndex].rootChord;
      }
      applySectionInputs(sectionState);
      if(state.activeGeometryId) {
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(plan) {
          planUi.applyParamsToInputs(plan);
        }
      }
      if(state.activeGeometryId) {
        geometry.removeWingAirfoil(state.activeGeometryId, removedIndex + 1);
      }
      updateSectionMesh();
      emitHistoryCommit();
    });

    const copyBtn = document.getElementById('sect-copy');
    copyBtn?.addEventListener('click', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState) {
        return;
      }
      const section = getActiveSection(sectionState);
      sectionState.clipboard = { ...section, id: allocateSectionId().id };
    });

    const pasteBtn = document.getElementById('sect-paste');
    pasteBtn?.addEventListener('click', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState || !sectionState.clipboard) {
        return;
      }
      const nextId = allocateSectionId().id;
      sectionState.sections[sectionState.activeIndex] = {
        ...sectionState.clipboard,
        id: nextId,
        name: sectionState.sections[sectionState.activeIndex].name
      };
      applySectionInputs(sectionState);
      if(state.activeGeometryId) {
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(plan) {
          planUi.applyParamsToInputs(plan);
        }
      }
      updateSectionMesh();
      emitHistoryCommit();
    });

    const insertBtn = document.getElementById('sect-insert');
    insertBtn?.addEventListener('click', () => {
      const sectionState = getActiveSectionState();
      if(!sectionState) {
        return;
      }
      const section = getActiveSection(sectionState);
      const sectionInsertIndex = sectionState.activeIndex + 1;
      const nextSection = sectionState.sections[sectionState.activeIndex + 1];
      const nextId = allocateSectionId().id;
      const inserted: WingSection = {
        ...section,
        id: nextId,
        name: `Section ${sectionState.sections.length + 1}`,
        rootChord: section.tipChord,
        tipChord: nextSection ? nextSection.rootChord : section.tipChord
      };
      sectionState.sections.splice(sectionState.activeIndex + 1, 0, inserted);
      sectionState.activeIndex += 1;
      applySectionInputs(sectionState);
      if(state.activeGeometryId) {
        const plan = geometry.getGeometryEntry(state.activeGeometryId)?.wing?.plan;
        if(plan) {
          planUi.applyParamsToInputs(plan);
        }
      }
      if(state.activeGeometryId) {
        geometry.insertWingAirfoil(state.activeGeometryId, sectionInsertIndex, sectionInsertIndex);
      }
      updateSectionMesh();
      emitHistoryCommit();
    });

    document.addEventListener('editor-tab-change', (event) => {
      const tab = (event as CustomEvent<string>).detail;
      updateSectionBoxHighlight(tab === 'sect');
    });

    document.addEventListener('editor-open-change', (event) => {
      const open = (event as CustomEvent<boolean>).detail;
      if(!open) {
        updateSectionBoxHighlight(false);
        return;
      }
      updateSectionBoxHighlight(isSectionsTabActive());
    });
  };

  return { applySectionInputs, attachSectionHandlers };
};
