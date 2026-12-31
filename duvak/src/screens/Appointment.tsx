import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { staffClashes } from '../domain/agenda';
import { minutesOf, timeOf, today } from '../domain/dates';
import { appointmentMessage } from '../domain/messages';
import { APPOINTMENT_TYPES, type Appointment, type AppointmentType, type Kurus, type Method } from '../domain/types';
import { useNav, useParams } from '../nav';
import { successFeedback } from '../platform/haptics';
import { newId, useStore } from '../store/useStore';
import { confirm, toast } from '../ui/feedback';
import { Check, ChevronRight, Message, Plus, Trash } from '../ui/icons';
import { Button, Chip, ChipScroll, DayField, Field, GAP, ListRow, MoneyField, Notice, Page, Section, Sheet, T, Wrap } from '../ui/kit';
import { itemsLabel, MethodPicker, sendWhatsapp, ToggleRow, useLookups } from '../ui/records';
import { useTheme } from '../ui/theme';
import { CustomerSheet } from './RentalForm';

const TITLES: Record<AppointmentType, string[]> = {
  fitting: ['İlk prova', 'İkinci prova', 'Son prova'],
  service: ['Gelin saçı', 'Gelin makyajı', 'Saç', 'Makyaj', 'Saç ve makyaj'],
  alteration: ['Boy kısaltma', 'Bel daraltma', 'Kol', 'Fermuar'],
  visit: ['Gelinlik seçimi', 'Abiye seçimi', 'Ölçü alma'],
};
const HOURS = Array.from({ length: 27 }, (_, i) => timeOf(8 * 60 + i * 30));
const LENGTHS = [30, 45, 60, 90, 120, 180];

