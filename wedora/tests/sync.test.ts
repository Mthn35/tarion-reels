import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { demoData } from '../src/domain/seed';
import { EMPTY_DATA, type Customer, type ShopData } from '../src/domain/types';
import { allKeys, applyRows, changedKeys, syncOnce, type Rpc, type SyncState } from '../src/cloud/sync';
import { startServer } from './server';

const customer = (id: string, name: string): Customer => ({ id, name, phone: '', instagram: '', note: '', measures: {}, createdAt: '2027-01-01' });
let clock = Date.UTC(2026, 0, 1);
const tick = () => new Date((clock += 1000)).toISOString();

/** Bir telefon: kendi defteri, kuyruğu ve internet bağlantısı var. */
class Phone {
  data: ShopData = EMPTY_DATA;
  state: SyncState = { userId: 'u', cursor: 0, outbox: {} };
  online = true;
  calls = 0;
  /** Gönderim sürerken araya giren düzenleme. */
  during?: () => void;
  constructor(private send: Rpc) {}
  edit(change: Partial<ShopData>) {
    const before = this.data;
    this.data = { ...before, ...change };
    const at = tick();
    const added = Object.fromEntries(changedKeys(before, this.data).map((c) => [c.key, { at, deleted: c.deleted }]));
    this.state = { ...this.state, outbox: { ...this.state.outbox, ...added } };
  }
  sync = () => syncOnce({
    data: () => this.data, apply: (d) => { this.data = d; }, state: () => this.state, save: (s) => { this.state = s; },
    rpc: async (name, args) => {
      if (!this.online) throw new Error('fetch failed');
      this.calls++;
      const result = await this.send(name, args);
      if (name === 'wedora_push') { this.during?.(); this.during = undefined; }
      return result as never;
    },
  });
  names = () => this.data.customers.map((c) => c.name).sort();
}

let s: Awaited<ReturnType<typeof startServer>>;
let a: Phone, b: Phone;
let n = 0;
beforeAll(async () => { s = await startServer(); });
beforeEach(async () => {
  n++;
  const [owner, staff] = [await s.addUser(`a${n}@example.com`), await s.addUser(`b${n}@example.com`)];
  await s.rpc(owner, 'wedora_create_shop', { p_shop: 'Butik', p_person: '' });
  await s.rpc(staff, 'wedora_join', { p_code: await s.rpc<string>(owner, 'wedora_invite'), p_person: '' });
  a = new Phone(s.as(owner).rpc);
  b = new Phone(s.as(staff).rpc);
});

describe('iki telefon', () => {
  it('bütün defter ikinci telefona eksiksiz geçer', async () => {
    const demo = demoData('2027-01-10', 'gelinlik');
    a.data = { ...demo, products: demo.products.map((p, i) => (i ? p : { ...p, photo: 'yalniz-bende.jpg' })) };
    a.state.outbox = Object.fromEntries(allKeys(a.data).map((k) => [k, { at: tick(), deleted: false }]));
    expect(await a.sync()).toEqual([]);
    await b.sync();
    const sorted = (d: ShopData) => JSON.parse(JSON.stringify(Object.fromEntries((['products', 'customers', 'rentals', 'entries', 'appointments', 'staff', 'maintenance'] as const).map((k) => [k, [...d[k]].sort((x, y) => x.id.localeCompare(y.id))]))));
    expect(sorted(b.data)).toEqual(sorted(demo));
    expect(b.data.settings).toMatchObject({ shopName: 'Örnek Moda Evi', panel: 'gelinlik', onboarded: false });
    expect(a.data.products[0]!.photo).toBe('yalniz-bende.jpg');
  });
  it('ekleme, düzeltme ve silme karşıya geçer; yankı yeniden gönderilmez', async () => {
    a.edit({ customers: [customer('1', 'Ayşe'), customer('2', 'Merve')] });
    await a.sync(); await b.sync();
    b.edit({ customers: b.data.customers.filter((c) => c.id !== '1').map((c) => ({ ...c, name: 'Merve Çetin' })) });
    await b.sync(); await a.sync();
    expect(a.names()).toEqual(['Merve Çetin']);
    a.calls = 0;
    await a.sync();
    expect(a.calls).toBe(1);
    expect(a.state.outbox).toEqual({});
  });
  it('internetsiz yapılan işler bağlanınca gider, iki taraf aynı sonuca varır', async () => {
    a.online = false;
    a.edit({ customers: [customer('1', 'A telefonu')] });
    await expect(a.sync()).rejects.toThrow();
    expect(Object.keys(a.state.outbox)).toEqual(['customers/1']);
    b.edit({ customers: [customer('2', 'B telefonu')] });
    await b.sync();
    a.online = true;
    await a.sync(); await b.sync();
    expect(a.names()).toEqual(['A telefonu', 'B telefonu']);
    expect(b.names()).toEqual(a.names());
  });
  it('aynı kaydı ikisi de değiştirdiyse son düzenleme kalır, sıra fark etmez', async () => {
    a.edit({ customers: [customer('1', 'İlk')] });
    await a.sync(); await b.sync();
    a.edit({ customers: [customer('1', 'Önce yazan')] });
    b.edit({ customers: [customer('1', 'Sonra yazan')] });
    await b.sync(); await a.sync(); await b.sync();
    expect([a.names(), b.names()]).toEqual([['Sonra yazan'], ['Sonra yazan']]);
  });
  it('gönderim sürerken yapılan düzenleme kaybolmaz', async () => {
    a.edit({ customers: [customer('1', 'Eski')] });
    a.during = () => a.edit({ customers: [customer('1', 'Araya giren')] });
    await a.sync(); await b.sync();
    expect([a.names(), b.names()]).toEqual([['Araya giren'], ['Araya giren']]);
  });
  it('tek bozuk kayıt ötekilerin gitmesini engellemez', async () => {
    a.edit({ customers: Array.from({ length: 9 }, (_, i) => customer(String(i), i === 4 ? 'x'.repeat(70000) : `M${i}`)) });
    expect(await a.sync()).toEqual(['customers/4']);
    await b.sync();
    expect(b.data.customers).toHaveLength(8);
    expect(a.state.outbox).toEqual({});
  });
  it('yüzlerce kaydı parça parça taşır', async () => {
    a.edit({ customers: Array.from({ length: 1203 }, (_, i) => customer(`k${i}`, `M${i}`)) });
    await a.sync(); await b.sync();
    expect(b.data.customers).toHaveLength(1203);
  });
});

describe('kurallar', () => {
  it('cihaz ayarı değişince kuyruk oluşmaz, işletme ayarı değişince oluşur', () => {
    const d = EMPTY_DATA;
    expect(changedKeys(d, { ...d, settings: { ...d.settings, reminders: true, onboarded: true } })).toEqual([]);
    expect(changedKeys(d, { ...d, settings: { ...d.settings, shopName: 'Yeni' } })).toEqual([{ key: 'settings/shop', deleted: false }]);
  });
  it('sunucudaki ayar bu telefonda seçilen paneli değiştirmez', () => {
    const local = { ...EMPTY_DATA, settings: { ...EMPTY_DATA.settings, panel: 'foto' as const, reminders: true } };
    const row = { list: 'settings' as const, id: 'shop', data: { panel: 'salon', shopName: 'X' }, deleted: false, at: '', rev: 1 };
    expect(applyRows(local, [row], {}).settings).toMatchObject({ panel: 'foto', shopName: 'X', reminders: true });
    expect(applyRows(EMPTY_DATA, [row], {}).settings.panel).toBe('salon');
  });
});
