import { t } from '../../i18n';
import { getChatIdFromUrl } from './page';

/* On conversation pages, insert the export button before Share or at the
 * end of the visible title bar. Use a floating button only as a fallback.
 * SPA navigation can leave hidden copies of the toolbar. Reconcile once
 * per animation frame to handle replacements without duplicating buttons.
 * See the toolbar mounting decision dated 2026-12-19. */

const CURRENT_EXPORT_BUTTON_ID = 'cgpt-export-current-button';
const CURRENT_EXPORT_BUTTON_STYLE_ID = 'cgpt-export-current-button-style';
const MOUNT_ATTRIBUTE = 'data-cgpt-mount';

/* Main anchor: Top right corner sharing button for session pages.data-chat-share-button is a functional syntax attribute,
 * Not related to interface language (cannot rely on)“Share / Share”This kind aria-label). */
const SHARE_BUTTON_SELECTOR = '[data-chat-share-button]';
/* Decline anchor: Apply the right button belt in the main header column of the shell (head page) / There are items on the project pages, only on the session pages). */
const TITLEBAR_TOOLBAR_SELECTOR = '[data-app-shell-main-titlebar] .ms-auto';

/* Margins to be kept on the edge of the float and the view (using the bottom mode)). */
const FLOATING_OFFSET = 16;

/* Styles contain injections: button styles for new pages are from CSS Modules, Old version of the tool class
 *  (btn-ghost, text-token-*)Invalid. Colour preference for host CSS Variable, with refund. */
const BUTTON_STYLES = `
#${CURRENT_EXPORT_BUTTON_ID} {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-family: inherit;
  cursor: pointer;
  pointer-events: auto;
  user-select: none;
}
#${CURRENT_EXPORT_BUTTON_ID} svg {
  flex: none;
}

/* Toolbar Mode: with ChatGPT Right Top Native Icon Button Same (36×36 Circle, Transparency Bottom, hover Gray Bottom) */
#${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="toolbar"] {
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--color-text-toolbar-action, inherit);
  font-size: 14px;
  line-height: 20px;
}
#${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="toolbar"]:hover {
  background-color: var(--color-secondary-ghost-hover, rgba(128, 128, 128, 0.15));
}
/* display only icons in toolbars; accessable names and title Clindials keep complete description */
#${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="toolbar"] [data-cgpt-export-label] {
  display: none;
}

/* Float pattern: the bottom of the pocket when the anchor is not found, fixed to the bottom right */
#${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="floating"] {
  position: fixed;
  right: ${FLOATING_OFFSET}px;
  bottom: ${FLOATING_OFFSET}px;
  z-index: 2147483000;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--color-border-light, rgba(128, 128, 128, 0.3));
  border-radius: 8px;
  background: var(--color-surface-elevated, Canvas);
  color: var(--color-text-toolbar-action, inherit);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
  font-size: 14px;
  line-height: 18px;
  white-space: nowrap;
}
#${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="floating"]:hover {
  /* Float suspension cannot be translucent: the body will see through. Replace with a light gradient over the base colour,
     Hold on surface Untransparent and simultaneous suspension feedback. */
  background-image: linear-gradient(
    var(--color-primary-ghost-hover, rgba(128, 128, 128, 0.15)),
    var(--color-primary-ghost-hover, rgba(128, 128, 128, 0.15))
  );
}
#${CURRENT_EXPORT_BUTTON_ID}:focus-visible {
  outline: 2px solid var(--color-ring, currentColor);
  outline-offset: 1px;
}
@media (max-width: 639px) {
  #${CURRENT_EXPORT_BUTTON_ID}[${MOUNT_ATTRIBUTE}="floating"] {
    display: none;
  }
}
`;

type MountTarget
  = | { mode: 'toolbar'; parent: Element; before: Element | null }
    | { mode: 'floating' }
    | { mode: 'none' };

let currentOnExport: ((images?: boolean) => void) | null = null;
let observer: MutationObserver | null = null;
let reconcileScheduled = false;

/**
 * Mount the export buttons in the page. Zipple etc.: Keep only one button, one monitor for repeated calls.
 *
 * Return cleanup function (disconnector and stop follow-up) reconcile), For testing and unloading.
 */
