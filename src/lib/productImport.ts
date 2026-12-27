export type FolderPhoto = { file: File; path: string };
export type ProductFolder = { key: string; name: string; photos: FolderPhoto[] };

const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
export const MAX_IMPORT_TOTAL_BYTES = 10 * 1024 * 1024 * 1024;

/**
 * Only folders containing supported photos become products.
 * A selected parent folder is stripped from the product key, while the
 * photo-containing folder itself supplies the product name.
 */
export function groupProductFolders(files: FolderPhoto[]): ProductFolder[] {
  const supported = files
    .map(photo => ({ photo, parts: photo.path.replace(/\\/g, '/').split('/').filter(Boolean) }))
    .filter(({ parts }) => parts.length >= 2 && /\.(jpe?g|png|webp)$/i.test(parts.at(-1)!));

  // Usually the first path segment is the selected parent folder. If somebody
  // selects one product folder directly, its photos sit at that root instead.
  const nested = supported.filter(({ parts }) => parts.length > 2);
  const candidates = nested.length ? nested : supported;
  const groups = new Map<string, ProductFolder>();

  for (const { photo, parts } of candidates) {
    const folderParts = parts.slice(0, -1);
    const relativeFolder = folderParts.slice(1);
    const key = relativeFolder.length ? relativeFolder.join('/') : folderParts[0];
    if (!key) continue;
    const group = groups.get(key) ?? { key, name: folderParts.at(-1)!, photos: [] };
    group.photos.push(photo);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => natural.compare(a.key, b.key)).map(group => ({
    ...group,
    photos: group.photos.sort((a, b) => natural.compare(a.file.name, b.file.name) || natural.compare(a.path, b.path)),
  }));
}

export function importPrice(name: string) {
  if (/\bshorts?\b/i.test(name) && !/full\s*kit/i.test(name)) return 20;
  const retro = /\bretro\b/i.test(name), long = /long\s*sleeve/i.test(name);
  return retro && long ? 45 : long ? 40 : retro ? 35 : 30;
}

export function importLeagues(name: string): string[] {
  return [/\bretro\b/i.test(name) ? 'Retro' : '', /special|concept/i.test(name) ? 'Special' : ''].filter(Boolean);
}

export function validateImportPhoto(file: Pick<File, 'size' | 'type'>) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Use JPG, PNG or WebP photos.';
  if (!file.size || file.size > 10 * 1024 * 1024) return 'Each photo must be between 1 byte and 10 MB.';
  return null;
}

export function importTotalBytes(folders: ProductFolder[]) {
  return folders.reduce((total, folder) => total + folder.photos.reduce((sum, photo) => sum + photo.file.size, 0), 0);
}

export function formatImportSize(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

/** Move the chosen thumbnail to the front without disturbing the other photos. */
export function thumbnailFirst<T>(items: T[], index: number): T[] {
  if (!items.length) return [];
  const chosen = Math.max(0, Math.min(Math.trunc(index) || 0, items.length - 1));
  return [items[chosen], ...items.slice(0, chosen), ...items.slice(chosen + 1)];
}

export async function droppedFolderPhotos(items: DataTransferItemList): Promise<FolderPhoto[]> {
  const result: FolderPhoto[] = [];
  const walk = async (entry: FileSystemEntry, parent = ''): Promise<void> => {
    const path = `${parent}${entry.name}`;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      result.push({ file, path });
    } else {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // Chromium returns directory entries in batches, not necessarily all at once.
      for (;;) {
        const children = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (!children.length) break;
        for (const child of children) await walk(child, `${path}/`);
      }
    }
  };
  const entries = Array.from(items).map(item => item.webkitGetAsEntry()).filter(Boolean);
  for (const entry of entries) await walk(entry!);
  return result;
}
