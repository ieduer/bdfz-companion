import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { fetch } from 'expo/fetch';
import bundled from '../constants/site-catalog.json';
import { MAX_CATALOG_BYTES, parseSiteCatalog, SITE_CATALOG_URL } from '../constants/sites';
import { readCache, writeCache } from '../services/siteCatalogCache';
import { createSiteCatalogStore } from '../services/siteCatalogStore';

async function downloadCatalog(): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(SITE_CATALOG_URL, {
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok || response.url !== SITE_CATALOG_URL || !response.body
        || Number(response.headers.get('content-length')) > MAX_CATALOG_BYTES) {
      throw new Error('Portal catalog unavailable');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let count = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        count += value.byteLength;
        if (count > MAX_CATALOG_BYTES) throw new Error('Portal catalog exceeds the size limit');
        chunks.push(value);
      }
      const bytes = new Uint8Array(count);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return new TextDecoder().decode(bytes);
    } finally {
      reader.releaseLock();
    }
  } finally {
    controller.abort();
    clearTimeout(timeout);
  }
}

const catalog = createSiteCatalogStore(parseSiteCatalog(bundled), { readCache, writeCache, download: downloadCatalog });

export function useCatalogLifecycle() {
  useEffect(() => {
    void catalog.refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void catalog.refresh();
    });
    return () => subscription.remove();
  }, []);
}

export function useSiteCatalog() {
  useFocusEffect(useCallback(() => { void catalog.refresh(); }, []));
  return useSyncExternalStore(catalog.subscribe, catalog.getSnapshot, catalog.getSnapshot);
}
