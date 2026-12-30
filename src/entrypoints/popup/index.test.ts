import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fakeBrowser } from '@webext-core/fake-browser';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* popup It’s pure DOM Module: import Read and register the contents of the page and the listening device,
 * So use the real thing index.html As a trap, make sure that the selection and production are done HTML Always. */

const popupHtml = readFileSync(
  resolve(process.cwd(), 'src/entrypoints/popup/index.html'),
  'utf-8',
);

function loadPopupDom(): void {
  const bodyHtml = popupHtml
    .slice(popupHtml.indexOf('<body>') + '<body>'.length, popupHtml.indexOf('</body>'))
    // Only keep the structure. Scripts are tested by themselves import
    .replace(/<script[\s\S]*?<\/script>/, '');

  document.body.innerHTML = bodyHtml;
}

async function loadPopup() {
  vi.resetModules();
  loadPopupDom();
  return import('./index.ts');
}

function conversation(id: string, title = `title-${id}`) {
  return { id, title, create_time: 1_700_000_000 };
}

/** Wait init() ..the process of moving through the process is complete */
async function flush(): Promise<void> {
  await vi.waitFor(() => {
    const list = document.querySelector('[data-role=\'conversation-list\']');
    if (!list) throw new Error('list missing');
  });
  // Jean pending of promise Chain (init → requestConversations)Run
  await Promise.resolve();
  await Promise.resolve();
}

function q<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`missing ${selector}`);
  return element;
}

function rows(): HTMLLabelElement[] {
  return [...document.querySelectorAll<HTMLLabelElement>('.conversation-row')];
}

function checkboxes(): HTMLInputElement[] {
  return [...document.querySelectorAll<HTMLInputElement>('input[type=\'checkbox\'][data-chat-id]')];
}

function statusText(): string {
  return q<HTMLParagraphElement>('[data-role=\'status\']').textContent ?? '';
}

function sectionTitle(): string {
  return q<HTMLSpanElement>('[data-role=\'section-title\']').textContent ?? '';
}

function exportLabel(): string {
  return q<HTMLSpanElement>('[data-role=\'export-selected-label\']').textContent ?? '';
}

function setMessageHandler(
  handler: (message: { type: string; offset?: number; limit?: number }) => unknown,
): ReturnType<typeof vi.fn> {
  // Initializing a bullet window loads a list of items in parallel; examples unrelated to the item are defaulted back to the empty list,
  // Otherwise, the item failed to load will occupy the status bar to hide the detected session list status.
  const spy = vi.fn((message: { type: string; offset?: number; limit?: number }) => {
    if (message.type === 'REQUEST_PROJECT_LIST') {
      return Promise.resolve({ ok: true, projects: [] });
    }

    return handler(message);
  });
  fakeBrowser.runtime.sendMessage = spy as never;
  return spy;
}

describe('popup Initialize', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('Load successfully rendering session list and number', async () => {
    setMessageHandler(async () => ({
      ok: true,
      conversations: [conversation('a'), conversation('b')],
      total: 2,
    }));

    await loadPopup();
    await flush();

    expect(rows()).toHaveLength(2);
    expect(statusText()).toContain('2');
    expect(sectionTitle()).not.toBe('');
  });

  it('Request offset=0 / limit=20 (pagination Size)', async () => {
    const send = setMessageHandler(async () => ({ ok: true, conversations: [] }));

    await loadPopup();
    await flush();

    expect(send).toHaveBeenCalledWith({ type: 'REQUEST_CONVERSATION_LIST', offset: 0, limit: 20 });
  });

  it('List of empty hints not exported', async () => {
    setMessageHandler(async () => ({ ok: true, conversations: [], total: 0 }));

    await loadPopup();
    await flush();

    expect(rows()).toHaveLength(0);
    expect(statusText()).not.toBe('');
  });

  it('Keep interface and show errors when connection failed', async () => {
    setMessageHandler(async () => ({ ok: false, error: 'Connection failed' }));

    await loadPopup();
    await flush();

    expect(statusText()).toBe('Connection failed');
    // Interface structure not replaced
    expect(q('[data-role=\'refresh\']')).toBeTruthy();
    expect(q('[data-role=\'export-selected\']')).toBeTruthy();
  });

  it('Export buttons are disabled when connection failed, and refresh buttons are spotable (retry entry))', async () => {
    setMessageHandler(async () => ({ ok: false, error: 'x' }));

    await loadPopup();
    await flush();

    expect(q<HTMLButtonElement>('[data-role=\'export-selected\']').disabled).toBe(true);
    expect(q<HTMLButtonElement>('[data-role=\'refresh\']').disabled).toBe(false);
  });

  it('Request to display error information when dropping anomaly', async () => {
    setMessageHandler(async () => {
      throw new Error('network down');
    });

    await loadPopup();
    await vi.waitFor(() => {
      expect(statusText()).not.toBe('');
    });
  });
});

