import { DEFAULT_TERMS, type Job, type JobPanel, type PanelKey, type Session } from './types';

/** hold: opsiyon, work: sürüyor, busy: bugünün işi, done/off: kapandı. */
export type Tone = 'new' | 'hold' | 'work' | 'busy' | 'done' | 'off';
export interface Stage {
  key: string;
  label: string;
  tone: Tone;
  /** Bu aşamadan geçilebilecek aşamalar; ilki ana düğmedir. */
  next: { to: string; label: string }[];
}

interface Panel {
  name: string;
  short: string;
  /** Üyelikte panel seçerken görünen açıklama. */
  about: string;
  /** Kasaya yazılan gelir kategorisi. */
  income: string;
}
export const PANEL: Record<PanelKey, Panel> = {
  gelinlik: { name: 'Gelinlik ve abiye', short: 'Gelinlik', about: 'Kiralama takvimi, prova, depozito ve sözleşme', income: 'Kiralama' },
  salon: { name: 'Düğün salonları', short: 'Salon', about: 'Salon ve seans takvimi, opsiyon, menü ve taksit', income: 'Salon' },
  foto: { name: 'Fotoğraf ve video', short: 'Fotoğraf', about: 'Çekim takvimi, ekip, albüm ve teslim takibi', income: 'Çekim' },
  organizasyon: { name: 'Organizasyon firmaları', short: 'Organizasyon', about: 'Etkinlik planı, tedarikçi, bütçe ve ekipman deposu', income: 'Organizasyon' },
  kuafor: { name: 'Kuaför ve makyaj', short: 'Kuaför', about: 'Personel randevu çizelgesi, hizmet listesi ve prim', income: 'Hizmet' },
  balayi: { name: 'Balayı ve düğün alışverişi', short: 'Balayı', about: 'Tur satışı, sipariş, tedarikçi ve kâr takibi', income: 'Satış' },
};

export const SESSIONS: Record<Session, string> = { day: 'Gündüz', evening: 'Akşam', full: 'Tüm gün' };

const DONE: Stage = { key: 'done', label: 'Tamamlandı', tone: 'done', next: [] };
const CANCELLED: Stage = { key: 'cancelled', label: 'İptal', tone: 'off', next: [] };
const QUOTE = (to: string, label: string): Stage => ({ key: 'quote', label: 'Teklif', tone: 'new', next: [{ to, label }] });

export interface JobPanelConfig {
  noun: string;
  newTitle: string;
  types: string[];
  stages: Stage[];
  /** Yeni kayıtta önerilen aşama. */
  first: string;
  /** Formda ve ayrıntıda açılan bölümler. */
  hall?: boolean;
  guests?: boolean;
  time?: boolean;
  staff?: 'one' | 'many';
  equipment?: boolean;
  delivery?: string;
  cost?: boolean;
  plan?: boolean;
  dateLabel: string;
  fields: { key: string; label: string; placeholder: string }[];
  tasks: [before: number, text: string][];
  serviceNoun: string;
  /** Hazır fiyat listesi; fiyatları işletme girer. */
  starters: { name: string; minutes?: number; perGuest?: boolean }[];
  terms: string;
}

