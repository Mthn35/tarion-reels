import { isDay } from './dates';
import { CATEGORIES, EMPTY_DATA, PANELS, type ShopData } from './types';

const VERSION = 1;
export const exportBackup = (data: ShopData): string => JSON.stringify({ app: 'wedora', version: VERSION, data });

type Row = Record<string, unknown>;
const str = (v: unknown) => typeof v === 'string';
const num = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v);
const rows = (v: unknown, ok: (r: Row) => boolean): boolean =>
  Array.isArray(v) && v.every((r) => typeof r === 'object' && r !== null && str((r as Row).id) && ok(r as Row));

/** Bozuk ya da yabancı bir dosya mevcut kayıtların üzerine yazılmasın diye alanları tek tek denetler. */
export function parseBackup(text: string): ShopData | null {
  let raw: { app?: unknown; version?: unknown; data?: Row };
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const d = raw?.data;
  if (raw?.app !== 'wedora' || raw.version !== VERSION || typeof d !== 'object' || d === null) return null;
  const ok =
    rows(d.products, (r) => str(r.code) && str(r.name) && str(r.category) && (r.category as string) in CATEGORIES && num(r.quantity) && num(r.rentPrice) && num(r.salePrice) && num(r.cost)) &&
    rows(d.maintenance, (r) => str(r.productId) && isDay(r.from) && isDay(r.to) && num(r.qty)) &&
    rows(d.customers, (r) => str(r.name) && str(r.phone) && typeof r.measures === 'object' && r.measures !== null) &&
    rows(d.rentals, (r) =>
      num(r.no) && str(r.customerId) && isDay(r.pickup) && isDay(r.returnDue) && isDay(r.eventDate) && isDay(r.createdAt) &&
      ['rental', 'sale'].includes(r.kind as string) && ['reserved', 'preparing', 'out', 'returned', 'cancelled'].includes(r.status as string) &&
      Array.isArray(r.lines) && r.lines.every((l) => str(l?.productId) && num(l?.qty) && num(l?.price)) &&
      Array.isArray(r.extras) && r.extras.every((e) => str(e?.name) && num(e?.price)) &&
      [r.discount, r.deposit, r.lateFee, r.damageFee].every(num)) &&
    rows(d.entries, (r) => isDay(r.date) && num(r.amount) && str(r.category) && ['income', 'refund', 'expense', 'deposit_in', 'deposit_out'].includes(r.kind as string) && ['cash', 'card', 'transfer', 'offset'].includes(r.method as string)) &&
    rows(d.appointments, (r) => isDay(r.date) && str(r.title) && /^\d\d:\d\d$/.test(String(r.time)) && num(r.minutes) && num(r.price)) &&
    rows(d.staff, (r) => str(r.name) && typeof r.commission === 'number') &&
    rows(d.jobs, (r) =>
      num(r.no) && r.panel !== 'gelinlik' && PANELS.includes(r.panel as never) && str(r.type) && str(r.stage) && str(r.customerId) && isDay(r.date) && isDay(r.endDate) && isDay(r.createdAt) &&
      /^\d\d:\d\d$/.test(String(r.time)) && [r.minutes, r.guests, r.discount].every(num) && ['day', 'evening', 'full'].includes(r.session as string) &&
      [r.optionUntil, r.deliverDue, r.passportUntil].every((x) => x === undefined || isDay(x)) && Array.isArray(r.staffIds) && r.staffIds.every(str) &&
      rows(r.lines, (l) => str(l.name) && [l.qty, l.price, l.cost].every(num)) && rows(r.tasks, (t) => str(t.text) && num(t.before)) && rows(r.plan, (p) => isDay(p.date) && num(p.amount)) &&
      Array.isArray(r.equipment) && r.equipment.every((e) => str(e?.resourceId) && num(e?.qty)) && typeof r.fields === 'object' && r.fields !== null && Object.values(r.fields).every(str)) &&
    rows(d.services, (r) => str(r.name) && [r.price, r.cost, r.minutes].every(num)) &&
    rows(d.resources, (r) => str(r.name) && num(r.capacity)) &&
    typeof d.settings === 'object' && d.settings !== null && ((d.settings as Row).panel === null || PANELS.includes((d.settings as Row).panel as never));
  if (!ok) return null;
  const data = d as unknown as ShopData;
  return { ...data, settings: { ...EMPTY_DATA.settings, ...data.settings } };
}
