import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const entries = (name: string) =>
  defineCollection({
    loader: glob({ pattern: '**/*.md', base: `./src/content/${name}` }),
    schema: z.object({
      title: z.string(),
      summary: z.string(),
      topic: z.string().optional(),
      order: z.number().default(0),
      date: z.coerce.date().optional(),
      draft: z.boolean().default(true),
    }),
  });

export const collections = {
  work: entries('work'),
  projects: entries('projects'),
  notes: entries('notes'),
};
