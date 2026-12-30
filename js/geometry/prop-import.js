/**
 * @file Converts radial blade tables to native, editable propeller geometry.
 * @license LGPL-3.0-or-later
 */

import { cloneAirfoilDefaults, clonePropDesignDefaults, createPropSection } from './geometry-defaults.js';
import { getAirfoilThickness, parseAirfoilFile } from './geometry-airfoils.js';

/**
 * @typedef {object} PropSource
 * @property {string} name Local file name without its directory.
 * @property {string} text Decoded file contents.
 */

/**
 * @typedef {object} BladeStation
 * @property {number} r Radius divided by tip radius.
 * @property {number} chord Chord divided by tip radius.
 * @property {number} twist Local angle in degrees, before collective pitch.
 * @property {number} [thickness] Thickness divided by chord.
 * @property {number} [cli] Ideal lift coefficient.
 * @property {number} [sweep] Sweep angle in degrees.
 * @property {number} [rake] Offset normal to the chord divided by tip radius.
 * @property {number} [skew] Offset along the chord divided by tip radius.
 * @property {number} [axial] Axial displacement divided by tip radius.
 * @property {number} [tangential] In-plane displacement divided by tip radius.
 * @property {import('../types.js').AirfoilParams} [airfoil] Supplied or identified profile.
 */

/**
 * @typedef {object} BladeTable
 * @property {string} [name] Local blade definition file name.
 * @property {string} format Recognized format for the preview.
 * @property {number} diameter Source diameter before conversion or user scaling.
 * @property {number} [blades] Number of blades when specified.
 * @property {number} [feather] Collective angle in degrees.
 * @property {number} [beta34] Pitch at three-quarter radius in degrees.
 * @property {number} [precone] Precone angle in degrees.
 * @property {number} [axis] Construction and pitch axis as a fraction of chord.
 * @property {BladeStation[]} rows Validated stations in increasing radial order.
 */

/**
 * Reads one blade definition and optional local QBlade dependencies without changing a project.
 */
export class WEBVSP_PROP_IMPORT {

  /**
   * Checks file data before it can reach the float-based mesh generator.
   * @param {boolean} valid Whether the input is usable.
   * @param {string} [reason] Localizable error identifier.
   * @returns {void}
   */
  static check(valid, reason = 'invalid') {
    if(!valid) {
      throw new Error(reason);
    }
  }

  /**
   * Parses a required numeric field, including Fortran exponents.
   * @param {string} token Source token.
   * @returns {number} Finite value.
   */
  static number(token) {
    const value = Number(token?.replace(/[dD]/, 'e'));
    WEBVSP_PROP_IMPORT.check(!!token && Number.isFinite(Math.fround(value)));
    return value;
  }

  /**
   * Reads one numeric metadata field, preserving a missing value.
   * @param {string[]} lines File lines.
   * @param {RegExp} label Prefix ending at the field separator.
   * @returns {number|undefined} Value in source units.
   */
  static field(lines, label) {
    const line = lines.find((item) => label.test(item));
    if(line !== undefined) {
      return WEBVSP_PROP_IMPORT.number(line.replace(label, '').trim().split(/\s+/)[0]);
    }
  }

  /**
   * Creates a native file airfoil with the original perimeter embedded in the project.
   * @param {string} name Profile name for the section editor.
   * @param {string} text Profile coordinates.
   * @returns {import('../types.js').AirfoilParams} Editable section profile.
   */
  static profile(name, text) {
    const filePoints = parseAirfoilFile(text);
    const airfoil = { ...cloneAirfoilDefaults(), type: 'af_file', fileName: name, filePoints };
    airfoil.thickness = getAirfoilThickness(airfoil);
    WEBVSP_PROP_IMPORT.check(filePoints.length >= 4 && airfoil.thickness > 0 &&
      filePoints.every(({ x, z }) => Number.isFinite(Math.fround(x)) && Number.isFinite(Math.fround(z))));
    return airfoil;
  }

