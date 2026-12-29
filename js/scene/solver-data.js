/** @file Bulk deck reader and random-access punch index. */

/**
 * @typedef {object} SolverMesh
 * @property {Map<number, number[]>} nodes GRID coordinates in basic model units.
 * @property {number[][]} elements Rows of element ID, property ID and cyclic GRID IDs.
 * @property {Map<number, number[]>} properties Material IDs in ply order or membrane MID for PSHELL.
 * @property {Map<number, string>} materials Material card names keyed by MID.
 */

/**
 * @typedef {object} PunchTable
 * @property {string} kind Translation key suffix for the physical quantity.
 * @property {number} subcase Solver load case.
 * @property {number} ply Positive composite layer, zero for grids, -1 and -2 for shell faces in record order.
 * @property {Map<number, number>} offsets Byte offset of each grid or element record.
 */

/**
 * Reads real static Nastran and MYSTRAN results without expanding entire files into strings.
 */
export class WEBVSP_SOLVER_DATA {

  /**
   * Shared decoder for selected ASCII result fields.
   * @type {TextDecoder}
   */
  static decoder = new TextDecoder();

  /**
   * Reads free, small and large field decks. Reject transformed coordinates instead of
   * silently treating local coordinates or displacement vectors as basic XYZ.
   * @param {string} text Bulk deck.
   * @returns {SolverMesh} Validated shell and line connectivity.
   */
  static geometry(text) {
    const nodes = new Map();
    const elements = [];
    const properties = new Map();
    const materials = new Map();
    const ids = new Set();
    const sizes = new Map([['CTRIA3', 3], ['CQUAD4', 4], ['CROD', 2], ['CBAR', 2], ['CBEAM', 2]]);
    const lines = text.split(/\r?\n/);
    for(let i = 0; i < lines.length; i++) {
      const line = lines[i].split('$', 1)[0].trimEnd();
      const free = line.includes(',');
      const fields = free ? line.split(',').map((field) => field.trim()) : [line.slice(0, 8).trim()];
      const name = fields[0].replace(/\*$/, '').toUpperCase();
      if(name !== 'GRID' && !sizes.has(name) && !['MAT1', 'MAT8', 'PSHELL', 'PCOMP'].includes(name)) {
        continue;
      }
      if(!free) {
        const width = fields[0].endsWith('*') ? 16 : 8;
        const rows = width === 16 && (name === 'GRID' || name === 'PCOMP' || sizes.get(name) > 2) ? 2 : 1;
        for(let row = 0; row < rows; row++) {
          const source = row ? lines[++i] : line;
          if(row && !source?.startsWith('*')) {
            throw new Error(name);
          }
          for(let column = 8; column < 72; column += width) {
            fields.push(source.slice(column, column + width).trim());
          }
        }
      }
      const id = Number(fields[1]);
      if(!Number.isSafeInteger(id) || id <= 0) {
        throw new Error(name);
      }
      if(name === 'MAT1' || name === 'MAT8') {
        materials.set(id, name);
      } else if(name === 'PSHELL') {
        properties.set(id, [Number(fields[2] || fields[4])]);
      } else if(name === 'PCOMP') {
        const mids = [];
        const width = fields[0].endsWith('*') ? 16 : 8;
        while(i + 1 < lines.length) {
          const source = lines[i + 1].split('$', 1)[0];
          if(!source.trim()) {
            i++;
            continue;
          }
          if(!/^(?:[+*,]| {8})/.test(source)) {
            break;
          }
          i++;
          const parts = free ? source.split(',').slice(1) : null;
          for(let j = 0; j < 64 / width; j += 4) {
            const mid = Number(free ? parts[j] : source.slice(8 + j * width, 8 + (j + 1) * width));
            if(mid > 0) {
              mids.push(mid);
            }
          }
        }
        if(fields[8] === 'SYM') {
          mids.push(...mids.slice().reverse());
        }
        properties.set(id, mids);
      } else if(name === 'GRID') {
        const xyz = [3, 4, 5].map((index) => Number((fields[index] || '0')
          .replace(/[dD]/, 'E').replace(/([\d.])([+-]\d+)$/, '$1E$2')));
        if(nodes.has(id) || !xyz.every(Number.isFinite) || Number(fields[2] || 0) || Number(fields[6] || 0)) {
          throw new Error('GRID ' + id);
        }
        nodes.set(id, xyz);
      } else {
        const grids = fields.slice(3, 3 + sizes.get(name)).map(Number);
        if(ids.has(id) || grids.length !== sizes.get(name) || new Set(grids).size !== grids.length) {
          throw new Error(name + ' ' + id);
        }
        ids.add(id);
        elements.push([id, Number(fields[2] || id), ...grids]);
      }
    }
    if(!elements.length || elements.some((row) => row.slice(2).some((grid) => !nodes.has(grid)))) {
      throw new Error('GRID / EID');
    }
    return { nodes, elements, materials, properties };
  }

