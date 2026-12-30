import { t } from '../../i18n';
import { mountCurrentExportButton } from './current-export-button';
import {
  fetchAllConversations,
  fetchConversations,
  fetchConversation,
  fetchProjectConversations,
  fetchProjects,
  getCurrentChatId,
} from './api';
import { processConversation } from './process-conversation';
import { conversationToMarkdown, type MarkdownOptions } from '../../markdown/conversation-to-markdown';
import {
  buildCurrentMarkdownFilename,
  buildCurrentZipFilename,
  buildMarkdownFilename,
  buildProjectMarkdownFilename,
  buildProjectZipFilename,
  buildZipFilename,
  projectDirectoryName,
} from '../../shared/files';
import type { Project } from '../../shared/chatgpt-types';
import { activePath, saveArchive } from '../../shared/archive';
import {
  isPingExporterPanelMessage,
  isRequestProjectListMessage,
  isRequestConversationListMessage,
  isRequestExportConversationsMessage,
  type ConversationListResponse,
  type RuntimeResponse,
} from '../../shared/messages';
import { resolveImagesAsFileRefs, type ImageFileEntry } from './images';
import { showToast } from './toast';

export default defineContentScript({
  matches: ['https://chatgpt.com/*', 'https://chat.openai.com/*'],
  runAt: 'document_idle',
  main() {
    browser.runtime.sendMessage({ type: 'CONTENT_SCRIPT_READY' }).catch(() => {
      // background Probably not ready, not affecting page functionality
    });

    try {
      mountCurrentExportButton(handleExportCurrentConversation);
    }
    catch (error) {
      console.error('Could not add export button', error);
    }

    browser.runtime.onMessage.addListener((message: unknown) => {
      if (isPingExporterPanelMessage(message)) {
        return { ok: true };
      }

      if (isRequestConversationListMessage(message)) {
        return handleConversationList(
          message.offset,
          message.limit,
          message.projectId,
          message.cursor,
        );
      }

      if (isRequestProjectListMessage(message)) {
        return handleProjectList();
      }

      if (isRequestExportConversationsMessage(message)) {
        return handleExportConversations(
          message.chatIds,
          {
            includeFrontmatter: message.includeFrontmatter,
            includeTimestamps: message.includeTimestamps,
            timestamp24h: message.timestamp24h,
            fenceMessages: message.fenceMessages, images: message.images, raw: message.raw,
          },
          message.project,
        );
      }

      return undefined;
    });

    async function handleProjectList(): Promise<ConversationListResponse> {
      try {
        return { ok: true, projects: await fetchProjects() };
      }
      catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }

    async function handleConversationList(
      offset?: number,
      limit?: number,
      projectId?: string,
      cursor?: string,
    ): Promise<ConversationListResponse> {
      try {
        if (projectId) {
          const page = await fetchProjectConversations(projectId, cursor);

          return { ok: true, conversations: page.items, cursor: page.cursor };
        }

        if (offset != null && limit != null) {
          const result = await fetchConversations(offset, limit);
          return {
            ok: true,
            conversations: result.items,
            total: result.total,
          };
        }

        const conversations = await fetchAllConversations(100);
        return { ok: true, conversations };
      }
      catch (error) {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }

    async function handleExportConversations(
      chatIds: string[],
      options: MarkdownOptions & { images?: boolean; raw?: boolean },
      project?: Project,
    ): Promise<RuntimeResponse> {
      // Keep Markdown and its assets under the same project directory.
      const assetPrefix = project ? `${projectDirectoryName(project)}/` : 'ChatGPT/';
      const files: Array<{ filename: string; content: string; data?: string }> = [];
      const failed: string[] = [];

      for (const chatId of chatIds) {
        try {
          const rawConversation = await fetchConversation(chatId);
          const json = options.raw ? JSON.stringify(rawConversation) : undefined;
          const imageEntries: ImageFileEntry[] = [];

          try {
            if (options.images !== false) await resolveImagesAsFileRefs(activePath(rawConversation), imageEntries, assetPrefix);
          }
          catch {
            showToast(`Could not retrieve images: ${chatId}`, 'info');
          }

          const conversation = processConversation(rawConversation);
          const markdown = conversationToMarkdown(conversation, options, {
            sourceUrl: `${location.origin}/c/${conversation.id}`,
            ...(project ? { project } : {}),
          });

          files.push({
            filename: project
              ? buildProjectMarkdownFilename(project, conversation.title, conversation.id)
              : buildMarkdownFilename(conversation.title, conversation.id),
            content: markdown,
          });

          if (json) files.push({ filename: files[files.length - 1].filename.replace(/\.md$/, '.json'), content: json });
          for (const img of imageEntries) {
            files.push({ filename: img.filename, content: '', data: img.data });
          }
        }
        catch (error) {
          failed.push(`${chatId}: ${error instanceof Error ? error.message : String(error)}`);
        }

        await new Promise(resolve => setTimeout(resolve, 80));
      }

      if (files.length === 0) {
        const errMsg = failed[0] ?? t('panel.batchExportFailed');
        showToast(`Batch export failed: ${errMsg}`, 'error');
        return { ok: false, error: errMsg };
      }

      const response = await saveArchive(files, project ? buildProjectZipFilename(project) : buildZipFilename(), Boolean(project));

      if (!response?.ok) {
        showToast(`Batch export failed: ${response?.error ?? t('panel.downloadFailed')}`, 'error');
        return { ok: false, error: response?.error ?? t('panel.downloadFailed') };
      }

      if (failed.length > 0) {
        showToast(`Batch export finished. ${failed.length} conversations failed`, 'info');
      }
      else {
        showToast(`Batch export finished. ${chatIds.length} conversations exported`, 'success');
      }

      return { ok: true };
    }

    async function handleExportCurrentConversation(images = true): Promise<void> {
      try {
        const chatId = getCurrentChatId();
        const rawConversation = await fetchConversation(chatId);
        const imageEntries: ImageFileEntry[] = [];

        try {
          if (images) await resolveImagesAsFileRefs(activePath(rawConversation), imageEntries);
        }
        catch {
          showToast('Could not retrieve images. Exporting text only.', 'info');
        }

        const conversation = processConversation(rawConversation);
        const markdown = conversationToMarkdown(
          conversation,
          { includeFrontmatter: true, includeTimestamps: false, timestamp24h: true, fenceMessages: false },
          {
            sourceUrl: chatId.startsWith('__share__')
              ? location.href
              : `${location.origin}/c/${conversation.id}`,
          },
        );

        const title = getCurrentConversationTitle(conversation.title);
        const files: Array<{ filename: string; content: string; data?: string }> = [];

        files.push({
          filename: buildCurrentMarkdownFilename(title, conversation.id),
          content: markdown,
        });

        for (const img of imageEntries) {
          files.push({ filename: img.filename, content: '', data: img.data });
        }

        const response = await saveArchive(files, buildCurrentZipFilename(title, conversation.id));

        if (!response?.ok) {
          showToast(`Export failed: ${response?.error || 'Unknown error'}`, 'error');
        }
        else {
          showToast('Export complete', 'success');
        }
      }
      catch (error) {
        showToast(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
      }
    }

    function getCurrentConversationTitle(fallbackTitle: string): string {
      const title = document.title
        .replace(/\s*[-|·]\s*ChatGPT\s*$/i, '')
        .trim();

      if (title && !/^chatgpt$/i.test(title)) {
        return title;
      }

      return fallbackTitle.trim() || t('markdown.fallbackTitle');
    }
  },
});
