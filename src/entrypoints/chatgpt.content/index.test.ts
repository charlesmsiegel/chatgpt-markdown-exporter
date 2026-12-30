import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fakeBrowser } from '@webext-core/fake-browser';
import type { ApiConversation } from '../../shared/chatgpt-types';

/* Mock the API, image resolver and renderer to test export routing and feedback. */

const mocks = vi.hoisted(() => ({
  fetchConversation: vi.fn(),
  fetchConversations: vi.fn(),
  fetchAllConversations: vi.fn(),
  fetchProjects: vi.fn(),
  fetchProjectConversations: vi.fn(),
  getCurrentChatId: vi.fn(),
  resolveImagesAsFileRefs: vi.fn(),
  showToast: vi.fn(),
  mountCurrentExportButton: vi.fn(),
  conversationToMarkdown: vi.fn(),
  processConversation: vi.fn(),
}));

vi.mock('./api', () => ({
  fetchConversation: mocks.fetchConversation,
  fetchConversations: mocks.fetchConversations,
  fetchAllConversations: mocks.fetchAllConversations,
  fetchProjects: mocks.fetchProjects,
  fetchProjectConversations: mocks.fetchProjectConversations,
  getCurrentChatId: mocks.getCurrentChatId,
}));

vi.mock('./images', () => ({
  resolveImagesAsFileRefs: mocks.resolveImagesAsFileRefs,
}));

vi.mock('./toast', () => ({
  showToast: mocks.showToast,
}));

vi.mock('./current-export-button', () => ({
  mountCurrentExportButton: mocks.mountCurrentExportButton,
}));

vi.mock('../../markdown/conversation-to-markdown', () => ({
  conversationToMarkdown: mocks.conversationToMarkdown,
}));

vi.mock('./process-conversation', () => ({
  processConversation: mocks.processConversation,
}));

type ContentHandler = (message: unknown) => unknown;

/** Load content script And return it registered onMessage Processor */
async function loadContentScript(): Promise<ContentHandler> {
  vi.resetModules();

  const module = await import('./index.ts');
  const definition = module.default as unknown as { main: () => void };
  definition.main();

  return async (message: unknown) => {
    // fake-browser of trigger Collect the return values for each listening device into arrays
    const results = await fakeBrowser.runtime.onMessage.trigger(message, { id: 'test' }, () => {});
    return results[0];
  };
}

function conversation(id = 'chat-1', title = 'Title'): ApiConversation & { id: string } {
  return {
    id,
    title,
    create_time: 1_700_000_000,
    update_time: 1_700_000_100,
    current_node: 'n1',
    mapping: {},
  };
}

const processed = {
  id: 'chat-1',
  title: 'Title',
  model: 'gpt-4',
  modelSlug: 'gpt-4',
  createTime: 1_700_000_000,
  updateTime: 1_700_000_100,
  conversationNodes: [],
};

