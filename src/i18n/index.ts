import { i18n } from '#i18n';

/* Unified i18n The front.
 *
 * The only source of the file is src/locales/*.json; @wxt-dev/i18n Modules that build them
 * Born to be standard _locales/<locale>/messages.json, Code sided through i18n.t() Read.
 * And so manifest of __MSG_* Sharing of the same document with the interface file, with no longer two mechanisms.
 *
 * With old realization (handwritten) src/i18n/locales.ts + Self-check getUILanguage)Variance:
 * - Language selection to browser: browser.i18n By Extension _locales Directory and Browser UI Language Match,
 *   Chrome and Firefox We’re not gonna have to judge ourselves zh Prefix.
 * - key The dots in the middle are underlined by the internal level of the module (Chrome of message name Only allowed
 *   [A-Za-z0-9_]), We’ll keep it in writing 'common.export' It’s a readable form.
 * - support {name} Name placeholder, the missing placeholder remains as it is.
 */

export type TranslationParams = Record<string, string | number>;

/**
 * Fetch translation.key By type of system (see .wxt/i18n/structure.d.ts),
 * The misspelled will typecheck Phase error.
 */
export function t(key: string, params?: TranslationParams): string {
  return params ? i18n.t(key as never, params as never) : i18n.t(key as never);
}

/**
 * Date/Time formatted locale.
 *
 * @wxt-dev/i18n It’s only for paperwork, not for the supply Intl locale, So here’s the separate browser UI language.
 * Return values fed directly to toLocaleString / toLocaleTimeString.
 */
export function getDateLocale(): string {
  const lang = getBrowserUiLanguage();

  // Firefox Return to undisclosed areas in part 'zh', Intl It’s acceptable, but the obvious is more stable
  if (lang?.toLowerCase() === 'zh') {
    return 'zh-CN';
  }

  return lang || 'en-US';
}

/**
 * - Put it on DOM Middle data-i18n The attribute element is entered into the corresponding file.
 * popup ..the static HTML Do it for the first screen localization.
 */
export function i18nPopulate(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');

    if (key) {
      el.textContent = t(key);
    }
  });
}

function getBrowserUiLanguage(): string | undefined {
  try {
    if (typeof browser === 'undefined') {
      return undefined;
    }

    return browser.i18n.getUILanguage();
  }
  catch {
    // Non-extension environments (e.g., unit testing) may not be achieved browser.i18n, Back to the navigator.language.
    return globalThis.navigator?.language;
  }
}
