// Writes the prototype pages from content/: node looks/adventure/build.mjs
import { writeFileSync } from 'node:fs';
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['a', 'b', 'c'];
for (const d of dirs) {
  const m = await import(`./build/${d}.mjs`);
  writeFileSync(new URL(`./${d}/index.html`, import.meta.url), m.home());
  writeFileSync(new URL(`./${d}/off-road-camp.html`, import.meta.url), m.campPage());
  console.log(`built ${d}/index.html, ${d}/off-road-camp.html`);
}
