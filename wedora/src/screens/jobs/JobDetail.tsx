import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { fullDay, longDay, relativeDay, shortDay, today } from '../../domain/dates';
import { jobContractHtml } from '../../domain/documents';
import { isClosed, jobClashes, jobMoney, lineTotal, openInstallments, taskDue } from '../../domain/jobs';
import { jobMessages } from '../../domain/messages';
import { money } from '../../domain/money';
import { dateLabelFor, fieldsFor, isTravel, JOBS, PANEL, SESSIONS, stageOf } from '../../domain/panels';
import { METHODS, type Job, type Kurus } from '../../domain/types';
import { useNav, useParams } from '../../nav';
import { shareDocument } from '../../platform/files';
import { successFeedback, tapFeedback } from '../../platform/haptics';
import { useStore } from '../../store/useStore';
import { attempt, confirm, toast } from '../../ui/feedback';
import { Check, Copy, FileText, Message, Pen, Pencil, Plus } from '../../ui/icons';
import { Button, css, Empty, Field, IconButton, ListRow, MoneyField, Notice, Page, Section, Sheet, T } from '../../ui/kit';
import { MethodPicker, sendWhatsapp, useLookups } from '../../ui/records';
import { useTheme } from '../../ui/theme';
import { CancelSheet, Line, PaySheet, type CashMethod } from '../Rental';
import { StageTag } from './shared';

