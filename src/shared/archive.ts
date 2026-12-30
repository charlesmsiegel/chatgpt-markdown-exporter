import { dedupeNamedFiles, type NamedZipEntry } from './files';
import { buildDownloadMessage } from './download';
import type { RuntimeResponse } from './messages';
import type { ApiConversation } from './chatgpt-types';

export function activePath(c: ApiConversation) {
  const mapping: ApiConversation['mapping'] = Object.create(null);
  let id = c.current_node || Object.values(c.mapping).find(n => !n.children?.length)?.id;
  while (id && Object.hasOwn(c.mapping, id) && !mapping[id]) {
    const node = c.mapping[id];
    mapping[id] = node;
    id = node.parent || undefined;
  }
  return { ...c, mapping };
}

export function partition(files: NamedZipEntry[], limit = 256 * 1024 ** 2, count = 500) {
  const parts: NamedZipEntry[][] = [[]];
  let size = 0;
  for (const file of dedupeNamedFiles(files)) {
    const bytes = file.data
      ? Math.ceil(file.data.slice(file.data.indexOf(',') + 1).length * 0.75)
      : new TextEncoder().encode(file.content).length;
    if (bytes > limit || (!file.data && bytes > 64 * 1024 ** 2)) {
      throw new Error('Individual file too large: ' + file.filename);
    }
    if (size + bytes > limit || parts[parts.length - 1].length >= count) {
      parts.push([]);
      size = 0;
    }
    parts[parts.length - 1].push(file);
    size += bytes;
  }
  return parts;
}

export async function saveArchive(files: NamedZipEntry[], name: string, force = false) {
  const parts = partition(files);
  for (const [i, part] of parts.entries()) {
    const zip = parts.length === 1 ? name : name.replace(/\.zip$/i, '.part' + (i + 1) + '-of-' + parts.length + '.zip');
    const response = await browser.runtime.sendMessage(
      buildDownloadMessage(part, zip, true, force || parts.length > 1),
    ) as RuntimeResponse;
    if (!response?.ok) return response;
  }
  return { ok: true } as RuntimeResponse;
}
