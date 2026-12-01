import type { Pattern, Product, SiteInfo } from '../types';
import { resolveContentUrl } from './config';

const cache = new Map<string, unknown>();
const inflight = new Map<string, Promise<unknown>>();

export async function loadCatalog<T>(name: string): Promise<T> {
  if (cache.has(name)) {
    return cache.get(name) as T;
  }
  let pending = inflight.get(name);
  if (!pending) {
    const url = resolveContentUrl(name);
    pending = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error('目录加载失败，请刷新重试');
        return r.json();
      })
      .then((data) => {
        cache.set(name, data);
        return data;
      })
      .catch((err) => {
        inflight.delete(name);
        throw err;
      });
    inflight.set(name, pending);
  }
  return pending as Promise<T>;
}

export function loadSiteInfo() {
  return loadCatalog<SiteInfo>('site');
}

export async function loadPatterns(): Promise<Pattern[]> {
  try {
    return await loadCatalog<Pattern[]>('patterns.normalized');
  } catch {
    return await loadCatalog<Pattern[]>('patterns');
  }
}

export function loadProducts() {
  return loadCatalog<Product[]>('products');
}


type Supplement = Omit<Pattern, 'culture' | 'thumbnail' | 'image'> & {
  culture: string;
  image?: string;
};

export async function loadSearchCatalog(): Promise<Pattern[]> {
  const files = ['world-motifs', 'world-motifs-aic', 'world-motifs-cma', 'world-motifs-cma-expansion', 'basic-elements-v1'];
  const [patterns, archives] = await Promise.all([
    loadPatterns(),
    Promise.all(files.map(name => loadCatalog<{ records: Supplement[] }>(name))),
  ]);
  return patterns.concat(archives.flatMap(({ records }) => records.map(row => ({
    ...row,
    collection: row.collection === 'world' ? 'world' : 'teaching',
    culture: [row.culture],
    image: row.image || '',
    thumbnail: row.image || '',
  }))));
}

export function matchesPattern(p: Pattern, query: string) {
  return [p.id, p.title, p.originalTitle, p.region, p.description, p.source, p.sourceName,
    p.sourcePlatform, p.museumObjectId, p.museumObjectTitle, p.accession, p.date, p.period,
    p.study?.objectLabel, p.study?.dateLabel, p.study?.medium, ...(p.study?.designTerms || []), p.technique, p.batch, p.searchTerms, ...(p.tags || [])]
    .join(' ').toLowerCase().includes(query.trim().toLowerCase());
}
