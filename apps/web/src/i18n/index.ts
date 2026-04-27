import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';

// Single-language v1: English only. The setup is i18next-based so additional
// language packs can be dropped in via `i18n.addResourceBundle('hi', ...)`
// without touching call sites.
void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  resources: {
    en: { translation: en },
  },
  interpolation: { escapeValue: false },
});

export { i18n };
