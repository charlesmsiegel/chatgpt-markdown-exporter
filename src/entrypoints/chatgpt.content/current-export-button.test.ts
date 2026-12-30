import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mountCurrentExportButton } from './current-export-button.ts';

/* The contract at the entry to the page (ADR 2026-12-19-inline-entry-toolbar-mount):
 *
 * Button First on the left of the top right-hand sharing button of the session page (toolbar Mode) No anchor pressed
 * Title Bar Button → Fixed float down; non-session pages are not displayed. Page structure changes are automatically re-mounted by the monitor.
 *
 * The host here DOM Revert the smallest structure on which the anchors depend (data Properties + .ms-auto),
 * Don’t lock it up. It’s not about the lockup Tailwind Class name or aria-label. */

const BUTTON_ID = 'cgpt-export-current-button';
const BUTTON_STYLE_ID = 'cgpt-export-current-button-style';

const stops: Array<() => void> = [];

function button(): HTMLButtonElement | null {
  return document.getElementById(BUTTON_ID) as HTMLButtonElement | null;
}

function mount(onExport: () => void = () => {}): () => void {
  const stop = mountCurrentExportButton(onExport);
  stops.push(stop);
  return stop;
}

function makeVisible(element: Element, size = 36): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    width: size,
    height: size,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: size,
    bottom: size,
    toJSON: () => ({}),
  } as DOMRect);
}

function makeInvisible(element: Element): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    width: 0,
    height: 0,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    toJSON: () => ({}),
  } as DOMRect);
}

