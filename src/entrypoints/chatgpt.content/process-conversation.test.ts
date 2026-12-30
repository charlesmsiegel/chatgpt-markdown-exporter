import { describe, it, expect } from 'vitest';
import type { ApiConversation, ConversationNode, ConversationNodeMessage } from '../../shared/chatgpt-types';
import { processConversation } from './process-conversation.ts';

/* processConversation - Put it on ChatGPT Original mapping Converts to linear message sequences:
 * 1) from current_node Along parent Backtrace and output sequence
 * 2) Filter system / *_editable_context Nodes
 * 3) Continuous assistant Sub-messages merged (fluxes))
 * 4) Model Name Map
 *
 * Note: Real mapping There’s one no at the top message , and then click the %1 (parent Defaults),
 * Backtracking parent The default node ends, so the binder must contain it, or the first message will be lost. */

const SYNTHETIC_ROOT = 'client-created-root';

function node(
  id: string,
  parent: string | undefined,
  message?: ConversationNodeMessage,
): ConversationNode {
  return { id, parent, children: [], message };
}

function createRoot(): ConversationNode {
  return node(SYNTHETIC_ROOT, undefined);
}

function message(
  overrides: Partial<ConversationNodeMessage> & { role?: ConversationNodeMessage['author']['role'] } = {},
): ConversationNodeMessage {
  const { role = 'assistant', ...rest } = overrides;

  return {
    id: 'm',
    author: { role },
    recipient: 'all',
    content: { content_type: 'text', parts: ['hello'] },
    ...rest,
  };
}

function apiConversation(
  nodes: ConversationNode[],
  current?: string,
): ApiConversation & { id: string } {
  const all = [createRoot(), ...nodes];

  // Real data children and parent Same, use it parent Inverse, avoid inconsistencies between the packaging and the production data
  //  (For example,“Back to the leaf node”Dependency children I’ll judge the leaves for nothing).
  for (const item of all) {
    item.children = all
      .filter(candidate => candidate.parent === item.id)
      .map(candidate => candidate.id);
  }

  return {
    id: 'chat-1',
    title: 'Test Chat',
    create_time: 1700000000,
    update_time: 1700000100,
    current_node: current ?? all[all.length - 1].id,
    mapping: Object.fromEntries(all.map(n => [n.id, n])),
  };
}

function userMessage(text: string): ConversationNodeMessage {
  return message({ role: 'user', content: { content_type: 'text', parts: [text] } });
}

function assistantMessage(text: string): ConversationNodeMessage {
  return message({ content: { content_type: 'text', parts: [text] } });
}

describe('processConversation Message Extract', () => {
  it('Along parent Backtrace and output the sequence message', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
      node('a1', 'u1', assistantMessage('Answer')),
    ]));

    expect(result.conversationNodes.map(n => n.id)).toEqual(['u1', 'a1']);
  });

  it('Only current branch, ignoring nodes of other branch', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
      node('a-old', 'u1', assistantMessage('Old answer')),
      node('a-new', 'u1', assistantMessage('New answer')),
    ], 'a-new'));

    expect(result.conversationNodes.map(n => n.id)).toEqual(['u1', 'a-new']);
  });

  it('current_node Back to the leaf node for free time', () => {
    const conversation = apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
      node('a1', 'u1', assistantMessage('Answer')),
    ]);
    conversation.current_node = '';

    expect(processConversation(conversation).conversationNodes.map(n => n.id))
      .toEqual(['u1', 'a1']);
  });

  it('None current_node And no leaves to throw mistakes when they’re no longer in the world', () => {
    const conversation: ApiConversation & { id: string } = {
      id: 'chat-1',
      title: 'T',
      create_time: 0,
      update_time: 0,
      current_node: '',
      mapping: { only: { id: 'only', children: ['child'] } },
    };

    expect(() => processConversation(conversation)).toThrow();
  });

  it('Filter system and editable_context Nodes', () => {
    const result = processConversation(apiConversation([
      node('sys', SYNTHETIC_ROOT, message({ role: 'system' })),
      node('ctx', 'sys', message({ content: { content_type: 'user_editable_context' } })),
      node('mctx', 'ctx', message({ content: { content_type: 'model_editable_context' } })),
      node('u1', 'mctx', userMessage('Question')),
    ]));

    expect(result.conversationNodes.map(n => n.id)).toEqual(['u1']);
  });

  it('parent Stop backtraces when pointing to non-existent nodes, without exception', () => {
    const result = processConversation(apiConversation([
      node('orphan', 'ghost', userMessage('Orphans')),
    ]));

    expect(result.conversationNodes.map(n => n.id)).toEqual(['orphan']);
  });

  it('Node message And also involved in backtrace)', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
    ]));

    expect(result.conversationNodes).toHaveLength(1);
  });
});

