# Technical design: change of the export and import entrance to fixed float

> Note: This programme has been implemented `docs/dev/specs/inline-entry-toolbar-mount.md` Replace (2026-12-19).

- Status: replaced
- Association ADR: `docs/adr/2026-11-24-inline-entry-floating-button.md`
- Association issue:  [#31](https://github.com/devcxl/chatgpt-markdown-exporter/issues/31)
- Related to Modules: `src/entrypoints/chatgpt.content/current-export-button.ts`, `src/entrypoints/chatgpt.content/index.ts`

## 1. Goal

Page“Export Current Dialogue”button to**Permanently fixed to the lower right corner of the eye**, the float control, and ChatGPT of DOM Structure completely decoupled; removal of the full set of boarding, observation and geometric leeway codes.

## 2. Status

`current-export-button.ts` Total 475 Line, Level 3 Mount Policy:

| Level | anchor | 2026-11-24 Actual |
|---|---|---|
| 1 | `[data-app-shell-header-obstacle="true"]` + `ms-auto` + `gap-toolbar-action` | Not available (number) 0) |
| 2 | `#conversation-header-actions` | Cannot initialise Evolution’s mail component |
| 3 | Float, `fixed` Position, press `TITLEBAR_SELECTOR` and header Geometrics for space | In force |

Consequences: `findToolbarTarget()` Always return `null`,  1, 2 Level and“Empty space detection”It’s all dead code; `MutationObserver` Still every time DOM Run the logic of containment on change. (The risk of self-inflicted is recorded in the note.)).

## 3. Approach

### 3.1 New `current-export-button.ts`

```
mountCurrentExportButton(onExport)
  ├─ injectButtonStyles()  // & Include Styles, position: fixed; Style node already exists and skips
  ├─ Existing button → return  // Wait
  ├─ createButton()        // Icon + t('common.export'), id unchanged
  └─ document.body.appendChild(button)
```

- ⁇  etc.: button exists and is not created; **Styles and Buttons Separated** —— Host Reset `head` (or development period HMR)It may be just a style, and the button is still there, and checking the button will make it de-localized to the default button
- No observation, no observation `reconcile`, No Geometric Calculation; SPA The button is not affected when route switching (staved in `body`, Rebuild without content)
- Click to return to keep the existing semantics: Ignore `!event.isTrusted`

### 3.2 Styles

```css
#cgpt-export-current-button {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483000;
  /* The rest (size, corner, font), focus-visible, icon) to follow the existing existing self-contained styles */
  background: var(--color-surface-elevated, Canvas);
  border: 1px solid var(--color-border-light, rgba(128,128,128,0.3));
  box-shadow: 0 2px 8px rgba(0,0,0,0.18);
}
@media (max-width: 639px) { #cgpt-export-current-button { display: none; } }
```

Colours continue to prioritize host CSS Variables and with fallback; Because of the float, the background and projection must be self-contained.

**hover It’s important to keep the background untransparent**: The board is translucent when it’s in the toolbar ghost Bottom colour (backside is) header, The body of the float is behind it, and translucently it will get the text through:

```css
#cgpt-export-current-button:hover {
  background-image: linear-gradient(var(--color-primary-ghost-hover, rgba(128,128,128,0.15)),
                                    var(--color-primary-ghost-hover, rgba(128,128,128,0.15)));
}
```

### 3.3 Delete List (Clean Break)

Exporting Symbols and Internal Functions: `findToolbarTarget`, `isElementVisible`, `isVisibleByComputedStyle`, `isExternalMutation`, `reconcileButtonPosition`, `positionFloating`, `collectHeaderOccupancy`, `findRightmostGap`, `getButtonWidth`, `getButtonHeight`, `attachTo`, `findMountTarget`, `observeHeader`, `CHECK_VISIBILITY_OPTIONS`.

Constant: `TOOLBAR_OBSTACLE_SELECTOR`, `TOOLBAR_LAYOUT_CLASS`, `TOOLBAR_GROUP_CLASS`, `LEGACY_HEADER_SELECTOR`, `TITLEBAR_SELECTOR`, `HEADER_INTERACTIVE_SELECTOR`, `FALLBACK_GAP`, `FALLBACK_TOP_FALLBACK`, `CURRENT_EXPORT_FALLBACK_ATTR`, `CURRENT_EXPORT_BUTTON_STYLE_ID` Reservations (requirement of uniqueness)).

Type: `MountTarget`, `MountResult` Delete.

`index.ts` and export logic**No change**.

## 4. test

`current-export-button.test.ts` Rewrite All as NonVariance Tests:

| Example | The assertion |
|---|---|
| Mount | `document.body` Direct sub-elements; `id` as `cgpt-export-current-button` |
| Wait | Call twice a row, DOM Only one button |
| Style Injecting | `<head>` only with style nodes and contains `position: fixed` and px Positioning (no repetition of assertion of specific values)) |
| Style Self-healing | Style node will be remounted for injection once removed by host |
| Click | trusted Event triggers the echo; `isTrusted=false` Do not trigger |
| No Monitor | Do not exaggerate during mount `MutationObserver` (Lock it ADR D3 and delete conclusions to prevent"Rewind"Logical Flow) |
| Hosts reconstruct content area | Button parent node remains `body` (Not involved in the reconstruction of host structures) |
| Accessible Name | `aria-label` It’s not empty, it’s not empty |

Coverage still needs to be met across the board 90% Threshold.

## 5. Borders and risks

| scene | Processing |
|---|---|
| No Session Page (`/`)Click | Continue existing error toast (`getCurrentChatId()` Throwing mistakes captured) |
| Share Page `/share/*` | Same as now, buttons are visible and available |
| Lower right corner occupied by host control | Known risks, confirmed by visual means; adjusted only in case of conflict `right/bottom` Values, no structural changes |
| Move Side Wing | Continue `display: none` |

## 6. Acceptance and inspection

- `pnpm typecheck && pnpm lint && pnpm test` All green
- `pnpm build` The products are on the project page, the regular dialogue page, the shared page, the front page, and the buttons are on the bottom right corner and are available
- `current-export-button.ts` Significant decline in the number of lines (expected) < 150 Line) No unquote sign left (`noUnusedLocals` Forced)
