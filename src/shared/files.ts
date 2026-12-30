import sanitizeFilename from 'sanitize-filename';
import type { Project } from './chatgpt-types';

export type NamedTextFile = {
  filename: string;
  content: string;
};

export type NamedZipEntry = {
  filename: string;
  content: string; // Text Contents (.md File)
  data?: string; // base64 Encoded binary data (photograms, etc.))
};

export function buildMarkdownFilename(
  title: string,
  chatId: string,
  date = new Date(),
): string {
  return markdownPath('ChatGPT', title, chatId, date);
}

/**
 * Export of items: ZIP Create a directory by project name, Markdown and `assets/` Same Layer.
 *
 * The directory name cannot be empty, or it will be degraded ZIP Root directory, mixed with other export items;
 * So, items are called empty (or cleaned empty) and then back id.
 */
export function buildProjectMarkdownFilename(
  project: Project,
  title: string,
  chatId: string,
  date = new Date(),
): string {
  return markdownPath(projectDirectoryName(project), title, chatId, date);
}

/** Project ZIP File name, same as the project directory for one glance */
export function buildProjectZipFilename(project: Project, date = new Date()): string {
  return `chatgpt-project-${projectDirectoryName(project)}-${fileStamp(date)}.zip`;
}

/**
 * Human-readable form of project name: empty after empty id.
 *
 * Product Directory, ZIP Name and frontmatter of `project` Fields share this rule ——
 * Otherwise“Directory name g-p-xxx, frontmatter There’s an empty string in there”This paradox is coming.
 */
export function resolveProjectName(project: Project): string {
  return project.name.trim() || project.id;
}

/** Project Directory Name: Cleaning a file name after a human readable name (`a/b:c` → `abc`) */
export function projectDirectoryName(project: Project): string {
  return sanitizeFilename(resolveProjectName(project)).trim() || project.id;
}

export function buildCurrentMarkdownFilename(title: string, chatId: string): string {
  const safeTitle = sanitizeFilename(title).trim();
  return `${safeTitle || chatId}.md`;
}

export function buildCurrentZipFilename(title: string, chatId: string): string {
  const safeTitle = sanitizeFilename(title).trim();
  return `chatgpt-${safeTitle || chatId}.zip`;
}

export function buildZipFilename(date = new Date()): string {
  return `chatgpt-export-${fileStamp(date)}.zip`;
}

export function sanitizeDownloadPath(
  input: string,
  fallback = 'download.txt',
): string {
  const segments = input
    .split('/')
    .map(segment => sanitizeFilename(segment).trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return fallback;
  }

  return segments.join('/');
}

export function dedupeNamedFiles<T extends { filename: string }>(files: T[]): T[] {
  const used = new Set<string>();

  return files.map((file) => {
    const safeFilename = sanitizeDownloadPath(file.filename, 'conversation.md');
    const uniqueFilename = buildUniqueFilename(safeFilename, used);
    used.add(uniqueFilename);

    return {
      ...file,
      filename: uniqueFilename,
    };
  });
}

function buildUniqueFilename(filename: string, used: Set<string>): string {
  if (!used.has(filename)) {
    return filename;
  }

  const { base, ext } = splitFilename(filename);

  let index = 2;
  let candidate = `${base} (${index})${ext}`;

  while (used.has(candidate)) {
    index += 1;
    candidate = `${base} (${index})${ext}`;
  }

  return candidate;
}

function splitFilename(filename: string): { base: string; ext: string } {
  const slashIndex = filename.lastIndexOf('/');
  const dotIndex = filename.lastIndexOf('.');

  if (dotIndex <= slashIndex) {
    return {
      base: filename,
      ext: '',
    };
  }

  return {
    base: filename.slice(0, dotIndex),
    ext: filename.slice(dotIndex),
  };
}

function markdownPath(
  directory: string,
  title: string,
  chatId: string,
  date: Date,
): string {
  const safeTitle = sanitizeFilename(title).trim();
  const datePrefix = date.toISOString().slice(0, 10);

  return `${directory}/${datePrefix}-${safeTitle || chatId}.md`;
}

/** ZIP Unified Time stamp format for filenames (fine and point in file names are illegal)) */
function fileStamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-');
}
