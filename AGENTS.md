# ChatGPT Archive Exporter — AGENTS.md

## Quick commands

| Command | Purpose |
|---|---|
| `pnpm dev` | WXT dev server (HMR) |
| `pnpm dev:firefox` | WXT dev server (Firefox) |
| `pnpm build` | Build Chrome: Unpacking Directory + `.zip` → `dist/` |
| `pnpm build:firefox` | Build Firefox: Unpacking Directory + `.zip` + sources `.zip` |
| `pnpm build:all` | Build Chrome + Firefox |
| `pnpm verify:artifact` | Verify the product `_locales` and manifest `__MSG_` Placeholder (release Process Force) |
| `pnpm typecheck` | `tsc --noEmit` (strict, noUnusedLocals, noUnusedParameters) |
| `pnpm lint` | ESLint flat config: 2-space, single quotes, semicolons |
| `pnpm lint:fix` | Auto-fix lint |
| `pnpm test` | Vitest (jsdom Environment, including coverage threshold check) |
| `pnpm test:coverage` | Vitest + v8 Coverage reporting (threshold) 90%) |

## Build

WXT detects the three entry points under src/entrypoints. Each zip build writes both the unpacked MV3 extension under dist/<browser>-mv3 and the store ZIP under dist. The Firefox build also generates a source archive for review. The output directory is set in wxt.config.ts. The CLI override pnpm exec wxt build -b firefox --mv2 produces a separate firefox-mv2 directory for compatibility checks.

Firefox uses a nonpersistent background script. Chrome uses a service worker. Let WXT generate the background entry for each platform. Treat readyTabs as a cache and recheck tabs after suspension. Return promises from message listeners. Revoke object URLs after downloads and account for event-page shutdown.

## Loading the extension

- **Chrome**: `chrome://extensions` → Load unpacked → select `dist/chrome-mv3/`
- **Firefox**: `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → select `dist/firefox-mv3/manifest.json`

## Key architecture

```
src/
├── wxt.config.ts                # WXT configuration
├── entrypoints/                 # WXT entrypoints
│   ├── background.ts            # Service Worker: message routing, download logic
│   ├── chatgpt.content/         # Content script (injected into chatgpt.com pages)
│   │   ├── index.ts             # Entry: mount export button, handle messages
│   │   ├── api.ts               # ChatGPT backend API calls
│   │   ├── process-conversation.ts
│   │   ├── current-export-button.ts
│   │   ├── images.ts            # Image resolution
│   │   ├── page.ts              # Page utilities
│   │   └── toast.ts             # Toast notifications
│   └── popup/                   # Extension popup
│       ├── index.html
│       └── index.ts
├── markdown/
│   └── conversation-to-markdown.ts
├── shared/
│   ├── messages.ts
│   ├── files.ts
│   ├── zip-core.ts
│   ├── zip.ts
│   ├── chatgpt-types.ts         # Shared ChatGPT API types
│   └── zip-core.test.ts
├── locales/                     # UI strings (zh_CN.json / en.json)
└── i18n/                        # t() wrapper around @wxt-dev/i18n
```

## Testing and continuous integration

Install locked dependencies with pnpm. Run type checking, lint, Vitest and a build before release. CI uses Node 22. Put module tests alongside their source with the .test.ts suffix. The WXT discovery hook filters them out of the bundle. Vitest runs in jsdom with the fake browser and WXT globals from test/setup.ts. The #i18n alias points at .wxt/i18n/index.ts. The message mock reads locale files, flattens keys with underscores and returns an empty string for missing keys. The coverage thresholds for lines, branches, statements and functions are 90 percent. Type-only files are excluded.

## Release process

A release request covers a version bump, matching tag and draft GitHub release. Leave publication for manual review. Commit the package version on master before pushing the matching v-prefixed tag. The draft workflow checks the version, runs the checks and attaches the builds. Publishing the draft triggers the submission workflow, which rebuilds the packages. Check store identities and credentials for this fork before publication.

Firefox submission uses AMO_JWT_ISSUER and AMO_JWT_SECRET. Chrome staged submission requires CHROME_EXTENSION_ID, CHROME_PUBLISHER_ID, CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL and CHROME_SERVICE_ACCOUNT_PRIVATE_KEY. Missing Chrome settings skip that submission. The publisher UUID identifies the publisher in API v2. Grant the service account access through the developer dashboard. Keep credentials outside the repository. Store the raw multiline PEM from jq -r .private_key in the private-key secret. A JSON string or base64-encoded service account file will fail to decode.

WXT imports the publish-browser-extension CLI from its own dependency graph. The pnpm override ensures it uses a version supporting the Chrome API v2 option. Check WXT dependency resolution before removing the override.

## Localization and store metadata

The source of truth is src/locales/*.json. Both browser locale settings now display English. Keep the keys and values aligned. The WXT module builds _locales and typed translation helpers from those files. Avoid a duplicate public/_locales directory. Nested keys such as common.export become common_export in the browser catalog. Preserve missing named placeholders. Browser UI locale controls selection. The renderer preserves original message text.

Update the packaged name and description in the locale files. The Chrome description limit is 132 characters. Update the detailed Chrome listing in its console. Keep AMO translations and supported_locales aligned in amo-metadata.json. The metadata script uses GitHub release notes when available and falls back to the stored value. Run the metadata and built-artifact checks after editing translations.

## Extension constraints

- Manifest V3 (Chrome and Firefox Symbiotic)
- `downloads` + `scripting` permissions
- Host permissions: `chatgpt.com`, `chat.openai.com` (MV3 Put it down alone `host_permissions`)
- Firefox Minimum `109.0` (MV3 (and declare that: `data_collection_permissions: none`
- Content script runs at `document_idle`
