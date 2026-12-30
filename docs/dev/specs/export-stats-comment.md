## Technical design + ADR: Frontmatter Export statistical information

### Technical design
[docs/dev/specs/export-stats-in-frontmatter.md](https://github.com/devcxl/chatgpt-markdown-exporter/blob/master/docs/dev/specs/export-stats-in-frontmatter.md)

### ADR
[docs/adr/2026-07-31-export-stats-frontmatter.md](https://github.com/devcxl/chatgpt-markdown-exporter/blob/master/docs/adr/2026-07-31-export-stats-frontmatter.md)

### Programme summary

**Statistical calibration**

- `word_count`: `\p{Script=Han}` Han character by character count + Remove CJK In English, after the markers, by blank word/Number words, add to both (`Hello World ` → 3).Chinese Punctuations are counted (` Hello, world!` → 4).
- `line_count`: Text Press `\n` Number of separated physical lines, removing empty lines in the end-of-pipe format; the object of the statistics is `normalizeLineBreaks` Then the text, to ensure consistency with the actual number of lines of the document.
- `message_count`: Number of message blocks actually exported in rendering line (and `shouldSkipMessage` + empty body Filter homogeneity count, not after-action statistics)“Numbers = Number of bars seen”.tool The message will be reductive (PRD The recommended calibre takes precedence over the form calibre, as detailed below: ADR D4).
- No stripping Markdown Syntax: (`---`/`##`/URL/Code block entry) no new dependencies.

**Change Point (4 A file, 2 Add 2 Modify)**

1. Add `src/markdown/stats.ts`: Pure Functions `countWords` / `countLines`
2. Add `src/markdown/stats.test.ts`: Pure function single measure (C-Gml, PBD), URL, Numbers, code blocks, empty strings)
3. Add `src/markdown/conversation-to-markdown.test.ts`: Integrated Test (three-field values), message_count Same number as rendering blocks, system/tool Filter, `includeFrontmatter: false` Output remains unchanged)
4. Modify `src/markdown/conversation-to-markdown.ts`: Extract `renderContent` (return content + messageCount), frontmatter Add 3 Fields; `includeFrontmatter: false` Time to count zero execution

**Key design decisions**

1. Field Name Retrieval YAML snake_case (and `model_slug` It’s the same)
2. Chinese by character, English by word, mixed by separability
3. The object is normalize body after (N) frontmatter), First normalize Recount to avoid line deviations
4. `message_count` Counts the lines of the rendering tube to ensure that the numbers are consistent with the export content
5. Do Not Parse Markdown Syntax: No dependency introduced

**Authentication**: `pnpm typecheck` && `pnpm lint` && `pnpm test` && `pnpm build`
