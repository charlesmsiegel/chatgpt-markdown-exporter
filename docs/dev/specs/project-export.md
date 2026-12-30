# Technical design: export by project

- Status: Achieved
- Association issue:  [#24](https://github.com/devcxl/chatgpt-markdown-exporter/issues/24) (feature request), [#29](https://github.com/devcxl/chatgpt-markdown-exporter/issues/29) (Product syntax), [#26](https://github.com/devcxl/chatgpt-markdown-exporter/issues/26) (API The facts)
- Research: `research/project-api` Branch `docs/research/project-gizmo-api.md`
- Related to Modules: `src/entrypoints/chatgpt.content/api.ts`, `src/entrypoints/popup/`, `src/entrypoints/background.ts`, `src/shared/{chatgpt-types,messages,files}.ts`, `src/markdown/conversation-to-markdown.ts`

## 1. Goal

The popup lets users browse a project and export its conversations in a ZIP under the project name.

## 2. API behavior

| Item | Conclusions |
|---|---|
| Item List | `GET /backend-api/gizmos/snorlax/sidebar?owned_only=true&conversations_per_gizmo=0&limit=50`, Use cursor pagination. The default limit is five. Omit the initial cursor because zero can return HTTP 500. |
| Sessions in the project | `GET /backend-api/gizmos/{gizmo_id}/conversations?limit=50&owned_only=false` (Parameter Shapes Copy Frontend, 2026-11-25 from Network Got).Omit the initial cursor. Always supply owned_only=false to avoid empty results. Limits above 50 return HTTP 422. |
| Filter Parameters | `/conversations?gizmo_id=` **Ignored silently by the service**, It’s not allowed |
| Conversation type | Existing `/conversations` List Item with `gizmo_id`: `null` Normal / `g-p-` Project / `g-` Custom GPT |
| Time format | Main List `create_time` is **epoch sec (number))**; The list of items is as follows: **ISO 8601 String** —— It has to be normalized |
| Archive Session | Three places are invisible `/conversations?is_archived=true` Take this one**Do not export archive session** |
| Authentication | Reuse existing `fetchApi` (Cookie + Bearer + optional `Chatgpt-Account-Id`), No change |

### 2.1 Item list response (two layer nest, must defend))

```ts
// Real structure: items[].gizmo.gizmo is the object of the project; some accounts/Source items[].gizmo
type RawSidebarItem = { gizmo?: { gizmo?: RawProject; files?: unknown[]; conversations?: { items: unknown[]; cursor: string | null } } };
type RawProject = {
  id: string;                       // "g-p-<32hex>"
  display?: { name?: string; description?: string };
  instructions?: string;
  gizmo_type?: string;              // "snorlax"
  num_interactions?: number;
  memory_enabled?: boolean;
  memory_scope?: string;
  created_at?: string; updated_at?: string; last_interacted_at?: string | null;
  workspace_id?: string | null; organization_id?: string;
};

type ApiProjectSidebar = { items: RawSidebarItem[]; cursor?: string | null };
```

Unpacking rules: `item.gizmo?.gizmo ?? item.gizmo`; Again `id.startsWith('g-p-')` Filter (not dependent) `gizmo_type`, Because the session object contains the field `null` / `"snorlax"` Two things).

### 2.2 Item Session Response

```ts
type ApiProjectConversations = {
  items: Array<{
    id: string; title: string;
    create_time: string; update_time: string;   // ISO 8601
    gizmo_id?: string | null; is_archived?: boolean;
    snippet?: string; is_starred?: boolean;
  }>;
  cursor?: string | null;
};
```

## 3. Area model

```
Project              = { id, name }                                  // Do Not Keep raw, UI No need
ConversationListItem = { id, title, create_time, update_time?, gizmo_id }  // Reuse ApiConversationItem
```

- Project name `display.name` Empty → Revert Project id
- Normalization Functions `toEpochSeconds(value: number | string | null): number`: Numbers to go down, string `Date.parse / 1000`, **Parsing failed to return 0** (No, I’m not NaN Pass it down)
- Missing `update_time` Time**Do Not Fill Fields** (Patch 0  It’ll show as  1970); Missing `gizmo_id` Chile `null`
- Existing `ConversationItem` (popup)Fields remain unchanged, only promise `create_time` / `update_time` Always epoch sec
- Exclude from `raw`: `num_interactions` / `instructions` This time, it’s all good. It’s only good to have the original object

