import { getTrustedWebViewUrl, isExternalOnlyUrl } from '../services/urlPolicy.ts';

export const ConnectionMode = {
  WEBVIEW: 'WEBVIEW',
  EXTERNAL_BROWSER: 'EXTERNAL_BROWSER',
} as const;
export type ConnectionMode = typeof ConnectionMode[keyof typeof ConnectionMode];

export interface SiteLink {
  id: string;
  label: string;
  href: string;
  aria: string;
  connectionMode: ConnectionMode;
}

export interface SiteCategory {
  id: string;
  label: string;
  accentColor: string;
  links: SiteLink[];
}

export const SITE_CATALOG_URL = 'https://i.rdfzer.com/site-catalog.json';
export const MAX_CATALOG_BYTES = 256 * 1024;

// Only previously shipped destinations can inherit a WebView and its session.
const legacyIds = new Map<string, string>([
  ['https://gk.bdfz.net/', 'ai_gaokao'],
  ['https://gwyw.bdfz.net/', 'ai_classical_chinese'],
  ['https://gksw.bdfz.net/', 'ai_prose'],
  ['https://yyjc.bdfz.net/', 'ai_language_application'],
  ['https://recite.bdfz.net/', 'gaokao_recitation'],
  ['https://recite.rdfz.net/', 'grade_nine_recitation'],
  ['https://wygame.bdfz.net/', 'ai_words'],
  ['https://ly.bdfz.net/', 'analects_argument'],
  ['https://flx.bdfz.net/', 'ai_non_continuous_text'],
  ['https://zw.bdfz.net/', 'ai_composition'],
  ['https://yd.bdfz.net/', 'ai_english'],
  ['https://zk.bdfz.net/', 'ai_zhongkao'],
  ['https://gks.bdfz.net/', 'gaokao_past_papers'],
  ['https://shi.bdfz.net/', 'ai_poetry'],
  ['https://sy.bdfz.net/', 'chinese_terms'],
  ['https://yw.bdfz.net/', 'chinese_course'],
  ['https://sun.bdfz.net/', 'ai_textbook'],
  ['https://xt.bdfz.net/', 'textbook_star_map'],
  ['https://qx.bdfz.net/', 'people_star_map'],
  ['https://cal.bdfz.net/', 'school_calendar'],
  ['https://forum.rdfzer.com/', 'forum'],
  ['https://tree.bdfz.net/', 'treehole'],
  ['https://chat.bdfz.net/', 'hourly_chat'],
  ['https://arena.bdfz.net/', 'arena'],
  ['https://bdfz.net/', 'blog'],
  ['https://coread.bdfz.net/', 'co_reading'],
  ['http://bdfz-cinema.bdfz.net:8765/', 'cinema'],
  ['https://900.bdfz.net/', 'nine_hundred_months'],
  ['https://xz.bdfz.net/', 'universal_download'],
  ['https://wx.bdfz.net/', 'wechat_archive'],
  ['https://voice.bdfz.net/', 'voice'],
  ['https://seiue.bdfz.net/', 'seiue_attendance'],
  ['https://my.bdfz.net/', 'user_center'],
  ['https://pulse.bdfz.net/', 'usage_monitor'],
  ['https://mark.bdfz.net/', 'ai_marking'],
  ['https://gk.rdfzer.com/', 'gaokao_application'],
  ['https://hp.bdfz.net/', 'honor_documents'],
  ['https://path.bdfz.net/', 'things_not_to_do'],
  ['https://nope.bdfz.net/', 'things_not_to_test'],
]);

const colors: Readonly<Record<string, string>> = {
  drill: '#A78BFA',
  ref: '#34D399',
  community: '#6366F1',
  reading: '#F87171',
  tools: '#FBBF24',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 256) {
    throw new Error('Invalid portal catalog label');
  }
  return value.trim();
}

export function parseSiteCatalog(value: unknown): SiteCategory[] {
  if (!isRecord(value) || value.schemaVersion !== 1 || !Array.isArray(value.groups)) {
    throw new Error('Unsupported portal catalog');
  }

  const groups: SiteCategory[] = [];
  const ids = new Set<string>();
  const seen = new Set<string>();
  for (const group of value.groups) {
    if (!isRecord(group) || typeof group.id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(group.id)
        || ids.has(group.id) || !Array.isArray(group.links)) {
      throw new Error('Invalid portal catalog group');
    }
    ids.add(group.id);
    if (group.id === 'external') continue;
    const groupLabel = label(group.label);
    const links: SiteLink[] = [];
    for (const row of group.links) {
      if (!isRecord(row) || typeof row.href !== 'string') throw new Error('Invalid portal catalog entry');
      const name = label(row.label);
      const trusted = getTrustedWebViewUrl(row.href);
      const href = trusted ?? (isExternalOnlyUrl(row.href) ? new URL(row.href).href : null);
      if (!href || /\.apk$/i.test(new URL(href).pathname) || seen.has(href)) continue;
      seen.add(href);
      const existingId = legacyIds.get(href);
      links.push({
        id: existingId ?? href,
        label: name,
        href,
        aria: row.aria == null ? name : label(row.aria),
        connectionMode: existingId && trusted ? ConnectionMode.WEBVIEW : ConnectionMode.EXTERNAL_BROWSER,
      });
    }
    if (links.length) groups.push({ id: group.id, label: groupLabel, accentColor: colors[group.id] ?? '#6B7280', links });
  }
  if (!groups.length) throw new Error('Empty portal catalog');
  return groups;
}

export function parseCatalogText(raw: string): SiteCategory[] {
  if (raw.length > MAX_CATALOG_BYTES) throw new Error('Portal catalog exceeds the size limit');
  return parseSiteCatalog(JSON.parse(raw));
}
