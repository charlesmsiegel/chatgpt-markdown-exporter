# Technical design: Markdown Frontmatter Export statistical information

- Status: To be achieved
- Association PRD: `docs/prd/export-stats-in-frontmatter.md`
- Association ADR: `docs/adr/2026-07-31-export-stats-frontmatter.md`
- Related to Modules: `src/markdown/conversation-to-markdown.ts`

## 1. Goal

Exported Markdown frontmatter Add 3 new statistical fields to the sector `word_count`, `line_count`, `message_count`, The object is**Export Body** (Does Not Contain frontmatter In itself).

Constraints:

- `includeFrontmatter: false` Total behaviour is unchanged (statistical logic zero implemented))
- Existing export function (volume) ZIP, File name, content format) behaviour remains unchanged
- No new dependency introduced, no new abstraction added

## 2. Accurate definition of statistical calibre

### 2.1 Statistical Object

The object is**Final Export File frontmatter Next Body String** (That’s `normalizeLineBreaks` After processing content, Does Not Contain `# title` Okay).

> Achieved attention: the existing code is in the return statement“frontmatter + title + content”Overall implementation `normalizeLineBreaks`.`normalizeLineBreaks` Will `\n{4,}` Collapse As `\n\n\n`, If the statistics are normalize Calculated before, `line_count` Unsatisfactory with actual number of lines (maximum difference) 1 Okay/Message Block. So**First content Alone normalize, And then we’ll count it, and we’ll spell it**.frontmatter and title Does the line come out? 4+ Line Break (`yamlString` (reconstructed) (not affected, behavioural equivalent).

### 2.2 word_count (Mixed English count)

**Algorithm (pure function, no positive backsup)): **

```
hanCount   = text in \p{Script=Han} Number of characters
nonHanText = text Remove All Han character, and will CJK Punctuation (\u3000-\u303F, \uFF00-\uFFEF)Replace with Space
wordCount  = nonHanText by /\s+/ Number of non-empty segments after partition
word_count = hanCount + wordCount
```

**Rule sheet: **

| scene | Example | Result | Annotations |
|---|---|---|---|
| English only | `Hello world` | 2 | Space Split |
| English+English Punctuation | `Hello, world!` | 2 | The markers are attached to the word, not counted separately |
| Chinese only | ` Hello world ` | 4 | Every Hanja 1 Word |
| Chinese+Chinese Punctuation | ` Hello, world!` | 4 | Chinese Punctuation is counted (not produced after removal)"Words") |
| Mixed No Space | `Hello World ` | 3 | 1 Words + 2 Han-word |
| Mixed Chinese commas | ` Okay, let me check` | 5 | 2 Han-word + 3 Words |
| Numbers | `123 456` | 2 | The digital sequence is by the English word rule |
| URL | `Visit https://example.com now` | 3 | Unspaced serials 1 A word |
| Code Block | `` `const x = 1;` `` | 4 | Code contents are included, not stripped (`const / x / = / 1;` Total 4 Paragraph) |
| Empty string / Pure Space | `""` / `"   "` | 0 | — |

**Clear non-processing (recorded)): **

- **Do Not Parse Markdown Syntax:**: `---`, `## Author Name `, `> References `, Marks such as code fences are directly included in the statistics (`---` Count 1 A word, `## ChatGPT` Count 1 A word. It’s“Do Not Include Markdown Parser”to be bound by the treaty, and“Statistical Object = Text in body as seen by the user”Intuitively.
- **Do not strip off the code block / URL**: No Space Line always press 1 A word counter.
- For the English text, see the English version Unicode Properties `\p{Script=Han}` (In the extension Hanja), TS 5.5 / WXT default target Support, no need to introduce a dictionary.

### 2.3 line_count

```
countLines(text) = text.trim() Empty ? 0 : text.trim().split('\n').length
```

**Rule sheet: **

| input | Result |
|---|---|
| `""` | 0 |
| `"single line"` | 1 |
| `"a\nb"` | 2 |
| `"a\n\nb"` (Empty lines between messages) | 3 (The middle line is a real line) |
| `"a\n\n"` (Empty Lines for End Format) | 1 (trim Remove the empty lines of the tail) |

### 2.4 message_count

**Calvity: Number of actual output message blocks in the rendering line**, is the number of nodes that meet all of the following conditions::

1. `node.message` Existence and existence `content`
2. `shouldSkipMessage(message)` return `false`
3. `transformContent(message)` Result `trim()` Back-to-back non-empty (if empty) `tether_browsing_display` It’s filtered)

**and PRD Relationships expressed: **

- PRD Table Writing“User + Assistant message, no system/Tool Message”, Recommended caliber“The number of message blocks actually appearing in the exported content is consistent with the number of messages to be provided = Number of bars seen”.Both of them tool Message render image (`execution_output` Ham image of `aggregate_result`)Conflict of times——The tool message**Yes**Render as Message Block.
- The programme will be based on:“Actual render blocks”Whichever (PRD Recommended caliber): `message_count` Constant equals export file `---` Number of message blocks. System message (recipient Not `all`)With No Map tool News `shouldSkipMessage` Do not count after filtering.

**Modalities for achieving: ** Count in render cycle (`messageCount += 1`), **Ban**After-action with regular `## ` Prefix or `---` Separator——The latter is fragile and delinked from the rendering logic.

## 3. Code change design

### 3.1 Add `src/markdown/stats.ts` (Pure Function Module)

