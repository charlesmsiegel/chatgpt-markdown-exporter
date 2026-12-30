# ADR: Export entrance on page to fixed float

- Date: 2026-11-24
- Status: replaced (see also `docs/adr/2026-12-19-inline-entry-toolbar-mount.md`)
- Association issue:  [#31](https://github.com/devcxl/chatgpt-markdown-exporter/issues/31), [#28](https://github.com/devcxl/chatgpt-markdown-exporter/issues/28)
- Associated Programmes: `docs/dev/specs/inline-entry-floating-button.md`

## Background

Page“Export Current Dialogue”Button Mount Point Dependence ChatGPT Apply internal structure of the shell.2026-09 and 2026-10 One at a time (`4772819`, `90d7ea5`), Every time, it’s a change of anchor:

- Main anchor: `[data-app-shell-header-obstacle="true"]` + `ms-auto` + `gap-toolbar-action`
- Sub-rigged: `#conversation-header-actions` (The old gray-time man’s department)
- Bottom: No host DOM, For `position: fixed` Float, press header Geometrical Space

2026-11-24 Measured on the item session page (`/g/g-p-.../c/<id>`): `[data-app-shell-header-obstacle="true"]` Number of **0**, `#conversation-header-actions` Cannot initialise Evolution’s mail component `body` Down——That’s what’s always going on 3 Bottom of the lid.

Conclusion: No previous two anchor points"Update required", is**The whole signal is gone**.Continue to pursue the new anchors, but only push the next failure, and each failure takes place in a way that the user does not see the button.

## Decision

### D1: No more hostess DOM

Button Permanent `position: fixed` Hang on `document.body`, It’s the final form. Cancel it“Plug priority, failure to downgrade”This is the link.

**Alternative to veto: re-search for header insertion points.** We need to do it again DOM The new structure is known and has been broken twice in the last three months; and this signal (CSS Modules Class name, stage `data-*` The property itself has no stability commitment.

**Alternatives to veto: aria-label Do anchors.** The Chinese-English interface label is different and has been disabled once in history.

### D2: Position and form fixed, not configured

Bottom Right 16px, Small capsule (in icons) + “Export”).No drag, no roll-out, no memory.

Reason: Any interaction needs to be durable, and“whether the export option is durable”It is still undetermined in itself (see map) Not yet specified).Introduce for a serviceable marginal gain storage Dependency is not cost-effective.

### D3: Remove Watch and Geometric Debarment (Clean Break)

Remove with the boarding strategy: `findToolbarTarget`, `findMountTarget`, `reconcileButtonPosition`, `observeHeader` + `MutationObserver`, `isExternalMutation`, `isElementVisible` / `isVisibleByComputedStyle`, `collectHeaderOccupancy` / `findRightmostGap` / `positionFloating`, `getButtonWidth` / `getButtonHeight`, and `TOOLBAR_*`, `LEGACY_HEADER_SELECTOR`, `TITLEBAR_SELECTOR`, `HEADER_INTERACTIVE_SELECTOR`, `FALLBACK_*`, `CURRENT_EXPORT_FALLBACK_ATTR`.

The removal of the monitor is the greatest benefit of this: it was originally used for the purpose of“Re-enactment of head after re-establishment”, The demand disappears when the position is fixed, and it carries the risk of self-inflicted self-inflicted (source note recorded) 1.5s Internal 4 The buttons are being pulled back and forth to the dead circle of the hidden layer).

**No Compatibility**: Do not keep old functions for future"Possible return"Use. Unverified codes only corrupt.

### D4: Return protection to non-variant test

The plan was“Put the real thing on DOM Snippet solidified as fixture The anchor contract test”.If there is no anchor, the program is disabled and the claim is replaced with the DOM n or a: button is `body` direct sub-elements, styles id Unique, repeat mounted lids, etc., click on trusted Ignored under events.

## Consequences

- Heads: the entry inside the page and the ChatGPT of DOM The structure is completely decorated, and the re-version will not lead to the loss of the portal; `current-export-button.ts` from 475 Line down to 100-line scale
- Negative: buttons are no longer lined with the native toolbar, visually a suspended control; a small fraction of the lower right corner is used to read long text
- Risk: If in the future ChatGPT Fill the lower right corner/The position can be adjusted to visual conflict and not to structural dependence
