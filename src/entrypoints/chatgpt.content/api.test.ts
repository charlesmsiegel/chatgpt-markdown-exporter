import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { ApiConversations } from '../../shared/chatgpt-types';

/* api.ts Direct docking ChatGPT Backend, test focus:
 * 1) Session Level token / Team accountId Cache and 401 Retry failed
 * 2) Share Page (__share__ Prefix) Move in DOM Data, not /conversation API
 * 3) fetchAllConversations Page breaks and early termination conditions */

function setUrl(href: string): void {
  const url = new URL(href);
  vi.stubGlobal('location', {
    href: url.href,
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
  });
}

async function loadApi() {
  vi.resetModules();
  return import('./api.ts');
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

const sessionResponse = () => jsonResponse({ accessToken: 'token-1' });

function conversationsResponse(items: ApiConversations['items'], total: number | null = null): Response {
  return jsonResponse({
    has_missing_conversations: false,
    items,
    limit: items.length,
    offset: 0,
    total,
  } satisfies ApiConversations);
}

function conversationItem(id: string) {
  return { id, title: `title-${id}`, create_time: 1 };
}

/** Remove the only matching request URL, For an asserted peer parameter */
function findRequestUrl(
  fetchMock: ReturnType<typeof vi.fn>,
  matcher: string | RegExp,
): URL {
  const call = fetchMock.mock.calls
    .map(call => String(call[0]))
    .find(url => (typeof matcher === 'string' ? url.includes(matcher) : matcher.test(url)));

  if (!call) {
    throw new Error(` No match requested ${String(matcher)} Peer `);
  }

  return new URL(call);
}

describe('getCurrentChatId', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Normal Session Page Return Original id', async () => {
    setUrl('https://chatgpt.com/c/abc-123');
    const { getCurrentChatId } = await loadApi();

    expect(getCurrentChatId()).toBe('abc-123');
  });

  it('Add Sharing Page __share__ Prefix to distinguish data sources', async () => {
    setUrl('https://chatgpt.com/share/share-1');
    const { getCurrentChatId } = await loadApi();

    expect(getCurrentChatId()).toBe('__share__share-1');
  });

  it('Non-session page toss readable error', async () => {
    setUrl('https://chatgpt.com/');
    const { getCurrentChatId } = await loadApi();

    expect(() => getCurrentChatId()).toThrow();
  });
});

