/**
 * @file Spreadsheet export of component and assembly mass properties.
 * @license LGPL-3.0-or-later
 */

/**
 * Formats model-axis tensor entries using the same center as the live report.
 */
export class WEBVSP_MASS_CSV {

  /**
   * Selects the report representation from the actual destination name.
   * @param {object} report Current component rows and their combined total.
   * @param {string} filename Destination ending in .csv or .json, case insensitive.
   * @returns {string} UTF-8 text ready to write.
   */
  static serialize(report, filename) {
    if(/\.json$/i.test(filename)) return JSON.stringify(report, null, 2) + '\n';
    if(/\.csv$/i.test(filename)) return WEBVSP_MASS_CSV.format(report);
    throw new Error('Expected a .csv or .json filename.');
  }

  /**
   * Writes UTF-8 CSV with a BOM and a final scope total.
   * An empty mass has no defined center, offsets or radii of gyration.
   * @param {object} report Analysis at the requested output scale.
   * @param {boolean} [decimalComma=false] Use semicolon delimiters and decimal commas.
   * @returns {string} Spreadsheet-safe CSV including the header and CRLF terminators.
   */
  static format(report, decimalComma = false) {
    const { total, components } = report;
    const scope = Array.isArray(report.selection) ? 'SELECTION' : report.selection === 'all-components' ? 'MODEL' : 'VISIBLE';
    const xyz = ['x', 'y', 'z'];
    const names = ['xx', 'yy', 'zz', 'xy', 'xz', 'yz'];
    const labels = (prefix) => xyz.map((axis) => prefix + '_' + axis);
    const tensors = (index) => ['shift', 'own', 'at_model_cg'].flatMap((group) =>
      names.slice(index, index + 3).map((name) => group + '_I_' + name));
    const header = [
      'row_type', 'id', 'component', 'mass_pct', 'mass',
      ...labels('cg'), ...labels('first'), ...labels('offset'), ...labels('radius_sq'),
      ...tensors(0), ...tensors(3), ...labels('gyration'), 'mass_model', 'reference_surface',
      'thickness', 'density', 'mass_per_area', 'area', 'material_volume', 'point_mass', 'note'
    ];
    const separator = decimalComma ? ';' : ',';
    const line = (fields) => fields.map((value) => {
      if(typeof value === 'number') {
        return decimalComma ? String(value).replace('.', ',') : String(value);
      }
      let text = String(value ?? '');
      if(/^\s*[=+@-]|^[\t\r\n]/.test(text)) {
        text = "'" + text;
      }
      return text.includes(separator) || /["\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
    }).join(separator);
    const lines = [line(header)];
    const blank = [null, null, null];
    const sum = header.map(() => 0);
    for(const row of components) {
      if(row.construction === 'excluded') {
        continue;
      }
      const { mass, centerOfMass: center, thicknessRange } = row;
      const offset = center ? center.map((v, i) => v - total.centerOfMass[i]) : blank;
      const [x, y, z] = offset;
      const radius = center ? [y * y + z * z, x * x + z * z, x * x + y * y] : blank;
      const shift = [...radius, -x * y, -x * z, -y * z].map((value) => mass * value);
      const own = names.map((key) => row.inertiaAtCenterOfMass['i' + key]);
      const combined = own.map((value, i) => value + shift[i]);
      const block = (i) => [shift, own, combined].flatMap((values) => values.slice(i, i + 3));
      const notes = [
        row.complete ? '' : 'PARTIAL ' + row.issues.join(' '),
        row.material,
        thicknessRange && row.thickness === null ? 'thickness ' + thicknessRange.join('..') : ''
      ].filter(Boolean);
      const fields = [
        'COMPONENT', row.id, row.label, total.mass ? 100 * mass / total.mass : null, mass,
        ...(center ?? blank), ...(center?.map((v) => v * mass) ?? blank), ...offset, ...radius,
        ...block(0), ...block(3), ...(row.radiiOfGyration ?? blank), row.massModel, row.reference,
        row.thickness, row.density, row.surfaceDensity, row.surfaceArea, row.materialVolume, row.pointMass, notes.join(' | ')
      ];
      fields.forEach((value, i) => {
        if(typeof value === 'number') {
          sum[i] += value;
        }
      });
      lines.push(line(fields));
    }
    lines.push(line([
      scope, '', '', total.mass ? 100 : null, total.mass, ...(total.centerOfMass ?? blank), ...sum.slice(8, 11),
      ...blank, ...blank, ...sum.slice(17, 35), ...(total.radiiOfGyration ?? blank), '', '', ...blank,
      ...sum.slice(43, 46), total.complete ? '' : 'PARTIAL ' + total.unresolved.join(' ')
    ]));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }
}