describe('content script Message Processing', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.clearAllMocks();
    mocks.mountCurrentExportButton.mockImplementation(() => {});
    mocks.processConversation.mockReturnValue(processed);
    mocks.conversationToMarkdown.mockReturnValue('# Title\n\nbody');
    mocks.resolveImagesAsFileRefs.mockResolvedValue(undefined);
    mocks.getCurrentChatId.mockReturnValue('chat-1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('PING Go straight back ok', async () => {
    const handle = await loadContentScript();

    expect(await handle({ type: 'PING_EXPORTER_PANEL' })).toEqual({ ok: true });
  });

  it('Can not open message undefined', async () => {
    const handle = await loadContentScript();

    expect(await handle({ type: 'UNKNOWN' })).toBeUndefined();
  });

  it('On Startup background Report to the station', async () => {
    const send = vi.fn(async () => undefined);
    fakeBrowser.runtime.sendMessage = send as never;

    await loadContentScript();

    expect(send).toHaveBeenCalledWith({ type: 'CONTENT_SCRIPT_READY' });
  });

  it('Failure to report does not affect the rest of the script', async () => {
    fakeBrowser.runtime.sendMessage = (async () => {
      throw new Error('background not ready');
    }) as never;

    await expect(loadContentScript()).resolves.toBeTypeOf('function');
  });

  it('Logs only when the mounted button is thrown wrong', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.mountCurrentExportButton.mockImplementationOnce(() => {
      throw new Error('mount failed');
    });

    await loadContentScript();

    expect(consoleError).toHaveBeenCalled();
  });

  it('- Yeah offset/limit The list requests a page break interface', async () => {
    mocks.fetchConversations.mockResolvedValue({ items: [{ id: 'a' }], total: 5 });
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_CONVERSATION_LIST', offset: 0, limit: 20 });

    expect(mocks.fetchConversations).toHaveBeenCalledWith(0, 20);
    expect(response).toEqual({ ok: true, conversations: [{ id: 'a' }], total: 5 });
  });

  it('List with no page breaks requests full size (default ceiling) 100)', async () => {
    mocks.fetchAllConversations.mockResolvedValue([{ id: 'a' }]);
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_CONVERSATION_LIST' });

    expect(mocks.fetchAllConversations).toHaveBeenCalledWith(100);
    expect(response).toEqual({ ok: true, conversations: [{ id: 'a' }] });
  });

  it('Return when list request fails ok:false With error message', async () => {
    mocks.fetchConversations.mockRejectedValue(new Error('api down'));
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_CONVERSATION_LIST', offset: 0, limit: 20 });

    expect(response).toEqual({ ok: false, error: 'api down' });
  });

  it('List request for throwing out Error And then you can return the error', async () => {
    mocks.fetchConversations.mockRejectedValue('String error');
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_CONVERSATION_LIST', offset: 0, limit: 20 });

    expect(response).toEqual({ ok: false, error: 'String error' });
  });
});

