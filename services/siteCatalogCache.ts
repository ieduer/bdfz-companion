const CACHE_KEY = 'suen-site-catalog-v1';

export async function readCache(): Promise<string | null> {
  return globalThis.localStorage?.getItem(CACHE_KEY) ?? null;
}

export async function writeCache(raw: string): Promise<void> {
  globalThis.localStorage?.setItem(CACHE_KEY, raw);
}
