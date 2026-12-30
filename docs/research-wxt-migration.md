# Migrating the extension build to WXT

## directory

1. [Summary of findings](#1-Summary of findings)
2. [Definition of background and issues](#2-Definition of background and issues)
3. [Research methodology](#3-Research methodology)
4. [WXT framework overview](#4-wxt-Frame Panorama)
5. [Current project analysis](#5-Current project analysis)
6. [Migration programme design](#6-Migration programme design)
7. [Comparative analysis](#7-Comparative analysis)
8. [Counter-arguments and risks](#8-Counter-arguments and risks)
9. [Migration roadmap](#9-Migration roadmap)
10. [Sources of reference](#10-Sources of reference)

---

## 1. Summary of findings

**WXT frameworks can be completely replaced by current handwritten Vite Build + Custom pack scripts with significant development experience enhancement.**

Core conclusions:

| Dimensions | Conclusions |
|------|------|
| Feasibility | ✅ 100% Overwrite existing functionality |
| Cost of relocation | Secondary (approximately) 1-2 Day workload) |
| Risk level | Low (phased migration without disrupting existing functions)) |
| Recommended | **Strongly recommended** |

**Key proceeds: **
- Elimination 2 Custom Build/Packing the scripts (~188 Okay)
- Access HMR Thermal heavy load development experience
- WXT Internal Cross Browser Pack (Chrome/Firefox)
- Automatic manifest Generate, eliminate `browser_specific_settings` Manual processing
- Internal Autopublishing (`wxt submit`)
- Community activity (9.2k+ stars, 216+ contributors)

---

## 2. Definition of background and issues

### 2.1 Research objectives

The assessment will `chatgpt-md-exporter` Browser Extension from the current**Custom Vite Build Process**Move To **WXT framework**Feasibility, benefits and risks.

### 2.2 The current scheme is painful

The current project builds scripts by hand:

```
scripts/
├── build.mjs      # 90 Okay - 3  entrypoint of Vite Order Build + Static File Copy
└── package.mjs    # 98 Okay - Custom ZIP Pack up + manifest By Browser

package.json Script:
  dev  → node scripts/build.mjs --watch
  build → node scripts/build.mjs
  package:chrome/firefox → build + node scripts/package.mjs
```

Known problems:
- **no HMR**: content script and popup Modified requires manual action reload
- **Build Logical Handwritten**: Every one entrypoint Configure & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & & &
- **manifest Dual maintenance**: Yes `manifest.json` Source file, again `scripts/package.mjs` Logic adjusted by target browser
- **No Autopublishing**: release workflow use web-ext Manually release

### 2.3 Actual needs of users

"Generic release adaptation" The core is: **Allows the project to use a tool chain to autoprocess multiple browsers (Chrome/Firefox)build, pack, publish, remove the handwritten script.**

---

## 3. Research methodology

- **Source Search**: WXT Official documents (wxt.dev), GitHub (wxt-dev/wxt), Community comparison articles
- **Frame comparison**: WXT vs Plasmo vs CRXJS Horizontal comparison
- **Code Review**: Analysis of existing projects 3  entrypoint Code Mode
- **Version Information**: WXT v0.19+ (As at 2026 Year 7 Month)

---

## 4. WXT framework overview

### 4.1 Core structure

WXT It’s based on Vite The browser extension, design of similar ideas Nuxt:

```
Feature Matrix:
├── Based on Vite (Not Parcel/Webpack)
├── The file is entrypoint (entrypoints/ Directory engagement)
├── Automatic manifest Generate (from entrypoint Configure Wizard)
├── Frame not related (support) React/Vue/Svelte/Solid/Native)
├── HMR Develop server (Auto-Open Browser Load Extension))
├── Internal Multiple Browser Pack (wxt zip / wxt zip -b firefox)
├── Autopublishing (wxt submit → Chrome Web Store / Firefox / Edge)
└── Internal i18n, storage, messaging Common modules
```

### 4.2 Entrypoint Map

| WXT Entrypoint Type | File name engagement | Counteraction to this item |
|---------------------|-----------|-----------|
| Background | `entrypoints/background.ts` | `src/background.ts` |
| Content Script | `entrypoints/{name}.content.ts` | `src/content/index.ts` |
| Popup | `entrypoints/popup/index.html` | `public/popup.html` + `src/popup/index.ts` |
| Unlisted Script | `entrypoints/{name}.ts` | — |
| Unlisted Page | `entrypoints/{name}.html` | — |

### 4.3 Chile API

```typescript
// Background
export default defineBackground(() => {
  // All codes must be in place main Internal
});

// Content Script
export default defineContentScript({
  matches: ['https://chatgpt.com/*'],
  main(ctx: ContentScriptContext) {
    // All running time codes must be main Internal
  },
});

// Browser API: use browser Global (WXT Internal polyfill, No need webextension-polyfill)
browser.runtime.sendMessage(...)
browser.downloads.download(...)
```

### 4.4 Profile

```typescript
// wxt.config.ts
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',                    // use src/ directory
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['activeTab', 'downloads', 'scripting'],
    host_permissions: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
    // browser_specific_settings Autoprocessing by target browser
  },
});
```

---

## 5. Current project analysis

### 5.1 List of key documents

| File | role | Impact of migration |
|------|------|---------|
| `src/background.ts` | Service Worker, 344 Okay | ⚡ - Big change - Package required `defineBackground()` |
| `src/content/index.ts` | Content Script, 210 Okay | ⚡ - Big change - The most significant structural change is required to re-construct `defineContentScript` |
| `src/content/*.ts` | Content Script Submodule | ✅ The internal logic is essentially unchanged |
| `src/popup/index.ts` | Popup Logical, 332 Okay | ⚡ Change - The way of entry needs to be adjusted |
| `public/popup.html` | Popup HTML, 184 Okay | ✅ Keep, move to entrypoints |
| `src/i18n/index.ts` | Custom i18n | 🔶 Retainable or Moved to WXT i18n |
| `src/shared/zip-core.ts` | ZIP Generating Library | ✅ It’s completely unchanged |
| `src/shared/zip.ts` | ZIP Browser Pack | ✅ unchanged |
| `src/shared/files.ts` | Documentation processing | ✅ unchanged |
| `src/shared/messages.ts` | Message Type | ✅ unchanged |
| `src/markdown/` | Markdown Convert | ✅ unchanged |
| `scripts/build.mjs` | Build Script | ✅ Delete |
| `scripts/package.mjs` | Packing the scripts | ✅ Delete |
| `manifest.json` | manifest | ✅ Move Contents to wxt.config.ts |
| `.github/workflows/` | CI/CD | 🔶 Simplified |

### 5.2 content script Key differences in patterns

current content script in**Module top level execution code**:

```typescript
// current - Top Level Execution
import browser from 'webextension-polyfill';

browser.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' });
mountCurrentExportButton(handleExportCurrentConversation);
browser.runtime.onMessage.addListener(...);
```

WXT Require all running time codes to be in `main()` Internal:

```typescript
// WXT - main Internal
import { defineContentScript } from 'wxt';

export default defineContentScript({
  matches: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    browser.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' });
    mountCurrentExportButton(handleExportCurrentConversation);
    browser.runtime.onMessage.addListener(...);
  },
});
```

> Reason: WXT Static analysis required for construction entrypoint File. Top level code will be available Node.js Under implementation.

### 5.3 webextension-polyfill Processing

WXT It’s built in `browser` Global, no need `webextension-polyfill`:

- all `import browser from 'webextension-polyfill'` → Delete import
- Direct Use `browser.*` Global Variables
- Safely remove it `webextension-polyfill` and `@types/webextension-polyfill` Dependency

---

## 6. Migration programme design

### 6.1 Project structural change

```
Before moving                               After Migration
├── manifest.json                   ├── wxt.config.ts (Add)
├── scripts/                        ├── src/
│   ├── build.mjs (Delete)             │   ├── entrypoints/ (Add)
│   └── package.mjs (Delete)           │   │   ├── background.ts (from src/ Move)
├── src/                             │   │   ├── chatgpt.content/ (from src/content/ Move)
│   ├── background.ts (Move)          │   │   │   └── index.ts
│   ├── content/ (Move)               │   │   └── popup/ (from public/ + src/popup/ Merge)
│   ├── popup/ (Move)                  │   │       ├── index.html
│   ├── markdown/ (keep)              │   │       └── index.ts
│   ├── i18n/ (Retention or adjustment)            │   ├── markdown/ (unchanged)
│   └── shared/ (keep)               │   ├── i18n/ (unchanged)
├── public/                          │   └── shared/ (unchanged)
│   ├── popup.html (Move entrypoints) ├── public/
│   └── icons/ (keep)                  │   └── icons/ (unchanged)
├── _locales/                        ├── _locales/ (unchanged)
└── package.json                     └── package.json (Adjustment scripts)
```

### 6.2 wxt.config.ts

```typescript
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['activeTab', 'downloads', 'scripting'],
    host_permissions: [
      'https://chatgpt.com/*',
      'https://chat.openai.com/*',
    ],
    action: {
      default_title: '__MSG_extDefaultTitle__',
    },
    icons: {
      16: '/icons/icon-16.png',
      48: '/icons/icon-48.png',
      128: '/icons/icon-128.png',
    },
  },
  // Firefox of browser_specific_settings by WXT Autoprocessing
  zip: {
    // Firefox source code submission
    excludeSources: [
      '.github/**',
      'scripts/**',
      '**/*.test.*',
    ],
  },
});
```

### 6.3 background.ts Migration

```typescript
// Before moving
import browser from 'webextension-polyfill';
// ... code

// After Migration
export default defineBackground(() => {
  // The code is unchanged. Delete import browser from 'webextension-polyfill'
  // Direct Use browser Global Variables
});
```

### 6.4 content/index.ts Migration

```typescript
// Pre-removal (top level execution))
import browser from 'webextension-polyfill';
// ... imports
browser.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' });
mountCurrentExportButton(handleExportCurrentConversation);
browser.runtime.onMessage.addListener(...);

// After Migration
export default defineContentScript({
  matches: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    // All original top level codes moved here
    browser.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' });
    mountCurrentExportButton(handleExportCurrentConversation);
    browser.runtime.onMessage.addListener(...);
  },
});
```

### 6.5 popup Migration

Will `public/popup.html` Move `src/entrypoints/popup/index.html`, , and modify script Reference Path (from) `src/popup/index.js` Change to Relative Path `./index.ts`).

### 6.6 package.json Script

> Note: This section is the initial design for migration. The subsequent build and packing commands have been merged into the following: `build` Series
>  (`wxt zip` And it’s the same thing that’s going to be the same thing zip, `build` There’s no point in saving a script that only unpacks).
> **Current actual command as repository `package.json` Whichever.**

Initial scheme at migration:

```json
{
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "zip:firefox": "wxt zip -b firefox",
    "zip:all": "wxt zip && wxt zip -b firefox",
    "submit": "wxt submit",
    "postinstall": "wxt prepare",
    "typecheck": "wxt typecheck",
    "test": "vitest run",
    "lint": "eslint src",
    "lint:fix": "eslint --fix src"
  }
}
```

Current actual programme:

```json
{
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt zip",
    "build:firefox": "wxt zip -b firefox",
    "build:all": "pnpm build && pnpm build:firefox",
    "postinstall": "wxt prepare",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "typecheck": "tsc --noEmit",
    "lint": "eslint src scripts",
    "lint:fix": "eslint --fix src scripts"
  }
}
```

Difference with initial design:

- Adopt `wxt zip` As `build`, One output depacking catalogue + zip; Unsaved Unpacked `build`
- Not used `wxt submit` (Change `web-ext sign`, See Phase 4)
- `typecheck` Hold on `tsc --noEmit` Not `wxt typecheck`
- `lint` Scope `scripts/`
### 6.7 tsconfig.json Adjustment

WXT It needs to be expanded tsconfig:

```json
{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true
  },
  "include": ["src"]
}
```

### 6.8 Reliance on change

```diff
# Delete
- "webextension-polyfill": "^0.12.0"
- "@types/webextension-polyfill": "^0.12.3"

# Add
+ "wxt": "latest"

# Keep (restructively required))
  "vite": "^5.3.2",
  "typescript": "^5.5.2",
  "eslint": "^9.15.0",
  "vitest": "^3.2.4"

# Optional Delete (WXT Internal Replace)
- "web-ext": "^10.1.0"  # If you use it, wxt submit Alternative web-ext sign
```

---

## 7. Comparative analysis

### 7.1 Comparison of programmes

| Dimensions | Current programme | WXT Approach | Variance |
|------|---------|----------|------|
| Build Script | 90 Whether to write by hand Vite build.mjs | `wxt build` (0 Okay) | ✅ Elimination |
| Packing the scripts | 98 Whether to write by hand package.mjs | `wxt zip` (0 Okay) | ✅ Elimination |
| Manifest Maintenance | manifest.json + package.mjs Adjustment | wxt.config.ts Unified management | ✅ Single source |
| Firefox Fit | Manual Delete/Replace manifest field | Autoprocessing | ✅ |
| Dev Experience | watch Mode, manual reload | HMR + AutoOpen Browser | ✅ Largely up |
| Content Script HMR | ❌ Not supported | ✅ Auto Refresh Page | ✅ |
| Build Time | ~1.2s (3 Order Build) | ~1s (Parallel Build) | ✅ A little bit faster |
| Output size | ~387 KB (Reference value) | ~387 KB (Vite Base level is consistent) | ≈ Hold flat |
| Learning costs | Team members are familiar | Learning needs entrypoint A promise | ⚠️ Medium |
| i18n Compatibility | Custom sfc i18n implementation | Standard browser.i18n support | 🔶 Needs assessment |
| Autopublishing | web-ext (Firefox only) | wxt submit (Chrome/Firefox/Edge) | ✅ More comprehensive |

### 7.2 Cost Panorama

| Cost dimension | Evaluation |
|---------|------|
| **Migration Time** | 1-2 Days (core migration))<br>The main focus of the work is on content script Reconstruct (top code migration) main) |
| **Money costs** | 0 (MIT Open Source) |
| **Change in complexity** | Lower → Elimination 2 Custom script, manifest Auto Generate |
| **Maintenance costs** | Significant decrease → WXT Community maintenance of bottom construction logic |
| **Learning curve** | Medium → entrypoint A promise, main() Packaging, wxt.config.ts |
| **Migration risk** | Low → Could be developed in parallel, toggle after validation |
| **Backscrolling difficulty** | Low → git revert, Restore manifest.json and scripts/ Yeah |

### 7.3 Impact analysis

| role | Impact |
|------|------|
| **Developer** | ✅ Development experience has improved dramatically (HMR, Simplify Build) |
| **Code Reviewer** | ⚠️ I need to understand WXT of entrypoint Agreement and main() Packaging |
| **CI/CD** | ✅ Simplification of processes, `wxt build` + `wxt zip` Replace Custom Commands |
| **Release Manager** | ✅ `wxt submit` One stop to multiple shops |
| **End-user** | No impact (consistent output)) |

---

## 8. Counter-arguments and risks

### 8.1 Known restrictions and disputes

| Risk | Severity | Annotations | Mitigation |
|------|--------|------|---------|
| ESM content script support | 🟡 Low | WXT of ESM content script Still perfected | Current project use manifests Registration content script, Not affected |
| Docker Compatibility | 🟡 Low | WXT dev The server defaults to try to open the browser, and it fails in the container | Configure `browser.startup: false` |
| Frame Lock | 🟢 Low | WXT Based on Vite, If WXT Stop maintenance and back to the original Vite | Code structure is mostly standard TS, Migration costs are manageable |
| content script Reconstruct risk | 🟡 in | Top Level Code→main() ..and the migration may be omitted | - Take a closer look; WXT of `wxt build` Quiet import error reported |
| i18n Compatibility | 🟡 in | Customise the use of items i18n Not `browser.i18n` | Can be retained custom i18n No change. No forced migration |

### 8.2 Community Voices

- **Reddit (2025)**: "WXT HMR is pretty solid, saves a lot of time" — Positive ratings are high
- **Hacker News**: There’s a lot of people in there Plasmo vs WXT Recommendations during the discussion WXT
- **Plasmo Reloder feedback**: "WXT brings it into the modern world",  "WXT HMR works really well, I rarely have to refresh"
- **Known problems**: Some users report that CI/Docker Running wxt Additional configuration required

### 8.3 Worst case analysis

| scene | Consequences | Roll Back | Losses |
|------|------|---------|------|
| WXT No more maintenance | Low | Back to the original Vite + keep scripts/ | 2-3 days |
| WXT - Any luck? bug | Build Failed | use `wxt build` Handwritten at the same time scripts/ As fallback | Low |
| content script Migration error | Extension function abnormal | Keep old files developed in parallel and test is done and done | Low |
| CI is not compatible with construction | Release delay | Temporary use scripts/ Build | Low |

---

## 9. Migration roadmap

### Phase 1: Assessment and preparation (0.5 day)
- [ ] Initialize on branch WXT (`pnpm dlx wxt@latest init` Generating infrastructure)
- [ ] Configure `wxt.config.ts`, Verify Build Output
- [ ] Confirm `_locales/` Compatibility

### Phase 2: Core migration (1 day)
- [ ] Create `src/entrypoints/` Contents structure
- [ ] Migration `src/background.ts` → `src/entrypoints/background.ts` (`defineBackground`)
- [ ] Migration `src/content/index.ts` → `src/entrypoints/chatgpt.content/index.ts` (`defineContentScript` + main() Package)
- [ ] Migration popup: `public/popup.html` → `src/entrypoints/popup/index.html`
- [ ] Migration `src/popup/index.ts` → `src/entrypoints/popup/index.ts`
- [ ] Adjustment `package.json` scripts

### Phase 3: Remove redundancy (0.5 day)
- [ ] Delete `scripts/build.mjs`, `scripts/package.mjs`
- [ ] Delete `manifest.json`
- [ ] Delete `webextension-polyfill` Dependency
- [ ] Optional: Delete `web-ext` Dependency (if used) wxt submit)

### Phase 4: CI/CD update (0.5 day) — Completed
- [x] update `ci.yml`: use `wxt build` Alternative `node scripts/build.mjs`
- [x] update `release.yml`: Build Command Substitution `pnpm package:all`
  - Attention: WXT Output to `.output/` Not `dist/`, The file name format will change as well
- [x] Assessing whether or not to change `wxt submit` Alternative web-ext sign
  - Conclusion: Not used.`wxt submit` could not be parsed AMO Multilingual metadata,
    And `web-ext sign --amo-metadata` Yes `scripts/prepare-amo-metadata.mjs`)

> Follow-up evolution: build and pack commands merged into `build` Series (`build` / `build:firefox` / `build:all`),
> There’s no more one `zip` Command. See for more information §6.6.

### Phase 5: Authentication (0.5 day) — Completed
- [x] Verify that build output is consistent with pre-removal
- [x] Load `.output/` to Chrome/Firefox Test All Functions
- [x] Contrast manifest Differences to ensure that authority remains unchanged
- [x] Run `pnpm typecheck` `pnpm lint` `pnpm test` All pass

### Total: About 3 day

---

## 10. Sources of reference

| Title | URL | Publisher | time |
|------|-----|--------|------|
| WXT Official documents — Installation | https://wxt.dev/guide/installation | WXT | 2026 |
| WXT Official documents — Project Structure | https://wxt.dev/guide/essentials/project-structure | WXT | 2026 |
| WXT Official documents — Entrypoints | https://wxt.dev/guide/essentials/entrypoints | WXT | 2026 |
| WXT Official documents — Manifest | https://wxt.dev/guide/essentials/config/manifest | WXT | 2026 |
| WXT Official documents — Content Scripts | https://wxt.dev/guide/essentials/content-scripts | WXT | 2026 |
| WXT Official documents — i18n | https://wxt.dev/guide/essentials/i18n | WXT | 2026 |
| WXT Official documents — Publishing | https://wxt.dev/guide/essentials/publishing | WXT | 2026 |
| WXT Official documents — Migrate to WXT | https://wxt.dev/guide/resources/migrate | WXT | 2026 |
| WXT Official documents — Compare | https://wxt.dev/guide/resources/compare | WXT | 2026 |
| WXT GitHub | https://github.com/wxt-dev/wxt | wxt-dev | 2026 |
| The 2025 State of Browser Extension Frameworks | https://redreamality.com/blog/the-2025-state-of-browser-extension-frameworks | Redreamality | 2025 |
| I Built the Same Chrome Extension With 5 Different Frameworks | https://extensionbooster.net/blog/best-chrome-extension-frameworks-compared | ExtensionBooster | 2026 |
| WXT vs Plasmo Discussion | https://github.com/wxt-dev/wxt/discussions/782 | GitHub | 2025 |
| Migrating from Plasmo to WXT | https://jetwriter.ai/blog/migrate-plasmo-to-wxt | Jetwriter AI | 2025 |
| Building AI-Powered Browser Extensions With WXT | https://marmelab.com/blog/2025/04/15/browser-extension-form-ai-wxt.html | Marmelab | 2025 |

---

## Appendix: WXT Quick Reference Card

```bash
# Project scaffolding
pnpm dlx wxt@latest init my-extension

# Development
pnpm dev              # Chrome dev server + HMR
pnpm dev:firefox      # Firefox dev server

# Build (one output depacking directory) + zip)
# Notes: 2026-10 Rise outDir For dist/, Firefox The text should also read MV3, So the path is dist/*-mv3/.
pnpm build            # Chrome: dist/chrome-mv3/ + -chrome.zip
pnpm build:firefox    # Firefox: dist/firefox-mv3/ + -firefox.zip + -sources.zip
pnpm build:all        # Build simultaneously Chrome + Firefox

# Testing and inspection
pnpm typecheck        # TS check
pnpm lint             # ESLint
pnpm test             # Vitest + Coverage threshold
```
