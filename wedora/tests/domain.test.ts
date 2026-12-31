import { describe, expect, it } from 'vitest';
import { agendaFor, agendaSummary, staffClashes } from '../src/domain/agenda';
import { alternatives, buildIndex, check, dayInfo, nextFreePickup, utilisation, type Request } from '../src/domain/availability';
import { exportBackup, parseBackup } from '../src/domain/backup';
import { addDays, addMonths, diffDays, isDay, longDay, monthGrid, weekdayOf } from '../src/domain/dates';
import { codeFromScan, contractHtml, entriesCsv, qrModules, qrText, safePath } from '../src/domain/documents';
import { cashByMethod, monthReport, productStats, rentalMoney, rentalTotal, settleReturn } from '../src/domain/finance';
import { rentalMessages, whatsappNumber, whatsappUrl } from '../src/domain/messages';
import { money, parseMoney } from '../src/domain/money';
import { demoData } from '../src/domain/seed';
import { EMPTY_DATA, type Entry, type Product, type Rental, type ShopData } from '../src/domain/types';

const NOW = '2027-01-10';
const settings = { ...EMPTY_DATA.settings, prepDays: 1, careDays: 2, cargoDays: 2 };
const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1', code: 'P1', name: 'Elbise', category: 'abiye', size: '38', color: 'Siyah', rentPrice: 400000, salePrice: 900000, cost: 1000000,
  quantity: 1, prepDays: null, careDays: null, note: '', retired: false, createdAt: '2026-01-01', ...over,
});
const rental = (over: Partial<Rental> = {}): Rental => ({
  id: 'r1', no: 1001, kind: 'rental', customerId: 'c1', status: 'reserved', eventDate: '2027-01-21', pickup: '2027-01-20', returnDue: '2027-01-22',
  delivery: 'store', lines: [{ productId: 'p1', qty: 1, price: 400000 }], extras: [], discount: 0, deposit: 100000, lateFee: 0, damageFee: 0,
  damageNote: '', note: '', createdAt: '2027-01-05', ...over,
});
const data = (over: Partial<ShopData> = {}): ShopData => ({ ...EMPTY_DATA, settings, products: [product()], rentals: [rental()], ...over });
const index = (d: ShopData, now = NOW) => buildIndex(d, now);
const ask = (pickup: string, returnDue: string, over: Partial<Request> = {}): Request => ({ kind: 'rental', pickup, returnDue, delivery: 'store', ...over });
const level = (d: ShopData, r: Request, p = product(), qty = 1) => check(p, qty, r, index(d), settings, NOW).level;

