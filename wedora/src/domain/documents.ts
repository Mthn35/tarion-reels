import qrcode from 'qrcode-generator';
import { fullDay } from './dates';
import type { RentalMoney } from './finance';
import { lineTotal, type JobMoney } from './jobs';
import { money } from './money';
import { dateLabelFor, fieldsFor, isTravel, JOBS, SESSIONS } from './panels';
import { MEASURES, type Customer, type Entry, type Job, type MeasureKey, type Product, type Rental, type Resource, type Settings } from './types';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PREFIX = 'wedora:';
export const qrText = (code: string) => PREFIX + code;
/** Hem kendi etiketimizi hem düz barkodu okur. */
export const codeFromScan = (text: string) => (text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text).trim();

export function qrModules(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  // Kütüphane her harfin yalnızca son baytını yazar; Türkçe harfler bozulmasın diye önce UTF-8 baytlarına ayrılır.
  qr.addData(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}
/** Koyu kareleri tek bir SVG yoluna indirir. */
export const qrPath = (m: boolean[][]) => m.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');

export function labelHtml(p: Product, s: Settings): string {
  const m = qrModules(qrText(p.code));
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
@page{size:60mm 40mm;margin:3mm}body{margin:0;font:9pt -apple-system,Roboto,sans-serif;color:#000}
.l{display:flex;gap:3mm;align-items:center;height:34mm}svg{width:28mm;height:28mm;flex:none}b{display:block;font-size:11pt}
</style></head><body><div class="l"><svg viewBox="0 0 ${m.length} ${m.length}" shape-rendering="crispEdges"><path d="${qrPath(m)}"/></svg>
<div><b>${esc(p.code)}</b>${esc(p.name)}<br>${esc([p.size, p.color].filter(Boolean).join(', '))}<br><small>${esc(s.shopName)}</small></div></div></body></html>`;
}

/** İmza yolu yalnızca SVG çizim komutlarından oluşabilir; yedek dosyasından gelen başka her şey atılır. */
export const safePath = (d: string | undefined) => (d && /^[MLml\d\s.,-]+$/.test(d) ? d : '');
export const SIGNATURE_SIZE = { width: 320, height: 160 };

const row = (a: string, b: string, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="n">${b}</td></tr>`;

interface Sheet {
  title: string;
  no: number;
  date: string;
  customer: string;
  dates: string;
  rows: string;
  terms: boolean;
  extraTerm: string;
  tail: string;
  note: string;
  signature?: string;
  signedAt?: string;
}
/** Kiralama ve iş sözleşmelerinin ortak sayfası. `rows`, `customer`, `dates`, `tail` hazır HTML'dir; çağıran kaçışlar. */
function sheetHtml(d: Sheet, c: Customer, s: Settings): string {
  const signature = safePath(d.signature);
  return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><style>
@page{margin:16mm}body{font:10.5pt/1.5 -apple-system,Roboto,Helvetica,sans-serif;color:#1d1416;margin:0}
h1{font-size:18pt;margin:0 0 2mm}h2{font-size:11.5pt;margin:7mm 0 2mm}header{display:flex;justify-content:space-between;gap:6mm;border-bottom:1.5pt solid #1d1416;padding-bottom:4mm}
table{width:100%;border-collapse:collapse}td{padding:1.8mm 0;border-bottom:.5pt solid #d3c9cb;vertical-align:top}.n{text-align:right;white-space:nowrap}.t td{font-weight:700}
.g{display:flex;gap:10mm}.g>div{flex:1}ol{padding-left:5mm;margin:0}li{margin-bottom:1mm}.s{margin-top:10mm;page-break-inside:avoid}.s>div{border-top:.75pt solid #1d1416;padding-top:2mm}.p{height:26mm;border:0!important}
</style></head><body><header><div><h1>${d.title}</h1>No ${d.no}, ${d.date}</div>
<div class="n"><b>${esc(s.shopName)}</b><br>${esc(s.phone)}<br>${esc(s.address)}</div></header>
<div class="g"><div><h2>Müşteri</h2>${d.customer}</div><div><h2>Tarihler</h2>${d.dates}</div></div>
<h2>Ürün ve hizmetler</h2><table>${d.rows}</table>${d.tail}
${d.terms ? `<h2>Koşullar</h2><ol>${s.terms.split('\n').filter((t) => t.trim()).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>${d.extraTerm}` : ''}
${d.note ? `<h2>Not</h2>${esc(d.note)}` : ''}
<div class="g s"><div class="p"></div><div class="p">${signature ? `<svg viewBox="0 0 ${SIGNATURE_SIZE.width} ${SIGNATURE_SIZE.height}" height="100%"><path d="${signature}" fill="none" stroke="#1d1416" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ''}</div></div>
<div class="g"><div class="s" style="margin:0"><div>${esc(s.shopName) || 'İşletme'}</div></div><div class="s" style="margin:0"><div>${esc(c.name)}${d.signedAt ? `, ${fullDay(d.signedAt)}` : ''}</div></div></div>
</body></html>`;
}

const paidOn = (entries: Entry[]) => {
  const list = entries.filter((e) => e.kind === 'income').map((e) => `${fullDay(e.date)} ${money(e.amount)}`).join(', ');
  return `Ödenen${list ? ` (${list})` : ''}`;
};

export function contractHtml(r: Rental, c: Customer, products: Map<string, Product>, m: RentalMoney, entries: Entry[], s: Settings): string {
  const sale = r.kind === 'sale';
  const measures = (Object.keys(MEASURES) as MeasureKey[]).filter((k) => c.measures[k]).map((k) => `${MEASURES[k]} ${esc(c.measures[k]!)}`).join(', ');
  const deposit = m.depositHeld || r.deposit;
  const rows = r.lines
    .map((l) => {
      const p = products.get(l.productId);
      const name = p ? `${p.name} (${[p.code, p.size, p.color].filter(Boolean).join(', ')})` : 'Silinmiş ürün';
      return row(`${esc(name)}${l.qty > 1 ? ` × ${l.qty}` : ''}`, money(l.price * l.qty));
    })
    .concat(r.extras.map((e) => row(esc(e.name), money(e.price))))
    .concat(r.discount ? [row('İndirim', money(-r.discount))] : [])
    .concat(r.lateFee ? [row('Gecikme bedeli', money(r.lateFee))] : [])
    .concat(r.damageFee ? [row(`Hasar bedeli${r.damageNote ? `: ${esc(r.damageNote)}` : ''}`, money(r.damageFee))] : [])
    .concat([row('Toplam', money(m.total), 't'), row(paidOn(entries.filter((e) => e.rentalId === r.id)), money(m.paid)), row('Kalan', money(m.balance), 't')])
    .concat(deposit ? [row(`Depozito${m.depositHeld ? ' (alındı)' : ' (teslimde alınacak)'}`, money(deposit))] : [])
    .join('');
  return sheetHtml({
    title: sale ? 'Satış sözleşmesi' : 'Kiralama sözleşmesi', no: r.no, date: fullDay(r.createdAt), rows, note: r.note, tail: '', signature: r.signature, signedAt: r.signedAt,
    customer: `${esc(c.name)}<br>${esc(c.phone)}${measures ? `<br>${measures}` : ''}`,
    dates: `Teslim: ${fullDay(r.pickup)}${r.delivery === 'cargo' ? ' (kargo)' : ''}${sale ? '' : `<br>İade: ${fullDay(r.returnDue)}`}<br>Etkinlik: ${fullDay(r.eventDate)}`,
    terms: !sale, extraTerm: s.lateFeePerDay ? `<p>Gecikme bedeli: günlük ${money(s.lateFeePerDay)}</p>` : '',
  }, c, s);
}

export function jobContractHtml(j: Job, c: Customer, hall: Resource | undefined, m: JobMoney, entries: Entry[], s: Settings): string {
  const quote = j.stage === 'quote';
  const config = JOBS[j.panel];
  // Maliyet ve tedarikçi işletmenin iç bilgisidir; müşteriye giden belgeye yazılmaz.
  const rows = j.lines
    .map((l) => row(`${esc(l.name)}${l.perGuest ? ` (kişi başı ${money(l.price)} × ${j.guests} kişi)` : l.qty > 1 ? ` × ${l.qty}` : ''}`, money(lineTotal(j, l))))
    .concat(j.discount ? [row('İndirim', money(-j.discount))] : [])
    .concat([row('Toplam', money(m.total), 't')])
    .concat(quote ? [] : [row(paidOn(entries.filter((e) => e.jobId === j.id)), money(m.paid)), row('Kalan', money(m.total - m.paid), 't')])
    .join('');
  const clock = config.time ? `, saat ${j.time}` : j.panel === 'salon' ? `, ${SESSIONS[j.session].toLocaleLowerCase('tr')}` : '';
  const plan = j.plan.length ? `<h2>Ödeme planı</h2><table>${j.plan.map((p) => row(fullDay(p.date), money(p.amount))).join('')}</table>` : '';
  const facts = [
    `${dateLabelFor(j)}: ${fullDay(j.date)}${clock}`,
    isTravel(j) ? `Dönüş: ${fullDay(j.endDate)}` : '',
    hall ? esc(hall.name) : '',
    config.guests && j.guests ? `${j.guests} davetli` : '',
    j.deliverDue ? `Teslim: ${fullDay(j.deliverDue)}` : '',
    ...fieldsFor(j).filter((f) => f.key !== 'gallery' && f.key !== 'formula' && j.fields[f.key]).map((f) => `${f.label}: ${esc(j.fields[f.key]!)}`),
  ].filter(Boolean).join('<br>');
  return sheetHtml({
    title: `${esc(j.type)} ${quote ? 'teklifi' : 'sözleşmesi'}`, no: j.no, date: fullDay(j.createdAt), customer: `${esc(c.name)}<br>${esc(c.phone)}`, dates: facts,
    rows, tail: plan, terms: !quote, extraTerm: '', note: j.note, signature: j.signature, signedAt: j.signedAt,
  }, c, s);
}

const KIND: Record<Entry['kind'], string> = { income: 'Gelir', refund: 'Gelir iadesi', expense: 'Gider', deposit_in: 'Depozito alındı', deposit_out: 'Depozito iadesi' };
const METHOD: Record<Entry['method'], string> = { cash: 'Nakit', card: 'Kart', transfer: 'Havale', offset: 'Mahsup' };
/** Türkçe Excel noktalı virgül ve virgüllü ondalık bekler; BOM olmadan harfleri bozar. */
export function entriesCsv(entries: Entry[]): string {
  const cell = (v: string) => {
    // Baştaki = + - @ Excel'de formül çalıştırır.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows = [...entries].sort((a, b) => a.date.localeCompare(b.date)).map((e) =>
    [e.date, KIND[e.kind], cell(e.category), cell(e.note), METHOD[e.method], (e.amount / 100).toFixed(2).replace('.', ',')].join(';'));
  return `\uFEFF${['Tarih;Tür;Kategori;Açıklama;Yöntem;Tutar', ...rows].join('\r\n')}\r\n`;
}
