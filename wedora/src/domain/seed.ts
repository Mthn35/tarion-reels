import { addDays, addMonths, monthOf, weekdayOf } from './dates';
import { buildPlan, jobTotal } from './jobs';
import { PANEL, tasksFor, termsFor, TRAVEL } from './panels';
import { EMPTY_DATA, type Appointment, type Category, type Customer, type DayKey, type Entry, type Job, type JobPanel, type PanelKey, type Product, type Rental, type Resource, type Service, type ShopData, type Staff } from './types';

const TL = 100;

/** Uygulamayı denemek için uydurma kayıtlar. Tarihler `now` gününe göre kurulur, numaralar aranamaz. */
export const demoData = (now: DayKey, panel: PanelKey): ShopData => (panel === 'gelinlik' ? dressDemo(now) : jobDemo(now, panel));

function dressDemo(now: DayKey): ShopData {
  const d = (n: number) => addDays(now, n);
  const product = (id: string, name: string, category: Category, size: string, color: string, rent: number, cost: number, more: Partial<Product> = {}): Product => ({
    id, code: id.toUpperCase(), name, category, size, color, rentPrice: rent * TL, salePrice: Math.round(cost * 1.8) * TL, cost: cost * TL,
    quantity: 1, prepDays: null, careDays: null, note: '', retired: false, createdAt: d(-240), ...more,
  });
  const products: Product[] = [
    product('gl-01', 'Helen dantel', 'gelinlik', '38', 'Kırık beyaz', 24000, 58000, { prepDays: 3, careDays: 4 }),
    product('gl-02', 'Saten balık', 'gelinlik', '36', 'Beyaz', 21000, 46000, { prepDays: 3, careDays: 4 }),
    product('gl-03', 'Prenses tül', 'gelinlik', '40', 'Kırık beyaz', 27500, 72000, { prepDays: 3, careDays: 4 }),
    product('ab-11', 'Zümrüt drape', 'abiye', '38', 'Zümrüt', 4500, 9800),
    product('ab-12', 'Gece mavisi pelerin', 'abiye', '40', 'Lacivert', 5200, 11500),
    product('ab-13', 'Bordo kadife', 'abiye', '38', 'Bordo', 4200, 8700),
    product('ab-14', 'Pudra payet', 'abiye', '42', 'Pudra', 4800, 10400),
    product('ns-21', 'Şampanya işleme', 'nisanlik', '36', 'Altın', 7800, 16500),
    product('kn-31', 'Bindallı kaftan', 'kina', 'Standart', 'Kırmızı', 3500, 7200, { quantity: 2 }),
    product('dm-41', 'Siyah smokin', 'damatlik', '50', 'Siyah', 5600, 13000, { quantity: 2 }),
    product('ak-51', 'Uzun duvak', 'aksesuar', 'Standart', 'Kırık beyaz', 1200, 1900, { quantity: 4, prepDays: 0, careDays: 1 }),
  ];
  const customer = (id: string, name: string, tail: string, measures: Customer['measures'] = {}, note = ''): Customer => ({
    id, name, phone: `0500 000 00 ${tail}`, instagram: '', note, measures, createdAt: d(-60),
  });
  const customers = [
    customer('c1', 'Zeynep Arslan', '01', { boy: '168', gogus: '90', bel: '70', basen: '98', topuk: '7' }, 'Kol dantelinin sökülmesini istiyor.'),
    customer('c2', 'Merve Çetin', '02', { boy: '172', gogus: '88', bel: '66' }),
    customer('c3', 'Esra Yıldız', '03', { boy: '165', gogus: '92', bel: '74', basen: '101' }),
    customer('c4', 'Selin Doğan', '04'),
    customer('c5', 'Ayşe Koç', '05'),
    customer('c6', 'Burak Şahin', '06', { boy: '182', gogus: '104' }),
  ];
  let no = 1040;
  const rentals: Rental[] = [];
  const entries: Entry[] = [];
  const entry = (e: Omit<Entry, 'id' | 'note'> & { note?: string }) => entries.push({ note: '', ...e, id: `e${entries.length + 1}` });
  const rental = (id: string, customerId: string, items: string[], from: number, to: number, status: Rental['status'], more: Partial<Rental> = {}, paid = 0.4) => {
    const lines = items.map((productId) => ({ productId, qty: 1, price: products.find((p) => p.id === productId)!.rentPrice }));
    const total = lines.reduce((n, l) => n + l.price, 0);
    const r: Rental = {
      id, no: ++no, kind: 'rental', customerId, status, eventDate: d(from + 1), pickup: d(from), returnDue: d(to), delivery: 'store', lines, extras: [],
      discount: 0, deposit: 5000 * TL, lateFee: 0, damageFee: 0, damageNote: '', note: '', createdAt: d(from - 25), ...more,
    };
    rentals.push(r);
    const taken = Math.round((total * paid) / 10000) * 10000;
    if (taken) entry({ date: r.createdAt, kind: 'income', amount: taken, method: 'transfer', category: 'Kiralama', rentalId: id, note: 'Kapora' });
    if (status === 'out' || status === 'returned') {
      if (total > taken) entry({ date: r.pickup, kind: 'income', amount: total - taken, method: 'card', category: 'Kiralama', rentalId: id });
      entry({ date: r.pickup, kind: 'deposit_in', amount: r.deposit, method: 'cash', category: 'Depozito', rentalId: id });
    }
    if (status === 'returned') entry({ date: r.returnedOn ?? r.returnDue, kind: 'deposit_out', amount: r.deposit, method: 'cash', category: 'Depozito', rentalId: id });
  };
  rental('r1', 'c1', ['gl-01', 'ak-51'], 2, 5, 'preparing', { note: 'Kol danteli sökülecek.' });
  rental('r2', 'c2', ['ab-11'], 0, 3, 'preparing');
  rental('r3', 'c3', ['ab-12'], -4, -1, 'out');
  rental('r4', 'c4', ['kn-31'], -2, 0, 'out');
  rental('r5', 'c5', ['ns-21'], 4, 6, 'reserved', { delivery: 'cargo' });
  rental('r6', 'c6', ['dm-41'], 2, 5, 'reserved');
  rental('r7', 'c2', ['gl-02'], 9, 12, 'reserved');
  rental('r8', 'c3', ['ab-14'], -7, -4, 'returned', { returnedOn: d(-4), careDone: d(-2) });
  rental('r9', 'c5', ['ab-13'], -3, -1, 'returned', { returnedOn: d(-1) });
  // Rapor ve ürün kârı boş görünmesin diye geçmiş kiralamalar.
  const past: [string, string, number][] = [
    ['gl-01', 'c5', -38], ['ab-11', 'c4', -45], ['gl-03', 'c3', -66], ['ab-12', 'c1', -72], ['gl-02', 'c4', -95], ['dm-41', 'c6', -95],
    ['ns-21', 'c2', -102], ['gl-01', 'c3', -124], ['ab-14', 'c5', -128], ['ab-11', 'c1', -140], ['gl-03', 'c4', -152], ['ab-13', 'c2', -160],
  ];
  past.forEach(([p, c, at], i) => rental(`p${i}`, c, [p], at, at + 3, 'returned', { returnedOn: d(at + 3), createdAt: d(at - 12) }, 0.5));

  for (let i = 0; i < 6; i++) {
    const day = addDays(`${addMonths(monthOf(now), -i)}-01`, 1);
    if (day > now) continue;
    entry({ date: day, kind: 'expense', amount: 9000 * TL, method: 'transfer', category: 'Dükkân kirası' });
    entry({ date: day, kind: 'expense', amount: (1400 + i * 150) * TL, method: 'card', category: 'Kuru temizleme' });
  }
  const appointment = (id: string, type: Appointment['type'], title: string, on: number, time: string, minutes: number, more: Partial<Appointment> = {}): Appointment => ({
    id, type, title, date: d(on), time, minutes, price: 0, note: '', done: false, ...more,
  });
  return {
    ...EMPTY_DATA, products, customers, rentals, entries,
    maintenance: [{ id: 'm1', productId: 'gl-03', from: d(-1), to: d(3), qty: 1, reason: 'Etek tülü değişiyor' }],
    appointments: [
      appointment('a1', 'fitting', 'Son prova', 0, '11:00', 45, { customerId: 'c1', staffId: 's1', rentalId: 'r1' }),
      appointment('a2', 'alteration', 'Kol danteli sökümü', 0, '14:30', 60, { customerId: 'c1', staffId: 's2', rentalId: 'r1' }),
      appointment('a3', 'service', 'Gelin saçı', 3, '09:30', 90, { customerId: 'c1', staffId: 's3', rentalId: 'r1', price: 3500 * TL }),
      appointment('a4', 'service', 'Gelin makyajı', 3, '11:00', 75, { customerId: 'c1', staffId: 's3', rentalId: 'r1', price: 3000 * TL }),
      appointment('a5', 'fitting', 'İlk prova', 1, '13:00', 45, { customerId: 'c2', staffId: 's1', rentalId: 'r7' }),
      appointment('a6', 'visit', 'Gelinlik seçimi', 1, '16:00', 60, { customerId: 'c4', staffId: 's1' }),
    ],
    staff: [
      { id: 's1', name: 'Derya', role: 'Satış', commission: 0 },
      { id: 's2', name: 'Hatice', role: 'Terzi', commission: 0 },
      { id: 's3', name: 'Elif', role: 'Kuaför', commission: 40 },
    ],
    settings: { ...EMPTY_DATA.settings, panel: 'gelinlik', shopName: 'Örnek Moda Evi', phone: '0500 000 00 00', address: 'Örnek Cad. 1', onboarded: true },
  };
}

