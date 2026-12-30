# PRD: Markdown Frontmatter Export statistical information

- Status: Confirmed (2026-07-31)
- Source of demand: User feedback (long fictional novel author, used) ChatGPT As a grammar assistant and progress monitor)

## Background

User feedback extract:

> Especially likes top-of-the-board information bar, which is obvious and saves files by chatting real names……But if we can add another word count, line count or message count count, it’s better.
>
> I write a long fictional novel. Take it ChatGPT As a grammar assistant and progress monitor, this function allows me to download all the conversations I had on the day.

Users export batch files of conversations every day, hoping to export Markdown The dialogue scale statistics are visible directly in the top message bar (words)/line count/The number of messages) for quick reading of the day ’ s workload and retrieval and location.

## Goal

Exported Markdown **frontmatter Sector**Add three new statistical fields:

| field | Meaning |
|---|---|
| `word_count` | Number of positive text (in words, in characters)) |
| `line_count` | Text lines |
| `message_count` | Messages (Users) + Assistant message, no system/Tool Message) |

The object is**Export Body** (Does Not Contain frontmatter It’s in itself, with what the user actually sees Markdown Consistency (i.e., passing through) `shouldSkipMessage` Filtered Content).

## Non-target

- Do not filter by date/export batches by day (maintained as is, user is clearly suspended))
- Do not change the Export Panel UI (Only statistical information frontmatter)
- No separate statistical report or chart to be added

## Detailed requirements

### 1. Word Statistics (word_count)

- **English/Numbers**: Counted by word (space-separated series of consecutive non-empty characters) 1 A word)
- **Chinese**: By character (per Han) 1 Words, Chinese points)
- **Mixed content**: Number of characters in Chinese + Number of words in English (in addition to the number of words in the separate series))

> caliber details (e.g., points), URL, The code block processing) is finalized by the technology programme, but must be satisfied"English by word, Chinese by character"Core engagements.

### 2. Statistics for rows (line_count)

- Number of lines exported to the body (by `\n` Split)

### 3. Message Bar Count (message_count)

- Statistics Final Rendering Markdown Number of messages (with `shouldSkipMessage` Filter Logic)
- User (`user`)+ Assistant (`assistant`)Messages are recorded; systems/Tool message not counted
- Recommended calibre: Same number of message blocks actually appearing in the exported content, guaranteed"Numbers = Number of bars seen"

## Acceptance criteria

1. Export Markdown frontmatter Add `word_count`, `line_count`, `message_count` Three Fields
2. English only: `word_count` = words; Chinese only: `word_count` = Number of characters
3. `line_count` Consistent with actual lines in text
4. `message_count` Same number of messages as exported (systems)/Tool message count)
5. Close frontmatter Options (`includeFrontmatter: false`)Not at all
6. Existing export function (volume) ZIP, File name, content format) behaviour remains unchanged

## Milestones

1. Technical design + ADR
2. DAG Job Dismantling + Sub Issues
3. TDD implementation + Review + Merge
