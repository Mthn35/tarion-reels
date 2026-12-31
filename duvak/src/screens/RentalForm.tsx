import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { alternatives, check, nextFreePickup, type Check, type Request } from '../domain/availability';
import { addDays, diffDays, fullDay, maxDay, shortDay, today } from '../domain/dates';
import { rentalMoney, rentalTotal } from '../domain/finance';
import { money } from '../domain/money';
import { whatsappNumber } from '../domain/messages';
import { type Customer, type Extra, type ID, type Kurus, type Method, type Product, type Rental, type RentalLine } from '../domain/types';
import { useNav, useParams } from '../nav';
import { successFeedback } from '../platform/haptics';
import { newId, useIndex, useStore } from '../store/useStore';
import { confirm, toast } from '../ui/feedback';
import { ProductPhoto } from '../ui/Garment';
import { ChevronRight, Plus, Trash } from '../ui/icons';
import { Button, Chip, ChipScroll, css, DayField, Empty, Field, IconButton, ListRow, MoneyField, Notice, Page, SearchField, Section, Segmented, Sheet, StatusTag, T } from '../ui/kit';
import { matches, MethodPicker, productSub, useLookups } from '../ui/records';
import { useTheme } from '../ui/theme';

const EXTRAS = ['Duvak', 'Taç', 'Tadilat', 'Kuru temizleme', 'Gelin saçı', 'Gelin makyajı'];
/** Tutar kutusu okunamazsa null olur; kaydetmeden önce hepsinin sayı olduğu denetlenir. */
type Line = Omit<RentalLine, 'price'> & { price: Kurus | null };
type ExtraDraft = { key: ID; name: string; price: Kurus | null };

const clashText = (c: Check, req: Request) => {
  if (!c.from || !c.to) return 'İstenen adet stokta yok.';
  if (c.to > '9000') return 'Bu ürün satılmış.';
  const days = c.from === c.to ? shortDay(c.from) : `${shortDay(c.from)} – ${shortDay(c.to)}`;
  if (req.kind === 'sale') return `Bu ürünün ${days} arasında kiralaması var.`;
  return c.level === 'hard' ? `Bu tarihlerde dolu (${days}).` : `Hazırlık ya da bakım günü çakışıyor (${days}).`;
};

