import type { Settings, ShopData } from '../domain/types';

/** Eşitlemenin kuralları; ağ ve ekran bilmez, tests/sync.test.ts gerçek sunucu işlevleriyle dener. */
const LISTS = ['products', 'maintenance', 'customers', 'rentals', 'entries', 'appointments', 'staff', 'jobs', 'services', 'resources'] as const;
type ListName = (typeof LISTS)[number];
type Key = `${ListName | 'settings'}/${string}`;
const SETTINGS: Key = 'settings/shop';

export interface Pending {
  at: string;
  deleted: boolean;
}
export interface SyncState {
  userId: string;
  cursor: number;
  outbox: Record<string, Pending>;
  /** İnternet yokken hesap ekranı boş kalmasın diye son bilinen hali. */
  email?: string;
  me?: unknown;
}
export interface Row {
  list: ListName | 'settings';
  id: string;
  data: unknown;
  deleted: boolean;
  at: string;
  rev: number;
}
export type Rpc = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;

/** Bu cihaza ait ayarlar buluta gitmez. */
function shared({ reminders: _r, onboarded: _o, demo: _d, ...rest }: Settings) {
  return rest;
}
const split = (key: string): [ListName | 'settings', string] => {
  const i = key.indexOf('/');
  return [key.slice(0, i) as ListName | 'settings', key.slice(i + 1)];
};
const rowsOf = (d: ShopData, list: ListName) => d[list] as { id: string }[];

/** Kayıtlar hep yeni nesneyle değiştirildiği için referans karşılaştırması yeter. */
export function changedKeys(before: ShopData, after: ShopData): { key: string; deleted: boolean }[] {
  const out: { key: string; deleted: boolean }[] = [];
  for (const list of LISTS) {
    if (before[list] === after[list]) continue;
    const old = new Map(rowsOf(before, list).map((r) => [r.id, r]));
    for (const r of rowsOf(after, list)) {
      if (old.get(r.id) !== r) out.push({ key: `${list}/${r.id}`, deleted: false });
      old.delete(r.id);
    }
    for (const id of old.keys()) out.push({ key: `${list}/${id}`, deleted: true });
  }
  if (before.settings !== after.settings && JSON.stringify(shared(before.settings)) !== JSON.stringify(shared(after.settings))) out.push({ key: SETTINGS, deleted: false });
  return out;
}

export function allKeys(d: ShopData): string[] {
  return [SETTINGS, ...LISTS.flatMap((list) => rowsOf(d, list).map((r) => `${list}/${r.id}`))];
}

function payload(d: ShopData, key: string): unknown {
  const [list, id] = split(key);
  if (list === 'settings') return shared(d.settings);
  const row = rowsOf(d, list).find((r) => r.id === id);
  if (!row || list !== 'products') return row;
  // Fotoğraf dosyası yalnızca bu telefonda; adı başka telefonda işe yaramaz.
  const { photo: _p, ...rest } = row as ShopData['products'][number];
  return rest;
}

/** Sunucudan gelenleri işler. Burada bekleyen değişikliği olan kayda dokunmaz; o önce gönderilecek. */
export function applyRows(d: ShopData, rows: Row[], outbox: SyncState['outbox']): ShopData {
  const next = { ...d };
  const touched = new Map<ListName, Map<string, { id: string }>>();
  for (const row of rows) {
    if (outbox[`${row.list}/${row.id}`]) continue;
    if (row.list === 'settings') {
      const remote = row.data as Partial<Settings>;
      // Panel cihaza göre seçilebilir; sunucudaki yalnızca ilk açılışta kullanılır.
      next.settings = { ...next.settings, ...remote, panel: d.settings.panel ?? remote.panel ?? null };
      continue;
    }
    let map = touched.get(row.list);
    if (!map) touched.set(row.list, (map = new Map(rowsOf(next, row.list).map((r) => [r.id, r]))));
    if (row.deleted) map.delete(row.id);
    else {
      const photo = row.list === 'products' ? (map.get(row.id) as { photo?: string } | undefined)?.photo : undefined;
      map.set(row.id, { ...(row.data as object), id: row.id, ...(photo ? { photo } : {}) });
    }
  }
  for (const [list, map] of touched) (next as Record<ListName, unknown>)[list] = [...map.values()];
  return next;
}

export interface SyncHost {
  data: () => ShopData;
  /** Buluttan gelen veriyi yazar; bu yazma yeniden gönderim kuyruğuna girmemeli. */
  apply: (d: ShopData) => void;
  state: () => SyncState;
  save: (s: SyncState) => void;
  rpc: Rpc;
}
const PUSH = 200;
const PULL = 500;
const REFUSED = /record_too_big|check constraint|invalid input|unsupported Unicode/i;

/** Önce bekleyenleri gönderir, sonra yenileri çeker. Sunucunun kabul etmediği kayıtların anahtarlarını döner. */
export async function syncOnce(h: SyncHost): Promise<string[]> {
  const refused: string[] = [];
  const sent = new Map<string, string>();
  const push = async (batch: [string, Pending][]): Promise<void> => {
    const d = h.data();
    const changes = batch.map(([key, p]) => {
      const [list, id] = split(key);
      const data = p.deleted ? null : payload(d, key);
      return { list, id, data: data ?? null, deleted: p.deleted || data === undefined, at: p.at };
    });
    try {
      await h.rpc('wedora_push', { p_changes: changes });
    } catch (e) {
      if (!REFUSED.test(e instanceof Error ? e.message : String(e))) throw e;
      // Tek bozuk kayıt bütün kuyruğu tıkamasın: ikiye bölerek bulunur ve atlanır.
      if (batch.length > 1) {
        const half = batch.length >> 1;
        await push(batch.slice(0, half));
        return push(batch.slice(half));
      }
      refused.push(batch[0]![0]);
    }
    const s = h.state();
    const outbox = { ...s.outbox };
    for (const [key, p] of batch) {
      sent.set(key, p.at);
      // Gönderim sürerken yeniden değiştirildiyse kuyrukta kalır.
      if (outbox[key]?.at === p.at) delete outbox[key];
    }
    h.save({ ...s, outbox });
  };
  for (let queue = Object.entries(h.state().outbox); queue.length; queue = Object.entries(h.state().outbox)) await push(queue.slice(0, PUSH));

  for (;;) {
    const rows = await h.rpc<Row[]>('wedora_pull', { p_since: h.state().cursor, p_limit: PULL });
    if (!rows.length) break;
    const s = h.state();
    const news = rows.filter((r) => { const at = sent.get(`${r.list}/${r.id}`); return !at || Date.parse(at) !== Date.parse(r.at); });
    if (news.length) h.apply(applyRows(h.data(), news, s.outbox));
    h.save({ ...h.state(), cursor: rows[rows.length - 1]!.rev });
    if (rows.length < PULL) break;
  }
  return refused;
}
