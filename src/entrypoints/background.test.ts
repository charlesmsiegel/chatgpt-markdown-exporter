import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { fakeBrowser } from '@webext-core/fake-browser';

/* background It’s the only way to get the message and download it. The test is focused on the right thing:
 * 1) Download parameters (url / filename / saveAs / conflictAction)& Size Limit
 * 2) Download failure must be returned {ok:false}, We can’t do it quietly
 * 3) popup Request made tabs.sendMessage Forward, abnormally converted {ok:false}
 * 4) Injection of open tabs at installation
 *
 * fake-browser Subject Exposure trigger(), Directly triggerable onInstalled / onRemoved;
 * downloads.download Not achieved, must be given a customary value. */

type BackgroundModule = { default: () => void };

async function loadBackground(userAgent?: string): Promise<BackgroundModule> {
  vi.resetModules();

  if (userAgent) {
    Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  }

  const module = await import('./background.ts');

  return module as unknown as BackgroundModule;
}

type DownloadChangeListener = (delta: { id: number; state?: { current?: string } }) => void;

let downloadChangeListeners: DownloadChangeListener[] = [];

/** Start background And back to downloads.download Injecting spy */
function start(downloadResult: number | (() => Promise<number>) = 1) {
  const download = vi.fn(
    typeof downloadResult === 'function'
      ? downloadResult
      : async () => downloadResult,
  );

  fakeBrowser.downloads.download = download as never;

  // fake-browser Not achieved downloads.onChanged (addListener It’s gonna be wrong),
  // And trigger() It’s not going to send it background Registered listening devices,
  // So take over the listening list on your own, so that you can assert it Object URL Recycled.
  downloadChangeListeners = [];
  const onChanged = fakeBrowser.downloads.onChanged as unknown as {
    addListener: (listener: DownloadChangeListener) => void;
    removeListener: (listener: DownloadChangeListener) => void;
    hasListeners: () => boolean;
  };

  onChanged.addListener = (listener) => {
    downloadChangeListeners.push(listener);
  };
  onChanged.removeListener = (listener) => {
    downloadChangeListeners = downloadChangeListeners.filter(item => item !== listener);
  };
  onChanged.hasListeners = () => downloadChangeListeners.length > 0;

  return download;
}

/** Simulate browser download, trigger background Registered onChanged Listening */
function emitDownloadChanged(delta: { id: number; state?: { current?: string } }): void {
  for (const listener of [...downloadChangeListeners]) {
    listener(delta);
  }
}

/** Checkout downloads.download Parameters for first call (mock Parameter type unknown, concentrated here) */
function firstDownloadOptions(download: ReturnType<typeof vi.fn>): Record<string, unknown> {
  return (download.mock.calls as unknown as Array<[Record<string, unknown>]>)[0][0];
}

/** onInstalled Trigger Parameters for Events */
function installedDetails(): { reason: 'install'; temporary: boolean } {
  return { reason: 'install', temporary: false };
}

