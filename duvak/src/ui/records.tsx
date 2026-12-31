import { useMemo, type ReactNode } from 'react';
import { Platform, Switch, View } from 'react-native';
import { shortDay } from '../domain/dates';
import { whatsappUrl } from '../domain/messages';
import { APPOINTMENT_TYPES, METHODS, type Appointment, type Customer, type Method, type Product, type Rental, type RentalStatus } from '../domain/types';
import { useNav } from '../nav';
import { openLink } from '../platform/links';
import { useStore } from '../store/useStore';
import { attempt, toast } from './feedback';
import { ProductPhoto } from './Garment';
import { css, ListRow, Segmented, T, Tag } from './kit';
import { statusColor, useTheme, type Theme } from './theme';

export function useLookups() {
  const products = useStore((s) => s.products);
  const customers = useStore((s) => s.customers);
  const staff = useStore((s) => s.staff);
  return useMemo(() => ({
    products: new Map(products.map((p) => [p.id, p])),
    customers: new Map(customers.map((c) => [c.id, c])),
    staff: new Map(staff.map((m) => [m.id, m])),
  }), [products, customers, staff]);
}

export const itemsLabel = (r: Rental, products: Map<string, Product>) =>
  r.lines.map((l) => `${products.get(l.productId)?.name ?? 'Silinmiş ürün'}${l.qty > 1 ? ` × ${l.qty}` : ''}`).join(', ');

export const productSub = (p: Product) => [p.code, /^\d/.test(p.size) ? `${p.size} beden` : p.size, p.color].filter(Boolean).join(', ');

export function rentalStatus(r: Pick<Rental, 'status' | 'kind'>, t: Theme): { label: string; color: string } {
  const map: Record<RentalStatus, { label: string; color: string }> = {
    reserved: { label: 'Rezerve', color: t.primary },
    preparing: { label: 'Hazırlanıyor', color: statusColor(t, 'prep') },
    out: r.kind === 'sale' ? { label: 'Teslim edildi', color: statusColor(t, 'free') } : { label: 'Kirada', color: statusColor(t, 'rented') },
    returned: { label: 'İade alındı', color: statusColor(t, 'free') },
    cancelled: { label: 'İptal', color: statusColor(t, 'sold') },
  };
  return map[r.status];
}

export const rentalDates = (r: Rental) => (r.kind === 'sale' ? `Satış, ${shortDay(r.pickup)}` : `${shortDay(r.pickup)} – ${shortDay(r.returnedOn ?? r.returnDue)}`);

export function RentalRow({ rental, right, last, sub }: { rental: Rental; right?: ReactNode; last?: boolean; sub?: string }) {
  const nav = useNav();
  const t = useTheme();
  const { products, customers } = useLookups();
  const product = products.get(rental.lines[0]?.productId ?? '');
  const status = rentalStatus(rental, t);
  return (
    <ListRow
      left={product && <ProductPhoto product={product} />}
      title={customers.get(rental.customerId)?.name ?? 'Silinmiş müşteri'}
      sub={`${itemsLabel(rental, products)}\n${sub ?? rentalDates(rental)}`}
      right={right ?? <Tag color={status.color} label={status.label} />}
      onPress={() => nav.navigate('Rental', { id: rental.id })}
      last={last}
    />
  );
}

export function AppointmentRow({ item, last }: { item: Appointment; last?: boolean }) {
  const nav = useNav();
  const t = useTheme();
  const { customers, staff } = useLookups();
  const person = staff.get(item.staffId ?? '')?.name;
  const customer = customers.get(item.customerId ?? '')?.name;
  return (
    <ListRow
      left={
        <View style={{ width: 54 }}>
          <T w={700} style={{ fontVariant: ['tabular-nums'] }} c={item.done ? t.sub : t.primary}>{item.time}</T>
          <T s={13} c={t.sub}>{item.minutes} dk</T>
        </View>
      }
      title={item.title || APPOINTMENT_TYPES[item.type]}
      sub={[customer, APPOINTMENT_TYPES[item.type]].filter(Boolean).join(', ')}
      right={
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {person && <View style={{ backgroundColor: t.primarySoft, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 3 }}><T s={14} w={600} c={t.primary}>{person}</T></View>}
          {item.done && <T s={13} c={t.good}>Tamamlandı</T>}
        </View>
      }
      onPress={() => nav.navigate('AppointmentForm', { id: item.id })}
      last={last}
    />
  );
}

export function ToggleRow({ title, sub, value, onChange }: { title: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={[css.row, { gap: 12, minHeight: 52 }]}>
      <View style={{ flex: 1 }}>
        <T w={500}>{title}</T>
        {sub && <T s={14} c={t.sub}>{sub}</T>}
      </View>
      <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ true: t.primary, false: t.line }} thumbColor={t.dark ? '#22132A' : '#FFFFFF'} ios_backgroundColor={t.line} {...(Platform.OS === 'web' ? { activeThumbColor: t.onPrimary } : {})} />
    </View>
  );
}

export const MethodPicker = ({ value, onChange }: { value: Exclude<Method, 'offset'>; onChange: (m: Exclude<Method, 'offset'>) => void }) => (
  <Segmented value={value} onChange={onChange} options={Object.entries(METHODS) as [Exclude<Method, 'offset'>, string][]} />
);

export async function sendWhatsapp(customer: Customer, text: string): Promise<void> {
  const url = whatsappUrl(customer.phone, text);
  if (!url) return toast('Telefon numarası eksik ya da hatalı');
  await attempt(() => openLink(url), 'WhatsApp açılamadı');
}

/** Türkçe büyük/küçük harf kurallarıyla arar: 'İ' ile 'i', 'I' ile 'ı' eşleşir. */
export const matches = (query: string, ...fields: (string | number | undefined)[]) => {
  const fold = (s: string) => s.toLocaleLowerCase('tr');
  const text = fold(fields.filter((f) => f !== undefined).join(' '));
  return fold(query).split(/\s+/).every((word) => text.includes(word));
};
