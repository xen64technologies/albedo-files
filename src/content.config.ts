import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const cases = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/cases' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      slug: z.string(),
      fileNo: z.number().int().positive(),
      pillar: z.enum(['science', 'mythology', 'paranormal']),
      verdict: z.enum(['explained', 'debated', 'unsolved']),
      /** Date of the event (used for the year on the card). */
      date: z.coerce.date(),
      /** Date the file was published on the site. */
      published: z.coerce.date().optional(),
      location: z.object({
        name: z.string(),
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
      }),
      youtubeId: z.string().optional(),
      cover: image().optional(),
      coverAlt: z.string().optional(),
      summary: z.string(),
      timeline: z
        .array(
          z.object({
            date: z.string(),
            title: z.string(),
            text: z.string().optional(),
            /** Optional number that counts up when the entry scrolls in. */
            stat: z.number().optional(),
            statLabel: z.string().optional(),
          }),
        )
        .default([]),
      evidence: z
        .array(
          z.object({
            image: image().optional(),
            alt: z.string().optional(),
            caption: z.string(),
            kind: z.enum(['photo', 'document', 'note']).default('photo'),
          }),
        )
        .default([]),
      sources: z
        .array(
          z.object({
            title: z.string(),
            publisher: z.string().optional(),
            year: z.union([z.number(), z.string()]).optional(),
            url: z.url().optional(),
          }),
        )
        .default([]),
      credits: z
        .array(z.object({ item: z.string(), credit: z.string(), url: z.url().optional() }))
        .default([]),
      draft: z.boolean().default(false),
    }),
});

export const collections = { cases };
