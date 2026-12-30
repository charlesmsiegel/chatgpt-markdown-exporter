import { t, i18nPopulate, getDateLocale } from '../../i18n';
import type { Project } from '../../shared/chatgpt-types';
import type { ConversationListResponse } from '../../shared/messages';

interface ConversationItem {
  id: string;
  title: string;
  create_time: number;
  update_time?: number;
}

interface State {
  conversations: ConversationItem[];
  projects: Project[];
  /** '' = All Sessions */
  selectedProjectId: string;
  /** Page-turner cursor under project mode; null = No more */
  cursor: string | null;
  /** Readable error while loading the list; does not affect batch export */
  projectsError: string;
  selectedIds: Set<string>;
  isLoading: boolean;
  isBusy: boolean;
  contentReady: boolean;
  hasMore: boolean;
}

const state: State = {
  conversations: [],
  projects: [],
  selectedProjectId: '',
  cursor: null,
  projectsError: '',
  selectedIds: new Set(),
  isLoading: false,
  isBusy: false,
  contentReady: false,
  hasMore: true,
};

const statusEl = el<HTMLParagraphElement>('[data-role=\'status\']');
const listEl = el<HTMLDivElement>('[data-role=\'conversation-list\']');
const refreshBtn = el<HTMLButtonElement>('[data-role=\'refresh\']');
const sectionTitleEl = el<HTMLSpanElement>('[data-role=\'section-title\']');
const selectAllBtn = el<HTMLButtonElement>('[data-role=\'select-all\']');
const clearSelectionBtn = el<HTMLButtonElement>('[data-role=\'clear-selection\']');
const exportBtn = el<HTMLButtonElement>('[data-role=\'export-selected\']');
const frontmatterInput = el<HTMLInputElement>('[data-role=\'frontmatter\']');
const timestampsInput = el<HTMLInputElement>('[data-role=\'timestamps\']');
const projectSelect = el<HTMLSelectElement>('[data-role=\'project\']');
const timestamp24hInput = el<HTMLInputElement>('[data-role=\'timestamp24h\']');
const fenceInput = el<HTMLInputElement>('[data-role=\'fence\']');

const exportLabelEl = el<HTMLSpanElement>('[data-role=\'export-selected-label\']');

refreshBtn.addEventListener('click', () => {
  void loadConversations();
});
projectSelect.addEventListener('change', () => {
  state.selectedProjectId = projectSelect.value;
  // Switch items/You must empty all sessions or you will export the previous session with the previous one
  state.selectedIds.clear();
  state.cursor = null;
  void loadConversations();
});
selectAllBtn.addEventListener('click', () => setAllSelections(true));
clearSelectionBtn.addEventListener('click', () => setAllSelections(false));
exportBtn.addEventListener('click', () => {
  void exportSelected();
});

listEl.addEventListener('scroll', () => {
  if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 100 && state.hasMore && !state.isLoading) {
    void loadMore();
  }
}, { passive: true });

// Event commissioning: Checking Status Sync selectedIds, Prevention render() Missing after rebuilding list
listEl.addEventListener('change', (event) => {
  const target = event.target as HTMLInputElement;

  if (target.type !== 'checkbox') {
    return;
  }

  const chatId = target.dataset.chatId;

  if (!chatId) {
    return;
  }

  if (target.checked) {
    state.selectedIds.add(chatId);
  }
  else {
    state.selectedIds.delete(chatId);
  }

  updateControls();
});

i18nPopulate(document.body);
void init();

/** page size of the first screen and page; and background It’s not about how many you pull at once */
const PAGE_SIZE = 20;

type ListQuery = {
  projectId?: string;
  offset?: number;
  limit?: number;
  cursor?: string;
};

async function requestConversationPage(query: ListQuery): Promise<ConversationListResponse> {
  if (query.projectId) {
    // The session peer is cursor pagination, offset/limit Not applicable
    return browser.runtime.sendMessage({
      type: 'REQUEST_CONVERSATION_LIST',
      projectId: query.projectId,
      ...(query.cursor ? { cursor: query.cursor } : {}),
    });
  }

  return browser.runtime.sendMessage({
    type: 'REQUEST_CONVERSATION_LIST',
    offset: query.offset,
    limit: query.limit,
  });
}

/* Failed list only affects dropdown (only)“All Sessions”), Batch export is always available;
 * But the error must be seen by the user, otherwise“I don’t have a project in Lower Larry”I can’t judge why. */
async function loadProjects(): Promise<void> {
  try {
    const result = await browser.runtime.sendMessage({ type: 'REQUEST_PROJECT_LIST' }) as ConversationListResponse;

    if (result?.ok && result.projects) {
      state.projects = result.projects;
      state.projectsError = '';
    }
    else {
      state.projectsError = result?.error ?? t('popup.projectsUnavailable');
    }
  }
  catch (error) {
    state.projectsError = error instanceof Error
      ? error.message
      : t('popup.projectsUnavailable');
  }

  renderProjects();
}

