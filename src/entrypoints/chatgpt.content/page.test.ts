import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/* page.ts All dependent location and DOMParser, use stubGlobal Toggle Page Status.
 * fetchShareConversationFromPage Overwrite Next.js (__NEXT_DATA__)and Remix (__remixContext)
 * Two resolution paths, which are the only source of data exported from the shared page. */

const ORIGINAL_LOCATION = window.location;

function setUrl(href: string): void {
  const url = new URL(href);
  vi.stubGlobal('location', {
    href: url.href,
    origin: url.origin,
    pathname: url.pathname,
    search: url.search,
  });
}

async function loadPage() {
  vi.resetModules();
  return import('./page.ts');
}

function htmlResponse(html: string): Response {
  return new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html' },
  });
}

describe('getChatIdFromUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    void ORIGINAL_LOCATION;
  });

  it('Parsing /c/<id>', async () => {
    setUrl('https://chatgpt.com/c/abc-123');
    const { getChatIdFromUrl } = await loadPage();

    expect(getChatIdFromUrl()).toBe('abc-123');
  });

  it('Parsing /share/<id>', async () => {
    setUrl('https://chatgpt.com/share/share-1');
    const { getChatIdFromUrl } = await loadPage();

    expect(getChatIdFromUrl()).toBe('share-1');
  });

  it('Parsing the prefix from the team /g/<workspace>/c/<id>', async () => {
    setUrl('https://chatgpt.com/g/my-team/c/team-chat-1');
    const { getChatIdFromUrl } = await loadPage();

    expect(getChatIdFromUrl()).toBe('team-chat-1');
  });

  it('Return non-session page null', async () => {
    setUrl('https://chatgpt.com/');
    const { getChatIdFromUrl } = await loadPage();

    expect(getChatIdFromUrl()).toBeNull();
  });

  it('Bring Query Threads / Removes after path id', async () => {
    setUrl('https://chatgpt.com/c/abc-123?model=gpt-4');
    const { getChatIdFromUrl } = await loadPage();

    expect(getChatIdFromUrl()).toBe('abc-123');
  });
});

describe('isSharePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    void ORIGINAL_LOCATION;
  });

  it('Share Page Return true', async () => {
    setUrl('https://chatgpt.com/share/share-1');
    const { isSharePage } = await loadPage();

    expect(isSharePage()).toBe(true);
  });

  it('Share Pages“Continuation of dialogue”It’s also a shared page', async () => {
    setUrl('https://chatgpt.com/share/share-1/continue');
    const { isSharePage } = await loadPage();

    expect(isSharePage()).toBe(true);
  });

  it('Normal Session Return false', async () => {
    setUrl('https://chatgpt.com/c/abc-123');
    const { isSharePage } = await loadPage();

    expect(isSharePage()).toBe(false);
  });
});

describe('fetchShareConversationFromPage', () => {
  beforeEach(() => {
    setUrl('https://chatgpt.com/share/share-1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('Parsing __NEXT_DATA__ session data', async () => {
    const data = { title: 'From Next', mapping: {} };
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${
      JSON.stringify({ props: { pageProps: { serverResponse: { data } } } })
    }</script></body></html>`;

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toEqual(data);
  });

  it('Parsing Remix of __remixContext', async () => {
    const data = { title: 'From Remix', mapping: {} };
    const payload = {
      state: { loaderData: { 'routes/share.$shareId.($action)': { serverResponse: { data } } } },
    };
    const html = `<html><body><script>window.__remixContext = ${
      JSON.stringify(payload)
    };</script></body></html>`;

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toEqual(data);
  });

  it('__remixContext Do not break by mistake when containing string brackets', async () => {
    const data = { title: 'Braces {in} string', mapping: {} };
    const payload = {
      marker: 'a } brace inside string',
      state: { loaderData: { 'routes/share.$shareId.($action)': { serverResponse: { data } } } },
    };
    const html = `<html><body><script>window.__remixContext = ${
      JSON.stringify(payload)
    };</script></body></html>`;

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toEqual(data);
  });

  it('Response Africa 2xx Back on time null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 403 })));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('Returns when both data sources are missing null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse('<html><body>nothing</body></html>')));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('__NEXT_DATA__ Missing serverResponse Back on time null', async () => {
    const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${
      JSON.stringify({ props: { pageProps: {} } })
    }</script></body></html>`;

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('__remixContext There’s no match for it loaderData Back on time null', async () => {
    const html = '<html><body><script>window.__remixContext = {"state":{"loaderData":{}}};</script></body></html>';

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('__remixContext Return when value is given without object starter null', async () => {
    const html = '<html><body><script>window.__remixContext = null;</script></body></html>';

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('__remixContext Back when brackets are closed null', async () => {
    const html = '<html><body><script>window.__remixContext = {"state": {"loaderData": {</script></body></html>';

    vi.stubGlobal('fetch', vi.fn(async () => htmlResponse(html)));
    const { fetchShareConversationFromPage } = await loadPage();

    expect(await fetchShareConversationFromPage()).toBeNull();
  });

  it('Here credentials: include Request Current Page', async () => {
    const fetchMock = vi.fn(async () => htmlResponse('<html></html>'));
    vi.stubGlobal('fetch', fetchMock);
    const { fetchShareConversationFromPage } = await loadPage();

    await fetchShareConversationFromPage();

    expect(fetchMock).toHaveBeenCalledWith(
      'https://chatgpt.com/share/share-1',
      { credentials: 'include' },
    );
  });
});
