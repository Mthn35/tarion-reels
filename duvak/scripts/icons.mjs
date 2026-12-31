// Uygulama simgelerini tek çizimden üretir: node scripts/icons.mjs (Playwright gerekir)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = (name) => fileURLToPath(new URL(`../assets/${name}`, import.meta.url));

const VEIL = 'M512 214C616 214 660 268 668 352C690 560 742 690 830 812C730 846 620 858 512 858C404 858 294 846 194 812C282 690 334 560 356 352C364 268 408 214 512 214Z';
const GOWN = 'M446 400L462 470Q512 506 562 470L578 400L598 512Q584 566 592 600Q654 712 700 806Q606 836 512 836Q418 836 324 806Q370 712 432 600Q440 566 426 512Z';
const FOLDS = 'M432 600Q512 634 592 600M480 640Q452 740 420 822M544 640Q572 740 604 822';
const art = (veil, gown, line) => `<path d="${VEIL}" fill="${veil}"/><path d="${GOWN}" fill="${gown}"/><path d="${FOLDS}" fill="none" stroke="${line}" stroke-width="9" stroke-linecap="round"/><path d="M400 292Q512 232 624 292" fill="none" stroke="${gown}" stroke-width="22" stroke-linecap="round"/>`;
const svg = (body, bg, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="100%" height="100%">${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}<g transform="translate(512 512) scale(${scale}) translate(-512 -536)">${body}</g></svg>`;

const colour = art('#A65F9A', '#FFFFFF', '#D9B8D3');
const jobs = [
  ['icon.png', 1024, svg(colour, '#5C1F54', 1.12)],
  ['android-icon-foreground.png', 1024, svg(colour, null, 0.8)],
  ['android-icon-monochrome.png', 1024, svg(art('#FFFFFF66', '#FFFFFF', '#00000055'), null, 0.8)],
  ['splash-icon.png', 512, svg(colour, null, 1.4)],
  ['favicon.png', 64, svg(colour, '#5C1F54', 1.2)],
];
const browser = await chromium.launch();
for (const [name, size, body] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${body}`);
  await page.screenshot({ path: out(name), omitBackground: true });
  await page.close();
}
await browser.close();