function renderProjects(): void {
  const options: HTMLOptionElement[] = [new Option(t('popup.allConversations'), '')];

  for (const project of state.projects) {
    options.push(new Option(project.name, project.id));
  }

  projectSelect.setAttribute('aria-label', t('popup.projectLabel'));
  projectSelect.replaceChildren(...options);
  projectSelect.value = state.selectedProjectId;
  projectSelect.disabled = state.isBusy || state.projects.length === 0;
}

async function init(): Promise<void> {
  setStatus(t('popup.connecting'));

  // Take the list first: failure must also be explained in the status bar, otherwise“I don’t have a project in Lower Larry”I can’t judge
  await loadProjects();
  await loadConversations();
}

/* Request for replacement: Switch item/When refreshed, the results of the old requests that are still in flight must be discarded,
 * Or else it will“List is the old item, projectId It’s new”This kind of a string. */
let loadGeneration = 0;

async function loadConversations(): Promise<void> {
  const generation = ++loadGeneration;

  state.isLoading = true;
  state.conversations = [];
  state.selectedIds.clear();
  state.cursor = null;
  state.hasMore = true;
  updateControls();
  render();
  setStatus(t('popup.loadingList'));
  sectionTitleEl.textContent = t('common.loading');

  try {
    const result = await requestConversationPage({
      offset: 0,
      limit: PAGE_SIZE,
      projectId: state.selectedProjectId || undefined,
    });

    if (generation !== loadGeneration) {
      return;
    }

    if (!result?.ok) {
      setStatus(result?.error ?? t('popup.connectionFailed'), 'error');
      return;
    }

    state.contentReady = true;
    state.conversations = result.conversations ?? [];
    applyPaging(result, state.conversations.length);
    syncSectionTitle();

    if (state.conversations.length === 0) {
      setStatus(t('common.noConversations'), 'warning');
    }
    else if (state.projectsError) {
      // Sessions are exported normally, but not available under the item, and users need to know why
      setStatus(state.projectsError, 'error');
    }
    else {
      setStatus(t('popup.loadedCount', { count: state.conversations.length }), 'success');
    }
  }
  catch (error) {
    if (generation !== loadGeneration) {
      return;
    }

    // sendMessage in background I’m not ready reject,
    // If we don’t catch it, the bullet windows will stay forever“Connecting⋯”, And there’s no retrying the entrance
    setStatus(t('popup.loadFailedWithError', { error: error instanceof Error ? error.message : String(error) }), 'error');
  }
  finally {
    if (generation === loadGeneration) {
      state.isLoading = false;
      updateControls();
      render();
    }
  }
}

async function loadMore(): Promise<void> {
  if (state.isLoading || !state.hasMore) {
    return;
  }

  const generation = loadGeneration;
  state.isLoading = true;
  setStatus(t('popup.loadingList'));

  try {
    const result = await requestConversationPage(
      state.selectedProjectId
        ? { projectId: state.selectedProjectId, cursor: state.cursor ?? undefined }
        : { offset: state.conversations.length, limit: PAGE_SIZE },
    );

    if (generation !== loadGeneration) {
      return;
    }

    if (!result?.ok) {
      setStatus(result?.error ?? t('popup.loadFailed'), 'error');
      return;
    }

    state.conversations = [...state.conversations, ...(result.conversations ?? [])];
    applyPaging(result, (result.conversations ?? []).length);
    syncSectionTitle();
    setStatus(t('popup.loadedCount', { count: state.conversations.length }), 'success');
  }
  catch (error) {
    setStatus(t('popup.loadFailedWithError', { error: error instanceof Error ? error.message : String(error) }), 'error');
  }
  finally {
    if (generation === loadGeneration) {
      state.isLoading = false;
      updateControls();
      render();
    }
  }
}

/* The symmetrical symmetry of the two sources: the normal list is the following page by number of bars,
 * The session peer is cursor Page break, just to see if the service has given the next cursor. */
function applyPaging(result: ConversationListResponse, pageSize: number): void {
  if (state.selectedProjectId) {
    state.cursor = result.cursor ?? null;
    state.hasMore = state.cursor !== null;
    return;
  }

  state.hasMore = pageSize >= PAGE_SIZE;
}

function syncSectionTitle(): void {
  sectionTitleEl.textContent = state.hasMore
    ? t('common.itemsCount', { count: state.conversations.length })
    : t('popup.loadedCount', { count: state.conversations.length });
}