describe('background Download Message', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('DOWNLOAD_MARKDOWN Return on success ok, and use data URL and uniquify', async () => {
    const download = start(1);
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'ChatGPT/a.md', content: 'hello' },
    });

    expect(response).toEqual({ ok: true });
    expect(download).toHaveBeenCalledOnce();

    const options = firstDownloadOptions(download) as {
      url: string;
      filename: string;
      saveAs: boolean;
      conflictAction: string;
    };

    expect(options.url.startsWith('data:text/markdown;charset=utf-8;base64,')).toBe(true);
    expect(Buffer.from(options.url.split(',')[1], 'base64').toString()).toBe('hello');
    expect(options.filename).toBe('ChatGPT/a.md');
    expect(options.saveAs).toBe(true);
    expect(options.conflictAction).toBe('uniquify');
  });

  it('DOWNLOAD_MARKDOWN Return when parameter is illegal ok:false Not reject', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md' },
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('More than content 64MB Download denied', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x'.repeat(64 * 1024 * 1024 + 1) },
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('Sending error back to caller when browser refuses to download', async () => {
    start(async () => {
      throw new Error('download rejected');
    });
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x' },
    });

    expect(response).toEqual({ ok: false, error: 'download rejected' });
  });

  it('DOWNLOAD_ZIP Return when parameter is illegal ok:false', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: 'not-an-array',
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('DOWNLOAD_ZIP Return when entry is illegal ok:false', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: [{ filename: 'a.md', content: 1 }],
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('ZIP File list is empty and download is refused', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: [],
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('ZIP The number of files is perfect 500 Time release', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: Array.from({ length: 500 }, (_, index) => ({
        filename: `a-${index}.md`,
        content: 'x',
      })),
    });

    expect(response).toMatchObject({ ok: true });
    expect(download).toHaveBeenCalled();
  });

  it('ZIP Number of files exceeded 500 Rejected', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: Array.from({ length: 501 }, (_, index) => ({
        filename: `a-${index}.md`,
        content: 'x',
      })),
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('ZIP Inner and individual text files exceeding 64MB Rejected', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: [{ filename: 'big.md', content: 'x'.repeat(64 * 1024 * 1024 + 1) }],
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('ZIP Total sizes above 256MB Rejected (included) base64 Resource estimates)', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: [{
        filename: 'a.png',
        content: '',
        // base64 Length × 0.75 ≈ 258MB, More than 256MB Upper limit
        data: `data:image/png;base64,${'A'.repeat(344 * 1024 * 1024)}`,
      }],
    });

    expect(response).toMatchObject({ ok: false });
    expect(download).not.toHaveBeenCalled();
  });

  it('ZIP Unsolved base64 Estimated size does not include data URL Prefix', async () => {
    const download = start();
    (await loadBackground()).default();

    // Prefix itself is not included in the estimate, 13MB base64 → About 9.75MB, Should be adopted
    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a.zip',
      files: [{
        filename: 'a.bin',
        content: '',
        data: `data:application/octet-stream;base64,${'A'.repeat(13 * 1024 * 1024)}`,
      }],
    });

    expect(response).toEqual({ ok: true });
    expect(download).toHaveBeenCalledOnce();
  });

  it('ZIP Pack as compressed and clear filenames when download is successful', async () => {
    const download = start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_ZIP',
      filename: 'a:b.zip',
      files: [{ filename: 'ChatGPT/a.md', content: 'hello' }],
    });

    expect(response).toEqual({ ok: true });
    const options = firstDownloadOptions(download) as { filename: string; url: string };

    expect(options.filename).toBe('ab.zip');
    expect(options.url.startsWith('data:application/zip;base64,')).toBe(true);
  });

  it('Firefox use blob URL, And recover after the download has been completed Object URL', async () => {
    const download = start(7);
    (await loadBackground('Mozilla/5.0 Firefox/120.0')).default();

    // Firefox Path needs to wait until the download is completed before returning (object) URL We’ll have to wait until the download is over)
    const pending = browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x' },
    });

    await vi.waitFor(() => expect(download).toHaveBeenCalledOnce());

    const options = firstDownloadOptions(download) as { url: string };
    expect(options.url.startsWith('blob:')).toBe(true);
    expect(downloadChangeListeners).toHaveLength(1);

    emitDownloadChanged({ id: 7, state: { current: 'complete' } });

    await expect(pending).resolves.toEqual({ ok: true });
    // Clean up the wires and get rid of them
    expect(downloadChangeListeners).toHaveLength(0);
  });

  it('Firefox Recovering and returning successfully when download is interrupted (browser has taken over files))', async () => {
    const download = start(9);
    (await loadBackground('Mozilla/5.0 Firefox/120.0')).default();

    const pending = browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x' },
    });

    await vi.waitFor(() => expect(download).toHaveBeenCalledOnce());
    emitDownloadChanged({ id: 9, state: { current: 'interrupted' } });

    await expect(pending).resolves.toEqual({ ok: true });
    expect(downloadChangeListeners).toHaveLength(0);
  });

  it('Firefox Other downloads ID Notifier does not affect current downloads', async () => {
    const download = start(11);
    (await loadBackground('Mozilla/5.0 Firefox/120.0')).default();

    const pending = browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x' },
    });

    await vi.waitFor(() => expect(download).toHaveBeenCalledOnce());
    emitDownloadChanged({ id: 999, state: { current: 'complete' } });
    emitDownloadChanged({ id: 11, state: { current: 'complete' } });

    await expect(pending).resolves.toEqual({ ok: true });
  });

  it('Firefox Recycles when downloads are rejected blob URL & Send back errors', async () => {
    start(async () => {
      throw new Error('rejected');
    });
    (await loadBackground('Mozilla/5.0 Firefox/120.0')).default();

    const response = await browser.runtime.sendMessage({
      type: 'DOWNLOAD_MARKDOWN',
      file: { filename: 'a.md', content: 'x' },
    });

    expect(response).toEqual({ ok: false, error: 'rejected' });
  });

  it('Non-download message does not generate response', async () => {
    start();
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({ type: 'SOME_OTHER_MESSAGE' });

    expect(response).toBeUndefined();
  });
});

