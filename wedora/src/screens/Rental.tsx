import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { dayInfo } from '../domain/availability';
import { diffDays, fullDay, longDay, maxDay, shortDay, today } from '../domain/dates';
import { contractHtml } from '../domain/documents';
import { lateDays, rentalMoney, settleReturn, suggestedLateFee } from '../domain/finance';
import { rentalMessages } from '../domain/messages';
import { money } from '../domain/money';
import { METHODS, type Entry, type Kurus, type Method, type Rental } from '../domain/types';
import { useNav, useParams } from '../nav';
import { shareDocument } from '../platform/files';
import { successFeedback } from '../platform/haptics';
import { useIndex, useStore } from '../store/useStore';
import { attempt, confirm, toast } from '../ui/feedback';
import { ProductPhoto } from '../ui/Garment';
import { FileText, Message, Pen, Pencil, Plus } from '../ui/icons';
import { Button, Chip, ChipScroll, css, DayField, Empty, Field, IconButton, ListRow, MoneyField, Notice, Page, SearchField, Section, Sheet, T, Tag } from '../ui/kit';
import { AppointmentRow, itemsLabel, matches, MethodPicker, productSub, RentalRow, rentalStatus, sendWhatsapp, ToggleRow, useLookups } from '../ui/records';
import { useTheme } from '../ui/theme';

export type CashMethod = Exclude<Method, 'offset'>;
const KIND_LABEL: Record<Entry['kind'], string> = { income: 'Ödeme', refund: 'Geri ödeme', expense: 'Gider', deposit_in: 'Depozito alındı', deposit_out: 'Depozito iadesi' };

export function RentalsScreen() {
  const nav = useNav();
  const { rentals } = useStore();
  const { customers, products } = useLookups();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'open' | 'done' | 'sale' | 'cancelled'>('open');
  const test: Record<typeof filter, (r: Rental) => boolean> = {
    open: (r) => ['reserved', 'preparing'].includes(r.status) || (r.status === 'out' && r.kind === 'rental'),
    done: (r) => r.status === 'returned',
    sale: (r) => r.kind === 'sale' && r.status !== 'cancelled',
    cancelled: (r) => r.status === 'cancelled',
  };
  const shown = rentals
    .filter((r) => test[filter](r) && matches(query, r.no, customers.get(r.customerId)?.name, customers.get(r.customerId)?.phone, itemsLabel(r, products)))
    .sort((a, b) => (filter === 'open' ? a.pickup.localeCompare(b.pickup) : b.pickup.localeCompare(a.pickup)));
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[css.page, { gap: 12, paddingVertical: 14 }]}>
        <SearchField label="Müşteri, ürün ya da numara ara" value={query} onChange={setQuery} />
        <ChipScroll>
          {([['open', 'Açık'], ['done', 'Dönen'], ['sale', 'Satış'], ['cancelled', 'İptal']] as const).map(([k, l]) => <Chip key={k} label={l} on={filter === k} onPress={() => setFilter(k)} />)}
        </ChipScroll>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        contentContainerStyle={[css.page, { paddingBottom: 40 }]}
        renderItem={({ item, index }) => <RentalRow rental={item} last={index === shown.length - 1} />}
        ListEmptyComponent={<Empty title="Kayıt yok" body="Bu listede gösterilecek işlem bulunmuyor." action={<Button title="Yeni kiralama" icon={Plus} onPress={() => nav.navigate('RentalForm')} />} />}
      />
    </View>
  );
}