describe('tarih', () => {
  it('ay, yıl ve artık yıl sınırlarını geçer', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2026-12-30', '2027-01-02')).toBe(3);
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
  it('haftayı pazartesiden başlatır', () => {
    expect(weekdayOf('2027-01-04')).toBe(0);
    expect(longDay('2026-12-27')).toBe('27 Aralık Pazar');
    const grid = monthGrid('2027-01');
    expect(grid[0]).toBe('2026-12-28');
    expect(grid.length % 7).toBe(0);
    expect(grid).toContain('2027-01-31');
  });
  it('olmayan günü reddeder', () => {
    expect(isDay('2027-02-30')).toBe(false);
    expect(isDay('2027-02-28')).toBe(true);
  });
});

describe('para', () => {
  it('Türkçe biçimde yazar ve geri okur', () => {
    expect(money(1250000)).toBe('12.500 ₺');
    expect(money(123456789)).toBe('1.234.567,89 ₺');
    expect(money(-5)).toBe('−0,05 ₺');
    expect(parseMoney('12.500')).toBe(1250000);
    expect(parseMoney('12500,5')).toBe(1250050);
    expect(parseMoney('')).toBe(0);
  });
  it('belirsiz girişi tahmin etmez', () => {
    for (const t of ['12.50', 'abc', '-5', '1,2,3']) expect(parseMoney(t)).toBeNull();
  });
});

describe('müsaitlik', () => {
  it('hazırlık, kira ve bakım günlerini sırayla işaretler', () => {
    const i = index(data());
    const at = (d: string) => dayInfo(product(), d, i).status;
    expect(['18', '19', '20', '22', '23', '24', '25'].map((d) => at(`2027-01-${d}`))).toEqual(['free', 'prep', 'rented', 'rented', 'care', 'care', 'free']);
  });
  it('kira günleri üst üste gelirse reddeder', () => {
    expect(level(data(), ask('2027-01-22', '2027-01-24'))).toBe('hard');
    expect(level(data(), ask('2027-01-10', '2027-01-30'))).toBe('hard');
  });
  it('yalnızca hazırlık ve bakım payı çakışırsa uyarır', () => {
    expect(level(data(), ask('2027-01-24', '2027-01-26'))).toBe('soft');
    expect(level(data(), ask('2027-01-16', '2027-01-18'))).toBe('soft');
  });
  it('paylar da sığıyorsa kabul eder', () => {
    expect(level(data(), ask('2027-01-26', '2027-01-28'))).toBe('ok');
    expect(level(data(), ask('2027-01-14', '2027-01-16'))).toBe('ok');
  });
  it('kargo süresini iki uca da ekler', () => {
    expect(level(data(), ask('2027-01-26', '2027-01-28', { delivery: 'cargo' }))).toBe('soft');
    expect(level(data(), ask('2027-01-24', '2027-01-26', { delivery: 'cargo' }))).toBe('hard');
  });
  it('birden çok adedi sayar', () => {
    const two = product({ quantity: 2 });
    const d = data({ products: [two] });
    expect(level(d, ask('2027-01-20', '2027-01-22'), two)).toBe('ok');
    expect(level(d, ask('2027-01-20', '2027-01-22'), two, 2)).toBe('hard');
    expect(dayInfo(two, '2027-01-21', index(d))).toMatchObject({ status: 'free', free: 1 });
  });
  it('ardışık iki kiralamayı aynı anda sanmaz', () => {
    const two = product({ quantity: 2 });
    const d = data({ products: [two], rentals: [rental({ id: 'a', pickup: '2027-01-12', returnDue: '2027-01-13' }), rental({ id: 'b', pickup: '2027-01-24', returnDue: '2027-01-25' })] });
    expect(level(d, ask('2027-01-12', '2027-01-25'), two)).toBe('ok');
  });
  it('geciken ürünü geri gelene kadar kirada tutar', () => {
    const late = rental({ status: 'out', pickup: '2027-01-02', returnDue: '2027-01-04' });
    expect(dayInfo(product(), NOW, index(data({ rentals: [late] }))).status).toBe('rented');
  });
  it('erken iade ve biten bakım ürünü hemen boşaltır', () => {
    const back = rental({ status: 'returned', returnedOn: '2027-01-21', careDone: '2027-01-22' });
    const i = index(data({ rentals: [back] }));
    expect(dayInfo(product(), '2027-01-20', i).status).toBe('rented');
    expect(dayInfo(product(), '2027-01-21', i).status).toBe('care');
    expect(dayInfo(product(), '2027-01-22', i).status).toBe('free');
  });
  it('iade günü bakıma geçer; bakım aynı gün biterse ürün o gün müsaittir', () => {
    const back = rental({ status: 'returned', returnedOn: '2027-01-22' });
    const at = (r: Rental, d: string) => dayInfo(product(), d, index(data({ rentals: [r] }))).status;
    expect(['21', '22', '23', '24', '25'].map((d) => at(back, `2027-01-${d}`))).toEqual(['rented', 'care', 'care', 'care', 'free']);
    expect(at({ ...back, careDone: '2027-01-22' }, '2027-01-22')).toBe('free');
    const instant = product({ careDays: 0 });
    expect(dayInfo(instant, '2027-01-22', index(data({ products: [instant], rentals: [back] }))).status).toBe('free');
  });
  it('iptal edilen yer tutmaz, satılan ürün geri gelmez', () => {
    expect(level(data({ rentals: [rental({ status: 'cancelled' })] }), ask('2027-01-20', '2027-01-22'))).toBe('ok');
    expect(level(data({ rentals: [rental({ kind: 'sale' })] }), ask('2027-06-20', '2027-06-22'))).toBe('hard');
  });
  it('rezervasyonu olan ürünün satışını engeller', () => {
    expect(level(data(), ask(NOW, NOW, { kind: 'sale' }))).toBe('hard');
  });
  it('düzenlenen kiralama kendisiyle çakışmaz', () => {
    const d = data();
    expect(check(product(), 1, ask('2027-01-21', '2027-01-23'), index(d), settings, NOW, 'r1').level).toBe('ok');
  });
  it('elle girilen bakım kesin engeldir', () => {
    const d = data({ rentals: [], maintenance: [{ id: 'm', productId: 'p1', from: '2027-01-20', to: '2027-01-21', qty: 1, reason: '' }] });
    expect(level(d, ask('2027-01-20', '2027-01-20'))).toBe('hard');
  });
  it('ilk boş tarihi bulur ve o tarih gerçekten boştur', () => {
    const d = data();
    const req = ask('2027-01-20', '2027-01-22');
    const next = nextFreePickup(product(), 1, req, index(d), settings, NOW)!;
    expect(next).toBe('2027-01-26');
    expect(level(d, ask(next, addDays(next, 2)))).toBe('ok');
  });
  it('alternatifte aynı bedeni öne alır, dolu ve başka kategoridekini önermez', () => {
    const others = [product({ id: 'x40', size: '40' }), product({ id: 'x38' }), product({ id: 'g', category: 'gelinlik' }), product({ id: 'busy' }), product({ id: 'old', retired: true })];
    const d = data({ products: [product(), ...others], rentals: [rental(), rental({ id: 'r2', lines: [{ productId: 'busy', qty: 1, price: 0 }] })] });
    expect(alternatives(product(), 1, ask('2027-01-20', '2027-01-22'), d.products, index(d), settings, NOW).map((p) => p.id)).toEqual(['x38', 'x40']);
  });
  it('doluluk oranını hesaplar', () => {
    expect(utilisation(product(), index(data()), '2027-01-18', '2027-01-23')).toBeCloseTo(0.5);
  });
});

describe('hesap', () => {
  const entry = (over: Partial<Entry>): Entry => ({ id: 'e', date: NOW, kind: 'income', amount: 0, method: 'cash', category: 'Kiralama', note: '', rentalId: 'r1', ...over });
  it('ek hizmet, indirim ve cezayla toplamı bulur', () => {
    expect(rentalTotal(rental({ extras: [{ name: 'Taç', price: 50000 }], discount: 100000, lateFee: 30000 }))).toBe(380000);
    expect(rentalTotal(rental({ discount: 99999999, damageFee: 5000 }))).toBe(5000);
  });
  it('depozitoyu ödeme saymaz', () => {
    const m = rentalMoney(rental(), [entry({ amount: 150000 }), entry({ kind: 'deposit_in', amount: 100000 })]);
    expect(m).toEqual({ total: 400000, paid: 150000, balance: 250000, depositHeld: 100000 });
  });
  it('iadede borcu depozitodan keser, kalanını geri verir', () => {
    const e = [entry({ amount: 400000 }), entry({ kind: 'deposit_in', amount: 100000 })];
    const input = { lateFee: 0, damageFee: 30000, useDeposit: true, refundDeposit: true };
    expect(settleReturn(rental(), e, input)).toEqual({ offset: 30000, refund: 70000, balance: 0 });
    expect(settleReturn(rental(), e, { ...input, damageFee: 250000 })).toEqual({ offset: 100000, refund: 0, balance: 150000 });
    expect(settleReturn(rental(), e, { ...input, useDeposit: false })).toEqual({ offset: 0, refund: 100000, balance: 30000 });
  });
  it('mahsup kasayı değiştirmez ama gelire yazılır', () => {
    const e = [entry({ kind: 'deposit_in', amount: 100000 }), entry({ kind: 'deposit_out', amount: 30000, method: 'offset' }), entry({ amount: 30000, method: 'offset' }), entry({ kind: 'deposit_out', amount: 70000 })];
    expect(cashByMethod(e).cash).toBe(30000);
    expect(monthReport(e, '2027-01')).toMatchObject({ income: 30000, expense: 0, net: 30000 });
  });
  it('ürünün kendini kaç kiralamada çıkaracağını söyler', () => {
    expect(productStats(product(), [rental()])).toMatchObject({ rentals: 1, revenue: 400000, profit: -600000, rentalsToBreakEven: 2 });
    expect(productStats(product({ cost: 0 }), [rental()]).profit).toBeNull();
  });
});

describe('günlük iş listesi', () => {
  it('geciken iadeyi ve kaçırılmış teslimi bugüne taşır', () => {
    const d = data({ rentals: [rental({ id: 'late', status: 'out', returnDue: '2027-01-08' }), rental({ id: 'missed', pickup: '2027-01-09' }), rental({ id: 'cargo', pickup: '2027-01-12', delivery: 'cargo' })] });
    const a = agendaFor(d, NOW, NOW);
    expect(a.overdue.map((r) => r.id)).toEqual(['late']);
    expect(a.pickups.map((r) => r.id)).toEqual(['missed', 'cargo']);
    expect(agendaSummary(a)).toBe('1 geciken, 2 teslim');
    expect(agendaSummary(agendaFor(data({ rentals: [] }), NOW, NOW))).toBeNull();
  });
  it('personelin üst üste binen randevusunu bulur, arka arkaya olanı bulmaz', () => {
    const a = { id: 'a', type: 'service' as const, title: '', date: NOW, time: '10:00', minutes: 60, staffId: 's', price: 0, note: '', done: false };
    expect(staffClashes([a], { date: NOW, time: '10:30', minutes: 30, staffId: 's' })).toHaveLength(1);
    expect(staffClashes([a], { date: NOW, time: '11:00', minutes: 30, staffId: 's' })).toHaveLength(0);
    expect(staffClashes([a], { ...a })).toHaveLength(0);
  });
});

describe('mesaj ve belge', () => {
  const customer = { id: 'c1', name: 'Ayşe <b>', phone: '0532 111 22 33', instagram: '', note: '', measures: {}, createdAt: NOW };
  it('telefonu uluslararası biçime çevirir', () => {
    expect(whatsappNumber('0532 111 22 33')).toBe('905321112233');
    expect(whatsappNumber('532 111 22 33')).toBe('905321112233');
    expect(whatsappNumber('+49 151 12345678')).toBe('4915112345678');
    expect(whatsappNumber('0049 151 12345678')).toBe('4915112345678');
    expect(whatsappNumber('123')).toBeNull();
    expect(whatsappUrl('0532 111 22 33', 'a & b')).toBe('https://wa.me/905321112233?text=a%20%26%20b');
  });
  it('duruma uygun mesajları sunar', () => {
    const m = { total: 1, paid: 0, balance: 1, depositHeld: 0 };
    const keys = (r: Rental, late = 0) => rentalMessages(r, customer, 'Elbise', m, settings, late).map((x) => x.key);
    expect(keys(rental())).toEqual(['confirm', 'pickup', 'payment']);
    expect(keys(rental({ status: 'out' }), 2)).toEqual(['overdue', 'payment']);
  });
  it('sözleşmede yazılanları HTML olarak çalıştırmaz', () => {
    const r = rental({ signature: 'M0 0"/><script>alert(1)</script>' });
    const html = contractHtml(r, customer, new Map([['p1', product({ name: '<img src=x>' })]]), rentalMoney(r, []), [], settings);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('4.000 ₺');
    expect(safePath('M1.5 2L3 4')).toBe('M1.5 2L3 4');
  });
  it('QR kodunu üretir ve kendi etiketini okur', () => {
    expect(qrModules(qrText('GL-01')).length).toBeGreaterThanOrEqual(21);
    expect(codeFromScan(qrText('GL-01'))).toBe('GL-01');
    expect(codeFromScan(' 869123 ')).toBe('869123');
  });
  it('CSV hücresini formül olarak çalıştırmaz', () => {
    const csv = entriesCsv([{ id: 'e', date: NOW, kind: 'expense', amount: 12345, method: 'cash', category: '=1+1', note: 'a;"b"' }]);
    expect(csv).toContain(`2027-01-10;Gider;'=1+1;"a;""b""";Nakit;123,45`);
  });
});

describe('yedek', () => {
  it('örnek veri kayıpsız gidip gelir', () => {
    const demo = demoData(NOW, 'gelinlik');
    expect(parseBackup(exportBackup(demo))).toEqual(demo);
  });
  it('bozuk ya da yabancı dosyayı almaz', () => {
    const demo = demoData(NOW, 'gelinlik');
    expect(parseBackup('merhaba')).toBeNull();
    expect(parseBackup('null')).toBeNull();
    expect(parseBackup('{"app":"baska","version":1,"data":{}}')).toBeNull();
    expect(parseBackup(exportBackup({ ...demo, rentals: [{ ...demo.rentals[0]!, pickup: '2027-13-40' }] }))).toBeNull();
  });
  it('örnek veride kesin çakışma yoktur', () => {
    const demo = demoData(NOW, 'gelinlik');
    const i = buildIndex(demo, NOW);
    for (const r of demo.rentals)
      for (const l of r.lines) {
        const p = demo.products.find((x) => x.id === l.productId)!;
        if (r.status === 'returned') continue;
        expect([r.id, check(p, l.qty, r, i, demo.settings, NOW, r.id).level]).toEqual([r.id, 'ok']);
      }
  });
});
