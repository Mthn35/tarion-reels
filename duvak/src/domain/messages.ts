import { fullDay, longDay } from './dates';
import { money } from './money';
import type { RentalMoney } from './finance';
import type { Appointment, Customer, Rental, Settings } from './types';

/** Yerel yazılan numarayı WhatsApp'ın istediği uluslararası biçime çevirir. Okunamazsa null. */
export function whatsappNumber(phone: string): string | null {
  const plus = phone.trim().startsWith('+');
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (!plus) {
    if (/^0[1-9]\d{9}$/.test(d)) d = `9${d}`;
    else if (/^5\d{9}$/.test(d)) d = `90${d}`;
  }
  return d.length >= 10 && d.length <= 15 ? d : null;
}

export const whatsappUrl = (phone: string, text: string): string | null => {
  const number = whatsappNumber(phone);
  return number && `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
};

export interface Message {
  key: string;
  label: string;
  text: string;
}

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export function rentalMessages(r: Rental, c: Customer, items: string, m: RentalMoney, s: Settings, late: number): Message[] {
  const hi = `Merhaba ${first(c.name)},`;
  const bye = s.shopName ? `\n${s.shopName}` : '';
  const how = r.delivery === 'cargo' ? 'elinizde olacak şekilde kargoya vereceğiz' : 'mağazamızdan teslim alabilirsiniz';
  const out: Message[] = [];
  const add = (key: string, label: string, body: string) => out.push({ key, label, text: `${hi}\n${body}${bye}` });
  if (r.status === 'reserved' || r.status === 'preparing') {
    const back = r.kind === 'rental' ? ` İade tarihi ${fullDay(r.returnDue)}.` : '';
    const debt = m.balance > 0 ? ` Kalan ödemeniz ${money(m.balance)}.` : '';
    add('confirm', 'Rezervasyon onayı', `${items} için rezervasyonunuz alındı. Teslim tarihi ${fullDay(r.pickup)}.${back}${debt}`);
    add('pickup', 'Teslim hatırlatma', `${items} hazır. ${longDay(r.pickup)} günü ${how}.${debt}`);
  }
  if (r.status === 'out' && r.kind === 'rental') {
    if (late > 0) add('overdue', 'Gecikme bildirimi', `${items} için iade tarihi ${fullDay(r.returnDue)} idi ve ${late} gün geçti. Bugün getirebilir misiniz?`);
    else add('return', 'İade hatırlatma', `${items} için iade tarihi ${longDay(r.returnDue)}. Teşekkür ederiz.`);
  }
  if (m.balance > 0) add('payment', 'Ödeme hatırlatma', `${r.no} numaralı işleminizden kalan ödemeniz ${money(m.balance)}.`);
  if (r.status === 'returned') add('thanks', 'Teşekkür', `Ürünü teslim aldık, teşekkür ederiz. Sizi yeniden görmek isteriz.`);
  return out;
}

export const appointmentMessage = (a: Appointment, c: Customer, s: Settings) =>
  `Merhaba ${first(c.name)},\n${longDay(a.date)} saat ${a.time} için "${a.title}" randevunuz var. Gelemeyecekseniz haber verir misiniz?${s.shopName ? `\n${s.shopName}` : ''}`;
