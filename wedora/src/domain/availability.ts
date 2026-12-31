import { addDays, diffDays, maxDay, minDay } from './dates';
import type { DayKey, ID, Maintenance, Product, Rental, Settings, ShopData } from './types';

export type BlockKind = 'rented' | 'cargo' | 'care' | 'prep' | 'sold';
export type DayStatus = 'free' | BlockKind;

export const STATUS_LABEL: Record<DayStatus, string> = {
  free: 'Müsait',
  rented: 'Kirada',
  cargo: 'Kargoda',
  care: 'Bakımda',
  prep: 'Hazırlıkta',
  sold: 'Satıldı',
};

const FOREVER: DayKey = '9999-12-31';

/** Bir ürünün belli günlerde dolu olduğu parça. `from` ve `to` dahildir. */
export interface Segment {
  productId: ID;
  from: DayKey;
  to: DayKey;
  kind: BlockKind;
  qty: number;
  /** Ürün fiziksel olarak dükkânda değil ya da elden geçiyor; bu günler asla çakışamaz. */
  core: boolean;
  rentalId?: ID;
  maintenanceId?: ID;
}
export type Index = Map<ID, Segment[]>;

type Timing = Pick<Rental, 'kind' | 'status' | 'pickup' | 'returnDue' | 'returnedOn' | 'careDone' | 'delivery' | 'createdAt'>;
type Buffers = Pick<Settings, 'prepDays' | 'careDays' | 'cargoDays'>;

export function segmentsFor(product: Product, qty: number, r: Timing, buffers: Buffers, now: DayKey, rentalId?: ID): Segment[] {
  if (r.status === 'cancelled') return [];
  const out: Segment[] = [];
  const push = (from: DayKey, to: DayKey, kind: BlockKind, core: boolean) => {
    if (from <= to) out.push({ productId: product.id, from, to, kind, qty, core, rentalId });
  };
  if (r.kind === 'sale') {
    push(r.createdAt, FOREVER, 'sold', true);
    return out;
  }

  const prep = product.prepDays ?? buffers.prepDays;
  const care = product.careDays ?? buffers.careDays;
  const cargo = r.delivery === 'cargo' ? buffers.cargoDays : 0;
  const start = addDays(r.pickup, -cargo);
  push(addDays(start, -prep), addDays(start, -1), 'prep', false);
  push(start, addDays(r.pickup, -1), 'cargo', true);

  let end: DayKey;
  if (r.returnedOn) {
    // Ürün o gün dükkâna döndü: iade günü artık kira değil, bakımın ilk günüdür.
    end = addDays(maxDay(r.returnedOn, r.pickup), -1);
    push(r.pickup, end, 'rented', true);
  } else if (r.status === 'out' && now > addDays(r.returnDue, cargo)) {
    // Geciken ürün geri gelene kadar kirada sayılır.
    end = now;
    push(r.pickup, end, 'rented', true);
  } else {
    end = addDays(r.returnDue, cargo);
    push(r.pickup, r.returnDue, 'rented', true);
    push(addDays(r.returnDue, 1), end, 'cargo', true);
  }
  const careEnd = addDays(end, r.returnedOn && care ? care + 1 : care);
  push(addDays(end, 1), r.careDone ? minDay(careEnd, addDays(r.careDone, -1)) : careEnd, 'care', false);
  return out;
}

const maintenanceSegment = (m: Maintenance): Segment => ({
  productId: m.productId, from: m.from, to: m.to, kind: 'care', qty: m.qty, core: true, maintenanceId: m.id,
});

export function buildIndex(data: Pick<ShopData, 'products' | 'rentals' | 'maintenance' | 'settings'>, now: DayKey): Index {
  const products = new Map(data.products.map((p) => [p.id, p]));
  const index: Index = new Map();
  const add = (s: Segment) => {
    const list = index.get(s.productId);
    if (list) list.push(s);
    else index.set(s.productId, [s]);
  };
  for (const r of data.rentals)
    for (const line of r.lines) {
      const product = products.get(line.productId);
      if (product) segmentsFor(product, line.qty, r, data.settings, now, r.id).forEach(add);
    }
  data.maintenance.forEach((m) => add(maintenanceSegment(m)));
  return index;
}

const PRIORITY: BlockKind[] = ['sold', 'rented', 'cargo', 'care', 'prep'];