const SHOP: Record<JobPanel, string> = { salon: 'Örnek Davet Salonları', foto: 'Örnek Stüdyo', organizasyon: 'Örnek Organizasyon', kuafor: 'Örnek Güzellik Salonu', balayi: 'Örnek Balayı ve Çeyiz' };

function jobDemo(now: DayKey, panel: JobPanel): ShopData {
  const d = (n: number) => addDays(now, n);
  /** n hafta sonraki cumartesi; düğünler hafta sonuna denk gelsin. */
  const saturday = (n: number) => d(((5 - weekdayOf(now) + 7) % 7) + n * 7);
  const names = ['Zeynep Arslan', 'Merve Çetin', 'Esra Yıldız', 'Selin Doğan', 'Ayşe Koç', 'Burak Şahin'];
  const customers: Customer[] = names.map((name, i) => ({ id: `c${i + 1}`, name, phone: `0500 000 00 0${i + 1}`, instagram: '', note: '', measures: {}, createdAt: d(-60) }));
  const jobs: Job[] = [];
  const entries: Entry[] = [];
  const staff = (...rows: [string, string, number][]): Staff[] => rows.map(([name, role, commission], i) => ({ id: `s${i + 1}`, name, role, commission }));
  const service = (name: string, price: number, more: Partial<Service> = {}): Service => ({ id: `v-${name}`, panel, name, price: price * TL, cost: 0, minutes: 0, perGuest: false, ...more });
  let services: Service[] = [];
  let resources: Resource[] = [];
  let team: Staff[] = [];

  const entry = (e: Omit<Entry, 'id' | 'note'> & { note?: string }) => entries.push({ note: '', ...e, id: `e${entries.length + 1}` });
  /** paid: toplamın ödenen payı; plan: kalan için taksit sayısı. */
  const job = (customer: number, type: string, stage: string, date: DayKey, items: (string | [string, number])[], more: Partial<Job> & { paid?: number; installments?: number; created?: number } = {}) => {
    const { paid = 0.3, installments = 0, created = -20, ...rest } = more;
    const id = `j${jobs.length + 1}`;
    const j: Job = {
      id, no: 1041 + jobs.length, panel, type, customerId: `c${customer}`, stage, date, endDate: date, time: '10:00', minutes: 60, session: 'evening', staffIds: [], guests: 0,
      lines: items.map((x, i) => {
        const [name, qty] = typeof x === 'string' ? [x, 1] : x;
        const v = services.find((y) => y.name === name)!;
        return { id: `${id}l${i}`, name, qty, price: v.price, cost: v.cost, supplier: '', perGuest: v.perGuest };
      }),
      equipment: [], tasks: tasksFor(panel, type).map(([before, text], i) => ({ id: `${id}t${i}`, text, before, done: addDays(date, -before) < now })), plan: [], fields: {}, discount: 0, note: '', createdAt: d(created), ...rest,
    };
    const total = jobTotal(j);
    const taken = stage === 'quote' || stage === 'option' ? 0 : Math.round((total * paid) / 10000) * 10000;
    if (taken) entry({ date: maxPast(j.createdAt), kind: 'income', amount: taken, method: 'transfer', category: PANEL[panel].income, jobId: id, note: paid < 1 ? 'Kapora' : '' });
    if (installments) j.plan = [{ id: `${id}p0`, date: j.createdAt, amount: taken }, ...buildPlan(total - taken, installments, j.createdAt, date).map((p, i) => ({ ...p, id: `${id}p${i + 1}` }))].filter((p) => p.amount > 0);
    jobs.push(j);
    return j;
  };
  const maxPast = (day: DayKey) => (day > now ? now : day);
  const past = (type: string, item: string, days: number[], more: Parameters<typeof job>[5] = {}) => days.forEach((n, i) => job((i % 6) + 1, type, 'done', d(-n), [item], { created: -n - 10, paid: 1, ...more }));

  if (panel === 'salon') {
    services = [service('Yemekli menü', 950, { perGuest: true }), service('Kokteyl menü', 620, { perGuest: true }), service('Salon kirası', 60000), service('Pasta', 9500), service('Ses ve ışık', 18000), service('Canlı müzik', 32000)];
    resources = [{ id: 'h1', panel, name: 'Kristal Salon', capacity: 450, note: '' }, { id: 'h2', panel, name: 'Bahçe', capacity: 250, note: '' }];
    team = staff(['Kemal', 'Salon şefi', 0], ['Nur', 'Satış', 0]);
    job(1, 'Düğün', 'confirmed', saturday(0), ['Yemekli menü', 'Ses ve ışık', 'Pasta'], { resourceId: 'h1', guests: 380, installments: 3, paid: 0.25, created: -95, fields: { couple: 'Zeynep ve Ali' } });
    job(2, 'Nişan', 'confirmed', saturday(0), ['Kokteyl menü'], { resourceId: 'h2', guests: 160, session: 'day', paid: 0.5, created: -40, fields: { couple: 'Merve ve Can' } });
    job(3, 'Kına', 'confirmed', now, ['Kokteyl menü', 'Ses ve ışık'], { resourceId: 'h2', guests: 120, paid: 0.6, created: -50 });
    job(4, 'Düğün', 'option', saturday(2), ['Yemekli menü'], { resourceId: 'h1', guests: 300, optionUntil: d(1), created: -4, fields: { couple: 'Selin ve Mert' } });
    job(5, 'Düğün', 'option', saturday(3), ['Yemekli menü'], { resourceId: 'h2', guests: 220, optionUntil: d(6), created: -2 });
    job(6, 'Kurumsal', 'quote', d(12), ['Kokteyl menü', 'Salon kirası'], { resourceId: 'h1', guests: 200, session: 'day', created: -3 });
    job(4, 'Düğün', 'confirmed', saturday(5), ['Yemekli menü', 'Canlı müzik'], { resourceId: 'h1', guests: 420, installments: 4, created: -70 });
    past('Düğün', 'Yemekli menü', [19, 47, 82, 110, 138], { resourceId: 'h1', guests: 300 });
  } else if (panel === 'foto') {
    services = [service('Düğün hikâyesi', 38000, { minutes: 480 }), service('Dış çekim', 16000, { minutes: 180 }), service('Video klip', 22000, { minutes: 240 }), service('Drone çekimi', 6000, { minutes: 60 }), service('Panoramik albüm', 9000, { cost: 3200 * TL }), service('Aile albümü', 4500, { cost: 1500 * TL })];
    team = staff(['Emre', 'Fotoğraf', 20], ['Deniz', 'Video', 20], ['Aslı', 'Kurgu', 0]);
    job(1, 'Dış çekim', 'booked', now, ['Dış çekim', 'Panoramik albüm'], { time: '15:00', minutes: 180, staffIds: ['s1'], fields: { place: 'Sahil yolu' }, deliverDue: d(30), created: -30 });
    job(2, 'Düğün hikâyesi', 'booked', saturday(0), ['Düğün hikâyesi', 'Video klip', 'Drone çekimi'], { time: '10:00', minutes: 480, staffIds: ['s1', 's2'], fields: { place: 'Kristal Salon' }, installments: 2, deliverDue: addDays(saturday(0), 45), created: -60 });
    job(3, 'Düğün hikâyesi', 'edit', d(-32), ['Düğün hikâyesi', 'Panoramik albüm'], { minutes: 480, staffIds: ['s1', 's2'], deliverDue: d(-2), paid: 0.7, created: -90 });
    job(4, 'Save the date', 'selection', d(-9), ['Dış çekim'], { minutes: 180, staffIds: ['s1'], deliverDue: d(12), paid: 0.5, created: -25 });
    job(5, 'Nişan', 'ready', d(-24), ['Dış çekim', 'Aile albümü'], { minutes: 180, staffIds: ['s2'], deliverDue: d(2), paid: 0.6, created: -45 });
    job(6, 'Klip', 'quote', saturday(3), ['Video klip'], { minutes: 240, created: -2 });
    past('Düğün hikâyesi', 'Düğün hikâyesi', [18, 55, 74, 101, 133], { minutes: 480, staffIds: ['s1', 's2'] });
  } else if (panel === 'organizasyon') {
    services = [service('Nikâh masası', 14000, { cost: 5000 * TL }), service('Çiçek süsleme', 26000, { cost: 14500 * TL }), service('Işık ve ses', 18000, { cost: 8000 * TL }), service('Karşılama masası', 7500, { cost: 2400 * TL }), service('Masa süsleme', 450, { cost: 180 * TL }), service('Evlilik teklifi seti', 19000, { cost: 6500 * TL })];
    resources = [['Altın şamdan', 60], ['Tiffany sandalye', 250], ['Yuvarlak masa', 30], ['Çiçek arkı', 2]].map(([name, capacity], i) => ({ id: `q${i + 1}`, panel, name: String(name), capacity: Number(capacity), note: '' }));
    team = staff(['Gizem', 'Tasarım', 0], ['Hakan', 'Kurulum', 0], ['Cem', 'Kurulum', 0]);
    job(1, 'Düğün', 'planning', saturday(1), ['Nikâh masası', 'Çiçek süsleme', 'Işık ve ses', ['Masa süsleme', 25]], { endDate: addDays(saturday(1), 1), guests: 250, staffIds: ['s1', 's2'], installments: 3, equipment: [{ resourceId: 'q1', qty: 40 }, { resourceId: 'q2', qty: 200 }, { resourceId: 'q4', qty: 1 }], fields: { place: 'Kır bahçesi', theme: 'Beyaz ve yeşil' }, created: -80 });
    job(2, 'Evlilik teklifi', 'planning', d(2), ['Evlilik teklifi seti'], { time: '18:00', staffIds: ['s1'], fields: { place: 'Sahil', theme: 'Kırmızı gül' }, paid: 0.5, created: -12 });
    job(3, 'Kına', 'setup', now, ['Karşılama masası', 'Çiçek süsleme'], { endDate: d(1), guests: 90, staffIds: ['s2', 's3'], equipment: [{ resourceId: 'q1', qty: 30 }], fields: { place: 'Ev bahçesi', theme: 'Bordo ve altın' }, paid: 0.6, created: -28 });
    job(4, 'Açılış', 'quote', d(16), ['Işık ve ses', 'Karşılama masası'], { created: -3 });
    past('Düğün', 'Çiçek süsleme', [23, 51, 88, 115, 142], { staffIds: ['s1'] });
    jobs.filter((j) => j.stage === 'done').forEach((j) => entry({ date: j.date, kind: 'expense', amount: 14500 * TL, method: 'transfer', category: 'Tedarikçi', jobId: j.id, note: 'Çiçekçi' }));
  } else if (panel === 'kuafor') {
    services = [service('Gelin saçı', 4500, { minutes: 90 }), service('Gelin makyajı', 4000, { minutes: 75 }), service('Topuz', 1200, { minutes: 60 }), service('Makyaj', 1100, { minutes: 45 }), service('Fön', 350, { minutes: 30 }), service('Kesim', 500, { minutes: 45 }), service('Boya', 1900, { minutes: 120 }), service('Manikür', 400, { minutes: 45 })];
    team = staff(['Elif', 'Saç', 35], ['Derya', 'Makyaj', 35], ['Seda', 'Manikür', 25]);
    const visit = (c: number, type: string, on: number, time: string, staffId: string, item: string, stage = 'booked', paid = 0) =>
      job(c, type, stage, d(on), [item], { time, minutes: services.find((x) => x.name === item)!.minutes, staffIds: [staffId], paid, created: Math.min(on, 0) - 6 });
    visit(1, 'Gelin', 0, '09:00', 's1', 'Gelin saçı', 'done', 1);
    visit(1, 'Gelin', 0, '10:45', 's2', 'Gelin makyajı', 'booked', 0.5);
    visit(2, 'Günlük', 0, '11:00', 's1', 'Boya');
    visit(3, 'Davetli', 0, '13:30', 's1', 'Topuz');
    visit(4, 'Davetli', 0, '13:00', 's2', 'Makyaj');
    visit(5, 'Günlük', 0, '14:00', 's3', 'Manikür');
    visit(5, 'Günlük', 0, '16:00', 's1', 'Fön');
    visit(6, 'Günlük', 1, '10:00', 's1', 'Kesim');
    visit(4, 'Prova', 2, '12:00', 's2', 'Gelin makyajı', 'booked', 0.3);
    [3, 6, 11, 17, 24, 33, 41, 58, 69, 84, 97, 120, 141].forEach((n, i) => visit((i % 6) + 1, 'Günlük', -n, '11:00', `s${(i % 2) + 1}`, services[i % 7]!.name, 'done', 1));
  } else {
    services = [service('Yurt içi balayı', 34000, { cost: 28500 * TL }), service('Yurt dışı balayı', 92000, { cost: 79000 * TL }), service('Davetiye', 28, { cost: 15 * TL }), service('Nikâh şekeri', 45, { cost: 26 * TL }), service('Çeyiz seti', 24500, { cost: 17000 * TL }), service('Alyans', 31000, { cost: 25500 * TL })];
    team = staff(['Pelin', 'Satış', 3]);
    job(1, TRAVEL, 'booked', d(5), ['Yurt dışı balayı'], { endDate: d(12), fields: { place: 'Bali', hotel: 'Deniz manzaralı villa' }, passportUntil: d(120), staffIds: ['s1'], installments: 3, paid: 0.4, created: -75 });
    job(2, TRAVEL, 'ready', d(-2), ['Yurt içi balayı'], { endDate: d(3), fields: { place: 'Kapadokya', hotel: 'Mağara otel' }, staffIds: ['s1'], paid: 1, created: -30 });
    job(3, 'Davetiye', 'booked', d(1), [['Davetiye', 300]], { paid: 0.5, created: -9 });
    job(4, 'Nikâh şekeri', 'ready', d(-1), [['Nikâh şekeri', 250]], { paid: 0.5, created: -14 });
    job(5, 'Çeyiz', 'booked', d(18), ['Çeyiz seti'], { installments: 3, created: -8 });
    job(6, TRAVEL, 'quote', d(55), ['Yurt dışı balayı'], { endDate: d(62), fields: { place: 'Maldivler' }, created: -1 });
    past(TRAVEL, 'Yurt içi balayı', [26, 63, 92, 128], { staffIds: ['s1'] });
    jobs.filter((j) => j.stage === 'done').forEach((j) => entry({ date: j.createdAt, kind: 'expense', amount: 28500 * TL, method: 'transfer', category: 'Tedarikçi', jobId: j.id, note: 'Otel ve ulaşım' }));
  }
  for (let i = 0; i < 6; i++) {
    const day = addDays(`${addMonths(monthOf(now), -i)}-01`, 1);
    if (day <= now) entry({ date: day, kind: 'expense', amount: (panel === 'salon' ? 48000 : 9000) * TL, method: 'transfer', category: 'Dükkân kirası' });
  }
  return {
    ...EMPTY_DATA, customers, jobs, entries, services, resources, staff: team,
    settings: { ...EMPTY_DATA.settings, panel, terms: termsFor(panel), shopName: SHOP[panel], phone: '0500 000 00 00', address: 'Örnek Cad. 1', onboarded: true },
  };
}
