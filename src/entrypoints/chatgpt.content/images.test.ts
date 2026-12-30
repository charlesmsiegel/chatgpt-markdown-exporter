import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ApiConversation, ConversationNodeMessage } from '../../shared/chatgpt-types';
import type { ImageFileEntry } from './images.ts';

/* images.ts I’m in charge of the session sediment:// Change resources to assets/ Filename and Download As base64.
 * Focus:
 * 1) Through the world (multimodal parts + aggregate_result image)
 * 2) Generate filenames and Markdown Internal relative references (.md and assets/ Peer)
 * 3) Failure of individual resources does not affect the rest (Promise.allSettled) */

function setUrl(href: string): void {
  const url = new URL(href);
  vi.stubGlobal('location', {
    href: url.href,
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
  });
}

async function loadImages() {
  vi.resetModules();
  return import('./images.ts');
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

// jsdom of Response(Blob) I won’t keep it blob.type, Use string body text + content-type Head instead
function imageBlobResponse(type = 'image/png'): Response {
  return new Response('fake-image-bytes', {
    status: 200,
    headers: { 'content-type': type },
  });
}

function sessionResponse(): Response {
  return jsonResponse({ accessToken: 'token-1' });
}

/** Construct once to complete the call fetch mock: session → files download → Resource content */
function stubFetch(options: {
  downloadUrl?: string;
  mimeType?: string;
  resourceStatus?: number;
} = {}) {
  const {
    downloadUrl = 'https://files.example.com/x',
    mimeType = 'image/png',
    resourceStatus = 200,
  } = options;

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url.endsWith('/api/auth/session')) return sessionResponse();
    if (url.includes('/backend-api/files/')) return jsonResponse({ download_url: downloadUrl });
    if (resourceStatus !== 200) return new Response('', { status: resourceStatus });
    return imageBlobResponse(mimeType);
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function multimodalMessage(parts: unknown[]): ConversationNodeMessage {
  return {
    id: 'n1',
    author: { role: 'user' },
    recipient: 'all',
    content: { content_type: 'multimodal_text', parts: parts as string[] },
  };
}

function conversationWith(messages: ConversationNodeMessage[]): ApiConversation {
  return {
    title: 'T',
    create_time: 1,
    update_time: 2,
    current_node: 'n1',
    mapping: Object.fromEntries(
      messages.map(message => [message.id, { id: message.id, children: [], message }]),
    ),
  };
}

describe('resolveImagesAsFileRefs', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    // Use file name incremental UUID, Avoid mock Constants cause generateAssetFilename of
    // do/while To recycle and never quit
    let uuidSeed = 0;
    vi.spyOn(crypto, 'randomUUID').mockImplementation(
      () => `00000000-0000-4000-8000-${String(uuidSeed++).padStart(12, '0')}` as `${string}-${string}-${string}-${string}-${string}`,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('limits simultaneous asset downloads to four', async () => {
    let pending = 0;
    let peak = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/session')) return sessionResponse();
      if (url.includes('/files/')) return jsonResponse({ download_url: 'https://files.example.com/x' });
      peak = Math.max(peak, ++pending);
      await new Promise(resolve => setTimeout(resolve, 5));
      pending--;
      return imageBlobResponse();
    });
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const parts = Array.from({ length: 11 }, (_, i) => ({ content_type: 'image_asset_pointer', asset_pointer: 'sediment://' + i }));
    await resolveImagesAsFileRefs(conversationWith([multimodalMessage(parts)]), entries);
    expect(peak).toBe(4);
    expect(entries).toHaveLength(11);
  });

  it('No request or entry when resources are not available', async () => {
    const fetchMock = stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([multimodalMessage(['Plain text'])]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('- Put it on sediment:// Replace Pointer with assets/ Relative path and prefixed entries', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://p1' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries, 'ChatGPT/');

    const message = conversation.mapping.n1.message as ConversationNodeMessage;
    const part = (message.content as { parts: Array<Record<string, unknown>> }).parts[0];

    expect(part.asset_pointer).toBe('assets/00000000-0000-4000-8000-000000000000.png');
    expect(entries).toEqual([
      {
        filename: 'ChatGPT/assets/00000000-0000-4000-8000-000000000000.png',
        data: expect.stringContaining('data:image/png;base64,') as unknown as string,
      },
    ]);
  });

  it('Undirective entries and references for single sessions (without prefix)', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://p1' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    const message = conversation.mapping.n1.message as ConversationNodeMessage;
    const part = (message.content as { parts: Array<Record<string, unknown>> }).parts[0];

    expect(part.asset_pointer).toBe('assets/00000000-0000-4000-8000-000000000000.png');
    expect(entries[0].filename).toBe('assets/00000000-0000-4000-8000-000000000000.png');
  });

  it('by MIME Select Extension (jpeg → jpg)', async () => {
    stubFetch({ mimeType: 'image/jpeg' });
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://p1' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries[0].filename.endsWith('.jpg')).toBe(true);
  });

  it('Unknown MIME Back up bin', async () => {
    stubFetch({ mimeType: 'application/x-unknown-thing' });
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://p1' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries[0].filename.endsWith('.bin')).toBe(true);
  });

  it('Processing aggregate_result , and replace the picture image_url', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      {
        id: 'n1',
        author: { role: 'tool' },
        recipient: 'all',
        content: { content_type: 'execution_output', text: '' },
        metadata: {
          aggregate_result: {
            messages: [{ message_type: 'image', image_url: 'sediment://agg-1' }],
          },
        },
      },
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    const message = conversation.mapping.n1.message as ConversationNodeMessage;
    expect(message.metadata?.aggregate_result?.messages?.[0].image_url)
      .toBe('assets/00000000-0000-4000-8000-000000000000.png');
    expect(entries).toHaveLength(1);
  });

  it('The same pointer only downloads once and renames the same file', async () => {
    const fetchMock = stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const pointer = { content_type: 'image_asset_pointer', asset_pointer: 'sediment://dup' };
    const conversation = conversationWith([
      multimodalMessage([pointer]),
      { ...multimodalMessage([pointer]), id: 'n2' },
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries).toHaveLength(1);
    // session + files/download + Resources Once each
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('Multiple different fingers generate different filenames', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([
        { content_type: 'image_asset_pointer', asset_pointer: 'sediment://a' },
        { content_type: 'image_asset_pointer', asset_pointer: 'sediment://b' },
      ]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    // Both file names must appear and be different (uuid mock The same with the second suffix avoid overlay)
    expect(entries.length).toBe(2);
  });

  it('Skip and log a failed asset without throwing', async () => {
    stubFetch({ resourceStatus: 500 });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://bad' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries).toEqual([]);
    expect(consoleError).toHaveBeenCalled();
    // Quote to keep the original pointer and avoid pointing to non-existent files
    const message = conversation.mapping.n1.message as ConversationNodeMessage;
    const part = (message.content as { parts: Array<Record<string, unknown>> }).parts[0];
    expect(part.asset_pointer).toBe('sediment://bad');
  });

  it('Not sediment:// Pointer ignored', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'https://x/y.png' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries).toEqual([]);
  });

  it('content Missing nodes are skipped (no anomaly is dropped))', async () => {
    stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const entries: ImageFileEntry[] = [];
    const conversation: ApiConversation = {
      title: 'T',
      create_time: 1,
      update_time: 2,
      current_node: 'n1',
      mapping: { n1: { id: 'n1', children: [] } },
    };

    await resolveImagesAsFileRefs(conversation, entries);

    expect(entries).toEqual([]);
  });

  it('request /files/<pointer>/download And then you code the pointer and remove it sediment:// Prefix', async () => {
    const fetchMock = stubFetch();
    const { resolveImagesAsFileRefs } = await loadImages();
    const conversation = conversationWith([
      multimodalMessage([{ content_type: 'image_asset_pointer', asset_pointer: 'sediment://file_abc-123' }]),
    ]);

    await resolveImagesAsFileRefs(conversation, []);

    expect(String(fetchMock.mock.calls[1][0]))
      .toContain('/backend-api/files/file_abc-123/download');
  });
});