async function exportSelected(): Promise<void> {
  if (state.isBusy) {
    return;
  }

  const project = state.projects.find(item => item.id === state.selectedProjectId);

  state.isBusy = true;
  updateControls();

  try {
    // Project mode is“Export the whole project”: Let’s finish the page that hasn’t been turned,
    // Otherwise, the part that’s being carried by the scroll, the product looks completely missing.
    const chatIds = project
      ? await collectProjectChatIds(project)
      : getSelectedIds();

    if (chatIds.length === 0) {
      setStatus(t('popup.selectAtLeastOne'), 'warning');
      return;
    }

    setStatus(t('popup.exportingCount', { count: chatIds.length }));

    const result = await browser.runtime.sendMessage({
      type: 'REQUEST_EXPORT_CONVERSATIONS',
      chatIds,
      includeFrontmatter: frontmatterInput.checked,
      includeTimestamps: timestampsInput.checked,
      timestamp24h: timestamp24hInput.checked,
      fenceMessages: fenceInput.checked,
      images: document.querySelector<HTMLInputElement>('#images')?.checked ?? true,
      raw: document.querySelector<HTMLInputElement>('#raw')?.checked ?? false,
      ...(project ? { project } : {}),
    }) as { ok: boolean; error?: string };

    if (result?.ok) {
      setStatus(t('popup.exportedCount', { count: chatIds.length }), 'success');
    }
    else {
      setStatus(result?.error ?? t('popup.exportFailed'), 'error');
    }
  }
  catch (error) {
    setStatus(t('popup.exportFailedWithError', { error: error instanceof Error ? error.message : String(error) }), 'error');
  }
  finally {
    state.isBusy = false;
    updateControls();
  }
}

/* The session of the project is cursor Page break, you must finish the rest before export.
 * The loaded section is used directly to avoid repeating the first page of the request. */
async function collectProjectChatIds(project: Project): Promise<string[]> {
  const ids = state.conversations.map(item => item.id);
  let cursor = state.cursor;

  while (cursor) {
    const page = await requestConversationPage({ projectId: project.id, cursor });

    if (!page?.ok) {
      throw new Error(page?.error ?? t('popup.loadFailed'));
    }

    for (const item of page.conversations ?? []) {
      ids.push(item.id);
    }

    cursor = page.cursor ?? null;
  }

  return ids;
}

function setAllSelections(checked: boolean): void {
  for (const checkbox of listEl.querySelectorAll<HTMLInputElement>('input[type=\'checkbox\']')) {
    checkbox.checked = checked;

    const chatId = checkbox.dataset.chatId;

    if (!chatId) {
      continue;
    }

    if (checked) {
      state.selectedIds.add(chatId);
    }
    else {
      state.selectedIds.delete(chatId);
    }
  }

  updateControls();
}

function getSelectedIds(): string[] {
  // Return in the order of the list, avoid Set Inconsistent order of insertion and presentation
  return state.conversations
    .filter(conversation => state.selectedIds.has(conversation.id))
    .map(conversation => conversation.id);
}

function render(): void {
  listEl.replaceChildren();

  if (state.isLoading && state.conversations.length === 0) {
    listEl.appendChild(createPlaceholder(t('popup.loadingList')));
    return;
  }

  if (state.conversations.length === 0) {
    listEl.appendChild(createPlaceholder(t('popup.clickToLoad')));
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const conversation of state.conversations) {
    const row = document.createElement('label');
    row.className = 'conversation-row';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.chatId = conversation.id;
    checkbox.checked = state.selectedIds.has(conversation.id);

    const textWrap = document.createElement('span');
    textWrap.className = 'conversation-text';

    const title = document.createElement('span');
    title.className = 'conversation-title';
    title.textContent = conversation.title || conversation.id;

    const meta = document.createElement('span');
    meta.className = 'conversation-meta';
    meta.textContent = formatDate(conversation.update_time ?? conversation.create_time);

    textWrap.append(title, meta);
    row.append(checkbox, textWrap);
    fragment.appendChild(row);
  }

  listEl.appendChild(fragment);

  if (state.isLoading && state.hasMore) {
    listEl.appendChild(createPlaceholder(t('common.loadMore')));
  }
}

function updateControls(): void {
  // Refresh button always available (as a retest entry after initialization failed))
  refreshBtn.disabled = state.isBusy || state.isLoading;

  const ready = state.contentReady && state.conversations.length > 0;

  projectSelect.disabled = state.isBusy || state.projects.length === 0;
  selectAllBtn.disabled = state.isBusy || !ready;
  clearSelectionBtn.disabled = state.isBusy || !ready;
  exportBtn.disabled = state.isBusy || !ready;

  if (state.selectedProjectId) {
    // And unloaded pages that can’t be reported“N Session”, Otherwise, the actual export quantity does not match
    exportLabelEl.textContent = state.hasMore
      ? t('popup.exportProject')
      : t('popup.exportProjectCount', { count: state.conversations.length });
    return;
  }

  // Select Only 1 When a session is held, the binary resource is downloaded without pictures .md, The case can’t claim to be exported ZIP
  const single = state.selectedIds.size === 1;

  exportLabelEl.textContent = t(single ? 'common.exportSelectedSingle' : 'common.exportSelectedZip');
}

function setStatus(text: string, tone: 'muted' | 'success' | 'warning' | 'error' = 'muted'): void {
  statusEl.textContent = text;
  statusEl.dataset.tone = tone;
}

function createPlaceholder(text: string): HTMLDivElement {
  const div = document.createElement('div');
  div.className = 'placeholder';
  div.textContent = text;
  return div;
}

function formatDate(timestamp?: number): string {
  if (!timestamp) {
    return t('common.noTimeInfo');
  }

  return new Date(timestamp * 1000).toLocaleString(getDateLocale(), {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function el<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);

  if (!element) {
    throw new Error(`Missing element: ${selector}`);
  }

  return element;
}
