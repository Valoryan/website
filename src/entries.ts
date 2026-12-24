import { getCollection } from 'astro:content';

export type Section = 'work' | 'projects' | 'notes';
export const showDrafts = process.env.SHOW_DRAFTS === '1';

/** Published entries (plus drafts when SHOW_DRAFTS=1): by `order`, then newest first. */
export async function entries(section: Section) {
  const all = await getCollection(section, ({ data }) => showDrafts || !data.draft);
  return all.sort(
    (a, b) => a.data.order - b.data.order || (b.data.date?.getTime() ?? 0) - (a.data.date?.getTime() ?? 0),
  );
}

export async function entryPaths(section: Section) {
  return (await entries(section)).map((entry) => ({ params: { slug: entry.id }, props: { entry } }));
}