describe('popup Select and Export', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  async function loadWithConversations() {
    const send = setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: [conversation('a'), conversation('b')], total: 2 };
      }
      return { ok: true };
    });

    await loadPopup();
    await flush();

    return send;
  }

  it('Check selectedIds Record, remove after unchecking', async () => {
    await loadWithConversations();
    const [first] = checkboxes();

    first.checked = true;
    first.dispatchEvent(new Event('change', { bubbles: true }));

    expect(q<HTMLSpanElement>('[data-role=\'export-selected-label\']').textContent).toBeTruthy();
  });

  it('Export hint when no session is selected and do not request', async () => {
    const send = await loadWithConversations();
    send.mockClear();

    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    expect(send).not.toHaveBeenCalled();
    expect(statusText()).not.toBe('');
  });

  it('Check Only 1 button text to export for single session', async () => {
    await loadWithConversations();
    const labelBefore = exportLabel();
    const [first] = checkboxes();

    first.checked = true;
    first.dispatchEvent(new Event('change', { bubbles: true }));
    const labelSingle = exportLabel();

    expect(labelSingle).not.toBe(labelBefore);
  });

  it('The Post-Elective Button Text is not a single session text', async () => {
    await loadWithConversations();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    const labelAll = exportLabel();

    const [first] = checkboxes();
    first.checked = true;
    checkboxes().forEach((box, index) => {
      box.checked = index === 0;
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(exportLabel()).not.toBe(labelAll);
  });

  it('Select All Checkboxes', async () => {
    await loadWithConversations();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();

    expect(checkboxes().every(box => box.checked)).toBe(true);
  });

  it('Empty Cancel All Checks', async () => {
    await loadWithConversations();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'clear-selection\']').click();

    expect(checkboxes().some(box => box.checked)).toBe(false);
  });

  it('Submit it in list order when exporting chatIds & Add Options', async () => {
    const send = await loadWithConversations();

    // Check backwards, check submission order by list, not by clicking order
    const boxes = checkboxes();
    boxes[1].checked = true;
    boxes[1].dispatchEvent(new Event('change', { bubbles: true }));
    boxes[0].checked = true;
    boxes[0].dispatchEvent(new Event('change', { bubbles: true }));

    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    );

    expect(exportCall?.[0]).toMatchObject({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['a', 'b'],
      includeFrontmatter: true,
      includeTimestamps: false,
      timestamp24h: true,
      fenceMessages: false,
    });
  });

  it('Show success and restore buttons after export success', async () => {
    await loadWithConversations();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    expect(statusText()).not.toBe('');
    expect(q<HTMLButtonElement>('[data-role=\'export-selected\']').disabled).toBe(false);
  });

  it('Show errors when exporting failed', async () => {
    const send = setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: [conversation('a')], total: 1 };
      }
      return { ok: false, error: 'Export denied' };
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    expect(send).toHaveBeenCalled();
    expect(statusText()).toBe('Export denied');
  });

  it('Show errors when exporting abnormally and buttons are not stuck', async () => {
    setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: [conversation('a')], total: 1 };
      }
      throw new Error('boom');
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    expect(q<HTMLButtonElement>('[data-role=\'export-selected\']').disabled).toBe(false);
  });

  it('frontmatter / Time Options Follow check box status', async () => {
    const send = await loadWithConversations();

    q<HTMLInputElement>('[data-role=\'frontmatter\']').checked = false;
    q<HTMLInputElement>('[data-role=\'timestamps\']').checked = true;

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    );

    expect(exportCall?.[0]).toMatchObject({
      includeFrontmatter: false,
      includeTimestamps: true,
    });
  });

  it('Fence options are closed by default, and after ticking, export requests are submitted', async () => {
    const send = await loadWithConversations();

    const fence = q<HTMLInputElement>('[data-role=\'fence\']');

    expect(fence.checked).toBe(false);

    fence.checked = true;
    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    );

    expect(exportCall?.[0]).toMatchObject({ fenceMessages: true });
  });
});

