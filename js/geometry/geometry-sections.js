/**
 * @file WebVSP geometry sections module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import * as THREE from 'three';

/** @typedef {import('../types.js').WingSection} WingSection */

/** @typedef {import('../types.js').WingSectionState} WingSectionState */

/** @typedef {import('../types.js').WvspGeometryData} WvspGeometryData */

/** @typedef {import('../types.js').WingParams} WingParams */
import { getActiveItem } from '../helpers.js';
import { getXSecGeometryDefinitions } from './geometry-registry.js';

/**
 * Synchronizes planform dimensions and tracks section identifiers.
 */
class WEBVSP_GEOMETRY_SECTIONS {

  /**
   * Returns the active section.
   * @param {WingSectionState} state
   * @returns {WingSection}
   */
  static getActiveSection(state) {
    return getActiveItem(state);
  }

  /**
   * Updates the section outputs.
   * @param {WingSection} section
   * @param {(id: string, value: string) => void} setOutput
   * @returns {void}
   */
  static updateSectionOutputs(section, setOutput) {
    const area = 0.5 * (section.rootChord + section.tipChord) * section.span;
    const taper = section.rootChord !== 0 ? section.tipChord / section.rootChord : 0;
    const aveChord = section.span !== 0 ? area / section.span : 0;
    const ar = area !== 0 ? (section.span * section.span) / area : 0;
    const projSpan = section.span * Math.cos(THREE.MathUtils.degToRad(section.dihedral));
    setOutput('sect-area', area.toFixed(3));
    setOutput('sect-taper', taper.toFixed(3));
    setOutput('sect-avec', aveChord.toFixed(3));
    setOutput('sect-ar', ar.toFixed(3));
    setOutput('sect-proj-span', projSpan.toFixed(3));
  }

  /**
   * Applies the plan to sections.
   * @param {WingParams} params
   * @param {WingSectionState} state
   * @param {Pick<WingParams, 'span' | 'rootChord' | 'tipChord' | 'sweep' | 'dihedral' | 'twist' | 'twistLoc'>} prev
   * @returns {void}
   */
  static applyPlanToSections(
    params,
    state,
    prev
  ) {
    if(state.sections.length === 0) {
      return;
    }

    const oldTotalSpan = state.sections.reduce((sum, section) => sum + section.span, 0);
    const spanScale = oldTotalSpan !== 0 ? params.span / oldTotalSpan : 1;
    state.sections.forEach((section) => {
      section.span *= spanScale;
    });

    const newTotalSpan = state.sections.reduce((sum, section) => sum + section.span, 0);
    if(state.sections.length > 0 && newTotalSpan !== params.span) {
      const last = state.sections[state.sections.length - 1];
      last.span += params.span - newTotalSpan;
    }

    const oldRoot = state.sections[0].rootChord;
    const oldTip = state.sections[state.sections.length - 1].tipChord;
    const rootScale = oldRoot !== 0 ? params.rootChord / oldRoot : 1;
    const tipScale = oldTip !== 0 ? params.tipChord / oldTip : rootScale;

    let cursor = 0;
    state.sections.forEach((section) => {
      const rootFrac = params.span !== 0 ? cursor / params.span : 0;
      const tipFrac = params.span !== 0 ? (cursor + section.span) / params.span : 1;
      const scaleRoot = rootScale + (tipScale - rootScale) * rootFrac;
      const scaleTip = rootScale + (tipScale - rootScale) * tipFrac;
      section.rootChord *= scaleRoot;
      section.tipChord *= scaleTip;
      cursor += section.span;
    });

    state.sections[0].rootChord = params.rootChord;
    state.sections[state.sections.length - 1].tipChord = params.tipChord;

    const sweepDelta = params.sweep - prev.sweep;
    const dihedralDelta = params.dihedral - prev.dihedral;
    const twistDelta = params.twist - prev.twist;
    state.sections.forEach((section) => {
      section.sweep += sweepDelta;
      section.dihedral += dihedralDelta;
      section.twist += twistDelta;
      section.twistLoc = params.twistLoc;
    });

    for(let i = 1; i < state.sections.length; i += 1) {
      state.sections[i].rootChord = state.sections[i - 1].tipChord;
    }
  }

  /**
   * Tracks the highest numeric suffix matching the section ID pattern.
   * @param {number} current
   * @param {string} id
   * @param {RegExp} pattern
   * @returns {number}
   */
  static updateMaxId(current, id, pattern) {
    const match = pattern.exec(id);
    if(!match) {
      return current;
    }
    const value = Number.parseInt(match[1], 10);
    if(Number.isNaN(value)) {
      return current;
    }
    return Math.max(current, value);
  }

  /**
   * Returns the max section ID.
   * @param {Record<string, WvspGeometryData>} geometries
   * @returns {number}
   */
  static getMaxSectionId(geometries) {
    let maxId = 0;
    Object.values(geometries).forEach((geometry) => {
      geometry.wing?.sections?.sections.forEach((section) => {
        maxId = updateMaxId(maxId, section.id, /^sect-(\d+)$/);
      });
    });
    return maxId;
  }

  /**
   * Returns the max cross section ID.
   * @param {Record<string, WvspGeometryData>} geometries
   * @returns {number}
   */
  static getMaxXSecId(geometries) {
    let maxId = 0;
    const xsecDefinitions = getXSecGeometryDefinitions();
    Object.values(geometries).forEach((geometry) => {
      xsecDefinitions.forEach((definition) => {
        const xsecKey = definition.xsecKey;
        if(!xsecKey) {
          return;
        }
        const xsecEntry = (geometry)[xsecKey];
        xsecEntry?.xsecs?.sections.forEach((section) => {
          maxId = updateMaxId(maxId, section.id, /^xsec-(\d+)$/);
        });
      });
    });
    return maxId;
  }

  /**
   * Returns the max propeller section ID.
   * @param {Record<string, WvspGeometryData>} geometries
   * @returns {number}
   */
  static getMaxPropSectionId(geometries) {
    let maxId = 0;
    Object.values(geometries).forEach((geometry) => {
      geometry.prop?.sections?.sections.forEach((section) => {
        maxId = updateMaxId(maxId, section.id, /^psec-(\d+)$/);
      });
    });
    return maxId;
  }
}

const { updateMaxId } = WEBVSP_GEOMETRY_SECTIONS;

export const {
  getActiveSection,
  updateSectionOutputs,
  applyPlanToSections,
  getMaxSectionId,
  getMaxXSecId,
  getMaxPropSectionId
} = WEBVSP_GEOMETRY_SECTIONS;
