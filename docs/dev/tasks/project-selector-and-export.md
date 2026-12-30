---
title: Project Selector and Export Schedule
id: task-007
parent: 24
issue: null
depends_on: [task-005, task-006]
assignee: backend
status: ready
---

# task-007: Project Selector and Export Schedule

## Goal

# Under the new item popup # # Filter the words, support“Export the whole project”, And you can pass the project context to the layer of the product `docs/dev/specs/project-export.md` §4.2, §6.

## Scope

| File | Operation |
|---|---|
| `src/shared/messages.ts` | Add `RequestProjectListMessage`; `RequestConversationListMessage` Increase `projectId` / `cursor`; `RequestExportConversationsMessage` Increase `project`; `ConversationListResponse` Increase `projects` / `cursor` |
| `src/shared/messages.test.ts` | Additional examples of guards |
| `src/entrypoints/background.ts` | Route `REQUEST_PROJECT_LIST`, Passage `projectId` / `cursor` / `project` |
| `src/entrypoints/chatgpt.content/index.ts` | processing list requests;list requests for diversion to `fetchProjectConversations`; When exporting `project` Pass it to me `MarkdownMetadata` With Picture Prefix |
| `src/entrypoints/chatgpt.content/index.test.ts` | Additional Examples |
| `src/entrypoints/popup/index.html` | Pull under top new item |
| `src/entrypoints/popup/index.ts` | Load, Switch, Empty Select, Full Scope, Export Button Text |
| `src/entrypoints/popup/index.test.ts` | Additional Examples |
| `src/locales/en.json`, `zh_CN.json` | Add a new item-related file |

## Elements for achievement

1. parallel session list and item list at window startup; item list failure affects only lower drops and does not affect current batch export
2. First draw“All Sessions”; _Other Organiser `projectId` + `cursor` Turn page (`offset` Not applicable anymore)
3. Switch or Switch“All Sessions”→ Clear `selectedIds` And reload
4. Export button text file when the item is selected to“Export the whole project (N Session)”, Click to“Select All Current Items + Export”
5. Export Request Belt `project: { id, name }`; content Side by side:
   - `buildProjectMarkdownFilename` / `buildProjectZipFilename`
   - `resolveImagesAsFileRefs(raw, entries, '<Project name>/')`
   - `conversationToMarkdown(..., { project })`
6. Item and closing session**No mix**: Do not show non-item sessions in project mode

## test

| Example | The assertion |
|---|---|
| Message guard | New type correctly identified; `project` / `projectId` Passage |
| background Route | `REQUEST_PROJECT_LIST` Forwarded to content |
| Blast the window | Rendering items down;toggle and request `projectId`; Select All for current items only;totick all sessions to empty selection |
| Export Schedule | - Yeah `project` Time products enter the project directory, frontmatter Include project fields, photo prefixes as item names |
| Failed to downgrade | Down to Down When List Request Failed“All Sessions”, Batch Export still available |

## Acceptance and inspection

- Real account number: Select item → See session on the project → “Export the whole project”Gets a match §5.1 of ZIP
- Cut back“All Sessions”, the current batch export behavior remains unchanged
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%
