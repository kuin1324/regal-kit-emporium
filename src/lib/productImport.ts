export type FolderPhoto = { file: File; path: string };
export type ProductFolder = { key: string; name: string; photos: FolderPhoto[] };
const natural = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Only child folders containing supported photos become products. */
export function groupProductFolders(files: FolderPhoto[]): ProductFolder[] {
  const groups = new Map<string, ProductFolder>();
  for (const photo of files) {
    const parts = photo.path.replace(/\\/g, '/').split('/').filter(Boolean);
    if (parts.length < 3 || !/\.(jpe?g|png|webp)$/i.test(parts.at(-1)!)) continue;
    const key = parts.slice(1, -1).join('/');
    const group = groups.get(key) ?? { key, name: parts.at(-2)!, photos: [] };
    group.photos.push(photo);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a,b) => natural.compare(a.key,b.key)).map(group => ({
    ...group, photos: group.photos.sort((a,b) => natural.compare(a.file.name,b.file.name)),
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
export function validateImportPhoto(file: Pick<File,'size'|'type'>) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) return 'Use JPG, PNG or WebP photos.';
  if (!file.size || file.size > 10 * 1024 * 1024) return 'Each photo must be between 1 byte and 10 MB.';
  return null;
}
export async function droppedFolderPhotos(items: DataTransferItemList): Promise<FolderPhoto[]> {
  const result: FolderPhoto[] = [];
  const walk = async (entry: FileSystemEntry, parent = ''): Promise<void> => {
    const path = `${parent}${entry.name}`;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve,reject) => (entry as FileSystemFileEntry).file(resolve,reject));
      result.push({file,path});
    } else {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // Chromium returns directory entries in batches, not necessarily all at once.
      for (;;) {
        const children = await new Promise<FileSystemEntry[]>((resolve,reject) => reader.readEntries(resolve,reject));
        if (!children.length) break;
        for (const child of children) await walk(child, `${path}/`);
      }
    }
  };
  const entries = Array.from(items).map(item => item.webkitGetAsEntry()).filter(Boolean);
  for (const entry of entries) await walk(entry!);
  return result;
}
