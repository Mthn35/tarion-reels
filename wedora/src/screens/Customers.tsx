import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { today } from '../domain/dates';
import { jobMoney } from '../domain/jobs';
import { JOBS } from '../domain/panels';
import { rentalMoney } from '../domain/finance';
import { whatsappNumber } from '../domain/messages';
import { money, sum } from '../domain/money';
import { MEASURES, type Customer, type MeasureKey } from '../domain/types';
import { useNav, useParams } from '../nav';
import { openLink } from '../platform/links';
import { newId, useStore } from '../store/useStore';
import { attempt, confirm, toast } from '../ui/feedback';
import { Message, Pencil, Phone, Plus, Trash } from '../ui/icons';
import { Button, css, Empty, Field, ListRow, Page, SearchField, Section, T } from '../ui/kit';
import { AppointmentRow, matches, RentalRow, sendWhatsapp } from '../ui/records';
import { useTheme } from '../ui/theme';
import { JobRow } from './jobs/shared';

export function CustomersScreen() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { customers, rentals, jobs, entries, settings } = useStore();
  const [query, setQuery] = useState('');
  const rows = useMemo(() => customers
    .filter((c) => matches(query, c.name, c.phone, c.phone.replace(/\D/g, ''), c.instagram))
    .map((c) => {
      const own = rentals.filter((r) => r.customerId === c.id && r.status !== 'cancelled');
      const work = jobs.filter((j) => j.customerId === c.id && j.panel === settings.panel && j.stage !== 'cancelled');
      return settings.panel === 'gelinlik'
        ? { c, count: own.length, owed: sum(own, (r) => Math.max(0, rentalMoney(r, entries).balance)) }
        : { c, count: work.length, owed: sum(work, (j) => Math.max(0, jobMoney(j, entries).balance)) };
    })
    .sort((a, b) => a.c.name.localeCompare(b.c.name, 'tr')), [customers, rentals, jobs, entries, settings.panel, query]);
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 12, paddingBottom: 8 }]}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <T s={28} w={700} accessibilityRole="header">Müşteriler</T>
          <Button small title="Ekle" icon={Plus} onPress={() => nav.navigate('CustomerForm')} />
        </View>
        {customers.length > 0 && <SearchField label="Ad ya da telefon ara" value={query} onChange={setQuery} />}
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[css.page, { paddingBottom: 32 }]}
        renderItem={({ item, index }) => (
          <ListRow
            title={item.c.name}
            sub={[item.c.phone, item.count ? `${item.count} işlem` : ''].filter(Boolean).join(', ')}
            right={item.owed > 0 && <View style={{ alignItems: 'flex-end' }}><T w={600}>{money(item.owed)}</T><T s={13} c={t.sub}>borç</T></View>}
            onPress={() => nav.navigate('Customer', { id: item.c.id })}
            last={index === rows.length - 1}
          />
        )}
        ListEmptyComponent={customers.length
          ? <Empty title="Müşteri bulunamadı" body="Başka bir ad ya da numara dene." />
          : <Empty title="Henüz müşteri yok" body="Müşteri kartında iletişim, geçmiş işler ve borç bir arada durur." action={<Button title="Müşteri ekle" icon={Plus} onPress={() => nav.navigate('CustomerForm')} />} />}
      />
    </View>
  );
}

