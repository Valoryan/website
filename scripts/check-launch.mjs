// Fails if any [placeholder] text is left in the published pages.
import { globSync, readFileSync } from 'node:fs';

let found = 0;
for (const file of globSync('dist/**/*.html')) {
  const html = readFileSync(file, 'utf8').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
  for (const [text] of html.matchAll(/\[[A-Z][^\]<>]*\]/g)) {
    console.log(`${file}: ${text}`);
    found++;
  }
}
console.log(found ? `\n${found} placeholder(s) left to write.` : 'No placeholders left.');
process.exit(found ? 1 : 0);