## 4. Interfaces and Messages

### 4.1 content Add Side

```ts
// api.ts
export async function fetchProjects(): Promise<Project[]>;                 // sidebar Full page over page (without header) cursor), Unpack + Filter g-p- + by id Go heavy
export async function fetchProjectConversations(projectId: string, cursor = 0): Promise<ProjectConversationPage>;

type ProjectConversationPage = { items: ApiConversationItem[]; cursor: string | null };
```

- `Project` Define in `shared/chatgpt-types.ts` (Cross context Share) Not `api.ts` I’ll build another one in there
- `fetchProjectConversations` of `limit` Fixed 50; **It’s not working `total` The judgment is over**
- End page determination: `cursor` as `null`/Missing/Empty string (unified as `null`)
- **Item session peer also without header cursor**, And must carry `owned_only=false`; `cursor` is a transparent string, not a numerical conversion (also in message type) `string` Not `number`)
- `fetchProjects` You need to flip the page**Repeat cursor Protection**: The service is the same as the service cursor, Direct termination, otherwise you will ask indefinitely for the same page
- **No front page requests to be carried `cursor`**: The service user considers it a non-transparent tag decoded, `cursor=0` return 500 (2026-11-25 Actual: belt cursor=0 → 500, No, I don’t → 200)
- **Respond to the number of nested layers changing with parameters**: - Yeah `conversations_per_gizmo` - It’s time `items[].gizmo.gizmo`,  Not always  `items[].gizmo`; The package has to be deconstructed in both ways)

### 4.2 message

```ts
type RequestProjectListMessage = { type: 'REQUEST_PROJECT_LIST' };

// The existing list requests an increase in the optional dimension
type RequestConversationListMessage = {
  type: 'REQUEST_CONVERSATION_LIST';
  offset?: number; limit?: number;
  projectId?: string;        // If you exist, go /gizmos/{id}/conversations, offset Not applicable, change from cursor Turn page
  cursor?: string | number;
};

// Export request add context to the item
type RequestExportConversationsMessage = {
  type: 'REQUEST_EXPORT_CONVERSATIONS';
  chatIds: string[];
  includeFrontmatter: boolean; includeTimestamps: boolean; timestamp24h: boolean;
  fenceMessages: boolean;
  project?: { id: string; name: string };   // Existence of products by item catalogue and writing frontmatter
};
```

Response Type `ConversationListResponse` Increase `projects?: Project[]`, `cursor?: string | null`.

## 5. Products

### 5.1 Directory and Naming

```
chatgpt-project-<Project name>-<Timetamp>.zip
└── <Project name>/
    ├── 2026-11-24-<Session Title>.md
    └── assets/<uuid>.png
```

- Project name and title crossed `sanitize-filename`; Project name is Empty Back id
- Picture Prefixes `'ChatGPT/'` For `'<Project name>/'`, Markdown , and then click the Quote to the (`images.ts` Promised“.md and assets/ Same Layer”)
- Add `buildProjectMarkdownFilename(project, title, chatId, date)`, `buildProjectZipFilename(project, date)`; Both `Project = { id, name }` Not nudist string project name —— id and name Always in pairs, and**Back when it’s empty id**, Only pass name I can’t
- Directory Name and ZIP Same name `projectDirectoryName()` (`sanitize-filename` + I’ll avoid writing it in two places
- Existing `buildMarkdownFilename` / `buildZipFilename` Do not move (normal batch export still used))

### 5.2 Upper limit

| Constant | Present value [p] | New Value | Rationale |
|---|---|---|---|
| `MAX_ZIP_FILES` | 100 | **500** | 100 The text-based scene is unfounded; projects often have 100–300 Session |
| `MAX_ZIP_TOTAL_BYTES` | 12MB | 12MB (unchanged) | This is the physical constraint of memory and browser. The picture is the main consumer |
| `MAX_TEXT_BYTES` (Single File) | 8MB | unchanged | — |

Superbyte upper limit to follow existing `background.contentTooLarge` (` The total amount of the exported content is too large. Try again after narrowing the volume range `)——This provision is valid for the export of ordinary batches and the export of projects, and does not add a separate branch to the project.**Do not automatically split**: Repeated trigger downloads are intercepted by browsers.