describe('popup pagination & Refresh', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('Full Head 20 Scroll bottom triggers more loads on bars', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    const send = setMessageHandler(async (message) => {
      const offset = message.offset ?? 0;
      return offset === 0
        ? { ok: true, conversations: firstPage, total: 21 }
        : { ok: true, conversations: [conversation('b-0')], total: 21 };
    });

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    // jsdom Medium Scroll Size Constantly As 0, Directly Construct Bottom Conditions
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });

    list.dispatchEvent(new Event('scroll'));

    await vi.waitFor(() => {
      expect(rows().length).toBe(21);
    });

    expect(send.mock.calls.some(call => (call[0] as { offset?: number }).offset === 20)).toBe(true);
  });

  it('Insufficient 20 No more requests for next page on the article', async () => {
    const send = setMessageHandler(async () => ({
      ok: true,
      conversations: [conversation('a')],
      total: 1,
    }));

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));
    await flush();

    // Only list request: initialization will be followed by an additional request for list, unrelated to page break
    const listCalls = send.mock.calls.filter(
      call => (call[0] as { type?: string }).type === 'REQUEST_CONVERSATION_LIST',
    );

    expect(listCalls).toHaveLength(1);
  });

  it('Refresh empty list and rerequest first page', async () => {
    const send = setMessageHandler(async () => ({
      ok: true,
      conversations: [conversation('a')],
      total: 1,
    }));

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'refresh\']').click();
    await flush();

    const listCalls = send.mock.calls.filter(
      call => (call[0] as { type?: string }).type === 'REQUEST_CONVERSATION_LIST',
    );

    expect(listCalls.length).toBeGreaterThanOrEqual(2);
    expect(listCalls.every(call => (call[0] as { offset?: number }).offset === 0)).toBe(true);
  });

  it('Refresh emptied selected session', async () => {
    const send = setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: [conversation('a')], total: 1 };
      }
      return { ok: true };
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'refresh\']').click();
    await flush();

    // & Empty Export buttons
    send.mockClear();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    );
    expect(exportCall).toBeUndefined();
  });

  it('Show errors while loading more failed but keep existing list', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      if (listCalls === 1) return { ok: true, conversations: firstPage, total: 40 };
      return { ok: false, error: 'Loading more failed' };
    });

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));

    await vi.waitFor(() => {
      expect(statusText()).toBe('Loading more failed');
    });

    expect(rows()).toHaveLength(20);
  });

  it('Rendering title Rewinds sessions when empty id', async () => {
    setMessageHandler(async () => ({
      ok: true,
      conversations: [{ id: 'no-title', title: '', create_time: 1_700_000_000 }],
      total: 1,
    }));

    await loadPopup();
    await flush();

    expect(rows()[0].textContent).toContain('no-title');
  });

  it('Show no time information when time fields are missing', async () => {
    setMessageHandler(async () => ({
      ok: true,
      conversations: [{ id: 'a', title: 'A', create_time: 0 }],
      total: 1,
    }));

    await loadPopup();
    await flush();

    expect(rows()[0].querySelector('.conversation-meta')?.textContent).toBeTruthy();
  });

  it('Restore ticked status when rendering (list reconstruction does not discard selection))', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      const offset = message.offset ?? 0;
      return offset === 0
        ? { ok: true, conversations: firstPage, total: 21 }
        : { ok: true, conversations: [conversation('b-0')], total: 21 };
    });

    await loadPopup();
    await flush();

    const [first] = checkboxes();
    first.checked = true;
    first.dispatchEvent(new Event('change', { bubbles: true }));

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));

    await vi.waitFor(() => {
      expect(rows().length).toBe(21);
    });

    expect(checkboxes()[0].checked).toBe(true);
  });
});