describe('content script Batch export', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.clearAllMocks();
    mocks.mountCurrentExportButton.mockImplementation(() => {});
    mocks.processConversation.mockReturnValue(processed);
    mocks.conversationToMarkdown.mockReturnValue('# Title\n\nbody');
    mocks.resolveImagesAsFileRefs.mockResolvedValue(undefined);
    mocks.fetchConversation.mockResolvedValue(conversation());
  });

  function stubDownload() {
    const send = vi.fn(async () => ({ ok: true }));
    fakeBrowser.runtime.sendMessage = send as never;
    return send;
  }

  function downloadMessage(send: ReturnType<typeof vi.fn>) {
    return send.mock.calls
      .map(call => call[0] as { type?: string })
      .find(message => message.type === 'DOWNLOAD_MARKDOWN' || message.type === 'DOWNLOAD_ZIP');
  }

  const exportOptions = {
    type: 'REQUEST_EXPORT_CONVERSATIONS',
    chatIds: ['chat-1'],
    includeFrontmatter: true,
    includeTimestamps: false,
    timestamp24h: true,
    fenceMessages: false,
  };

  it('can include original JSON without fetching images', async () => {
    const send = stubDownload();
    const handle = await loadContentScript();
    await handle({ ...exportOptions, images: false, raw: true });
    expect(mocks.resolveImagesAsFileRefs).not.toHaveBeenCalled();
    const zip = downloadMessage(send) as { files: Array<{ filename: string; content: string }> };
    expect(zip.files[1].filename.endsWith('.json')).toBe(true);
    expect(JSON.parse(zip.files[1].content)).toEqual(conversation());
  });

  it('Request downloading of single sessions when no pictures Markdown', async () => {
    const send = stubDownload();
    const handle = await loadContentScript();

    const response = await handle(exportOptions);

    expect(response).toEqual({ ok: true });
    expect(downloadMessage(send)).toMatchObject({ type: 'DOWNLOAD_MARKDOWN' });
  });

  it.each([true, false])('- Put it on fenceMessages=%s The original is passed to the rendering layer', async (flag) => {
    stubDownload();
    const handle = await loadContentScript();

    await handle({ ...exportOptions, fenceMessages: flag });

    const calls = mocks.conversationToMarkdown.mock.calls;
    const options = calls.at(-1)?.[1] as { fenceMessages?: boolean };

    expect(options.fenceMessages).toBe(flag);
  });

  it('Pack Sessions with Pictures As ZIP and contains resource entries', async () => {
    mocks.resolveImagesAsFileRefs.mockImplementation(async (_conversation: unknown, entries: Array<{ filename: string; data: string }>) => {
      entries.push({ filename: 'ChatGPT/assets/x.png', data: 'data:image/png;base64,AAAA' });
    });
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle(exportOptions);

    const message = downloadMessage(send) as { type: string; files?: unknown[] };
    expect(message.type).toBe('DOWNLOAD_ZIP');
    expect(message.files).toHaveLength(2);
  });

  it('Pack multiple sessions as ZIP', async () => {
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle({ ...exportOptions, chatIds: ['chat-1', 'chat-2'] });

    const message = downloadMessage(send) as { type: string; files?: unknown[] };
    expect(message.type).toBe('DOWNLOAD_ZIP');
    expect(message.files).toHaveLength(2);
  });

  it('Notify the user and fall back to text if image retrieval fails', async () => {
    mocks.resolveImagesAsFileRefs.mockRejectedValue(new Error('image fail'));
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle(exportOptions);

    expect(mocks.showToast).toHaveBeenCalled();
    expect(downloadMessage(send)).toMatchObject({ type: 'DOWNLOAD_MARKDOWN' });
  });

  it('Export the successful part and hint the number of failures when some sessions fail', async () => {
    mocks.fetchConversation
      .mockResolvedValueOnce(conversation('chat-1'))
      .mockRejectedValueOnce(new Error('chat-2 failed'));
    const send = stubDownload();
    const handle = await loadContentScript();

    const response = await handle({ ...exportOptions, chatIds: ['chat-1', 'chat-2'] });

    expect(response).toEqual({ ok: true });
    expect(downloadMessage(send)).toMatchObject({ type: 'DOWNLOAD_MARKDOWN' });
    expect(mocks.showToast).toHaveBeenCalledWith(
      expect.stringContaining('1'),
      'info',
    );
  });

  it('Return when all sessions fail ok:false And don’t download', async () => {
    mocks.fetchConversation.mockRejectedValue(new Error('all failed'));
    const send = stubDownload();
    const handle = await loadContentScript();

    const response = await handle(exportOptions);

    expect(response).toMatchObject({ ok: false });
    expect(downloadMessage(send)).toBeUndefined();
  });

  it('Return when download is rejected ok:false And hint', async () => {
    fakeBrowser.runtime.sendMessage = (async () => ({ ok: false, error: 'Quotas are inadequate' })) as never;
    const handle = await loadContentScript();

    const response = await handle(exportOptions);

    expect(response).toEqual({ ok: false, error: 'Quotas are inadequate' });
    expect(mocks.showToast).toHaveBeenCalled();
  });

  it('Indicate success when all success', async () => {
    stubDownload();
    const handle = await loadContentScript();

    await handle(exportOptions);

    expect(mocks.showToast).toHaveBeenCalledWith(expect.any(String), 'success');
  });

  it('Export Markdown use ChatGPT/ Prefix file name for participation id As sourceUrl', async () => {
    mocks.resolveImagesAsFileRefs.mockImplementation(async (_conversation: unknown, entries: Array<{ filename: string; content: string; data?: string }>) => {
      entries.push({ filename: 'ChatGPT/assets/x.png', content: '', data: 'AAAA' });
    });
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle(exportOptions);

    const message = downloadMessage(send) as { files: Array<{ filename: string }> };
    const datePrefix = new Date().toISOString().slice(0, 10);

    expect(message.files[0].filename).toBe(`ChatGPT/${datePrefix}-Title.md`);
    expect(mocks.conversationToMarkdown).toHaveBeenCalledWith(
      processed,
      expect.anything(),
      { sourceUrl: 'http://localhost:3000/c/chat-1' },
    );
  });
});

