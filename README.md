# ChatGPT Archive Exporter 0.5.1

Firefox fork of devcxl/chatgpt-markdown-exporter based on b163fb26d0d03b9977423bc585729a926d0dd9a5. The archive features were first developed against v0.5.0.

Build on Linux using Node 24.24.0 and pnpm 10.32.1 from the source root.

    pnpm install --frozen-lockfile --ignore-scripts
    pnpm build:firefox
    pnpm typecheck
    pnpm test --maxWorkers=3

Load dist/chatgpt-markdown-exporter-0.5.1-firefox.zip under about:debugging#/runtime/this-firefox for temporary testing. Disable the upstream add-on first because the injected buttons share an ID. Reload ChatGPT. For persistent use submit the extension ZIP and corresponding source archive through Mozilla Developer Hub for unlisted signing. Keep the same add-on ID and increase version for updates.

The page button includes supported images on the current path. Shift-click skips attachments. In the toolbar popup select chats and set the image and raw JSON checkboxes before export. Raw JSON is the original API response object serialized before image rewriting, including inactive branches and sensitive metadata. Keep it private. Images may be absent if unavailable or unsupported. Check before relying on the export.

Each ZIP holds up to 256 MiB of input and 500 entries. Extract all numbered ZIPs into the same folder to restore relative links. Individual files stay intact. Text entries over 64 MiB or single assets over 256 MiB require a smaller export. The four workers limit simultaneous requests per export. Entries are still buffered in memory and Firefox can impose lower practical limits.

## What gets exported

The extension reads conversations through the ChatGPT API in the active browser session. You can export long chats without scrolling. The toolbar popup also supports project selection, YAML frontmatter, timestamps and fenced message blocks. The export UI is in English regardless of the browser locale. Messages retain their original language.

## Source layout

- The content script retrieves conversations, selects branches and resolves image references.
- The popup handles selection and export options.
- The background script routes messages and starts downloads.
- The Markdown renderer formats visible messages. Shared utilities handle file names, ZIP archives and partitioning.

See [the upstream guide](README.en.md) for the original extension and [build details](AGENTS.md) for contributor instructions. Upstream store links install the original extension.

## License

MIT, as declared by [the upstream project](https://github.com/devcxl/chatgpt-markdown-exporter).
