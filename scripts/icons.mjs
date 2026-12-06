// Gera icon-192.png e icon-512.png a partir de public/icon.svg (usa o Chromium do Playwright).
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8');
const b = await chromium.launch();
for (const s of [192, 512]) {
  const p = await b.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<style>*{margin:0}svg{width:${s}px;height:${s}px;display:block}</style>${svg}`);
  await p.screenshot({
    path: new URL(`../public/icon-${s}.png`, import.meta.url).pathname,
    omitBackground: true,
  });
}
await b.close();
