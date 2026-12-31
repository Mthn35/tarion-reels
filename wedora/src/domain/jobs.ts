import { addDays, addMonths, diffDays, maxDay, minDay, minutesOf, monthOf, relativeDay, shortDay, weekdayOf } from './dates';
import { agendaFor, agendaSummary } from './agenda';
import { money, sum } from './money';
import { isTravel, SESSIONS } from './panels';
import type { DayKey, Entry, ID, Installment, Job, JobPanel, Kurus, Resource, Session, ShopData, Staff } from './types';

const times = (j: Pick<Job, 'guests'>, l: { qty: number; perGuest: boolean }) => l.qty * (l.perGuest ? j.guests : 1);
export const lineTotal = (j: Pick<Job, 'guests'>, l: Job['lines'][number]): Kurus => l.price * times(j, l);
export const jobTotal = (j: Pick<Job, 'guests' | 'lines' | 'discount'>): Kurus => Math.max(0, sum(j.lines, (l) => lineTotal(j, l)) - j.discount);
export const jobCost = (j: Pick<Job, 'guests' | 'lines'>): Kurus => sum(j.lines, (l) => l.cost * times(j, l));

export interface JobMoney {
  total: Kurus;
  paid: Kurus;
  balance: Kurus;
  /** Kalemlerde yazan maliyet. */
  cost: Kurus;
  /** Bu iş için kasadan gerçekten çıkan para. */
  spent: Kurus;
  /** Plan ile gerçekleşenden büyük olanı düşer; kâr olduğundan iyi görünmesin. */
  profit: Kurus;
}
export function jobMoney(j: Job, entries: Entry[]): JobMoney {
  const own = entries.filter((e) => e.jobId === j.id);
  const of = (kind: Entry['kind']) => sum(own.filter((e) => e.kind === kind), (e) => e.amount);
  const total = jobTotal(j);
  const paid = of('income') - of('refund');
  const cost = jobCost(j);
  const spent = of('expense');
  // Teklif ve opsiyon henüz borç değildir.
  const owes = !['cancelled', 'quote', 'option'].includes(j.stage);
  return { total, paid, balance: owes ? total - paid : 0, cost, spent, profit: total - Math.max(cost, spent) };
}

/** Taksitleri sırayla kapatır: ödenen para önce en eski taksitten düşülür. */
export function openInstallments(j: Job, paid: Kurus): (Installment & { open: Kurus })[] {
  let covered = 0;
  return [...j.plan].sort((a, b) => a.date.localeCompare(b.date)).map((p) => {
    covered += p.amount;
    return { ...p, open: Math.max(0, Math.min(p.amount, covered - paid)) };
  });
}

/** Kalanı aylık taksitlere böler; işten önceye sığmıyorsa aralıkları eşitler. Kuruş farkı son taksite yazılır. */
export function buildPlan(amount: Kurus, count: number, from: DayKey, until: DayKey): Omit<Installment, 'id'>[] {
  if (amount <= 0 || count < 1) return [];
  const day = +from.slice(8);
  const monthly = (n: number) => {
    const month = addMonths(monthOf(from), n);
    const last = diffDays(`${month}-01`, `${addMonths(month, 1)}-01`);
    return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
  };
  const room = Math.max(0, diffDays(from, until));
  const fits = monthly(count) <= until;
  const each = Math.floor(amount / count / 100) * 100;
  return Array.from({ length: count }, (_, i) => ({
    date: fits ? monthly(i + 1) : addDays(from, Math.round((room * (i + 1)) / count)),
    amount: i === count - 1 ? amount - each * (count - 1) : each,
  }));
}

export const isClosed = (j: Pick<Job, 'stage'>) => j.stage === 'done' || j.stage === 'cancelled';
/** Süresi geçen opsiyon ve teklif takvimde yer tutmaz. */
export const holdsDate = (j: Job, now: DayKey) =>
  j.stage !== 'cancelled' && j.stage !== 'quote' && !(j.stage === 'option' && !!j.optionUntil && j.optionUntil < now);
const sessionsMeet = (a: Session, b: Session) => a === 'full' || b === 'full' || a === b;

export interface Clash {
  level: 'soft' | 'hard';
  text: string;
  jobId?: ID;
}

