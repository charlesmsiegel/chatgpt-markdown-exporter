import { t } from '../../i18n';
import { fetchShareConversationFromPage, getChatIdFromUrl, isSharePage } from './page';
import type {
  ApiConversation,
  ApiConversationItem,
  ApiConversations,
  ApiProject,
  ApiProjectConversationItem,
  ApiProjectConversations,
  ApiProjectSidebar,
  ApiProjectSidebarItem,
  Project,
} from '../../shared/chatgpt-types';

const API_MAPPING: Record<string, string> = {
  'https://chat.openai.com': 'https://chat.openai.com/backend-api',
  'https://chatgpt.com': 'https://chatgpt.com/backend-api',
};

type ApiAccountsCheck = {
  accounts?: Record<string, { account?: { account_id?: string | null } | null }>;
};

let accessTokenPromise: Promise<string | null> | null = null;
let teamAccountIdPromise: Promise<string | null> | null = null;

function getBaseUrl(): string {
  return location.origin;
}

function getApiUrl(): string {
  const apiUrl = API_MAPPING[getBaseUrl()];

  if (!apiUrl) {
    throw new Error(t('api.unsupportedOrigin', { origin: getBaseUrl() }));
  }

  return apiUrl;
}

function getCookie(key: string): string {
  return document.cookie
    .split(';')
    .map(value => value.trim())
    .find(value => value.startsWith(`${key}=`))
    ?.split('=')
    .slice(1)
    .join('=') ?? '';
}

function resetApiCache(): void {
  accessTokenPromise = null;
  teamAccountIdPromise = null;
}

async function fetchSessionAccessToken(): Promise<string | null> {
  const response = await fetch(`${getBaseUrl()}/api/auth/session`, {
    credentials: 'include',
  });

  if (!response.ok) {
    return null;
  }

  const session = await response.json() as { accessToken?: string | null };
  return session.accessToken ?? null;
}

async function getAccessToken(): Promise<string> {
  if (!accessTokenPromise) {
    accessTokenPromise = fetchSessionAccessToken();
  }

  try {
    const sessionToken = await accessTokenPromise;

    if (sessionToken) {
      return sessionToken;
    }

    throw new Error(t('api.accessTokenFailed'));
  }
  catch (error) {
    accessTokenPromise = null;
    throw error;
  }
}

async function getTeamAccountId(accessToken: string): Promise<string | null> {
  if (!teamAccountIdPromise) {
    teamAccountIdPromise = (async () => {
      const workspaceId = getCookie('_account');

      if (!workspaceId) {
        return null;
      }

      const response = await fetch(`${getApiUrl()}/accounts/check/v4-2023-04-27`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'X-Authorization': `Bearer ${accessToken}`,
        },
      });

      if (!response.ok) {
        return null;
      }

      const result = await response.json() as ApiAccountsCheck;
      return result.accounts?.[workspaceId]?.account?.account_id ?? null;
    })();
  }

  return teamAccountIdPromise;
}

