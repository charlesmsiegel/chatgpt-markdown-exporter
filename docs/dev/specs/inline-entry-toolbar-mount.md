# Technical scenario: Export entry to the toolbar (Occupation chain) on the page + Autoreset)

- Status: Achieved
- Association ADR: `docs/adr/2026-12-19-inline-entry-toolbar-mount.md`
- Replace: `docs/dev/specs/inline-entry-floating-button.md`
- Related to Modules: `src/entrypoints/chatgpt.content/current-export-button.ts`, `current-export-button.test.ts`

## 1. Goal

Page“Export Current Dialogue”Buttons are no longer permanently fixed to the lower right side of the float, but instead you will be given priority to the top right corner of the session page“Share”button (same as the original toolbar icon button); downgraded by level when the anchor fails, the worst returning to the fixed float. Auto-regulates when the page structure changes/Remove.

## 2. Real observation (2026-12-19, Chromium 159)

| Item | Result |
|---|---|
| `[data-app-shell-header-obstacle]`, `#conversation-header-actions` | Still 0 (Old anchor not restored) |
| `[data-chat-share-button]` | Session Page 1 Number (visible); home page / Project Page / Empty Chat Page 0  |
| `[data-app-shell-main-titlebar]` | Pages, items, session pages; SPA Back DOM has 3 A copy (2  0×0 Hide) |
| Share button position | is located in `[data-app-shell-main-titlebar] .ms-auto` → `gap-toolbar-action` Button Group, 36×36 Circle Icon |
| Cache Session | Title bar container retained, share button node rebuilt; old page copy changed 0×0 Keep on DOM |
| Threadscreen | 400px The title bar, the sharing button is still visible at the mouth |
| Lower Right Float | 1280  And look at the mouth  composer Right“Listen to and write / Voice”Button Overlay |

## 3. implementation

### 3.1 Oscilloscope

```ts
resolveMountTarget():
  1. findVisible('[data-chat-share-button]')?.parentElement
     → { mode: 'toolbar', parent: Button Group, before: Sharing button }
  2. if getChatIdFromUrl() Empty → { mode: 'none' }   // Home Page / Project Page / Empty Chat Page
  3. findVisible('[data-app-shell-main-titlebar] .ms-auto')
     → { mode: 'toolbar', parent: Buttons, before: null }  // Add to End
  4. → { mode: 'floating' }  // body Bottom right corner
```

- Visibility: `getBoundingClientRect()` width and height > 0 (0×0 Hidden copy is not visible)
- `reconcile()`: Access/Create button → Set by Target `data-cgpt-mount` → You’re in position, or else `insertBefore` / `appendChild` / `remove`
- Button created once, listening `click`, `isTrusted` as true , and then call the current export echo

### 3.2 Autoreset

- `MutationObserver` Observation `document.body` (`childList + subtree`)
- Reconvert only schedule rAF (no rAF Time setTimeout Bottom of the pocket), `reconcile()`  Wait: don’t write when you’re in position  DOM, No self-absorption
- Clean Function (`mountCurrentExportButton` Return value) Disconnect the monitor and clear the echo

### 3.3 Styles (self-inclusion, two sets of modes))

- Foundation: `inline-flex`, `pointer-events: auto`, `font-family: inherit`
- `[data-cgpt-mount="toolbar"]`: 36×36, `border-radius: 9999px`, Transparency Bottom, hover `--color-secondary-ghost-hover` (fallback neutral ash, hidden `[data-cgpt-export-label]`
- `[data-cgpt-mount="floating"]`: Follow the original float style (`position: fixed; right/bottom: 16px`, White bottom, shadows, `@media (max-width: 639px)` Hide)
- `:focus-visible` Continue outline; Colours First Host CSS Variables and with fallback

## 4. test

`current-export-button.test.ts` Overwrite:

| Example | The assertion |
|---|---|
| Session Page Main anchor | Buttons before sharing parent groups, immediate sharing, `data-cgpt-mount="toolbar"` |
| Accessible Name | `aria-label` / `title` Non-empty, with text labels and icons |
| Wait | Mounting repeatedly only one button, one style, one observer |
| Hide Copy | 0×0 Share button/Button belts jumped, selecting visible anchor |
| Downgrade 1 | Hang to visible when no sharing button `.ms-auto` End |
| Downgrade 2 | Hang up without anchor body Float, CSS It’s got two modes and `position: fixed` |
| Non-session Page | Do not show buttons on the first page |
| SPA Switch | `/` → Session pages automatically mounted; anchor reconstruction auto-move; cut back `/` Auto remove |
| Style Self-healing | style Remount the node after it is cleared |
| rAF Missing | setTimeout It’s still re-enacting |
| Click Semantic | Credible click triggers back, implausible click ignores, repeats no repeat taps |
| Cleaning | Post-cleaning monitor is down |

## 5. Borders and risks

| scene | Processing |
|---|---|
| Share Page `/share/*` | `getChatIdFromUrl()` Recognised as session page; share buttons to walk main anchor, otherwise title bar/Float |
| After the first message from the new chat | URL Change `/c/...`, Share button appears → Automounter |
| Lower right corner occupied by host control | Only surface in floor-drive mode; toolbar mode not affected |
| Host Rebuild button group containers | Watcher rAF Auto-remount to new container after |
| Multiple copies hide title bar | All anchor queries filtered 0×0 Elements |
| Move Side Wing | Toolbar icons do not hide (400px Capable of being physically; float mode continues to be hidden |

## 6. Transport: daily inspection

use OpenCode Internal automation Every morning 04:30 (Asia/Shanghai)Start one `developer` Sub-intelligence body for real machine check:

- Start/Reuse headless Chromium (Load `dist/chrome-mv3`, Use your machine Chromium profile _Other Organiser)
- Opens the real session page, check buttons to mount levels, locations, visibility, and composer No overlap
- If anchor or position is abnormal: update anchor/Styles and Run `pnpm typecheck && pnpm lint && pnpm test`; Output diagnostics for manual processing when not determined
- Auto after fix `git commit` (Only the changes resulting from this inspection will be submitted, Conventional Commits Format) , No push, No, I won’t tag, No copy
