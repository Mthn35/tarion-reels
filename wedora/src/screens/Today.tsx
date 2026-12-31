import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { agendaFor } from '../domain/agenda';
import { diffDays, longDay, relativeDay, today } from '../domain/dates';
import { rentalMoney } from '../domain/finance';
import { money, sum } from '../domain/money';
import { useNav } from '../nav';
import { useStore } from '../store/useStore';
import { ChevronRight, Plus, Scan, SettingsIcon } from '../ui/icons';
import { Button, css, Empty, IconButton, ListRow, Section, T } from '../ui/kit';
import { AppointmentRow, RentalRow } from '../ui/records';
import { SyncNote } from './Account';
import { useTheme } from '../ui/theme';

const VEIL = Array.from({ length: 9 }, (_, i) => `M${300 + i * 5} -10C${250 + i * 14} 70 ${150 + i * 26} 120 ${90 + i * 42} 260`).join('');

export function TodayScreen() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const now = today();
  const { rentals, appointments, settings, entries, products } = useStore();
  const a = useMemo(() => agendaFor({ rentals, appointments, settings }, now, now), [rentals, appointments, settings, now]);
  const owed = useMemo(() => sum(rentals, (r) => Math.max(0, rentalMoney(r, entries).balance)), [rentals, entries]);
  const figures = [['Teslim', a.pickups.length], ['İade', a.returns.length], ['Randevu', a.appointments.length], ['Geciken', a.overdue.length]] as const;
  const quiet = figures.every(([, n]) => n === 0) && a.toPrepare.length === 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={{ backgroundColor: t.field, paddingTop: insets.top + 8, paddingBottom: 22, overflow: 'hidden' }}>
        <Svg style={{ position: 'absolute', right: 0, top: 0 }} width={420} height={260} viewBox="0 0 420 260">
          <Path d={VEIL} stroke={t.fieldLine} strokeWidth={1.2} fill="none" />
        </Svg>
        <View style={css.page}>
          <View style={[css.row, { justifyContent: 'space-between', marginRight: -10 }]}>
            <T s={15} w={500} c={t.onFieldSub} numberOfLines={1} style={{ flex: 1 }}>{settings.shopName}</T>
            <IconButton icon={Scan} label="Etiket okut" color={t.onField} onPress={() => nav.navigate('Scan')} />
            <IconButton icon={SettingsIcon} label="Ayarlar" color={t.onField} onPress={() => nav.navigate('Settings')} />
          </View>
          <T s={30} w={700} c={t.onField} accessibilityRole="header" style={{ marginTop: 6 }}>{longDay(now)}</T>
          <SyncNote color={t.onFieldSub} />
          <View style={{ flexDirection: 'row', marginTop: 20 }}>
            {figures.map(([label, n]) => (
              <View key={label} style={{ flex: 1 }}>
                <T s={34} w={700} c={t.onField} style={{ fontVariant: ['tabular-nums'], opacity: n ? 1 : 0.55 }}>{n}</T>
                <T s={14} w={500} c={t.onFieldSub}>{label}</T>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={[css.page, { gap: 26, paddingTop: 18 }]}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Yeni kiralama" icon={Plus} style={{ flex: 1.3 }} onPress={() => nav.navigate('RentalForm')} />
          <Button title="Randevu" kind="soft" icon={Plus} style={{ flex: 1 }} onPress={() => nav.navigate('AppointmentForm')} />
        </View>

        {products.length === 0 ? (
          <Empty title="Önce ürünlerini ekle" body="Ürünleri ekledikten sonra tarih seçip kiralama açabilirsin. Çakışan tarihleri uygulama kendisi yakalar." action={<Button title="Ürün ekle" icon={Plus} onPress={() => nav.navigate('ProductForm')} />} />
        ) : quiet ? (
          <Empty title="Bugün iş yok" body="Bugün için teslim, iade ya da randevu görünmüyor." />
        ) : null}

        {a.overdue.length > 0 && (
          <Section title="Geciken iadeler" gap={0}>
            {a.overdue.map((r, i) => (
              <RentalRow key={r.id} rental={r} last={i === a.overdue.length - 1} sub={`${diffDays(r.returnDue, now)} gün gecikti`} right={<Button small kind="danger" title="İade al" onPress={() => nav.navigate('ReturnForm', { id: r.id })} />} />
            ))}
          </Section>
        )}
        {a.pickups.length > 0 && (
          <Section title="Teslim edilecek" gap={0}>
            {a.pickups.map((r, i) => (
              <RentalRow key={r.id} rental={r} last={i === a.pickups.length - 1} sub={`${r.delivery === 'cargo' ? 'Kargoya verilecek, teslim' : 'Teslim'} ${relativeDay(r.pickup, now)}`} />
            ))}
          </Section>
        )}
        {a.returns.length > 0 && (
          <Section title="Bugün dönecek" gap={0}>
            {a.returns.map((r, i) => (
              <RentalRow key={r.id} rental={r} last={i === a.returns.length - 1} sub="Bugün iade" right={<Button small kind="soft" title="İade al" onPress={() => nav.navigate('ReturnForm', { id: r.id })} />} />
            ))}
          </Section>
        )}
        {a.appointments.length > 0 && (
          <Section title="Randevular" gap={0}>
            {a.appointments.map((x, i) => <AppointmentRow key={x.id} item={x} last={i === a.appointments.length - 1} />)}
          </Section>
        )}
        {a.toPrepare.length > 0 && (
          <Section title="Yarına hazırlanacak" gap={0}>
            {a.toPrepare.map((r, i) => <RentalRow key={r.id} rental={r} last={i === a.toPrepare.length - 1} />)}
          </Section>
        )}

        <View>
          <ListRow title="Tüm kiralama ve satışlar" sub={`${rentals.length} kayıt`} right={<ChevronRight size={20} color={t.sub} />} onPress={() => nav.navigate('Rentals')} />
          <ListRow title="Müşterilerden alacak" right={<T w={600} style={{ fontVariant: ['tabular-nums'] }}>{money(owed)}</T>} onPress={() => nav.navigate('Tabs', { screen: 'Cash' })} last />
        </View>
      </View>
    </ScrollView>
  );
}
