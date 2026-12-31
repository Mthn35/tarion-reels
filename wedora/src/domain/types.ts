/** Para her yerde kuruş cinsinden tam sayı, gün her yerde 'YYYY-AA-GG' metnidir. */
export type ID = string;
export type DayKey = string;
export type Kurus = number;

export const CATEGORIES = {
  gelinlik: 'Gelinlik',
  abiye: 'Abiye',
  nisanlik: 'Nişanlık',
  kina: 'Kına / Kaftan',
  fistan: 'Fistan',
  damatlik: 'Damatlık',
  cocuk: 'Çocuk',
  aksesuar: 'Aksesuar',
} as const;
export type Category = keyof typeof CATEGORIES;

export const MEASURES = {
  boy: 'Boy',
  gogus: 'Göğüs',
  bel: 'Bel',
  basen: 'Basen',
  omuz: 'Omuz',
  kol: 'Kol boyu',
  etek: 'Etek boyu',
  topuk: 'Topuk',
} as const;
export type MeasureKey = keyof typeof MEASURES;

export interface Product {
  id: ID;
  code: string;
  name: string;
  category: Category;
  size: string;
  color: string;
  rentPrice: Kurus;
  salePrice: Kurus;
  /** Bir adedin alış maliyeti; ürün başına kârı hesaplamak için. */
  cost: Kurus;
  quantity: number;
  /** null ise işletme ayarındaki süre kullanılır. */
  prepDays: number | null;
  careDays: number | null;
  photo?: string;
  note: string;
  retired: boolean;
  createdAt: DayKey;
}

export interface Maintenance {
  id: ID;
  productId: ID;
  from: DayKey;
  to: DayKey;
  qty: number;
  reason: string;
}

export interface Customer {
  id: ID;
  name: string;
  phone: string;
  instagram: string;
  note: string;
  measures: Partial<Record<MeasureKey, string>>;
  createdAt: DayKey;
}

export type RentalStatus = 'reserved' | 'preparing' | 'out' | 'returned' | 'cancelled';

export interface RentalLine {
  productId: ID;
  qty: number;
  price: Kurus;
}
export interface Extra {
  name: string;
  price: Kurus;
}

export interface Rental {
  id: ID;
  no: number;
  kind: 'rental' | 'sale';
  customerId: ID;
  /** Satışta 'out' teslim edildi demektir; 'returned' yalnızca kiralamada olur. */
  status: RentalStatus;
  eventDate: DayKey;
  pickup: DayKey;
  returnDue: DayKey;
  returnedOn?: DayKey;
  /** Bakımın bittiği gün; bu günden itibaren ürün yeniden müsaittir. */
  careDone?: DayKey;
  delivery: 'store' | 'cargo';
  lines: RentalLine[];
  extras: Extra[];
  discount: Kurus;
  /** Müşteriden istenen güvence bedeli (gelir değildir, iade edilir). */
  deposit: Kurus;
  lateFee: Kurus;
  damageFee: Kurus;
  damageNote: string;
  note: string;
  signature?: string;
  signedAt?: DayKey;
  createdAt: DayKey;
}

export type EntryKind = 'income' | 'refund' | 'expense' | 'deposit_in' | 'deposit_out';
export const METHODS = { cash: 'Nakit', card: 'Kart', transfer: 'Havale' } as const;
/** 'offset': depozitodan mahsup; kasaya para girip çıkmaz. */
export type Method = keyof typeof METHODS | 'offset';

export interface Entry {
  id: ID;
  date: DayKey;
  kind: EntryKind;
  amount: Kurus;
  method: Method;
  category: string;
  note: string;
  rentalId?: ID;
  appointmentId?: ID;
  jobId?: ID;
}

export const APPOINTMENT_TYPES = {
  fitting: 'Prova',
  service: 'Saç / makyaj',
  alteration: 'Tadilat',
  visit: 'Görüşme',
} as const;
export type AppointmentType = keyof typeof APPOINTMENT_TYPES;

export interface Appointment {
  id: ID;
  type: AppointmentType;
  title: string;
  date: DayKey;
  /** 'SS:DD' */
  time: string;
  minutes: number;
  customerId?: ID;
  staffId?: ID;
  rentalId?: ID;
  price: Kurus;
  note: string;
  done: boolean;
}

export interface Staff {
  id: ID;
  name: string;
  role: string;
  /** Yaptığı işin fiyatından aldığı yüzde. */
  commission: number;
}

