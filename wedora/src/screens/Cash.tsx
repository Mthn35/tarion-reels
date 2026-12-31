import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addMonths, fullDay, monthLabel, monthOf, MONTHS_SHORT, shortDay, today } from '../domain/dates';
import { entriesCsv } from '../domain/documents';
import { cashByMethod, commissions, lastMonths, monthReport, rentalMoney, type MonthReport } from '../domain/finance';
import { jobCommissions, jobMoney } from '../domain/jobs';
import { money, sum } from '../domain/money';
import { METHODS, type Entry, type Kurus, type Method } from '../domain/types';
import { useNav, useParams } from '../nav';
import { shareText } from '../platform/files';
import { newId, useStore } from '../store/useStore';
import { attempt, confirm, toast } from '../ui/feedback';
import { ChevronLeft, ChevronRight, FileText, Plus, Trash } from '../ui/icons';
import { Button, Chip, ChipScroll, css, DayField, Empty, Field, IconButton, ListRow, MoneyField, Page, Section, Segmented, T, Tag } from '../ui/kit';
import { MethodPicker, RentalRow, useLookups } from '../ui/records';
import { useTheme } from '../ui/theme';
import { JobRow } from './jobs/shared';

/** Gelir ve gider renkleri iki temada da renk körlüğü denetiminden geçti. */
const useSeries = () => (useTheme().dark ? { income: '#4A9FE6', expense: '#C9891F' } : { income: '#1F86D6', expense: '#C07A0A' });

