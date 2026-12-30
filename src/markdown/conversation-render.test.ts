import { describe, it, expect } from 'vitest';
import { t } from '../i18n';
import type {
  ConversationContent,
  ConversationNode,
  ConversationNodeMessage,
  ConversationResult,
} from '../shared/chatgpt-types';
import type { MarkdownOptions } from './conversation-to-markdown.ts';
import { conversationToMarkdown } from './conversation-to-markdown.ts';

/* This document overwrites conversation-to-markdown Render branch (type of content) → Markdown Snippet).
 * frontmatter Statistical fields by conversation-to-markdown.test.ts Cover, and the two complement each other. */

const options = {
  includeFrontmatter: false,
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
    id: `${role}-${Math.random().toString(36).slice(2, 8)}`,
    author: { role },
    content,
    recipient: 'all',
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

/** Remove the title line and keep only the text */
function bodyWith(conversation: ConversationResult, renderOptions: MarkdownOptions): string {
  const output = conversationToMarkdown(conversation, renderOptions, metadata);
  return output.slice(output.indexOf('\n\n') + 2);
}

function bodyOf(conversation: ConversationResult): string {
  return bodyWith(conversation, options);
}

function renderOne(message: ConversationNodeMessage): string {
  return bodyOf(createConversation([message]));
}

/* ------------------------------------------------------------------ */
/*  Content Type Rendering                                                       */
/* ------------------------------------------------------------------ */

describe('Content Type → Markdown', () => {
  it('text Multiple types part Connect with a line break', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['a', 'b'] }));

    expect(body).toContain('a\nb');
  });

  it('text Type parts Output empty text when missing (the message is skipped))', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: undefined as unknown as string[] }));

    expect(body.trim()).toBe('');
  });

  it('code Type renders as language-related fence code blocks', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'code', text: 'const a = 1;' }));

    expect(body).toContain(t('markdown.codeLabel'));
    expect(body).toContain('```\nconst a = 1;\n```');
  });

  it('execution_output Rendering without a chart Result Code Block', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'execution_output', text: '42' }, {
      metadata: { aggregate_result: { messages: [] } },
    }));

    expect(body).toContain(t('markdown.resultLabel'));
    expect(body).toContain('```\n42\n```');
  });

  it('execution_output Only image references are rendered when drawing maps', () => {
    const body = renderOne(createMessage('tool', { content_type: 'execution_output', text: '' }, {
      metadata: {
        aggregate_result: {
          messages: [{ message_type: 'image', image_url: 'assets/a.png' }],
        },
      },
    }));

    expect(body).toContain('![image](assets/a.png)');
    expect(body).not.toContain(t('markdown.resultLabel'));
  });

  it('tether_quote Render as Reference Block', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'tether_quote',
      title: 'Reference Title',
      text: 'Quote Body',
    }));

    expect(body).toContain('> Reference Title');
  });

  it('tether_quote Only text Time text', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'tether_quote',
      text: 'Only text',
    }));

    expect(body).toContain('> Only text');
  });

  it('tether_browsing_display Rendering Source Link List', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'tether_browsing_display' }, {
      metadata: {
        _cite_metadata: {
          metadata_list: [
            { title: 'Source I', url: 'https://a.example' },
            { title: 'Source II', url: 'https://b.example' },
          ],
        },
      },
    }));

    expect(body).toContain('> [Source I](https://a.example)');
    expect(body).toContain('> [Source II](https://b.example)');
  });

  it('tether_browsing_display Do not output content without metadata', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'tether_browsing_display' }));

    expect(body.trim()).toBe('');
  });

  it('tether_browsing_display Do not output content when metadata are empty arrays', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'tether_browsing_display' }, {
      metadata: { _cite_metadata: { metadata_list: [] } },
    }));

    expect(body.trim()).toBe('');
  });

  it('Unknown content_type Output placeholder hint instead of discarding messages', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'totally_new_type' }));

    expect(body).toContain('totally_new_type');
  });
});

