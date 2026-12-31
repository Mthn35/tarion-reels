// Web çıktısını (dist/) alt klasörden ve tek başına açılabilen önizlemeye çevirir: node scripts/preview.mjs <hedef>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../dist/', import.meta.url).pathname;
const target = process.argv[2];
if (!target) throw new Error('Hedef klasör ver');
mkdirSync(target, { recursive: true });

const type = { ttf: 'font/ttf', png: 'image/png' };
const jsDir = join(root, '_expo/static/js/web');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const entry = html.match(/index-[0-9a-f]+\.js/)[0];
for (const name of readdirSync(jsDir)) {
  const js = readFileSync(join(jsDir, name), 'utf8')
    // Yazı tipi ve simgeler gömülür; gömülü sayfada kök adresten dosya istenemez.
    .replace(/"(\/assets\/[^"]+\.(ttf|png))"/g, (_, path, ext) => `"data:${type[ext]};base64,${readFileSync(join(root, path)).toString('base64')}"`)
    .replaceAll('/_expo/static/js/web/', './');
  writeFileSync(join(target, name), js);
}
writeFileSync(join(target, 'index.html'), html
  .replace(/<title>.*?<\/title>/, '<title>Duvak</title><meta name="claude:search" content="Gelinlik ve abiye kiralama işletmeleri için mobil uygulamanın denenebilir önizlemesi. Ürün takvimi, çakışma uyarısı, kiralama ve iade, prova randevuları, sözleşme, imza ve kasa ekranları var. Örnek kayıtlarla gezilir; mor başlıklı, elbise çizimli bir işletme defteri.">')
  .replace(/<link rel="icon"[^>]*>/, '')
  .replace(/src="[^"]*index-[0-9a-f]+\.js"/, `src="./${entry}"`));
console.log(readdirSync(target).join('\n'));