export function CashScreen() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const now = monthOf(today());
  const { entries, rentals, appointments, staff, jobs, settings } = useStore();
  const dress = settings.panel === 'gelinlik';
  const { customers } = useLookups();
  const [month, setMonth] = useState(now);
  const [all, setAll] = useState(false);
  const report = useMemo(() => monthReport(entries, month), [entries, month]);
  const history = useMemo(() => lastMonths(entries, month > addMonths(now, -5) ? now : month, 6), [entries, month, now]);
  const till = useMemo(() => cashByMethod(entries), [entries]);
  const owed = useMemo(() => (dress
    ? rentals.map((r) => ({ id: r.id, balance: rentalMoney(r, entries).balance, row: (right: ReactNode, last: boolean) => <RentalRow key={r.id} rental={r} right={right} last={last} /> }))
    : jobs.filter((j) => j.panel === settings.panel).map((j) => ({ id: j.id, balance: jobMoney(j, entries).balance, row: (right: ReactNode, last: boolean) => <JobRow key={j.id} job={j} right={right} last={last} /> }))
  ).filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance), [dress, rentals, jobs, entries, settings.panel]);
  const held = useMemo(() => sum(rentals, (r) => rentalMoney(r, entries).depositHeld), [rentals, entries]);
  const pay = dress ? commissions({ staff, appointments }, month) : jobCommissions({ staff, jobs: jobs.filter((j) => j.panel === settings.panel) }, month);
  const list = useMemo(() => entries.filter((e) => monthOf(e.date) === month).sort((a, b) => b.date.localeCompare(a.date)), [entries, month]);
  const shown = all ? list : list.slice(0, 15);
  const nameOf = (e: Entry) => customers.get((e.jobId ? jobs.find((j) => j.id === e.jobId) : rentals.find((r) => r.id === e.rentalId))?.customerId ?? '')?.name;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, css.row, { justifyContent: 'space-between', paddingBottom: 8 }]}>
        <T s={28} w={700} accessibilityRole="header">Kasa</T>
        <Button small title="Gelir / gider" icon={Plus} onPress={() => nav.navigate('EntryForm')} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(e) => e.id}
        contentContainerStyle={[css.page, { paddingBottom: 32 }]}
        ListHeaderComponent={
          <View style={{ gap: 26 }}>
            <View style={{ gap: 14 }}>
              <View style={[css.row, { justifyContent: 'space-between', marginRight: -10 }]}>
                <T w={600} s={18}>{monthLabel(month)}</T>
                <View style={css.row}>
                  <IconButton icon={ChevronLeft} label="Önceki ay" onPress={() => setMonth(addMonths(month, -1))} />
                  <IconButton icon={ChevronRight} label="Sonraki ay" color={month >= now ? t.line : t.ink} onPress={() => month < now && setMonth(addMonths(month, 1))} />
                </View>
              </View>
              <View>
                <T s={15} c={t.sub}>{report.net < 0 ? 'Zarar' : 'Net kazanç'}</T>
                <T s={40} w={700} c={report.net < 0 ? t.danger : t.ink} numberOfLines={1} adjustsFontSizeToFit>{money(Math.abs(report.net))}</T>
              </View>
              <MonthBars data={history} month={month} onPick={setMonth} />
            </View>

            {(report.incomeBy.length > 0 || report.expenseBy.length > 0) && (
              <Section title="Nereden geldi, nereye gitti" gap={0}>
                {report.incomeBy.map(([k, v]) => <ListRow key={`i${k}`} title={k} right={<T w={500}>{money(v)}</T>} />)}
                {report.expenseBy.map(([k, v], i) => <ListRow key={`e${k}`} title={k} right={<T w={500}>{money(-v)}</T>} last={i === report.expenseBy.length - 1} />)}
              </Section>
            )}

            <Section title="Eldeki para" gap={0}>
              {(Object.keys(METHODS) as (keyof typeof METHODS)[]).map((k, i) => <ListRow key={k} title={METHODS[k]} right={<T w={500}>{money(till[k])}</T>} last={i === 2 && !held} />)}
              {held > 0 && <ListRow title="Bunun içindeki depozito" sub="Müşterilere geri verilecek, gelir değildir" right={<T w={500}>{money(held)}</T>} last />}
            </Section>

            {owed.length > 0 && (
              <Section title={`Alacaklar, ${money(sum(owed, (x) => x.balance))}`} gap={0}>
                {owed.slice(0, 8).map(({ balance, row }, i) => row(<T w={600}>{money(balance)}</T>, i === Math.min(owed.length, 8) - 1))}
              </Section>
            )}

            {pay.length > 0 && (
              <Section title="Personel primi" gap={0}>
                {pay.map((p, i) => <ListRow key={p.id} title={p.name} sub={`${p.jobs} iş`} right={<T w={500}>{money(p.amount)}</T>} last={i === pay.length - 1} />)}
              </Section>
            )}

            <View style={[css.row, { justifyContent: 'space-between' }]}>
              <T s={18} w={600} accessibilityRole="header">Hareketler</T>
              {entries.length > 0 && <Button small kind="plain" icon={FileText} title="Excel'e aktar" onPress={() => void attempt(() => shareText(entriesCsv(entries), 'kasa.csv', 'text/csv'), 'Dosya hazırlanamadı')} />}
            </View>
          </View>
        }
        renderItem={({ item: e, index }) => (
          <ListRow
            title={e.note || e.category}
            sub={[shortDay(e.date), nameOf(e), e.method === 'offset' ? 'Mahsup' : METHODS[e.method]].filter(Boolean).join(', ')}
            right={<T w={600} c={e.kind === 'income' ? t.good : t.ink} style={{ fontVariant: ['tabular-nums'] }}>{money(['income', 'deposit_in'].includes(e.kind) ? e.amount : -e.amount)}</T>}
            onPress={() => (e.jobId ? nav.navigate('Job', { id: e.jobId }) : e.rentalId ? nav.navigate('Rental', { id: e.rentalId }) : e.appointmentId ? nav.navigate('AppointmentForm', { id: e.appointmentId }) : nav.navigate('EntryForm', { id: e.id }))}
            last={index === shown.length - 1}
          />
        )}
        ListEmptyComponent={<Empty title="Bu ay hareket yok" body="Müşteriden aldığın ödemeler buraya kendiliğinden düşer. Kira, elektrik gibi giderleri sen eklersin." />}
        ListFooterComponent={list.length > shown.length ? <Button kind="plain" title={`Kalan ${list.length - shown.length} hareketi göster`} onPress={() => setAll(true)} /> : undefined}
      />
    </View>
  );
}

