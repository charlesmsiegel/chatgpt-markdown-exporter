---
title: Project side type versus API Client
id: task-005
parent: 24
issue: null
depends_on: []
assignee: backend
status: ready
---

# task-005: Project side type versus API Client

## Goal

Add New Item (snorlax gizmo)Relevant type(s) API Call: List of items, list of sessions within the item and consolidate the two time formats `docs/dev/specs/project-export.md` §2, §3, §4.1.

## Scope

| File | Operation |
|---|---|
| `src/shared/chatgpt-types.ts` | Increase `ApiProjectSidebar` / `ApiProject` / `ApiProjectConversations`; `ApiConversationItem` Increase `gizmo_id?: string \| null` |
| `src/entrypoints/chatgpt.content/api.ts` | Add `fetchProjects()`, `fetchProjectConversations()`, `toEpochSeconds()` |
| `src/entrypoints/chatgpt.content/api.test.ts` | Additional Examples |

## Elements for achievement

1. `fetchProjects()`: `GET /gizmos/snorlax/sidebar?owned_only=true&conversations_per_gizmo=0&limit=50`
   - cursor Turn page, `cursor` as `null`/End of missing
   - Unpack `item.gizmo?.gizmo ?? item.gizmo` (Double-layered. Both forms exist)
   - use `id.startsWith('g-p-')` Filter, **No dependent** `gizmo_type` (This field is on the session object `null` / `"snorlax"` Two things)
   - output `{ id, name: display?.name || id, raw }`
2. `fetchProjectConversations(projectId, cursor)`: `GET /gizmos/{id}/conversations?cursor=<cursor ?? 0>&limit=50`
   - `limit` Fixed 50 (More than 422)
   - Return entry time is ISO String → use `toEpochSeconds` Convert epoch sec
   - **No way**use `total` The judgment is over
3. `toEpochSeconds(value: number | string): number`: Number Direct `Math.floor`; String `Date.parse/1000`
4. No, not here `/conversations` Use `gizmo_id` Parameters (service silently ignored))

## Test (based on spec §8)

| Example | The assertion |
|---|---|
| sidebar Double-Standing Encoding | `gizmo.gizmo` and `gizmo` Two fixture It’s all clear id/name |
| Non-project | Does Not Contain `g-p-` Items filtered |
| empty display | `name` Back to id |
| cursor Turn page | Two pages of data combined, end page `cursor: null` Termination |
| ISO time | `2025-07-23T17:14:27.231284Z` → Correct epoch sec |
| epoch time | Numbers as they stand (with decimals down)) |
| limit | request URL Ham `limit=50` |

## Acceptance and inspection

- All unit tests offline (fixture + fake fetch), Do not access the network
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%
