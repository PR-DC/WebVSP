/**
 * @file Render settings shared by project loading, camera recall and output.
 * @license LGPL-3.0-or-later
 */

/** Defaults preserve the appearance and sampling of earlier version 1 shots. */
export const renderDefaults = {
  width: 1920, height: 1080, aspect: 'free', background: 'preset', backdrop: '#ffffff',
  shadow: false, rotation: 0, brightness: 1, hdr: '', aperture: 0, focus: 0, noise: 0
};

/**
 * Normalizes optional shot settings.
 */
class WEBVSP_RENDER_SETTINGS {

  /**
   * Accepts optional camera fields from older projects and unvalidated file drops.
   * @param {Partial<import('../types.js').RenderOptions>} [source] Stored options.
   * @returns {import('../types.js').RenderOptions} Independent settings.
   */
  static renderOptions(source) {
    const options = { ...renderDefaults };
    for(const key of ['width', 'height']) {
      if(Number.isInteger(source?.[key]) && source[key] >= 16 && source[key] <= 4096) options[key] = source[key];
    }
    for(const [key, low, high] of [['rotation', -360, 360], ['brightness', 0, 100], ['noise', 0, 10],
      ['aperture', 0, Infinity], ['focus', 0, Infinity]]) {
      const value = source?.[key];
      if(Number.isFinite(value) && value >= low && value <= high) options[key] = value;
    }
    if(['free', '16:9', '4:3', '1:1', '9:16'].includes(source?.aspect)) options.aspect = source.aspect;
    if(['preset', 'color', 'environment', 'transparent'].includes(source?.background)) options.background = source.background;
    if(/^#[a-f0-9]{6}$/i.test(source?.backdrop)) options.backdrop = source.backdrop;
    if(typeof source?.hdr === 'string') options.hdr = source.hdr;
    options.shadow = source?.shadow === true;
    return options;
  }
}

export const { renderOptions } = WEBVSP_RENDER_SETTINGS;
