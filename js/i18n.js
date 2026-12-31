/**
 * @file WebVSP i18n module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from './state.js';
import { en } from './i18n/en.js';

/** @typedef {import('./win-app.js').WEBVSP_APP} WEBVSP_APP */

/**
 * @typedef {'en' | 'sr-Latn' | 'sr-Cyrl' | 'fr' | 'es' | 'de' | 'it' | 'pt'} LanguageCode
 */

/**
 * @typedef {Record<string, string>} Dictionary
 */

/**
 * @type {Partial<Record<LanguageCode, Dictionary>>}
 */
const translations = {
  en
};

/** Attribute suffixes handled by both the renderer and the source audit. */
export const translatedAttributes = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description', 'value'];

/**
 * @type {Record<LanguageCode, () => Promise<Dictionary>>}
 */
const languageLoaders = {
  en: async () => en,
  'sr-Latn': async () => (await import('./i18n/sr-Latn.js')).srLatn,
  'sr-Cyrl': async () => (await import('./i18n/sr-Cyrl.js')).srCyrl,
  fr: async () => (await import('./i18n/fr.js')).fr,
  es: async () => (await import('./i18n/es.js')).es,
  de: async () => (await import('./i18n/de.js')).de,
  it: async () => (await import('./i18n/it.js')).it,
  pt: async () => (await import('./i18n/pt.js')).pt
};

/**
 * @type {Record<LanguageCode, string>}
 */
const languageLabels = {
  en: 'English',
  'sr-Latn': 'Srpski (latinica)',
  'sr-Cyrl': 'Српски (ћирилица)',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português'
};

/**
 * @type {LanguageCode}
 */
let currentLanguage = 'en';

/**
 * Loads dictionaries and applies the selected language to the rendered controls.
 */
class WEBVSP_I18N_FACTORY {

  /**
   * Looks up a translation by its dictionary key.
   * @param {LanguageCode} lang
   * @param {string} key
   * @returns {string}
   */
  static getTranslation(lang, key) {
    return translations[lang]?.[key] ?? translations.en?.[key] ?? key;
  }

  /**
   * Resolves an editor string in the active language with the default language as fallback.
   * @param {string} key
   * @returns {string}
   */
  static t(key) {
    return getTranslation(currentLanguage, key);
  }

  /**
   * Translates text or accessibility attributes on matching elements.
   * @param {string} attribute Translation key attribute, with an optional target attribute suffix.
   * @param {Document|Element} root Container with translated descendants.
   * @returns {void}
   */
  static applyAttributes(attribute, root) {
    const selector = `[${attribute}]`;
    root.querySelectorAll(selector).forEach((el) => {
      const key = el.getAttribute(attribute);
      if(!key) {
        return;
      }
      const value = t(key);
      if(attribute === 'data-i18n') {
        el.textContent = value;
      } else {
        el.setAttribute(attribute.slice('data-i18n-'.length), value);
      }
    });
  }

  /**
   * Applies the active dictionary to the page or newly generated controls.
   * @param {Document|Element} [root=document] Container with translated descendants.
   * @returns {void}
   */
  static applyTranslations(root = document) {
    applyAttributes('data-i18n', root);
    for(const name of translatedAttributes) applyAttributes('data-i18n-' + name, root);
  }

  /**
   * Applies the language to select.
   * @param {LanguageCode} language
   * @returns {void}
   */
  static applyLanguageToSelect(language) {
    const select = document.getElementById('language-select');
    if(select) {
      select.value = language;
    }
  }

  /**
   * Loads the language.
   * @param {LanguageCode} language
   * @returns {Promise<Dictionary | undefined>}
   */
  static async loadLanguage(language) {
    if(translations[language]) {
      return translations[language];
    }
    const loader = languageLoaders[language];
    if(!loader) {
      return translations.en;
    }
    try {
      const dict = await loader();
      translations[language] = dict;
      return dict;
    } catch(error) {
      console.error(`Failed to load language ${language}`, error);
      return translations.en;
    }
  }

  /**
   * Applies the language.
   * @param {LanguageCode} language
   * @param {boolean} [persist=true]
   * @returns {Promise<void>}
   */
  static async applyLanguage(language, persist = true) {
    const targetLanguage = languageLoaders[language] ? language : 'en';
    await loadLanguage(targetLanguage);
    currentLanguage = translations[targetLanguage] ? targetLanguage : 'en';
    document.documentElement.lang = currentLanguage;
    applyTranslations();
    applyLanguageToSelect(currentLanguage);
    window.dispatchEvent(new CustomEvent('webvsp:language-change', { detail: currentLanguage }));
    if(persist) {
      localStorage.setItem(storageKeys.language, currentLanguage);
    }
  }

  /**
   * Returns the language label.
   * @param {LanguageCode} language
   * @returns {string}
   */
  static getLanguageLabel(language) {
    return languageLabels[language] ?? languageLabels.en;
  }

  /**
   * Returns the language options.
   * @returns {object}
   */
  static getLanguageOptions() {
    return Object.entries(languageLabels).map(([value, label]) => ({ value, label }));
  }

  /**
   * Restores the language.
   * @returns {Promise<void>}
   */
  static async restoreLanguage() {
    const stored = localStorage.getItem(storageKeys.language);
    const candidate = stored && languageLoaders[stored] ? stored : 'en';
    await applyLanguage(candidate, false);
  }

  /**
   * Restores the preferred language and translates the rendered editor.
   * @returns {Promise<void>}
   */
  static async initI18n() {
    await restoreLanguage();
  }
}

const {
  getTranslation,
  applyAttributes,
  applyLanguageToSelect,
  loadLanguage
} = WEBVSP_I18N_FACTORY;

export const {
  applyTranslations,
  t,
  applyLanguage,
  getLanguageLabel,
  getLanguageOptions,
  restoreLanguage,
  initI18n
} = WEBVSP_I18N_FACTORY;

/**
 * Internationalization controller exposed through the application graph.
 */
export class WEBVSP_I18N {

  /**
   * Owning application instance.
   * @type {WEBVSP_APP}
   */
  app;

  /**
   * Initializes the internationalization controller.
   * @param {WEBVSP_APP} app Owning global application.
   */
  constructor(app) {
    this.app = app;
  }

  /**
   * Restores and applies the persisted interface language.
   * @returns Promise that resolves after initialization.
   */
  init() {
    return initI18n();
  }

  /**
   * Resolves a translation key in the active language.
   * @param {string} key Translation key.
   * @returns Translated text or the original key.
   */
  t(key) {
    return t(key);
  }

  /**
   * Loads and applies an interface language.
   * @param {LanguageCode} language Language code to apply.
   * @param persist Whether to persist the selection.
   * @returns Promise that resolves after translations are applied.
   */
  applyLanguage(language, persist = true) {
    return applyLanguage(language, persist);
  }

  /**
   * Returns the display label for a language.
   * @param {LanguageCode} language Language code.
   * @returns Localized language label.
   */
  getLanguageLabel(language) {
    return getLanguageLabel(language);
  }

  /**
   * Returns all supported language options.
   * @returns Language value and label pairs.
   */
  getLanguageOptions() {
    return getLanguageOptions();
  }
}
