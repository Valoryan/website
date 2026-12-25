# website

Portfolio site. Astro, static output, hosted on Cloudflare.

- `npm install`, then `npm run dev` to see everything, drafts included.
- Write in `src/content/{work,projects,notes}/*.md`. Set `draft: false` to publish an entry.
- Name and links live in `src/site.ts`. The resume is `src/resume.ts`. The About page is `src/pages/about.astro`.
- `/ski/` rates 13 ski areas against the drive. It is not in the menu: the skier on the home page hills leads there. Scoring is `src/ski/score.ts`, passes and their blocked dates are `src/ski/passes.ts` (redo them every fall), mountains are `src/ski/resorts.ts`.
- `/first-chair/` is a ski resort game. The chairlift on the home page hills leads there. The rules are `src/first-chair/sim.ts` (it runs without a page), the prices, mountains, perks and events are `data.ts`, the picture is `draw.ts`, and the panels and controls are `ui.ts`. Saves stay in the player's browser.
- The public site is https://eovergaard.com. It shows a construction page for any page marked `unfinished`, and for Work, Projects or Notes while they have nothing published. Take `unfinished` off `about.astro` and `resume.astro` once they are written.
- Google Analytics runs through Tag Manager. The container id is in `src/site.ts` and the tag is in `src/layouts/Base.astro`. It is left out of draft builds and `npm run dev`. Events go through `src/track.ts`: `contact_click`, `ski_check` and `curve_used`.
- `npm run check:launch` builds the public site and lists any `[placeholder]` text left.

This repository is public, so anything committed here can be read, drafts included.

One indigo palette, set at the top of `src/styles/global.css`. Work and Projects use sans headings. Notes, Resume and About use serif headings.