export const Line = ({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) => (
  <View style={[css.row, { justifyContent: 'space-between', gap: 12, paddingVertical: 4 }]}>
    <T w={strong ? 600 : 400} style={{ flex: 1 }}>{label}</T>
    <T w={strong ? 700 : 500} c={tone} style={{ fontVariant: ['tabular-nums'] }}>{value}</T>
  </View>
);

export function RentalScreen() {
  const t = useTheme();
  const nav = useNav();
  const { id } = useParams<'Rental'>();
  const { rentals, entries, settings, appointments, patch, remove, addEntry, cancelRental } = useStore();
  const { products, customers } = useLookups();
  const index = useIndex();
  const now = today();
  const [sheet, setSheet] = useState<'pay' | 'handover' | 'message' | 'cancel' | null>(null);
  const r = rentals.find((x) => x.id === id);
  if (!r) return <Page><Empty title="Kayıt bulunamadı" body="Bu işlem silinmiş olabilir." /></Page>;

  const customer = customers.get(r.customerId);
  const m = rentalMoney(r, entries);
  const status = rentalStatus(r, t);
  const late = r.status === 'out' ? lateDays(r, now) : 0;
  const own = entries.filter((e) => e.rentalId === id).sort((a, b) => a.date.localeCompare(b.date));
  const visits = appointments.filter((a) => a.rentalId === id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const waiting = r.status === 'reserved' || r.status === 'preparing';
  const inCare = r.status === 'returned' && !r.careDone && r.lines.some((l) => {
    const p = products.get(l.productId);
    return p && dayInfo(p, now, index).segments.some((s) => s.rentalId === id && s.kind === 'care');
  });
  const document = () => customer && attempt(() => shareDocument(contractHtml(r, customer, products, m, entries, settings), `sozlesme-${r.no}`), 'Sözleşme hazırlanamadı');

  const footer = waiting ? (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {r.status === 'reserved' && <Button title="Hazırlığa al" kind="soft" style={{ flex: 1 }} onPress={() => { patch('rentals', id, { status: 'preparing' }); toast('Hazırlığa alındı'); }} />}
      <Button title={r.delivery === 'cargo' ? 'Kargoya ver' : 'Teslim et'} style={{ flex: 1 }} onPress={() => setSheet('handover')} />
    </View>
  ) : r.status === 'out' && r.kind === 'rental' ? (
    <Button title="İadeyi al" onPress={() => nav.navigate('ReturnForm', { id })} />
  ) : inCare ? (
    <Button title="Bakım bitti, rafa al" onPress={() => { patch('rentals', id, { careDone: maxDay(now, r.returnedOn ?? now) }); toast('Ürün yeniden müsait'); }} />
  ) : undefined;

  return (
    <Page footer={footer}>
      <View style={{ gap: 6 }}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <Tag color={status.color} label={`${status.label}, no ${r.no}`} />
          {r.status !== 'cancelled' && r.status !== 'returned' && <IconButton icon={Pencil} label="Düzenle" size={20} onPress={() => nav.navigate('RentalForm', { id })} />}
        </View>
        <T s={26} w={700} onPress={() => customer && nav.navigate('Customer', { id: customer.id })}>{customer?.name ?? 'Silinmiş müşteri'}</T>
        <T c={t.sub}>{customer?.phone}</T>
      </View>

      {late > 0 && <Notice tone="danger"><T w={600} c={t.danger}>İade {late} gün gecikti{settings.lateFeePerDay ? `. Bugüne kadarki gecikme bedeli ${money(suggestedLateFee(r, now, settings))}` : ''}</T></Notice>}

      {r.kind === 'rental' ? (
        <View style={{ flexDirection: 'row' }}>
          {([['Teslim', r.pickup], ['Etkinlik', r.eventDate], [r.returnedOn ? 'Döndü' : 'İade', r.returnedOn ?? r.returnDue]] as const).map(([k, d]) => (
            <View key={k} style={{ flex: 1 }} accessibilityLabel={`${k} ${fullDay(d)}`}>
              <T s={14} c={t.sub}>{k}</T>
              <T s={19} w={600}>{shortDay(d)}</T>
              <T s={13} c={t.sub}>{longDay(d).split(' ')[2]}</T>
            </View>
          ))}
        </View>
      ) : <T>Satış, teslim {fullDay(r.pickup)}</T>}
      {r.delivery === 'cargo' && <T c={t.sub}>Kargoyla gönderilecek, {settings.cargoDays} gün yol payı var.</T>}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button small kind="soft" icon={Message} title="Mesaj" style={{ flex: 1 }} onPress={() => setSheet('message')} disabled={!customer} />
        <Button small kind="soft" icon={FileText} title="Sözleşme" style={{ flex: 1.2 }} onPress={() => void document()} disabled={!customer} />
        <Button small kind="soft" icon={Pen} title={r.signature ? 'İmzalı' : 'İmza al'} style={{ flex: 1 }} onPress={() => nav.navigate('Signature', { id })} disabled={r.status === 'cancelled'} />
      </View>

      <Section title="Ürünler" gap={0}>
        {r.lines.map((l, i) => {
          const p = products.get(l.productId);
          return <ListRow key={l.productId} left={p && <ProductPhoto product={p} />} title={`${p?.name ?? 'Silinmiş ürün'}${l.qty > 1 ? ` × ${l.qty}` : ''}`} sub={p && productSub(p)} right={<T w={500}>{money(l.price * l.qty)}</T>} onPress={p && (() => nav.navigate('Product', { id: p.id }))} last={i === r.lines.length - 1 && !r.extras.length} />;
        })}
        {r.extras.map((e, i) => <ListRow key={i} title={e.name} right={<T w={500}>{money(e.price)}</T>} last={i === r.extras.length - 1} />)}
      </Section>

      <Section title="Hesap" gap={0} action={r.status !== 'cancelled' && m.balance > 0 && <Button small kind="plain" title="Ödeme al" icon={Plus} onPress={() => setSheet('pay')} />}>
        {r.discount > 0 && <Line label="İndirim" value={money(-r.discount)} />}
        {r.lateFee > 0 && <Line label="Gecikme bedeli" value={money(r.lateFee)} />}
        {r.damageFee > 0 && <Line label={`Hasar bedeli${r.damageNote ? `: ${r.damageNote}` : ''}`} value={money(r.damageFee)} />}
        <Line label="Toplam" value={money(m.total)} strong />
        <Line label="Ödenen" value={money(m.paid)} />
        {r.status !== 'cancelled' && <Line label={m.balance < 0 ? 'Fazla ödeme' : 'Kalan'} value={money(Math.abs(m.balance))} strong tone={m.balance > 0 ? t.danger : t.good} />}
        {(r.deposit > 0 || m.depositHeld > 0) && <Line label="Depozito" value={m.depositHeld > 0 ? `${money(m.depositHeld)} sende` : waiting ? `${money(r.deposit)} alınacak` : 'Kapandı'} />}
      </Section>

      {own.length > 0 && (
        <Section title="Ödeme hareketleri" gap={0}>
          {own.map((e, i) => (
            <ListRow key={e.id} title={e.note || KIND_LABEL[e.kind]} sub={`${fullDay(e.date)}, ${e.method === 'offset' ? 'mahsup' : METHODS[e.method].toLocaleLowerCase('tr')}`}
              right={<T w={500} style={{ fontVariant: ['tabular-nums'] }}>{money(e.kind === 'refund' || e.kind === 'deposit_out' ? -e.amount : e.amount)}</T>} last={i === own.length - 1}
              onPress={e.method === 'offset' ? undefined : () => confirm({ title: 'Bu hareket silinsin mi?', body: `${fullDay(e.date)}, ${money(e.amount)}. Yanlış girildiyse sil ve yeniden gir.`, action: 'Sil', danger: true, onYes: () => remove('entries', e.id) })} />
          ))}
        </Section>
      )}

      <Section title="Randevular" gap={0} action={r.status !== 'cancelled' && <Button small kind="plain" title="Ekle" icon={Plus} onPress={() => nav.navigate('AppointmentForm', { rentalId: id, customerId: r.customerId })} />}>
        {visits.length ? visits.map((a, i) => <AppointmentRow key={a.id} item={a} last={i === visits.length - 1} />) : <T c={t.sub}>Prova ya da hizmet randevusu yok.</T>}
      </Section>
      {!!r.note && <Section title="Not"><T>{r.note}</T></Section>}
      {waiting && <Button title={r.kind === 'sale' ? 'Satışı iptal et' : 'Kiralamayı iptal et'} kind="danger" onPress={() => setSheet('cancel')} />}

      {sheet === 'pay' && <PaySheet due={m.balance} onClose={() => setSheet(null)} onPay={(amount, method) => addEntry({ date: now, kind: 'income', amount, method, category: categoryOf(r), note: '', rentalId: id })} />}
      {sheet === 'handover' && <HandoverSheet rental={r} onClose={() => setSheet(null)} />}
      {sheet === 'cancel' && <CancelSheet paid={m.paid} held={m.depositHeld} about="Ürünün tarihi boşa çıkar, bekleyen randevuları silinir." onCancel={(refund) => cancelRental(id, refund)} onClose={() => setSheet(null)} />}
      <Sheet open={sheet === 'message'} title="WhatsApp mesajı" onClose={() => setSheet(null)}>
        {customer && rentalMessages(r, customer, itemsLabel(r, products), m, settings, late).map((x) => (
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

const categoryOf = (r: Rental) => (r.kind === 'sale' ? 'Satış' : 'Kiralama');

export function PaySheet({ due, onPay, onClose }: { due: Kurus; onPay: (amount: Kurus, method: CashMethod) => void; onClose: () => void }) {
  const [amount, setAmount] = useState<Kurus | null>(due);
  const [method, setMethod] = useState<CashMethod>('cash');
  const over = amount !== null && amount > due;
  const t = useTheme();
  return (
    <Sheet open title="Ödeme al" onClose={onClose}>
      <MoneyField label={`Tutar (kalan ${money(due)})`} value={amount} onChange={setAmount} />
      <MethodPicker value={method} onChange={setMethod} />
      {over && <T c={t.danger}>Tutar kalan borçtan fazla.</T>}
      <Button title="Kaydet" disabled={!amount || over} onPress={() => { onPay(amount!, method); successFeedback(); onClose(); toast('Ödeme işlendi'); }} />
    </Sheet>
  );
}

function HandoverSheet({ rental: r, onClose }: { rental: Rental; onClose: () => void }) {
  const t = useTheme();
  const { patch, addEntry, entries } = useStore();
  const m = rentalMoney(r, entries);
  const due = Math.max(0, m.balance);
  const wanted = Math.max(0, r.deposit - m.depositHeld);
  const [amount, setAmount] = useState<Kurus | null>(due);
  const [method, setMethod] = useState<CashMethod>('cash');
  const [deposit, setDeposit] = useState<Kurus | null>(wanted);
  const [depositMethod, setDepositMethod] = useState<CashMethod>('cash');
  const now = today();
  const early = r.kind === 'rental' && r.delivery === 'store' && now < r.pickup;
  const bad = amount === null || deposit === null || amount > due;
  const done = () => {
    const base = { date: now, rentalId: r.id, note: '' };
    if (amount) addEntry({ ...base, kind: 'income', amount, method, category: categoryOf(r) });
    if (deposit) addEntry({ ...base, kind: 'deposit_in', amount: deposit, method: depositMethod, category: 'Depozito' });
    // Erken çıkan ürün takvimde bugünden itibaren dolu görünmeli.
    patch('rentals', r.id, { status: 'out', ...(early ? { pickup: now } : {}) });
    successFeedback();
    onClose();
    toast(r.delivery === 'cargo' ? 'Kargoya verildi' : 'Teslim edildi');
  };
  return (
    <Sheet open title={r.delivery === 'cargo' ? 'Kargoya ver' : 'Teslim et'} onClose={onClose}>
      {due > 0 && (
        <>
          <MoneyField label={`Şimdi alınan ödeme (kalan ${money(due)})`} value={amount} onChange={setAmount} />
          <MethodPicker value={method} onChange={setMethod} />
        </>
      )}
      {r.kind === 'rental' && (
        <>
          <MoneyField label="Alınan depozito" value={deposit} onChange={setDeposit} />
          {!!deposit && <MethodPicker value={depositMethod} onChange={setDepositMethod} />}
        </>
      )}
      {!r.signature && r.kind === 'rental' && <T c={t.sub}>Sözleşme henüz imzalanmadı.</T>}
      {early && <T c={t.sub}>Teslim tarihi {fullDay(r.pickup)} yerine bugün olarak işlenecek.</T>}
      {amount !== null && amount > due && <T c={t.danger}>Ödeme kalan borçtan fazla.</T>}
      <Button title={amount !== null && amount < due ? `${money(due - amount)} borçla teslim et` : 'Teslim et'} disabled={bad} onPress={done} />
    </Sheet>
  );
}

export function CancelSheet({ paid, held = 0, about, onCancel, onClose }: { paid: Kurus; held?: Kurus; about: string; onCancel: (refund: { amount: Kurus; method: CashMethod }) => void; onClose: () => void }) {
  const t = useTheme();
  const [amount, setAmount] = useState<Kurus | null>(0);
  const [method, setMethod] = useState<CashMethod>('cash');
  const bad = amount === null || amount > paid;
  return (
    <Sheet open title="İptal et" onClose={onClose}>
      <T c={t.sub}>{about}</T>
      {paid > 0 && (
        <>
          <T>Müşteriden {money(paid)} alındı. Geri vereceğin tutarı yaz; kalanı gelirde durur.</T>
          <MoneyField label="Geri verilecek" value={amount} onChange={setAmount} />
          {bad && amount !== null && <T c={t.danger}>Alınandan fazla iade edilemez.</T>}
        </>
      )}
      {held > 0 && <T>{money(held)} depozito da müşteriye geri verilir.</T>}
      {(!!amount || held > 0) && <MethodPicker value={method} onChange={setMethod} />}
      <Button title="İptal et" kind="danger" disabled={bad} onPress={() => { onCancel({ amount: amount!, method }); onClose(); toast('İptal edildi'); }} />
    </Sheet>
  );
}

export function ReturnFormScreen() {
  const t = useTheme();
  const nav = useNav();
  const { id } = useParams<'ReturnForm'>();
  const { rentals, entries, settings, returnRental } = useStore();
  const { products, customers } = useLookups();
  const now = today();
  const r = rentals.find((x) => x.id === id);
  const [date, setDate] = useState(now);
  const [lateFee, setLateFee] = useState<Kurus | null>(r ? suggestedLateFee(r, now, settings) : 0);
  const [damageFee, setDamageFee] = useState<Kurus | null>(0);
  const [damageNote, setDamageNote] = useState('');
  const [useDeposit, setUseDeposit] = useState(true);
  const [refundDeposit, setRefundDeposit] = useState(true);
  const [method, setMethod] = useState<CashMethod>('cash');
  if (!r || r.status !== 'out') return <Page><Empty title="İade alınacak ürün yok" body="Bu kiralama zaten kapanmış." action={<Button title="Geri dön" onPress={() => nav.goBack()} />} /></Page>;

  const late = Math.max(0, diffDays(r.returnDue, date));
  const input = { lateFee: lateFee ?? 0, damageFee: damageFee ?? 0, useDeposit, refundDeposit };
  const held = rentalMoney(r, entries).depositHeld;
  const result = settleReturn(r, entries, input);
  const bad = lateFee === null || damageFee === null;
  return (
    <Page footer={
      <Button title="İadeyi tamamla" disabled={bad} onPress={() => {
        returnRental(id, { ...input, date, damageNote: damageNote.trim(), method });
        successFeedback();
        nav.goBack();
        toast('İade alındı, ürün bakımda');
      }} />
    }>
      <View>
        <T s={24} w={700}>{customers.get(r.customerId)?.name}</T>
        <T c={t.sub}>{itemsLabel(r, products)}</T>
      </View>
      <DayField label="Geri geldiği gün" value={date} min={r.pickup} onChange={(d) => { const day = d > now ? now : d; setDate(day); setLateFee(suggestedLateFee(r, day, settings)); }} />
      <Section title="Gecikme ve hasar" gap={12}>
        <MoneyField label={late ? `Gecikme bedeli (${late} gün)` : 'Gecikme bedeli (zamanında geldi)'} value={lateFee} onChange={setLateFee} />
        <MoneyField label="Hasar bedeli" value={damageFee} onChange={setDamageFee} />
        {!!damageFee && <Field label="Hasar açıklaması" value={damageNote} onChangeText={setDamageNote} placeholder="Etek ucunda yırtık" />}
      </Section>
      {held > 0 && (
        <Section title={`Depozito, ${money(held)}`} gap={4}>
          <ToggleRow title="Borcu depozitodan düş" value={useDeposit} onChange={setUseDeposit} />
          <ToggleRow title="Kalanı şimdi geri ver" value={refundDeposit} onChange={setRefundDeposit} />
          {result.refund > 0 && <MethodPicker value={method} onChange={setMethod} />}
        </Section>
      )}
      <Notice tone={result.balance > 0 ? 'warn' : 'good'}>
        <View>
          {result.offset > 0 && <Line label="Depozitodan kesilen" value={money(result.offset)} />}
          {held > 0 && <Line label="Müşteriye geri verilecek" value={money(result.refund)} strong />}
          <Line label="Müşterinin kalan borcu" value={money(Math.max(0, result.balance))} strong />
        </View>
      </Notice>
    </Page>
  );
}
