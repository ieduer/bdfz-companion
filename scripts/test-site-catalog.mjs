import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseSiteCatalog, parseCatalogText } from '../constants/sites.ts';
import { createSiteCatalogStore } from '../services/siteCatalogStore.ts';

const raw = readFileSync(new URL('../constants/site-catalog.json', import.meta.url), 'utf8');
const portal = JSON.parse(raw);
const bundled = parseCatalogText(raw);
const links = groups => groups.flatMap(group => group.links);
function sample(entries) {
  return JSON.stringify({ schemaVersion: 1, groups: [{ id: 'drill', label: '操練', links: entries }] });
}
const kaoling = { label: '考靈', href: 'https://kaoling.bdfz.net/' };
const oldKaoling = sample([{ ...kaoling, label: '已快取的名稱' }]);
const changed = sample([kaoling, { label: '新站', href: 'https://new.bdfz.net/' }]);

test('bundled Tools and search match portal order, names and destinations', () => {
  const groups = portal.groups.filter(group => group.id !== 'external');
  assert.deepEqual(bundled.map(g => g.label), groups.map(g => g.label));
  assert.deepEqual(links(bundled).map(s => [s.label, s.href]), groups.flatMap(g =>
    g.links.map(s => [s.label, new URL(s.href).href])));
  assert.equal(links(bundled).find(s => s.id === 'chinese_course').label, '語文學案');
  assert.equal(links(bundled).find(s => s.id === 'ai_words').label, '字靈');
  assert.ok(!links(bundled).some(s => s.href.includes('750.bdfz.net')));
});

test('only previously shipped exact destinations inherit a WebView', () => {
  const rows = [kaoling, { label: '語文學案', href: 'https://yw.bdfz.net' },
    { label: '同站另一頁', href: 'https://yw.bdfz.net/new' },
    { label: '共覽', href: 'http://bdfz-cinema.bdfz.net:8765/' }];
  const items = links(parseCatalogText(sample(rows)));
  assert.deepEqual(items.map(i => i.connectionMode), ['EXTERNAL_BROWSER', 'WEBVIEW', 'EXTERNAL_BROWSER', 'EXTERNAL_BROWSER']);
  assert.equal(items[1].id, 'chinese_course');
  assert.equal(links(bundled).find(x => x.label === '句靈').connectionMode, 'EXTERNAL_BROWSER');
});

test('unrelated sites, the installer, invalid URLs and duplicate destinations are excluded', () => {
  const urls = ['https://outside.example/', 'https://bdfz.net.example/', 'javascript:void(0)',
    'https://user:pass@yw.bdfz.net/', 'http://yw.bdfz.net/', 'https://yw.bdfz.net:8443/',
    'https://img.bdfz.net/apps/bdfz-companion/latest.apk', 'https://kaoling.bdfz.net'];
  const result = parseCatalogText(sample([kaoling, ...urls.map(href => ({ href, label: '忽略' }))]));
  assert.deepEqual(links(result).map(x => x.label), ['考靈']);
  assert.throws(() => parseSiteCatalog({ schemaVersion: 2, groups: [] }));
  assert.throws(() => parseCatalogText(sample([])));
  assert.throws(() => parseCatalogText(sample([kaoling, {}])));
  assert.throws(() => parseCatalogText(' '.repeat(262145)));
});

test('offline first install, reconnect and offline restart preserve the best available catalog', async () => {
  let saved = null, response = null;
  const io = {
    async readCache() { return saved; },
    async writeCache(raw) { saved = raw; },
    async download() { if (!response) throw Error('offline'); return response; },
  };
  const first = createSiteCatalogStore(bundled, io);
  await first.refresh();
  assert.equal(first.getSnapshot(), bundled);
  response = changed;
  await first.refresh();
  assert.deepEqual(links(first.getSnapshot()).map(x => x.label), ['考靈', '新站']);
  assert.equal(saved, changed);
  response = null;
  const restart = createSiteCatalogStore(bundled, io);
  await restart.refresh();
  assert.deepEqual(restart.getSnapshot(), first.getSnapshot());
});

test('concurrent screens share one request and keep their cache after a malformed refresh', async () => {
  let calls = 0, writes = 0, updates = 0, resolveDownload;
  const response = new Promise(resolve => { resolveDownload = resolve; });
  const store = createSiteCatalogStore(bundled, {
    async readCache() { return oldKaoling; },
    async download() { calls++; return response; },
    async writeCache() { writes++; },
  });
  const unsubscribe = store.subscribe(() => { updates++; });
  const first = store.refresh();
  assert.equal(store.refresh(), first);
  await Promise.resolve();
  assert.equal(links(store.getSnapshot())[0].label, '已快取的名稱');
  resolveDownload('{');
  await first;
  unsubscribe();
  assert.equal(calls, 1);
  assert.equal(writes, 0);
  assert.equal(updates, 1);
  assert.equal(links(store.getSnapshot())[0].label, '已快取的名稱');
});
