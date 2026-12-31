import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { buildIndex } from '../domain/availability';
import { today } from '../domain/dates';
import { rentalMoney, settleReturn, type ReturnInput } from '../domain/finance';
import { demoData } from '../domain/seed';
import { isStockTerms, JOBS, PANEL, termsFor } from '../domain/panels';
import { storage } from '../platform/storage';
import { EMPTY_DATA, PANELS, type Entry, type ID, type PanelKey, type Rental, type Settings, type ShopData } from '../domain/types';

type Lists = Omit<ShopData, 'settings'>;
type Item<K extends keyof Lists> = Lists[K][number];

export const newId = (): ID => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface Store extends ShopData {
  put: <K extends keyof Lists>(list: K, item: Item<K>) => void;
  patch: <K extends keyof Lists>(list: K, id: ID, change: Partial<Item<K>>) => void;
  remove: (list: keyof Lists, id: ID) => void;
  setSettings: (change: Partial<Settings>) => void;
  addEntry: (entry: Omit<Entry, 'id'>) => void;
  nextNo: () => number;
  returnRental: (id: ID, input: ReturnInput) => void;
  cancelRental: (id: ID, refund: { amount: number; method: Entry['method'] }) => void;
  cancelJob: (id: ID, refund: { amount: number; method: Entry['method'] }) => void;
  replaceAll: (data: ShopData) => void;
  choosePanel: (panel: PanelKey) => void;
  loadDemo: (panel: PanelKey) => void;
}

export const useBoot = create<{ failed: boolean }>(() => ({ failed: false }));

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...EMPTY_DATA,
      put: (list, item) =>
        set((s) => {
          const rows = s[list] as { id: ID }[];
          const exists = rows.some((r) => r.id === item.id);
          return { [list]: exists ? rows.map((r) => (r.id === item.id ? item : r)) : [...rows, item] } as Partial<Store>;
        }),
      patch: (list, id, change) =>
        set((s) => ({ [list]: (s[list] as { id: ID }[]).map((r) => (r.id === id ? { ...r, ...change } : r)) }) as Partial<Store>),
      remove: (list, id) => set((s) => ({ [list]: (s[list] as { id: ID }[]).filter((r) => r.id !== id) }) as Partial<Store>),
      setSettings: (change) => set((s) => ({ settings: { ...s.settings, ...change } })),
      addEntry: (entry) => set((s) => ({ entries: [...s.entries, { ...entry, id: newId() }] })),
      nextNo: () => [...get().rentals, ...get().jobs].reduce((n, r) => Math.max(n, r.no), 1000) + 1,
      returnRental: (id, input) =>
        set((s) => {
          const r = s.rentals.find((x) => x.id === id);
          if (!r) return {};
          const { offset, refund } = settleReturn(r, s.entries, input);
          const base = { date: input.date, rentalId: id, note: '' };
          const added: Entry[] = [];
          if (offset > 0)
            added.push(
              { ...base, id: newId(), kind: 'deposit_out', amount: offset, method: 'offset', category: 'Depozito', note: 'Borca sayıldı' },
              { ...base, id: newId(), kind: 'income', amount: offset, method: 'offset', category: 'Kiralama', note: 'Depozitodan kesildi' },
            );
          if (refund > 0) added.push({ ...base, id: newId(), kind: 'deposit_out', amount: refund, method: input.method, category: 'Depozito' });
          const change: Partial<Rental> = { status: 'returned', returnedOn: input.date, lateFee: input.lateFee, damageFee: input.damageFee, damageNote: input.damageNote };
          return { rentals: s.rentals.map((x) => (x.id === id ? { ...x, ...change } : x)), entries: [...s.entries, ...added] };
        }),
      cancelRental: (id, refund) =>
        set((s) => {
          const r = s.rentals.find((x) => x.id === id);
          if (!r) return {};
          const { depositHeld } = rentalMoney(r, s.entries);
          const base = { date: today(), rentalId: id, method: refund.method, note: 'İptal' };
          const added: Entry[] = [];
          if (refund.amount > 0) added.push({ ...base, id: newId(), kind: 'refund', amount: refund.amount, category: r.kind === 'sale' ? 'Satış' : 'Kiralama' });
          if (depositHeld > 0) added.push({ ...base, id: newId(), kind: 'deposit_out', amount: depositHeld, category: 'Depozito' });
          return {
            rentals: s.rentals.map((x) => (x.id === id ? { ...x, status: 'cancelled' as const } : x)),
            appointments: s.appointments.filter((a) => a.rentalId !== id || a.done),
            entries: [...s.entries, ...added],
          };
        }),
      cancelJob: (id, refund) =>
        set((s) => {
          const j = s.jobs.find((x) => x.id === id);
          if (!j) return {};
          return {
            jobs: s.jobs.map((x) => (x.id === id ? { ...x, stage: 'cancelled' } : x)),
            entries: refund.amount > 0 ? [...s.entries, { id: newId(), date: today(), kind: 'refund' as const, amount: refund.amount, method: refund.method, category: PANEL[j.panel].income, note: 'İptal', jobId: id }] : s.entries,
          };
        }),
      replaceAll: (data) => set(data),
      // Panel değişince eski panelin kayıtları silinmez; geri dönülünce yerinde durur.
      choosePanel: (panel) =>
        set((s) => ({
          settings: { ...s.settings, panel, ...(isStockTerms(s.settings.terms) ? { terms: termsFor(panel) } : {}) },
          ...(panel !== 'gelinlik' && !s.services.some((x) => x.panel === panel)
            ? { services: [...s.services, ...JOBS[panel].starters.map((x) => ({ id: newId(), panel, name: x.name, price: 0, cost: 0, minutes: x.minutes ?? 0, perGuest: !!x.perGuest }))] }
            : {}),
        })),
      loadDemo: (panel) => set(demoData(today(), panel)),
    }),
    {
      name: 'wedora-v1',
      version: 1,
      storage: createJSONStorage(() => storage),
      partialize: (s) => dataOf(s) as Store,
      onRehydrateStorage: () => (_, error) => useBoot.setState({ failed: !!error }),
      merge: (saved, current) => {
        const data = (saved ?? {}) as Partial<ShopData>;
        // Yeni sürümde eklenen ayarlar eski kayıtlarda yoktur; varsayılanla tamamlanır.
        const settings = { ...current.settings, ...data.settings };
        // Paneller gelmeden önce tek iş gelinlik kiralamaydı.
        if (settings.onboarded && !settings.panel) settings.panel = 'gelinlik';
        // Kaldırılan bir panelle kaydedilmişse kullanıcı yeniden seçer.
        if (settings.panel && !PANELS.includes(settings.panel)) Object.assign(settings, { panel: null, onboarded: false });
        const known = <T extends { panel: PanelKey }>(rows: T[] | undefined) => (rows ?? []).filter((r) => PANELS.includes(r.panel));
        return { ...current, ...data, jobs: known(data.jobs), services: known(data.services), settings };
      },
    },
  ),
);

export const dataOf = (s: ShopData): ShopData => ({
  products: s.products, maintenance: s.maintenance, customers: s.customers, rentals: s.rentals,
  entries: s.entries, appointments: s.appointments, staff: s.staff,
  jobs: s.jobs, services: s.services, resources: s.resources, settings: s.settings,
});

export function useIndex() {
  const products = useStore((s) => s.products);
  const rentals = useStore((s) => s.rentals);
  const maintenance = useStore((s) => s.maintenance);
  const settings = useStore((s) => s.settings);
  const now = today();
  return useMemo(() => buildIndex({ products, rentals, maintenance, settings }, now), [products, rentals, maintenance, settings, now]);
}