describe('content script Current Session Export', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.clearAllMocks();
    mocks.mountCurrentExportButton.mockImplementation(() => {});
    mocks.processConversation.mockReturnValue(processed);
    mocks.conversationToMarkdown.mockReturnValue('# Title\n\nbody');
    mocks.resolveImagesAsFileRefs.mockResolvedValue(undefined);
    mocks.fetchConversation.mockResolvedValue(conversation());
    mocks.getCurrentChatId.mockReturnValue('chat-1');
  });

  /** Take it out of the mounted backshow from the button“Export Current Session”Function and Execution */
  async function runCurrentExport() {
    const handle = await loadContentScript();
    void handle;

    const exportCurrent = mocks.mountCurrentExportButton.mock.calls[0][0] as () => Promise<void>;
    await exportCurrent();
  }

  function stubDownload(response: unknown = { ok: true }) {
    const send = vi.fn(async () => response);
    fakeBrowser.runtime.sendMessage = send as never;
    return send;
  }

  it('Download single files directly when no pictures Markdown', async () => {
    const send = stubDownload();

    await runCurrentExport();

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'DOWNLOAD_MARKDOWN' }));
  });

  it('Downloads with pictures ZIP And file name belts chatgpt- Prefix', async () => {
    mocks.resolveImagesAsFileRefs.mockImplementation(async (_conversation: unknown, entries: Array<{ filename: string; content: string; data?: string }>) => {
      entries.push({ filename: 'assets/x.png', content: '', data: 'AAAA' });
    });
    const send = stubDownload();

    await runCurrentExport();

    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      type: 'DOWNLOAD_ZIP',
      filename: expect.stringMatching(/^chatgpt-.*\.zip$/),
    }));
  });

  it('Notify the user and fall back to text if image retrieval fails', async () => {
    mocks.resolveImagesAsFileRefs.mockRejectedValue(new Error('fail'));
    stubDownload();

    await runCurrentExport();

    expect(mocks.showToast).toHaveBeenCalledWith(expect.any(String), 'info');
  });

  it('buttons on the page fixed without fence format', async () => {
    stubDownload();

    await runCurrentExport();

    const options = mocks.conversationToMarkdown.mock.calls.at(-1)?.[1] as { fenceMessages?: boolean };

    expect(options.fenceMessages).toBe(false);
  });

  it('Use the current page for sharing pages URL As sourceUrl', async () => {
    mocks.getCurrentChatId.mockReturnValue('__share__share-1');
    stubDownload();

    await runCurrentExport();

    expect(mocks.conversationToMarkdown).toHaveBeenCalledWith(
      processed,
      expect.anything(),
      { sourceUrl: window.location.href },
    );
  });

  it('Error hinting when download failed', async () => {
    stubDownload({ ok: false, error: 'Reason for download failure' });

    await runCurrentExport();

    expect(mocks.showToast).toHaveBeenCalledWith(expect.stringContaining('Reason for download failure'), 'error');
  });

  it('Error hint when exporting process error', async () => {
    mocks.fetchConversation.mockRejectedValue(new Error('Capture failed'));
    stubDownload();

    await runCurrentExport();

    expect(mocks.showToast).toHaveBeenCalledWith(expect.stringContaining('Capture failed'), 'error');
  });

  it('Insert success when exporting successfully', async () => {
    stubDownload();

    await runCurrentExport();

    expect(mocks.showToast).toHaveBeenCalledWith(expect.any(String), 'success');
  });

  it('Remove Page Title ChatGPT Postfix as filename', async () => {
    const originalTitle = document.title;
    document.title = 'My session - ChatGPT';
    mocks.resolveImagesAsFileRefs.mockImplementation(async (_conversation: unknown, entries: Array<{ filename: string; content: string; data?: string }>) => {
      entries.push({ filename: 'assets/x.png', content: '', data: 'AAAA' });
    });
    const send = stubDownload();

    try {
      await runCurrentExport();

      expect(send).toHaveBeenCalledWith(expect.objectContaining({
        filename: expect.stringContaining('My session'),
      }));
    }
    finally {
      document.title = originalTitle;
    }
  });

  it('Page title Back to Session Title when it is empty', async () => {
    const originalTitle = document.title;
    document.title = 'ChatGPT';
    const send = stubDownload();

    try {
      await runCurrentExport();

      expect(send).toHaveBeenCalledWith(expect.objectContaining({
        file: expect.objectContaining({ filename: expect.stringContaining('Title') }),
      }));
    }
    finally {
      document.title = originalTitle;
    }
  });
});

/* ------------------------------------------------------------------ */
/*  Project dimension (docs/dev/specs/project-export.md §4.2 / §6)              */
/* ------------------------------------------------------------------ */