function flush(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

interface AnchorFixture {
  header: HTMLElement;
  titlebar: HTMLElement;
  toolbar: HTMLElement;
  share: HTMLButtonElement;
  shareGroup: HTMLElement;
}

/* Revert 2026-12-19 The smallest skeleton of the real structure:
 * header > [data-app-shell-main-titlebar] > (Title Area, .ms-auto Buttons > Share button group) */
function appendShareAnchor(options: { visible?: boolean } = {}): AnchorFixture {
  const header = document.createElement('header');

  header.setAttribute('data-app-shell-titlebar', '');
  header.innerHTML = `
    <div data-app-shell-main-titlebar>
      <div data-app-shell-page-header><h1>Session Title</h1></div>
      <div class="ms-auto flex items-center gap-toolbar-action shrink-0">
        <div class="pointer-events-auto"><button type="button">Free discount</button></div>
        <div class="pointer-events-auto">
          <div class="flex min-w-0 items-center gap-toolbar-action">
            <button type="button" data-chat-share-button>Share</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(header);

  const share = header.querySelector('[data-chat-share-button]') as HTMLButtonElement;
  const titlebar = header.querySelector('[data-app-shell-main-titlebar]') as HTMLElement;
  const toolbar = header.querySelector('.ms-auto') as HTMLElement;

  if (options.visible !== false) {
    makeVisible(share);
    makeVisible(toolbar, 149);
  }

  return {
    header,
    titlebar,
    toolbar,
    share,
    shareGroup: share.parentElement as HTMLElement,
  };
}

function appendTitlebarOnly(options: { visible?: boolean } = {}): { toolbar: HTMLElement } {
  const titlebar = document.createElement('div');

  titlebar.setAttribute('data-app-shell-main-titlebar', '');
  titlebar.innerHTML = '<div class="ms-auto flex items-center gap-toolbar-action shrink-0"></div>';
  document.body.appendChild(titlebar);

  const toolbar = titlebar.querySelector('.ms-auto') as HTMLElement;

  if (options.visible !== false) {
    makeVisible(toolbar, 149);
  }

  return { toolbar };
}

describe('mountCurrentExportButton', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.getElementById(BUTTON_STYLE_ID)?.remove();
    history.replaceState(null, '', '/');
    // The monitor triggered the capture rAF; It’s a test to synchronize it, so it’s easy to say
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);

      return 1;
    });
  });

  afterEach(() => {
    while (stops.length > 0) {
      stops.pop()?.();
    }

    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    document.getElementById(BUTTON_STYLE_ID)?.remove();
    history.replaceState(null, '', '/');
  });

  it('Conversation pages Insert buttons to the left of Visible Sharing buttons (toolbar Mode)', () => {
    history.replaceState(null, '', '/c/abc123');

    const { share, shareGroup } = appendShareAnchor();

    mount();

    expect(button()).not.toBeNull();
    expect(button()?.parentElement).toBe(shareGroup);
    expect(button()?.nextElementSibling).toBe(share);
    expect(button()?.dataset.cgptMount).toBe('toolbar');
    expect(document.querySelectorAll(`#${BUTTON_ID}`)).toHaveLength(1);
  });

  it('Buttonbelt Accessible Name, title prompt, and contain text labels for float mode', () => {
    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();
    mount();

    const label = button()?.getAttribute('aria-label');

    expect(label).toBeTruthy();
    expect(button()?.title).toBe(label + ' (Shift-click for text only)');
    expect(button()?.querySelector('[data-cgpt-export-label]')?.textContent?.trim()).not.toBe('');
    expect(button()?.querySelector('svg')).not.toBeNull();
  });

  it('Repeat mounted tacks, etc.: only one button, one style, one observer', () => {
    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();

    const created: MutationObserver[] = [];

    class RecordingObserver extends MutationObserver {
      constructor(callback: MutationCallback) {
        super(callback);
        created.push(this);
      }
    }

    vi.stubGlobal('MutationObserver', RecordingObserver);

    mount();
    mount();
    mount();

    expect(created).toHaveLength(1);
    expect(document.querySelectorAll(`#${BUTTON_ID}`)).toHaveLength(1);
    expect(document.querySelectorAll(`#${BUTTON_STYLE_ID}`)).toHaveLength(1);
    expect(button()?.dataset.cgptMount).toBe('toolbar');
  });

  it('Filter 0×0 hidden title bar only to visible anchor', () => {
    history.replaceState(null, '', '/c/abc123');

    // First, put a hidden copy (old page residue)), DOM Order before visible anchor
    const hiddenHeader = document.createElement('header');

    hiddenHeader.innerHTML = `
      <div data-app-shell-main-titlebar>
        <div class="ms-auto"><button type="button" data-chat-share-button>Hide Sharing</button></div>
      </div>
    `;
    document.body.appendChild(hiddenHeader);
    makeInvisible(hiddenHeader.querySelector('[data-chat-share-button]') as HTMLElement);

    const { share, shareGroup } = appendShareAnchor();

    mount();

    expect(button()?.parentElement).toBe(shareGroup);
    expect(button()?.nextElementSibling).toBe(share);
    expect(hiddenHeader.contains(button())).toBe(false);
  });

  it('Down to the end of the Visible Title Bar button belt when the session page does not share the button', () => {
    history.replaceState(null, '', '/c/abc123');

    // You can’t choose the button belt for hidden copies
    const hidden = appendTitlebarOnly({ visible: false });

    makeInvisible(hidden.toolbar);
    const { toolbar } = appendTitlebarOnly();

    mount();

    expect(button()?.parentElement).toBe(toolbar);
    expect(button()?.nextElementSibling).toBeNull();
    expect(button()?.dataset.cgptMount).toBe('toolbar');
    expect(hidden.toolbar.contains(button())).toBe(false);
  });

  it('Decline to a right bottom fixed float when the session page does not have any anchor', () => {
    history.replaceState(null, '', '/c/abc123');

    mount();

    expect(button()?.parentElement).toBe(document.body);
    expect(button()?.dataset.cgptMount).toBe('floating');

    const css = document.getElementById(BUTTON_STYLE_ID)?.textContent ?? '';

    expect(css).toContain('[data-cgpt-mount="toolbar"]');
    expect(css).toContain('[data-cgpt-mount="floating"]');
    expect(css).toContain('position: fixed');
    expect(css).toMatch(/right:\s*\d+px/);
    expect(css).toMatch(/bottom:\s*\d+px/);
  });

  it('No buttons shown on non-session pages (even if titlebar buttons are visible))', () => {
    history.replaceState(null, '', '/');
    appendTitlebarOnly();

    mount();

    expect(button()).toBeNull();
  });

  it('Automount non-session pages after cut to session page', async () => {
    appendTitlebarOnly();
    mount();

    expect(button()).toBeNull();

    history.replaceState(null, '', '/c/abc123');
    const { share, shareGroup } = appendShareAnchor();
    await flush();

    expect(button()?.parentElement).toBe(shareGroup);
    expect(button()?.nextElementSibling).toBe(share);
    expect(button()?.dataset.cgptMount).toBe('toolbar');
  });

  it('The anchor will automatically move with the host reconstructed and re-use the same button', async () => {
    history.replaceState(null, '', '/c/abc123');

    const oldFixture = appendShareAnchor();
    const stop = mount();

    // Mount once to make sure the buttons are already there
    expect(button()?.parentElement).toBe(oldFixture.shareGroup);
    expect(stop).toBeTypeOf('function');

    oldFixture.header.remove();
    const newFixture = appendShareAnchor();
    await flush();

    expect(button()).not.toBeNull();
    expect(button()?.parentElement).toBe(newFixture.shareGroup);
    expect(button()?.nextElementSibling).toBe(newFixture.share);
    expect(document.querySelectorAll(`#${BUTTON_ID}`)).toHaveLength(1);
  });

  it('Automatically remove buttons after cutting back non-session pages', async () => {
    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();
    mount();

    expect(button()).not.toBeNull();

    history.replaceState(null, '', '/');
    document.body.innerHTML = '';
    await flush();

    expect(button()).toBeNull();
  });

  it('Style nodes are filled with injections once they are cleared by the host', () => {
    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();
    mount();

    document.getElementById(BUTTON_STYLE_ID)?.remove();
    expect(document.querySelectorAll(`#${BUTTON_STYLE_ID}`)).toHaveLength(0);

    mount();

    expect(document.querySelectorAll(`#${BUTTON_STYLE_ID}`)).toHaveLength(1);
    expect(document.querySelectorAll(`#${BUTTON_ID}`)).toHaveLength(1);
  });

  it('requestAnimationFrame Use when missing setTimeout Rewind the bottom', async () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    appendTitlebarOnly();
    mount();
    expect(button()).toBeNull();

    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });

    expect(button()?.dataset.cgptMount).toBe('toolbar');
  });

  it('Click on the button to trigger the export backshow, and untrustworthy clicks are ignored', () => {
    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();

    const onExport = vi.fn();
    // jsdom of Event.isTrusted is the insular attribute of the instance (consistent) false),
    // Could not simulate a real event, replace it with a registered one click Direct call after listening to a credible event.
    const captured: Array<(event: Event) => void> = [];
    const originalAdd = HTMLButtonElement.prototype.addEventListener;

    vi.spyOn(HTMLButtonElement.prototype, 'addEventListener').mockImplementation(
      function (this: HTMLButtonElement, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
        if (type === 'click') captured.push(listener as (event: Event) => void);
        originalAdd.call(this, type, listener, options);
      },
    );

    mount(onExport);

    // Repeating mount does not duplicate registered listening devices
    mount(onExport);
    expect(captured).toHaveLength(1);

    button()?.click();
    expect(onExport).not.toHaveBeenCalled();

    captured[0]({ isTrusted: true } as Event);
    expect(onExport).toHaveBeenCalledOnce();

    expect(button()?.parentElement).not.toBe(document.body);
    expect(document.querySelectorAll(`#${BUTTON_ID}`)).toHaveLength(1);
  });

  it('The monitor is not working after cleaning and credible clicks no longer trigger the echo', async () => {
    const onExport = vi.fn();
    const stop = mount(onExport);

    stop();

    history.replaceState(null, '', '/c/abc123');
    appendShareAnchor();
    await flush();

    expect(button()).toBeNull();
  });
});
