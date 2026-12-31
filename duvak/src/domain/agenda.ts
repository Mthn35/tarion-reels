import { addDays, minutesOf } from './dates';
import type { Appointment, DayKey, ID, Rental, ShopData } from './types';

export interface Agenda {
  overdue: Rental[];
  pickups: Rental[];
  returns: Rental[];
  /** Yarın çıkacak ama henüz hazırlanmamış ürünler. */
  toPrepare: Rental[];
  appointments: Appointment[];
}

const waiting = (r: Rental) => r.status === 'reserved' || r.status === 'preparing';

export function agendaFor(data: Pick<ShopData, 'rentals' | 'appointments' | 'settings'>, day: DayKey, now: DayKey): Agenda {
  const isToday = day === now;
  // Kargoyla giden ürün teslim gününden kargo süresi kadar önce yola çıkmalı.
  const leaves = (r: Rental) => (r.delivery === 'cargo' ? addDays(r.pickup, -data.settings.cargoDays) : r.pickup);
  const due = (d: DayKey) => d === day || (isToday && d < day);
  return {
    overdue: isToday ? data.rentals.filter((r) => r.kind === 'rental' && r.status === 'out' && r.returnDue < now) : [],
    pickups: data.rentals.filter((r) => waiting(r) && due(leaves(r))),
    returns: data.rentals.filter((r) => r.kind === 'rental' && r.status === 'out' && r.returnDue === day),
    toPrepare: data.rentals.filter((r) => r.status === 'reserved' && leaves(r) === addDays(day, 1)),
    appointments: data.appointments
      .filter((a) => !a.done && a.date === day)
      .sort((a, b) => a.time.localeCompare(b.time)),
  };
}

/** Bildirim metni; o gün iş yoksa null. */
export function agendaSummary(a: Agenda): string | null {
  const parts = [
    a.overdue.length && `${a.overdue.length} geciken`,
    a.pickups.length && `${a.pickups.length} teslim`,
    a.returns.length && `${a.returns.length} iade`,
    a.toPrepare.length && `${a.toPrepare.length} hazırlık`,
    a.appointments.length && `${a.appointments.length} randevu`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

/** Aynı personelin aynı saatteki başka randevuları. */
export function staffClashes(
  appointments: Appointment[], a: Pick<Appointment, 'date' | 'time' | 'minutes'> & { staffId?: ID; id?: ID },
): Appointment[] {
  if (!a.staffId) return [];
  const start = minutesOf(a.time);
  return appointments.filter((b) => {
    if (b.id === a.id || b.staffId !== a.staffId || b.date !== a.date || b.done) return false;
    const other = minutesOf(b.time);
    return other < start + a.minutes && start < other + b.minutes;
  });
}
