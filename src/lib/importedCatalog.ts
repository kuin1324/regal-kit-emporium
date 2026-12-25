import { supabase } from '@/integrations/supabase/client';
export type ImportedProduct = {
  name: string; team: string; price: string; sku: string; image: string; gallery: string[];
  leagues: string[]; colors: string[]; sizes: string[]; availability: 'ready'; fallback: null;
};
// Populated before importing App so all existing category lists include saved imports.
export const importedCatalog: ImportedProduct[] = [];
export async function loadImportedCatalog() {
  const products: ImportedProduct[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await supabase.from('imported_products')
      .select('id,name,team,price,image,gallery,leagues,colors').eq('published',true).order('id').range(offset,offset+199);
    if (error) throw error;
    if (!data?.length) break;
    const paths = [...new Set(data.flatMap(row => [row.image,...row.gallery]))];
    const { data: signed, error: photoError } = await supabase.storage.from('product-photos').createSignedUrls(paths, 86400);
    if (photoError) throw photoError;
    const urls = new Map(signed?.filter(p => p.signedUrl).map(p => [p.path,p.signedUrl]));
    for (const row of data) {
      if (!urls.get(row.image)) throw new Error('Could not open imported product photos.');
      products.push({ name: row.name, team: row.team, price: `€${Number(row.price)}`, sku: `IMP-${row.id}`,
        image: urls.get(row.image)!, gallery: row.gallery.map(path => urls.get(path)!).filter(Boolean),
        leagues: row.leagues, colors: row.colors, sizes: ['S','M','L','XL','2XL'], availability: 'ready', fallback: null });
    }
    offset += data.length;
  }
  importedCatalog.splice(0,importedCatalog.length,...products);
}
