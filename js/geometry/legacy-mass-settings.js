/**
 * @file Compatibility for saved projects with physical unit declarations.
 * @license LGPL-3.0-or-later
 */

/**
 * Reads historical physical settings before the project enters the editor.
 */
class WEBVSP_LEGACY_MASS_SETTINGS {

  /**
   * Replaces retired declarations with the numeric preset that older versions
   * actually applied. Local densities and all geometry dimensions already use
   * model coordinates. Do not modify the supplied undo or automation snapshot.
   * @param {object} data Parsed project, possibly from an earlier release.
   * @returns {object} Project ready for validation or restoration.
   */
  static migrateMassSettings(data) {
    const settings = data?.massSettings;
    if(!settings || (settings.lengthUnit === undefined && settings.massUnit === undefined)) return data;
    const { lengthUnit, massUnit, ...massSettings } = settings;
    const length = { m: 1, mm: 0.001, cm: 0.01, in: 0.0254, ft: 0.3048 }[lengthUnit];
    const mass = { kg: 1, g: 0.001, lbm: 0.45359237 }[massUnit];
    if(length && mass && Number.isFinite(settings.density)) {
      massSettings.density *= length ** 3 / mass;
    }
    const project = { ...data, massSettings };
    // The old automatic body mass was converted to the declared project scale.
    // Store that value as an assigned mass when it differs from the default.
    if(mass && mass !== 1 && data.geometries) {
      for(const [id, entry] of Object.entries(data.geometries)) {
        const body = entry?.human?.anthropometric;
        const props = entry?.massProps;
        if(!body?.autoDensity || props?.massSource === 'assigned') continue;
        const factor = { kg: 1, g: 0.001, lbm: 0.45359237, tonne: 1000, slug: 14.593903, lbfsec2in: 175.126835 };
        const assignedMass = body.mass * (factor[body.massUnit] ?? 1) / mass;
        if(project.geometries === data.geometries) project.geometries = { ...data.geometries };
        project.geometries[id] = { ...entry, massProps: { ...props, massSource: 'assigned', assignedMass } };
      }
    }
    return project;
  }
}

export const { migrateMassSettings } = WEBVSP_LEGACY_MASS_SETTINGS;
