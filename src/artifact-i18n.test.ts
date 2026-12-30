import { describe, it, expect, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/* scripts/verify-artifact-i18n.mjs It’s the release process’s grade back line (issue #11):
 * Source level manifest-i18n.test.ts Can not get folder: %s: %s _locales Is it really there?. */

const script = resolve(process.cwd(), 'scripts/verify-artifact-i18n.mjs');
const tempDirs: string[] = [];

function makeArtifact(options: {
  manifest?: Record<string, unknown>;
  locales?: Record<string, Record<string, { message: string }>>;
} = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'artifact-i18n-'));
  tempDirs.push(dir);

  const manifest = options.manifest ?? {
    manifest_version: 3,
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    action: { default_title: '__MSG_extDefaultTitle__' },
  };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest));

  const locales = options.locales ?? {
    en: {
      extName: { message: 'Exporter' },
      extDescription: { message: 'Export chats' },
      extDefaultTitle: { message: 'Exporter' },
    },
    zh_CN: {
      extName: { message: 'Exporter' },
      extDescription: { message: 'Export Dialogue' },
      extDefaultTitle: { message: 'Exporter' },
    },
  };

  for (const [locale, messages] of Object.entries(locales)) {
    mkdirSync(join(dir, '_locales', locale), { recursive: true });
    writeFileSync(join(dir, '_locales', locale, 'messages.json'), JSON.stringify(messages));
  }

  return dir;
}

function run(dir: string): { ok: boolean; output: string } {
  try {
    const stdout = execFileSync(process.execPath, [script, dir], { encoding: 'utf-8' });
    return { ok: true, output: stdout };
  }
  catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${failed.stdout ?? ''}${failed.stderr ?? ''}` };
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('verify-artifact-i18n', () => {
  it('_locales and manifest Placeholder fully passes', () => {
    const result = run(makeArtifact());

    expect(result.ok).toBe(true);
    expect(result.output).toContain('validation passed');
  });

  it('Short of products _locales Time Failed', () => {
    const dir = makeArtifact({ locales: {} });
    const result = run(dir);

    expect(result.ok).toBe(false);
    expect(result.output).toContain('_locales/en/messages.json');
    expect(result.output).toContain('_locales/zh_CN/messages.json');
  });

  it('manifest Placeholder in locale Failed when missing', () => {
    const dir = makeArtifact({
      locales: {
        en: {
          extName: { message: 'Exporter' },
          extDescription: { message: 'Export chats' },
          extDefaultTitle: { message: 'Exporter' },
        },
        zh_CN: {
          extName: { message: 'Exporter' },
          extDescription: { message: 'Export Dialogue' },
        },
      },
    });
    const result = run(dir);

    expect(result.ok).toBe(false);
    expect(result.output).toContain('zh_CN');
    expect(result.output).toContain('extDefaultTitle');
  });

  it('manifest Hard Encoding of Names instead of __MSG_ Time Failed', () => {
    const dir = makeArtifact({
      manifest: {
        manifest_version: 3,
        name: 'ChatGPT Markdown Exporter',
        description: '__MSG_extDescription__',
        default_locale: 'en',
        action: { default_title: '__MSG_extDefaultTitle__' },
      },
    });
    const result = run(dir);

    expect(result.ok).toBe(false);
    expect(result.output).toContain('manifest.name');
  });

  it('Missing default_locale Time Failed', () => {
    const dir = makeArtifact({
      manifest: {
        manifest_version: 3,
        name: '__MSG_extName__',
        description: '__MSG_extDescription__',
        action: { default_title: '__MSG_extDefaultTitle__' },
      },
    });
    const result = run(dir);

    expect(result.ok).toBe(false);
    expect(result.output).toContain('default_locale');
  });
});