export function RentalFormScreen() {
  const t = useTheme();
  const nav = useNav();
  const params = useParams<'RentalForm'>();
  const store = useStore();
  const { products: productList, rentals, settings, entries } = store;
  const { products, customers } = useLookups();
  const index = useIndex();
  const now = today();
  const old = rentals.find((r) => r.id === params?.id);

  const [kind, setKind] = useState<Rental['kind']>(old?.kind ?? 'rental');
  const [customerId, setCustomerId] = useState<ID | null>(old?.customerId ?? params?.customerId ?? null);
  const [dates, setDates] = useState(() => {
    if (old) return { pickup: old.pickup, eventDate: old.eventDate, returnDue: old.returnDue };
    const pickup = params?.pickup ?? addDays(now, 1);
    return { pickup, eventDate: addDays(pickup, 1), returnDue: addDays(pickup, 2) };
  });
  const [delivery, setDelivery] = useState<Rental['delivery']>(old?.delivery ?? 'store');
  const priceOf = (p: Product, k = kind) => (k === 'sale' ? p.salePrice : p.rentPrice);
  const [lines, setLines] = useState<Line[]>(() => {
    if (old) return old.lines;
    const p = products.get(params?.productId ?? '');
    return p ? [{ productId: p.id, qty: 1, price: priceOf(p) }] : [];
  });
  const [extras, setExtras] = useState<ExtraDraft[]>(() => (old?.extras ?? []).map((e) => ({ ...e, key: newId() })));
  const [discount, setDiscount] = useState<Kurus | null>(old?.discount ?? 0);
  const [deposit, setDeposit] = useState<Kurus | null>(old?.deposit ?? 0);
  const [advance, setAdvance] = useState<Kurus | null>(0);
  const [method, setMethod] = useState<Exclude<Method, 'offset'>>('cash');
  const [note, setNote] = useState(old?.note ?? '');
  const [sheet, setSheet] = useState<'customer' | 'product' | null>(null);
  const [tried, setTried] = useState(false);

  const sale = kind === 'sale';
  const req: Request = useMemo(() => ({ kind, pickup: dates.pickup, returnDue: sale ? dates.pickup : dates.returnDue, delivery }), [kind, sale, dates, delivery]);
  const checks = useMemo(() => new Map(lines.map((l) => {
    const p = products.get(l.productId);
    return [l.productId, p ? check(p, l.qty, req, index, settings, now, old?.id) : null] as const;
  })), [lines, products, req, index, settings, now, old?.id]);
  const levels = [...checks.values()].map((c) => c?.level);

  const moveEvent = (d: string) => setDates((x) => {
    const shift = diffDays(x.eventDate, d);
    return { eventDate: d, pickup: old ? addDays(x.pickup, shift) : maxDay(now, addDays(x.pickup, shift)), returnDue: addDays(x.returnDue, shift) };
  });
  const switchKind = (k: Rental['kind']) => {
    setKind(k);
    setLines((ls) => ls.map((l) => { const p = products.get(l.productId); return p ? { ...l, price: priceOf(p, k) } : l; }));
    if (k === 'sale') setDates((x) => ({ ...x, pickup: now, eventDate: now, returnDue: now }));
    else setDates((x) => ({ ...x, returnDue: maxDay(x.returnDue, addDays(x.pickup, 2)) }));
  };
  const addProduct = (p: Product) => setLines((ls) => (ls.some((l) => l.productId === p.id)
    ? ls.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l))
    : [...ls, { productId: p.id, qty: 1, price: priceOf(p) }]));
  const setLine = (id: ID, c: Partial<Line>) => setLines((ls) => ls.map((l) => (l.productId === id ? { ...l, ...c } : l)));

  const total = rentalTotal({
    lines: lines.map((l) => ({ ...l, price: l.price ?? 0 })), extras: extras.map((e) => ({ name: e.name, price: e.price ?? 0 })),
    discount: discount ?? 0, lateFee: old?.lateFee ?? 0, damageFee: old?.damageFee ?? 0,
  });
  const paid = old ? rentalMoney(old, entries).paid : 0;
  const customer = customers.get(customerId ?? '');

  const write = () => {
    const id = old?.id ?? newId();
    const rental: Rental = {
      ...(old ?? { id, no: store.nextNo(), status: 'reserved', lateFee: 0, damageFee: 0, damageNote: '', createdAt: now }),
      kind, customerId: customerId!, delivery, note: note.trim(), discount: discount!, deposit: sale ? 0 : deposit!,
      pickup: dates.pickup, eventDate: sale ? dates.pickup : dates.eventDate, returnDue: sale ? dates.pickup : dates.returnDue,
      lines: lines.map((l) => ({ ...l, price: l.price! })), extras: extras.filter((e) => e.name.trim()).map((e): Extra => ({ name: e.name.trim(), price: e.price! })),
    };
    // İmzalanan metin değiştiyse eski imza yeni koşullara ait sayılmaz.
    if (old?.signature && JSON.stringify([old.lines, old.extras, old.discount, old.deposit, old.pickup, old.returnDue, old.customerId]) !==
      JSON.stringify([rental.lines, rental.extras, rental.discount, rental.deposit, rental.pickup, rental.returnDue, rental.customerId])) {
      delete rental.signature;
      delete rental.signedAt;
    }
    store.put('rentals', rental);
    if (!old && advance! > 0) store.addEntry({ date: now, kind: 'income', amount: advance!, method, category: sale ? 'Satış' : 'Kiralama', note: advance! < total ? 'Kapora' : '', rentalId: id });
    successFeedback();
    if (old) nav.goBack();
    else nav.replace('Rental', { id });
    toast(old ? 'Değişiklik kaydedildi' : `${rental.no} numaralı ${sale ? 'satış' : 'kiralama'} açıldı`);
  };

  const save = () => {
    setTried(true);
    if (!customer) return toast('Müşteri seç');
    if (!lines.length) return toast('En az bir ürün ekle');
    if ([...lines.map((l) => l.price), ...extras.map((e) => e.price), discount, deposit, advance].includes(null)) return toast('Hatalı yazılmış bir tutar var');
    if (extras.some((e) => e.price! > 0 && !e.name.trim())) return toast('Ek hizmetin adını yaz');
    if (levels.includes('hard')) return toast('Dolu olan ürünü değiştir ya da tarihi kaydır');
    if (!old && advance! > total) return toast('Alınan ödeme toplamdan fazla');
    if (levels.includes('soft'))
      return confirm({ title: 'Ara süre kısalıyor', body: 'Ürünün hazırlık ya da bakım günü başka bir işle çakışıyor. Yetiştirebileceksen kaydet.', action: 'Yine de kaydet', onYes: write });
    write();
  };

  return (
    <Page footer={
      <View style={[css.row, { gap: 14 }]}>
        <View style={{ flex: 1 }}>
          <T s={14} c={t.sub}>{old && paid ? `Toplam, ${money(paid)} ödendi` : 'Toplam'}</T>
          <T s={22} w={700} style={{ fontVariant: ['tabular-nums'] }}>{money(total)}</T>
        </View>
        <Button title="Kaydet" style={{ flex: 1.2 }} onPress={save} />
      </View>
    }>
      {!old && <Segmented value={kind} onChange={switchKind} options={[['rental', 'Kiralama'], ['sale', 'Satış']]} />}

      <Section title="Müşteri" gap={0}>
        {customer
          ? <ListRow title={customer.name} sub={customer.phone} right={<ChevronRight size={20} color={t.sub} />} onPress={() => setSheet('customer')} last />
          : <Button title="Müşteri seç" kind={tried ? 'danger' : 'soft'} icon={Plus} onPress={() => setSheet('customer')} />}
      </Section>

      <Section title="Tarih" gap={12}>
        {sale ? (
          <DayField label="Teslim" value={dates.pickup} min={old ? undefined : now} onChange={(pickup) => setDates((x) => ({ ...x, pickup }))} />
        ) : (
          <>
            <DayField label="Düğün ya da etkinlik günü" value={dates.eventDate} min={old ? undefined : now} onChange={moveEvent} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <DayField label="Teslim" value={dates.pickup} min={old ? undefined : now} style={{ flex: 1 }} onChange={(pickup) => setDates((x) => ({ ...x, pickup, returnDue: maxDay(x.returnDue, pickup) }))} />
              <DayField label="İade" value={dates.returnDue} min={dates.pickup} style={{ flex: 1 }} onChange={(returnDue) => setDates((x) => ({ ...x, returnDue }))} />
            </View>
          </>
        )}
        <Segmented value={delivery} onChange={setDelivery} options={[['store', 'Mağazadan'], ['cargo', 'Kargoyla']]} />
        {delivery === 'cargo' && !sale && <T s={14} c={t.sub}>Takvimde gidiş ve dönüş için {settings.cargoDays} gün kargo payı ayrılır.</T>}
      </Section>

      <Section title="Ürünler" gap={14}>
        {lines.map((l) => {
          const p = products.get(l.productId);
          if (!p) return null;
          const c = checks.get(l.productId);
          const swap = c?.level === 'hard' ? alternatives(p, l.qty, req, productList, index, settings, now, lines.map((x) => x.productId)) : [];
          const next = c && c.level !== 'ok' && !sale ? nextFreePickup(p, l.qty, req, index, settings, now, old?.id) : null;
          return (
            <View key={l.productId} style={{ gap: 10 }}>
              <View style={[css.row, { gap: 12 }]}>
                <ProductPhoto product={p} size={64} />
                <View style={{ flex: 1 }}>
                  <T w={600} numberOfLines={1}>{p.name}</T>
                  <T s={14} c={t.sub} numberOfLines={1}>{productSub(p)}</T>
                </View>
                <IconButton icon={Trash} label={`${p.name} çıkar`} color={t.danger} size={20} onPress={() => setLines((ls) => ls.filter((x) => x.productId !== p.id))} />
              </View>
              <View style={[css.row, { gap: 10, alignItems: 'flex-end' }]}>
                <MoneyField label={l.qty > 1 ? 'Bir adedin fiyatı' : 'Fiyat'} value={l.price} onChange={(price) => setLine(p.id, { price })} style={{ flex: 1 }} />
                {p.quantity > 1 && (
                  <View style={{ flex: 1 }}>
                    <Segmented value={String(l.qty)} onChange={(q) => setLine(p.id, { qty: +q })} options={Array.from({ length: Math.min(4, Math.max(p.quantity, l.qty)) }, (_, i) => [String(i + 1), String(i + 1)] as const)} />
                  </View>
                )}
              </View>
              {c && c.level !== 'ok' && (
                <Notice tone={c.level === 'hard' ? 'danger' : 'warn'}>
                  <T w={600} c={c.level === 'hard' ? t.danger : t.warnInk}>{clashText(c, req)}</T>
                  {next && <Button small kind="soft" title={`İlk uygun teslim: ${fullDay(next)}`} onPress={() => { const n = diffDays(dates.pickup, next); setDates((x) => ({ pickup: next, eventDate: addDays(x.eventDate, n), returnDue: addDays(x.returnDue, n) })); }} />}
                  {swap.length > 0 && <T s={14} c={t.sub}>Bu tarihte müsait benzerleri</T>}
                  {swap.map((a, i) => (
                    <ListRow key={a.id} left={<ProductPhoto product={a} size={44} />} title={a.name} sub={productSub(a)} last={i === swap.length - 1}
                      right={<Button small title="Değiştir" onPress={() => setLines((ls) => ls.map((x) => (x.productId === p.id ? { ...x, productId: a.id, price: priceOf(a) } : x)))} />} />
                  ))}
                </Notice>
              )}
            </View>
          );
        })}
        <Button title={lines.length ? 'Ürün daha ekle' : 'Ürün seç'} kind={tried && !lines.length ? 'danger' : 'soft'} icon={Plus} onPress={() => setSheet('product')} />
      </Section>

      <Section title="Ek ürün ve hizmet" gap={12}>
        {extras.map((e) => (
          <View key={e.key} style={[css.row, { gap: 8, alignItems: 'flex-end' }]}>
            <Field label="Ad" value={e.name} style={{ flex: 1.3 }} onChangeText={(name) => setExtras((xs) => xs.map((x) => (x.key === e.key ? { ...x, name } : x)))} />
            <MoneyField label="Tutar" value={e.price} style={{ flex: 1 }} onChange={(price) => setExtras((xs) => xs.map((x) => (x.key === e.key ? { ...x, price } : x)))} />
            <IconButton icon={Trash} label={`${e.name || 'Hizmet'} çıkar`} color={t.danger} size={20} onPress={() => setExtras((xs) => xs.filter((x) => x.key !== e.key))} />
          </View>
        ))}
        <ChipScroll>
          {EXTRAS.filter((n) => !extras.some((e) => e.name === n)).map((name) => <Chip key={name} label={name} onPress={() => setExtras((xs) => [...xs, { key: newId(), name, price: 0 }])} />)}
          <Chip label="Başka" onPress={() => setExtras((xs) => [...xs, { key: newId(), name: '', price: 0 }])} />
        </ChipScroll>
      </Section>

      <Section title="Ödeme" gap={12}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <MoneyField label="İndirim" value={discount} onChange={setDiscount} style={{ flex: 1 }} />
          {!sale && <MoneyField label="Depozito (iade edilir)" value={deposit} onChange={setDeposit} style={{ flex: 1 }} />}
        </View>
        {!old && (
          <>
            <MoneyField label={sale ? 'Şimdi alınan ödeme' : 'Şimdi alınan kapora'} value={advance} onChange={setAdvance} />
            {!!advance && <MethodPicker value={method} onChange={setMethod} />}
            {!!advance && advance <= total && <T c={t.sub}>Kalan {money(total - advance)}</T>}
          </>
        )}
      </Section>
      <Field label="Not" value={note} onChangeText={setNote} multiline placeholder="Tadilat isteği, teslim saati" />

      <CustomerSheet open={sheet === 'customer'} onClose={() => setSheet(null)} onPick={(c) => { setCustomerId(c.id); setSheet(null); }} />
      <ProductSheet open={sheet === 'product'} onClose={() => setSheet(null)} req={req} exceptId={old?.id} chosen={lines} onPick={(p) => { addProduct(p); setSheet(null); }} />
    </Page>
  );
}