  /**
   * Reads current and older OpenVSP BEM tables. The station twists exclude
   * feather, and section numbers normally start at zero.
   * @param {string[]} lines Nonempty lines.
   * @param {number} header Index of the column names.
   * @param {string} name Source file name.
   * @returns {BladeTable} Normalized geometry.
   */
  static bem(lines, header, name) {
    const { check, field, number, profile } = WEBVSP_PROP_IMPORT;
    const count = field(lines, /^num[_ ]sections?\s*:/i);
    const blades = field(lines, /^num[_ ]blades?\s*:/i);
    const diameter = field(lines, /^diameter\s*:/i);
    const beta34 = field(lines, /^beta\s*3\/4[^:]*:/i);
    const feather = field(lines, /^feather[^:]*:/i);
    const precone = field(lines, /^pre[_ ]?cone[^:]*:/i);
    const keys = {
      'radius/r': 'r', 'chord/r': 'chord', twist: 'twist', 'rake/r': 'rake', 'skew/r': 'skew',
      sweep: 'sweep', 't/c': 'thickness', cli: 'cli', axial: 'axial', tangential: 'tangential',
      'axial/r': 'axial', 'tangential/r': 'tangential'
    };
    const columns = lines[header].toLowerCase().split(',').map((label) => {
      const key = label.split('(')[0].replace(/\s/g, '');
      return Object.hasOwn(keys, key) ? keys[key] : null;
    });
    const rows = [];
    let section = null;
    const profiles = new Map();
    for(const line of lines.slice(header + 1)) {
      const marker = /^section\s+(\d+)\s+X\s*,?\s*Y/i.exec(line);
      if(marker) {
        section = number(marker[1]);
        check(!profiles.has(section));
        profiles.set(section, []);
        continue;
      }
      const data = line.split(/\s*,\s*/).map(number);
      if(section !== null) {
        check(data.length === 2);
        profiles.get(section).push(data.join(' '));
      } else {
        check(data.length === columns.length);
        rows.push(Object.fromEntries(columns.map((key, i) => [key, data[i]]).filter(([key]) => key)));
      }
    }
    check(count === rows.length && blades !== undefined && profiles.size <= count);
    const offset = profiles.has(count) && !profiles.has(0) ? 1 : 0;
    for(const [index, points] of profiles) {
      const row = rows[index - offset];
      check(!!row);
      row.airfoil = profile(name + ' #' + index, points.join('\n'));
    }
    return { format: 'OpenVSP BEM', diameter, blades, rows, feather, beta34, precone };
  }

