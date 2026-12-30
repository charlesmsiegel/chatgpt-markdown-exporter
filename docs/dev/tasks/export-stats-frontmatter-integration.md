---
title: Rendering line statistical integration (frontmatter Three Fields)
id: task-002
parent: 1
issue: 3
depends_on: [task-001]
assignee: backend
status: ready
---

# task-002: Rendering line statistical integration (frontmatter Three Fields)

## Goal

Modify `src/markdown/conversation-to-markdown.ts`: Extract Rendering Cycles to `renderContent` (return `{ content, messageCount }`), And frontmatter New `word_count`, `line_count`, `message_count` three fields, with integration tests task-001 of `countWords`/`countLines`.

## Scope

| File | Operation |
|---|---|
| `src/markdown/conversation-to-markdown.ts` | Modify |
| `src/markdown/conversation-to-markdown.test.ts` | Add |

`shouldSkipMessage`, `transformContent`, `renderMessageBlock` Equal**Don’t move**.

## Achieving the elements (based on the technology programme) §2.1, §2.4, §3.2)

### Change 1: Extract renderContent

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

**message_count Calvity: Number of actual output message blocks in the rendering line**.Count in render cycle (`messageCount += 1`), Prohibits the use of regular after-action numbers `## ` / `---`.Counting of nodes that meet all conditions:

1. `node.message` Existence and existence `content`
2. `shouldSkipMessage(message)` return `false`
3. `transformContent(message)` Result `trim()` Back-to-back non-empty (if empty) `tether_browsing_display` Filtered)

tool Bringing Messages (`execution_output` Ham image of `aggregate_result`)Renders as a message block, **Account**; System Message (recipient Not `all`)With No Map tool News `shouldSkipMessage` Filter, **is excluded**.

### Change 2: Main Function Build Order (statistical object) = normalize Text after)

```ts
const { content, messageCount } = renderContent(conversation, options);
const normalizedContent = normalizeLineBreaks(content);  // First normalize, Recount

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
```

Key constraints:

- **First content Alone normalize, And then we’ll count it, and we’ll spell it** (Can’t count the results before aggregating: normalize Yes `\n{4,}` Collapse As `\n\n\n`, Statistics normalize It’s gonna be a `line_count` Inconsistent with actual number of lines, maximum difference 1 Okay/Message Block)
- `includeFrontmatter: false` Time: `renderContent` Still (rendering the path) but `countWords`/`countLines` Call in branch only, `messageCount` Use only in branches → Statistical logic zero, output by bytes; all three are cited in branches, `noUnusedLocals` It’s not a misreported
- Field name to follow existing YAML snake_case (`word_count`/`line_count`/`message_count`), no i18n Change
- Return statement to the outermost level and no more whole `normalizeLineBreaks` (Correct content Separately; frontmatter and title Does the line come out? 4+ Lines change, behavioral equivalents)

## Test Example (conversation-to-markdown.test.ts)

Construct Minimum `ConversationResult` fixture (user / assistant / system / tool - One article each) - Test:

1. frontmatter with three new fields, and `word_count`/`line_count` Consistent with actual text values
2. `message_count` = Number of rendering messages (`---` Blocks), system The news is out
3. tool Bringing Messages (`execution_output` + `aggregate_result` Ham image)Account
4. empty body Message (empty) `tether_browsing_display`)is excluded
5. `includeFrontmatter: false` → Output does not contain three fields and is fully consistent with the changes (bytes))

> fixture Attention `transformContent` for assistant Messages will be processed citations/content_references/math, Min fixture of metadata Just leave it empty.`buildTimestamp` Dependency `create_time`, test options Setable `includeTimestamps: false` Simplified assertion.

## The point of acceptance

1. `pnpm typecheck` via (`noUnusedLocals`/`noUnusedParameters` No mistakes)
2. `pnpm lint` via
3. `pnpm test` All Green (including new conversation-to-markdown.test.ts, And don’t break it stats.test.ts)
4. `pnpm build` Success
5. `includeFrontmatter: false` Output is consistent with byte before change (tested over)
6. `message_count` Constant equals export file `---` Number of message blocks (same as rendering logic))