export function CustomerSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (c: Customer) => void }) {
  const t = useTheme();
  const { customers, put } = useStore();
  const [query, setQuery] = useState('');
  const [phone, setPhone] = useState('');
  const [bad, setBad] = useState(false);
  const shown = customers.filter((c) => matches(query, c.name, c.phone, c.phone.replace(/\D/g, ''))).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const add = () => {
    if (phone.trim() && !whatsappNumber(phone)) return setBad(true);
    const c: Customer = { id: newId(), name: query.trim(), phone: phone.trim(), instagram: '', note: '', measures: {}, createdAt: today() };
    put('customers', c);
    pick(c);
  };
  const pick = (c: Customer) => { setQuery(''); setPhone(''); setBad(false); onPick(c); };
  return (
    <Sheet open={open} title="Müşteri" onClose={onClose} scroll={false}>
      <SearchField label="Ara ya da yeni ad yaz" value={query} onChange={setQuery} />
      <FlatList
        data={shown}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, marginTop: 8 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        renderItem={({ item }) => <ListRow title={item.name} sub={item.phone} onPress={() => pick(item)} />}
        ListFooterComponent={query.trim() ? (
          <View style={{ gap: 12, paddingTop: 18 }}>
            <T w={600}>Yeni müşteri: {query.trim()}</T>
            <Field label="Telefon" value={phone} onChangeText={(v) => { setPhone(v); setBad(false); }} keyboardType="phone-pad" placeholder="05xx xxx xx xx" error={bad ? 'Numara eksik görünüyor' : null} />
            <Button title="Ekle ve seç" icon={Plus} onPress={add} />
          </View>
        ) : !customers.length ? <T c={t.sub} center style={{ paddingTop: 24 }}>Yukarıya müşterinin adını yaz, yeni kayıt açılır.</T> : undefined}
      />
    </Sheet>
  );
}

