/**
 * - Put it on AMO Submit required multilingual metadata and“Update on current version”Merge Output.
 *
 * Use: web-ext sign --amo-metadata  Need a inclusion  version.release_notes of JSON,
 * And release notes From GitHub Release (by draft Tasks generate_release_notes generate).
 * Here AMO The updated notes are consistent with the actual releases and do not need to be repeated in the warehouse.
 *
 * Usage:
 *   node scripts/prepare-amo-metadata.mjs <Output Path> [release-notes File]
 *
 * Not provided release-notes Use for files amo-metadata.json The ”Direct” case.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(rootDir, 'amo-metadata.json');

const [outputArg, notesPath] = process.argv.slice(2);

if (!outputArg) {
  console.error('Usage: node scripts/prepare-amo-metadata.mjs <Output Path> [release-notes File]');
  process.exit(1);
}

const metadata = JSON.parse(await readFile(sourcePath, 'utf-8'));

if (notesPath) {
  const notes = (await readFile(resolve(notesPath), 'utf-8')).trim();

  if (notes) {
    // supported_locales Each of these languages must be included in the same note,
    // Otherwise AMO The old version of the note will be retained.
    const locales = metadata.supported_locales ?? Object.keys(metadata.summary ?? {});

    if (locales.length === 0) {
      console.error('Missing supported_locales in amo-metadata.json');
      process.exit(1);
    }

    metadata.version = {
      ...metadata.version,
      release_notes: Object.fromEntries(locales.map(locale => [locale, notes])),
    };

    console.log(`release_notes Injected ${locales.join(', ')} (${notes.length} characters)`);
  }
  else {
    console.log('No release notes supplied. Using the defaults in amo-metadata.json.');
  }
}

const outputPath = resolve(process.cwd(), outputArg);
await writeFile(outputPath, `${JSON.stringify(metadata, null, 2)}\n`);

console.log(` Generated ${outputPath}`);