function MonthBars({ data, month, onPick }: { data: MonthReport[]; month: string; onPick: (m: string) => void }) {
  const t = useTheme();
  const colour = useSeries();
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const current = data.find((d) => d.month === month);
  const HEIGHT = 112;
  const bar = (value: Kurus, color: string, on: boolean) => (
    <View style={{ width: 14, height: Math.max(value > 0 ? 3 : 0, (Math.max(0, value) / max) * HEIGHT), backgroundColor: color, borderTopLeftRadius: 4, borderTopRightRadius: 4, opacity: on ? 1 : 0.45 }} />
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row' }}>
        {data.map((d) => {
          const on = d.month === month;
          return (
            <Pressable key={d.month} onPress={() => onPick(d.month)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${monthLabel(d.month)}: gelir ${money(d.income)}, gider ${money(d.expense)}`} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              <View style={{ height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1, borderBottomColor: t.line, alignSelf: 'stretch', justifyContent: 'center' }}>
                {bar(d.income, colour.income, on)}
                {bar(d.expense, colour.expense, on)}
              </View>
              <T s={14} w={on ? 700 : 500} c={on ? t.ink : t.sub}>{MONTHS_SHORT[+d.month.slice(5) - 1]}</T>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 22, flexWrap: 'wrap' }}>
        <Tag color={colour.income} label={`Gelir ${money(current?.income ?? 0)}`} />
        <Tag color={colour.expense} label={`Gider ${money(current?.expense ?? 0)}`} />
      </View>
    </View>
  );
}

const CATEGORY = {
  expense: ['Dükkân kirası', 'Malzeme', 'Tedarikçi', 'Kuru temizleme', 'Tadilat', 'Ürün alımı', 'Maaş', 'Prim', 'Elektrik ve su', 'Reklam', 'Kargo', 'Vergi'],
  income: ['Hizmet', 'Aksesuar satışı', 'Diğer gelir'],
};

export function EntryFormScreen() {
  const nav = useNav();
  const id = useParams<'EntryForm'>()?.id;
  const { entries, put, remove } = useStore();
  const old = entries.find((e) => e.id === id);
  const [kind, setKind] = useState<'expense' | 'income'>(old?.kind === 'income' ? 'income' : 'expense');
  const [amount, setAmount] = useState<Kurus | null>(old?.amount ?? 0);
  const [category, setCategory] = useState(old?.category ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [date, setDate] = useState(old?.date ?? today());
  const [method, setMethod] = useState<Exclude<Method, 'offset'>>(old && old.method !== 'offset' ? old.method : 'cash');
  const save = () => {
    if (!amount) return toast('Tutarı yaz');
    put('entries', { id: old?.id ?? newId(), date, kind, amount, method, category: category.trim() || (kind === 'income' ? 'Diğer gelir' : 'Diğer gider'), note: note.trim() });
    nav.goBack();
    toast('Kasaya işlendi');
  };
  return (
    <Page footer={<Button title="Kaydet" onPress={save} />}>
      <Segmented value={kind} onChange={(k) => { setKind(k); setCategory(''); }} options={[['expense', 'Gider'], ['income', 'Gelir']]} />
      <MoneyField label="Tutar" value={amount} onChange={setAmount} />
      <Section gap={10}>
        <Field label="Kategori" value={category} onChangeText={setCategory} />
        <ChipScroll>{CATEGORY[kind].map((c) => <Chip key={c} label={c} on={category === c} onPress={() => setCategory(c)} />)}</ChipScroll>
      </Section>
      <DayField label="Gün" value={date} onChange={setDate} />
      <MethodPicker value={method} onChange={setMethod} />
      <Field label="Açıklama" value={note} onChangeText={setNote} />
      {old && <Button title="Sil" kind="danger" icon={Trash} onPress={() => confirm({ title: 'Hareket silinsin mi?', body: `${fullDay(old.date)}, ${money(old.amount)}`, action: 'Sil', danger: true, onYes: () => { remove('entries', old.id); nav.goBack(); } })} />}
    </Page>
  );
}
