---
title: For internal entry to fixed float
id: task-003
parent: 31
issue: null
depends_on: []
assignee: backend
status: ready
---

# task-003: For internal entry to fixed float

## Goal

- Put it on“Export Current Dialogue”button to the float permanently fixed to the lower right of the viewer, removes the whole set of boarding, observation and geometric deviation codes `docs/dev/specs/inline-entry-floating-button.md`.

## Scope

| File | Operation |
|---|---|
| `src/entrypoints/chatgpt.content/current-export-button.ts` | Rewrite (475 Okay → Projected < 150 Okay) |
| `src/entrypoints/chatgpt.content/current-export-button.test.ts` | Rewrite |

`src/entrypoints/chatgpt.content/index.ts` No change.

## Elements of achievement (based on spec §3)

1. `mountCurrentExportButton(onExport)` Consistency: check in the tidbit → `createButton()` → `injectButtonStyles()` → `document.body.appendChild`
2. button style to `position: fixed; right: 16px; bottom: 16px`, Background/Border/Projection belt (a must be) with the remaining sizes and hover/focus Current value
3. Remove all anchor constants, `findToolbarTarget` / `findMountTarget` / `attachTo` / `reconcileButtonPosition` / `positionFloating` / `collectHeaderOccupancy` / `findRightmostGap` / `getButtonWidth` / `getButtonHeight` / `isElementVisible` / `isVisibleByComputedStyle` / `observeHeader` / `isExternalMutation` / `CHECK_VISIBILITY_OPTIONS` / `MountTarget` / `MountResult` / `CURRENT_EXPORT_FALLBACK_ATTR`
4. Click semantics unchanged: `!event.isTrusted` Direct return
5. keep `@media (max-width: 639px) { display: none }`

## Test (based on spec §4)

| Example | The assertion |
|---|---|
| Mount | `body` Direct sub-elements, `id` Correct |
| Wait | There’s only one button on call twice in a row |
| Styles | `<head>` Only style Node, en `position: fixed` |
| Click | trusted Trigger the echo, `isTrusted=false` Do not trigger |
| Move without permission | Click to button parent node and DOM Structure unchanged |

## Acceptance and inspection

- `pnpm typecheck && pnpm lint && pnpm test` All green
- Build product on project page / Normal dialogue page / Share Page / First page, buttons are down right and light
- `noUnusedLocals` No errors (proved absence of death symbols))
