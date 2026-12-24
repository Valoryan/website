# website

Portfolio site. Astro, static output, hosted on Cloudflare.

- `npm install`, then `npm run dev` to see everything, drafts included.
- Write in `src/content/{work,projects,notes}/*.md`. Set `draft: false` to publish an entry.
- Name and links live in `src/site.ts`. The resume is `src/resume.ts`. The About page is `src/pages/about.astro`.
- `npm run check:launch` builds the public site and lists any `[placeholder]` text left.

This repository is public, so anything committed here can be read, drafts included.

Work and Projects use the blue notebook look. Notes, Resume and About use the indigo editorial look.