/* ------------------------------------------------------------------ */
/*  multimodal_text                                                   */
/* ------------------------------------------------------------------ */

describe('multimodal_text render', () => {
  it('String-sent output by text', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: ['Normal Text'],
    }));

    expect(body).toContain('Normal Text');
  });

  it('image_asset_pointer Render as Picture Reference', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'assets/x.png' }],
    }));

    expect(body).toContain('![image](assets/x.png)');
  });

  it('audio_transcription Render as Audio Tags with Text', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: [{ content_type: 'audio_transcription', text: 'Transcript' }],
    }));

    expect(body).toContain(`[${t('markdown.audioLabel')}] Transcript`);
  });

  it('- Yeah asset_pointer , and then select the attachment to the list name / filename / file_name', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: [
        { content_type: 'file', asset_pointer: 'assets/1.pdf', name: 'report.pdf' },
        { content_type: 'file', asset_pointer: 'assets/2.pdf', filename: 'second.pdf' },
        { content_type: 'file', asset_pointer: 'assets/3.pdf', file_name: 'third.pdf' },
      ],
    }));

    expect(body).toContain('[report.pdf](assets/1.pdf)');
    expect(body).toContain('[second.pdf](assets/2.pdf)');
    expect(body).toContain('[third.pdf](assets/3.pdf)');
  });

  it('- Yeah asset_pointer But back when you’re not named attachment', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: [{ content_type: 'file', asset_pointer: 'assets/x.bin' }],
    }));

    expect(body).toContain('[attachment](assets/x.bin)');
  });

  it('None asset_pointer Output does not support hint when no known type is available', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'multimodal_text',
      parts: [{ content_type: 'mystery_part' }],
    }));

    expect(body).toContain(t('markdown.unsupportedMultimodal', { type: 'mystery_part' }));
  });
});

/* ------------------------------------------------------------------ */
/*  References / Footnote / Formula                                                 */
/* ------------------------------------------------------------------ */

describe('content_references Replace', () => {
  const base = 'see ￼ for details';

  it('grouped_webpages Replace with a link with an additional source', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: [base] }, {
      metadata: {
        content_references: [{
          type: 'grouped_webpages',
          matched_text: '￼',
          items: [{
            title: 'Main source',
            url: 'https://main.example',
            attribution: 'main.example',
            supporting_websites: [{
              title: 'Additional source',
              url: 'https://extra.example',
              attribution: 'extra.example',
            }],
          }],
        }],
      },
    }));

    expect(body).toContain('[main.example](https://main.example)');
    expect(body).toContain('[extra.example](https://extra.example)');
  });

  it('grouped_webpages no items replace with alt Text', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: [base] }, {
      metadata: {
        content_references: [{
          type: 'grouped_webpages',
          matched_text: '￼',
          alt: 'Alternative text',
        }],
      },
    }));

    expect(body).toContain('Alternative text');
  });

  it('Replace Other Types with alt Text', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: [base] }, {
      metadata: {
        content_references: [{
          type: 'sources_footnote_marker',
          matched_text: '￼',
          alt: 'Angular Cursor',
        }],
      },
    }));

    expect(body).toContain('Angular Cursor');
  });

  it('matched_text Missing references ignored', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['Original'] }, {
      metadata: {
        content_references: [{ type: 'grouped_webpages', alt: 'It’s not supposed to happen' }],
      },
    }));

    expect(body).toContain('Original');
    expect(body).not.toContain('It’s not supposed to happen');
  });

  it('Long matched_text Replace first-in-time with priority. Avoid short-string matchmaking', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['ab'] }, {
      metadata: {
        content_references: [
          { type: 'other', matched_text: 'a', alt: 'A' },
          { type: 'other', matched_text: 'ab', alt: 'AB' },
        ],
      },
    }));

    expect(body).toContain('AB');
  });

  it('sources_footnote Type Skip Replace (dealing with footnotes))', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['Text ￼'] }, {
      metadata: {
        content_references: [{
          type: 'sources_footnote',
          matched_text: '￼',
          alt: 'It’s not supposed to happen',
        }],
      },
    }));

    expect(body).toContain('Text ￼');
  });

  it('All-angle spaces and special hyphens are unified before matching', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['a b'] }, {
      metadata: {
        content_references: [{ type: 'other', matched_text: 'a\u00a0b', alt: 'Hit' }],
      },
    }));

    expect(body).toContain('Hit');
  });
});