export function AppointmentFormScreen() {
  const t = useTheme();
  const nav = useNav();
  const params = useParams<'AppointmentForm'>();
  const { appointments, staff, rentals, entries, settings, put, patch, remove, addEntry } = useStore();
  const { customers, products } = useLookups();
  const old = appointments.find((a) => a.id === params?.id);
  const [a, setA] = useState<Appointment>(() => old ?? {
    id: newId(), type: 'fitting', title: '', date: params?.date ?? today(), time: '11:00', minutes: 45, price: 0, note: '', done: false,
    customerId: params?.customerId, rentalId: params?.rentalId,
  });
  const [price, setPrice] = useState<Kurus | null>(a.price);
  const [picking, setPicking] = useState(false);
  const [closing, setClosing] = useState(false);
  const change = (c: Partial<Appointment>) => setA((x) => ({ ...x, ...c }));
  const clashes = staffClashes(appointments, a);
  const customer = customers.get(a.customerId ?? '');
  const rental = rentals.find((r) => r.id === a.rentalId);
  const open = rentals.filter((r) => r.customerId === a.customerId && r.status !== 'cancelled' && r.status !== 'returned');

  const ready = (): Appointment | null => (price === null ? null : { ...a, price, title: a.title.trim() || APPOINTMENT_TYPES[a.type], note: a.note.trim() });
  const save = () => {
    const item = ready();
    if (!item) return toast('Tutarı kontrol et');
    const write = () => { put('appointments', item); nav.goBack(); toast('Randevu kaydedildi'); };
    if (clashes.length && !item.done)
      return confirm({ title: 'Personel o saatte dolu', body: clashes.map((c) => `${c.time} ${c.title}`).join('\n'), action: 'Yine de kaydet', onYes: write });
    write();
  };
  const reopen = () => {
    entries.filter((e) => e.appointmentId === a.id).forEach((e) => remove('entries', e.id));
    patch('appointments', a.id, { done: false });
    change({ done: false });
    toast('Randevu yeniden açıldı');
  };

  return (
    <Page footer={
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {old && !a.done && <Button title="Tamamlandı" kind="soft" icon={Check} style={{ flex: 1 }} onPress={() => (ready() ? setClosing(true) : toast('Tutarı kontrol et'))} />}
        <Button title="Kaydet" style={{ flex: 1 }} onPress={save} />
      </View>
    }>
      {a.done && <Notice tone="good"><T w={600} c={t.good}>Bu randevu tamamlandı.</T><Button small kind="plain" title="Yeniden aç" style={{ alignSelf: 'flex-start' }} onPress={reopen} /></Notice>}
      <Section title="Tür" gap={12}>
        <Wrap>{(Object.keys(APPOINTMENT_TYPES) as AppointmentType[]).map((k) => <Chip key={k} label={APPOINTMENT_TYPES[k]} on={a.type === k} onPress={() => change({ type: k, title: '' })} />)}</Wrap>
        <Field label="Başlık" value={a.title} onChangeText={(title) => change({ title })} placeholder={APPOINTMENT_TYPES[a.type]} />
        <ChipScroll>{TITLES[a.type].map((x) => <Chip key={x} label={x} on={a.title === x} onPress={() => change({ title: x })} />)}</ChipScroll>
      </Section>

      <Section title="Müşteri" gap={0}>
        {customer
          ? <ListRow title={customer.name} sub={customer.phone} right={<ChevronRight size={20} color={t.sub} />} onPress={() => setPicking(true)} last />
          : <Button title="Müşteri seç" kind="soft" icon={Plus} onPress={() => setPicking(true)} />}
        {open.length > 0 && (
          <View style={{ gap: 8, paddingTop: 8 }}>
            <T s={14} c={t.sub}>Bağlı kiralama</T>
            <Wrap>{open.map((r) => <Chip key={r.id} label={`${r.no}, ${itemsLabel(r, products)}`} on={a.rentalId === r.id} onPress={() => change({ rentalId: a.rentalId === r.id ? undefined : r.id })} />)}</Wrap>
          </View>
        )}
      </Section>

      <Section title="Zaman" gap={12}>
        <DayField label="Gün" value={a.date} onChange={(date) => change({ date })} />
        <T s={14} w={500} c={t.sub}>Saat</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -GAP }} contentContainerStyle={{ gap: 8, paddingHorizontal: GAP }} contentOffset={{ x: Math.max(0, (minutesOf(a.time) - 8 * 60) / 30 - 1) * 78, y: 0 }}>
          {(HOURS.includes(a.time) ? HOURS : [...HOURS, a.time].sort()).map((h) => <Chip key={h} label={h} on={a.time === h} onPress={() => change({ time: h })} />)}
        </ScrollView>
        <T s={14} w={500} c={t.sub}>Süre</T>
        <ChipScroll>{(LENGTHS.includes(a.minutes) ? LENGTHS : [...LENGTHS, a.minutes].sort((x, y) => x - y)).map((n) => <Chip key={n} label={n < 60 ? `${n} dk` : `${String(n / 60).replace('.', ',')} saat`} on={a.minutes === n} onPress={() => change({ minutes: n })} />)}</ChipScroll>
      </Section>

      <Section title="Personel" gap={10}>
        {staff.length
          ? <Wrap>{staff.map((s) => <Chip key={s.id} label={s.role ? `${s.name}, ${s.role}` : s.name} on={a.staffId === s.id} onPress={() => change({ staffId: a.staffId === s.id ? undefined : s.id })} />)}</Wrap>
          : <Button title="Personel ekle" kind="soft" icon={Plus} onPress={() => nav.navigate('Staff')} />}
        {clashes.length > 0 && !a.done && <Notice tone="warn"><T w={600} c={t.warnInk}>O saatte başka işi var: {clashes.map((c) => `${c.time} ${c.title}`).join(', ')}</T></Notice>}
      </Section>

      <MoneyField label="Ücret" value={price} onChange={setPrice} />
      <Field label="Not" value={a.note} onChangeText={(note) => change({ note })} multiline />
      {old && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {customer && !a.done && <Button title="Hatırlat" kind="soft" icon={Message} style={{ flex: 1 }} onPress={() => void sendWhatsapp(customer, appointmentMessage(ready() ?? a, customer, settings))} />}
          <Button title="Sil" kind="danger" icon={Trash} style={{ flex: 1 }} onPress={() => confirm({ title: 'Randevu silinsin mi?', body: a.done ? 'Kasaya yazılmış ödemesi varsa kasada kalır.' : undefined, action: 'Sil', danger: true, onYes: () => { remove('appointments', a.id); nav.goBack(); } })} />
        </View>
      )}
      <CustomerSheet open={picking} onClose={() => setPicking(false)} onPick={(c) => { change({ customerId: c.id, ...(c.id !== a.customerId ? { rentalId: undefined } : {}) }); setPicking(false); }} />
      {closing && <CloseSheet
        price={price!}
        inRental={!!rental?.extras.some((e) => e.name === (ready()?.title ?? ''))}
        onClose={() => setClosing(false)}
        onDone={(method) => {
          const item = ready()!;
          put('appointments', { ...item, done: true });
          if (method && item.price > 0) addEntry({ date: today(), kind: 'income', amount: item.price, method, category: 'Hizmet', note: [item.title, customer?.name].filter(Boolean).join(', '), appointmentId: item.id });
          successFeedback();
          nav.goBack();
          toast('Randevu tamamlandı');
        }}
      />}
    </Page>
  );
}

function CloseSheet({ price, inRental, onClose, onDone }: { price: Kurus; inRental: boolean; onClose: () => void; onDone: (method: Exclude<Method, 'offset'> | null) => void }) {
  const t = useTheme();
  const [paid, setPaid] = useState(price > 0 && !inRental);
  const [method, setMethod] = useState<Exclude<Method, 'offset'>>('cash');
  return (
    <Sheet open title="Randevuyu tamamla" onClose={onClose}>
      {price > 0 && <ToggleRow title="Ücreti kasaya yaz" sub={inRental ? 'Bu hizmet kiralamanın hesabında zaten var.' : undefined} value={paid} onChange={setPaid} />}
      {paid && <MethodPicker value={method} onChange={setMethod} />}
      {price === 0 && <T c={t.sub}>Bu randevu için ücret girilmedi.</T>}
      <Button title="Tamamla" onPress={() => onDone(paid ? method : null)} />
    </Sheet>
  );
}
