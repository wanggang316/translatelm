import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { loadSeriesCatalog } from '../utils/series';
import { translatedAt } from '../utils/translation';
import { withBase } from '../utils/url';

export async function GET(context: APIContext) {
  const { series, translations } = await loadSeriesCatalog();

  const articleItems = translations.map((entry) => ({
    title: entry.data.title,
    pubDate: translatedAt(entry),
    description: entry.data.originalTitle,
    link: withBase(`translations/${entry.id}/`),
    categories: entry.data.tags,
  }));

  const seriesItems = series.map((resolved) => ({
    title: resolved.entry.data.title,
    pubDate: resolved.date,
    description: resolved.entry.data.description,
    link: withBase(`series/${resolved.slug}/`),
    categories: ['系列', ...resolved.entry.data.tags],
  }));

  const items = [...articleItems, ...seriesItems].sort((a, b) => {
    const diff = b.pubDate.getTime() - a.pubDate.getTime();
    if (diff !== 0) return diff;
    return a.link < b.link ? 1 : a.link > b.link ? -1 : 0;
  });

  return rss({
    title: 'TranslateLM',
    description: 'AI 领域优质文章翻译',
    site: context.site ?? 'http://localhost:4321/',
    items,
    customData: '<language>zh-CN</language>',
  });
}