export function dayInfo(product: Product, day: DayKey, index: Index): { status: DayStatus; free: number; segments: Segment[] } {
  const segments = (index.get(product.id) ?? []).filter((s) => s.from <= day && day <= s.to);
  const free = product.quantity - segments.reduce((n, s) => n + s.qty, 0);
  if (free > 0) return { status: 'free', free, segments };
  const kind = PRIORITY.find((k) => segments.some((s) => s.kind === k));
  return { status: kind ?? 'free', free: Math.max(0, free), segments };
}

export interface Request {
  kind: Rental['kind'];
  pickup: DayKey;
  returnDue: DayKey;
  delivery: Rental['delivery'];
}

export interface Check {
  /** soft: yalnızca hazırlık/bakım payı çakışıyor, işletme isterse kabul edebilir. */
  level: 'ok' | 'soft' | 'hard';
  /** İlk ve son çakışan gün. */
  from?: DayKey;
  to?: DayKey;
  rentalIds: ID[];
}

export function check(
  product: Product, qty: number, req: Request, index: Index, settings: Buffers, now: DayKey, exceptRentalId?: ID,
): Check {
  const wanted = segmentsFor(product, qty, { ...req, status: 'reserved', createdAt: now }, settings, now);
  const existing = (index.get(product.id) ?? []).filter((s) => !exceptRentalId || s.rentalId !== exceptRentalId);
  // Doluluk yalnızca bir parçanın başladığı günlerde artar; bütün günleri gezmek yerine o günlere bakmak yeter.
  const days = new Set<DayKey>();
  for (const w of wanted) {
    days.add(w.from);
    for (const s of existing) if (s.from >= w.from && s.from <= w.to) days.add(s.from);
  }
  let level: Check['level'] = qty > product.quantity ? 'hard' : 'ok';
  let from: DayKey | undefined;
  let to: DayKey | undefined;
  const rentalIds = new Set<ID>();
  for (const day of days) {
    const mine = wanted.find((w) => w.from <= day && day <= w.to)!;
    const others = existing.filter((s) => s.from <= day && day <= s.to);
    const load = (list: Segment[]) => list.reduce((n, s) => n + s.qty, 0);
    if (load(others) + qty <= product.quantity) continue;
    const hard = mine.core && load(others.filter((s) => s.core)) + qty > product.quantity;
    if (hard) level = 'hard';
    else if (level === 'ok') level = 'soft';
    for (const s of others) {
      if (s.rentalId) rentalIds.add(s.rentalId);
      const a = maxDay(s.from, mine.from);
      const b = minDay(s.to, mine.to);
      from = from ? minDay(from, a) : a;
      to = to ? maxDay(to, b) : b;
    }
  }
  return { level, from, to, rentalIds: [...rentalIds] };
}

/** Aynı süre için ürünün boşa çıktığı ilk teslim günü. */
export function nextFreePickup(
  product: Product, qty: number, req: Request, index: Index, settings: Buffers, now: DayKey, exceptRentalId?: ID, horizon = 365,
): DayKey | null {
  if (qty > product.quantity) return null;
  const length = diffDays(req.pickup, req.returnDue);
  for (let i = 1; i <= horizon; i++) {
    const pickup = addDays(req.pickup, i);
    if (check(product, qty, { ...req, pickup, returnDue: addDays(pickup, length) }, index, settings, now, exceptRentalId).level === 'ok') return pickup;
  }
  return null;
}

/** Dolu ürünün yerine o tarihte müsait en yakın ürünler: önce beden, sonra renk, sonra fiyat. */
export function alternatives(
  product: Product, qty: number, req: Request, products: Product[], index: Index, settings: Buffers, now: DayKey, exclude: ID[] = [], limit = 3,
): Product[] {
  const price = (p: Product) => (req.kind === 'sale' ? p.salePrice : p.rentPrice);
  const score = (p: Product) =>
    (p.size === product.size ? 4 : 0) + (p.color === product.color ? 2 : 0) - Math.min(2, Math.abs(price(p) - price(product)) / Math.max(1, price(product)));
  return products
    .filter((p) => p.id !== product.id && !p.retired && p.category === product.category && !exclude.includes(p.id))
    .filter((p) => check(p, qty, req, index, settings, now).level === 'ok')
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

/** Verilen aralıkta ürünün kirada geçirdiği günlerin oranı (0-1). */
export function utilisation(product: Product, index: Index, from: DayKey, to: DayKey): number {
  const total = (diffDays(from, to) + 1) * product.quantity;
  const used = (index.get(product.id) ?? [])
    .filter((s) => s.kind === 'rented' && s.from <= to && s.to >= from)
    .reduce((n, s) => n + (diffDays(maxDay(s.from, from), minDay(s.to, to)) + 1) * s.qty, 0);
  return total > 0 ? Math.min(1, used / total) : 0;
}