describe('citations Footnote', () => {
  it('Replace an angle sign and add footnote definition to the call reference', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['Conclusions〖1†(source)〗'],
    }, {
      metadata: {
        citations: [{
          metadata: {
            extra: { cited_message_idx: 1, evidence_text: 'evidence' },
            title: 'Title',
            url: 'https://source.example',
          },
        }],
      },
    }));

    expect(body).toContain('[^1]');
    expect(body).toContain('[^1]: [Title](https://source.example)');
  });

  it('It was quoted but not URL Only output title', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['Conclusions〖1†(source)〗'],
    }, {
      metadata: {
        citations: [{
          metadata: {
            extra: { cited_message_idx: 1, evidence_text: 'evidence' },
            title: 'Unlinked Title',
          },
        }],
      },
    }));

    expect(body).toContain('[^1]: Unlinked Title');
  });

  it('No quotes title Use of time No title Placed', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['Conclusions〖1†(source)〗'],
    }, {
      metadata: {
        citations: [{ metadata: { extra: { cited_message_idx: 1, evidence_text: 'e' } } }],
      },
    }));

    expect(body).toContain('No title');
  });

  it('No match found citation Keep original agular sign', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['Conclusions〖9†(missing)〗'],
    }, {
      metadata: {
        citations: [{
          metadata: { extra: { cited_message_idx: 1, evidence_text: 'e' }, title: 'T' },
        }],
      },
    }));

    expect(body).toContain('〖9†(missing)〗');
  });

  it('Footnotes are only exported once when reciting the same number', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['One〖1†(a)〗 Two〖1†(b)〗'],
    }, {
      metadata: {
        citations: [{
          metadata: {
            extra: { cited_message_idx: 1, evidence_text: 'e' },
            title: 'T',
            url: 'https://s.example',
          },
        }],
      },
    }));

    const definitions = body.match(/\[\^1\]:/g) ?? [];
    expect(definitions).toHaveLength(1);
  });

  it('citations Do not change text when empty arrays', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['Conclusions〖1†(source)〗'],
    }, { metadata: { citations: [] } }));

    expect(body).toContain('〖1†(source)〗');
  });
});

describe('Mathematical formulas should be unified', () => {
  it('Interline Formula \\[...\\] Convert to $$ Package', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['\\[x^2\\]'],
    }));

    expect(body).toContain('$$ x^2 $$');
  });

  it('Inline Formula \\(..\\) Convert to $ Package', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['\\(y\\)'],
    }));

    expect(body).toContain('$y$');
  });

  it('Keep the formula volume in the code block as it is', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['```\n\\(not math\\)\n```'],
    }));

    expect(body).toContain('\\(not math\\)');
  });

  it('The formula volume within the line code remains as it is', () => {
    const body = renderOne(createMessage('assistant', {
      content_type: 'text',
      parts: ['`\\(also not math\\)`'],
    }));

    expect(body).toContain('`\\(also not math\\)`');
  });

  it('user Messages are not mathematically and quoted for conversion', () => {
    const body = renderOne(createMessage('user', {
      content_type: 'text',
      parts: ['\\(keep\\)'],
    }));

    expect(body).toContain('\\(keep\\)');
  });
});

/* ------------------------------------------------------------------ */
/*  Message filter and layout                                                   */
/* ------------------------------------------------------------------ */

