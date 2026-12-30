import { describe, it, expect } from 'vitest';
import { t } from '../i18n';
import type {
  ConversationContent,
  ConversationNode,
  ConversationNodeMessage,
  ConversationResult,
} from '../shared/chatgpt-types';
import { conversationToMarkdown, type MarkdownOptions } from './conversation-to-markdown.ts';
import { countLines, countWords } from './stats.ts';

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

const baseOptions: MarkdownOptions = {
  includeFrontmatter: true,
  includeTimestamps: false,
  timestamp24h: true,
  fenceMessages: false,
};

const metadata = {
  sourceUrl: 'https://chatgpt.com/c/test-conversation',
  exportedAt: '2026-01-01T00:00:00.000Z',
};

function createMessage(
  role: ConversationNodeMessage['author']['role'],
  content: ConversationContent,
  overrides: Partial<ConversationNodeMessage> = {},
): ConversationNodeMessage {
  return {
    id: `${role}-message`,
    author: { role, name: role === 'tool' ? 'test' : undefined },
    content,
    recipient: role === 'system' ? 'system' : 'all',
    metadata: {},
    ...overrides,
  };
}

function createConversation(messages: ConversationNodeMessage[]): ConversationResult {
  return {
    id: 'test-conversation',
    title: 'Test Conversation',
    model: 'gpt-4',
    modelSlug: 'gpt-4',
    createTime: 0,
    updateTime: 0,
    conversationNodes: messages.map(
      (message): ConversationNode => ({ id: message.id, children: [], message }),
    ),
  };
}

function createToolImageMessage(): ConversationNodeMessage {
  return createMessage('tool', { content_type: 'execution_output', text: '' }, {
    metadata: {
      aggregate_result: {
        messages: [{ message_type: 'image', image_url: 'https://example.com/img.png' }],
      },
    },
  });
}

/** Lord fixture: user + assistant + system (Should be filtered)+ tool Annex (to be included in)) */
function createFixture(): ConversationResult {
  return createConversation([
    createMessage('user', { content_type: 'text', parts: ['Hello world'] }),
    createMessage('assistant', { content_type: 'text', parts: ['\u4f60\u597d\u4e16\u754c'] }),
    createMessage('system', { content_type: 'text', parts: ['system message'] }),
    createToolImageMessage(),
  ]);
}

const authorChatGPT = t('markdown.authorChatGPT');
const authorUser = t('markdown.authorUser');
const authorPlugin = t('markdown.authorPlugin');

/** Lord fixture Text (normalize Not after 4+ Line-to-line line-to-line, same as original) */
const expectedBody = [
  '---',
  `## ${authorUser}`,
  'Hello world',
  '---',
  `## ${authorChatGPT}`,
  '\u4f60\u597d\u4e16\u754c',
  '---',
  `## ${authorPlugin} (test)`,
  '![image](https://example.com/img.png)',
].join('\n\n');

