import type { Settings } from './contract'

// The Windows installer recognizes the product name in the window title.
export function appTitle(lang: Settings['lang']) {
  return lang === 'zh' ? '橡果签 · PromptAcorn' : 'PromptAcorn'
}

export function startupLanguage(locale: string, readPreferences?: () => string): Settings['lang'] {
  // A library failure can precede Preferences.load(). Read only the language, without opening the keyring.
  if (readPreferences) {
    try {
      const { lang } = JSON.parse(readPreferences())
      if (lang === 'en' || lang === 'zh') return lang
    } catch { /* Missing or unreadable settings. */ }
  }
  return locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}
