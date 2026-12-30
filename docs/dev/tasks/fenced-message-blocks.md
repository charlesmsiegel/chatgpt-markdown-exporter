---
title: Fence Message Rendering & Option Access
id: task-004
parent: 10
issue: null
depends_on: []
assignee: backend
status: ready
---

# task-004: Fence Message Rendering & Option Access

## Goal

implementation `fenceMessages` Export options: Render each message as a block of a fence after it is opened; output is bytes consistent with the changes before the close `docs/dev/specs/fenced-message-blocks.md`.

## Scope

| File | Operation |
|---|---|
| `src/markdown/conversation-to-markdown.ts` | Modify (`MarkdownOptions`, `renderSectionBlock` / `renderFencedBlock`) |
| `src/markdown/conversation-render.test.ts` | Additional Examples |
| `src/markdown/conversation-to-markdown.test.ts` | Additional Examples |
| `src/shared/messages.ts` | `RequestExportConversationsMessage` Increase `fenceMessages` |
| `src/entrypoints/background.ts` | Passage |
| `src/entrypoints/chatgpt.content/index.ts` | Passage, export to death `fenceMessages: false` |
| `src/entrypoints/popup/index.html` | Add checkbox |
| `src/entrypoints/popup/index.ts` | Read and pass |
| `src/locales/en.json`, `src/locales/zh_CN.json` | Add `options.fenceMessages` |

## Elements for achievement

1. `MarkdownOptions` Add Required Fill `fenceMessages: boolean`——The compiler will identify all the buildings and complete them from one place to the next
2. Add Pure Functions `fenceMessageBlock(author, timestamp, body): string`:
   - `n = max(3, Maximum number of consecutive inverted numbers in text + 1)`
   - First row `author` or `author · HH:MM`, An empty line between the text and the text
3. `renderContent` by `options.fenceMessages` Diversion to `renderFencedBlock` / `renderSectionBlock`; The latter is the original `renderMessageBlock`, Collapse Logic**Don’t move**
4. `messageCount` No change in calibre
5. i18n: `options.fenceMessages` = `Render each message as a fenced code block` / ` Every message is republished as a fence code block `

## Test (based on spec §5)

| Example | The assertion |
|---|---|
| Close | Output contains `---`, `## role ` |
| Open, plain text | 3 Inverted + `text`, First row character name |
| Open, textual enfranchises ` ```ts ` | Outer 4 Inverted, inline |
| Open, textual enfranchises 4 Cyclical Inverted | Outer 5 Inverted |
| Open + Timetamp | First row ` role · HH:MM` |
| Start, Plugin Message | First row ` Plugin (name)`, Spaces without impact |
| Open + frontmatter | `message_count` unchanged |
| popup | Request a belt after ticking `fenceMessages: true` |

## Acceptance and inspection

- Export the same session to the same session on close as before changing bytes
- The product glued to the opening GitHub / Obsidian / VS Code Preview, all replayed as code blocks, ungrammatical damage
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%
