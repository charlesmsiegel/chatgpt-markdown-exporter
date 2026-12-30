---
title: Title of project products, ceilings and frontmatter
id: task-006
parent: 24
issue: null
depends_on: [task-005]
assignee: backend
status: ready
---

# task-006: Title of project products, ceilings and frontmatter

## Goal

Allows product to be divided into directories by project, with project metadata and ZIP File number ceiling from 100 Reference 500.Basis `docs/dev/specs/project-export.md` §5.

## Scope

| File | Operation |
|---|---|
| `src/shared/files.ts` | Add `buildProjectMarkdownFilename`, `buildProjectZipFilename` |
| `src/shared/files.test.ts` | Additional Examples |
| `src/markdown/conversation-to-markdown.ts` | `MarkdownMetadata` Increase `project?: { id, name }`, frontmatter Output 2 Lines |
| `src/markdown/conversation-to-markdown.test.ts` | Additional Examples |
| `src/entrypoints/background.ts` | `MAX_ZIP_FILES` 100 → 500; Superbyte upper limit text adjustments |

## Elements for achievement

1. `buildProjectMarkdownFilename(project, title, chatId, date)` → `<Project name>/<YYYY-MM-DD>-<Title>.md`; Project name and title crossed `sanitize-filename`, Project name is Empty Back id (Receive `Project = { id, name }`; Only pass name Can’t go back)
2. `buildProjectZipFilename(project, date)` → `chatgpt-project-<Project name>-<stamp>.zip`
3. Existing `buildMarkdownFilename` / `buildZipFilename` **No change** (Normal batch export continues)
4. frontmatter: Only when `metadata.project` Output on Existence
   ```yaml
   project: "..."
   project_id: "..."
   ```
   Position `source` After, `model` Before; non-project export does not appear, ensuring that the existing output remains bytes
5. `MAX_ZIP_FILES = 500`; `MAX_ZIP_TOTAL_BYTES` Hold on 12MB; Overlimit**Continue**Existing `background.contentTooLarge` (The file is valid for ordinary batches and projects, and does not add a separate branch to the project —— Here spec §5.2 Whichever)

## test

| Example | The assertion |
|---|---|
| Project File Name | `<Project name>/2026-11-24-Title.md` |
| Invalid Character | Title and name of the item `/`, `:` We’ll keep a table of contents until it’s cleared |
| Empty Item Name | Revert Project id |
| Title of the same item | `dedupeNamedFiles` Outputs `(2)` |
| ZIP name | `chatgpt-project-<Project name>-<stamp>.zip` |
| frontmatter There are items | Ham `project` / `project_id` Two lines and correct |
| frontmatter No items | No two lines (in accordance with old output bytes)) |
| Upper limit | 500 File release, 501 It’s a mistake |

## Acceptance and inspection

- The products of the non-project export path are fully consistent with the changes
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%
