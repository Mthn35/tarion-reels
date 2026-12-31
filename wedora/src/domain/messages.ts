import { fullDay, longDay } from './dates';
import type { JobMoney } from './jobs';
import { money } from './money';
import { isTravel, PANEL, SESSIONS, stageOf } from './panels';
import type { RentalMoney } from './finance';
import type { Appointment, Customer, Installment, Job, Kurus, Rental, Settings } from './types';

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

export function jobMessages(j: Job, c: Customer, m: JobMoney, due: (Installment & { open: Kurus })[], s: Settings): Message[] {
  const out: Message[] = [];
  const add = (key: string, label: string, body: string) => out.push({ key, label, text: `Merhaba ${first(c.name)},\n${body}${s.shopName ? `\n${s.shopName}` : ''}` });
  const stage = stageOf(j);
  const items = j.lines.map((l) => l.name).join(', ');
  const debt = m.balance > 0 ? ` Kalan ödemeniz ${money(m.balance)}.` : '';
  const when = j.panel === 'salon' ? `${fullDay(j.date)}, ${SESSIONS[j.session].toLocaleLowerCase('tr')}` : j.panel === 'balayi' ? fullDay(j.date) : `${fullDay(j.date)} saat ${j.time}`;
  if (j.stage === 'quote') add('quote', 'Teklif', `${j.type} teklifimiz: ${items || PANEL[j.panel].income}. Toplam ${money(m.total)}. Tarih ${when}.`);
  if (j.stage === 'option') add('option', 'Opsiyon bilgisi', `${when} sizin için ayrıldı.${j.optionUntil ? ` ${fullDay(j.optionUntil)} gününe kadar kesinleştirmenizi bekliyoruz.` : ''}`);
  if (['confirmed', 'booked', 'planning', 'setup'].includes(j.stage)) {
    if (isTravel(j)) add('confirm', 'Seyahat bilgisi', `${j.fields.place ? `${j.fields.place} seyahatiniz` : 'Seyahatiniz'} için rezervasyonunuz yapıldı. Gidiş ${fullDay(j.date)}, dönüş ${fullDay(j.endDate)}.${debt}`);
    else if (j.panel === 'balayi') add('confirm', 'Sipariş onayı', `${items || j.type} siparişiniz alındı. Teslim tarihi ${fullDay(j.date)}.${debt}`);
    else add('confirm', 'Onay', `${j.type} için kaydınız yapıldı. ${when}.${debt}`);
    if (j.panel === 'kuafor' || j.panel === 'foto') add('remind', 'Hatırlatma', `${longDay(j.date)} saat ${j.time} için ${j.type.toLocaleLowerCase('tr')} ${j.panel === 'foto' ? 'çekiminiz' : 'randevunuz'} var.${j.fields.place ? ` Yer: ${j.fields.place}.` : ''} Gelemeyecekseniz haber verir misiniz?`);
  }
  if (j.stage === 'selection') add('select', 'Fotoğraf seçimi', `Fotoğraflarınız hazır.${j.fields.gallery ? ` Buradan seçebilirsiniz: ${j.fields.gallery}` : ''} Seçiminizi iletince kurguya başlıyoruz.`);
  if (j.stage === 'ready') add('ready', 'Teslime hazır', isTravel(j) ? `Biletleriniz ve evraklarınız hazır.${debt}` : `${j.panel === 'foto' ? 'Fotoğraf ve albümünüz' : items || 'Siparişiniz'} teslime hazır.${debt}`);
  const next = due.find((p) => p.open > 0);
  if (m.balance > 0) add('payment', 'Ödeme hatırlatma', next ? `${fullDay(next.date)} tarihli ${money(next.open)} ödemenizi hatırlatmak isteriz. Toplam kalan ${money(m.balance)}.` : `${j.no} numaralı işleminizden kalan ödemeniz ${money(m.balance)}.`);
  if (stage.key === 'done') add('thanks', 'Teşekkür', 'Bizi tercih ettiğiniz için teşekkür ederiz. Yorumunuzu duymak isteriz.');
  return out;
}
