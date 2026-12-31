import { addMonths, diffDays, monthOf } from './dates';
import { sum } from './money';
import type { DayKey, Entry, ID, Kurus, Method, Product, Rental, Settings, ShopData } from './types';

export const rentalTotal = (r: Pick<Rental, 'lines' | 'extras' | 'discount' | 'lateFee' | 'damageFee'>): Kurus =>
  Math.max(0, sum(r.lines, (l) => l.price * l.qty) + sum(r.extras, (e) => e.price) - r.discount) + r.lateFee + r.damageFee;

export interface RentalMoney {
  total: Kurus;
  paid: Kurus;
  /** Müşterinin borcu; iptalde sıfırdır, fazla ödemede eksi olur. */
  balance: Kurus;
  depositHeld: Kurus;
}

const amountOf = (entries: Entry[], kind: Entry['kind']) => sum(entries.filter((e) => e.kind === kind), (e) => e.amount);

export function rentalMoney(r: Rental, entries: Entry[]): RentalMoney {
  const own = entries.filter((e) => e.rentalId === r.id);
  const total = rentalTotal(r);
  const paid = amountOf(own, 'income') - amountOf(own, 'refund');
  return {
    total,
    paid,
    balance: r.status === 'cancelled' ? 0 : total - paid,
    depositHeld: amountOf(own, 'deposit_in') - amountOf(own, 'deposit_out'),
  };
}

export const lateDays = (r: Rental, now: DayKey): number =>
  r.kind === 'rental' && (r.status === 'out' || r.returnedOn) ? Math.max(0, diffDays(r.returnDue, r.returnedOn ?? now)) : 0;

export const suggestedLateFee = (r: Rental, on: DayKey, settings: Pick<Settings, 'lateFeePerDay'>): Kurus =>
  Math.max(0, diffDays(r.returnDue, on)) * settings.lateFeePerDay;

export interface ReturnInput {
  date: DayKey;
  lateFee: Kurus;
  damageFee: Kurus;
  damageNote: string;
  /** Açık borcu depozitodan düş. */
  useDeposit: boolean;
  /** Kalan depozitoyu şimdi geri ver. */
  refundDeposit: boolean;
  method: Method;
}

/** İade anındaki hesabı çıkarır: depozitodan ne kesilir, müşteriye ne geri verilir, ne borç kalır. */
export function settleReturn(r: Rental, entries: Entry[], input: Pick<ReturnInput, 'lateFee' | 'damageFee' | 'useDeposit' | 'refundDeposit'>) {
  const m = rentalMoney({ ...r, lateFee: input.lateFee, damageFee: input.damageFee }, entries);
  const offset = input.useDeposit ? Math.min(m.depositHeld, Math.max(0, m.balance)) : 0;
  return {
    offset,
    refund: input.refundDeposit ? m.depositHeld - offset : 0,
    balance: m.balance - offset,
  };
}

const signed: Record<Entry['kind'], 1 | -1> = { income: 1, deposit_in: 1, refund: -1, expense: -1, deposit_out: -1 };

/** Ödeme yöntemine göre eldeki para; mahsup kayıtları kasaya dokunmaz. */
export function cashByMethod(entries: Entry[]): Record<'cash' | 'card' | 'transfer', Kurus> {
  const out = { cash: 0, card: 0, transfer: 0 };
  for (const e of entries) if (e.method !== 'offset') out[e.method] += signed[e.kind] * e.amount;
  return out;
}

export interface MonthReport {
  month: string;
  income: Kurus;
  expense: Kurus;
  net: Kurus;
  incomeBy: [string, Kurus][];
  expenseBy: [string, Kurus][];
}

/** Depozito gelir sayılmaz; yalnızca kesilen kısmı mahsup kaydıyla gelire geçer. */
export function monthReport(entries: Entry[], month: string): MonthReport {
  const own = entries.filter((e) => monthOf(e.date) === month);
  const group = (kinds: Entry['kind'][]) => {
    const by = new Map<string, Kurus>();
    for (const e of own)
      if (kinds.includes(e.kind)) by.set(e.category, (by.get(e.category) ?? 0) + (e.kind === 'refund' ? -e.amount : e.amount));
    return [...by].filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]);
  };
  const income = amountOf(own, 'income') - amountOf(own, 'refund');
  const expense = amountOf(own, 'expense');
  return { month, income, expense, net: income - expense, incomeBy: group(['income', 'refund']), expenseBy: group(['expense']) };
}

export const lastMonths = (entries: Entry[], month: string, count: number): MonthReport[] =>
  Array.from({ length: count }, (_, i) => monthReport(entries, addMonths(month, i - count + 1)));

export interface ProductStats {
  rentals: number;
  revenue: Kurus;
  /** Alış maliyeti çıktıktan sonra kalan; maliyet girilmediyse null. */
  profit: Kurus | null;
  /** Maliyetini çıkarmak için gereken kiralama sayısı; çıkardıysa 0. */
  rentalsToBreakEven: number | null;
}

export function productStats(p: Product, rentals: Rental[]): ProductStats {
  const lines = rentals.filter((r) => r.status !== 'cancelled').flatMap((r) => r.lines.filter((l) => l.productId === p.id));
  const revenue = sum(lines, (l) => l.price * l.qty);
  const cost = p.cost * p.quantity;
  const profit = p.cost ? revenue - cost : null;
  return {
    rentals: lines.length,
    revenue,
    profit,
    rentalsToBreakEven: profit === null ? null : profit >= 0 ? 0 : p.rentPrice ? Math.ceil(-profit / p.rentPrice) : null,
  };
}

/** Personelin o ay tamamladığı işlerden hak ettiği prim. */
export function commissions(data: Pick<ShopData, 'staff' | 'appointments'>, month: string): { id: ID; name: string; jobs: number; amount: Kurus }[] {
  return data.staff
    .map((s) => {
      const jobs = data.appointments.filter((a) => a.staffId === s.id && a.done && monthOf(a.date) === month);
      return { id: s.id, name: s.name, jobs: jobs.length, amount: Math.round((sum(jobs, (a) => a.price) * s.commission) / 100) };
    })
    .filter((s) => s.jobs > 0);
}
