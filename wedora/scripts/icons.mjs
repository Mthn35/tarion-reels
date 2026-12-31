// Uygulama simgelerini Wedora logosundan üretir: node scripts/icons.mjs (Playwright gerekir)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = (name) => fileURLToPath(new URL(`../assets/${name}`, import.meta.url));
const { mark } = JSON.parse(readFileSync(new URL('../src/ui/logo.json', import.meta.url), 'utf8'));

/** width: logonun 1024'lük karede kapladığı genişlik. */
const svg = (color, bg, width) => {
  const k = width / mark.w;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}<path transform="translate(${512 - width / 2} ${500 - (mark.h * k) / 2}) scale(${k})" fill="${color}" fill-rule="evenodd" d="${mark.d}"/></svg>`;
};
const jobs = [
  ['icon.png', 1024, svg('#D10D2A', '#FFFFFF', 700)],
  ['android-icon-foreground.png', 1024, svg('#D10D2A', null, 520)],
  ['android-icon-monochrome.png', 1024, svg('#FFFFFF', null, 520)],
  ['splash-icon.png', 1024, svg('#FFFFFF', null, 860)],
  ['favicon.png', 64, svg('#D10D2A', '#FFFFFF', 820)],
];
const browser = await chromium.launch();
await Promise.all(jobs.map(async ([name, size, body]) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${body}`);
  await page.screenshot({ path: out(name), omitBackground: true });
}));
await browser.close();
