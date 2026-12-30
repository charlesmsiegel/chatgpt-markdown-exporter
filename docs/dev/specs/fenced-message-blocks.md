# Technical scheme: Fence message block export format

- Status: Achieved
- Association PRD/issue:  [#10](https://github.com/devcxl/chatgpt-markdown-exporter/issues/10)
- Association ADR: `docs/adr/2026-11-24-fenced-message-format.md`
- Research: `research/fence-info-string` Branch `docs/research/fence-info-string-unicode.md`
- Prototype: `prototype/fence-format` Branches (four format contrasts, selected) A)
- Related to Modules: `src/markdown/conversation-to-markdown.ts`, `src/entrypoints/popup/`, `src/shared/messages.ts`, `src/locales/*.json`

## 1. Goal

Adds a new export option to the bullet window: render every message into a fence code block instead of the current `---` Separate + `## role ` Title. Output on close and now**Bytes**.

## 2. Precision Formatting

Every message after opening:

```text
<Fence>
{Role Name}[ · HH:MM]

{Text}
<Fence>
```

- `<Fence>` = N An inverted quotation sign + `text`, N = Maximum number of consecutive inverted numbers in body + 1 (Min 3)
- Role Name From `t('markdown.authorUser' | 'markdown.authorChatGPT' | 'markdown.authorPlugin')`; Message from Plugin ` Plugin (name)` Form
- Timetamps Only `includeTimestamps` It appears for real. The format follows the current format `toLocaleTimeString`
- An empty line between the first line and the body; an empty line between the message blocks
- If this option is not opened: keep existing `---` + `## role ` + `> time ` Structure

### Example

````markdown
```text
User · 12:34

Look at this thing for me:

```ts
export function sum(xs: number[]) { … }
```
```
````

Watch out for the upper floor 4 An inverted quotation sign——Because it’s in the body 3 .

## 3. Elements for achievement

### 3.1 `MarkdownOptions` Increase `fenceMessages: boolean`

```ts
export type MarkdownOptions = {
  includeFrontmatter: boolean;
  includeTimestamps: boolean;
  timestamp24h: boolean;
  fenceMessages: boolean;
};
```

Render in `renderContent` ..and the cycle is diverted to two pure functions (one form in each division, without prejudice to each other)):

```ts
return options.fenceMessages
  ? renderFencedBlock(author, timestamp, body)   // Fence
  : renderSectionBlock(author, timestamp, body); // --- + ## Role (old) renderMessageBlock, Change name only)
```

- `renderSectionBlock` Before the change `renderMessageBlock`, **The spelling logic is unchanged** (Just change the name to ”Symposium.” `renderFencedBlock` Symmetry)
- `renderFencedBlock` Calculate the length of the fence (the maximum continuous inverted number in the body) + 1, Min 3), by §2 Collapse
- The text is only in the loop `trim()` One time, two branches

`messageCount` Number of calibers constant (still the number of pieces rendered)).

### 3.2 Blast windows with IPC

- `src/entrypoints/popup/index.html`: Add `<input data-role="fence" type="checkbox" />`, text key `options.fenceMessages`
- `src/entrypoints/popup/index.ts`: Read the checkbox, Whatever `REQUEST_EXPORT_CONVERSATIONS` Pass
- `src/shared/messages.ts`: `RequestExportConversationsMessage` Increase `fenceMessages: boolean`
- `src/entrypoints/background.ts`: Passing through the field
- `src/entrypoints/chatgpt.content/index.ts`: Passage `MarkdownOptions`

### 3.3 i18n

`src/locales/en.json` / `zh_CN.json` Add a new article each:

| key | en | zh_CN |
|---|---|---|
| `options.fenceMessages` | Render each message as a fenced code block | Every message is republished as a fence code block |

The dots are evened to underline and used to write `t('options.fenceMessages')`.

### 3.4 The button on the page does not disclose this option

`index.ts` The inside page is still dead `{ includeFrontmatter: true, includeTimestamps: false, timestamp24h: true }`, Additional for this `fenceMessages: false`.Whether the buttons on the page reveal the formatting options to be used in“Enduring Options”This is not a list. It’s not in the scope of this one.

## 4. Statistical calibration

ADR-2026-07-31 D5 Scheduled“No stripping Markdown Syntax:”.After the fence was opened,:

- `word_count` Add the word for fencing tags and role first line
- `line_count` Add Every Message 2  Line the fence  + 1 Line Roles

**Accept the drift, do not change the caliber**.In both modes, the statistical value equals the amount of material actually present in the document.

## 5. test

`src/markdown/conversation-render.test.ts` Append:

| Example | The assertion |
|---|---|
| Close Options | Output is consistent with existing (includes) `---`, `## role `) |
| Open, text message | Outer 3 Inverted + `text`, First character name |
| Open, textual enfranchises ` ```ts ` | Outer 4 Inverted, the body fence remains intact and uninterrupted |
| Open, textual enfranchises 4 Cyclical Inverted | Outer 5 Inverted |
| Open, text only 1–2 An inverted quotation sign | The outer layer is still 3 Inverted marks (shortfall) 3 Time to Press 3 Completion) |
| Open + Timetamp | First act ` role · HH:MM` |
| Start, Plugin Message | First row ` Plugin (name)`, Space doesn’t affect the fence |
| Open, `includeFrontmatter` And for real | frontmatter Normal, `message_count` unchanged |
| Close `fenceMessages` Defaults | Take the default level, output is the same |

`src/markdown/conversation-to-markdown.test.ts` Append“Open + frontmatter Time `message_count` unchanged”.`src/entrypoints/popup/index.test.ts` Append“Check Post-Search Tape `fenceMessages: true`”.`src/entrypoints/chatgpt.content/index.test.ts` Append End to End Passage: `fenceMessages: true` When downloading content, a fence is visible (prevent fields in IPC Lost on the way).

## 6. Impact

| Module | Impact |
|---|---|
| `conversation-to-markdown.ts` | `MarkdownOptions` Add Fields to Required → All constructions must be filled `fenceMessages` (Compiler will point to all locations) |
| `messages.ts` | Message type adds fields, which are passed through the route |
| popup | Add checkbox and i18n text |

## 7. Acceptance and inspection

- Export to the same session when closing options `.md` Before change**Same bytes** (Use existing test snapshots or manual diff Authentication)
- When it’s open, stick the product straight in GitHub Comment Box, Obsidian, VS Code Preview, both of which are re-detailed as code blocks and ungrammatically destroyed
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%