export function jobClashes(j: Job, data: { jobs: Job[]; resources: Resource[]; staff: Staff[] }, now: DayKey): Clash[] {
  const out: Clash[] = [];
  const others = data.jobs.filter((x) => x.id !== j.id && x.panel === j.panel && holdsDate(x, now));
  const name = (id: ID) => data.staff.find((s) => s.id === id)?.name ?? 'Personel';

  if (j.panel === 'salon' && j.resourceId) {
    const hall = data.resources.find((r) => r.id === j.resourceId);
    for (const x of others)
      if (x.resourceId === j.resourceId && x.date === j.date && sessionsMeet(x.session, j.session))
        out.push(x.stage === 'option'
          ? { level: 'soft', jobId: x.id, text: `Bu seans ${x.optionUntil ? `${shortDay(x.optionUntil)} gününe kadar ` : ''}başka müşteriye opsiyonlu.` }
          : { level: 'hard', jobId: x.id, text: `${hall?.name ?? 'Salon'}, ${SESSIONS[x.session].toLocaleLowerCase('tr')} seansında dolu.` });
    if (hall && j.guests > hall.capacity) out.push({ level: 'soft', text: `${hall.name} ${hall.capacity} kişilik, davetli sayısı ${j.guests}.` });
  }

  if (j.panel === 'foto' || j.panel === 'kuafor' || j.panel === 'organizasyon') {
    const start = minutesOf(j.time);
    for (const x of others) {
      if (x.date !== j.date) continue;
      const other = minutesOf(x.time);
      // Kurulum bütün gün sürer; organizasyonda aynı gün yeter.
      if (j.panel !== 'organizasyon' && !(other < start + j.minutes && start < other + x.minutes)) continue;
      const shared = j.staffIds.filter((s) => x.staffIds.includes(s));
      if (shared.length) out.push({ level: 'soft', jobId: x.id, text: `${shared.map(name).join(', ')} ${j.panel === 'organizasyon' ? 'aynı gün başka işte' : `saat ${x.time} işinde`}.` });
    }
  }

  for (const need of j.equipment) {
    const item = data.resources.find((r) => r.id === need.resourceId);
    if (!item || need.qty <= 0) continue;
    const left = stockLeft(item, j.date, j.endDate, others);
    if (need.qty > left) out.push({ level: 'hard', text: `${item.name}: ${need.qty} gerekiyor, bu tarihte ${Math.max(0, left)} boşta.` });
  }

  if (j.passportUntil && j.passportUntil < addDays(j.endDate, 183))
    out.push({ level: 'soft', text: 'Pasaport, dönüşten sonraki 6 ay dolmadan bitiyor. Birçok ülke bunu kabul etmez.' });

  // Teklif takvimi tutmaz, yalnızca uyarır.
  return j.stage === 'quote' ? out.map((c) => ({ ...c, level: 'soft' as const })) : out;
}

/** Aralıktaki en yoğun güne göre kalan adet. */
export function stockLeft(item: Resource, from: DayKey, to: DayKey, jobs: Job[]): number {
  let left = item.capacity;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const used = sum(jobs.filter((x) => x.date <= d && d <= x.endDate), (x) => sum(x.equipment.filter((e) => e.resourceId === item.id), (e) => e.qty));
    left = Math.min(left, item.capacity - used);
  }
  return left;
}

export type SlotState = 'free' | 'option' | 'taken';
export function slot(hallId: ID, day: DayKey, session: 'day' | 'evening', jobs: Job[], now: DayKey): { state: SlotState; job?: Job } {
  const own = jobs.filter((j) => j.panel === 'salon' && j.resourceId === hallId && j.date === day && sessionsMeet(j.session, session) && holdsDate(j, now));
  const taken = own.find((j) => j.stage !== 'option');
  return taken ? { state: 'taken', job: taken } : own[0] ? { state: 'option', job: own[0] } : { state: 'free' };
}

/** En çok istenen günler: boş cumartesi akşamları. */
export function freeSaturdays(halls: Resource[], jobs: Job[], now: DayKey, count = 6): { day: DayKey; hall: Resource }[] {
  const out: { day: DayKey; hall: Resource }[] = [];
  for (let d = addDays(now, (5 - weekdayOf(now) + 7) % 7), i = 0; i < 52 && out.length < count; i++, d = addDays(d, 7)) {
    const hall = halls.find((h) => slot(h.id, d, 'evening', jobs, now).state === 'free');
    if (hall) out.push({ day: d, hall });
  }
  return out;
}

/** Son anda açılan işte görev, işin açıldığı günden önce gecikmiş sayılmaz. */
export const taskDue = (j: Pick<Job, 'date' | 'createdAt'>, before: number) => maxDay(addDays(j.date, -before), minDay(j.createdAt, j.date));

export interface AgendaItem {
  key: string;
  job: Job;
  detail: string;
  late: boolean;
  taskId?: ID;
}
export interface JobAgenda {
  /** Günü geçmiş ama aşaması ilerletilmemiş işler. */
  stale: AgendaItem[];
  today: AgendaItem[];
  tasks: AgendaItem[];
  options: AgendaItem[];
  deliveries: AgendaItem[];
  payments: AgendaItem[];
  soon: AgendaItem[];
}

