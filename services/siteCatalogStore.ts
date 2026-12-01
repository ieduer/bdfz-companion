import { parseCatalogText, type SiteCategory } from '../constants/sites.ts';

interface CatalogSource {
  readCache(): Promise<string | null>;
  writeCache(raw: string): Promise<void>;
  download(): Promise<string>;
}

export function createSiteCatalogStore(bundled: SiteCategory[], source: CatalogSource) {
  let categories = bundled;
  let lastText: string | null = null;
  let cacheLoaded = false;
  let lastSuccess = 0;
  let pending: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function apply(raw: string) {
    if (raw === lastText) return false;
    categories = parseCatalogText(raw);
    lastText = raw;
    listeners.forEach(listener => listener());
    return true;
  }

  async function load() {
    if (!cacheLoaded) {
      cacheLoaded = true;
      try {
        const cached = await source.readCache();
        if (cached) apply(cached);
      } catch { /* Use the bundled catalog when the cache cannot be read. */ }
    }
    try {
      const raw = await source.download();
      const changed = apply(raw);
      lastSuccess = Date.now();
      if (changed) await source.writeCache(raw);
    } catch { /* Keep the last validated catalog on a failed refresh. */ }
  }

  return {
    getSnapshot: () => categories,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    refresh() {
      if (pending) return pending;
      if (Date.now() - lastSuccess < 5 * 60_000) return Promise.resolve();
      pending = load().finally(() => { pending = null; });
      return pending;
    },
  };
}