describe('fetchApi', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Attached Bearer token and credentials', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return url.endsWith('/api/auth/session') ? sessionResponse() : jsonResponse({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    await fetchApi('/conversation/abc');

    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://chatgpt.com/backend-api/conversation/abc');
    expect(init.credentials).toBe('include');
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer token-1');
    expect((init.headers as Headers).get('X-Authorization')).toBe('Bearer token-1');
  });

  it('Not ChatGPT Domainnames unsupported error', async () => {
    setUrl('https://example.com/c/abc');
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/x')).rejects.toThrow();
  });

  it('I can’t get it accessToken Misstatement of time (session Not 2xx)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/x')).rejects.toThrow();
  });

  it('session Missing accessToken Misstatement of time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({})));
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/x')).rejects.toThrow();
  });

  it('Existence _account cookie Query and bring the team along accountId', async () => {
    document.cookie = '_account=ws-1';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      if (url.includes('/accounts/check')) {
        return jsonResponse({ accounts: { 'ws-1': { account: { account_id: 'acct-9' } } } });
      }
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    await fetchApi('/conversation/abc');

    const [, init] = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect((init.headers as Headers).get('Chatgpt-Account-Id')).toBe('acct-9');
  });

  it('accounts/check Not 2xx Not with accountId, But it’s still available', async () => {
    document.cookie = '_account=ws-1';
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      if (url.includes('/accounts/check')) return new Response('', { status: 403 });
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    const result = await fetchApi<{ ok: boolean }>('/conversation/abc');

    expect(result).toEqual({ ok: true });
    const [, init] = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect((init.headers as Headers).get('Chatgpt-Account-Id')).toBeNull();
  });

  it('401 Clear cache and try again (successful))', async () => {
    let apiCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      apiCalls += 1;
      return apiCalls === 1 ? new Response('', { status: 401 }) : jsonResponse({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    expect(await fetchApi<{ ok: boolean }>('/conversation/abc')).toEqual({ ok: true });
    expect(apiCalls).toBe(2);
  });

  it('401 Throw error when retrying failed (infinite retrying))', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return url.endsWith('/api/auth/session') ? sessionResponse() : new Response('', { status: 401 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/conversation/abc')).rejects.toThrow();
  });

  it('Not 2xx Throws the error message with the text', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return new Response('  detailed   failure  ', { status: 500, statusText: 'Server Error' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/conversation/abc')).rejects.toThrow(/detailed failure/);
  });

  it('Error body is empty and not added detail', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return new Response('', { status: 404, statusText: 'Not Found' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchApi } = await loadApi();

    await expect(fetchApi('/conversation/abc')).rejects.toThrow(/Not Found/);
  });
});

describe('fetchConversation', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Normal session Completion id field', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return jsonResponse({ title: 'T' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchConversation } = await loadApi();

    expect(await fetchConversation('abc-123')).toMatchObject({ id: 'abc-123', title: 'T' });
  });

  it('Unsigned chatId Use the current page id', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return jsonResponse({ title: 'T' });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { fetchConversation } = await loadApi();

    expect(await fetchConversation()).toMatchObject({ id: 'abc-123' });
  });

  it('Share Pages From Page DOM Read the data and strip it off __share__ Prefix', async () => {
    setUrl('https://chatgpt.com/share/share-1');
    const shareData = { title: 'Shared', mapping: {} };
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${
      JSON.stringify({ props: { pageProps: { serverResponse: { data: shareData } } } })
    }</script></body></html>`;

    vi.stubGlobal('fetch', vi.fn(async () => new Response(html, { status: 200 })));
    const { fetchConversation } = await loadApi();

    expect(await fetchConversation('__share__share-1')).toMatchObject({
      id: 'share-1',
      title: 'Shared',
    });
  });

  it('Errors thrown when sharing page data is missing', async () => {
    setUrl('https://chatgpt.com/share/share-1');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html></html>', { status: 200 })));
    const { fetchConversation } = await loadApi();

    await expect(fetchConversation('__share__share-1')).rejects.toThrow();
  });
});

describe('fetchConversations', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubSession(items: ApiConversations['items'], total: number | null = null) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return conversationsResponse(items, total);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('Collapse offset / limit Query Parameters', async () => {
    const fetchMock = stubSession([conversationItem('a')]);
    const { fetchConversations } = await loadApi();

    await fetchConversations(20, 10);

    expect(String(fetchMock.mock.calls[1][0]))
      .toBe('https://chatgpt.com/backend-api/conversations?offset=20&limit=10');
  });

  it('Use default parameters offset=0 / limit=100', async () => {
    const fetchMock = stubSession([conversationItem('a')]);
    const { fetchConversations } = await loadApi();

    await fetchConversations();

    expect(String(fetchMock.mock.calls[1][0]))
      .toBe('https://chatgpt.com/backend-api/conversations?offset=0&limit=100');
  });
});

describe('fetchAllConversations', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 2000 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubPages(pages: ApiConversations['items'][], total: number | null = null) {
    let call = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      const items = pages[Math.min(call, pages.length - 1)] ?? [];
      call += 1;
      return conversationsResponse(items, total);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('End immediately when returns less than one page', async () => {
    stubPages([[conversationItem('a'), conversationItem('b')]]);
    const { fetchAllConversations } = await loadApi();

    expect(await fetchAllConversations(100)).toHaveLength(2);
  });

  it('Continue requesting next page when page is full and add results', async () => {
    stubPages([
      Array.from({ length: 100 }, (_, index) => conversationItem(`a-${index}`)),
      [conversationItem('b-0')],
    ]);
    const { fetchAllConversations } = await loadApi();

    const items = await fetchAllConversations(200);

    expect(items).toHaveLength(101);
    expect(items[100].id).toBe('b-0');
  });

  it('Achieved maxConversations Break', async () => {
    stubPages([Array.from({ length: 100 }, (_, index) => conversationItem(`a-${index}`))]);
    const { fetchAllConversations } = await loadApi();

    expect(await fetchAllConversations(50)).toHaveLength(50);
  });

  it('by total Early end, no redundant pages requested', async () => {
    const fetchMock = stubPages(
      [Array.from({ length: 100 }, (_, index) => conversationItem(`a-${index}`))],
      100,
    );
    const { fetchAllConversations } = await loadApi();

    const items = await fetchAllConversations(500);

    expect(items).toHaveLength(100);
    // Once session + Once conversations
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('End when returning empty pages, avoiding loops', async () => {
    stubPages([[]]);
    const { fetchAllConversations } = await loadApi();

    expect(await fetchAllConversations(100)).toEqual([]);
  });

  it('onBatch Re-aligning to batch triggers', async () => {
    stubPages([
      Array.from({ length: 100 }, (_, index) => conversationItem(`a-${index}`)),
      [conversationItem('b-0')],
    ]);
    const { fetchAllConversations } = await loadApi();
    const batches: number[] = [];

    await fetchAllConversations(200, items => batches.push(items.length));

    expect(batches).toEqual([100, 1]);
  });
});

/* ------------------------------------------------------------------ */
/*  Project (snorlax gizmo)Side                                             */
/* ------------------------------------------------------------------ */

/* See peer and field facts research/project-api Branch
 * docs/research/project-gizmo-api.md, and docs/dev/specs/project-export.md §2. */

function sidebarProject(id: string, name?: string) {
  return {
    gizmo: {
      gizmo: {
        id,
        display: name === undefined ? undefined : { name },
        gizmo_type: 'snorlax',
      },
      conversations: { items: [], cursor: null },
    },
  };
}

describe('toEpochSeconds', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Numbers returned in seconds, decimal down', async () => {
    setUrl('https://chatgpt.com/c/abc');
    const { toEpochSeconds } = await loadApi();

    expect(toEpochSeconds(1700000000)).toBe(1700000000);
    expect(toEpochSeconds(1761765938.749404)).toBe(1761765938);
  });

  it('ISO 8601 String to sec', async () => {
    setUrl('https://chatgpt.com/c/abc');
    const { toEpochSeconds } = await loadApi();

    // Literally derived from independent conversions, avoiding self-identification with the same expression as realization
    expect(toEpochSeconds('2025-07-23T17:14:27.231284Z')).toBe(1753290867);
  });

  it('Unable to parsify value returns 0 Not NaN', async () => {
    setUrl('https://chatgpt.com/c/abc');
    const { toEpochSeconds } = await loadApi();

    expect(toEpochSeconds('not-a-date')).toBe(0);
    expect(toEpochSeconds(undefined)).toBe(0);
    expect(toEpochSeconds(null)).toBe(0);
  });
});

describe('fetchProjects', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubSidebar(pages: Array<{ items: unknown[]; cursor?: string | null }>) {
    let page = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      const body = pages[Math.min(page, pages.length - 1)];
      page += 1;
      return jsonResponse(body);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function sidebarUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
    return findRequestUrl(fetchMock, '/gizmos/snorlax/sidebar');
  }

  it('Unpack gizmo.gizmo Double-Standing Encoding', async () => {
    stubSidebar([{ items: [sidebarProject('g-p-aaa', 'Research')], cursor: null }]);
    const { fetchProjects } = await loadApi();

    expect(await fetchProjects()).toEqual([{ id: 'g-p-aaa', name: 'Research' }]);
  });

  it('Only one layer of compatibility gizmo Form', async () => {
    stubSidebar([{ items: [{ gizmo: { id: 'g-p-bbb', display: { name: 'Single Layer' } } }], cursor: null }]);
    const { fetchProjects } = await loadApi();

    expect(await fetchProjects()).toEqual([{ id: 'g-p-bbb', name: 'Single Layer' }]);
  });

  it('Filter Not g-p- Prefix entry (Customised) GPT Intract)', async () => {
    stubSidebar([{
      items: [sidebarProject('g-p-ccc', 'A'), sidebarProject('g-zzz', 'GPT'), sidebarProject('nonsense', 'X')],
      cursor: null,
    }]);
    const { fetchProjects } = await loadApi();

    expect((await fetchProjects()).map(p => p.id)).toEqual(['g-p-ccc']);
  });

  it('display.name Backsack items when empty or missing id', async () => {
    stubSidebar([{
      items: [sidebarProject('g-p-ddd', ''), sidebarProject('g-p-eee')],
      cursor: null,
    }]);
    const { fetchProjects } = await loadApi();

    expect(await fetchProjects()).toEqual([
      { id: 'g-p-ddd', name: 'g-p-ddd' },
      { id: 'g-p-eee', name: 'g-p-eee' },
    ]);
  });

  it('by cursor Turn page and null Terminating', async () => {
    const fetchMock = stubSidebar([
      { items: [sidebarProject('g-p-a')], cursor: 'p2' },
      { items: [sidebarProject('g-p-b')], cursor: null },
    ]);
    const { fetchProjects } = await loadApi();

    expect((await fetchProjects()).map(p => p.id)).toEqual(['g-p-a', 'g-p-b']);
    expect(fetchMock.mock.calls.filter(c => String(c[0]).includes('/gizmos/snorlax/sidebar'))).toHaveLength(2);
  });

  it('Home Page Request Not Taken cursor (Service-Pair cursor=0 return 500)', async () => {
    const fetchMock = stubSidebar([{ items: [], cursor: null }]);
    const { fetchProjects } = await loadApi();

    await fetchProjects();

    const url = sidebarUrl(fetchMock);

    expect(url.searchParams.has('cursor')).toBe(false);
  });

  it('The next page is the service end cursor', async () => {
    const fetchMock = stubSidebar([
      { items: [sidebarProject('g-p-a')], cursor: 'opaque-cursor' },
      { items: [sidebarProject('g-p-b')], cursor: null },
    ]);
    const { fetchProjects } = await loadApi();

    await fetchProjects();

    const sidebarCalls = fetchMock.mock.calls
      .map(call => String(call[0]))
      .filter(url => url.includes('/gizmos/snorlax/sidebar'))
      .map(url => new URL(url));

    expect(sidebarCalls).toHaveLength(2);
    expect(sidebarCalls[1].searchParams.get('cursor')).toBe('opaque-cursor');
  });

  it('No pass limit Only return 5 - The request must therefore be visible limit and owned_only', async () => {
    const fetchMock = stubSidebar([{ items: [], cursor: null }]);
    const { fetchProjects } = await loadApi();

    await fetchProjects();

    const url = sidebarUrl(fetchMock);

    expect(url.searchParams.get('limit')).toBe('50');
    expect(url.searchParams.get('owned_only')).toBe('true');
    // Embedded sessions significantly magnify the response and are not sufficient to form a complete list
    expect(url.searchParams.get('conversations_per_gizmo')).toBe('0');
  });

  it('No, I’m not gizmo Fields were discarded', async () => {
    stubSidebar([{ items: [{}, { gizmo: null }, sidebarProject('g-p-ok', 'OK')], cursor: null }]);
    const { fetchProjects } = await loadApi();

    expect((await fetchProjects()).map(p => p.id)).toEqual(['g-p-ok']);
  });

  it('Service repeats the same down cursor It’s over. It’s not unlimited', async () => {
    const fetchMock = stubSidebar([
      { items: [sidebarProject('g-p-x')], cursor: 'same' },
      { items: [sidebarProject('g-p-y')], cursor: 'same' },
    ]);
    const { fetchProjects } = await loadApi();

    expect((await fetchProjects()).map(p => p.id)).toEqual(['g-p-x', 'g-p-y']);
    expect(fetchMock.mock.calls.filter(c => String(c[0]).includes('/gizmos/snorlax/sidebar')))
      .toHaveLength(2);
  });

  it('Recurring items retained only once (cross-the-story overlapping))', async () => {
    stubSidebar([
      { items: [sidebarProject('g-p-dup', 'D')], cursor: 'p2' },
      { items: [sidebarProject('g-p-dup', 'D')], cursor: null },
    ]);
    const { fetchProjects } = await loadApi();

    expect((await fetchProjects()).map(p => p.id)).toEqual(['g-p-dup']);
  });
});

describe('fetchProjectConversations', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/c/abc-123');
    document.cookie = '_account=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function stubProjectPage(body: unknown) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/auth/session')) return sessionResponse();
      return jsonResponse(body);
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function projectUrl(fetchMock: ReturnType<typeof vi.fn>): URL {
    return findRequestUrl(fetchMock, /\/gizmos\/[^/]+\/conversations/);
  }

  it('Parameter Shapes Retweet Frontend: Home Page Not cursor, owned_only=false, limit Fixed 50', async () => {
    const fetchMock = stubProjectPage({ items: [], cursor: null });
    const { fetchProjectConversations } = await loadApi();

    await fetchProjectConversations('g-p-aaa');

    const url = projectUrl(fetchMock);

    expect(url.pathname).toContain('/gizmos/g-p-aaa/conversations');
    // Front End Test Request: ?limit=5&owned_only=false —— no cursor
    expect(url.searchParams.has('cursor')).toBe(false);
    expect(url.searchParams.get('owned_only')).toBe('false');
    expect(url.searchParams.get('limit')).toBe('50');
  });

  it('- Put it on ISO String Time Unified to epoch sec', async () => {
    stubProjectPage({
      items: [{
        id: 'c1',
        title: 'T',
        create_time: '2025-07-23T17:14:27.231284Z',
        update_time: '2025-08-17T20:49:57.087149Z',
        gizmo_id: 'g-p-aaa',
      }],
      cursor: null,
    });
    const { fetchProjectConversations } = await loadApi();

    const page = await fetchProjectConversations('g-p-aaa');

    expect(page.items[0]).toMatchObject({
      id: 'c1',
      title: 'T',
      create_time: 1753290867,
      update_time: 1755463797,
      gizmo_id: 'g-p-aaa',
    });
  });

  it('Missing update_time Always fill fields, missing gizmo_id Chile null', async () => {
    stubProjectPage({
      items: [{ id: 'c1', title: 'T', create_time: '2025-07-23T17:14:27Z' }],
      cursor: null,
    });
    const { fetchProjectConversations } = await loadApi();

    const page = await fetchProjectConversations('g-p-aaa');

    expect(page.items[0].update_time).toBeUndefined();
    expect(page.items[0].gizmo_id).toBeNull();
  });

  it('Passage Service cursor For next page, end page is null', async () => {
    stubProjectPage({ items: [], cursor: 'next-1' });
    const { fetchProjectConversations } = await loadApi();

    expect((await fetchProjectConversations('g-p-aaa', 'prev-1')).cursor).toBe('next-1');
  });

  it('Last time cursor As-is-with-request (untransparent strings, do not convert values))', async () => {
    const fetchMock = stubProjectPage({ items: [], cursor: null });
    const { fetchProjectConversations } = await loadApi();

    await fetchProjectConversations('g-p-aaa', 'abc');

    expect(projectUrl(fetchMock).searchParams.get('cursor')).toBe('abc');
  });

  it('Empty string cursor As One null (Caller Press null Page at the end of the judgement)', async () => {
    stubProjectPage({ items: [], cursor: '' });
    const { fetchProjectConversations } = await loadApi();

    const page = await fetchProjectConversations('g-p-aaa');

    expect(page.cursor).toBeNull();
  });

  it('Response deficit items When on an empty list', async () => {
    stubProjectPage({});
    const { fetchProjectConversations } = await loadApi();

    const page = await fetchProjectConversations('g-p-aaa');

    expect(page.items).toEqual([]);
    expect(page.cursor).toBeNull();
  });
});
