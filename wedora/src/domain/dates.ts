import type { DayKey } from './types';

const DAY = 86_400_000;
export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
/** Pazartesi ile başlar. */
export const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const WEEKDAYS_SHORT = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'];

const pad = (n: number) => String(n).padStart(2, '0');
const toUtc = (d: DayKey) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fromUtc = (ms: number): DayKey => new Date(ms).toISOString().slice(0, 10);

/** Cihazın yerel gününü verir; UTC'ye çevirmek gece yarısından sonra günü kaydırırdı. */
export const dayOf = (d: Date): DayKey => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): DayKey => dayOf(new Date());

export const addDays = (d: DayKey, n: number): DayKey => fromUtc(toUtc(d) + n * DAY);
/** a'dan b'ye kaç gün var (b sonraysa artı). */
export const diffDays = (a: DayKey, b: DayKey): number => Math.round((toUtc(b) - toUtc(a)) / DAY);
export const maxDay = (a: DayKey, b: DayKey) => (a > b ? a : b);
export const minDay = (a: DayKey, b: DayKey) => (a < b ? a : b);
/** 0 = Pazartesi */
export const weekdayOf = (d: DayKey): number => (new Date(toUtc(d)).getUTCDay() + 6) % 7;
export const range = (from: DayKey, count: number): DayKey[] => Array.from({ length: count }, (_, i) => addDays(from, i));

export const monthOf = (d: DayKey) => d.slice(0, 7);
export const addMonths = (month: string, n: number): string => {
  const total = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
};
export const monthLabel = (month: string) => `${MONTHS[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`;
/** Ayın takvim ızgarası: Pazartesi başlangıçlı tam haftalar. */
export const monthGrid = (month: string): DayKey[] => {
  const first = `${month}-01`;
  const lead = weekdayOf(first);
  const length = diffDays(first, `${addMonths(month, 1)}-01`);
  return range(addDays(first, -lead), Math.ceil((lead + length) / 7) * 7);
};

export const isDay = (v: unknown): v is DayKey =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toUtc(v)) && fromUtc(toUtc(v)) === v;

export const shortDay = (d: DayKey) => `${+d.slice(8, 10)} ${MONTHS_SHORT[+d.slice(5, 7) - 1]}`;
export const longDay = (d: DayKey) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${WEEKDAYS[weekdayOf(d)]}`;
export const fullDay = (d: DayKey) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

export const relativeDay = (d: DayKey, now: DayKey): string => {
  const n = diffDays(now, d);
  if (n === 0) return 'bugün';
  if (n === 1) return 'yarın';
  if (n === -1) return 'dün';
  return n > 0 ? `${n} gün sonra` : `${-n} gün önce`;
};

export const minutesOf = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3, 5);
export const timeOf = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
