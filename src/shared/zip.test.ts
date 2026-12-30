import { describe, it, expect } from 'vitest';
import { buildZipBlob, buildZipBlobFromEntries } from './zip.ts';

/* buildZipBlob / buildZipBlobFromEntries is background Only used ZIP The entrance,
 * Only verify here“Blob Form + The contents were actually in the compressor package”, Bytes Formatting By zip-core.test.ts Overwrite. */

function readText(buffer: ArrayBuffer): string {
  return new TextDecoder('latin1').decode(new Uint8Array(buffer));
}

describe('buildZipBlob', () => {
  it('return application/zip Type Blob', () => {
    const blob = buildZipBlob([{ filename: 'a.txt', content: 'hello' }]);

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/zip');
  });

  it('Writing filename and text content', async () => {
    const blob = buildZipBlob([{ filename: 'ChatGPT/a.md', content: 'hello world' }]);
    const text = readText(await blob.arrayBuffer());

    expect(text).toContain('ChatGPT/a.md');
    expect(text).toContain('hello world');
  });

  it('Empty File List still gives valid output ZIP (EOFC Records)', async () => {
    const blob = buildZipBlob([]);
    const text = readText(await blob.arrayBuffer());

    expect(text.startsWith('PK')).toBe(true);
  });
});

describe('buildZipBlobFromEntries', () => {
  it('Text Packs with Binary Entry', async () => {
    const blob = buildZipBlobFromEntries([
      { filename: 'a.md', content: 'markdown body' },
      { filename: 'assets/a.png', content: '', data: 'aGk=' },
    ]);
    const text = readText(await blob.arrayBuffer());

    expect(text).toContain('a.md');
    expect(text).toContain('markdown body');
    expect(text).toContain('assets/a.png');
    // base64('hi') The original bytes to be released should appear in the compression package (no compression storage))
    expect(text).toContain('hi');
  });

  it('data - Yeah data URL Only after comma for prefix', async () => {
    const blob = buildZipBlobFromEntries([
      { filename: 'a.png', content: '', data: 'data:image/png;base64,aGk=' },
    ]);
    const text = readText(await blob.arrayBuffer());

    expect(text).toContain('hi');
    expect(text).not.toContain('image/png');
  });

  it('data  To the pure  base64 (It’s also normal to decode without prefix', async () => {
    const blob = buildZipBlobFromEntries([
      { filename: 'a.png', content: '', data: 'aGk=' },
    ]);

    expect(readText(await blob.arrayBuffer())).toContain('hi');
  });

  it('data Priority content (Binary Entry content Empty string)', async () => {
    const blob = buildZipBlobFromEntries([
      { filename: 'a.bin', content: 'ignored-text', data: 'aGk=' },
    ]);
    const text = readText(await blob.arrayBuffer());

    expect(text).toContain('hi');
  });
});
