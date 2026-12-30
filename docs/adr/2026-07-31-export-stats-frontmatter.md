# ADR: Export Stats in Markdown Frontmatter

- Date: 2026-07-31
- Status: Accepted
- Association PRD: `docs/prd/export-stats-in-frontmatter.md`
- Associated Programmes: `docs/dev/specs/export-stats-in-frontmatter.md`

## Background

User (long fiction author) export in bulk every day ChatGPT We’re filing a conversation. We’re trying to get it out Markdown The top information bar directly sees the size of the dialogue statistics (words)/line count/Messages) for quick reading of the day ’ s workload and retrieval and location.PRD Request frontmatter New `word_count`, `line_count`, `message_count` 3 fields, the statistical object is exported to the body (other than frontmatter).

## Decision

### D1: Statistical field name — `word_count` / `line_count` / `message_count`

Continue frontmatter Existing snake_case Style (`model_slug`, `create_time`, `exported_at`), and PRD Specify field names to be consistent, maintain YAML Harmonization of district naming systems.

### D2: word_count caliber — Chinese Character + English Word Separation Sum

- Chinese (`\p{Script=Han}`, including extension) by character; English/Numbers are measured by blanks; plus.
- Remove CJK Punctuation (`\u3000-\u303F`, `\uFF00-\uFFEF`), Otherwise“Hello, world”The commas are miscalculated in Chinese 1 “Words”.
- Mixed text (e.g., `Hello World `)by“Number of characters + Number of words”Plus, satisfaction“English by word, Chinese by character”Core engagements.

**Alternatives to rejection: **

- Switch to the whole of the language (number of characters in Chinese) / Number of characters in full English: Unable to process mixed text and the number of words per character in English overestimated by the user’s perception.
- Include asaurus (e. g.) `intl` or third parties: violation“Do not introduce new dependency”- restrained and limited in the benefits of mixed Chinese and English scenarios.

### D3: Statistical Object Export Body (normalize After that, no frontmatter)

Statistical basis `normalizeLineBreaks` The main text of the processing, rather than the medium, is rendered: `normalizeLineBreaks` It folds 4+ Line-in-a-way, if statistics are ahead, `line_count` Inconsistent with the actual number of lines in the document“Statistical value = File contents seen by users”, First normalize Text, recount, re-composed frontmatter.

### D4: message_count Based on the number of actual output blocks of the rendering line

Count in render cycle (with `shouldSkipMessage` Filter and Empty body Filter Consistency)“Numbers = Number of bars seen”.

**and PRD Relationships expressed: ** PRD Table Writing“User + Assistant message, no system/Tool Message”, But it’s recommended“Same number of message blocks actually appearing in the export content”.Both of them tool Message render image (`execution_output` Ham image)Conflict of times——The tool Messages are releasing into message blocks. This decision is based on the recommended calibre: the message message is entered, the system message is uncharted tool News `shouldSkipMessage` It’s natural to filter it.

**Alternatives to rejection: ** After-action with regular statistics `## ` or `---` Prefix numbers. The scheme is delinked from rendering logic, and any retrofitting will silently undermine statistical consistency.

### D5: No stripping Markdown Syntax:

`---`, `## Author Name `, `>` Quoted, coded fence, URL and so on as to be directly counted in the statistics“Do not introduce new dependency”Down Markdown Parser is unacceptable; the object is defined as“Text in body as seen by the user”Not“Net content”.

### D6: includeFrontmatter: false Time Zero Statistics

Statistics (`countWords`/`countLines`)Only `includeFrontmatter` Branch execution, off frontmatter The output is consistent with the byte before the change, and the behaviour remains unchanged.

## Consequences

- Positive: 3 fields are strictly self-conforming with the export content (numbers) = Number of bars seen/Lines; zero new dependence; `includeFrontmatter: false` It’s completely unaffected by the current conduct of the export.
- Cost: `word_count` Ham Markdown Syntax: (per message block approximately) +2~3 Words, non-“Net number of words”Numeric; additional needs if users follow up with net expected words.
- Risk: `\p{Script=Han}` Dependency ES2018+ Run-time (WXT Compile product target met, no real risk).