export const PANELS = ['gelinlik', 'salon', 'foto', 'organizasyon', 'kuafor'] as const;
export type PanelKey = (typeof PANELS)[number];
/** Gelinlik paneli kiralama kayıtlarıyla çalışır; diğer dördü iş kayıtlarıyla. */
export type JobPanel = Exclude<PanelKey, 'gelinlik'>;

export interface JobLine {
  id: ID;
  name: string;
  qty: number;
  price: Kurus;
  /** Tedarikçiye ya da taşerona ödenecek tutar. */
  cost: Kurus;
  supplier: string;
  /** Fiyat ve maliyet kişi başıysa davetli sayısıyla çarpılır. */
  perGuest: boolean;
}
export interface JobTask {
  id: ID;
  text: string;
  /** İş gününden kaç gün önce bitmeli; iş kayarsa görev de kayar. */
  before: number;
  done: boolean;
}
export interface Installment {
  id: ID;
  date: DayKey;
  amount: Kurus;
}
export type Session = 'day' | 'evening' | 'full';

export interface Job {
  id: ID;
  no: number;
  panel: JobPanel;
  type: string;
  customerId: ID;
  /** Panelin aşamalarından biri; bkz. panels.ts */
  stage: string;
  date: DayKey;
  endDate: DayKey;
  /** 'SS:DD' */
  time: string;
  minutes: number;
  session: Session;
  resourceId?: ID;
  staffIds: ID[];
  guests: number;
  optionUntil?: DayKey;
  deliverDue?: DayKey;
  lines: JobLine[];
  equipment: { resourceId: ID; qty: number }[];
  tasks: JobTask[];
  plan: Installment[];
  fields: Record<string, string>;
  discount: Kurus;
  note: string;
  signature?: string;
  signedAt?: DayKey;
  createdAt: DayKey;
}

/** Fiyat listesi: menü, çekim paketi, saç. */
export interface Service {
  id: ID;
  panel: JobPanel;
  name: string;
  price: Kurus;
  cost: Kurus;
  minutes: number;
  perGuest: boolean;
}

/** Salon (kapasite kişi sayısıdır) ya da organizasyon ekipmanı (kapasite adettir). */
export interface Resource {
  id: ID;
  panel: 'salon' | 'organizasyon';
  name: string;
  capacity: number;
  note: string;
}

export interface Settings {
  panel: PanelKey | null;
  ownerName: string;
  email: string;
  city: string;
  shopName: string;
  phone: string;
  address: string;
  prepDays: number;
  careDays: number;
  cargoDays: number;
  lateFeePerDay: Kurus;
  terms: string;
  reminders: boolean;
  onboarded: boolean;
  /** Örnek kayıtlarla geziliyor; buluta gönderilmez. */
  demo: boolean;
}

export interface ShopData {
  products: Product[];
  maintenance: Maintenance[];
  customers: Customer[];
  rentals: Rental[];
  entries: Entry[];
  appointments: Appointment[];
  staff: Staff[];
  jobs: Job[];
  services: Service[];
  resources: Resource[];
  settings: Settings;
}

export const DEFAULT_TERMS = [
  'Kiralanan ürün, yukarıda yazılı iade tarihinde ve teslim alındığı haliyle geri verilir.',
  'Geç iadede her gün için sözleşmede yazılı gecikme bedeli uygulanır.',
  'Leke, yırtık, eksik parça ve kayıp halinde onarım ya da ürün bedeli müşteriden alınır; önce depozitodan düşülür.',
  'Ürün müşteri tarafından yıkanmaz, ütülenmez ve üzerinde değişiklik yapılmaz.',
  'Müşteri bilgileri yalnızca bu kiralamanın yürütülmesi için saklanır.',
].join('\n');

export const EMPTY_DATA: ShopData = {
  products: [],
  maintenance: [],
  customers: [],
  rentals: [],
  entries: [],
  appointments: [],
  staff: [],
  jobs: [],
  services: [],
  resources: [],
  settings: {
    panel: null,
    ownerName: '',
    email: '',
    city: '',
    shopName: '',
    phone: '',
    address: '',
    prepDays: 1,
    careDays: 2,
    cargoDays: 2,
    lateFeePerDay: 50000,
    terms: DEFAULT_TERMS,
    reminders: false,
    onboarded: false,
    demo: false,
  },
};
