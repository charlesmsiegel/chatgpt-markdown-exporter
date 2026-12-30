---
title: Export statistical core pure function (countWords / countLines)
id: task-001
parent: 1
issue: 2
depends_on: []
assignee: backend
status: ready
---

# task-001: Export statistical core pure function (countWords / countLines)

## Goal

Add `src/markdown/stats.ts` Pure function module, provided `countWords` and `countLines` Two statistical functions without side effects, with complete single measurements. This task does not touch the rendering line, and the output is independently merged.

## Scope

| File | Operation |
|---|---|
| `src/markdown/stats.ts` | Add |
| `src/markdown/stats.test.ts` | Add |

No changes to any existing documents.

## Achieving the elements (based on the technology programme) §2.2, §2.3, §3.1)

### countWords(text: string): number

```
hanCount   = text in \p{Script=Han} Number of characters
nonHanText = text Remove All Han character, and will CJK Punctuation (\u3000-\u303F, \uFF00-\uFFEF)Replace with Space
wordCount  = nonHanText by /\s+/ Number of non-empty segments after partition
word_count = hanCount + wordCount
```

- For the English text, see the English version Unicode Properties `\p{Script=Han}` (In the extension Hanja), `/gu` flag
- Chinese points are counted; words are not counted separately with English points
- Do not do Markdown Syntax: Strip, uncodile/URL (No Space Serial 1 Word)
- Empty string/Pure Space → 0

### countLines(text: string): number

```
countLines(text) = text.trim() Empty ? 0 : text.trim().split('\n').length
```

- The tail line is empty trim Dismissed; middle line is implemented, accounted for

## Test Example (stats.test.ts)

`countWords`:

| input | Expectations |
|---|---|
| `Hello world` | 2 |
| `Hello, world!` | 2 |
| ` Hello world ` | 4 |
| ` Hello, world!` | 4 |
| `Hello World ` | 3 |
| ` Okay, let me check` | 5 |
| `123 456` | 2 |
| `Visit https://example.com now` | 3 |
| `` `const x = 1;` `` | 4 | `const / x / = / 1;` Total 4 Paragraph |
| `''` / `'   '` | 0 |

`countLines`:

| input | Expectations |
|---|---|
| `''` | 0 |
| `'a'` | 1 |
| `'a\nb'` | 2 |
| `'a\n\nb'` | 3 |
| `'a\n\n'` | 1 |

Test mode continued `src/shared/zip-core.test.ts` (Same name as directory `.test.ts`, `describe/it/expect`).

## The point of acceptance

1. `pnpm typecheck` via (`noUnusedLocals` No mistakes)
2. `pnpm lint` via
3. `pnpm test` All Green (including new stats.test.ts)
4. Both functions are non-effects, with only string parameters
