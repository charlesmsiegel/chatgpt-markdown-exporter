import { describe, it, expect } from 'vitest';
import { buildDownloadMessage } from './download.ts';
import { isDownloadMessage, isNamedTextFile, isNamedZipEntry } from './messages.ts';

describe('buildDownloadMessage', () => {
  it('Download directly when a single session is held without binary resources .md', () => {
    const message = buildDownloadMessage(
      [{ filename: 'ChatGPT/2026-07-31-Hello.md', content: '# Hello' }],
      'chatgpt-export.zip',
    );

    expect(message).toEqual({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: '2026-07-31-Hello.md', content: '# Hello' },
      saveAs: true,
    });
  });

  it('Current Session (ZIP The filename remains unchanged when the inside is paved) directly downloaded', () => {
    const message = buildDownloadMessage(
      [{ filename: 'Hello.md', content: '# Hello' }],
      'chatgpt-Hello.zip',
    );

    expect(message).toEqual({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'Hello.md', content: '# Hello' },
      saveAs: true,
    });
  });

  it('Packing while a single session contains pictures ZIP', () => {
    const files = [
      { filename: 'ChatGPT/Hello.md', content: '![image](assets/a.png)' },
      { filename: 'ChatGPT/assets/a.png', content: '', data: 'data:image/png;base64,AAAA' },
    ];

    expect(buildDownloadMessage(files, 'chatgpt-export.zip')).toEqual({
      type: 'DOWNLOAD_ZIP',
      filename: 'chatgpt-export.zip',
      files,
      saveAs: true,
    });
  });

  it('Pack multiple sessions ZIP', () => {
    const files = [
      { filename: 'ChatGPT/a.md', content: 'a' },
      { filename: 'ChatGPT/b.md', content: 'b' },
    ];

    expect(buildDownloadMessage(files, 'chatgpt-export.zip')).toEqual({
      type: 'DOWNLOAD_ZIP',
      filename: 'chatgpt-export.zip',
      files,
      saveAs: true,
    });
  });

  it('data Also count binary resources for empty strings, and still pack ZIP', () => {
    const files = [{ filename: 'ChatGPT/a.md', content: 'a', data: '' }];

    expect(buildDownloadMessage(files, 'chatgpt-export.zip').type).toBe('DOWNLOAD_ZIP');
  });

  it('Return when no files are available ZIP Message, by background Uniquely reporting errors', () => {
    expect(buildDownloadMessage([], 'chatgpt-export.zip')).toEqual({
      type: 'DOWNLOAD_ZIP',
      filename: 'chatgpt-export.zip',
      files: [],
      saveAs: true,
    });
  });

  it('saveAs Passage', () => {
    const message = buildDownloadMessage(
      [{ filename: 'a.md', content: 'a' }],
      'chatgpt-export.zip',
      false,
    );

    expect(message.saveAs).toBe(false);
  });

  // background Only admit it isDownloadMessage, And it’s used separately isNamedTextFile / isNamedZipEntry Verify Load,
  // It’s locked in the inter-module contract to avoid changing the message structure background Quietly refuses to download.
  it('The resulting message passes background Validation', () => {
    const markdown = buildDownloadMessage(
      [{ filename: 'ChatGPT/Hello.md', content: '# Hello' }],
      'chatgpt-export.zip',
    );
    const zip = buildDownloadMessage(
      [
        { filename: 'ChatGPT/Hello.md', content: '# Hello' },
        { filename: 'ChatGPT/assets/a.png', content: '', data: 'data:image/png;base64,AAAA' },
      ],
      'chatgpt-export.zip',
    );

    expect(isDownloadMessage(markdown)).toBe(true);
    expect(markdown.type === 'DOWNLOAD_MARKDOWN' && isNamedTextFile(markdown.file)).toBe(true);
    expect(isDownloadMessage(zip)).toBe(true);
    expect(zip.type === 'DOWNLOAD_ZIP' && zip.files.every(isNamedZipEntry)).toBe(true);
  });
});