describe('Message Filter & & & & Layout', () => {
  it('Filter visually_hidden / thoughts / reasoning_recap', () => {
    const body = bodyOf(createConversation([
      createMessage('assistant', { content_type: 'text', parts: ['Visible'] }),
      createMessage('assistant', { content_type: 'text', parts: ['Hide'] }, {
        metadata: { is_visually_hidden_from_conversation: true },
      }),
      createMessage('assistant', { content_type: 'thoughts', thoughts: [] }),
      createMessage('assistant', { content_type: 'reasoning_recap', content: 'recap' }),
    ]));

    expect(body).toContain('Visible');
    expect(body).not.toContain('Hide');
    expect(body).not.toContain('recap');
  });

  it('Filter recipient Not all Messages (e.g. browser tool intermediate))', () => {
    const body = bodyOf(createConversation([
      createMessage('assistant', { content_type: 'text', parts: ['Final answer'] }, { recipient: 'all' }),
      createMessage('assistant', { content_type: 'text', parts: ['Intermediate'] }, { recipient: 'browser' }),
    ]));

    expect(body).toContain('Final answer');
    expect(body).not.toContain('Intermediate');
  });

  it('tool Messages are only rendered with maps or polymorphs', () => {
    const body = bodyOf(createConversation([
      createMessage('tool', { content_type: 'text', parts: ['Tool text'] }, { recipient: 'all' }),
      createMessage('tool', { content_type: 'execution_output', text: 'Text Output' }, { recipient: 'all' }),
    ]));

    expect(body).not.toContain('Tool text');
    expect(body).not.toContain('Text Output');
  });

  it('tool Message Rendering While Pictures', () => {
    const body = bodyOf(createConversation([
      createMessage('tool', { content_type: 'execution_output', text: '' }, {
        recipient: 'all',
        metadata: {
          aggregate_result: { messages: [{ message_type: 'image', image_url: 'assets/t.png' }] },
        },
      }),
    ]));

    expect(body).toContain('![image](assets/t.png)');
  });

  it('no message Do not create a message block, or an empty node with content', () => {
    const conversation = createConversation([
      createMessage('assistant', { content_type: 'text', parts: ['   '] }),
    ]);
    conversation.conversationNodes.push({ id: 'empty', children: [] });

    const output = conversationToMarkdown(conversation, options, metadata);

    expect(output).not.toContain('## ');
  });

  it('tool Author ’s name with brackets suffix, none name Only output role names', () => {
    const withName = bodyOf(createConversation([
      createMessage('tool', { content_type: 'multimodal_text', parts: ['x'] }, {
        author: { role: 'tool', name: 'python' },
      }),
    ]));
    const withoutName = bodyOf(createConversation([
      createMessage('tool', { content_type: 'multimodal_text', parts: ['x'] }, {
        author: { role: 'tool' },
      }),
    ]));

    expect(withName).toContain(`${t('markdown.authorPlugin')} (python)`);
    expect(withoutName).toContain(`## ${t('markdown.authorPlugin')}\n`);
  });

  it('Do not output reference line when timetamp switch closes', () => {
    const body = renderOne(createMessage('assistant', { content_type: 'text', parts: ['x'] }, {
      create_time: 1700000000,
    }));

    expect(body).not.toContain('> ');
  });

  it('Output time line on timetamp start', () => {
    const output = conversationToMarkdown(
      createConversation([
        createMessage('assistant', { content_type: 'text', parts: ['x'] }, { create_time: 1700000000 }),
      ]),
      { ...options, includeTimestamps: true },
      metadata,
    );

    expect(output).toMatch(/> \d{2}:\d{2}/);
  });

  it('Time stamp on but no news create_time Do not output time line', () => {
    const output = conversationToMarkdown(
      createConversation([
        createMessage('assistant', { content_type: 'text', parts: ['x'] }),
      ]),
      { ...options, includeTimestamps: true },
      metadata,
    );

    expect(output).not.toContain('> ');
  });

  it('12 Hourly Timetamps AM/PM', () => {
    const output = conversationToMarkdown(
      createConversation([
        createMessage('assistant', { content_type: 'text', parts: ['x'] }, { create_time: 1700000000 }),
      ]),
      { ...options, includeTimestamps: true, timestamp24h: false },
      metadata,
    );

    expect(output).toMatch(/AM|PM/i);
  });

  it('Consumed continuous lines to a maximum of two empty lines', () => {
    const output = conversationToMarkdown(
      createConversation([
        createMessage('assistant', { content_type: 'text', parts: ['a\n\n\n\n\nb'] }),
      ]),
      options,
      metadata,
    );

    expect(output).not.toMatch(/\n{4,}/);
  });

  it('CRLF  And it’s been converted  LF', () => {
    const output = conversationToMarkdown(
      createConversation([
        createMessage('assistant', { content_type: 'text', parts: ['a\r\nb'] }),
      ]),
      options,
      metadata,
    );

    expect(output).not.toContain('\r');
  });
});

