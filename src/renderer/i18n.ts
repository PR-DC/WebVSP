/**
 * @file WebVSP i18n module
 * @author Milos Petrasinovic <mpetrasinovic@prdc.rs>
 * PR-DC, Republic of Serbia
 * info@pr-dc.com
 * @version 0.1.0
 */

import { storageKeys } from './state.js';
import { en } from './i18n/en.js';
import type { WEBVSP_APP } from './win-app.js';

export type LanguageCode = 'en' | 'sr-Latn' | 'sr-Cyrl' | 'fr' | 'es' | 'de' | 'it' | 'pt';

type Dictionary = Record<string, string>;

const translations: Partial<Record<LanguageCode, Dictionary>> = {
  en
};

const languageLoaders: Record<LanguageCode, () => Promise<Dictionary>> = {
  en: async () => en,
  'sr-Latn': async () => (await import('./i18n/sr-Latn.js')).srLatn,
  'sr-Cyrl': async () => (await import('./i18n/sr-Cyrl.js')).srCyrl,
  fr: async () => (await import('./i18n/fr.js')).fr,
  es: async () => (await import('./i18n/es.js')).es,
  de: async () => (await import('./i18n/de.js')).de,
  it: async () => (await import('./i18n/it.js')).it,
  pt: async () => (await import('./i18n/pt.js')).pt
};

const languageLabels: Record<LanguageCode, string> = {
  en: 'English',
  'sr-Latn': 'Srpski (latinica)',
  'sr-Cyrl': 'Српски (ћирилица)',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português'
};

let currentLanguage: LanguageCode = 'en';

const getTranslation = (lang: LanguageCode, key: string) => translations[lang]?.[key] ?? translations.en?.[key] ?? key;

export const t = (key: string) => getTranslation(currentLanguage, key);

const applyAttributes = (
  attribute: 'data-i18n' | 'data-i18n-title' | 'data-i18n-aria-label' | 'data-i18n-placeholder'
) => {
  const selector = `[${attribute}]`;
  document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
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
      (el as HTMLInputElement).placeholder = value;
    }
  });
};

const applyTranslations = () => {
  applyAttributes('data-i18n');
  applyAttributes('data-i18n-title');
  applyAttributes('data-i18n-aria-label');
  applyAttributes('data-i18n-placeholder');
};

const applyLanguageToSelect = (language: LanguageCode) => {
  const select = document.getElementById('language-select') as HTMLSelectElement | null;
  if(select) {
    select.value = language;
  }
};

const loadLanguage = async (language: LanguageCode) => {
  if(translations[language]) {
    return translations[language] as Dictionary;
  }
  const loader = languageLoaders[language];
  if(!loader) {
    return translations.en as Dictionary;
  }
  try {
    const dict = await loader();
    translations[language] = dict;
    return dict;
  } catch(error) {
    console.error(`Failed to load language ${language}`, error);
    return translations.en as Dictionary;
  }
};

export const applyLanguage = async (language: LanguageCode, persist = true) => {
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

export const getLanguageLabel = (language: LanguageCode) => languageLabels[language] ?? languageLabels.en;

export const getLanguageOptions = () => Object.entries(languageLabels).map(([value, label]) => ({ value, label }));

export const restoreLanguage = async () => {
  const stored = localStorage.getItem(storageKeys.language) as LanguageCode | null;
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

  readonly app: WEBVSP_APP;

  constructor(app: WEBVSP_APP) {
    this.app = app;
  }

  init() {
    return initI18n();
  }

  t(key: string) {
    return t(key);
  }

  applyLanguage(language: LanguageCode, persist = true) {
    return applyLanguage(language, persist);
  }

  getLanguageLabel(language: LanguageCode) {
    return getLanguageLabel(language);
  }

  getLanguageOptions() {
    return getLanguageOptions();
  }
}
