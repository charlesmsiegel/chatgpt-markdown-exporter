import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

/* amo-metadata.json is AMO The only source of the store pages, and so on release Automatically submit.
 * The error in the structure will not be exposed when building locally, but will only be submitted AMO Times 400, So here we are, we are solidified. */

const root = process.cwd();
const metadata = JSON.parse(readFileSync(resolve(root, 'amo-metadata.json'), 'utf-8'));

type Messages = Record<string, { message: string }>;

/**
 * Read i18n Document Sources (src/locales/*.json)And spread it as a Chrome message name.
 * Harmonization i18n Back public/_locales Deleted, src/locales It’s the only source.
 */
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

describe('amo-metadata.json Structure', () => {
  it('Organisation AMO Required Fields for Upsight (one missing will be submitted) API Reject)', () => {
    // Required for first-time loading: version.license, name, summary, categories
    expect(metadata.version?.license).toBeTruthy();
    expect(metadata.name).toBeTruthy();
    expect(metadata.summary).toBeTruthy();
    expect(metadata.categories?.firefox?.length).toBeGreaterThan(0);
  });

  it('supported_locales Full alignment with language keys for translation fields', () => {
    const locales: string[] = metadata.supported_locales;

    expect(locales.length).toBeGreaterThan(0);

    for (const field of ['name', 'summary', 'description'] as const) {
      expect(Object.keys(metadata[field]).sort()).toEqual([...locales].sort());
    }
  });

  it('Each translation field is not empty in each language', () => {
    for (const field of ['name', 'summary', 'description'] as const) {
      for (const locale of metadata.supported_locales as string[]) {
        expect(metadata[field][locale]?.trim(), `${field}.${locale}`).toBeTruthy();
      }
    }
  });

  it('Excludes expired approval_notes (Quoted SOURCE_CODE_REVIEW.md)', () => {
    expect(metadata.version).not.toHaveProperty('approval_notes');
  });
});

describe('amo-metadata With the bag i18n Coherence', () => {
  it('AMO English Name and Package extName Unanimously', () => {
    expect(metadata.name['en-US']).toBe(readLocale('en').extName.message);
  });

  it('AMO Chinese and inside extName Align (avoid different names from store and toolbar))', () => {
    expect(metadata.name['zh-CN']).toBe(readLocale('zh_CN').extName.message);
  });
});

describe('A short-described maximum number of words in the package', () => {
  // Chrome Web Store for manifest description has 132 Hard Limit for Characters,
  // The time paper will be uploaded in a drag bag "The description field in manifest is too long".
  const CWS_DESCRIPTION_LIMIT = 132;

  it.each(['en', 'zh_CN'])('%s of extDescription No more than 132 characters', (locale) => {
    const description = readLocale(locale).extDescription.message;

    expect(description.length).toBeLessThanOrEqual(CWS_DESCRIPTION_LIMIT);
  });

  it.each(['en', 'zh_CN'])('%s of extName Non-empty', (locale) => {
    expect(readLocale(locale).extName.message.trim()).not.toBe('');
  });
});

describe('prepare-amo-metadata.mjs', () => {
  function run(notes?: string): Record<string, unknown> {
    const args = ['scripts/prepare-amo-metadata.mjs', '/tmp/amo-test.json'];

    if (notes !== undefined) {
      writeFileSync('/tmp/amo-notes-test.md', notes);
      args.push('/tmp/amo-notes-test.md');
    }

    execFileSync('node', args, { cwd: root });

    return JSON.parse(readFileSync('/tmp/amo-test.json', 'utf-8'));
  }

  it('Injection release notes To All Supported Languages', () => {
    const output = run('## Add\n\n- A function') as { version: { release_notes: Record<string, string> } };

    expect(Object.keys(output.version.release_notes).sort())
      .toEqual([...(metadata.supported_locales as string[])].sort());
    expect(output.version.release_notes['en-US']).toContain('A function');
  });

  it('release notes Use the background case for the time available', () => {
    const output = run('   ') as { version: { release_notes: Record<string, string> } };

    expect(output.version.release_notes['en-US']).toBe(metadata.version.release_notes['en-US']);
  });

  it('No pass notes Output is consistent with source file', () => {
    const output = run();

    expect(output).toEqual(metadata);
  });

  it('The remaining fields of the original document were fully preserved', () => {
    const output = run('notes') as Record<string, unknown>;

    expect(output.name).toEqual(metadata.name);
    expect(output.categories).toEqual(metadata.categories);
    expect((output.version as Record<string, unknown>).license).toBe('MIT');
  });
});
