import { describe, it, expect } from 'vitest';
import {
  buildCurrentMarkdownFilename,
  buildCurrentZipFilename,
  buildMarkdownFilename,
  buildProjectMarkdownFilename,
  buildProjectZipFilename,
  buildZipFilename,
  dedupeNamedFiles,
  sanitizeDownloadPath,
} from './files.ts';

/* ------------------------------------------------------------------ */
/*  Filename builders                                                 */
/* ------------------------------------------------------------------ */

describe('buildMarkdownFilename', () => {
  it('Batch Export Date Prefixes ChatGPT/ directory', () => {
    expect(
      buildMarkdownFilename('Hello World', 'chat-1', new Date('2026-07-31T10:00:00Z')),
    ).toBe('ChatGPT/2026-07-31-Hello World.md');
  });

  it('Heading back when you’re free chatId', () => {
    expect(
      buildMarkdownFilename('   ', 'chat-1', new Date('2026-07-31T10:00:00Z')),
    ).toBe('ChatGPT/2026-07-31-chat-1.md');
  });

  it('Clears illegal filename characters', () => {
    expect(
      buildMarkdownFilename('a/b:c*d?', 'chat-1', new Date('2026-01-02T00:00:00Z')),
    ).toBe('ChatGPT/2026-01-02-abcd.md');
  });
});

describe('buildCurrentMarkdownFilename / buildCurrentZipFilename', () => {
  it('Current Session Markdown No directory prefix', () => {
    expect(buildCurrentMarkdownFilename('Hello', 'chat-1')).toBe('Hello.md');
  });

  it('Current Session ZIP - Yeah chatgpt- Prefix', () => {
    expect(buildCurrentZipFilename('Hello', 'chat-1')).toBe('chatgpt-Hello.zip');
  });

  it('Title: Back to the sky chatId', () => {
    expect(buildCurrentMarkdownFilename('', 'chat-1')).toBe('chat-1.md');
    expect(buildCurrentZipFilename('', 'chat-1')).toBe('chatgpt-chat-1.zip');
  });
});

describe('buildZipFilename', () => {
  it('Invalid Time Character Replace With -', () => {
    expect(buildZipFilename(new Date('2026-07-31T12:34:56.789Z')))
      .toBe('chatgpt-export-2026-07-31T12-34-56-789Z.zip');
  });
});

/* ------------------------------------------------------------------ */
/*  sanitizeDownloadPath                                              */
/* ------------------------------------------------------------------ */

describe('sanitizeDownloadPath', () => {
  it('Clear and maintain directory structure paragraph by paragraph', () => {
    expect(sanitizeDownloadPath('ChatGPT/a:b/c*d.md')).toBe('ChatGPT/ab/cd.md');
  });

  it('Drop empty segment (continuous slash) / First Slash)', () => {
    expect(sanitizeDownloadPath('/ChatGPT//a.md/')).toBe('ChatGPT/a.md');
  });

  it('All segments are empty back defaults', () => {
    expect(sanitizeDownloadPath('///')).toBe('download.txt');
  });

  it('Customly refunds', () => {
    expect(sanitizeDownloadPath('', 'conversation.md')).toBe('conversation.md');
  });
});

/* ------------------------------------------------------------------ */
/*  dedupeNamedFiles                                                  */
/* ------------------------------------------------------------------ */

