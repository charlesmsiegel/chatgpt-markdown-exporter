import type { NamedTextFile, NamedZipEntry } from './files';

export type PingExporterPanelMessage = {
  type: 'PING_EXPORTER_PANEL';
};

export type DownloadMarkdownMessage = {
  type: 'DOWNLOAD_MARKDOWN';
  file: NamedTextFile;
  saveAs?: boolean;
};

export type DownloadZipMessage = {
  type: 'DOWNLOAD_ZIP';
  filename: string;
  files: NamedZipEntry[];
  saveAs?: boolean;
};

export type RequestConversationListMessage = {
  type: 'REQUEST_CONVERSATION_LIST';
  offset?: number;
  limit?: number;
  /** Existence and remove the item session peer (`/gizmos/{id}/conversations`), Offset Page Not Available */
  projectId?: string;
  /** The session peer is cursor Page break;leaf screen empty, followed by a page returned with an opacity string */
  cursor?: string;
};

export type RequestProjectListMessage = {
  type: 'REQUEST_PROJECT_LIST';
};

export type RequestExportConversationsMessage = {
  type: 'REQUEST_EXPORT_CONVERSATIONS';
  chatIds: string[];
  includeFrontmatter: boolean;
  includeTimestamps: boolean;
  timestamp24h: boolean;
  /** Each message is republished as a fence code block, replaced by `---` + `## role ` */
  fenceMessages: boolean;
  images?: boolean;
  raw?: boolean;
  /** Project Export: Production is catalogued by project and frontmatter Writing to Project Fields */
  project?: {
    id: string;
    name: string;
  };
};

/** Content script In background Report to the station */
export type ContentScriptReadyMessage = {
  type: 'CONTENT_SCRIPT_READY';
};

export type RuntimeMessage
  = | PingExporterPanelMessage
    | ContentScriptReadyMessage
    | DownloadMarkdownMessage
    | DownloadZipMessage
    | RequestConversationListMessage
    | RequestProjectListMessage
    | RequestExportConversationsMessage;

export type RuntimeResponse = {
  ok: boolean;
  error?: string;
};

export type ConversationListResponse = {
  ok: boolean;
  error?: string;
  conversations?: Array<{
    id: string;
    title: string;
    create_time: number;
    update_time?: number;
    gizmo_id?: string | null;
  }>;
  total?: number | null;
  /** Next Page Cursor under Project Mode; null No more */
  cursor?: string | null;
  /** Only item list requests will be filled */
  projects?: Array<{ id: string; name: string }>;
};

export function isContentScriptReadyMessage(
  value: unknown,
): value is ContentScriptReadyMessage {
  return isObject(value) && value.type === 'CONTENT_SCRIPT_READY';
}

export function isPingExporterPanelMessage(
  value: unknown,
): value is PingExporterPanelMessage {
  return isObject(value) && value.type === 'PING_EXPORTER_PANEL';
}

export function isDownloadMessage(
  value: unknown,
): value is DownloadMarkdownMessage | DownloadZipMessage {
  return isObject(value)
    && (value.type === 'DOWNLOAD_MARKDOWN' || value.type === 'DOWNLOAD_ZIP');
}

export function isRequestConversationListMessage(
  value: unknown,
): value is RequestConversationListMessage {
  if (!isObject(value) || value.type !== 'REQUEST_CONVERSATION_LIST') {
    return false;
  }

  const message = value as RequestConversationListMessage;

  // The type of field that must be right once the optional fields appear: they will be inserted directly into the request URL
  if (message.projectId !== undefined && typeof message.projectId !== 'string') {
    return false;
  }

  if (message.cursor !== undefined && typeof message.cursor !== 'string') {
    return false;
  }

  return true;
}

export function isRequestProjectListMessage(
  value: unknown,
): value is RequestProjectListMessage {
  return isObject(value) && value.type === 'REQUEST_PROJECT_LIST';
}

export function isRequestExportConversationsMessage(
  value: unknown,
): value is RequestExportConversationsMessage {
  if (!isObject(value)
    || value.type !== 'REQUEST_EXPORT_CONVERSATIONS'
    || !Array.isArray((value as RequestExportConversationsMessage).chatIds)) {
    return false;
  }

  const project = (value as RequestExportConversationsMessage).project;

  if (project === undefined) {
    return true;
  }

  // The context of the project will determine the product catalogue and the relationship between frontmatter, The gap must be stopped here
  return typeof project === 'object'
    && project !== null
    && typeof project.id === 'string'
    && typeof project.name === 'string';
}

export function isNamedTextFile(value: unknown): value is NamedTextFile {
  return typeof value === 'object'
    && value !== null
    && 'filename' in value
    && typeof value.filename === 'string'
    && 'content' in value
    && typeof value.content === 'string';
}

export function isNamedZipEntry(value: unknown): value is NamedZipEntry {
  if (typeof value !== 'object' || value === null) return false;
  if (typeof (value as Record<string, unknown>).filename !== 'string') return false;
  if (typeof (value as Record<string, unknown>).content !== 'string') return false;

  const data = (value as Record<string, unknown>).data;

  if (data !== undefined && typeof data !== 'string') return false;

  return true;
}

function isObject(value: unknown): value is { type?: string } {
  return typeof value === 'object' && value !== null;
}