/* ------------------------------------------------------------------ */
/*  Frontmatter                                                        */
/* ------------------------------------------------------------------ */

describe('frontmatter', () => {
  const conversation = createConversation([
    createMessage('user', { content_type: 'text', parts: ['hi'] }),
  ]);

  it('Organisation frontmatter Timeout YAML Head & Fields', () => {
    const output = conversationToMarkdown(
      conversation,
      { ...options, includeFrontmatter: true },
      metadata,
    );

    expect(output.startsWith('---\n')).toBe(true);
    expect(output).toContain('title: "Test Conversation"');
    expect(output).toContain('source: "https://chatgpt.com/c/test-conversation"');
    expect(output).toContain('exported_at: "2026-01-01T00:00:00.000Z"');
  });

  it('_Other Organiser frontmatter , and then start directly with the title', () => {
    const output = conversationToMarkdown(conversation, options, metadata);

    expect(output.startsWith('# Test Conversation')).toBe(true);
    expect(output).not.toContain('---\ntitle:');
  });

  it('createTime as 0 Time field output empty string', () => {
    const output = conversationToMarkdown(
      conversation,
      { ...options, includeFrontmatter: true },
      metadata,
    );

    expect(output).toContain('create_time: ""');
  });

  it('Unsigned metadata Use default for times sourceUrl Compare with current time', () => {
    const output = conversationToMarkdown(
      conversation,
      { ...options, includeFrontmatter: true },
    );

    expect(output).toContain('/c/test-conversation');
    expect(output).toMatch(/exported_at: "\d{4}-\d{2}-\d{2}T/);
  });

  it('Quoted in the title was YAML Conversion', () => {
    const tricky = { ...conversation, title: 'a "quoted" title' };
    const output = conversationToMarkdown(
      tricky,
      { ...options, includeFrontmatter: true },
      metadata,
    );

    expect(output).toContain('title: "a \\"quoted\\" title"');
  });
});

/* ------------------------------------------------------------------ */
/*  Fence Message (fenceMessages)                                         */
/* ------------------------------------------------------------------ */

/* See the contract in the format docs/dev/specs/fenced-message-blocks.md §2:
 * info string Fixed `text` (Not localized),
 * The length of the outer fence is the maximum continuous inverted sign in the body + 1 (Min 3). */

describe('Fence Message', () => {
  const fenced = {
    includeFrontmatter: false,
    includeTimestamps: false,
    timestamp24h: true,
    fenceMessages: true,
  };

  function textMessage(
    role: ConversationNodeMessage['author']['role'],
    text: string,
    overrides: Partial<ConversationNodeMessage> = {},
  ): ConversationNodeMessage {
    return createMessage(role, { content_type: 'text', parts: [text] }, overrides);
  }

  function renderFenced(conversation: ConversationResult): string {
    return bodyWith(conversation, fenced);
  }

  it('Use on Close --- and ## Role, no fence', () => {
    const body = bodyOf(createConversation([textMessage('user', 'hi')]));

    expect(body).toContain('---');
    expect(body).toContain(`## ${t('markdown.authorUser')}`);
    expect(body).not.toContain('```');
  });

  it('Use when opening text Fenced, first character', () => {
    const body = renderFenced(createConversation([textMessage('user', 'hi')]));

    expect(body).toBe(`\`\`\`text\n${t('markdown.authorUser')}\n\nhi\n\`\`\`\n`);
  });

  it('Do not output when opening --- and ## role', () => {
    const body = renderFenced(createConversation([textMessage('assistant', 'yo')]));

    expect(body).not.toContain('---');
    expect(body).not.toContain('## ');
  });

  it('Raise the outer layer to four when the text contains three inverted quotation marks, with the inner layer as it stands', () => {
    const body = renderFenced(createConversation([
      textMessage('assistant', 'Look at this: \n\n```ts\nconst a = 1;\n```'),
    ]));

    expect(body.startsWith('````text\n')).toBe(true);
    expect(body.endsWith('\n````\n')).toBe(true);
    expect(body).toContain('```ts\nconst a = 1;\n```');
  });

  it('Use a five-backtick fence for text containing four consecutive backticks', () => {
    const body = renderFenced(createConversation([
      textMessage('assistant', '````\nraw\n````'),
    ]));

    expect(body.startsWith('`````text\n')).toBe(true);
    expect(body.endsWith('\n`````\n')).toBe(true);
  });

  it('Activate when time stamping“role · HH:MM”', () => {
    const body = bodyWith(
      createConversation([
        textMessage('user', 'hi', { create_time: 1700000000 }),
      ]),
      { ...fenced, includeTimestamps: true },
    );

    expect(body).toMatch(
      new RegExp(`^\`\`\`text\\n${t('markdown.authorUser')} · \\d{2}:\\d{2}\\n\\n`),
    );
  });

  it('The message of the plugin is not affected by the name of the space author', () => {
    const body = renderFenced(createConversation([
      createMessage(
        'tool',
        { content_type: 'multimodal_text', parts: ['result'] },
        { author: { role: 'tool', name: 'browser' } },
      ),
    ]));

    expect(body.startsWith('```text\n')).toBe(true);
    expect(body).toContain(`${t('markdown.authorPlugin')} (browser)\n\nresult`);
  });

  it('Multiple messages are split into blocks, one empty line between blocks', () => {
    const body = renderFenced(createConversation([
      textMessage('user', 'q'),
      textMessage('assistant', 'a'),
    ]));

    expect(body).toBe(
      `\`\`\`text\n${t('markdown.authorUser')}\n\nq\n\`\`\`\n\n`
      + `\`\`\`text\n${t('markdown.authorChatGPT')}\n\na\n\`\`\`\n`,
    );
  });

  it('The outer layer remains three when the text contains only one or two backticks)', () => {
    const body = renderFenced(createConversation([
      textMessage('assistant', 'Inline `code` and ``double`` They’re all here'),
    ]));

    expect(body.startsWith('```text\n')).toBe(true);
    expect(body.endsWith('\n```\n')).toBe(true);
    expect(body).toContain('Inline `code` and ``double`` They’re all here');
  });

  it('fenceMessages Close down when default (old source)', () => {
    // Run-time compatibility: the old version of the caller does not carry this field, and cannot therefore throw or change the output
    const legacyOptions = {
      includeFrontmatter: false,
      includeTimestamps: false,
      timestamp24h: true,
    } as unknown as MarkdownOptions;

    const body = bodyWith(createConversation([textMessage('user', 'hi')]), legacyOptions);

    expect(body).toContain('---');
    expect(body).toContain(`## ${t('markdown.authorUser')}`);
    expect(body).not.toContain('```text');
  });
});
