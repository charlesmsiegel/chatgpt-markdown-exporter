# ADR: Page Export Entry Back Toolbar (Occupation Chain) + Autoreset)

- Date: 2026-12-19
- Status: Accepted
- Replace: `docs/adr/2026-11-24-inline-entry-floating-button.md` (D1 / D3 Part)
- Associated Programmes: `docs/dev/specs/inline-entry-toolbar-mount.md`

## Background

2026-11-24 of ADR Because the two-generation anchors are not working at the same time, the export buttons are permanently replaced by the permanent buttons `fixed` Float (bottom right corner) 16px), And you deleted the boarding strategy and the observation“ChatGPT There’s no stable signal on the head”.

2026-12-19 Real review (Chromium 159, `chatgpt.com/c/...` The premise has changed:

1. **The lower right is true to the upper layer composer Overlap**: 1280  Under the eye  composer Right“Listen to and write / Voice”button on——“Free on the bottom right corner”That’s not a good assumption.
2. **New semantic anchor has emerged on the page**:
   - `button[data-chat-share-button]` (Share button for session pages, functional semantic properties, not related to interface language)
   - `header[data-app-shell-titlebar]` / `[data-app-shell-main-titlebar]` (Pages, items, session pages)
   - Share button is located in `[data-app-shell-main-titlebar] .ms-auto` Right button `gap-toolbar-action` Button Group
3. **SPA Navigation will keep more than one 0×0 . Copy of the old titlebar**: `header[data-app-shell-titlebar]` and `[data-app-shell-main-titlebar]` - Yeah, I got it 3 Yeah, just 1 visible;sharing button nodes when switching sessions is rebuilt, titlebar container retained.
4. **Home Page / Project Page / No new empty chat page `[data-chat-share-button]`**; Session Create (URL Change `/c/...` . or the project session path).
5. Close Sidebar, 400px The titlebar and sharing button still exist under narrow vision.

Conclusions: **The host page does not guarantee a stable anchor**——`data-*` Properties are ChatGPT It’s been internalized. It’s been a new generation in two months (`data-app-shell-header-obstacle` → `data-app-shell-titlebar`).It’s not about solving this“Find a more stable alternative”, It’s“Oscilloscope + Autoreset + The bottom of the wall that never disappears”This mechanism.

## Decision

### D1: Main anchor is shared button left, downgraded

| Level | anchor | Location |
|---|---|---|
| Lord | Visible `[data-chat-share-button]` Direct parent container | In the button group before sharing buttons (`insertBefore(btn, shareBtn)`) |
| Downgrade 1 | Visible `[data-app-shell-main-titlebar] .ms-auto` Button Belt End | Right button on the title bar with rightmost button (only session pages used)) |
| Downgrade 2 | `document.body` | Bottom Right `fixed` Float (maintain current vertebrae)) |

- Show only session pages (`getChatIdFromUrl()` Parsing Session ID); Do not show buttons on home page, project page, empty new chat page.
- Main anchor doesn’t look URL Direct effect (with a sharing button is basically a session page)).
- All queries filter visibility: `getBoundingClientRect()` width and height > 0.Hide copy is 0×0 Empty shell (no) `display:none`), Just looking `getClientRects().length` It’s a miscalculation.

### D2: Toolbar Mode 36×36 Circle Icon Button

- Same as original sharing button: transparency bottom, `rounded-full`, hover Grey Bottom, Download Icon; `aria-label` and `title` use `panel.exportCurrentMd`
- Keep in button `<span data-cgpt-export-label>` Script, Toolbar Mode CSS Hide (in icons only), float mode
- A narrow screen does not hide toolbar icons (400px The predictions can be dropped; the float pattern follows `@media (max-width: 639px)` Hide
- Mode adopted `data-cgpt-mount` Properties Switch Styles (`toolbar` / `floating`), Do not write line-in styles

### D3: Light MutationObserver Autoreset

- Observation `document.body` of `childList + subtree`, rAF Once implemented after consolidation `reconcile()`
- `reconcile()`  Wait: Don’t touch the anchor when it’s in position  DOM; Buttons lost, anchor rebuilt, SPA Auto-routing or removal when route switching
- Only light search and position comparison, not geometrical / Avoidance / Monitors are back to protection (old code) 1000+ Line Source)
- Do not drag, roll out, position lasts long

### D4: Auto-recovery on run. Code-recovered manual confirmation

- Automatically downgraded to the float when the anchor is not working, and the user entrance is not lost, which is in itself automatically repaired.
- Selector updates silent automatic online: by daily OpenCode automation The inspection sub-psychologists do a real machine check. We’ve got anchors/Reconstruct the code and run tests after position problems, or output diagnostics (manual confirmation of release required)).

## Consequences

- Heads: buttons go back to the same row of the original toolbar, visually coordinated and without blocking composer; The anchor will be lost and the entrance will never disappear; SPA Automount Page Cut/Remove.
- Negative: reintroducing host DOM Dependence on an observer (and 2026-11-24 ADR D1/D3 of“Clean Break”On the contrary; observers, although light, every time DOM Change will run and wait for a check.
- Risk: If ChatGPT When re-establishing the shared button container, clear the unmanaged subnode, the button will be removed and immediately re-mounted by the monitor (which may cause a shake); if future connections `[data-chat-share-button]` / `[data-app-shell-main-titlebar]` It’s gone. The buttons will automatically return to the lower right layer composer Overlap, but functionality is still in place) and the anchor points are updated after daily inspection.
