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
 * @param {LanguageCode} lang
 * @param {string} key
 */
const getTranslation = (lang, key) => translations[lang]?.[key] ?? translations.en?.[key] ?? key;

/**
 * @param {string} key
 */
export const t = (key) => getTranslation(currentLanguage, key);

/**
 * @param {'data-i18n' | 'data-i18n-title' | 'data-i18n-aria-label' | 'data-i18n-placeholder'} attribute
 */
const applyAttributes = (
  attribute
) => {
  const selector = `[${attribute}]`;
  document.querySelectorAll(selector).forEach((el) => {
    const key = el.getAttribute(attribute);
    if(!key) {
      return;
    }
    const value = t(key);
    if(attribute === 'data-i18n') {
      el.textContent = value;
    } else if(attribute === 'data-i18n-title') {
      el.setAttribute('title', value);
    } else if(attribute === 'data-i18n-aria-label') {
      el.setAttribute('aria-label', value);
    } else if(attribute === 'data-i18n-placeholder') {
      (el).placeholder = value;
    }
  });
};

const applyTranslations = () => {
  applyAttributes('data-i18n');
  applyAttributes('data-i18n-title');
  applyAttributes('data-i18n-aria-label');
  applyAttributes('data-i18n-placeholder');
};

/**
 * @param {LanguageCode} language
 */
const applyLanguageToSelect = (language) => {
  const select = document.getElementById('language-select');
  if(select) {
    select.value = language;
  }
};

/**
 * @param {LanguageCode} language
 */
const loadLanguage = async (language) => {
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
};

/**
 * @param {LanguageCode} language
 */
export const applyLanguage = async (language, persist = true) => {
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
};

/**
 * @param {LanguageCode} language
 */
export const getLanguageLabel = (language) => languageLabels[language] ?? languageLabels.en;

export const getLanguageOptions = () => Object.entries(languageLabels).map(([value, label]) => ({ value, label }));

export const restoreLanguage = async () => {
  const stored = localStorage.getItem(storageKeys.language);
  const candidate = stored && languageLoaders[stored] ? stored : 'en';
  await applyLanguage(candidate, false);
};

export const initI18n = async () => {
  await restoreLanguage();
};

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
