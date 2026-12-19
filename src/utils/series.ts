import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { getCollection, type CollectionEntry } from 'astro:content';
import { translatedAt } from './translation';

export type Translation = CollectionEntry<'translations'>;
export type SeriesEntry = CollectionEntry<'series'>;

export interface SeriesArticleRef {
  entry: Translation;
  sectionId: string;
  sectionTitle: string;
  /** 1-based index within the section. */
  sectionIndex: number;
  /** 1-based index within the whole series, in reading order. */
  index: number;
}

export interface ResolvedSection {
  id: string;
  title: string;
  articles: SeriesArticleRef[];
}

export interface ResolvedSeries {
  entry: SeriesEntry;
  slug: string;
  date: Date;
  articleCount: number;
  sections: ResolvedSection[];
  articles: SeriesArticleRef[];
  recommended: SeriesArticleRef[];
}

export interface SeriesMembership {
  series: ResolvedSeries;
  article: SeriesArticleRef;
  prev: SeriesArticleRef | undefined;
  next: SeriesArticleRef | undefined;
}

export interface SeriesCatalog {
  series: ResolvedSeries[];
  membership: Map<string, SeriesMembership>;
  translations: Translation[];
}

export type HomeItem =
  | { kind: 'article'; id: string; date: Date; entry: Translation }
  | { kind: 'series'; id: string; date: Date; series: ResolvedSeries };

function sectionId(section: SeriesEntry['data']['sections'][number], fallbackIndex: number): string {
  if (section.id?.trim()) return section.id.trim();
  const slug = section.title
    .trim()
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-|-$/g, '');
  return slug || `section-${fallbackIndex + 1}`;
}

function fail(message: string): never {
  throw new Error(`[series] ${message}`);
}

function resolveSeries(
  entry: SeriesEntry,
  translationsById: Map<string, Translation>,
  claimed: Map<string, string>,
): ResolvedSeries {
  const articles: SeriesArticleRef[] = [];
  const sections: ResolvedSection[] = [];
  const seenInSeries = new Set<string>();
  let index = 0;

  entry.data.sections.forEach((section, sectionOffset) => {
    const id = sectionId(section, sectionOffset);
    const resolvedArticles: SeriesArticleRef[] = [];

    section.articles.forEach((articleId, articleOffset) => {
      if (seenInSeries.has(articleId)) {
        fail(`Series "${entry.id}" lists "${articleId}" more than once.`);
      }
      const owner = claimed.get(articleId);
      if (owner) {
        fail(`Article "${articleId}" is listed in both "${owner}" and "${entry.id}".`);
      }
      const translation = translationsById.get(articleId);
      if (!translation) {
        fail(
          `Series "${entry.id}" references missing translation "${articleId}". ` +
            `Use the filename in src/content/translations/ without the .md suffix.`,
        );
      }

      seenInSeries.add(articleId);
      claimed.set(articleId, entry.id);
      index += 1;
      const ref: SeriesArticleRef = {
        entry: translation,
        sectionId: id,
        sectionTitle: section.title,
        sectionIndex: articleOffset + 1,
        index,
      };
      resolvedArticles.push(ref);
      articles.push(ref);
    });

    sections.push({ id, title: section.title, articles: resolvedArticles });
  });

  if (articles.length === 0) {
    fail(`Series "${entry.id}" has no articles.`);
  }

  const byId = new Map(articles.map((article) => [article.entry.id, article]));
  const recommended: SeriesArticleRef[] = [];
  for (const articleId of entry.data.recommended) {
    const article = byId.get(articleId);
    if (!article) {
      fail(
        `Series "${entry.id}" recommends "${articleId}", which is not a member of that series.`,
      );
    }
    recommended.push(article);
  }

  return {
    entry,
    slug: entry.id,
    date: entry.data.date,
    articleCount: articles.length,
    sections,
    articles,
    recommended,
  };
}

async function hasSeriesFiles(dir = path.join(process.cwd(), 'src/content/series')): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }

  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.md')) return true;
    if (entry.isDirectory() && (await hasSeriesFiles(path.join(dir, entry.name)))) return true;
  }
  return false;
}

/** Load translations and resolve every series, validating article ids at build time. */
export async function loadSeriesCatalog(): Promise<SeriesCatalog> {
  const translations = await getCollection('translations');
  const seriesEntries = (await hasSeriesFiles()) ? await getCollection('series') : [];
  const translationsById = new Map(translations.map((entry) => [entry.id, entry]));
  const claimed = new Map<string, string>();
  const series = seriesEntries
    .map((entry) => resolveSeries(entry, translationsById, claimed))
    .sort((a, b) => b.date.getTime() - a.date.getTime() || (a.slug < b.slug ? 1 : -1));

  const membership = new Map<string, SeriesMembership>();
  for (const resolved of series) {
    resolved.articles.forEach((article, offset) => {
      membership.set(article.entry.id, {
        series: resolved,
        article,
        prev: resolved.articles[offset - 1],
        next: resolved.articles[offset + 1],
      });
    });
  }

  return { series, membership, translations };
}

export async function getSeriesBySlug(slug: string): Promise<ResolvedSeries | undefined> {
  const catalog = await loadSeriesCatalog();
  return catalog.series.find((series) => series.slug === slug);
}

export async function getSeriesMembership(
  translationId: string,
): Promise<SeriesMembership | undefined> {
  const catalog = await loadSeriesCatalog();
  return catalog.membership.get(translationId);
}

/** Homepage entries: standalone articles plus one card per series, newest first. */
export async function getHomeItems(): Promise<HomeItem[]> {
  const catalog = await loadSeriesCatalog();
  const items: HomeItem[] = [];

  for (const entry of catalog.translations) {
    if (catalog.membership.has(entry.id)) continue;
    items.push({
      kind: 'article',
      id: entry.id,
      date: translatedAt(entry),
      entry,
    });
  }

  for (const series of catalog.series) {
    items.push({
      kind: 'series',
      id: series.slug,
      date: series.date,
      series,
    });
  }

  items.sort((a, b) => {
    const diff = b.date.getTime() - a.date.getTime();
    if (diff !== 0) return diff;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });

  return items;
}

export function formatArticleCount(count: number): string {
  return `${count} 篇`;
}

export function formatSeriesPosition(index: number, total: number): string {
  return `第 ${index} / ${total} 篇`;
}