export function JobScreen() {
  const t = useTheme();
  const nav = useNav();
  const { id } = useParams<'Job'>();
  const store = useStore();
  const { jobs, entries, settings, resources, staff, patch, remove, addEntry, cancelJob } = store;
  const { customers } = useLookups();
  const now = today();
  const [sheet, setSheet] = useState<'pay' | 'finish' | 'message' | 'cancel' | 'cost' | null>(null);
  const j = jobs.find((x) => x.id === id);
  if (!j) return <Page><Empty title="Kayıt bulunamadı" body="Bu iş silinmiş olabilir." /></Page>;

  const cfg = JOBS[j.panel];
  const customer = customers.get(j.customerId);
  const stage = stageOf(j);
  const m = jobMoney(j, entries);
  const plan = openInstallments(j, m.paid);
  const hall = resources.find((r) => r.id === j.resourceId);
  const own = entries.filter((e) => e.jobId === id).sort((a, b) => a.date.localeCompare(b.date));
  const team = j.staffIds.map((s) => staff.find((x) => x.id === s)?.name).filter(Boolean).join(', ');
  const closed = isClosed(j);
  const quote = j.stage === 'quote';
  const owes = !quote && j.stage !== 'option';
  const clashes = closed ? [] : jobClashes(j, store, now);

  const go = (to: string) => {
    if (to === 'done' && m.balance > 0) return setSheet('finish');
    const set = () => {
      patch('jobs', id, { stage: to, ...(to === 'option' && !j.optionUntil ? { optionUntil: today() } : {}) });
      successFeedback();
      toast(stageOf({ ...j, stage: to }).label);
    };
    // Teklif ve opsiyon beklerken o tarih başkasına satılmış olabilir.
    const found = j.stage === 'quote' || j.stage === 'option' ? jobClashes({ ...j, stage: to }, store, now) : [];
    const hard = found.find((c) => c.level === 'hard');
    if (hard) return toast(hard.text);
    if (found.length) return confirm({ title: 'Yine de ilerlensin mi?', body: found.map((c) => c.text).join('\n'), action: 'Devam et', onYes: set });
    set();
  };

  const facts: [string, string][] = [
    [dateLabelFor(j), fullDay(j.date)],
    ...(cfg.time ? [['Saat', `${j.time}, ${j.minutes} dk`] as [string, string]] : []),
    ...(j.endDate !== j.date ? [[isTravel(j) ? 'Dönüş' : 'Toplama', fullDay(j.endDate)] as [string, string]] : []),
    ...(hall ? [['Salon', `${hall.name}, ${SESSIONS[j.session].toLocaleLowerCase('tr')}`] as [string, string]] : []),
    ...(cfg.guests && j.guests ? [['Davetli', `${j.guests} kişi`] as [string, string]] : []),
    ...(team ? [[cfg.staff === 'one' ? 'Personel' : 'Ekip', team] as [string, string]] : []),
    ...(j.stage === 'option' && j.optionUntil ? [['Opsiyon', `${shortDay(j.optionUntil)}, ${relativeDay(j.optionUntil, now)}`] as [string, string]] : []),
    ...(j.deliverDue ? [[cfg.delivery ?? 'Teslim', fullDay(j.deliverDue)] as [string, string]] : []),
    ...(j.passportUntil ? [['Pasaport bitişi', fullDay(j.passportUntil)] as [string, string]] : []),
    ...fieldsFor(j).filter((f) => j.fields[f.key]).map((f) => [f.label, j.fields[f.key]!] as [string, string]),
  ];

  return (
    <Page footer={stage.next.length > 0 && (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[...stage.next].reverse().map((n, i, all) => <Button key={n.to} title={n.label} kind={i === all.length - 1 ? 'primary' : 'soft'} style={{ flex: 1 }} onPress={() => go(n.to)} />)}
      </View>
    )}>
      <View style={{ gap: 6 }}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <StageTag job={j} />
          {!closed && <IconButton icon={Pencil} label="Düzenle" size={20} onPress={() => nav.navigate('JobForm', { id })} />}
        </View>
        <T s={26} w={700} onPress={() => customer && nav.navigate('Customer', { id: customer.id })}>{j.fields.couple || customer?.name || 'Silinmiş müşteri'}</T>
        <T c={t.sub}>{[j.type, `no ${j.no}`, j.fields.couple && customer?.name, customer?.phone].filter(Boolean).join(', ')}</T>
      </View>

      {clashes.length > 0 && <Notice tone={clashes.some((c) => c.level === 'hard') ? 'danger' : 'warn'}>{clashes.map((c) => <T key={c.text} w={600} c={c.level === 'hard' ? t.danger : t.warnInk}>{c.text}</T>)}</Notice>}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {facts.map(([k, v]) => <View key={k} style={{ width: '50%', paddingRight: 10 }}><T s={14} c={t.sub}>{k}</T><T w={600}>{v}</T></View>)}
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button small kind="soft" icon={Message} title="Mesaj" style={{ flex: 1 }} disabled={!customer || j.stage === 'cancelled'} onPress={() => setSheet('message')} />
        <Button small kind="soft" icon={FileText} title={quote ? 'Teklif' : 'Sözleşme'} style={{ flex: 1.2 }} disabled={!customer} onPress={() => customer && void attempt(() => shareDocument(jobContractHtml(j, customer, hall, m, entries, settings), `${quote ? 'teklif' : 'sozlesme'}-${j.no}`), 'Belge hazırlanamadı')} />
        {!quote && <Button small kind="soft" icon={Pen} title={j.signature ? 'İmzalı' : 'İmza al'} style={{ flex: 1 }} disabled={j.stage === 'cancelled'} onPress={() => nav.navigate('Signature', { id, of: 'job' })} />}
      </View>

      {j.tasks.length > 0 && !quote && (
        <Section title={`Görevler, ${j.tasks.filter((k) => k.done).length}/${j.tasks.length}`} gap={0}>
          {[...j.tasks].sort((a, b) => b.before - a.before).map((k, i) => {
            const due = taskDue(j, k.before);
            const late = !k.done && !closed && due < now;
            return (
              <Pressable
                key={k.id} accessibilityRole="checkbox" accessibilityState={{ checked: k.done }} accessibilityLabel={k.text}
                onPress={() => { tapFeedback(); patch('jobs', id, { tasks: j.tasks.map((x) => (x.id === k.id ? { ...x, done: !x.done } : x)) }); }}
                style={[css.row, { gap: 12, minHeight: 52, borderTopWidth: i ? 0.5 : 0, borderTopColor: t.line }]}
              >
                <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: k.done ? 0 : 2, borderColor: late ? t.danger : t.sub, backgroundColor: k.done ? t.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{k.done && <Check size={17} color={t.onPrimary} />}</View>
                <T style={{ flex: 1 }} c={k.done ? t.sub : t.ink}>{k.text}</T>
                <T s={14} w={late ? 600 : 400} c={late ? t.danger : t.sub}>{shortDay(due)}</T>
              </Pressable>
            );
          })}
        </Section>
      )}

      <Section title={cfg.serviceNoun} gap={0}>
        {j.lines.length ? j.lines.map((l, i) => (
          <ListRow key={l.id} title={l.name} sub={[l.perGuest ? `${money(l.price)} × ${j.guests} kişi` : l.qty > 1 ? `${money(l.price)} × ${l.qty}` : '', l.supplier].filter(Boolean).join(', ')} right={<T w={500} style={{ fontVariant: ['tabular-nums'] }}>{money(lineTotal(j, l))}</T>} last={i === j.lines.length - 1} />
        )) : <T c={t.sub}>Henüz fiyat girilmedi.</T>}
      </Section>

      <Section title="Hesap" gap={0} action={m.balance > 0 && <Button small kind="plain" title="Ödeme al" icon={Plus} onPress={() => setSheet('pay')} />}>
        {j.discount > 0 && <Line label="İndirim" value={money(-j.discount)} />}
        <Line label="Toplam" value={money(m.total)} strong />
        {(owes || m.paid > 0) && <Line label="Ödenen" value={money(m.paid)} />}
        {owes && j.stage !== 'cancelled' && <Line label={m.balance < 0 ? 'Fazla ödeme' : 'Kalan'} value={money(Math.abs(m.balance))} strong tone={m.balance > 0 ? t.danger : t.good} />}
      </Section>

      {plan.length > 0 && !quote && (
        <Section title="Ödeme planı" gap={0}>
          {plan.map((p, i) => (
            <ListRow key={p.id} title={money(p.amount)} sub={fullDay(p.date)} last={i === plan.length - 1}
              right={p.open === 0 ? <T s={14} w={600} c={t.good}>Ödendi</T> : <T s={14} w={600} c={p.date < now ? t.danger : t.sub}>{p.open < p.amount ? `${money(p.open)} kaldı` : p.date < now ? 'Gecikti' : relativeDay(p.date, now)}</T>} />
          ))}
        </Section>
      )}

      {cfg.cost && (
        <Section title="Maliyet ve kâr" gap={0} action={!quote && j.stage !== 'cancelled' && <Button small kind="plain" title="Gider yaz" icon={Plus} onPress={() => setSheet('cost')} />}>
          <Line label="Planlanan maliyet" value={money(m.cost)} />
          <Line label="Ödenen gider" value={money(m.spent)} />
          <Line label="Beklenen kâr" value={money(m.profit)} strong tone={m.profit < 0 ? t.danger : t.good} />
          <T s={14} c={t.sub}>Bu bölüm müşteriye giden belgeye yazılmaz.</T>
        </Section>
      )}

      {j.equipment.length > 0 && (
        <Section title="Depodan çıkacaklar" gap={0}>
          {j.equipment.map((e) => <Line key={e.resourceId} label={resources.find((r) => r.id === e.resourceId)?.name ?? 'Silinmiş malzeme'} value={`${e.qty} adet`} />)}
        </Section>
      )}

      {own.length > 0 && (
        <Section title="Ödeme hareketleri" gap={0}>
          {own.map((e, i) => (
            <ListRow key={e.id} title={e.note || e.category} sub={`${fullDay(e.date)}, ${e.method === 'offset' ? 'mahsup' : METHODS[e.method].toLocaleLowerCase('tr')}`} last={i === own.length - 1}
              right={<T w={500} style={{ fontVariant: ['tabular-nums'] }}>{money(e.kind === 'income' ? e.amount : -e.amount)}</T>}
              onPress={() => confirm({ title: 'Bu hareket silinsin mi?', body: `${fullDay(e.date)}, ${money(e.amount)}. Yanlış girildiyse sil ve yeniden gir.`, action: 'Sil', danger: true, onYes: () => remove('entries', e.id) })} />
          ))}
        </Section>
      )}
      {!!j.note && <Section title="Not"><T>{j.note}</T></Section>}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={j.panel === 'kuafor' ? 'Bir randevu daha' : 'Kopyala'} kind="soft" icon={Copy} style={{ flex: 1 }} onPress={() => nav.push('JobForm', { copyOf: id })} />
        {!closed && <Button title={quote ? 'Teklifi kapat' : 'İptal et'} kind="danger" style={{ flex: 1 }} onPress={() => setSheet('cancel')} />}
      </View>

      {sheet === 'pay' && <PaySheet due={m.balance} onClose={() => setSheet(null)} onPay={(amount, method) => addEntry({ date: now, kind: 'income', amount, method, category: PANEL[j.panel].income, note: '', jobId: id })} />}
      {sheet === 'cost' && <CostSheet job={j} onClose={() => setSheet(null)} />}
      {sheet === 'cancel' && <CancelSheet paid={m.paid} about={quote ? 'Teklif kapanır, kayıt müşterinin geçmişinde kalır.' : `${longDay(j.date)} yeniden boşa çıkar.`} onCancel={(refund) => cancelJob(id, refund)} onClose={() => setSheet(null)} />}
      {sheet === 'finish' && <FinishSheet due={m.balance} label={stage.next[0]!.label} onClose={() => setSheet(null)} onDone={(amount, method) => {
        if (amount) addEntry({ date: now, kind: 'income', amount, method, category: PANEL[j.panel].income, note: '', jobId: id });
        patch('jobs', id, { stage: 'done' });
        successFeedback();
        setSheet(null);
        toast(stageOf({ ...j, stage: 'done' }).label);
      }} />}
      <Sheet open={sheet === 'message'} title="WhatsApp mesajı" onClose={() => setSheet(null)}>
        {customer && jobMessages(j, customer, m, plan, settings).map((x) => (
          <View key={x.key} style={{ gap: 8, backgroundColor: t.surface, borderRadius: 14, padding: 14 }}>
            <T w={600}>{x.label}</T>
            <T s={15} c={t.sub}>{x.text}</T>
            <Button small title="WhatsApp'ta aç" icon={Message} style={{ alignSelf: 'flex-start' }} onPress={() => { setSheet(null); void sendWhatsapp(customer, x.text); }} />
          </View>
        ))}
        <T s={14} c={t.sub}>Mesaj WhatsApp'ta yazılı olarak açılır, göndermeden önce düzenleyebilirsin.</T>
      </Sheet>
    </Page>
  );
}