```ts
/** Number of positive texts: Chinese characters + English/Number of words, no count of points in Chinese */
export function countWords(text: string): number;

/** Statistics on the body line: Press \n Split, remove empty lines */
export function countLines(text: string): number;
```

Both functions are non-acting pure functions, relying only on strings, and are independently and separately measured.**No abstract layer added.**

### 3.2 Modify `src/markdown/conversation-to-markdown.ts`

**Change 1: Extract Rendering Cycles to `renderContent`**

```ts
function renderContent(
  conversation: ConversationResult,
  options: MarkdownOptions,
): { content: string; messageCount: number } {
  let messageCount = 0;
  const blocks = conversation.conversationNodes
    .map((node) => {
      // Existing Filters/Rendering logic unchanged, only add: Before rendering messageCount += 1
    })
    .filter(Boolean);
  return { content: blocks.join('\n\n'), messageCount };
}
```

`shouldSkipMessage`, `transformContent`, `renderMessageBlock` Equal**Don’t move**.

**Change 2: Main function adjusts construction order**

```ts
export function conversationToMarkdown(...): string {
  const source = ...;                       // unchanged
  const exportedAt = ...;                   // unchanged
  const { content, messageCount } = renderContent(conversation, options);
  const normalizedContent = normalizeLineBreaks(content);  // Statistical Object = Final Row Structure

  const frontmatter = options.includeFrontmatter
    ? [
        '---',
        // ...Existing field remains unchanged,
        `word_count: ${countWords(normalizedContent)}`,
        `line_count: ${countLines(normalizedContent)}`,
        `message_count: ${messageCount}`,
        '---',
        '',
      ].join('\n')
    : '';

  return `${frontmatter}# ${conversation.title}\n\n${normalizedContent}\n`;
}
```

- `includeFrontmatter: false` Time: `renderContent` Still (rendering the path) but `countWords`/`countLines` Only `includeFrontmatter` Inward Call in Branch, `messageCount` Use only in branches, statistical logic zero costs and output bytes unchanged.TS `noUnusedLocals` No misreporting. All three are quoted in the branch).
- Retain field name as it exists YAML snake_case Style (`model_slug`, `create_time`), and PRD Specify field names to match.
- **No need i18n Change**: The three fields are YAML key, No user-visible file.

### 3.3 Part of the document that remains unchanged

- `src/shared/chatgpt-types.ts`: No new type needed (stats are pure string operations) + Local count)
- `src/i18n/locales.ts`: No new file required
- Message Protocol / background / content script: Zero change

## 4. Test Policy

Continue existing Vitest Model (reference) `src/shared/zip-core.test.ts`: List of contents, same name as the tested module `.test.ts`, `describe/it/expect`).

### 4.1 Add `src/markdown/stats.test.ts` (Pure function single measure)

`countWords`:

- English only `Hello world` → 2
- Chinese only ` Hello world ` → 4; Chinese Punctuation ` Hello, world!` → 4
- Mixed `Hello World ` → 3; ` Okay, let me check` → 5
- English Punctuation `Hello, world!` → 2
- Numbers `123 456` → 2; URL `Visit https://example.com now` → 3
- Entries `const x = 1;` → 4 (`const / x / = / 1;` Total 4 Paragraph)
- Empty string / Pure Space → 0

`countLines`:

- `""` → 0；`"a"` → 1；`"a\nb"` → 2；`"a\n\nb"` → 3；`"a\n\n"` → 1

### 4.2 Add `src/markdown/conversation-to-markdown.test.ts` (Integrated testing)

Construct Minimum `ConversationResult` fixture (user / assistant / system / tool One by one):

- frontmatter with three new fields, and `word_count`/`line_count` Consistent with actual text values
- `message_count` = Number of rendering messages (`---` Blocks), system The news is out
- tool Bringing Messages (`execution_output` + `aggregate_result` Ham image)Account
- empty body Message (empty) `tether_browsing_display`)is excluded
- `includeFrontmatter: false` → Output does not contain three fields and is fully consistent with the changes

## 5. Impact and risk

| Project | Evaluation |
|---|---|
| Change of behaviour | Only frontmatter Three more lines; `includeFrontmatter: false` Output bytes unchanged |
| Performance | Single session text level, regular linear scan, no sense |
| Dependency | No new |
| Compatibility | `\p{Script=Han}` Yes ES2018+ (TS 5.5 / WXT default target Satisfied); Firefox MV2 Environment WXT Compiled products, no additional requirements |

## 6. Assumptions and uncertainties

1. **Markdown Syntax:** (`---`, `##`, `>` If subsequent users are expected to provide feedback, then you can count the following words“Net number of words”, Need to introduce a solver or strip logic, independent requirement.
2. **URL Count 1 A word** (No space series. Extreme cases are: markdown Link `[text](url)` Medium `text` and `url` All in one 1 A word.
3. **message_count Based on the number of actual renderings**, tool Enter the message with the chart. If the product specifically requests“Only user+assistant”, Synchronize rendering behaviour (current) tool The message will be rendered in the message box, beyond what is required.
4. Statistics field only `includeFrontmatter` as true , the user cannot close the statistics alone (PRD Not requested).

## 7. List of deliverables

| File | Operation |
|---|---|
| `src/markdown/stats.ts` | Add |
| `src/markdown/stats.test.ts` | Add |
| `src/markdown/conversation-to-markdown.test.ts` | Add |
| `src/markdown/conversation-to-markdown.ts` | Modify (renderContent Extract + frontmatter Three Fields) |

Authentication Command: `pnpm typecheck` && `pnpm lint` && `pnpm test` && `pnpm build`
