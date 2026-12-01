import { File, Paths } from 'expo-file-system';
import { MAX_CATALOG_BYTES } from '../constants/sites';

const CACHE_FILE = 'suen-site-catalog-v1.json';

export async function readCache(): Promise<string | null> {
  const file = new File(Paths.document, CACHE_FILE);
  return file.exists && file.size <= MAX_CATALOG_BYTES ? file.text() : null;
}

export async function writeCache(raw: string): Promise<void> {
  const file = new File(Paths.document, CACHE_FILE);
  const temporary = new File(Paths.document, CACHE_FILE + '.tmp');
  temporary.create({ overwrite: true });
  temporary.write(raw);
  await temporary.move(file, { overwrite: true });
}