function ProductSheet({ open, onClose, onPick, req, exceptId, chosen }: { open: boolean; onClose: () => void; onPick: (p: Product) => void; req: Request; exceptId?: ID; chosen: Line[] }) {
  const t = useTheme();
  const nav = useNav();
  const { products, settings } = useStore();
  const index = useIndex();
  const now = today();
  const [query, setQuery] = useState('');
  const order = { ok: 0, soft: 1, hard: 2 };
  const rows = !open ? [] : products
    .filter((p) => !p.retired && matches(query, p.name, p.code, p.size, p.color))
    .map((p) => ({ p, c: check(p, (chosen.find((l) => l.productId === p.id)?.qty ?? 0) + 1, req, index, settings, now, exceptId) }))
    .sort((a, b) => order[a.c.level] - order[b.c.level] || a.p.name.localeCompare(b.p.name, 'tr'));
  return (
    <Sheet open={open} title={req.kind === 'sale' ? 'Satılacak ürün' : `${shortDay(req.pickup)} – ${shortDay(req.returnDue)} için ürün`} onClose={onClose} scroll={false}>
      <SearchField label="Ad, kod, beden ya da renk ara" value={query} onChange={setQuery} />
      <FlatList
        data={rows}
        keyExtractor={(r) => r.p.id}
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1, marginTop: 8 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        renderItem={({ item: { p, c } }) => (
          <ListRow
            left={<ProductPhoto product={p} />}
            title={p.name}
            sub={`${productSub(p)}\n${c.level === 'ok' ? money(req.kind === 'sale' ? p.salePrice : p.rentPrice) : clashText(c, req)}`}
            right={<StatusTag status={c.level === 'ok' ? 'free' : c.level === 'soft' ? 'care' : 'rented'} label={c.level === 'ok' ? 'Boş' : c.level === 'soft' ? 'Sıkışık' : 'Dolu'} />}
            onPress={() => { setQuery(''); onPick(p); }}
          />
        )}
        ListEmptyComponent={products.length
          ? <T c={t.sub} center style={{ paddingTop: 24 }}>Uyan ürün yok.</T>
          : <Empty title="Henüz ürün yok" body="Kiralama açmak için önce ürün ekle." action={<Button title="Ürün ekle" icon={Plus} onPress={() => { onClose(); nav.navigate('ProductForm'); }} />} />}
      />
    </Sheet>
  );
}
