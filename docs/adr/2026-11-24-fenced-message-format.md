# ADR: The language identification of the fence message block is fixed to `text`

- Date: 2026-11-24
- Status: Accepted
- Association issue:  [#30](https://github.com/devcxl/chatgpt-markdown-exporter/issues/30), [#27](https://github.com/devcxl/chatgpt-markdown-exporter/issues/27), [#10](https://github.com/devcxl/chatgpt-markdown-exporter/issues/10)
- Associated Programmes: `docs/dev/specs/fenced-message-blocks.md`
- Research: `research/fence-info-string` Branch `docs/research/fence-info-string-unicode.md`

## Background

#10 Request“Render every message into a fenced code block”Export options, and clearly write“Fence language identification with role name `User` / `ChatGPT` / `Plugin`, And must be reused `src/locales/*.json` of `markdown.authorUser` / `authorChatGPT` / `authorPlugin`, Hard Encoding”.

The three values under the Chinese interface are: ` User ` / `ChatGPT` / ` Plugin `.And so“Reuse locales”and“Language identification with role names”The combination of the two requirements means fence info string It’s Chinese.

Actual (2026-11-24, Ham CommonMark Regulating provisions and the source code for the replicators/(As a result of the survey):

- **Syntax:**: CommonMark §4.5 Only backticks are prohibited; regulation of yourself is prohibited Example 34 Outputs `class="language-föö"`
- **Ecologically unsafe**:
  - highlight.js of `languageDetectRe = /\blang(?:uage)?-([\w-]+)\b/i` in `\w` Does Not Contain CJK → `language-User ` It’s not a match → Fall back `highlightAuto()`, The text is**Misdest into random language** (Actual `language-User ` → `language-abnf`).And ASCII Unknown language will come back clean `no-highlight`
  - Not done guard of hljs Integration possibilities `throw Unknown language`, could not be parsed
  - Python-Markdown of `fenced_code` (MkDocs Default enabled) with `pymdownx.superfences` Default Configuration, encounter**With spaces**of info string You’ll downgrade the whole piece into a paragraph + Inline `<code>`.`Plugin (name)` Natural Space, 100% Step on it (not Chinese), ASCII of `js v1` It’s just as bad)

## Decision

### D1: info string Take the font amount `text`

Not localized, not in the way locale Change, do not carry character information.

Choose `text` Not anything else ASCII Reason for value: hljs / Prism / Shiki It’s all registered Plain text, It’s not a mistake or a trigger for automatic detection; `markdown` It’ll make the contents of the block look like Markdown Processing (with"Code Block"Semantics are the opposite); `User` / `ChatGPT` In unknown languages, automatic detection and alarm are triggered in some of the highlights.

### D2: Localized character name and time to first line inside the fence

`#10` of“Reuse locales”Retention by placement: role names still coming from `t('markdown.authorUser')` Wait, just from info string Moves to the first row of the block. This is both satisfied“Hard Encoding”, And no more info string Character and Space Limit.

### D3: The length of the fence adapts itself

Number of outer backticks = Maximum number of consecutive inverted numbers in body + 1, Min 3.It’s in the text ` ```ts ` So it’s not closed early. It’s fixed without four backticks: it adds meaningless visual noise to all the pieces.

### D4: Default Close

Export results do not change the shape by upgrading silently `---` and `## role ` Remove together (this is the meaning of this option)).

### D5: No statistical calculator

ADR-2026-07-31 D5 Scheduled“No stripping Markdown Syntax:”.After the fence `word_count` / `line_count`  Will change, this with “statistics = Text seen in file”It’s consistent, so no new caliber branch, just spec It’s a record of this known drift.

**Alternatives to rejection: calculation of net words for fence model separately.** I’ll introduce two sets of calibers and D5 Conflict.

## Consequences

- Heads: The product is in GitHub / Obsidian / VS Code / Typora / pandoc / Hugo It’s stable down there; it’s not due to the highlight behavior"Random colour"Such untraceable side effects
- Negative: Headed `text` Identification and AMO User’s original intent (“use User As Language Marker”)Not entirely consistent; role symmetry is assumed by the first line of the block
- Known cost: pictures inside the fence `![](...)`, The web reference, footnotes, and not rendered, appear in plain text“Use the message as a code block”As a corollary, the user who requested the demand was himself used after the manual transfer to the fence