export function CustomerScreen() {
  const t = useTheme();
  const nav = useNav();
  const { id } = useParams<'Customer'>();
  const { customers, rentals, jobs, entries, appointments, settings, remove } = useStore();
  const c = customers.find((x) => x.id === id);
  if (!c) return <Page><Empty title="Müşteri bulunamadı" body="Bu kayıt silinmiş olabilir." /></Page>;
  const own = rentals.filter((r) => r.customerId === id).sort((a, b) => b.pickup.localeCompare(a.pickup));
  const upcoming = appointments.filter((a) => a.customerId === id && !a.done && a.date >= today()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const dress = settings.panel === 'gelinlik';
  const config = settings.panel && settings.panel !== 'gelinlik' ? JOBS[settings.panel] : null;
  const work = jobs.filter((j) => j.customerId === id && j.panel === settings.panel).sort((a, b) => b.date.localeCompare(a.date));
  const owed = dress ? sum(own, (r) => Math.max(0, rentalMoney(r, entries).balance)) : sum(work, (j) => Math.max(0, jobMoney(j, entries).balance));
  const measures = (Object.keys(MEASURES) as MeasureKey[]).filter((k) => c.measures[k]);
  const linked = own.length > 0 || jobs.some((j) => j.customerId === id) || appointments.some((a) => a.customerId === id);
  return (
    <Page footer={<Button title={config?.newTitle ?? 'Yeni kiralama'} icon={Plus} onPress={() => (dress ? nav.navigate('RentalForm', { customerId: id }) : nav.navigate('JobForm', { customerId: id }))} />}>
      <View style={{ gap: 4 }}>
        <T s={26} w={700}>{c.name}</T>
        <T c={t.sub}>{[c.phone, c.instagram && `@${c.instagram}`].filter(Boolean).join(', ') || 'Telefon girilmedi'}</T>
        {owed > 0 && <T w={600} c={t.danger}>{money(owed)} borcu var</T>}
      </View>
      {!!c.phone && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="WhatsApp" kind="soft" icon={Message} style={{ flex: 1 }} onPress={() => void sendWhatsapp(c, `Merhaba ${c.name.split(' ')[0]},`)} />
          <Button title="Ara" kind="soft" icon={Phone} style={{ flex: 1 }} onPress={() => void attempt(() => openLink(`tel:+${whatsappNumber(c.phone) ?? c.phone.replace(/\D/g, '')}`), 'Arama açılamadı')} />
        </View>
      )}
      {dress && <Section title="Ölçüler" action={<Button small kind="plain" title="Düzenle" onPress={() => nav.navigate('CustomerForm', { id })} />}>
        {measures.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
            {measures.map((k) => <View key={k} style={{ width: '25%' }}><T s={14} c={t.sub}>{MEASURES[k]}</T><T s={19} w={600}>{c.measures[k]}</T></View>)}
          </View>
        ) : <T c={t.sub}>Ölçü girilmedi.</T>}
      </Section>}
      {!!c.note && <Section title="Not"><T>{c.note}</T></Section>}
      {dress && upcoming.length > 0 && <Section title="Yaklaşan randevular" gap={0}>{upcoming.map((a, i) => <AppointmentRow key={a.id} item={a} last={i === upcoming.length - 1} />)}</Section>}
      <Section title="İşlemler" gap={0}>
        {!(dress ? own : work).length && <T c={t.sub}>Henüz işlem yok.</T>}
        {dress ? own.map((r, i) => <RentalRow key={r.id} rental={r} last={i === own.length - 1} />) : work.map((j, i) => <JobRow key={j.id} job={j} last={i === work.length - 1} />)}
      </Section>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Düzenle" kind="soft" icon={Pencil} style={{ flex: 1 }} onPress={() => nav.navigate('CustomerForm', { id })} />
        {!linked && <Button title="Sil" kind="danger" icon={Trash} style={{ flex: 1 }} onPress={() => confirm({ title: 'Müşteri silinsin mi?', body: 'Bu işlem geri alınamaz.', action: 'Sil', danger: true, onYes: () => { nav.goBack(); remove('customers', id); } })} />}
      </View>
    </Page>
  );
}

export function CustomerFormScreen() {
  const nav = useNav();
  const id = useParams<'CustomerForm'>()?.id;
  const { customers, put, settings } = useStore();
  const old = customers.find((c) => c.id === id);
  const [c, setC] = useState<Customer>(() => old ?? { id: newId(), name: '', phone: '', instagram: '', note: '', measures: {}, createdAt: today() });
  const [tried, setTried] = useState(false);
  const change = (x: Partial<Customer>) => setC((v) => ({ ...v, ...x }));
  const phoneBad = !!c.phone.trim() && !whatsappNumber(c.phone);
  const save = () => {
    setTried(true);
    if (!c.name.trim() || phoneBad) return;
    put('customers', { ...c, name: c.name.trim(), phone: c.phone.trim(), instagram: c.instagram.trim().replace(/^@/, '') });
    toast(old ? 'Müşteri güncellendi' : 'Müşteri eklendi');
    nav.goBack();
  };
  return (
    <Page footer={<Button title="Kaydet" onPress={save} />}>
      <Section gap={14}>
        <Field label="Ad soyad" value={c.name} onChangeText={(name) => change({ name })} autoComplete="off" error={tried && !c.name.trim() ? 'Ad yaz' : null} />
        <Field label="Telefon" value={c.phone} onChangeText={(phone) => change({ phone })} keyboardType="phone-pad" placeholder="05xx xxx xx xx" error={tried && phoneBad ? 'Numara eksik görünüyor' : null} />
        <Field label="Instagram" value={c.instagram} onChangeText={(instagram) => change({ instagram })} autoCapitalize="none" autoCorrect={false} />
      </Section>
      {settings.panel === 'gelinlik' && <Section title="Ölçüler (cm)">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 12 }}>
          {(Object.keys(MEASURES) as MeasureKey[]).map((k) => (
            <View key={k} style={{ width: '33.33%', paddingHorizontal: 5 }}>
              <Field label={MEASURES[k]} value={c.measures[k] ?? ''} keyboardType="decimal-pad" maxLength={6} onChangeText={(v) => change({ measures: { ...c.measures, [k]: v } })} />
            </View>
          ))}
        </View>
      </Section>}
      <Field label="Not" value={c.note} onChangeText={(note) => change({ note })} multiline />
    </Page>
  );
}