describe('content script Project dimension', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.clearAllMocks();
    mocks.mountCurrentExportButton.mockImplementation(() => {});
    mocks.fetchConversation.mockResolvedValue(conversation('chat-1'));
    mocks.processConversation.mockReturnValue(processed);
    mocks.conversationToMarkdown.mockReturnValue('# md');
    mocks.resolveImagesAsFileRefs.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const projectExport = {
    type: 'REQUEST_EXPORT_CONVERSATIONS',
    chatIds: ['chat-1'],
    includeFrontmatter: true,
    includeTimestamps: false,
    timestamp24h: true,
    fenceMessages: false,
    project: { id: 'g-p-aaa', name: 'My Project' },
  };

  function stubDownload() {
    const send = vi.fn(async () => ({ ok: true }));
    fakeBrowser.runtime.sendMessage = send as never;
    return send;
  }

  function downloadMessage(send: ReturnType<typeof vi.fn>) {
    return send.mock.calls
      .map(call => call[0] as { type?: string; filename?: string; files?: Array<{ filename: string }> })
      .find(message => message.type === 'DOWNLOAD_MARKDOWN' || message.type === 'DOWNLOAD_ZIP') as
      { type: string; filename?: string; file?: { filename: string }; files?: Array<{ filename: string }> };
  }

  it('Item list requests return content Side-to-side project', async () => {
    mocks.fetchProjects.mockResolvedValue([{ id: 'g-p-aaa', name: 'A' }]);
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_PROJECT_LIST' });

    expect(response).toEqual({ ok: true, projects: [{ id: 'g-p-aaa', name: 'A' }] });
  });

  it('Return error when the list of items has failed to pull instead of throw', async () => {
    mocks.fetchProjects.mockRejectedValue(new Error('403 forbidden'));
    const handle = await loadContentScript();

    const response = await handle({ type: 'REQUEST_PROJECT_LIST' });

    expect(response).toMatchObject({ ok: false });
    expect((response as { error: string }).error).toContain('403');
  });

  it('List Request Belt projectId Change the session peer and pass through cursor', async () => {
    mocks.fetchProjectConversations.mockResolvedValue({
      items: [{ id: 'c1', title: 'T', create_time: 1 }],
      cursor: 'next',
    });
    const send = vi.fn(async () => ({ ok: true }));
    fakeBrowser.runtime.sendMessage = send as never;
    const handle = await loadContentScript();

    const response = await handle({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 'g-p-aaa',
      cursor: 'c1',
    });

    expect(mocks.fetchProjectConversations).toHaveBeenCalledWith('g-p-aaa', 'c1');
    expect(response).toEqual({
      ok: true,
      conversations: [{ id: 'c1', title: 'T', create_time: 1 }],
      cursor: 'next',
    });
  });

  it('Export single session items still packed as ZIP (Keep item directory level)', async () => {
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle(projectExport);

    const message = downloadMessage(send);

    // Single file download will be taken even by default .md, But the export must be kept <Project name>/ Contents and ZIP name,
    // Otherwise“Export the whole project”and the form and specification of the product §5.1 Not in line
    expect(message.type).toBe('DOWNLOAD_ZIP');
    expect(message.filename).toMatch(/^chatgpt-project-/);
    expect(message.files?.[0].filename).toMatch(/^My Project\/\d{4}-\d{2}-\d{2}-Title\.md$/);
  });

  it('Picture prefix when taking project export frontmatter Use both project context', async () => {
    mocks.resolveImagesAsFileRefs.mockImplementation(
      async (_raw: unknown, entries: Array<{ filename: string; data: string }>) => {
        entries.push({ filename: 'My Project/assets/x.png', data: 'data:image/png;base64,AAAA' });
      },
    );
    const send = stubDownload();
    const handle = await loadContentScript();

    await handle(projectExport);

    expect(mocks.resolveImagesAsFileRefs).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'My Project/',
    );
    expect(mocks.conversationToMarkdown).toHaveBeenCalledWith(
      processed,
      expect.objectContaining({ fenceMessages: false }),
      expect.objectContaining({ project: { id: 'g-p-aaa', name: 'My Project' } }),
    );

    const zip = downloadMessage(send);

    expect(zip.type).toBe('DOWNLOAD_ZIP');
    expect(zip.filename).toMatch(/^chatgpt-project-My Project-/);
  });

  it('When not exported ChatGPT/ Prefix and old name', async () => {
    stubDownload();
    const handle = await loadContentScript();

    await handle({ ...projectExport, project: undefined });

    expect(mocks.resolveImagesAsFileRefs).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'ChatGPT/',
    );
    expect(mocks.conversationToMarkdown).toHaveBeenCalledWith(
      processed,
      expect.anything(),
      { sourceUrl: expect.stringContaining('/c/chat-1') },
    );
  });
});
