import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { addDays, fullDay, maxDay, today } from '../../domain/dates';
import { buildPlan, jobClashes, jobCost, jobMoney, jobTotal, moveJob, openInstallments, stockLeft, holdsDate } from '../../domain/jobs';
import { money } from '../../domain/money';
import { dateLabelFor, fieldsFor, isTravel, JOBS, PANEL, SESSIONS, tasksFor } from '../../domain/panels';
import type { ID, Installment, Job, Kurus, Method, Service, Session } from '../../domain/types';
import { useNav, useParams } from '../../nav';
import { successFeedback } from '../../platform/haptics';
import { newId, useStore } from '../../store/useStore';
import { confirm, toast } from '../../ui/feedback';
import { ChevronRight, Plus, Trash } from '../../ui/icons';
import { Button, Chip, css, DayField, Field, IconButton, ListRow, MoneyField, Notice, Page, SearchField, Section, Segmented, Sheet, Stepper, T, Wrap } from '../../ui/kit';
import { matches, MethodPicker, ToggleRow, useLookups } from '../../ui/records';
import { useTheme } from '../../ui/theme';
import { TimeChips } from '../../ui/TimeChips';
import { CustomerSheet } from '../RentalForm';
import { useJobPanel } from './shared';

/** Tutar kutusu okunamazsa null olur; kaydetmeden önce hepsinin sayı olduğu denetlenir. */
type DraftLine = Omit<Job['lines'][number], 'price' | 'cost'> & { price: Kurus | null; cost: Kurus | null };
const count = (v: string) => Math.min(99999, +v.replace(/\D/g, '') || 0);