describe('dedupeNamedFiles', () => {
  it('Keep it as it is and clear the path when you have no name', () => {
    expect(dedupeNamedFiles([{ filename: 'ChatGPT/a.md' }]))
      .toEqual([{ filename: 'ChatGPT/a.md' }]);
  });

  it('Press on rename (2) (3) Incremental, retain extension', () => {
    const result = dedupeNamedFiles([
      { filename: 'ChatGPT/a.md' },
      { filename: 'ChatGPT/a.md' },
      { filename: 'ChatGPT/a.md' },
    ]);

    expect(result.map(f => f.filename)).toEqual([
      'ChatGPT/a.md',
      'ChatGPT/a (2).md',
      'ChatGPT/a (3).md',
    ]);
  });

  it('Add afterfix to end without extension', () => {
    const result = dedupeNamedFiles([
      { filename: 'ChatGPT/noext' },
      { filename: 'ChatGPT/noext' },
    ]);

    expect(result.map(f => f.filename)).toEqual(['ChatGPT/noext', 'ChatGPT/noext (2)']);
  });

  it('Points in directory names are not considered extensions', () => {
    const result = dedupeNamedFiles([
      { filename: 'ChatGPT/a.b/c' },
      { filename: 'ChatGPT/a.b/c' },
    ]);

    expect(result.map(f => f.filename)).toEqual(['ChatGPT/a.b/c', 'ChatGPT/a.b/c (2)']);
  });

  it('Back when you’re cleared and you’re empty conversation.md, And get involved in the heavy', () => {
    const result = dedupeNamedFiles([
      { filename: '???' },
      { filename: '???' },
    ]);

    expect(result.map(f => f.filename)).toEqual(['conversation.md', 'conversation (2).md']);
  });

  it('Keep the rest of the entries', () => {
    const result = dedupeNamedFiles([
      { filename: 'a.md', content: 'x', data: 'base64' },
    ]);

    expect(result[0]).toEqual({ filename: 'a.md', content: 'x', data: 'base64' });
  });
});

/* ------------------------------------------------------------------ */
/*  Project product name (docs/dev/specs/project-export.md §5.1)              */
/* ------------------------------------------------------------------ */

describe('buildProjectMarkdownFilename', () => {
  const project = { id: 'g-p-aaa', name: 'My research project' };

  it('Create a table of contents by project name, and assets/ Same Layer', () => {
    expect(
      buildProjectMarkdownFilename(project, 'Hello World', 'chat-1', new Date('2026-11-24T10:00:00Z')),
    ).toBe('My research project/2026-11-24-Hello World.md');
  });

  it('Title Back session when you are free id', () => {
    expect(
      buildProjectMarkdownFilename(project, '   ', 'chat-1', new Date('2026-11-24T10:00:00Z')),
    ).toBe('My research project/2026-11-24-chat-1.md');
  });

  it('Item name is ”Longtime Back Project” id', () => {
    expect(
      buildProjectMarkdownFilename({ id: 'g-p-aaa', name: '  ' }, 'T', 'chat-1', new Date('2026-11-24T10:00:00Z')),
    ).toBe('g-p-aaa/2026-11-24-T.md');
  });

  it('Revert items when the project name is all composed of invalid characters id', () => {
    expect(
      buildProjectMarkdownFilename({ id: 'g-p-aaa', name: '***' }, 'T', 'chat-1', new Date('2026-11-24T10:00:00Z')),
    ).toBe('g-p-aaa/2026-11-24-T.md');
  });

  it('The name of the project and the illegal characters in the title were cleared and the directory is still only one layer', () => {
    const result = buildProjectMarkdownFilename(
      { id: 'g-p-aaa', name: 'a/b:c' },
      'd/e:f',
      'chat-1',
      new Date('2026-11-24T10:00:00Z'),
    );

    expect(result).toBe('abc/2026-11-24-def.md');
    expect(result.split('/')).toHaveLength(2);
  });
});

describe('buildProjectZipFilename', () => {
  it('With project name and time stamp', () => {
    expect(
      buildProjectZipFilename({ id: 'g-p-aaa', name: 'Research' }, new Date('2026-11-24T10:20:30.400Z')),
    ).toBe('chatgpt-project-Research-2026-11-24T10-20-30-400Z.zip');
  });

  it('Item name is ”Longtime Back Project” id', () => {
    expect(
      buildProjectZipFilename({ id: 'g-p-aaa', name: '' }, new Date('2026-11-24T10:20:30.400Z')),
    ).toBe('chatgpt-project-g-p-aaa-2026-11-24T10-20-30-400Z.zip');
  });

  it('The title of the same name was used dedupeNamedFiles Add Serial Number', () => {
    const date = new Date('2026-11-24T10:00:00Z');
    const project = { id: 'g-p-aaa', name: 'P' };
    const deduped = dedupeNamedFiles([
      { filename: buildProjectMarkdownFilename(project, 'Same', 'a', date) },
      { filename: buildProjectMarkdownFilename(project, 'Same', 'b', date) },
    ]);

    expect(deduped.map(file => file.filename)).toEqual([
      'P/2026-11-24-Same.md',
      'P/2026-11-24-Same (2).md',
    ]);
  });
});
