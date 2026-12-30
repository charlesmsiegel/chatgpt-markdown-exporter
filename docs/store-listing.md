# Shopwork (Store Listing Copy)

The stores“Shop Pages Case”With the bag i18n is**Two separate sets of mechanisms**, Don’t confuse it:

| field | Source | Automation |
|---|---|---|
| Package case (extension, toolbar title, interface text)) | `public/_locales/*/messages.json` + `src/i18n/` | ✅ Automatically with package |
| CWS Brief description (132 In Characters) | `manifest.json` of `description` (The long run `__MSG_` Parsing) | ✅ Auto-fill during dragpack upload |
| CWS Detailed description (16000 In Characters) | Only fill in the developers backstage | ❌ API Not supported |
| AMO name / summary / description | `amo-metadata.json` (The long run `--amo-metadata` Submit) | ✅ Whatever release Auto Write |

## Status of automation

- **AMO**: `amo-metadata.json` by `.github/workflows/release.yml` of `prepare-amo-metadata.mjs`
  Injection of current time release notes Later, yes `web-ext sign --amo-metadata` Submit.**No manual work.**
- **Chrome Web Store**: `update` (Write listing)The power is only in obsolete API **V1.1**,
  The official support deadline **2026-10-15**; V2 Only `upload` / `publish` / `fetchStatus` / `cancelSubmission` /
  `setPublishedDeployPercentage`, **Nothing listing field**.
  Therefore, the detailed requirement for manual pasting is specified, and this document is the source of pasting.

> if 2026-10-15 I’m still trying to automate it CWS listing, Needing attention Google Is it there? V2 Fill up that capacity.

## Chrome Web Store

Paste Location: Developer Backstage → Extensions → **Store listing** Tab → Top Language Bottom-Slam Toggle Language.

Supported language lower-level zips to be included in the package `_locales/` Directory Counterpoint (`en`, `zh_CN`).

### CREDIT Chinese (zh_CN)

**Detailed description: **

```
A section that would ChatGPT Dialogue Export As Markdown Browser Extension of Files.

Functional characteristics:

- One-click export current ChatGPT Dialogue
- Batch Export Multiple Dialogues
- Direct download of single-unaccompanied dialogues .md, No need to depress
- via ChatGPT Backend API Access to data (non-governmental organizations) DOM Capture)
- Keep User/Assistant role labels, code blocks and mathematical formulae
- Keep multimodular content placeholders (photo, audio))
- Keep Web Reference Link
- Dialogue Export for Supporting Sharing Pages
- Manifest V3, Compatibility Chrome and Firefox

All processing is done locally, without collecting or transmitting any user data.

Open Source (MIT Agreements): https://github.com/devcxl/chatgpt-markdown-exporter
```

### English (en)

**Detailed description:**

```
A browser extension that exports ChatGPT conversations as Markdown files.

Features:

- One-click export of the current ChatGPT conversation
- Batch export of multiple conversations
- Direct .md download for a single conversation without attachments
- Fetches data via ChatGPT backend API (not DOM scraping)
- Preserves User/Assistant role labels, code blocks, and math formulas
- Preserves multimodal content placeholders (images, audio)
- Preserves web reference links
- Supports shared conversation page export
- Manifest V3, compatible with Chrome and Firefox

All processing happens locally. No user data is collected or transmitted.

Open source (MIT): https://github.com/devcxl/chatgpt-markdown-exporter
```

### Short description (automatic, check-in only))

Short description from the bag `manifest.json` of `description`, **When you drag a package for upload, you fill it automatically**,
No manual maintenance required; if inconsistent with below, specify the contents of the package `_locales` Update required.

| language | content | Number of characters (ceiling) 132) |
|---|---|---|
| en | Export ChatGPT conversations as Markdown files, with code blocks, math formulas and image placeholders preserved. | 113 |
| zh_CN | Will ChatGPT Dialogue Export As Markdown File. Supports the export of individual bars and batches, keeping code blocks, mathematical formulas and multimodular placeholders. | 56 |

## Firefox Add-ons (AMO)

by `amo-metadata.json` Automatically, only recording and CWS Variance:

- AMO of `summary` Limit ratio CWS Easy, so English summary It’s longer than the short description (143 characters),
  Both**No need**Consistency
- AMO of `description` support Markdown (AMO Rendering as HTML)
- `version.release_notes` by release Process by current GitHub Release Description of dynamic injection

## Checklists when changing files

1. Repackage Name/Brief description → Edit `public/_locales/*/messages.json`, **Confirm English ≤ 132 characters**
2. Change AMO text → Edit `amo-metadata.json`, Hold on `supported_locales` Consistent with language keys for translation fields
3. Reconcile the above table with the code block and keep it synchronized
4. Chrome After specifying the changes, login to the developers backstage to paste manually (both languages to change))
5. `pnpm test` Can not verify this message: %s %s `amo-metadata.json` Structure and language consistency