describe('processConversation Continuous assistant Merge', () => {
  it('Merge Continuous assistant Sub-paragraph, close to start with new paragraph at the end of the previous paragraph', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
      node('a1', 'u1', message({ content: { content_type: 'text', parts: ['A1', 'A2'] } })),
      node('a2', 'a1', message({ content: { content_type: 'text', parts: ['B1', 'B2'] } })),
    ]));

    expect(result.conversationNodes).toHaveLength(2);
    const merged = result.conversationNodes[1].message?.content as { parts: string[] };
    // When a current answer is removed to multiple nodes, the beginning of the new node is a continuation at the end of the previous paragraph
    expect(merged.parts).toEqual(['A1', 'A2B1', 'B2']);
  });

  it('recipient No, it’s not all Do not merge from time to time', () => {
    const result = processConversation(apiConversation([
      node('a1', SYNTHETIC_ROOT, message({ content: { content_type: 'text', parts: ['A'] } })),
      node('a2', 'a1', message({ recipient: 'browser', content: { content_type: 'text', parts: ['B'] } })),
    ]));

    expect(result.conversationNodes).toHaveLength(2);
  });

  it('content_type Not at the same time', () => {
    const result = processConversation(apiConversation([
      node('a1', SYNTHETIC_ROOT, message({ content: { content_type: 'text', parts: ['A'] } })),
      node('a2', 'a1', message({ content: { content_type: 'code', text: 'B' } })),
    ]));

    expect(result.conversationNodes).toHaveLength(2);
  });

  it('Continuous user Message does not merge', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('One')),
      node('u2', 'u1', userMessage('Two')),
    ]));

    expect(result.conversationNodes).toHaveLength(2);
  });

  it('Keep two messages while the segment is not a string', () => {
    const result = processConversation(apiConversation([
      node('a1', SYNTHETIC_ROOT, message({
        content: { content_type: 'text', parts: [{ weird: true }] as unknown as string[] },
      })),
      node('a2', 'a1', assistantMessage('B')),
    ]));

    expect(result.conversationNodes).toHaveLength(2);
  });
});

describe('processConversation Metadata', () => {
  it('output id / Title / time', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Question')),
    ]));

    expect(result.id).toBe('chat-1');
    expect(result.title).toBe('Test Chat');
    expect(result.createTime).toBe(1700000000);
    expect(result.updateTime).toBe(1700000100);
  });

  it('Title Back to Default Title', () => {
    const conversation = apiConversation([node('u1', SYNTHETIC_ROOT, userMessage('Question'))]);
    conversation.title = '';

    expect(processConversation(conversation).title).not.toBe('');
    expect(processConversation(conversation).title).toBeTruthy();
  });

  it('Multiple user / assistant Keep order on rotation', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, userMessage('Ask one')),
      node('a1', 'u1', assistantMessage('Answer one')),
      node('u2', 'a1', userMessage('Ask two')),
      node('a2', 'u2', assistantMessage('Answer two')),
    ]));

    expect(result.conversationNodes.map(n => n.id)).toEqual(['u1', 'a1', 'u2', 'a2']);
  });
});

describe('processConversation Model Name Map', () => {
  function withModelSlug(slug: string) {
    return processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, message({
        role: 'user',
        metadata: { model_slug: slug },
      })),
    ]));
  }

  it('Return readable names when the hit map is displayed', () => {
    expect(withModelSlug('gpt-4o').model).toBe('GPT-4o');
    expect(withModelSlug('gpt-5-1-thinking').model).toBe('GPT-5.1');
  });

  it('Not directly hit but by some key Match prefix when prefixing', () => {
    expect(withModelSlug('text-davinci-002-render-sha-preview').model).toBe('GPT-3.5');
  });

  it('Maps match in the order of the declaration, gpt-4 The suffix priority is set gpt-4', () => {
    expect(withModelSlug('gpt-4-browsing-2024').model).toBe('GPT-4');
  });

  it('Unknown slug Back as you are, keep a trail', () => {
    expect(withModelSlug('gpt-future-9000').model).toBe('gpt-future-9000');
  });

  it('modelSlug Always keep original values', () => {
    expect(withModelSlug('gpt-4o').modelSlug).toBe('gpt-4o');
  });

  it('No, I’m not model_slug Time model and modelSlug It’s all empty', () => {
    const result = processConversation(apiConversation([
      node('u1', SYNTHETIC_ROOT, message({ role: 'user', metadata: {} })),
    ]));

    expect(result.model).toBe('');
    expect(result.modelSlug).toBe('');
  });
});
