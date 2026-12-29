import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderUp, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { allCollectieItems, COUNTRIES, refreshCollectionCatalog } from '@/lib/collection';
import {
  droppedFolderPhotos,
  formatImportSize,
  groupProductFolders,
  importLeagues,
  importPrice,
  importTotalBytes,
  MAX_IMPORT_TOTAL_BYTES,
  thumbnailFirst,
  validateImportPhoto,
  type ProductFolder,
  type FolderPhoto,
} from '@/lib/productImport';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Draft = ProductFolder & {
  price: number;
  team: string;
  categories: string;
  selected: boolean;
  thumbnail: number;
};

type ImportedRow = {
  id: string;
  name: string;
  price: number;
  image: string;
  gallery: string[];
  published: boolean;
  source_key: string;
};

export default function AdminProductsPanel() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [page, setPage] = useState(0);
  const chooser = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const client = useQueryClient();

  const products = useQuery({
    queryKey: ['admin-imported-products', page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from('imported_products')
        .select('id,name,price,image,gallery,published,source_key', { count: 'exact' })
        .order('created_at', { ascending: false })
        .order('id')
        .range(page * 20, page * 20 + 19);
      if (error) throw error;
      return { rows: (data ?? []) as ImportedRow[], count: count ?? 0 };
    },
  });

  function prepare(files: FolderPhoto[]) {
    const folders = groupProductFolders(files);
    const totalBytes = importTotalBytes(folders);
    if (totalBytes > MAX_IMPORT_TOTAL_BYTES) {
      setDrafts([]);
      setMessage(`This selection is ${formatImportSize(totalBytes)}. Choose a folder of up to 10 GB.`);
      return;
    }

    const teams = [...new Set(allCollectieItems.map(p => p.team).filter(Boolean))].sort((a, b) => b.length - a.length);
    setDrafts(folders.map(folder => {
      const team = teams.find(team => folder.name.toLowerCase().includes(team.toLowerCase())) ?? '';
      const leagues = importLeagues(folder.name);
      const known = allCollectieItems.find(p => p.team === team);
      if (COUNTRIES.has(team)) leagues.push('Nationaal');
      else if (known) leagues.push(...known.leagues.filter(l => !['Retro', 'Special', 'Nationaal'].includes(l)));
      return {
        ...folder,
        price: importPrice(folder.name),
        team,
        categories: [...new Set(leagues)].join(', '),
        selected: true,
        thumbnail: 0,
      };
    }));
    setMessage(folders.length
      ? `${folders.length} product folders found · ${formatImportSize(totalBytes)}. Check the products and choose each thumbnail before publishing.`
      : 'No product folders found. Choose a parent folder containing smaller folders with JPG, PNG or WebP photos.');
  }

  async function importFolders() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    let added = 0, skipped = 0;
    try {
      const selectedDrafts = drafts.filter(d => d.selected);
      // Validate everything before uploading, so a bad photo cannot leave a
      // partially validated batch behind.
      for (const draft of selectedDrafts) {
        if (!Number.isFinite(draft.price) || draft.price <= 0) throw new Error(`Enter a valid price for ${draft.name}.`);
        for (const photo of draft.photos) {
          const issue = validateImportPhoto(photo.file);
          if (issue) throw new Error(`${draft.name}: ${issue}`);
        }
      }

      for (const draft of selectedDrafts) {
        const { data: existing, error: lookupError } = await supabase
          .from('imported_products')
          .select('id')
          .eq('source_key', draft.key)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) {
          skipped++;
          continue;
        }

        const id = crypto.randomUUID();
        const uploaded: string[] = [];
        const orderedPhotos = thumbnailFirst(draft.photos, draft.thumbnail);
        try {
          for (const [index, photo] of orderedPhotos.entries()) {
            setProgress(`${draft.name} · photo ${index + 1}/${orderedPhotos.length} · ${added} products added`);
            const path = `${id}/${String(index + 1).padStart(4, '0')}.${photo.file.name.split('.').pop()!.toLowerCase()}`;
            const { error } = await supabase.storage.from('product-photos').upload(path, photo.file, {
              upsert: false,
              contentType: photo.file.type,
            });
            if (error) throw error;
            uploaded.push(path);
          }
          const { error } = await supabase.from('imported_products').insert({
            id,
            source_key: draft.key,
            name: draft.name,
            team: draft.team.trim(),
            price: draft.price,
            leagues: draft.categories.split(',').map(s => s.trim()).filter(Boolean),
            image: uploaded[0],
            gallery: uploaded,
            published: true,
          });
          if (error) throw error;
          added++;
          setDrafts(rows => rows.filter(row => row.key !== draft.key));
        } catch (error) {
          const { error: cleanupError } = await supabase.storage.from('product-photos').remove(uploaded);
          if (cleanupError) throw new Error(`Import failed. Some photos could not be removed; please retry. ${error instanceof Error ? error.message : ''}`);
          throw error;
        }
      }
      await refreshCollectionCatalog();
      setMessage(`${added} products added. ${skipped} previously imported folders skipped. Published products are now available on the website.`);
      await client.invalidateQueries({ queryKey: ['admin-imported-products'] });
    } catch (error) {
      setMessage(`${added} products added. ${error instanceof Error ? error.message : 'Import failed. Please retry.'}`);
      // Earlier products in a partially failed batch are already published.
      if (added) await refreshCollectionCatalog().catch(() => {
        setMessage(`${added} products saved. The collection could not refresh; reload the website.`);
      });
      await client.invalidateQueries({ queryKey: ['admin-imported-products'] });
    } finally {
      setBusy(false);
      lock.current = false;
      setProgress('');
    }
  }

  const remove = useMutation({
    mutationFn: async ({ id, gallery }: { id: string; gallery: string[] }) => {
      const { error } = await supabase.from('imported_products').delete().eq('id', id);
      if (error) throw error;
      const { error: photoError } = await supabase.storage.from('product-photos').remove(gallery);
      if (photoError) throw new Error('Product deleted, but its stored photos could not be removed.');
    },
    onSuccess: async () => {
      try {
        await refreshCollectionCatalog();
        setMessage('Product removed from the website.');
      } catch {
        setMessage('Product removed, but the collection could not refresh. Reload the website.');
      }
      await client.invalidateQueries({ queryKey: ['admin-imported-products'] });
    },
    onError: (error) => setMessage(error.message),
  });

  const changeThumbnail = useMutation({
    mutationFn: async ({ row, path }: { row: ImportedRow; path: string }) => {
      const photos = row.gallery.includes(path) ? row.gallery : [path, ...row.gallery];
      const gallery = thumbnailFirst(photos, photos.indexOf(path));
      const { error } = await supabase.from('imported_products').update({ image: path, gallery }).eq('id', row.id);
      if (error) throw error;
    },
    onSuccess: async (_data, { row }) => {
      try {
        await refreshCollectionCatalog();
        setMessage(`Thumbnail updated for ${row.name}.`);
      } catch {
        setMessage('Thumbnail saved, but the collection could not refresh. Reload the website.');
      }
      await client.invalidateQueries({ queryKey: ['admin-imported-products'] });
    },
    onError: (error) => setMessage(`Could not update the thumbnail: ${error.message}`),
  });

  const draftBytes = importTotalBytes(drafts);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Import product folders</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Choose or drop one parent folder, for example “moet nog”, containing different product folders.
          Each photo-containing subfolder becomes a product with that subfolder’s exact name.
          Photos are sorted by filename: 1, 2, 3 … 10. The first photo is the default thumbnail, but you can choose another below.
        </p>
      </div>

      <div
        className="rounded-xl border-2 border-dashed border-primary/40 bg-card p-8 text-center"
        onDragOver={e => e.preventDefault()}
        onDrop={async e => {
          e.preventDefault();
          if (busy || reading) return;
          setReading(true);
          setMessage('Reading folder…');
          try {
            prepare(await droppedFolderPhotos(e.dataTransfer.items));
          } catch {
            setMessage('Could not read this folder. Use Choose parent folder instead.');
          } finally {
            setReading(false);
          }
        }}
      >
        <FolderUp className="mx-auto mb-3 h-10 w-10 text-primary" />
        <p className="mb-4 text-sm">Drop your parent folder here</p>
        <input
          ref={chooser}
          type="file"
          aria-label="Choose parent folder"
          className="hidden"
          {...{ webkitdirectory: '', directory: '' }}
          multiple
          disabled={busy || reading}
          onChange={e => {
            prepare(Array.from(e.target.files ?? []).map(file => ({ file, path: file.webkitRelativePath })));
            e.target.value = '';
          }}
        />
        <Button variant="outline" disabled={busy || reading} onClick={() => chooser.current?.click()}>
          {reading ? 'Reading folder…' : 'Choose parent folder'}
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">
          JPG, PNG and WebP · max 10 MB per photo · max 10 GB per import · keep this tab open while uploading.
        </p>
      </div>

      {message && <p role="status" className="rounded-lg border border-border p-4 text-sm">{message}</p>}
      {progress && <p role="status" className="text-sm text-primary">{progress}</p>}

      {!!drafts.length && (
        <>
          <div>
            <h3 className="font-semibold">Preview · {drafts.length} product folders · {formatImportSize(draftBytes)}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Check prices, teams, categories and thumbnails before publishing. The selected thumbnail is uploaded first;
              the other photos keep their natural filename order.
            </p>
          </div>
          <div className="space-y-3">
            {drafts.map(d => (
              <article key={d.key} className="rounded-xl border border-border bg-card p-4">
                <label className="flex gap-3 font-medium">
                  <input
                    type="checkbox"
                    checked={d.selected}
                    disabled={busy}
                    onChange={e => setDrafts(rows => rows.map(row => row.key === d.key ? { ...row, selected: e.target.checked } : row))}
                  />
                  {d.name}
                </label>
                <p className="mt-2 break-words text-xs text-muted-foreground">{d.photos.map(p => p.file.name).join(' → ')}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(['price', 'team', 'categories'] as const).map(field => (
                    <div key={field}>
                      <Label htmlFor={`${d.key}-${field}`} className="capitalize">{field}</Label>
                      <Input
                        id={`${d.key}-${field}`}
                        type={field === 'price' ? 'number' : 'text'}
                        min={field === 'price' ? '0.01' : undefined}
                        step={field === 'price' ? '0.01' : undefined}
                        value={d[field]}
                        disabled={busy}
                        onChange={e => setDrafts(rows => rows.map(row => row.key === d.key
                          ? { ...row, [field]: field === 'price' ? Number(e.target.value) : e.target.value }
                          : row))}
                      />
                    </div>
                  ))}
                  <div>
                    <Label htmlFor={`${d.key}-thumbnail`}>Thumbnail photo</Label>
                    <Select
                      value={String(d.thumbnail)}
                      disabled={busy}
                      onValueChange={value => setDrafts(rows => rows.map(row => row.key === d.key ? { ...row, thumbnail: Number(value) } : row))}
                    >
                      <SelectTrigger id={`${d.key}-thumbnail`} aria-label={`Thumbnail for ${d.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {d.photos.map((photo, index) => (
                          <SelectItem key={`${photo.path}-${index}`} value={String(index)}>
                            Photo {index + 1}: {photo.file.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="mt-1 text-xs text-muted-foreground">Main: {d.photos[d.thumbnail]?.file.name}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <Button disabled={busy || !drafts.some(d => d.selected)} onClick={importFolders}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Publish selected products
          </Button>
        </>
      )}

      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl font-bold">Imported products</h3>
        <Button variant="outline" onClick={() => products.refetch()}>Refresh products</Button>
      </div>
      {products.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : products.isError ? (
        <p role="alert">Could not load imported products.</p>
      ) : (
        <>
          <div className="space-y-3">
            {!products.data.count && <p className="text-sm text-muted-foreground">No imported products yet.</p>}
            {products.data.rows.map(row => {
              const photos = row.gallery.includes(row.image) ? row.gallery : [row.image, ...row.gallery];
              return (
                <div key={row.id} className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border p-4">
                  <div className="min-w-0">
                    <p className="font-medium">{row.name}</p>
                    <p className="text-sm text-muted-foreground">€{Number(row.price)} · {row.gallery.length} photos · {row.published ? 'Published' : 'Draft'}</p>
                  </div>
                  <div className="w-full sm:w-64">
                    <Label htmlFor={`existing-thumbnail-${row.id}`}>Thumbnail / main photo</Label>
                    <Select
                      value={row.image}
                      disabled={changeThumbnail.isPending || remove.isPending || busy}
                      onValueChange={path => changeThumbnail.mutate({ row, path })}
                    >
                      <SelectTrigger id={`existing-thumbnail-${row.id}`} aria-label={`Thumbnail for ${row.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-72">
                        {photos.map((path, index) => (
                          <SelectItem key={path} value={path}>Photo {index + 1}: {path.split('/').at(-1)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    disabled={busy}
                  >
                    <Link to={`/collectie?q=${encodeURIComponent(`IMP-${row.id}`)}`}>View on website</Link>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={remove.isPending || changeThumbnail.isPending || busy}
                    onClick={() => { if (window.confirm(`Delete ${row.name} and its photos?`)) remove.mutate(row); }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />Delete product
                  </Button>
                </div>
              );
            })}
          </div>
          {products.data.count > 20 && (
            <div className="flex justify-center gap-4">
              <Button disabled={!page} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span>Page {page + 1}</span>
              <Button disabled={(page + 1) * 20 >= products.data.count} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