function FinishSheet({ due, label, onDone, onClose }: { due: Kurus; label: string; onDone: (amount: Kurus, method: CashMethod) => void; onClose: () => void }) {
  const [amount, setAmount] = useState<Kurus | null>(due);
  const [method, setMethod] = useState<CashMethod>('cash');
  const t = useTheme();
  const over = amount !== null && amount > due;
  return (
    <Sheet open title={label} onClose={onClose}>
      <MoneyField label={`Şimdi alınan ödeme (kalan ${money(due)})`} value={amount} onChange={setAmount} />
      {!!amount && <MethodPicker value={method} onChange={setMethod} />}
      {over && <T c={t.danger}>Tutar kalan borçtan fazla.</T>}
      <Button title={amount !== null && amount < due ? `${money(due - amount)} borçla kapat` : 'Ödemeyi al ve kapat'} disabled={amount === null || over} onPress={() => onDone(amount!, method)} />
    </Sheet>
  );
}

function CostSheet({ job, onClose }: { job: Job; onClose: () => void }) {
  const addEntry = useStore((s) => s.addEntry);
  const suppliers = [...new Set(job.lines.map((l) => l.supplier).filter(Boolean))].join(', ');
  const [amount, setAmount] = useState<Kurus | null>(0);
  const [note, setNote] = useState(suppliers);
  const [method, setMethod] = useState<CashMethod>('transfer');
  return (
    <Sheet open title="Bu işin gideri" onClose={onClose}>
      <MoneyField label="Tutar" value={amount} onChange={setAmount} />
      <Field label="Kime, ne için" value={note} onChangeText={setNote} placeholder="Çiçekçi" />
      <MethodPicker value={method} onChange={setMethod} />
      <Button title="Kaydet" disabled={!amount} onPress={() => { addEntry({ date: today(), kind: 'expense', amount: amount!, method, category: 'Tedarikçi', note: note.trim(), jobId: job.id }); onClose(); toast('Gider işlendi'); }} />
    </Sheet>
  );
}
