/**
 * @file Shared wing control-surface editing and project normalization
 * @license LGPL-3.0-or-later
 */

import { clampRange } from '../helpers.js';

/** @typedef {import('../types.js').WingControlSurface} WingControlSurface */

/** @typedef {import('../types.js').WingControlSurfaceState} WingControlSurfaceState */
const SURFACE_KINDS = new Set(['aileron', 'flap', 'elevator', 'rudder', 'spoiler', 'custom']);

/**
 * Owns wing edits for the GUI and renderer automation.
 */
export class WEBVSP_CONTROL_SURFACES {

  /**
   * Live project, including restored geometries.
   * @type {import('../state.js').AppState}
   */
  state;

  /**
   * Rebuilds one wing and its mirrored parts.
   * @type {(id:string) => void}
   */
  rebuild;

  /**
   * Next candidate ID in this application.
   * @type {number}
   */
  nextId = 1;

  /**
   * Editor and history observer.
   * @type {((id:string, data:WingControlSurfaceState, action:string) => void) | null}
   */
  onChange = null;

  /**
   * Connects wing control-surface edits to the project state and mesh rebuild callback.
   * @param {import('../state.js').AppState} state Application state.
   * @param {(id:string) => void} rebuild Injectable mesh update.
   */
  constructor(state, rebuild) {
    this.state = state;
    this.rebuild = rebuild;
  }

  /**
   * Repairs saved control-surface data without changing its stable identifiers.
   * @param {WingControlSurfaceState | null | undefined} incoming Saved state.
   * @returns {WingControlSurfaceState} Independent normalized records.
   */
  static normalize(incoming) {
    const finiteOr = (value, fallback) => Number.isFinite(value) ? value : fallback;
    if(!incoming || !Array.isArray(incoming.surfaces)) {
      return { surfaces: [], activeIndex: -1 };
    }
    const usedIds = new Set();
    const surfaces = incoming.surfaces.map((source, index) => {
      const fallbackId = `ctrl-${index + 1}`;
      let id = typeof source?.id === 'string' && source.id.trim() ? source.id.trim() : fallbackId;
      let suffix = 1;
      while(usedIds.has(id)) {
        id = `${fallbackId}-${suffix++}`;
      }
      usedIds.add(id);
      const spanStart = clampRange(finiteOr(source?.spanStart, 0.55), 0, 0.999);
      const spanEnd = clampRange(finiteOr(source?.spanEnd, 0.95), spanStart + 0.001, 1);
      return {
        id,
        name: typeof source?.name === 'string' && source.name.trim()
          ? source.name.trim()
          : `Control Surface ${index + 1}`,
        kind: SURFACE_KINDS.has(source?.kind) ? source.kind : 'custom',
        enabled: source?.enabled !== false,
        spanStart,
        spanEnd,
        rootChordFraction: clampRange(finiteOr(source?.rootChordFraction, 0.25), 0.001, 1),
        tipChordFraction: clampRange(finiteOr(source?.tipChordFraction, 0.25), 0.001, 1),
        gapEnabled: source?.gapEnabled === true,
        gap: Math.max(0, finiteOr(source?.gap, 0.02)),
        shellThickness: Math.max(0, finiteOr(source?.shellThickness, 0)),
        deflection: clampRange(finiteOr(source?.deflection, 0), -90, 90)
      };
    });
    const requestedIndex = Math.round(finiteOr(incoming.activeIndex, surfaces.length ? 0 : -1));
    return {
      surfaces,
      activeIndex: surfaces.length ? clampRange(requestedIndex, 0, surfaces.length - 1) : -1
    };
  }

  /** Returns overlapping enabled planform rectangles for editor diagnostics.
   * @param {WingControlSurfaceState} state Wing records.
   * @returns {string[][]} Conflicting ID pairs.
   */
  overlaps(state) {
    const enabled = state.surfaces.filter((surface) => surface.enabled);
    const overlaps = [];
    for(let first = 0; first < enabled.length; first += 1) {
      for(let second = first + 1; second < enabled.length; second += 1) {
        if(Math.max(enabled[first].spanStart, enabled[second].spanStart)
          < Math.min(enabled[first].spanEnd, enabled[second].spanEnd) - 1.0e-7) {
          overlaps.push([enabled[first].id, enabled[second].id]);
        }
      }
    }
    return overlaps;
  }

  /**
   * Resolves an existing wing without creating phantom geometry for invalid IDs.
   * @param {string} wingId Parent geometry ID.
   * @returns {WingControlSurfaceState} Live state for reading.
   */
  get(wingId) {
    const entry = this.state.geometryById.get(wingId);
    if(entry?.type !== 'wing' || !entry.wing) {
      throw new RangeError('Unknown wing: ' + wingId);
    }
    return entry.wing.controlSurfaces ??= WEBVSP_CONTROL_SURFACES.normalize(null);
  }

  /**
   * Applies one operation, refreshes the editor and rebuilds changed geometry.
   * @param {string} wingId Parent geometry ID.
   * @param {'add'|'duplicate'|'select'|'update'|'delete'} action Operation.
   * @param {Partial<WingControlSurface>} [values] Fields to set. Span and chord are fractions,
   * gap uses model units and deflection uses degrees. IDs are immutable.
   * @param {string} [partId] Target ID, defaulting to the selected surface.
   * @returns {WingControlSurface|null} Edited record or selection following deletion.
   */
  edit(wingId, action, values = {}, partId) {
    const data = this.get(wingId);
    const { surfaces } = data;
    let index = partId === undefined ? data.activeIndex : surfaces.findIndex((item) => item.id === partId);
    const current = surfaces[index];
    if(action !== 'add' && !current) {
      throw new RangeError('Unknown control surface on wing ' + wingId);
    }
    if(action === 'delete') {
      surfaces.splice(index, 1);
      index = Math.min(index, surfaces.length - 1);
    } else if(action === 'add' || action === 'duplicate' || action === 'update') {
      const adding = action !== 'update';
      let id = current?.id;
      if(adding) {
        const used = new Set();
        for(const entry of this.state.geometryById.values()) {
          entry.wing?.controlSurfaces?.surfaces.forEach((item) => used.add(item.id));
        }
        do {
          id = 'ctrl-' + this.nextId++;
        } while(used.has(id));
        index = action === 'add' ? surfaces.length : index + 1;
      }
      const source = action === 'add'
        ? { kind: 'aileron', name: 'Control Surface ' + id.slice(5) }
        : { ...current };
      // Editing just the inboard limit keeps the outboard station fixed.
      if(values.spanStart !== undefined && values.spanEnd === undefined && source.spanEnd !== undefined) {
        values = { ...values, spanStart: Math.min(values.spanStart, source.spanEnd - 0.001) };
      }
      const [record] = WEBVSP_CONTROL_SURFACES.normalize({
        surfaces: [{ ...source, ...values, id }], activeIndex: 0
      }).surfaces;
      if(adding) {
        surfaces.splice(index, 0, record);
      } else {
        Object.assign(current, record);
      }
    } else if(action !== 'select') {
      throw new RangeError('Unknown control-surface operation: ' + action);
    }
    data.activeIndex = index;
    if(action !== 'select') {
      this.rebuild(wingId);
    }
    this.onChange?.(wingId, data, action);
    return surfaces[index] ?? null;
  }
}
