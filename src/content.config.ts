import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { seriesLoader } from './loaders/series';

const translations = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/translations' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    originalUrl: z.string().url().optional(),
    originalTitle: z.string().optional(),
    author: z.string().optional(),
    source: z.string().optional(),
    tags: z.array(z.string()).default([]),
  }),
});

const series = defineCollection({
  loader: seriesLoader(),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    originalTitle: z.string().optional(),
    source: z.string().optional(),
    sourceUrl: z.string().url().optional(),
    sourceNote: z.string().optional(),
    recommended: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
    sections: z
      .array(
        z.object({
          id: z.string().optional(),
          title: z.string(),
          articles: z.array(z.string()).min(1),
        }),
      )
      .min(1),
  }),
});

export const collections = { translations, series };