describe('background popup Forward', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('No, I’m not ChatGPT Return error when tab', async () => {
    fakeBrowser.tabs.query = (async () => []) as never;
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });

    expect(response).toMatchObject({ ok: false });
  });

  it('Forward list request to the tab if available content script', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
    const send = vi.fn(async () => ({ ok: true, conversations: [] }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      offset: 0,
      limit: 20,
    });

    expect(response).toEqual({ ok: true, conversations: [] });
    expect(send).toHaveBeenCalledWith(3, {
      type: 'REQUEST_CONVERSATION_LIST',
      offset: 0,
      limit: 20,
    });
  });

  it('content script Not Ready (PING Backlink failed on timeout)', async () => {
    vi.useFakeTimers();

    try {
      fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
      fakeBrowser.tabs.sendMessage = (async () => {
        throw new Error('no receiver');
      }) as never;
      (await loadBackground()).default();

      const pending = browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });
      await vi.advanceTimersByTimeAsync(30 * 100);
      const response = await pending;

      expect(response).toMatchObject({ ok: false });
    }
    finally {
      vi.useRealTimers();
    }
  });

  it('Failed to return communication during forwarding anomaly', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
    let calls = 0;
    fakeBrowser.tabs.sendMessage = (async () => {
      calls += 1;
      // First time PING The mission, then the business goes down
      if (calls === 1) return { ok: true };
      throw new Error('boom');
    }) as never;
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });

    expect(response).toMatchObject({ ok: false });
  });

  it('Export Request Forward chatIds and Options', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
    const send = vi.fn(async () => ({ ok: true }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['a', 'b'],
      includeFrontmatter: true,
      includeTimestamps: false,
      timestamp24h: true,
      fenceMessages: true,
    });

    expect(response).toEqual({ ok: true });
    expect(send).toHaveBeenCalledWith(3, {
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['a', 'b'],
      includeFrontmatter: true,
      includeTimestamps: false,
      timestamp24h: true,
      fenceMessages: true,
    });
  });

  it('Forward list request to content script', async () => {
    const send = vi.fn(async () => ({ ok: true, projects: [{ id: 'g-p-a', name: 'A' }] }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    const response = await browser.runtime.sendMessage({ type: 'REQUEST_PROJECT_LIST' });

    expect(send).toHaveBeenCalledWith(3, { type: 'REQUEST_PROJECT_LIST' });
    expect(response).toEqual({ ok: true, projects: [{ id: 'g-p-a', name: 'A' }] });
  });

  it('Take forward item session list requests when projectId and cursor', async () => {
    const send = vi.fn(async () => ({ ok: true, conversations: [] }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    await browser.runtime.sendMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 'g-p-aaa',
      cursor: 'c1',
    });

    expect(send).toHaveBeenCalledWith(3, expect.objectContaining({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 'g-p-aaa',
      cursor: 'c1',
    }));
  });

  it('Take the context of the item when forwarding export requests', async () => {
    const send = vi.fn(async () => ({ ok: true }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    await browser.runtime.sendMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['c1'],
      includeFrontmatter: true,
      includeTimestamps: false,
      timestamp24h: true,
      fenceMessages: false,
      project: { id: 'g-p-aaa', name: 'P' },
    });

    expect(send).toHaveBeenCalledWith(3, expect.objectContaining({
      project: { id: 'g-p-aaa', name: 'P' },
    }));
  });

  it('Skip a already documented tab PING - The expedition', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
    const send = vi.fn(async () => ({ ok: true, conversations: [] }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    // Create a pre-ready record
    await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });
    send.mockClear();

    await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });

    // The second one should not be sent again PING
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('The tab closes and needs to be re-detected', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 3 }]) as never;
    const send = vi.fn(async () => ({ ok: true, conversations: [] }));
    fakeBrowser.tabs.sendMessage = send as never;
    (await loadBackground()).default();

    await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });
    fakeBrowser.tabs.onRemoved.trigger(3, { windowId: 1, isWindowClosing: false });
    send.mockClear();

    await browser.runtime.sendMessage({ type: 'REQUEST_CONVERSATION_LIST' });

    expect(send).toHaveBeenCalled();
  });
});