### 5.3 frontmatter

Add two fields to the export of items (`yamlString` Conversion):

```yaml
project: "My research project"
project_id: "g-p-6a66f8f99fe8819193edea727f5bd14b"
```

via `MarkdownMetadata` Add Optional `project?: { id: string; name: string }` Inward; non-project export does not occur in both rows, ensuring that the existing output is bytes the same.

## 6. Blast windows interact

```
[Project ▾ All Sessions / Project A / Project B]        ← Add Draw Down
[Organisation frontmatter] [Include Time] [24 Hours] [Fence code block]
[Select All] [Clear]                    [Refresh]
┌──────────────────────────┐
│ ☑ Conversation 1                  │  ← Show only session of the item when selecting
│ ☑ Conversation 2                  │
└──────────────────────────┘
[Export Selected ZIP]      ← The selection of items should read“Export the whole project (N Session)”
```

- First draw“All Sessions”= Existing acts
- After the selected item: the list is changed to the session of the item (cursor Turn page instead offset Turn page), “Select All”Active for current item, export buttons to export all
- **“Export the whole project”= Exporting all sessions of the project has nothing to do with the ticking**: Click to close the remaining page first (cursor circular) ,representation; export only“Scrolled part”It’s a pageless product that looks intact
- Button text file when there are unloaded pages“Export the whole project” (No quantity reported; all loads are displayed only“Export the whole project (N Session)”
- Switch or Switch“All Sessions”Time, **The old request for flight must be abandoned** (I’m asking for a sub-check“List is the old item, projectId It’s a new project”The serials
- **Unsupported mixed session**: Cut back“All Sessions”It’s a clean choice
- Failed to load list (401/403/The network: Down below“All Sessions”, Statusbar gives readable error without affecting the current batch export

## 7. Borders and Failure Patterns

| Situation | Processing |
|---|---|
| Same project name | ZIP The directory is independently exported and does not appear in one at a time ZIP ;headings in the same item by `dedupeNamedFiles` Append `(2)` |
| Item name contains invalid characters | `sanitize-filename` + `/` Subparagraph treatment (`sanitizeDownloadPath` Existing) |
| There’s only one session on the project | Still Pack As ZIP: `buildDownloadMessage` of“Single file equals .md”Export Disable to Project, or `<Project name>/` Contents and ZIP All missing names |
| Item name is empty | Revert Project id |
| Archive item sessions | No export) |
| Orphans (`g-p-` But the item was deleted) | Not present under project; if present“All Sessions”Export to normal session |
| Custom GPT Conversation (`g-` Not `g-p-`) | - Do it in ordinary session |
| Item Session `limit > 50` | Fixed 50, paginate using the cursor |
| no Bearer , and then click the 200 + Empty array | Can not open message“No session”; Follow existing error path |
| The single session details are still available `/conversation/{id}` | It’s not about the project. It doesn’t change the existing export chain |

## 8. test

| Module | Example |
|---|---|
| `api.ts` | sidebar Double-layer nested package; `g-p-` Filter; cursor turning page terminated;item session ISO → epoch Normalization; `limit` Fixed 50 |
| `files.ts` | Catalogue of projects and ZIP name;unlawful character; empty item name retreat id; Resize the same title |
| `conversation-to-markdown.ts` | `project` / `project_id` Access frontmatter; Not when you’re not |
| `messages.ts` | The type of guard for new messages; `project` / `fenceMessages` Passage |
| `popup/index.test.ts` | render under item; request tape after cutting item `projectId`; “Select All”Only for current items;toggle empty selection for all sessions |
| `background.test.ts` | Can not open message; 500 The boundary of the file ceiling |

Use All fake-browser With fixed fixture, Do not access the network.

## 9. Acceptance and inspection

- Select a project on a real account → List of Sessions → “Export the whole project”Outputs ZIP, Directory matches file name §5.1
- Open any `.md`, frontmatter Ham `project` / `project_id`, Text is the same as a single session export
- Cut back“All Sessions”The current batch export behavior remains unchanged
- `pnpm typecheck && pnpm lint && pnpm test` Full green, coverage ≥ 90%

## 10. Do not do it explicitly

- Export Archive Sessions, Items instructions / memory / Project documents
- Project multi-word
- Autovolt ZIP
- `fetchAllConversations` of 100 Article-cap adjustment (independent question))
