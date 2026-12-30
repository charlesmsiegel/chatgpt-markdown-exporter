/**
 * Validation of localization links to construction products (issue #11 The line of return).
 *
 * Unit testing can only read source configuration; check directly here dist Unpacked under:
 *   - Every source code locale It’s all right _locales/<locale>/messages.json And not empty
 *   - manifest I’ve made a declaration default_locale
 *   - manifest of name / description / action.default_title use __MSG_ Placeholder
 *   - manifest All __MSG_ Quote in each locale of messages.json It’s all in there
 *
 * Usage:
 *   node scripts/verify-artifact-i18n.mjs [Product Directory...]
 * Check default when not sending directory dist/chrome-mv3 and dist/firefox-mv3.
 */
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MSG_REF = /__MSG_([A-Za-z0-9_]+)__/g;
const MSG_ONLY = /^__MSG_[A-Za-z0-9_]+__$/;

function collectMsgRefs(value, refs = new Set()) {
  if (typeof value === 'string') {
    for (const match of value.matchAll(MSG_REF)) {
      refs.add(match[1]);
    }
  }
  else if (Array.isArray(value)) {
    for (const item of value) {
      collectMsgRefs(item, refs);
    }
  }
  else if (value && typeof value === 'object') {
    for (const item of Object.values(value)) {
      collectMsgRefs(item, refs);
    }
  }

  return refs;
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf-8'));
}

async function expectedLocalesFromSource() {
  const localesDir = resolve(rootDir, 'src/locales');
  const files = await readdir(localesDir);

  return files
    .filter(name => name.endsWith('.json'))
    .map(name => name.replace(/\.json$/, ''))
    .sort();
}

/** returns the list of errors; empty arrays indicate pass */
export async function verifyArtifactI18n(artifactDir, expectedLocales) {
  const errors = [];
  const manifestPath = resolve(artifactDir, 'manifest.json');

  if (!existsSync(manifestPath)) {
    return [` Missing manifest.json: ${manifestPath}`];
  }

  let manifest;
  try {
    manifest = await readJson(manifestPath);
  }
  catch (error) {
    return [`manifest.json could not be parsed: ${error instanceof Error ? error.message : String(error)}`];
  }

  const defaultLocale = manifest.default_locale;

  if (typeof defaultLocale !== 'string' || !defaultLocale) {
    errors.push('Missing default_locale in a localized manifest');
  }
  else if (!expectedLocales.includes(defaultLocale)) {
    errors.push(`default_locale=${defaultLocale} has no matching source locale`);
  }

  for (const [label, value] of [
    ['name', manifest.name],
    ['description', manifest.description],
    ['action.default_title', manifest.action?.default_title],
  ]) {
    if (label === 'action.default_title' && manifest.action === undefined) {
      continue;
    }

    if (typeof value !== 'string' || !MSG_ONLY.test(value)) {
      errors.push(`manifest.${label} must use a __MSG_ placeholder. Found ${JSON.stringify(value)}`);
    }
  }

  const refs = [...collectMsgRefs(manifest)].sort();

  if (refs.length === 0) {
    errors.push('Manifest contains no localization placeholders');
  }

  for (const locale of expectedLocales) {
    const messagesPath = resolve(artifactDir, '_locales', locale, 'messages.json');

    if (!existsSync(messagesPath)) {
      errors.push(` Missing _locales/${locale}/messages.json`);
      continue;
    }

    let messages;
    try {
      messages = await readJson(messagesPath);
    }
    catch (error) {
      errors.push(`_locales/${locale}/messages.json could not be parsed: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    if (!messages || typeof messages !== 'object' || Object.keys(messages).length === 0) {
      errors.push(`_locales/${locale}/messages.json Empty `);
      continue;
    }

    for (const key of refs) {
      const message = messages[key]?.message;

      if (typeof message !== 'string' || message.trim() === '') {
        errors.push(`_locales/${locale}/messages.json is missing the message for ${key}`);
      }
    }
  }

  return errors;
}

async function main() {
  const args = process.argv.slice(2);
  const artifactDirs = args.length > 0
    ? args.map(arg => resolve(process.cwd(), arg))
    : [
        resolve(rootDir, 'dist/chrome-mv3'),
        resolve(rootDir, 'dist/firefox-mv3'),
      ];
  const expectedLocales = await expectedLocalesFromSource();
  let failed = false;

  for (const dir of artifactDirs) {
    const errors = await verifyArtifactI18n(dir, expectedLocales);

    if (errors.length > 0) {
      failed = true;
      console.error(`Localization validation failed: ${dir}`);

      for (const error of errors) {
        console.error(`  - ${error}`);
      }
    }
    else {
      console.log(`Localization validation passed: ${dir} (${expectedLocales.join(', ')})`);
    }
  }

  if (failed) {
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
