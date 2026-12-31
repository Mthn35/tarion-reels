import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STATUS_LABEL, type BlockKind, type Segment } from '../domain/availability';
import { addDays, diffDays, fullDay, longDay, MONTHS, range, shortDay, today, weekdayOf, WEEKDAYS_SHORT } from '../domain/dates';
import { CATEGORIES, type Category, type DayKey, type Product } from '../domain/types';
import { useNav } from '../nav';
import { useIndex, useStore } from '../store/useStore';
import { ChevronLeft, ChevronRight, Plus } from '../ui/icons';
import { Button, Chip, ChipScroll, css, Empty, IconButton, Section, Segmented, StatusTag, T } from '../ui/kit';
import { AppointmentRow, useLookups } from '../ui/records';
import { solidStatus, statusColor, useTheme } from '../ui/theme';

const NAME = 104;
const LANE = 30;
/** Dar bloklara sığan kısa adlar. */
const SHORT: Partial<Record<BlockKind, string>> = { prep: 'Hazırlık', care: 'Bakım', cargo: 'Kargo' };

export function CalendarScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<'products' | 'appointments'>('products');
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 12, paddingBottom: 10 }]}>
        <T s={28} w={700} accessibilityRole="header">Takvim</T>
        <Segmented value={view} onChange={setView} options={[['products', 'Ürünler'], ['appointments', 'Randevular']]} />
      </View>
      {view === 'products' ? <Timeline /> : <Appointments />}
    </View>
  );
}

function PeriodBar({ title, onMove, onToday }: { title: string; onMove: (n: 1 | -1) => void; onToday: () => void }) {
  return (
    <View style={[css.row, { justifyContent: 'space-between' }]}>
      <T w={600}>{title}</T>
      <View style={css.row}>
        <Button small kind="plain" title="Bugün" onPress={onToday} />
        <IconButton icon={ChevronLeft} label="Önceki" onPress={() => onMove(-1)} />
        <IconButton icon={ChevronRight} label="Sonraki" onPress={() => onMove(1)} />
      </View>
    </View>
  );
}

const span = (from: DayKey, to: DayKey) =>
  from.slice(0, 7) === to.slice(0, 7) ? `${+from.slice(8)} – ${+to.slice(8)} ${MONTHS[+to.slice(5, 7) - 1]}` : `${shortDay(from)} – ${shortDay(to)}`;

function Timeline() {
  const t = useTheme();
  const now = today();
  const { width } = useWindowDimensions();
  // Gün başlıkları dar telefonda üst üste binmesin, tablette yer boşa gitmesin.
  const count = width < 360 ? 10 : width < 700 ? 14 : 21;
  const products = useStore((s) => s.products);
  const index = useIndex();
  const [from, setFrom] = useState(addDays(now, -2));
  const [category, setCategory] = useState<Category | null>(null);
  const shown = products.filter((p) => !p.retired && (!category || p.category === category));
  const used = [...new Set(products.filter((p) => !p.retired).map((p) => p.category))];
  const days = range(from, count);

  return (
    <View style={{ flex: 1 }}>
      <View style={[css.page, { gap: 8 }]}>
        {used.length > 1 && (
          <ChipScroll>
            <Chip label="Hepsi" on={!category} onPress={() => setCategory(null)} />
            {used.map((c) => <Chip key={c} label={CATEGORIES[c]} on={category === c} onPress={() => setCategory(c)} />)}
          </ChipScroll>
        )}
        <PeriodBar title={span(from, addDays(from, count - 1))} onMove={(n) => setFrom(addDays(from, n * 7))} onToday={() => setFrom(addDays(now, -2))} />
        <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
          <View style={{ width: NAME }} />
          {days.map((d) => (
            <View key={d} style={{ flex: 1, alignItems: 'center' }}>
              <T s={12} c={weekdayOf(d) > 4 ? t.primary : t.sub} maxFontSizeMultiplier={1}>{WEEKDAYS_SHORT[weekdayOf(d)]}</T>
              <View style={{ borderRadius: 7, minWidth: 20, alignItems: 'center', backgroundColor: d === now ? t.primary : 'transparent' }}>
                <T s={13} w={d === now ? 700 : 500} c={d === now ? t.onPrimary : t.ink} maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>{+d.slice(8)}</T>
              </View>
            </View>
          ))}
        </View>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        contentContainerStyle={[css.page, { paddingBottom: 24 }]}
        renderItem={({ item }) => <TimelineRow product={item} days={days} segments={index.get(item.id) ?? []} />}
        ListEmptyComponent={<Empty title="Takvimde ürün yok" body="Eklediğin ürünlerin dolu ve boş günleri burada görünür." />}
        ListFooterComponent={shown.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 16 }}>
            {(['rented', 'cargo', 'prep', 'care', 'sold'] as BlockKind[]).map((k) => <StatusTag key={k} status={k} />)}
          </View>
        ) : undefined}
      />
    </View>
  );
}

/** Aynı kiralamanın parçaları tek satırda kalır; birden çok adet aynı anda doluysa satırlar alt alta açılır. */
function lanes(segments: Segment[]): Segment[][] {
  const groups = new Map<string, Segment[]>();
  for (const s of segments) {
    const key = s.rentalId ?? s.maintenanceId ?? '';
    const g = groups.get(key);
    if (g) g.push(s);
    else groups.set(key, [s]);
  }
  const blocks = [...groups.values()].map((g) => ({ g, from: g.reduce((a, s) => (s.from < a ? s.from : a), g[0]!.from), to: g.reduce((a, s) => (s.to > a ? s.to : a), g[0]!.to) }))
    .sort((a, b) => a.from.localeCompare(b.from));
  const out: { end: DayKey; list: Segment[] }[] = [];
  for (const b of blocks) {
    const lane = out.find((l) => l.end < b.from);
    if (lane) {
      lane.list.push(...b.g);
      lane.end = b.to;
    } else out.push({ end: b.to, list: [...b.g] });
  }
  return out.map((l) => l.list);
}