describe('popup Border branch', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  async function loadWithConversations(list = [conversation('a')]) {
    const send = setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: list, total: list.length };
      }
      return { ok: true };
    });

    await loadPopup();
    await flush();

    return send;
  }

  it('change Event ignored when not checked', async () => {
    await loadWithConversations();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    const other = document.createElement('input');
    other.type = 'text';
    list.appendChild(other);

    expect(() => other.dispatchEvent(new Event('change', { bubbles: true }))).not.toThrow();
  });

  it('Checkbox missing chatId Ignored', async () => {
    await loadWithConversations();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    const orphan = document.createElement('input');
    orphan.type = 'checkbox';
    list.appendChild(orphan);

    expect(() => orphan.dispatchEvent(new Event('change', { bubbles: true }))).not.toThrow();

    // Select Unchanged: Still hints after the export button clicks
    const send = fakeBrowser.runtime.sendMessage as unknown as ReturnType<typeof vi.fn>;
    send.mockClear();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    );
    expect(exportCall).toBeUndefined();
  });

  it('All selected to skip missing chatId check box', async () => {
    await loadWithConversations();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    const orphan = document.createElement('input');
    orphan.type = 'checkbox';
    list.appendChild(orphan);

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();

    expect(orphan.checked).toBe(true);
    expect(checkboxes()[0].checked).toBe(true);
  });

  it('When initializing sendMessage You’re not gonna get away with this Error Use default file', async () => {
    setMessageHandler(async () => {
      throw 'string failure';
    });

    await loadPopup();
    await vi.waitFor(() => {
      expect(statusText()).not.toBe('');
    });
  });

  it('When exporting sendMessage You’re not gonna get away with this Error And you can show them wrongs', async () => {
    setMessageHandler(async (message) => {
      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: [conversation('a')], total: 1 };
      }
      throw 'string failure';
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    expect(statusText()).not.toBe('');
    expect(q<HTMLButtonElement>('[data-role=\'export-selected\']').disabled).toBe(false);
  });

  it('Refresh sendMessage Drop abnormal display error and resume button', async () => {
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      if (listCalls === 1) return { ok: true, conversations: [conversation('a')], total: 1 };
      throw new Error('refresh failed');
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'refresh\']').click();
    await flush();

    expect(statusText()).toContain('refresh failed');
    expect(q<HTMLButtonElement>('[data-role=\'refresh\']').disabled).toBe(false);
  });

  it('Show errors when refreshing back failed', async () => {
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      if (listCalls === 1) return { ok: true, conversations: [conversation('a')], total: 1 };
      return { ok: false, error: 'Refresh failed' };
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'refresh\']').click();
    await vi.waitFor(() => {
      expect(statusText()).toBe('Refresh failed');
    });
  });

  it('Cint is not exported when refreshing empty list', async () => {
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      return listCalls === 1
        ? { ok: true, conversations: [conversation('a')], total: 1 }
        : { ok: true, conversations: [], total: 0 };
    });

    await loadPopup();
    await flush();

    q<HTMLButtonElement>('[data-role=\'refresh\']').click();
    await vi.waitFor(() => {
      expect(rows()).toHaveLength(0);
    });
  });

  it('Throwing an abnormal display error when loading more', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      if (listCalls === 1) return { ok: true, conversations: firstPage, total: 40 };
      throw new Error('more failed');
    });

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));

    await vi.waitFor(() => {
      expect(statusText()).toContain('more failed');
    });
    expect(rows()).toHaveLength(20);
  });

  it('Keep when more returns full page load hasMore', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    const secondPage = Array.from({ length: 20 }, (_, index) => conversation(`b-${index}`));
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      const offset = message.offset ?? 0;
      return offset === 0
        ? { ok: true, conversations: firstPage, total: 60 }
        : { ok: true, conversations: secondPage, total: 60 };
    });

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));

    await vi.waitFor(() => {
      expect(rows()).toHaveLength(40);
    });
  });

  it('Rerolling does not repeat request', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => conversation(`a-${index}`));
    let listCalls = 0;
    setMessageHandler(async (message) => {
      if (message.type !== 'REQUEST_CONVERSATION_LIST') return { ok: true };
      listCalls += 1;
      return { ok: true, conversations: firstPage, total: 60 };
    });

    await loadPopup();
    await flush();

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });

    list.dispatchEvent(new Event('scroll'));
    list.dispatchEvent(new Event('scroll'));
    await flush();

    // Initialization + Load more at a time
    expect(listCalls).toBe(2);
  });

  it('Lack of need DOM Throw readable error when element', async () => {
    vi.resetModules();
    document.body.innerHTML = '<div></div>';

    await expect(import('./index.ts')).rejects.toThrow(/Missing element/);
  });
});

