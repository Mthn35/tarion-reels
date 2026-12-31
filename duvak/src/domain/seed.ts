import { addDays, addMonths, monthOf } from './dates';
import { EMPTY_DATA, type Appointment, type Category, type Customer, type DayKey, type Entry, type Product, type Rental, type ShopData } from './types';

const TL = 100;

/** Uygulamayı denemek için uydurma kayıtlar. Tarihler `now` gününe göre kurulur, numaralar aranamaz. */
export function demoData(now: DayKey): ShopData {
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
    products, customers, rentals, entries,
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
    settings: { ...EMPTY_DATA.settings, shopName: 'Örnek Moda Evi', phone: '0500 000 00 00', address: 'Örnek Cad. 1', onboarded: true },
  };
}
