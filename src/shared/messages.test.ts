import { describe, it, expect } from 'vitest';
import {
  isContentScriptReadyMessage,
  isDownloadMessage,
  isNamedTextFile,
  isNamedZipEntry,
  isPingExporterPanelMessage,
  isRequestConversationListMessage,
  isRequestExportConversationsMessage,
  isRequestProjectListMessage,
} from './messages.ts';

/* These types of guards are content script / background / popup Message boundary between three contexts,
 * Once relaxed, the illegal payload is directly executed, so lock-in-the-art. */

describe('isContentScriptReadyMessage', () => {
  it('Check in for incoming messages', () => {
    expect(isContentScriptReadyMessage({ type: 'CONTENT_SCRIPT_READY' })).toBe(true);
  });

  it('Reject other types and non-objects', () => {
    expect(isContentScriptReadyMessage({ type: 'OTHER' })).toBe(false);
    expect(isContentScriptReadyMessage(null)).toBe(false);
    expect(isContentScriptReadyMessage('CONTENT_SCRIPT_READY')).toBe(false);
  });
});

describe('isPingExporterPanelMessage', () => {
  it('Identification PING', () => {
    expect(isPingExporterPanelMessage({ type: 'PING_EXPORTER_PANEL' })).toBe(true);
  });

  it('Reject other types', () => {
    expect(isPingExporterPanelMessage({ type: 'DOWNLOAD_ZIP' })).toBe(false);
    expect(isPingExporterPanelMessage(undefined)).toBe(false);
  });
});

describe('isDownloadMessage', () => {
  it('Accept two download messages', () => {
    expect(isDownloadMessage({ type: 'DOWNLOAD_MARKDOWN' })).toBe(true);
    expect(isDownloadMessage({ type: 'DOWNLOAD_ZIP' })).toBe(true);
  });

  it('Reject non-download messages', () => {
    expect(isDownloadMessage({ type: 'REQUEST_CONVERSATION_LIST' })).toBe(false);
    expect(isDownloadMessage([])).toBe(false);
  });
});

describe('isRequestConversationListMessage', () => {
  it('Identification List Request', () => {
    expect(isRequestConversationListMessage({ type: 'REQUEST_CONVERSATION_LIST' })).toBe(true);
  });

  it('Reject other types', () => {
    expect(isRequestConversationListMessage({ type: 'REQUEST_EXPORT_CONVERSATIONS' })).toBe(false);
  });
});

describe('isRequestExportConversationsMessage', () => {
  it('Identification belt chatIds Export request for arrays', () => {
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['a'],
    })).toBe(true);
  });

  it('Missing chatIds Rejected when not array', () => {
    expect(isRequestExportConversationsMessage({ type: 'REQUEST_EXPORT_CONVERSATIONS' })).toBe(false);
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: 'a',
    })).toBe(false);
  });
});

describe('isNamedTextFile', () => {
  it('Accept filename + content String', () => {
    expect(isNamedTextFile({ filename: 'a.md', content: '' })).toBe(true);
  });

  it('Reject missing fields or type errors', () => {
    expect(isNamedTextFile({ filename: 'a.md' })).toBe(false);
    expect(isNamedTextFile({ filename: 1, content: 'x' })).toBe(false);
    expect(isNamedTextFile({ filename: 'a.md', content: 1 })).toBe(false);
    expect(isNamedTextFile(null)).toBe(false);
  });
});

describe('isNamedZipEntry', () => {
  it('Accept Pure Text Entry', () => {
    expect(isNamedZipEntry({ filename: 'a.md', content: 'x' })).toBe(true);
  });

  it('Accept entries with binary data', () => {
    expect(isNamedZipEntry({ filename: 'a.png', content: '', data: 'base64' })).toBe(true);
  });

  it('Reject filename / content Nonstring', () => {
    expect(isNamedZipEntry({ filename: 1, content: 'x' })).toBe(false);
    expect(isNamedZipEntry({ filename: 'a.md', content: null })).toBe(false);
  });

  it('data - It could be undefined, But not the other type', () => {
    expect(isNamedZipEntry({ filename: 'a.md', content: 'x', data: undefined })).toBe(true);
    expect(isNamedZipEntry({ filename: 'a.md', content: 'x', data: 42 })).toBe(false);
  });

  it('Reject non-object', () => {
    expect(isNamedZipEntry(null)).toBe(false);
    expect(isNamedZipEntry('a.md')).toBe(false);
  });
});

describe('isRequestProjectListMessage', () => {
  it('Identification of list of items requested', () => {
    expect(isRequestProjectListMessage({ type: 'REQUEST_PROJECT_LIST' })).toBe(true);
  });

  it('Reject other types and non-objects', () => {
    expect(isRequestProjectListMessage({ type: 'REQUEST_CONVERSATION_LIST' })).toBe(false);
    expect(isRequestProjectListMessage(null)).toBe(false);
    expect(isRequestProjectListMessage('REQUEST_PROJECT_LIST')).toBe(false);
  });
});

describe('List of project dimensions and export requests', () => {
  it('List request can be carried projectId and cursor', () => {
    expect(isRequestConversationListMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 'g-p-aaa',
      cursor: 'opaque',
    })).toBe(true);

    // No front screens cursor It’s legal
    expect(isRequestConversationListMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 'g-p-aaa',
    })).toBe(true);
  });

  it('Export request can be carried project Context', () => {
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['c1'],
      project: { id: 'g-p-aaa', name: 'P' },
    })).toBe(true);
  });

  it('List of requested projectId / cursor Type rejected when not correct', () => {
    expect(isRequestConversationListMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: 123,
    })).toBe(false);
    expect(isRequestConversationListMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      cursor: { bad: true },
    })).toBe(false);
  });

  it('Export Request project Rejected when Fields are missing', () => {
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['c1'],
      project: { id: 'g-p-aaa' },
    })).toBe(false);
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds: ['c1'],
      project: 'g-p-aaa',
    })).toBe(false);
  });

  it('Export request missing chatIds And it’s still rejected project)', () => {
    expect(isRequestExportConversationsMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      project: { id: 'g-p-aaa', name: 'P' },
    })).toBe(false);
  });
});