export const JOBS: Record<JobPanel, JobPanelConfig> = {
  salon: {
    noun: 'etkinlik', newTitle: 'Yeni etkinlik', dateLabel: 'Etkinlik günü',
    types: ['Düğün', 'Nişan', 'Kına', 'Sünnet', 'Mezuniyet', 'Kurumsal'],
    first: 'option', hall: true, guests: true, plan: true,
    stages: [
      { key: 'quote', label: 'Teklif', tone: 'new', next: [{ to: 'confirmed', label: 'Kesinleştir' }, { to: 'option', label: 'Opsiyona al' }] },
      { key: 'option', label: 'Opsiyonlu', tone: 'hold', next: [{ to: 'confirmed', label: 'Kesinleştir' }] },
      { key: 'confirmed', label: 'Kesin', tone: 'busy', next: [{ to: 'done', label: 'Etkinlik tamamlandı' }] },
      DONE, CANCELLED,
    ],
    fields: [{ key: 'couple', label: 'Gelin ve damat adı', placeholder: 'Zeynep ve Ali' }, { key: 'layout', label: 'Masa düzeni', placeholder: 'Yuvarlak masa, 10 kişilik' }],
    tasks: [[30, 'Menü seçimini al'], [14, 'Oturma planını iste'], [7, 'Kesin davetli sayısını al'], [2, 'Servis ekibini ayarla']],
    serviceNoun: 'Menü ve hizmet',
    starters: [{ name: 'Yemekli menü', perGuest: true }, { name: 'Kokteyl menü', perGuest: true }, { name: 'Salon kirası' }, { name: 'Pasta' }, { name: 'Ses ve ışık' }, { name: 'Canlı müzik' }],
    terms: [
      'Salon, yukarıda yazılı gün ve seansta müşteriye ayrılır.',
      'Kesin davetli sayısı etkinlikten 7 gün önce bildirilir; bu sayının altına düşülse de ücret değişmez.',
      'Ödemeler, yazılı ödeme planındaki tarihlerde yapılır.',
      'Müşteri vazgeçerse ödenen kaporanın iadesi işletmenin yazılı onayına bağlıdır.',
      'Salona ve demirbaşlara verilen zarar müşteri tarafından karşılanır.',
    ].join('\n'),
  },
  foto: {
    noun: 'çekim', newTitle: 'Yeni çekim', dateLabel: 'Çekim günü',
    types: ['Düğün hikâyesi', 'Dış çekim', 'Nişan', 'Kına', 'Save the date', 'Drone', 'Klip'],
    first: 'booked', time: true, staff: 'many', delivery: 'Teslim sözü', plan: true,
    stages: [
      QUOTE('booked', 'Rezervasyona çevir'),
      { key: 'booked', label: 'Çekilecek', tone: 'busy', next: [{ to: 'selection', label: 'Çekildi, seçime gönder' }] },
      { key: 'selection', label: 'Müşteri seçiyor', tone: 'hold', next: [{ to: 'edit', label: 'Seçim geldi, kurguya al' }] },
      { key: 'edit', label: 'Kurgu ve albüm', tone: 'work', next: [{ to: 'ready', label: 'Teslime hazır' }] },
      { key: 'ready', label: 'Teslime hazır', tone: 'new', next: [{ to: 'done', label: 'Teslim edildi' }] },
      { ...DONE, label: 'Teslim edildi' }, CANCELLED,
    ],
    fields: [{ key: 'place', label: 'Çekim yeri', placeholder: 'Sahil, stüdyo, salon adı' }, { key: 'album', label: 'Albüm', placeholder: '30x60 panoramik, 20 yaprak' }, { key: 'gallery', label: 'Galeri bağlantısı', placeholder: 'Müşteriye gönderilecek adres' }],
    tasks: [[7, 'Çekim planını müşteriyle konuş'], [2, 'Yer iznini kontrol et'], [1, 'Pil, kart ve lensleri hazırla']],
    serviceNoun: 'Çekim paketi',
    starters: [{ name: 'Düğün hikâyesi', minutes: 480 }, { name: 'Dış çekim', minutes: 180 }, { name: 'Video klip', minutes: 240 }, { name: 'Drone çekimi', minutes: 60 }, { name: 'Panoramik albüm' }, { name: 'Aile albümü' }],
    terms: [
      'Çekim, yukarıda yazılı gün, saat ve yerde yapılır.',
      'Hava şartları dış çekime uygun değilse taraflar yeni bir gün belirler.',
      'Müşteri seçimini geciktirirse teslim tarihi aynı süre kadar uzar.',
      'Fotoğrafların reklam için kullanılması müşterinin ayrıca iznine bağlıdır.',
      'Kalan ödeme teslimden önce tamamlanır.',
    ].join('\n'),
  },
  organizasyon: {
    noun: 'organizasyon', newTitle: 'Yeni organizasyon', dateLabel: 'Kurulum günü',
    types: ['Düğün', 'Nişan', 'Kına', 'Evlilik teklifi', 'Doğum günü', 'Baby shower', 'Açılış'],
    first: 'planning', time: true, guests: true, staff: 'many', equipment: true, cost: true, plan: true,
    stages: [
      QUOTE('planning', 'Teklif onaylandı'),
      { key: 'planning', label: 'Planlanıyor', tone: 'work', next: [{ to: 'setup', label: 'Kurulum başladı' }] },
      { key: 'setup', label: 'Kurulumda', tone: 'busy', next: [{ to: 'done', label: 'Toplandı, tamamla' }] },
      DONE, CANCELLED,
    ],
    fields: [{ key: 'place', label: 'Etkinlik yeri', placeholder: 'Salon, bahçe, ev adresi' }, { key: 'theme', label: 'Tema ve renkler', placeholder: 'Beyaz ve yeşil, kır teması' }],
    tasks: [[45, 'Mekânı gör, ölçü al'], [30, 'Tasarımı onaylat'], [14, 'Çiçek siparişini ver'], [7, 'Tedarikçileri teyit et'], [3, 'Ekibi ve aracı ayarla'], [1, 'Depodan malzemeyi çıkar']],
    serviceNoun: 'Hizmet ve paket',
    starters: [{ name: 'Nikâh masası' }, { name: 'Çiçek süsleme' }, { name: 'Işık ve ses' }, { name: 'Karşılama masası' }, { name: 'Palyaço ve animasyon' }, { name: 'Masa süsleme' }],
    terms: [
      'Hizmetler yukarıda yazılı gün ve yerde, onaylanan tasarıma göre verilir.',
      'Onaydan sonra istenen değişiklikler ayrıca ücretlendirilir.',
      'Mekândan alınacak izinler müşterinin sorumluluğundadır.',
      'Kurulan malzeme işletmeye aittir; kırılan ve kaybolan parçalar müşteriden alınır.',
      'Ödemeler, yazılı ödeme planındaki tarihlerde yapılır.',
    ].join('\n'),
  },
  kuafor: {
    noun: 'randevu', newTitle: 'Yeni randevu', dateLabel: 'Gün',
    types: ['Gelin', 'Nişan', 'Kına', 'Davetli', 'Günlük', 'Prova'],
    first: 'booked', time: true, staff: 'one',
    stages: [
      { key: 'booked', label: 'Bekliyor', tone: 'busy', next: [{ to: 'done', label: 'Tamamlandı' }] },
      DONE, { ...CANCELLED, label: 'Gelmedi / iptal' },
    ],
    fields: [{ key: 'formula', label: 'Boya ve ürün notu', placeholder: '7.1 ve 8.0, 20 volüm' }],
    tasks: [],
    serviceNoun: 'Hizmet',
    starters: [{ name: 'Gelin saçı', minutes: 90 }, { name: 'Gelin makyajı', minutes: 75 }, { name: 'Topuz', minutes: 60 }, { name: 'Makyaj', minutes: 45 }, { name: 'Fön', minutes: 30 }, { name: 'Kesim', minutes: 45 }, { name: 'Boya', minutes: 120 }, { name: 'Manikür', minutes: 45 }],
    terms: ['Randevuya 15 dakikadan fazla gecikilirse hizmet süresi kısalabilir ya da randevu ertelenebilir.', 'Gelin randevularında alınan kapora hizmet bedelinden düşülür.', 'Alerji ve hassasiyet işlemden önce bildirilir.'].join('\n'),
  },
  balayi: {
    noun: 'satış', newTitle: 'Yeni satış', dateLabel: 'Teslim günü',
    types: ['Balayı turu', 'Davetiye', 'Nikâh şekeri', 'Çeyiz', 'Alyans ve takı', 'Ev eşyası'],
    first: 'booked', cost: true, plan: true,
    stages: [
      QUOTE('booked', 'Satışa çevir'),
      { key: 'booked', label: 'Sipariş verildi', tone: 'work', next: [{ to: 'ready', label: 'Hazır' }] },
      { key: 'ready', label: 'Hazır', tone: 'busy', next: [{ to: 'done', label: 'Teslim edildi' }] },
      DONE, CANCELLED,
    ],
    fields: [{ key: 'reservation', label: 'Rezervasyon ya da sipariş no', placeholder: 'PNR, sipariş numarası' }],
    tasks: [[7, 'Tedarikçiyi ara, teslimi doğrula']],
    serviceNoun: 'Tur ve ürün',
    starters: [{ name: 'Yurt içi balayı' }, { name: 'Yurt dışı balayı' }, { name: 'Davetiye' }, { name: 'Nikâh şekeri' }, { name: 'Çeyiz seti' }, { name: 'Alyans' }],
    terms: [
      'Satılan ürün ve hizmetler yukarıda yazılıdır.',
      'Tur iptal ve değişikliklerinde otel ve ulaşım firmasının koşulları uygulanır.',
      'Pasaport ve vize işlemlerinin takibi müşterinin sorumluluğundadır.',
      'Kişiye özel basılan ve üretilen ürünler iade alınmaz.',
      'Ödemeler, yazılı ödeme planındaki tarihlerde yapılır.',
    ].join('\n'),
  },
};