export function jobAgenda(data: Pick<ShopData, 'jobs' | 'entries'>, panel: JobPanel, day: DayKey, now: DayKey): JobAgenda {
  const live = data.jobs.filter((j) => j.panel === panel && !isClosed(j) && j.stage !== 'quote' && (panel !== 'salon' || holdsDate(j, now) || j.stage === 'option'));
  const item = (job: Job, detail: string, late = false, extra = ''): AgendaItem => ({ key: job.id + extra, job, detail, late });
  const byDate = [...live].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const paidOf = (j: Job) => jobMoney(j, data.entries).paid;
  const orders = (j: Job) => panel === 'balayi' && !isTravel(j);

  const waiting = (j: Job) => ['confirmed', 'booked', 'planning', 'setup'].includes(j.stage) || isTravel(j);

  return {
    stale: day !== now ? [] : byDate.filter((j) => !orders(j) && waiting(j) && j.endDate < now).map((j) => item(j, `${relativeDay(j.endDate, now)}, durumunu güncelle`, true)),
    today: byDate.filter((j) => !orders(j) && j.date <= day && day <= j.endDate && holdsDate(j, now)).map((j) => item(j, isTravel(j) && j.date < day ? `Yolda, dönüş ${shortDay(j.endDate)}` : '')),
    tasks: byDate.flatMap((j) => j.tasks
      .filter((t) => !t.done && taskDue(j, t.before) <= day && (panel !== 'salon' || holdsDate(j, now)))
      .map((t) => ({ ...item(j, t.text, taskDue(j, t.before) < now, t.id), taskId: t.id }))),
    options: byDate.filter((j) => j.stage === 'option' && j.optionUntil && j.optionUntil <= addDays(day, 2))
      .map((j) => item(j, j.optionUntil! < now ? 'Opsiyon süresi doldu' : `Opsiyon ${relativeDay(j.optionUntil!, now)} bitiyor`, j.optionUntil! < now)),
    deliveries: byDate.map((j) => [j, orders(j) ? j.date : j.stage !== 'booked' ? j.deliverDue : undefined] as const)
      .filter((x): x is [Job, DayKey] => !!x[1] && x[1] <= addDays(day, 3))
      .map(([j, due]) => item(j, due < now ? `Teslim ${diffDays(due, now)} gün gecikti` : `Teslim ${relativeDay(due, now)}`, due < now)),
    payments: byDate.filter((j) => j.stage !== 'option').flatMap((j) => {
      const due = openInstallments(j, paidOf(j)).filter((p) => p.open > 0 && p.date <= day);
      return due.length ? [item(j, `${money(sum(due, (p) => p.open))}, ${relativeDay(due[0]!.date, now)}`, due[0]!.date < now)] : [];
    }),
    soon: byDate.filter((j) => !orders(j) && holdsDate(j, now) && j.date > day && j.date <= addDays(day, 7)).map((j) => item(j, relativeDay(j.date, now))),
  };
}

/** Sabah bildiriminin metni; iş yoksa null. */
export function daySummary(data: ShopData, day: DayKey, now: DayKey): string | null {
  const panel = data.settings.panel;
  if (!panel || panel === 'gelinlik') return agendaSummary(agendaFor(data, day, now));
  const a = jobAgenda(data, panel, day, now);
  const parts = [
    a.today.length && `${a.today.length} ${{ salon: 'etkinlik', foto: 'çekim', organizasyon: 'organizasyon', kuafor: 'randevu', balayi: 'yolculuk' }[panel]}`,
    a.tasks.length && `${a.tasks.length} görev`,
    a.options.length && `${a.options.length} opsiyon`,
    a.deliveries.length && `${a.deliveries.length} teslim`,
    a.payments.length && `${a.payments.length} taksit`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** Tamamlanan işlerden prim; birden çok kişi çalıştıysa iş bedeli eşit bölünür. */
export function jobCommissions(data: Pick<ShopData, 'staff' | 'jobs'>, month: string): { id: ID; name: string; jobs: number; amount: Kurus }[] {
  return data.staff.map((s) => {
    const own = data.jobs.filter((j) => j.stage === 'done' && j.staffIds.includes(s.id) && monthOf(j.date) === month);
    return { id: s.id, name: s.name, jobs: own.length, amount: Math.round((sum(own, (j) => jobTotal(j) / j.staffIds.length) * s.commission) / 100) };
  }).filter((s) => s.jobs > 0);
}

/** Bitiş, başlangıçtan önce olamaz; iş kayınca süre korunur. */
export const moveJob = (j: Job, date: DayKey): Job => {
  const shift = diffDays(j.date, date);
  return { ...j, date, endDate: maxDay(date, addDays(j.endDate, shift)), ...(j.deliverDue ? { deliverDue: addDays(j.deliverDue, shift) } : {}) };
};