function TimelineRow({ product, days, segments }: { product: Product; days: DayKey[]; segments: Segment[] }) {
  const t = useTheme();
  const nav = useNav();
  const { customers } = useLookups();
  const rentals = useStore((s) => s.rentals);
  const now = today();
  const first = days[0]!;
  const last = days[days.length - 1]!;
  const rows = lanes(segments.filter((s) => s.from <= last && s.to >= first));
  const height = Math.max(1, rows.length) * LANE + 18;
  const open = (s: Segment) => (s.rentalId ? nav.navigate('Rental', { id: s.rentalId }) : nav.navigate('Product', { id: product.id }));

  return (
    <View style={{ flexDirection: 'row', height, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }}>
      <Pressable accessibilityRole="button" onPress={() => nav.navigate('Product', { id: product.id })} style={{ width: NAME, justifyContent: 'center', paddingRight: 8 }}>
        <T s={14} w={600} numberOfLines={1} maxFontSizeMultiplier={1.1}>{product.name}</T>
        <T s={13} c={t.sub} numberOfLines={1} maxFontSizeMultiplier={1.1}>{product.size}{product.quantity > 1 ? `, ${product.quantity} adet` : ''}</T>
      </Pressable>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {days.map((d) => (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityLabel={`${product.name}, ${fullDay(d)}, kiralama aç`}
            disabled={d < now}
            onPress={() => nav.navigate('RentalForm', { productId: product.id, pickup: d })}
            style={{ flex: 1, backgroundColor: d === now ? t.primarySoft : weekdayOf(d) > 4 ? t.surface : 'transparent' }}
          />
        ))}
        {rows.map((lane, row) => lane.map((s) => {
          const a = Math.max(0, diffDays(first, s.from));
          const b = Math.min(days.length, diffDays(first, s.to) + 1);
          if (b <= a) return null;
          const strong = s.kind === 'rented' || s.kind === 'sold';
          const rental = strong ? rentals.find((r) => r.id === s.rentalId) : undefined;
          const name = rental && customers.get(rental.customerId)?.name;
          const color = strong ? solidStatus(s.kind) : statusColor(t, s.kind);
          return (
            <Pressable
              key={`${s.rentalId ?? s.maintenanceId}${s.kind}${s.from}`}
              onPress={() => open(s)}
              accessibilityRole="button"
              accessibilityLabel={`${product.name}, ${STATUS_LABEL[s.kind]}, ${shortDay(s.from)}${name ? `, ${name}` : ''}`}
              style={{
                position: 'absolute', top: 9 + row * LANE, height: LANE - 4, left: `${(a / days.length) * 100}%`, width: `${((b - a) / days.length) * 100}%`,
                paddingHorizontal: 1,
              }}
            >
              <View style={{ flex: 1, borderRadius: 7, backgroundColor: strong ? color : `${color}40`, borderWidth: strong ? 0 : 1.5, borderColor: color, justifyContent: 'center', paddingHorizontal: 4, overflow: 'hidden' }}>
                {strong
                  ? <T s={13} w={600} c="#FFFFFF" numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1}>{name?.split(' ')[0] ?? STATUS_LABEL[s.kind]}</T>
                  : b - a > 2 && <T s={13} w={500} numberOfLines={1} ellipsizeMode="clip" maxFontSizeMultiplier={1}>{SHORT[s.kind]}</T>}
              </View>
            </Pressable>
          );
        }))}
      </View>
    </View>
  );
}

function Appointments() {
  const t = useTheme();
  const nav = useNav();
  const now = today();
  const appointments = useStore((s) => s.appointments);
  const staff = useStore((s) => s.staff);
  const [from, setFrom] = useState(now);
  const [person, setPerson] = useState<string | null>(null);
  const days = useMemo(() => range(from, 7).map((d) => ({
    day: d,
    items: appointments.filter((a) => a.date === d && (!person || a.staffId === person)).sort((a, b) => a.time.localeCompare(b.time)),
  })), [appointments, from, person]);
  const full = days.filter((d) => d.items.length);

  return (
    <FlatList
      data={full}
      keyExtractor={(d) => d.day}
      contentContainerStyle={[css.page, { gap: 22, paddingBottom: 32 }]}
      ListHeaderComponent={
        <View style={{ gap: 8 }}>
          {staff.length > 0 && (
            <ChipScroll>
              <Chip label="Herkes" on={!person} onPress={() => setPerson(null)} />
              {staff.map((s) => <Chip key={s.id} label={s.name} on={person === s.id} onPress={() => setPerson(s.id)} />)}
            </ChipScroll>
          )}
          <PeriodBar title={span(from, addDays(from, 6))} onMove={(n) => setFrom(addDays(from, n * 7))} onToday={() => setFrom(now)} />
          <Button title="Randevu ekle" kind="soft" icon={Plus} onPress={() => nav.navigate('AppointmentForm', { date: from < now ? now : from })} />
        </View>
      }
      renderItem={({ item }) => (
        <Section title={item.day === now ? `Bugün, ${longDay(item.day)}` : longDay(item.day)} gap={0}>
          {item.items.map((a, i) => <AppointmentRow key={a.id} item={a} last={i === item.items.length - 1} />)}
        </Section>
      )}
      ListEmptyComponent={<T c={t.sub} center style={{ paddingVertical: 32 }}>Bu hafta randevu yok.</T>}
    />
  );
}
