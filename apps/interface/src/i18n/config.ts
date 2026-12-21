export const locales = ["en", "es", "fr", "de", "zh", "ar", "he"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
export const rtlLocales: Locale[] = ["ar", "he"];

export const localeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  zh: "中文",
  ar: "العربية",
  he: "עברית",
};

/**
 * Namespaces used to organize translation keys.
 * `errors` holds user-facing contract error messages.
 */

/**
 * Contract error message keys, registered under the `errors` namespace.
 * These keys map contract error codes to i18n-ready message identifiers.
 */

/**
 * Default (English) messages for contract error keys.
 * Other locales can override these via their locale message files.
 */

/**
 * Locale message files. Each locale provides overrides for the default
 * English messages. Missing keys fall back to `contractErrorMessages`.
 */

/**
 * Resolve a contract error message for a given locale, falling back to
 * the default English message when a translation is missing.
 */
