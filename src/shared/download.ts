import type { NamedTextFile, NamedZipEntry } from './files';
import type { DownloadMarkdownMessage, DownloadZipMessage } from './messages';

/**
 * Decision on download format:
 * - Single session without photo-level binary resources → Download Directly .md, User does not need to depress for single files
 * - Multiple Sessions or Binary-Inclusion Resources → Pack it up ZIP
 */
export function buildDownloadMessage(
  files: NamedZipEntry[],
  zipFilename: string,
  saveAs = true,
  /* The export of items must keep directory levels and ZIP File name: Average on single session .md Yes
   * `<Project name>/` The catalogue was completely lost“Export the whole project”Semantics do not match. */
  forceZip = false,
): DownloadMarkdownMessage | DownloadZipMessage {
  const [only] = files;

  if (!forceZip && files.length === 1 && only.data === undefined) {
    return {
      type: 'DOWNLOAD_MARKDOWN',
      file: {
        filename: basename(only.filename),
        content: only.content,
      } satisfies NamedTextFile,
      saveAs,
    };
  }

  return {
    type: 'DOWNLOAD_ZIP',
    filename: zipFilename,
    files,
    saveAs,
  };
}

/** Remove single file when downloading ZIP , and then click the (ChatGPT/Title.md → Title.md) */
function basename(filename: string): string {
  return filename.slice(filename.lastIndexOf('/') + 1);
}