export const TRAVEL = 'Balayı turu';
export const isTravel = (j: Pick<Job, 'panel' | 'type'>) => j.panel === 'balayi' && j.type === TRAVEL;
const TRAVEL_TASKS: [number, string][] = [[60, 'Pasaport ve vizeyi kontrol et'], [30, 'Uçak ve oteli kesinleştir'], [7, 'Transferi ayarla'], [3, 'Biletleri müşteriye gönder']];
const TRAVEL_FIELDS = [{ key: 'place', label: 'Nereye', placeholder: 'Bali, Kapadokya' }, { key: 'hotel', label: 'Otel', placeholder: 'Otel adı ve oda türü' }];

export const tasksFor = (panel: JobPanel, type: string) => (isTravel({ panel, type }) ? TRAVEL_TASKS : JOBS[panel].tasks);
export const fieldsFor = (j: Pick<Job, 'panel' | 'type'>) => (isTravel(j) ? [...TRAVEL_FIELDS, ...JOBS.balayi.fields] : JOBS[j.panel].fields);

const TRAVEL_LABELS: Record<string, string> = { booked: 'Rezervasyon yapıldı', ready: 'Biletler hazır' };
const TRAVEL_ACTIONS: Record<string, string> = { ready: 'Biletler hazır', done: 'Seyahat bitti' };
export function stageOf(j: Pick<Job, 'panel' | 'type' | 'stage'>): Stage {
  const s = JOBS[j.panel].stages.find((x) => x.key === j.stage) ?? JOBS[j.panel].stages[0]!;
  if (!isTravel(j)) return s;
  return { ...s, label: TRAVEL_LABELS[s.key] ?? s.label, next: s.next.map((n) => ({ ...n, label: TRAVEL_ACTIONS[n.to] ?? n.label })) };
}
export const dateLabelFor = (j: Pick<Job, 'panel' | 'type'>) => (isTravel(j) ? 'Gidiş' : JOBS[j.panel].dateLabel);

export const termsFor = (panel: PanelKey) => (panel === 'gelinlik' ? DEFAULT_TERMS : JOBS[panel].terms);
/** İşletme koşulları kendi yazmadıysa panel değişince koşullar da değişir. */
export const isStockTerms = (terms: string) => terms === DEFAULT_TERMS || Object.values(JOBS).some((p) => p.terms === terms);