  /**
   * APC measures both displacements at the leading edge in inches. Its positive
   * Y and Z point opposite WebVSP's trailing-edge and downstream directions.
   * @param {string[]} lines Nonempty lines.
   * @param {number} header Index of the station header.
   * @returns {BladeTable} Blade from the outside of the hub to the tabulated tip.
   */
  static apc(lines, header) {
    const { number, check, field } = WEBVSP_PROP_IMPORT;
    const columns = lines[header].toUpperCase().split(/\s+/).map((label) => label.split('(')[0]);
    const blades = field(lines, /^blades\s*:/i);
    const hub = field(lines, /^hubrad\s*:/i) ?? 0;
    const radius = field(lines, /^radius\s*:/i);
    const rows = [];
    for(const line of lines.slice(header + 1)) {
      if(/^(?:radius|hubrad|blades)\s*:/i.test(line) || line.startsWith('-----')) {
        break;
      }
      if(line.startsWith('(') && !rows.length) {
        continue;
      }
      const parts = line.split(/\s+/);
      const read = (key) => number(parts[columns.indexOf(key)]);
      rows.push({
        r: read('STATION'), chord: read('CHORD'), twist: read('TWIST'), thickness: read('THICKNESS'),
        tangential: -read('SWEEP'), axial: columns.includes('RAKE') ? -read('RAKE') : 0
      });
    }
    // The printed RADIUS is rounded and can include offsets beyond the last station.
    const tip = rows.at(-1)?.r;
    check(tip > hub && hub >= 0 && (radius === undefined || Math.abs(radius - tip) <= 0.05 * tip));
    check(rows.every((row, i) => row.r >= 0 && (!i || row.r > rows[i - 1].r)), 'stations');
    // Inboard rows describe overlapping hub material. Some PE0s even report
    // negative t/c there. Interpolate a single root at HUBRAD for each blade.
    const first = rows.findIndex((row) => row.r >= hub);
    const blade = rows.slice(first);
    if(first > 0 && blade[0].r > hub) {
      const a = rows[first - 1];
      const b = rows[first];
      const t = (hub - a.r) / (b.r - a.r);
      blade.unshift(Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * t])));
    }
    for(const row of blade) {
      row.r /= tip;
      row.chord /= tip;
      row.axial /= tip;
      row.tangential /= tip;
    }
    return { format: 'APC PE0', diameter: tip * 2, blades, rows: blade, axis: 0 };
  }

  /**
   * Looks up a QBlade reference only among files selected by the user.
   * Polar metadata provides a profile name and a thickness in percent.
   * @param {string} reference Station polar or airfoil file.
   * @param {Map<string,PropSource>} files Lowercase local basenames.
   * @returns {Partial<BladeStation>} Profile or thickness when available.
   */
  static qbladeProfile(reference, files) {
    const { number, profile } = WEBVSP_PROP_IMPORT;
    const key = reference.split(/[\\/]/).at(-1).toLowerCase();
    const polar = files.get(key)?.text ?? '';
    const name = polar.match(/^\s*(\S+)\s+FOILNAME\b/im)?.[1] ?? key;
    const stem = name.toLowerCase().replace(/\.(plr|afl|dat)$/, '');
    const source = files.get(stem + '.afl') ?? files.get(stem + '.dat');
    if(source) {
      return { airfoil: profile(source.name, source.text) };
    }
    const percent = polar.match(/^\s*(\S+)\s+THICKNESS\b/im)?.[1] ?? stem.match(/^t(\d+(?:\.\d+)?)_/i)?.[1];
    const naca = stem.match(/(?:^|[_-])naca[_-]?(\d)(\d)(\d{2})(?:$|[_-])/i);
    const thickness = percent ? number(percent) / 100 : undefined;
    if(naca) {
      const airfoil = cloneAirfoilDefaults();
      airfoil.camber = number(naca[1]) / 100;
      airfoil.camberLoc = number(naca[2]) / 10 || 0.4;
      airfoil.thickness = thickness ?? number(naca[3]) / 100;
      return { airfoil };
    }
    if(thickness === 1 || /\bcylinder\b/i.test(stem.replaceAll('_', ' '))) {
      return { airfoil: { ...cloneAirfoilDefaults(), type: 'circle', thickness: 1 } };
    }
    return { thickness };
  }

  /**
   * Maps QBlade horizontal-axis stations onto the propeller pitch axis.
   * The X offset is in-plane, Y is out-of-plane. TAXIS varies by station
   * whereas WebVSP uses a single construction axis plus chordwise skew.
   * @param {string[]} lines Nonempty lines.
   * @param {number} header Index of the column names.
   * @param {Map<string,PropSource>} files Selected companion files.
   * @returns {BladeTable} Normalized geometry.
   */
  static qblade(lines, header, files) {
    const { check, number, qbladeProfile } = WEBVSP_PROP_IMPORT;
    check(!lines.some((line) => /\bVAWT\b.*\bROTORTYPE\b|\bROTORTYPE\b.*\bVAWT\b/i.test(line)), 'format');
    const count = lines.find((line) => /\bNUMBLADES\b/i.test(line))?.split(/\s+/)[0];
    const labels = lines[header].toUpperCase().replace(/\s*[\[(][^\])]*[\])]/g, '')
      .replace(/P\s+AXIS/, 'P_AXIS').split(/[\s,;]+/).map((key) => key.replaceAll('_', ''));
    const index = (...names) => labels.findIndex((key) => names.includes(key));
    const x = index('OFFSETX', 'XOFFSET', 'OFFSET');
    const y = index('OFFSETY', 'YOFFSET');
    const axisIndex = index('TAXIS', 'PAXIS', 'PITCHAXIS');
    const polar = index('POLARFILE', 'FOIL', 'AIRFOIL', 'POLAR');
    const chordIndex = index('CHORD');
    const twistIndex = index('TWIST');
    const percent = /AXIS\s*[\[(]%/i.test(lines[header]);
    const profiles = new Map();
    const rows = [];
    let axis;
    for(const line of lines.slice(header + 1)) {
      if(/^(-{3,}|END\b|(?:STRUT|AFC|DAMAGE)_?\d+)/i.test(line)) {
        break;
      }
      const parts = line.split(/[\s,;]+/);
      const ref = parts[polar] ?? '';
      if(!profiles.has(ref)) {
        profiles.set(ref, qbladeProfile(ref, files));
      }
      const localAxis = axisIndex < 0 ? 0.25 : number(parts[axisIndex]) / (percent ? 100 : 1);
      check(localAxis >= 0 && localAxis <= 1);
      axis ??= localAxis;
      const chord = number(parts[chordIndex]);
      rows.push({
        r: number(parts[0]), chord, twist: number(parts[twistIndex]),
        tangential: x < 0 ? 0 : number(parts[x]), axial: y < 0 ? 0 : number(parts[y]),
        skew: (axis - localAxis) * chord, ...profiles.get(ref)
      });
    }
    const tip = rows.at(-1)?.r;
    check(tip > 0);
    for(const row of rows) {
      row.r /= tip;
      row.chord /= tip;
      row.axial /= tip;
      row.tangential /= tip;
      row.skew /= tip;
    }
    return { format: 'QBlade HAWT', diameter: tip * 2, blades: count && number(count), rows, axis };
  }

  /**
   * Detects the format from the table, then validates every station before
   * generating IDs or changing editor state.
   * @param {PropSource[]} files One definition and optional .plr, .afl or .dat files.
   * @returns {BladeTable} Geometry in source units for review.
   */
  static parse(files) {
    const { check, bem, apc, qblade } = WEBVSP_PROP_IMPORT;
    const main = files.length === 1 ? files : files.filter((file) => !/\.(plr|afl|dat)$/i.test(file.name));
    check(main.length === 1, 'format');
    const source = main[0];
    const lines = source.text.split(/\r\n?|\n/).map((line) => line.trim()
      .replace(/^#\s*(?=(?:pos(?:ition)?|radius|station).*chord.*twist)/i, ''))
      .filter((line) => line && !/^(#|!|\/\/)/.test(line));
    const header = lines.findIndex((line) => /^(radius\s*\/\s*r|station|pos(?:ition)?)(?=[\s,;_[(])/i.test(line) &&
      /chord/i.test(line) && /twist/i.test(line));
    check(header >= 0, 'format');
    let table;
    if(/^radius/i.test(lines[header])) {
      table = bem(lines, header, source.name);
    } else if(/^station/i.test(lines[header])) {
      table = apc(lines, header);
    } else {
      table = qblade(lines, header, new Map(files.map((file) => [file.name.toLowerCase(), file])));
    }
    const { rows, diameter, blades } = table;
    check(diameter > 0 && Number.isFinite(Math.fround(diameter)));
    check(blades === undefined || (Number.isInteger(blades) && blades > 0));
    check(rows.length >= 2 && rows.some((row) => row.chord > 0), 'stations');
    for(const [i, row] of rows.entries()) {
      check(row.r >= 0 && row.r <= 1 && (!i || Math.fround(row.r) > Math.fround(rows[i - 1].r)), 'stations');
      check(row.chord >= 0 && Number.isFinite(row.twist) && (row.thickness === undefined || row.thickness > 0));
    }
    return { ...table, name: source.name };
  }

  /**
   * Builds the editable replacement without changing component properties,
   * clocking, handedness, fold settings or chordwise tessellation.
   * @param {BladeTable} table Validated input.
   * @param {import('../types.js').PropGeometryData} current Target propeller.
   * @param {number} diameter Confirmed diameter in model units.
   * @param {number} numBlades Confirmed blade count.
   * @returns {import('../types.js').PropGeometryData} Ready for normal editing and serialization.
   */
  static build(table, current, diameter, numBlades) {
    const { check } = WEBVSP_PROP_IMPORT;
    const { rows, axis = 0.5, feather, beta34, precone = 0 } = table;
    check(Math.fround(diameter) > 0 && Number.isFinite(Math.fround(diameter)) && Number.isInteger(numBlades) && numBlades > 0);
    const { chordDivs, rotate, reverse, propMode } = current.design;
    // The loft resamples every row to the longest perimeter, for every blade.
    // Reject impractical input before expanding the station or mesh buffers.
    const columns = rows.reduce((max, row) => Math.max(max, row.airfoil?.filePoints?.length ?? 0), 2 * chordDivs + 1);
    const divisions = Math.max(1, Math.ceil(24 / (rows.length - 1)));
    check(columns * (1 + divisions * (rows.length - 1)) * numBlades <= 2000000, 'size');
    const design = {
      ...clonePropDesignDefaults(), diameter, numBlades, rotate, reverse, chordDivs,
      propMode: propMode === 'disk' ? 'blades' : propMode, construct: axis, featherAxis: axis,
      precone, feather: feather ?? 0, beta34: beta34 ?? 0, useBeta34: feather === undefined && beta34 !== undefined,
      afLimit: rows[0].r
    };
    const sections = rows.map((row, i) => {
      const airfoil = row.airfoil ?? cloneAirfoilDefaults();
      if(!row.airfoil && row.thickness !== undefined) {
        airfoil.thickness = row.thickness;
      }
      return createPropSection({ radiusFrac: row.r, sectUTess: divisions, name: 'Section ' + (i + 1), airfoil });
    });
    const curves = {};
    for(const key of ['chord', 'twist', 'rake', 'skew', 'sweep', 'axial', 'tangential', 'thickness', 'cli']) {
      const points = rows.map((row, i) => ({
        r: row.r, value: row[key] ?? (key === 'thickness' ? getAirfoilThickness(sections[i].airfoil) : 0)
      }));
      check(points.every((point) => Number.isFinite(Math.fround(point.value))));
      curves[key] = { type: 'linear', points };
    }
    return { design, curves, sections: { sections, activeIndex: 0, clipboard: null }, more: current.more };
  }
}