export function JobFormScreen() {
  const t = useTheme();
  const nav = useNav();
  const params = useParams<'JobForm'>();
  const store = useStore();
  const { jobs, services, resources, staff, entries } = store;
  const { customers } = useLookups();
  const now = today();
  const old = jobs.find((j) => j.id === params?.id);
  const source = old ?? jobs.find((j) => j.id === params?.copyOf);
  const active = useJobPanel();
  const panel = old?.panel ?? active;
  const cfg = JOBS[panel];
  const halls = resources.filter((r) => r.panel === 'salon');
  const stock = resources.filter((r) => r.panel === 'organizasyon');

  const [j, setJ] = useState<Job>(() => {
    if (old) return old;
    const type = params?.type ?? source?.type ?? cfg.types[0]!;
    const date = params?.date ?? source?.date ?? (panel === 'kuafor' ? now : addDays(now, 1));
    const tasks = tasksFor(panel, type).map(([before, text]) => ({ id: newId(), before, text, done: false }));
    const base: Job = {
      id: newId(), no: 0, panel, type, customerId: params?.customerId ?? '', stage: cfg.first, date, endDate: isTravel({ panel, type }) ? addDays(date, 6) : date, time: params?.time ?? '10:00', minutes: 60,
      session: params?.session ?? 'evening', resourceId: params?.resourceId ?? (panel === 'salon' ? halls[0]?.id : undefined), staffIds: params?.staffId ? [params.staffId] : [], guests: 0,
      optionUntil: cfg.hall ? addDays(now, 7) : undefined, deliverDue: cfg.delivery ? addDays(date, 30) : undefined, lines: [], equipment: [], tasks, plan: [], fields: {}, discount: 0, note: '', createdAt: now,
    };
    // Kopyada müşteri, gün ve ekip gelir; kalemler, ödeme ve imza yeni işe aittir.
    return source ? { ...base, customerId: source.customerId, fields: { ...source.fields }, guests: source.guests, time: source.time } : base;
  });
  const [lines, setLines] = useState<DraftLine[]>(old?.lines ?? []);
  const [discount, setDiscount] = useState<Kurus | null>(j.discount);
  const [advance, setAdvance] = useState<Kurus | null>(0);
  const [method, setMethod] = useState<Exclude<Method, 'offset'>>('cash');
  const paidBefore = old ? jobMoney(old, entries).paid : 0;
  const [parts, setParts] = useState(() => (old ? openInstallments(old, paidBefore).filter((p) => p.open > 0).length : 0));
  const [initialParts] = useState(parts);
  const [sheet, setSheet] = useState<'customer' | 'service' | null>(null);
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Job>) => setJ((x) => ({ ...x, ...c }));
  const setLine = (id: ID, c: Partial<DraftLine>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...c } : l)));

  const travel = isTravel(j);
  const draft: Job = { ...j, discount: discount ?? 0, lines: lines.map((l) => ({ ...l, price: l.price ?? 0, cost: l.cost ?? 0 })) };
  const total = jobTotal(draft);
  const cost = jobCost(draft);
  const binding = j.stage !== 'quote' && j.stage !== 'option';
  const taken = old ? paidBefore : binding ? advance ?? 0 : 0;
  const clashes = jobClashes(draft, { jobs, resources, staff }, now);
  const others = useMemo(() => jobs.filter((x) => x.id !== j.id && x.panel === panel && holdsDate(x, now)), [jobs, j.id, panel, now]);

  // Tutar, gün ya da taksit sayısı değişmediyse elle konuşulmuş plan olduğu gibi kalır.
  const until = panel === 'foto' && j.deliverDue ? j.deliverDue : j.date;
  const keep = !!old && parts === initialParts && total === jobTotal(old) && until === (panel === 'foto' && old.deliverDue ? old.deliverDue : old.date);
  const plan: Omit<Installment, 'id'>[] = keep ? old.plan : parts ? [...(taken > 0 ? [{ date: old?.createdAt ?? now, amount: taken }] : []), ...buildPlan(total - taken, parts, now, maxDay(until, now))] : [];

  const setType = (type: string) => setJ((x) => {
    const fresh = tasksFor(panel, x.type).map(([, text]) => text);
    const swapTasks = isTravel({ panel, type }) !== isTravel(x) && x.tasks.every((k) => !k.done && fresh.includes(k.text));
    return { ...x, type, endDate: isTravel({ panel, type }) ? (x.endDate > x.date ? x.endDate : addDays(x.date, 6)) : panel === 'balayi' ? x.date : x.endDate,
      ...(swapTasks ? { tasks: tasksFor(panel, type).map(([before, text]) => ({ id: newId(), before, text, done: false })) } : {}) };
  });
  const addService = (s?: Service) => {
    setLines((ls) => [...ls, { id: newId(), name: s?.name ?? '', qty: 1, price: s?.price ?? 0, cost: s?.cost ?? 0, supplier: '', perGuest: !!s?.perGuest && !!cfg.guests }]);
    if (cfg.time && s?.minutes) setJ((x) => ({ ...x, minutes: lines.some((l) => services.some((v) => v.panel === panel && v.name === l.name && v.minutes)) ? x.minutes + s.minutes : s.minutes }));
  };
  const dropLine = (l: DraftLine) => {
    setLines((ls) => ls.filter((x) => x.id !== l.id));
    const m = services.find((v) => v.panel === panel && v.name === l.name)?.minutes;
    if (cfg.time && m) setJ((x) => ({ ...x, minutes: x.minutes > m ? x.minutes - m : x.minutes }));
  };
  const toggleStaff = (id: ID) => setJ((x) => ({ ...x, staffIds: x.staffIds.includes(id) ? x.staffIds.filter((s) => s !== id) : cfg.staff === 'one' ? [id] : [...x.staffIds, id] }));

  const write = () => {
    const final: Job = {
      ...draft, no: old?.no ?? store.nextNo(), note: j.note.trim(), lines: draft.lines.filter((l) => l.name.trim()).map((l) => ({ ...l, name: l.name.trim(), supplier: l.supplier.trim() })),
      equipment: j.equipment.filter((e) => e.qty > 0), tasks: j.tasks.filter((k) => k.text.trim()), plan: plan.map((p) => ({ ...p, id: newId() })),
      optionUntil: j.stage === 'option' ? j.optionUntil : undefined, passportUntil: travel ? j.passportUntil : undefined, endDate: travel || cfg.equipment ? j.endDate : j.date,
      fields: Object.fromEntries(Object.entries(j.fields).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
    };
    const terms = (x: Job) => JSON.stringify([x.lines.map(({ name, qty, price, perGuest }) => [name, qty, price, perGuest]), x.guests, x.discount, x.date, x.session, x.resourceId, x.customerId]);
    if (old?.signature && terms(old) !== terms(final)) {
      delete final.signature;
      delete final.signedAt;
    }
    store.put('jobs', final);
    if (!old && binding && advance! > 0) store.addEntry({ date: now, kind: 'income', amount: advance!, method, category: PANEL[panel].income, note: advance! < total ? 'Kapora' : '', jobId: final.id });
    successFeedback();
    if (old) nav.goBack();
    else nav.replace('Job', { id: final.id });
    toast(old ? 'Değişiklik kaydedildi' : `${final.no} numaralı kayıt açıldı`);
  };
  const save = () => {
    setTried(true);
    if (!customers.has(j.customerId)) return toast('Müşteri seç');
    if (cfg.hall && !j.resourceId) return toast('Salon seç');
    if ([...lines.flatMap((l) => [l.price, l.cost]), discount, advance].includes(null)) return toast('Hatalı yazılmış bir tutar var');
    if (lines.some((l) => !l.name.trim() && (l.price! > 0 || l.cost! > 0))) return toast('Fiyat girdiğin satırın adını yaz');
    if (lines.some((l) => l.perGuest) && !j.guests) return toast('Kişi başı fiyat için davetli sayısını yaz');
    if (!old && binding && advance! > total) return toast('Alınan ödeme toplamdan fazla');
    const hard = clashes.find((c) => c.level === 'hard');
    if (hard) return toast(hard.text);
    if (clashes.length) return confirm({ title: 'Yine de kaydedilsin mi?', body: clashes.map((c) => c.text).join('\n'), action: 'Kaydet', onYes: write });
    write();
  };

  const starts = cfg.stages.filter((s) => s.key === 'quote' || s.key === 'option' || s.key === (cfg.hall ? 'confirmed' : cfg.first));
  return (
    <Page footer={
      <View style={[css.row, { gap: 14 }]}>
        <View style={{ flex: 1 }}>
          <T s={14} c={t.sub} numberOfLines={1}>{cfg.cost && cost > 0 ? `Toplam, kâr ${money(total - cost)}` : 'Toplam'}</T>
          <T s={22} w={700} style={{ fontVariant: ['tabular-nums'] }}>{money(total)}</T>
        </View>
        <Button title="Kaydet" style={{ flex: 1.2 }} onPress={save} />
      </View>
    }>
      {!old && starts.length > 1 && <Segmented value={j.stage} onChange={(stage) => change({ stage })} options={starts.map((s) => [s.key, s.key === 'quote' ? 'Teklif' : s.key === 'option' ? 'Opsiyon' : 'Kesin kayıt'] as const)} />}

      <Section title="Tür"><Wrap>{cfg.types.map((x) => <Chip key={x} label={x} on={j.type === x} onPress={() => setType(x)} />)}</Wrap></Section>

      <Section title="Müşteri" gap={0}>
        {customers.has(j.customerId)
          ? <ListRow title={customers.get(j.customerId)!.name} sub={customers.get(j.customerId)!.phone} right={<ChevronRight size={20} color={t.sub} />} onPress={() => setSheet('customer')} last />
          : <Button title="Müşteri seç" kind={tried ? 'danger' : 'soft'} icon={Plus} onPress={() => setSheet('customer')} />}
      </Section>

      <Section title="Zaman ve yer" gap={12}>
        {travel || cfg.equipment ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <DayField label={dateLabelFor(j)} value={j.date} style={{ flex: 1 }} onChange={(d) => setJ((x) => moveJob(x, d))} />
            <DayField label={travel ? 'Dönüş' : 'Toplama günü'} value={j.endDate} min={j.date} style={{ flex: 1 }} onChange={(endDate) => change({ endDate })} />
          </View>
        ) : <DayField label={dateLabelFor(j)} value={j.date} onChange={(d) => setJ((x) => moveJob(x, d))} />}
        {cfg.hall && (
          <>
            {halls.length ? <Wrap>{halls.map((h) => <Chip key={h.id} label={`${h.name}, ${h.capacity} kişi`} on={j.resourceId === h.id} onPress={() => change({ resourceId: h.id })} />)}</Wrap>
              : <Button title="Önce salon ekle" kind={tried ? 'danger' : 'soft'} icon={Plus} onPress={() => nav.navigate('Tabs', { screen: 'Products' })} />}
            <Segmented value={j.session} onChange={(session) => change({ session })} options={Object.entries(SESSIONS) as [Session, string][]} />
          </>
        )}
        {cfg.time && <TimeChips time={j.time} minutes={j.minutes} onTime={(time) => change({ time })} onMinutes={(minutes) => change({ minutes })} />}
        {cfg.guests && <Field label="Davetli sayısı" value={j.guests ? String(j.guests) : ''} keyboardType="number-pad" onChangeText={(v) => change({ guests: count(v) })} placeholder="0" />}
        {j.stage === 'option' && <DayField label="Opsiyon bitişi" value={j.optionUntil ?? addDays(now, 7)} min={now} onChange={(optionUntil) => change({ optionUntil })} />}
        {cfg.delivery && <DayField label={cfg.delivery} value={j.deliverDue ?? addDays(j.date, 30)} min={j.date} onChange={(deliverDue) => change({ deliverDue })} />}
        {clashes.length > 0 && (
          <Notice tone={clashes.some((c) => c.level === 'hard') ? 'danger' : 'warn'}>
            {clashes.map((c) => <T key={c.text} w={600} c={c.level === 'hard' ? t.danger : t.warnInk}>{c.text}</T>)}
          </Notice>
        )}
      </Section>

      {cfg.staff && (
        <Section title={cfg.staff === 'one' ? 'Personel' : 'Ekip'}>
          {staff.length ? <Wrap>{staff.map((s) => <Chip key={s.id} label={s.role ? `${s.name}, ${s.role}` : s.name} on={j.staffIds.includes(s.id)} onPress={() => toggleStaff(s.id)} />)}</Wrap>
            : <Button title="Personel ekle" kind="soft" icon={Plus} onPress={() => nav.navigate('Staff')} />}
        </Section>
      )}

      <Section title={cfg.serviceNoun} gap={16}>
        {lines.map((l) => (
          <View key={l.id} style={{ gap: 10, backgroundColor: t.bg }}>
            <View style={[css.row, { gap: 6, alignItems: 'flex-end' }]}>
              <Field label="Ad" value={l.name} onChangeText={(name) => setLine(l.id, { name })} style={{ flex: 1 }} />
              <IconButton icon={Trash} label={`${l.name || 'Satır'} çıkar`} color={t.danger} size={20} onPress={() => dropLine(l)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <MoneyField label={l.perGuest ? 'Kişi başı fiyat' : 'Fiyat'} value={l.price} onChange={(price) => setLine(l.id, { price })} style={{ flex: 1.4 }} />
              <Field label="Adet" value={l.qty ? String(l.qty) : ''} keyboardType="number-pad" onChangeText={(v) => setLine(l.id, { qty: count(v) })} style={{ flex: 0.8 }} />
            </View>
            {cfg.cost && (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <MoneyField label="Maliyet" value={l.cost} onChange={(c) => setLine(l.id, { cost: c })} style={{ flex: 1 }} />
                <Field label="Tedarikçi" value={l.supplier} onChangeText={(supplier) => setLine(l.id, { supplier })} style={{ flex: 1.2 }} />
              </View>
            )}
            {cfg.guests && <ToggleRow title="Kişi başı fiyat" value={l.perGuest} onChange={(perGuest) => setLine(l.id, { perGuest })} />}
          </View>
        ))}
        <Button title="Listeden ekle" kind="soft" icon={Plus} onPress={() => setSheet('service')} />
        <MoneyField label="İndirim" value={discount} onChange={setDiscount} />
      </Section>

      {cfg.equipment && (
        <Section title="Depodan çıkacaklar" gap={4}>
          {stock.length ? stock.map((r) => {
            const qty = j.equipment.find((e) => e.resourceId === r.id)?.qty ?? 0;
            const left = stockLeft(r, j.date, j.endDate, others);
            return (
              <View key={r.id} style={[css.row, { gap: 12, minHeight: 56 }]}>
                <View style={{ flex: 1 }}><T w={500}>{r.name}</T><T s={14} c={qty > left ? t.danger : t.sub}>{Math.max(0, left)} boşta, toplam {r.capacity}</T></View>
                <View style={{ width: 96 }}><Field label="" accessibilityLabel={`${r.name} adedi`} value={qty ? String(qty) : ''} placeholder="0" keyboardType="number-pad" onChangeText={(v) => change({ equipment: [...j.equipment.filter((e) => e.resourceId !== r.id), { resourceId: r.id, qty: count(v) }] })} /></View>
              </View>
            );
          }) : <T c={t.sub}>Depo sayfasında malzemelerini ekleyince burada çıkar.</T>}
        </Section>
      )}

      <Section title="Ayrıntılar" gap={12}>
        {fieldsFor(j).map((f) => <Field key={f.key} label={f.label} placeholder={f.placeholder} value={j.fields[f.key] ?? ''} onChangeText={(v) => change({ fields: { ...j.fields, [f.key]: v } })} autoCapitalize={f.key === 'gallery' ? 'none' : 'sentences'} />)}
        {travel && (j.passportUntil
          ? <DayField label="Pasaport bitişi" value={j.passportUntil} onChange={(passportUntil) => change({ passportUntil })} />
          : <Button title="Pasaport bitiş tarihi ekle" kind="soft" icon={Plus} onPress={() => change({ passportUntil: addDays(now, 365) })} />)}
        <Field label="Not" value={j.note} onChangeText={(note) => change({ note })} multiline />
      </Section>

      {(j.tasks.length > 0 || cfg.tasks.length > 0) && (
        <Section title="Görevler" gap={12}>
          {j.tasks.map((k) => (
            <View key={k.id} style={[css.row, { gap: 6, alignItems: 'flex-end' }]}>
              <Field label={k.before ? `${k.before} gün önce` : 'Aynı gün'} value={k.text} onChangeText={(text) => change({ tasks: j.tasks.map((x) => (x.id === k.id ? { ...x, text } : x)) })} style={{ flex: 1 }} />
              <View style={{ width: 70 }}><Field label="Gün" accessibilityLabel={`${k.text} kaç gün önce`} value={String(k.before)} keyboardType="number-pad" onChangeText={(v) => change({ tasks: j.tasks.map((x) => (x.id === k.id ? { ...x, before: Math.min(365, count(v)) } : x)) })} /></View>
              <IconButton icon={Trash} label={`${k.text} görevini çıkar`} color={t.danger} size={20} onPress={() => change({ tasks: j.tasks.filter((x) => x.id !== k.id) })} />
            </View>
          ))}
          <Button small kind="soft" icon={Plus} title="Görev ekle" onPress={() => change({ tasks: [...j.tasks, { id: newId(), text: '', before: 1, done: false }] })} />
        </Section>
      )}

      {(binding || cfg.plan) && (
        <Section title="Ödeme" gap={12}>
          {!old && binding && (
            <>
              <MoneyField label="Şimdi alınan kapora" value={advance} onChange={setAdvance} />
              {!!advance && <MethodPicker value={method} onChange={setMethod} />}
            </>
          )}
          {cfg.plan && (
            <>
              <Stepper label="Kalanı taksitlendir" suffix={parts ? ' taksit' : ''} max={12} value={parts} onChange={setParts} />
              {plan.map((p, i) => (
                <View key={i} style={[css.row, { justifyContent: 'space-between' }]}><T c={t.sub}>{fullDay(p.date)}</T><T w={500} style={{ fontVariant: ['tabular-nums'] }}>{money(p.amount)}</T></View>
              ))}
            </>
          )}
        </Section>
      )}

      <CustomerSheet open={sheet === 'customer'} onClose={() => setSheet(null)} onPick={(c) => { change({ customerId: c.id }); setSheet(null); }} />
      <ServiceSheet open={sheet === 'service'} onClose={() => setSheet(null)} onPick={(s) => { addService(s); setSheet(null); }} title={cfg.serviceNoun} rows={services.filter((s) => s.panel === panel)} />
    </Page>
  );
}

function ServiceSheet({ open, onClose, onPick, rows, title }: { open: boolean; onClose: () => void; onPick: (s?: Service) => void; rows: Service[]; title: string }) {
  const [query, setQuery] = useState('');
  const pick = (s?: Service) => { setQuery(''); onPick(s); };
  return (
    <Sheet open={open} title={title} onClose={onClose} scroll={false}>
      <SearchField label="Ara" value={query} onChange={setQuery} />
      <FlatList
        data={rows.filter((s) => matches(query, s.name))}
        keyExtractor={(s) => s.id}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, marginTop: 8 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        renderItem={({ item }) => <ListRow title={item.name} sub={[item.price ? `${money(item.price)}${item.perGuest ? ' kişi başı' : ''}` : 'Fiyat girilmedi', item.minutes ? `${item.minutes} dk` : ''].filter(Boolean).join(', ')} onPress={() => pick(item)} />}
        ListFooterComponent={<Button title="Listede olmayan bir şey ekle" kind="soft" icon={Plus} style={{ marginTop: 16 }} onPress={() => pick()} />}
      />
    </Sheet>
  );
}