  /**
   * Indexes fixed-width punch records in one pass. Keep only offsets for the selected
   * grid or element IDs. Components stay in the original buffer until requested.
   * @param {Uint8Array} bytes ASCII punch data.
   * @returns {PunchTable[]} Available quantities by case and layer.
   */
  static index(bytes) {
    const tables = new Map();
    let layers;
    let kind = '';
    let subcase = 1;
    let type = 0;
    let remaining = 0;
    let start = 0;
    while(start < bytes.length) {
      // Most punches have 72 data columns plus eight sequence columns and CRLF.
      const newline = bytes[start + 80] === 13 && bytes[start + 81] === 10 ? start + 81
        : bytes.indexOf(10, start);
      const end = newline < 0 ? bytes.length : newline;
      if(bytes[start] === 36) {
        if(remaining) {
          throw new Error('-CONT-');
        }
        layers = null;
        const header = this.decoder.decode(bytes.subarray(start, Math.min(end, start + 72))).toUpperCase();
        if(/^\$DISPLACEMENT(S| OUTPUT)/.test(header)) {
          kind = 'displacement';
        } else if(header.startsWith('$ELEMENT STRESSES')) {
          kind = 'stress';
        } else if(header.startsWith('$ELEMENT STRAINS')) {
          kind = 'strain';
        } else if(header.startsWith('$SUBCASE ID')) {
          subcase = parseInt(header.split('=')[1], 10);
        } else if(header.startsWith('$ELEMENT TYPE')) {
          type = parseInt(header.split('=')[1], 10);
        } else if(!header.startsWith('$REAL OUTPUT')) {
          kind = '';
          type = 0;
        }
      } else if(kind && end - start > 1 && (kind === 'displacement' || type === 95 || type === 97 ||
        type === 33 || type === 74)) {
        if(end - start < (remaining === 1 ? 36 : 72) || (bytes[start] === 45) !== (remaining > 0)) {
          throw new Error('PCH @ ' + start);
        }
        if(remaining) {
          remaining--;
        } else {
          const grid = kind === 'displacement';
          const id = this.integer(bytes, start, start + 10);
          const shell = !grid && (type === 33 || type === 74);
          const ply = grid ? 0 : shell ? -1 : this.integer(bytes, start + 18, start + 36);
          if(!layers) {
            const key = kind + '/' + subcase;
            layers = tables.get(key) ?? new Map();
            tables.set(key, layers);
          }
          let table = layers.get(ply);
          if(!table) {
            table = { kind, subcase, ply, offsets: new Map() };
            layers.set(ply, table);
            if(shell) {
              // Both eight-field surfaces share the same six-line centroid record.
              layers.set(-2, { ...table, ply: -2 });
            }
          }
          if(table.offsets.has(id) || !Number.isFinite(subcase)) {
            throw new Error(kind + ' ID ' + id);
          }
          table.offsets.set(id, start);
          remaining = grid ? 1 : shell ? 5 : 3;
        }
      }
      start = end + 1;
    }
    if(remaining) {
      throw new Error('-CONT-');
    }
    if(!tables.size) {
      throw new Error('PCH');
    }
    return [...tables.values()].flatMap((layers) => [...layers.values()]);
  }

  /**
   * Reads a positive fixed-field identifier without allocating strings.
   * @param {Uint8Array} bytes Punch data.
   * @param {number} start First column offset.
   * @param {number} end Exclusive byte limit.
   * @returns {number} Solver ID.
   */
  static integer(bytes, start, end) {
    let value = 0;
    for(let i = start; i < end; i++) {
      const digit = bytes[i] - 48;
      if(digit >= 0 && digit <= 9) {
        value = value * 10 + digit;
      } else if(bytes[i] !== 32) {
        throw new Error('ID @ ' + start);
      }
    }
    if(!value) {
      throw new Error('ID @ ' + start);
    }
    return value;
  }

  /**
   * Extracts a selected scalar in solver units. Composite field zero skips the ply ID.
   * @param {Uint8Array} bytes Punch data.
   * @param {number} offset Record start.
   * @param {number} field Zero-based numeric field including ply ID.
   * @returns {number} Component in original units.
   */
  static value(bytes, offset, field) {
    for(; field >= 3; field -= 3) {
      offset = bytes.indexOf(10, offset) + 1;
    }
    const start = offset + 18 + field * 18;
    const text = this.decoder.decode(bytes.subarray(start, start + 18)).trim();
    const value = Number(text.includes('D') ? text.replace('D', 'E') : text);
    if(!text || !Number.isFinite(value)) {
      throw new Error('PCH @ ' + start);
    }
    return value;
  }
}