/** Extract frontmatter Fields (excluding --- Split Lines) */
function extractFrontmatter(output: string): Record<string, string> {
  const lines = output.split('\n');
  const fields: Record<string, string> = {};
  const end = lines.indexOf('---', 1);
  for (const line of lines.slice(1, end)) {
    const colon = line.indexOf(':');
    fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return fields;
}

/** Extract frontmatter Subsequent body (i.e., objects not included in the statistics) # title Okay) */
function extractBody(output: string): string {
  const bodyStart = output.indexOf('# ');
  return output.slice(output.indexOf('\n', bodyStart) + 1).replace(/^\n/, '');
}

/* ------------------------------------------------------------------ */
/*  Tests — frontmatter stats fields                                  */
/* ------------------------------------------------------------------ */

describe('conversationToMarkdown frontmatter stats', () => {
  it('adds word_count / line_count / message_count matching the body', () => {
    const output = conversationToMarkdown(createFixture(), baseOptions, metadata);
    const fields = extractFrontmatter(output);

    expect(fields).toMatchObject({
      word_count: String(countWords(expectedBody)),
      line_count: String(countLines(expectedBody)),
      message_count: '3',
    });
  });

  it('message_count equals the number of rendered message blocks (---)', () => {
    const output = conversationToMarkdown(createFixture(), baseOptions, metadata);
    const blockCount = (extractBody(output).match(/^---$/gm) ?? []).length;

    expect(blockCount).toBe(3);
    expect(Number(extractFrontmatter(output).message_count)).toBe(blockCount);
  });

  it('excludes system messages from message_count', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['Hello'] }),
      createMessage('system', { content_type: 'text', parts: ['system message'] }),
      createMessage('assistant', { content_type: 'text', parts: ['Hi'] }),
    ]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);

    expect(extractFrontmatter(output).message_count).toBe('2');
  });

  it('includes tool messages rendered with an image', () => {
    const conversation = createConversation([createToolImageMessage()]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);
    const fields = extractFrontmatter(output);

    expect(fields.message_count).toBe('1');
    expect(extractBody(output)).toContain('![image](https://example.com/img.png)');
  });

  it('excludes messages with an empty body (empty tether_browsing_display)', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['Hello'] }),
      createMessage('assistant', { content_type: 'tether_browsing_display' }),
    ]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);

    expect(extractFrontmatter(output).message_count).toBe('1');
  });

  it('keeps message_count unchanged when fenced blocks are enabled', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['Problem'] }),
      createMessage('assistant', { content_type: 'text', parts: ['Answer'] }),
    ]);

    const plain = conversationToMarkdown(conversation, baseOptions, metadata);
    const fenced = conversationToMarkdown(
      conversation,
      { ...baseOptions, fenceMessages: true },
      metadata,
    );

    expect(extractFrontmatter(fenced).message_count).toBe('2');
    expect(extractFrontmatter(fenced).message_count)
      .toBe(extractFrontmatter(plain).message_count);
    // The official form is changed, or this will be the case because there’s no fence on either side"via"
    expect(extractBody(fenced)).toContain('```text');
    expect(extractBody(plain)).not.toContain('```text');
  });

  it('When exporting frontmatter Write project and project_id', () => {
    const output = conversationToMarkdown(
      createConversation([createMessage('user', { content_type: 'text', parts: ['hi'] })]),
      baseOptions,
      { ...metadata, project: { id: 'g-p-aaa', name: 'Research "A"' } },
    );

    expect(output).toContain('project: "Research \\"A\\""');
    expect(output).toContain('project_id: "g-p-aaa"');
    // Location: Stay close source, is located in model Before
    expect(output.indexOf('project:')).toBeGreaterThan(output.indexOf('source:'));
    expect(output.indexOf('project:')).toBeLessThan(output.indexOf('model:'));
  });

  it('Non-project export does not occur project field', () => {
    const output = conversationToMarkdown(createFixture(), baseOptions, metadata);

    expect(output).not.toContain('project:');
    expect(output).not.toContain('project_id:');
  });

  it('outputs nothing stat-related and stays byte-identical when includeFrontmatter is false', () => {
    const output = conversationToMarkdown(
      createFixture(),
      { ...baseOptions, includeFrontmatter: false },
      metadata,
    );

    expect(output).toBe(`# Test Conversation\n\n${expectedBody}\n`);
    expect(output).not.toContain('word_count');
    expect(output).not.toContain('line_count');
    expect(output).not.toContain('message_count');
  });
});

/* ------------------------------------------------------------------ */
/*  Tests — counting across locales                                    */
/* ------------------------------------------------------------------ */

describe('conversationToMarkdown word counting', () => {
  it('counts a pure-Chinese conversation', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['\u4f60\u597d\u4e16\u754c'] }),
      createMessage('assistant', { content_type: 'text', parts: ['\u8c22\u8c22'] }),
    ]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);
    const body = extractBody(output);

    expect(extractFrontmatter(output).word_count).toBe(String(countWords(body)));
    expect(extractFrontmatter(output).line_count).toBe(String(countLines(body)));
  });

  it('counts a pure-English conversation', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['Hello world'] }),
      createMessage('assistant', { content_type: 'text', parts: ['Good morning'] }),
    ]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);
    const body = extractBody(output);

    expect(extractFrontmatter(output).word_count).toBe(String(countWords(body)));
    expect(extractFrontmatter(output).line_count).toBe(String(countLines(body)));
  });

  it('counts a mixed Chinese-English conversation', () => {
    const conversation = createConversation([
      createMessage('user', { content_type: 'text', parts: ['Hello\u4e16\u754c'] }),
      createMessage('assistant', { content_type: 'text', parts: ['\u597d\u7684\uff0clet me check'] }),
    ]);
    const output = conversationToMarkdown(conversation, baseOptions, metadata);
    const body = extractBody(output);

    expect(extractFrontmatter(output).word_count).toBe(String(countWords(body)));
    expect(extractFrontmatter(output).line_count).toBe(String(countLines(body)));
  });
});
