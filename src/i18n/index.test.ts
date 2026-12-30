import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDateLocale, i18nPopulate } from './index.ts';

/* Harmonization i18n , the language selection by browser.i18n Responsible (by _locales Directory and Browser UI Language Match),
 * We’re not judging anymore zh Prefixes. So the test focuses on“Language Branch”Go to:
 * 1) Is the front of the door passing the parameters right through? i18n.t (Include Name Placeholder)
 * 2) Document Sources (src/locales/*.json)and outputs _locales Is it comfortable?
 *
 * fake-browser of i18n.getMessage Default error, so here’s what’s really generated messages.json
 * Pork, act in the same way as the browser $1/$2 Location Replace with Unknown key Return empty string). */

const root = process.cwd();

type Messages = Record<string, { message: string }>;

/** To make the embedded file a single file Chrome message name (Node → Underline) */
function readLocale(locale: string): Messages {
  const nested = JSON.parse(readFileSync(resolve(root, 'src/locales', `${locale}.json`), 'utf-8'));
  const out: Messages = {};

  const walk = (obj: Record<string, unknown>, prefix: string): void => {
    for (const [key, value] of Object.entries(obj)) {
      const name = prefix ? `${prefix}_${key}` : key;

      if (typeof value === 'object' && value !== null) {
        walk(value as Record<string, unknown>, name);
      }
      else {
        out[name] = { message: String(value) };
      }
    }
  };

  walk(nested, '');
  return out;
}

/** It’s real messages.json Construct a local translation form */
function lookup(locale: string, key: string, params?: Record<string, string | number>): string {
  const raw = readLocale(locale)[key.replaceAll('.', '_')]?.message ?? '';

  if (!params) {
    return raw;
  }

  return raw.replace(/\{(\w+)\}/g, (_m, name) => String(params[name] ?? `{${name}}`));
}

describe('t', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('English scripts are generated _locales (Consistent with browser reading)', () => {
    expect(lookup('en', 'common.export')).toBe('Export');
  });

  it('Chinese scripts are from the original _locales', () => {
    expect(lookup('zh_CN', 'common.export')).toBe('Export');
  });

  it('Replace Name Placeholder', () => {
    expect(lookup('zh_CN', 'common.itemsCount', { count: 3 })).toBe('Conversations (3)');
  });

  it('Keep placeholder originals without arguments', () => {
    expect(lookup('zh_CN', 'common.itemsCount')).toBe('Conversations ({count})');
  });

  it('key The number of the spot is _locales Inline Underlined', () => {
    expect(readLocale('en').common_export).toBeTruthy();
    expect(readLocale('en')['common.export']).toBeUndefined();
  });
});

describe('Document Sources (src/locales)', () => {
  it('English, Chinese key The assembly is exactly the same', () => {
    const flatten = (obj: Record<string, unknown>, prefix = ''): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null
          ? flatten(v as Record<string, unknown>, `${prefix}${k}.`)
          : [`${prefix}${k}`],
      );

    const en = flatten(JSON.parse(readFileSync(resolve(root, 'src/locales/en.json'), 'utf-8')));
    const zh = flatten(JSON.parse(readFileSync(resolve(root, 'src/locales/zh_CN.json'), 'utf-8')));

    expect(zh.sort()).toEqual(en.sort());
  });

  it('The same text in each language is not empty', () => {
    for (const locale of ['en', 'zh_CN']) {
      const raw = JSON.parse(readFileSync(resolve(root, `src/locales/${locale}.json`), 'utf-8'));
      const flatten = (obj: Record<string, unknown>): Array<[string, unknown]> =>
        Object.entries(obj).flatMap(([k, v]) =>
          typeof v === 'object' && v !== null ? flatten(v as Record<string, unknown>) : [[k, v]],
        );

      for (const [key, value] of flatten(raw)) {
        expect(String(value).trim(), `${locale}:${key}`).toBeTruthy();
      }
    }
  });

  it('manifest Quoted __MSG_* It’s all in the file', () => {
    const wxtConfig = readFileSync(resolve(root, 'wxt.config.ts'), 'utf-8');
    const popupHtml = readFileSync(resolve(root, 'src/entrypoints/popup/index.html'), 'utf-8');
    const refs = new Set<string>();

    for (const source of [wxtConfig, popupHtml]) {
      for (const match of source.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)) {
        refs.add(match[1]);
      }
    }

    expect(refs.size).toBeGreaterThan(0);

    for (const locale of ['en', 'zh_CN']) {
      const messages = JSON.parse(readFileSync(resolve(root, `src/locales/${locale}.json`), 'utf-8'));

      for (const key of refs) {
        expect(messages[key], `${locale} Missing ${key}`).toBeTruthy();
      }
    }
  });
});

describe('getDateLocale', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Use Browser UI language', () => {
    vi.spyOn(browser.i18n, 'getUILanguage').mockReturnValue('ja-JP');

    expect(getDateLocale()).toBe('ja-JP');
  });

  it('zh Complete as zh-CN (Intl Yeah zh Default is unstable)', () => {
    vi.spyOn(browser.i18n, 'getUILanguage').mockReturnValue('zh');

    expect(getDateLocale()).toBe('zh-CN');
  });

  it('Back when you can’t get it en-US', () => {
    vi.spyOn(browser.i18n, 'getUILanguage').mockReturnValue('');

    expect(getDateLocale()).toBe('en-US');
  });
});

describe('i18nPopulate', () => {
  beforeEach(() => {
    vi.spyOn(browser.i18n, 'getMessage').mockImplementation((key: string) =>
      lookup('zh_CN', key),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('by data-i18n Fill text, ignore elements without that attribute', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span data-i18n="common.export"></span><span id="plain"></span>';

    i18nPopulate(root);

    expect(root.querySelector('[data-i18n]')?.textContent).toBe('Export');
    expect(root.querySelector('#plain')?.textContent).toBe('');
  });

  it('data-i18n Do not process when empty strings', () => {
    const root = document.createElement('div');
    root.innerHTML = '<span data-i18n="">keep</span>';

    i18nPopulate(root);

    expect(root.querySelector('span')?.textContent).toBe('keep');
  });
});

describe('Browser API Degradation when not available', () => {
  let originalLanguage: string;

  beforeEach(() => {
    originalLanguage = navigator.language;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'language', { value: originalLanguage, configurable: true });
  });

  it('getUILanguage Back when you throw the wrong navigator.language', () => {
    vi.spyOn(browser.i18n, 'getUILanguage').mockImplementation(() => {
      throw new Error('not implemented');
    });
    Object.defineProperty(navigator, 'language', { value: 'ko-KR', configurable: true });

    expect(getDateLocale()).toBe('ko-KR');
  });
});