/* ------------------------------------------------------------------ */
/*  Item Selector (docs/dev/specs/project-export.md §6)                   */
/* ------------------------------------------------------------------ */

describe('popup Project dimension', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  function project(id: string, name: string) {
    return { id, name };
  }

  /** List and project request for return of different data */
  function setProjectAwareHandler(
    projects: Array<{ id: string; name: string }>,
    conversationsFor: (options: { projectId?: string }) => Array<{ id: string; title: string; create_time: number }>,
    projectsFail = false,
  ) {
    const spy = vi.fn(async (message: { type: string; projectId?: string }) => {
      if (message.type === 'REQUEST_PROJECT_LIST') {
        return projectsFail ? { ok: false, error: '403' } : { ok: true, projects };
      }

      if (message.type === 'REQUEST_CONVERSATION_LIST') {
        return { ok: true, conversations: conversationsFor(message) };
      }

      return { ok: true };
    });

    fakeBrowser.runtime.sendMessage = spy as never;
    return spy;
  }

  function projectSelect(): HTMLSelectElement {
    return q<HTMLSelectElement>('[data-role=\'project\']');
  }

  async function selectProject(value: string): Promise<void> {
    const select = projectSelect();
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
  }

  it('First step down is“All Sessions”, Then there’s the project name', async () => {
    setProjectAwareHandler(
      [project('g-p-a', 'Research'), project('g-p-b', 'Work')],
      () => [conversation('a')],
    );

    await loadPopup();
    await flush();

    const options = [...projectSelect().options];

    expect(options).toHaveLength(3);
    // First fixed“All Sessions”, Other value Empty string (= No, I don’t projectId)
    expect(options[0].value).toBe('');
    expect(options.slice(1).map(option => option.textContent)).toEqual(['Research', 'Work']);
    expect(projectSelect().value).toBe('');
  });

  it('Press after cutting to the item projectId Re-play List and Clear Selected', async () => {
    const send = setProjectAwareHandler(
      [project('g-p-a', 'Research')],
      ({ projectId }) => (projectId ? [conversation('p1'), conversation('p2')] : [conversation('a')]),
    );

    await loadPopup();
    await flush();

    // Let’s get a full list first
    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    expect(checkboxes().every(box => box.checked)).toBe(true);

    await selectProject('g-p-a');

    const listCall = send.mock.calls
      .filter(call => (call[0] as { type?: string }).type === 'REQUEST_CONVERSATION_LIST')
      .at(-1)?.[0] as { projectId?: string };

    expect(listCall.projectId).toBe('g-p-a');
    expect(rows()).toHaveLength(2);
    // Switch items must be emptied or the previous item’s session will be exported together
    expect(checkboxes().some(box => box.checked)).toBe(false);
  });

  it('Show the number of items in the project mode export buttons file', async () => {
    setProjectAwareHandler(
      [project('g-p-a', 'Research')],
      ({ projectId }) => (projectId ? [conversation('p1'), conversation('p2')] : [conversation('a')]),
    );

    await loadPopup();
    await flush();
    await selectProject('g-p-a');

    expect(exportLabel()).toContain('2');
  });

  it('Export request to include the project context in project mode', async () => {
    const send = setProjectAwareHandler(
      [project('g-p-a', 'Research')],
      ({ projectId }) => (projectId ? [conversation('p1')] : []),
    );

    await loadPopup();
    await flush();
    await selectProject('g-p-a');

    q<HTMLButtonElement>('[data-role=\'select-all\']').click();
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    )?.[0] as { project?: { id: string; name: string } };

    expect(exportCall.project).toEqual({ id: 'g-p-a', name: 'Research' });
  });

  it('Cut back“All Sessions”Time emptied selection and press offset Reload', async () => {
    const send = setProjectAwareHandler(
      [project('g-p-a', 'Research')],
      ({ projectId }) => (projectId ? [conversation('p1')] : [conversation('a')]),
    );

    await loadPopup();
    await flush();
    await selectProject('g-p-a');
    q<HTMLButtonElement>('[data-role=\'select-all\']').click();

    await selectProject('');

    const listCall = send.mock.calls
      .filter(call => (call[0] as { type?: string }).type === 'REQUEST_CONVERSATION_LIST')
      .at(-1)?.[0] as { projectId?: string; offset?: number };

    expect(listCall.projectId).toBeUndefined();
    expect(listCall.offset).toBe(0);
    expect(checkboxes().some(box => box.checked)).toBe(false);
  });

  it('When loading toggle items, the old request result will not overwrite the list of new items', async () => {
    let releaseFirst: () => void = () => {};
    const firstPageGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let listCalls = 0;

    fakeBrowser.runtime.sendMessage = (async (message: { type: string; projectId?: string }) => {
      if (message.type === 'REQUEST_PROJECT_LIST') {
        return { ok: true, projects: [project('g-p-a', 'Research')] };
      }

      listCalls += 1;

      if (listCalls === 1) {
        await firstPageGate;
        return { ok: true, conversations: [conversation('old')], cursor: null };
      }

      return { ok: true, conversations: [conversation('p1')], cursor: null };
    }) as never;

    await loadPopup();
    await flush();

    // First request is still hanging and cut to the project
    await selectProject('g-p-a');
    releaseFirst();
    await flush();
    await flush();

    // Old responses must be abandoned or they will appear“List is the old item, projectId It’s new”
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('title-p1');
    // Old responses must be abandoned or they will appear“List is the old item, projectId It’s new”
    expect(document.body.textContent).not.toContain('title-old');
  });

  it('Down to Down When List Failed“All Sessions”, Statusbar gives readable error', async () => {
    setProjectAwareHandler([], () => [conversation('a')], true);

    await loadPopup();
    await flush();

    expect(projectSelect().options).toHaveLength(1);
    expect(rows()).toHaveLength(1);
    // Sessions can still be exported, but the reason the item is not available must be visible to the user
    expect(statusText()).toContain('403');
    expect(q<HTMLButtonElement>('[data-role=\'export-selected\']').disabled).toBe(false);
  });

  it('Project mode export one key to export all sessions (with unrolled pages loaded))', async () => {
    // Page 2: First list requests return cursor, Finish the remaining page when exporting
    const send = vi.fn(async (message: { type: string; projectId?: string; cursor?: string }) => {
      if (message.type === 'REQUEST_PROJECT_LIST') {
        return { ok: true, projects: [project('g-p-a', 'Research')] };
      }

      if (message.projectId && message.cursor === 'c2') {
        return { ok: true, conversations: [conversation('p3')], cursor: null };
      }

      if (message.projectId) {
        return { ok: true, conversations: [conversation('p1'), conversation('p2')], cursor: 'c2' };
      }

      return { ok: true, conversations: [] };
    });

    fakeBrowser.runtime.sendMessage = send as never;

    await loadPopup();
    await flush();
    await selectProject('g-p-a');

    // No session. Just be direct“Export the whole project”
    q<HTMLButtonElement>('[data-role=\'export-selected\']').click();
    await flush();

    const exportCall = send.mock.calls.find(
      call => (call[0] as { type?: string }).type === 'REQUEST_EXPORT_CONVERSATIONS',
    )?.[0] as unknown as { chatIds: string[] } | undefined;

    expect(exportCall?.chatIds).toEqual(['p1', 'p2', 'p3']);
  });

  it('More use of project mode scroll load cursor Not offset', async () => {
    const send = vi.fn(async (message: { type: string; projectId?: string; cursor?: string }) => {
      if (message.type === 'REQUEST_PROJECT_LIST') {
        return { ok: true, projects: [project('g-p-a', 'Research')] };
      }

      if (message.cursor) {
        return { ok: true, conversations: [conversation('p2')], cursor: null };
      }

      return { ok: true, conversations: [conversation('p1')], cursor: 'c2' };
    });

    fakeBrowser.runtime.sendMessage = send as never;

    await loadPopup();
    await flush();
    await selectProject('g-p-a');

    const list = q<HTMLDivElement>('[data-role=\'conversation-list\']');
    Object.defineProperty(list, 'scrollTop', { value: 1000, configurable: true });
    Object.defineProperty(list, 'clientHeight', { value: 500, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 1000, configurable: true });
    list.dispatchEvent(new Event('scroll'));
    await flush();

    const pagedCall = send.mock.calls
      .filter(call => (call[0] as { type?: string }).type === 'REQUEST_CONVERSATION_LIST')
      .at(-1)?.[0] as { cursor?: string; offset?: number };

    expect(pagedCall.cursor).toBe('c2');
    expect(pagedCall.offset).toBeUndefined();
    expect(rows()).toHaveLength(2);
  });
});