describe('background Injection on installation', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('content script Do not re-injecte when ready', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 5 }]) as never;
    fakeBrowser.tabs.sendMessage = (async () => ({ ok: true })) as never;
    const inject = vi.fn(async () => []);
    fakeBrowser.scripting.executeScript = inject as never;
    (await loadBackground()).default();

    await fakeBrowser.runtime.onInstalled.trigger(installedDetails());

    expect(inject).not.toHaveBeenCalled();
  });

  it('Injection when a mission fails content script', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 5 }]) as never;
    fakeBrowser.tabs.sendMessage = (async () => {
      throw new Error('no receiver');
    }) as never;
    const inject = vi.fn(async () => []);
    fakeBrowser.scripting.executeScript = inject as never;
    (await loadBackground()).default();

    const triggered = fakeBrowser.runtime.onInstalled.trigger(installedDetails());

    await vi.waitFor(() => {
      expect(inject).toHaveBeenCalledWith({
        target: { tabId: 5 },
        files: ['/content-scripts/chatgpt.js'],
      });
    }, { timeout: 5000 });

    await triggered;
  }, 15_000);

  it('The injection failed only with logs, without prejudice to the subsequent tab', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: 5 }, { id: 6 }]) as never;
    fakeBrowser.tabs.sendMessage = (async () => {
      throw new Error('no receiver');
    }) as never;
    const inject = vi.fn(async ({ target }: { target: { tabId: number } }) => {
      if (target.tabId === 5) throw new Error('cannot inject');
      return [];
    });
    fakeBrowser.scripting.executeScript = inject as never;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    (await loadBackground()).default();

    const triggered = fakeBrowser.runtime.onInstalled.trigger(installedDetails());

    await vi.waitFor(() => {
      expect(inject).toHaveBeenCalledTimes(2);
    }, { timeout: 5000 });

    await triggered;
    expect(consoleError).toHaveBeenCalled();
  }, 15_000);

  it('Tab not available id Skip', async () => {
    fakeBrowser.tabs.query = (async () => [{ id: undefined }]) as never;
    const inject = vi.fn(async () => []);
    fakeBrowser.scripting.executeScript = inject as never;
    (await loadBackground()).default();

    await fakeBrowser.runtime.onInstalled.trigger(installedDetails());

    expect(inject).not.toHaveBeenCalled();
  });

  it('Do not leave an anomaly when the query tab itself fails', async () => {
    fakeBrowser.tabs.query = (async () => {
      throw new Error('tabs unavailable');
    }) as never;
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    (await loadBackground()).default();

    await expect(async () => {
      await fakeBrowser.runtime.onInstalled.trigger(installedDetails());
    }).not.toThrow();
    expect(consoleError).toHaveBeenCalled();
  });
});