export async function fetchApi<T>(
  path: string,
  init: RequestInit = {},
  retryUnauthorized = true,
): Promise<T> {
  getApiUrl(); // Reject unsupported origins before accessing the session.
  const accessToken = await getAccessToken();
  const accountId = await getTeamAccountId(accessToken);
  const headers = new Headers(init.headers);

  headers.set('Authorization', `Bearer ${accessToken}`);
  headers.set('X-Authorization', `Bearer ${accessToken}`);

  if (accountId) {
    headers.set('Chatgpt-Account-Id', accountId);
  }

  const response = await fetch(`${getApiUrl()}${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (response.status === 401 && retryUnauthorized) {
    resetApiCache();
    return fetchApi<T>(path, init, false);
  }

  if (!response.ok) {
    const detail = await readErrorDetail(response);
    throw new Error(
      t('api.apiRequestFailed', {
        status: String(response.status),
        statusText: response.statusText,
        detail: detail ? ` - ${detail}` : '',
      }),
    );
  }

  return response.json() as Promise<T>;
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const detail = await response.text();
    return detail.replace(/\s+/g, ' ').trim().slice(0, 240);
  }
  catch {
    return '';
  }
}

export function getCurrentChatId(): string {
  const chatId = getChatIdFromUrl();

  if (!chatId) {
    throw new Error(t('api.noChatId'));
  }

  return isSharePage() ? `__share__${chatId}` : chatId;
}

export async function fetchConversation(chatId = getCurrentChatId()): Promise<ApiConversation & { id: string }> {
  if (chatId.startsWith('__share__')) {
    const id = chatId.replace('__share__', '');
    const shareConversation = await fetchShareConversationFromPage();

    if (!shareConversation) {
      throw new Error(t('api.sharePageReadFailed'));
    }

    return {
      id,
      ...(shareConversation as ApiConversation),
    };
  }

  const conversation = await fetchApi<ApiConversation>(`/conversation/${chatId}`);

  return {
    id: chatId,
    ...conversation,
  };
}

export async function fetchConversations(
  offset = 0,
  limit = 100,
): Promise<ApiConversations> {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });

  return fetchApi<ApiConversations>(`/conversations?${params.toString()}`);
}

export async function fetchAllConversations(
  maxConversations = 100,
  onBatch?: (items: ApiConversationItem[]) => void,
): Promise<ApiConversationItem[]> {
  const items: ApiConversationItem[] = [];
  const limit = Math.min(100, maxConversations);

  for (let offset = 0; items.length < maxConversations; offset += limit) {
    const result = await fetchConversations(offset, limit);
    const batch = result.items.slice(0, maxConversations - items.length);

    if (batch.length === 0) {
      break;
    }

    items.push(...batch);
    onBatch?.(batch);

    if (result.items.length < limit) {
      break;
    }

    if (typeof result.total === 'number' && items.length >= result.total) {
      break;
    }
  }

  return items;
}

/* ---- Project (snorlax gizmo) ---- */

/* sidebar No pass limit Only return 5 bars;from the item session peer limit The limit is 50 (Overtake return 422),
 * So both page-segregation parameters are“On the graphic”, not rely on the service-end default. */
const PROJECTS_PAGE_LIMIT = 50;
const PROJECT_CONVERSATIONS_PAGE_LIMIT = 50;

export type ProjectConversationPage = {
  items: ApiConversationItem[];
  /** null = No next page */
  cursor: string | null;
};

/**
 * To give you two time-sizing epoch sec:
 * Main session list is a number (possibly with decimals), and item session list is a ISO 8601 String.
 * Return when Unable to Parser 0, Let the caller go“No time information”Branches, not platters NaN Pass it down.
 */
export function toEpochSeconds(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.floor(value) : 0;
  }

  if (typeof value === 'string' && value) {
    const milliseconds = Date.parse(value);

    return Number.isFinite(milliseconds) ? Math.floor(milliseconds / 1000) : 0;
  }

  return 0;
}

/**
 * Draw All Items.cursor pagination, `cursor` as null/End of missing.
 *
 * Response to double-layered nesting (`items[].gizmo.gizmo`)With Single Layer (`items[].gizmo`)Two forms,
 * And it could be mixed into a custom GPT —— All of you `g-p-` Prefix filter, not dependent `gizmo_type`
 *  (This field exists on the session object `null` and `"snorlax"` Two things).
 */
export async function fetchProjects(): Promise<Project[]> {
  const projects: Project[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  // First page must be left unloaded cursor: The service will decode it as an opacity tag, `cursor=0` Go straight back 500
  let cursor: string | null = null;

  for (;;) {
    const page = await fetchProjectSidebarPage(cursor);
    const items = page.items ?? [];

    for (const item of items) {
      const project = unwrapProject(item);

      if (!project?.id?.startsWith('g-p-') || seenIds.has(project.id)) {
        continue;
      }

      seenIds.add(project.id);
      projects.push({
        id: project.id,
        name: project.display?.name?.trim() || project.id,
      });
    }

    // cursor Repeated presence indicates that the service has not advanced and continues to be on the same page as the limitless request
    if (!page.cursor || seenCursors.has(page.cursor) || items.length === 0) {
      break;
    }

    seenCursors.add(page.cursor);
    cursor = page.cursor;
  }

  return projects;
}

async function fetchProjectSidebarPage(cursor: string | null): Promise<ApiProjectSidebar> {
  const params = new URLSearchParams({
    owned_only: 'true',
    /* Embedded sessions are only recent 5 Article, which does not constitute a complete list and significantly magnifies the response.
     * In turn, the response when this parameter is in two layers `items[].gizmo.gizmo`,
     * When not, it’s a single layer `items[].gizmo` —— So the package has to be unpacked in both ways. */
    conversations_per_gizmo: '0',
    limit: String(PROJECTS_PAGE_LIMIT),
  });

  if (cursor) {
    params.set('cursor', cursor);
  }

  return fetchApi<ApiProjectSidebar>(`/gizmos/snorlax/sidebar?${params.toString()}`);
}

/**
 * Draw a page session on an item.
 *
 * Attention `/conversations?gizmo_id=` Will be served**Quietly ignore** (Return global list without error),
 * So we have to go to this special end.limit Fixed 50; Turn page with the caller `cursor` Driver.
 */
export async function fetchProjectConversations(
  projectId: string,
  cursor?: string | null,
): Promise<ProjectConversationPage> {
  /* Parameter Shape Copy ChatGPT Request for forward-end release (2026-11-25 from Network Panels Fetched):
   *   /gizmos/{id}/conversations?limit=5&owned_only=false
   * I can’t change either:
   * - Home Page Not cursor —— and sidebar The same type of issues, `cursor=0` They’ll be decoded as a wild sign
   * - `owned_only=false` —— default or true Timescale Return empty list (items: []) */
  const params = new URLSearchParams({
    limit: String(PROJECT_CONVERSATIONS_PAGE_LIMIT),
    owned_only: 'false',
  });

  if (cursor) {
    params.set('cursor', cursor);
  }

  const page = await fetchApi<ApiProjectConversations>(
    `/gizmos/${encodeURIComponent(projectId)}/conversations?${params.toString()}`,
  );

  return {
    items: (page.items ?? []).map(normalizeProjectConversation),
    // Empty string is also the end page: Caller press `cursor === null` And to determine if there’s a next page
    cursor: page.cursor || null,
  };
}

function unwrapProject(item: ApiProjectSidebarItem): ApiProject | null {
  const nested = item.gizmo?.gizmo;

  if (nested?.id) {
    return nested;
  }

  const single = item.gizmo;

  return single?.id ? { id: single.id, display: single.display } : null;
}

function normalizeProjectConversation(
  item: ApiProjectConversationItem,
): ApiConversationItem {
  return {
    id: item.id,
    title: item.title,
    create_time: toEpochSeconds(item.create_time),
    // update_time is optional: missing does not fill fields 0 They’ll be taken as“There’s time but 0 sec”
    // Not“There’s no time”, Caller `?? create_time` Just go under the cover.
    // create_time , the value must be given, 0 Processed from the presentation layer“No time information”.
    ...(item.update_time == null
      ? {}
      : { update_time: toEpochSeconds(item.update_time) }),
    gizmo_id: item.gizmo_id ?? null,
  };
}
