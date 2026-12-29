import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/importedCatalog', () => ({
  importedCatalog: [],
  loadImportedCatalog: vi.fn().mockResolvedValue(undefined),
}));

import { importedCatalog, loadImportedCatalog, type ImportedProduct } from '@/lib/importedCatalog';
import { allCollectieItems, shortsItems, longSleeveItems, allCountries, refreshCollectionCatalog } from '@/lib/collection';

const shirt: ImportedProduct = {
  name: 'Spain Training Shorts 2026', team: 'Spain', price: '€20', sku: 'IMP-publish-test',
  image: 'https://example.com/main.jpg', gallery: ['https://example.com/main.jpg'],
  leagues: ['Nationaal'], colors: [], sizes: ['M'], availability: 'ready', fallback: null,
};

describe('publishing into the open website', () => {
  beforeEach(async () => {
    vi.mocked(loadImportedCatalog).mockResolvedValue(undefined);
    importedCatalog.splice(0);
    await refreshCollectionCatalog();
  });

  it('adds published products to the existing collection, categories and team lists', async () => {
    const original = allCollectieItems;
    importedCatalog.push(shirt, { ...shirt, sku: 'IMP-long-test', name: 'Spain Longsleeve Shirt 2026' });
    await refreshCollectionCatalog();
    expect(allCollectieItems).toBe(original);
    expect(allCollectieItems).toContainEqual(shirt);
    expect(shortsItems).toContainEqual(shirt);
    expect(longSleeveItems.some(p => p.sku === 'IMP-long-test')).toBe(true);
    expect(allCountries.some(p => p.team === 'Spain')).toBe(true);
    await refreshCollectionCatalog();
    expect(allCollectieItems.filter(p => p.sku === shirt.sku)).toHaveLength(1);
  });

  it('updates thumbnails and removes deleted imports from all lists', async () => {
    importedCatalog.push(shirt);
    await refreshCollectionCatalog();
    importedCatalog.splice(0, 1, { ...shirt, image: 'https://example.com/second.jpg' });
    await refreshCollectionCatalog();
    expect(shortsItems.find(p => p.sku === shirt.sku)?.image).toBe('https://example.com/second.jpg');
    importedCatalog.splice(0);
    await refreshCollectionCatalog();
    expect(allCollectieItems.some(p => p.sku === shirt.sku)).toBe(false);
    expect(shortsItems.some(p => p.sku === shirt.sku)).toBe(false);
  });
});