export function mountCurrentExportButton(
  onExport: (images?: boolean) => void,
): () => void {
  currentOnExport = onExport;
  reconcile();
  ensureObserver();

  return () => {
    observer?.disconnect();
    observer = null;
    currentOnExport = null;
    reconcileScheduled = false;
  };
}

/**
 * Consist to current anchor: put the button where it is or remove it by mode / Downgrade.
 * Wait——Don’t touch it when it’s right DOM, Avoid trigger for the next round MutationObserver.
 */
function reconcile(): void {
  if (!currentOnExport) {
    return;
  }

  injectButtonStyles();

  const target = resolveMountTarget();
  const existing = document.getElementById(CURRENT_EXPORT_BUTTON_ID) as HTMLButtonElement | null;

  if (target.mode === 'none') {
    existing?.remove();
    return;
  }

  const button = existing ?? createButton();

  if (button.dataset.cgptMount !== target.mode) {
    button.dataset.cgptMount = target.mode;
  }

  if (target.mode === 'floating') {
    if (button.parentElement !== document.body) {
      document.body.appendChild(button);
    }

    return;
  }

  if (
    button.parentElement !== target.parent
    || button.nextElementSibling !== target.before
  ) {
    target.parent.insertBefore(button, target.before);
  }
}

/* anchor priority: sharing button → Titlebar button belt (session page only))→ floats;not showing non-session pages.
 * SPA Navigation will keep 0×0 . Copies of old pages must be only visible elements. */
function resolveMountTarget(): MountTarget {
  const shareButton = findVisible(document.querySelectorAll(SHARE_BUTTON_SELECTOR));

  if (shareButton?.parentElement) {
    return { mode: 'toolbar', parent: shareButton.parentElement, before: shareButton };
  }

  if (!getChatIdFromUrl()) {
    return { mode: 'none' };
  }

  const toolbar = findVisible(document.querySelectorAll(TITLEBAR_TOOLBAR_SELECTOR));

  if (toolbar) {
    return { mode: 'toolbar', parent: toolbar, before: null };
  }

  return { mode: 'floating' };
}

function findVisible(elements: NodeListOf<Element>): Element | null {
  for (const element of elements) {
    if (isVisible(element)) {
      return element;
    }
  }

  return null;
}

/* Only geometrically: hidden copy is 0×0 empty shell (no) display:none),
 * getClientRects().length Still, it could be 1, So you have to look at the width. */
function isVisible(element: Element): boolean {
  const rect = element.getBoundingClientRect();

  return rect.width > 0 && rect.height > 0;
}

function ensureObserver(): void {
  if (observer) {
    return;
  }

  observer = new MutationObserver(() => {
    scheduleReconcile();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

function scheduleReconcile(): void {
  if (reconcileScheduled) {
    return;
  }

  reconcileScheduled = true;

  const run = (): void => {
    reconcileScheduled = false;
    reconcile();
  };

  if (typeof globalThis.requestAnimationFrame === 'function') {
    globalThis.requestAnimationFrame(run);
  }
  else {
    setTimeout(run, 0);
  }
}

function createButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.id = CURRENT_EXPORT_BUTTON_ID;
  button.type = 'button';

  const label = t('panel.exportCurrentMd');

  button.setAttribute('aria-label', label);
  button.title = label + ' (Shift-click for text only)';
  button.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="M10 3v8m0 0 3-3m-3 3-3-3M4.75 13.75v1.5A1.75 1.75 0 0 0 6.5 17h7A1.75 1.75 0 0 0 15.25 15.25v-1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
    </svg>
    <span data-cgpt-export-label>${t('common.export')}</span>
  `;
  button.addEventListener('click', (event) => {
    // Only accept real user clicks, ignore the send-out synthetic event
    if (!event.isTrusted) {
      return;
    }

    currentOnExport?.(!event.shiftKey);
  });

  return button;
}

function injectButtonStyles(): void {
  if (document.getElementById(CURRENT_EXPORT_BUTTON_STYLE_ID)) {
    return;
  }

  const style = document.createElement('style');
  style.id = CURRENT_EXPORT_BUTTON_STYLE_ID;
  style.textContent = BUTTON_STYLES;
  document.head.appendChild(style);
}
