import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alternatives, check, dayInfo, STATUS_LABEL, utilisation } from '../domain/availability';
import { addDays, monthOf, shortDay, today } from '../domain/dates';
import { labelHtml } from '../domain/documents';
import { productStats } from '../domain/finance';
import { money } from '../domain/money';
import { CATEGORIES, type Category, type DayKey, type Product } from '../domain/types';
import { useNav, useParams } from '../nav';
import { deletePhoto, shareDocument, takePhoto } from '../platform/files';
import { newId, useIndex, useStore } from '../store/useStore';
import { attempt, confirm, toast } from '../ui/feedback';
import { ProductPhoto } from '../ui/Garment';
import { Calendar, Camera, ImageIcon, Pencil, Plus, Scan, Trash, Wrench } from '../ui/icons';
import {
  Button, Chip, ChipScroll, css, DayField, Empty, Field, IconButton, ListRow, MoneyField, MonthCalendar, Page, SearchField, Section, Sheet, StatusTag, Stepper, T, Wrap,
} from '../ui/kit';
import { matches, productSub, RentalRow, ToggleRow } from '../ui/records';
import { COLOUR_NAMES, solidStatus, statusColor, useTheme } from '../ui/theme';

export function ProductsScreen() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const now = today();
  const { products, settings } = useStore();
  const index = useIndex();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [dates, setDates] = useState<{ from: DayKey; to: DayKey } | null>(null);
  const [picking, setPicking] = useState(false);

  const used = [...new Set(products.map((p) => p.category))];
  const shown = useMemo(() => products.filter((p) =>
    (!category || p.category === category) && matches(query, p.name, p.code, p.size, p.color) &&
    (!dates || (!p.retired && check(p, 1, { kind: 'rental', delivery: 'store', pickup: dates.from, returnDue: dates.to }, index, settings, now).level === 'ok')),
  ).sort((a, b) => Number(a.retired) - Number(b.retired) || a.name.localeCompare(b.name, 'tr')), [products, category, query, dates, index, settings, now]);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 10 }}>
      <View style={[css.page, { gap: 12, paddingBottom: 8 }]}>
        <View style={[css.row, { justifyContent: 'space-between' }]}>
          <T s={28} w={700} accessibilityRole="header">Ürünler</T>
          <View style={css.row}>
            <IconButton icon={Scan} label="Etiket okut" onPress={() => nav.navigate('Scan')} />
            <Button small title="Ekle" icon={Plus} onPress={() => nav.navigate('ProductForm')} />
          </View>
        </View>
        {products.length > 0 && (
          <>
            <SearchField label="Ad, kod, beden ya da renk ara" value={query} onChange={setQuery} />
            <ChipScroll>
              <Chip label={dates ? `${shortDay(dates.from)} – ${shortDay(dates.to)} boş olanlar` : 'Tarihe göre boş'} on={!!dates} onPress={() => (dates ? setDates(null) : setPicking(true))} />
              {used.map((c) => <Chip key={c} label={CATEGORIES[c]} on={category === c} onPress={() => setCategory(category === c ? null : c)} />)}
            </ChipScroll>
          </>
        )}
      </View>
      <FlatList
        data={shown}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[css.page, { paddingBottom: 32 }]}
        renderItem={({ item, index: i }) => {
          const info = dayInfo(item, now, index);
          return (
            <ListRow
              left={<ProductPhoto product={item} size={68} />}
              title={item.name}
              sub={`${productSub(item)}\n${money(item.rentPrice)}`}
              right={item.retired ? <T s={14} c={t.sub}>Arşivde</T> : <StatusTag status={info.status} label={item.quantity > 1 && info.free ? `${info.free} müsait` : undefined} />}
              onPress={() => nav.navigate('Product', { id: item.id })}
              last={i === shown.length - 1}
            />
          );
        }}
        ListEmptyComponent={products.length
          ? <Empty title="Uyan ürün yok" body={dates ? 'Bu tarihlerde hazırlık ve bakım payıyla birlikte boş ürün kalmamış.' : 'Aramayı ya da filtreyi değiştir.'} />
          : <Empty title="Henüz ürün yok" body="Her elbiseyi kodu, bedeni ve fiyatıyla ekle. Fotoğrafı sonra da koyabilirsin." action={<Button title="Ürün ekle" icon={Plus} onPress={() => nav.navigate('ProductForm')} />} />}
      />
      <DateRangeSheet open={picking} onClose={() => setPicking(false)} onPick={setDates} />
    </View>
  );
}

function DateRangeSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: { from: DayKey; to: DayKey }) => void }) {
  const now = today();
  const [from, setFrom] = useState(now);
  const [to, setTo] = useState(addDays(now, 3));
  return (
    <Sheet open={open} title="Bu tarihlerde boş olanlar" onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <DayField label="Teslim" value={from} min={now} style={{ flex: 1 }} onChange={(d) => { setFrom(d); if (to < d) setTo(d); }} />
        <DayField label="İade" value={to} min={from} style={{ flex: 1 }} onChange={setTo} />
      </View>
      <Button title="Boş ürünleri göster" onPress={() => { onPick({ from, to }); onClose(); }} />
    </Sheet>
  );
}

export function ProductScreen() {
  const t = useTheme();
  const nav = useNav();
  const { id } = useParams<'Product'>();
  const { products, rentals, maintenance, settings, patch, remove } = useStore();
  const index = useIndex();
  const now = today();
  const [month, setMonth] = useState(monthOf(now));
  const [care, setCare] = useState(false);
  const product = products.find((p) => p.id === id);
  if (!product) return <Page><Empty title="Ürün bulunamadı" body="Bu ürün silinmiş olabilir." /></Page>;

  const own = rentals.filter((r) => r.lines.some((l) => l.productId === id)).sort((a, b) => b.pickup.localeCompare(a.pickup));
  const stats = productStats(product, rentals);
  const busy = utilisation(product, index, addDays(now, -89), now);
  const info = dayInfo(product, now, index);
  const open = maintenance.filter((m) => m.productId === id && m.to >= now);
  const similar = info.status === 'free' ? [] : alternatives(product, 1, { kind: 'rental', delivery: 'store', pickup: now, returnDue: addDays(now, 2) }, products, index, settings, now);

  const drop = () =>
    own.length || open.length
      ? confirm({
          title: product.retired ? 'Ürün rafa dönsün mü?' : 'Ürün arşivlensin mi?',
          body: product.retired ? 'Ürün yeniden kiralanabilir olur.' : 'Geçmiş kiralamaları ve kazancı saklanır, yeni kiralamada görünmez.',
          action: product.retired ? 'Rafa al' : 'Arşivle',
          onYes: () => patch('products', id, { retired: !product.retired }),
        })
      : confirm({ title: 'Ürün silinsin mi?', body: 'Bu işlem geri alınamaz.', action: 'Sil', danger: true, onYes: () => { deletePhoto(product.photo); nav.goBack(); remove('products', id); } });

  const facts: [string, string][] = [
    ['Kiralama', String(stats.rentals)],
    ['Kazanç', money(stats.revenue)],
    ['Son 90 gün doluluk', `%${Math.round(busy * 100)}`],
    ['Maliyet sonrası', stats.profit === null ? 'Maliyet girilmedi' : money(stats.profit)],
  ];

  return (
    <Page footer={
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Etiket" kind="soft" icon={Scan} onPress={() => void attempt(() => shareDocument(labelHtml(product, settings), `etiket-${product.code}`), 'Etiket hazırlanamadı')} />
        <Button title="Kirala" icon={Calendar} disabled={product.retired} style={{ flex: 1 }} onPress={() => nav.navigate('RentalForm', { productId: id })} />
      </View>
    }>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <ProductPhoto product={product} size={150} />
        <View style={{ flex: 1, gap: 5, justifyContent: 'center' }}>
          <T s={24} w={700}>{product.name}</T>
          <T c={t.sub}>{CATEGORIES[product.category]}, {productSub(product)}</T>
          <T s={19} w={600}>{money(product.rentPrice)}</T>
          {product.retired ? <T c={t.sub}>Arşivde</T> : <StatusTag status={info.status} label={`Bugün ${product.quantity > 1 && info.free ? `${info.free} adet müsait` : STATUS_LABEL[info.status].toLocaleLowerCase('tr')}`} />}
        </View>
      </View>

      {similar.length > 0 && (
        <Section title="Bugün müsait benzerleri" gap={0}>
          {similar.map((p, i) => <ListRow key={p.id} left={<ProductPhoto product={p} size={44} />} title={p.name} sub={productSub(p)} right={<T w={600}>{money(p.rentPrice)}</T>} onPress={() => nav.push('Product', { id: p.id })} last={i === similar.length - 1} />)}
        </Section>
      )}

      <Section title="Müsaitlik" action={<Button small kind="plain" icon={Wrench} title="Bakıma al" onPress={() => setCare(true)} />}>
        <MonthCalendar
          month={month}
          onMonth={setMonth}
          onPick={(d) => {
            const s = dayInfo(product, d, index).segments.find((x) => x.rentalId);
            if (s?.rentalId) nav.navigate('Rental', { id: s.rentalId });
            else if (d >= now && !product.retired) nav.navigate('RentalForm', { productId: id, pickup: d });
          }}
          mark={(d) => { const { status } = dayInfo(product, d, index); return status === 'free' ? null : status === 'rented' || status === 'sold' ? { color: solidStatus(status), solid: true } : { color: statusColor(t, status), solid: false }; }}
          dayLabel={(d) => STATUS_LABEL[dayInfo(product, d, index).status]}
        />
        <Wrap>{(['rented', 'cargo', 'prep', 'care'] as const).map((k) => <View key={k} style={{ marginRight: 8 }}><StatusTag status={k} /></View>)}</Wrap>
        {open.map((m) => (
          <ListRow key={m.id} title={m.reason || 'Bakım'} sub={`${shortDay(m.from)} – ${shortDay(m.to)}`} last
            right={<Button small kind="soft" title="Bitti" onPress={() => { if (m.from >= now) remove('maintenance', m.id); else patch('maintenance', m.id, { to: addDays(now, -1) }); toast('Ürün yeniden müsait'); }} />} />
        ))}
      </Section>

      <Section title="Kazanç">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 }}>
          {facts.map(([k, v]) => <View key={k} style={{ width: '50%', paddingRight: 10 }}><T s={14} c={t.sub}>{k}</T><T s={19} w={600}>{v}</T></View>)}
        </View>
        {!!stats.rentalsToBreakEven && <T c={t.sub}>Maliyetini çıkarmasına yaklaşık {stats.rentalsToBreakEven} kiralama kaldı.</T>}
      </Section>

      {!!product.note && <Section title="Not"><T>{product.note}</T></Section>}
      {own.length > 0 && <Section title="Kiralamalar" gap={0}>{own.slice(0, 12).map((r, i) => <RentalRow key={r.id} rental={r} last={i === Math.min(own.length, 12) - 1} />)}</Section>}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Düzenle" kind="soft" icon={Pencil} style={{ flex: 1 }} onPress={() => nav.navigate('ProductForm', { id })} />
        <Button title={own.length || open.length ? (product.retired ? 'Rafa al' : 'Arşivle') : 'Sil'} kind="danger" icon={Trash} style={{ flex: 1 }} onPress={drop} />
      </View>
      <CareSheet product={product} open={care} onClose={() => setCare(false)} />
    </Page>
  );
}

function CareSheet({ product, open, onClose }: { product: Product; open: boolean; onClose: () => void }) {
  const now = today();
  const put = useStore((s) => s.put);
  const { settings } = useStore();
  const index = useIndex();
  const [from, setFrom] = useState(now);
  const [to, setTo] = useState(addDays(now, 2));
  const [reason, setReason] = useState('');
  const t = useTheme();
  const clash = check(product, 1, { kind: 'rental', delivery: 'store', pickup: from, returnDue: to }, index, { ...settings, prepDays: 0, careDays: 0 }, now).level === 'hard';
  return (
    <Sheet open={open} title="Bakıma al" onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <DayField label="Başlangıç" value={from} min={now} style={{ flex: 1 }} onChange={(d) => { setFrom(d); if (to < d) setTo(d); }} />
        <DayField label="Bitiş" value={to} min={from} style={{ flex: 1 }} onChange={setTo} />
      </View>
      <Field label="Neden" value={reason} onChangeText={setReason} placeholder="Leke, fermuar, etek boyu" />
      {clash && <T c={t.danger}>Bu tarihlerde ürünün kiralaması var. Önce kiralamayı değiştir.</T>}
      <Button title="Bakıma al" disabled={clash} onPress={() => { put('maintenance', { id: newId(), productId: product.id, from, to, qty: 1, reason: reason.trim() }); setReason(''); onClose(); toast('Takvime işlendi'); }} />
    </Sheet>
  );
}

const PREFIX: Record<Category, string> = { gelinlik: 'GL', abiye: 'AB', nisanlik: 'NS', kina: 'KN', fistan: 'FS', damatlik: 'DM', cocuk: 'CC', aksesuar: 'AK' };
/** Kategorideki en büyük numaranın bir fazlası. */
function suggestCode(products: Product[], c: Category): string {
  const max = products.reduce((n, p) => { const m = p.code.match(new RegExp(`^${PREFIX[c]}-(\\d+)$`)); return m ? Math.max(n, +m[1]!) : n; }, 0);
  return `${PREFIX[c]}-${String(max + 1).padStart(2, '0')}`;
}

export function ProductFormScreen() {
  const nav = useNav();
  const id = useParams<'ProductForm'>()?.id;
  const { products, settings, put } = useStore();
  const old = products.find((p) => p.id === id);
  const [p, setP] = useState<Product>(() => old ?? {
    id: newId(), code: suggestCode(products, 'abiye'), name: '', category: 'abiye', size: '', color: '', rentPrice: 0, salePrice: 0, cost: 0, quantity: 1,
    prepDays: null, careDays: null, note: '', retired: false, createdAt: today(),
  });
  const [prices, setPrices] = useState<{ rent: number | null; sale: number | null; cost: number | null }>({ rent: p.rentPrice, sale: p.salePrice, cost: p.cost });
  const [tried, setTried] = useState(false);
  const change = (c: Partial<Product>) => setP((x) => ({ ...x, ...c }));

  const codeTaken = products.some((x) => x.id !== p.id && x.code.toLocaleLowerCase('tr') === p.code.trim().toLocaleLowerCase('tr'));
  const errors = { name: p.name.trim() ? null : 'Ürün adını yaz', code: !p.code.trim() ? 'Kod yaz' : codeTaken ? 'Bu kod başka üründe var' : null };
  const pick = (from: 'camera' | 'library') => attempt(async () => {
    const r = await takePhoto(from);
    if (r === 'denied') return 'Kamera izni kapalı. Telefon ayarlarından açabilirsin.';
    if (r) {
      if (p.photo && p.photo !== old?.photo) deletePhoto(p.photo);
      change({ photo: r.ref });
    }
  }, 'Fotoğraf alınamadı');
  const save = () => {
    setTried(true);
    if (errors.name || errors.code || Object.values(prices).includes(null)) return toast('Eksik ya da hatalı alan var');
    if (old?.photo && old.photo !== p.photo) deletePhoto(old.photo);
    put('products', { ...p, name: p.name.trim(), code: p.code.trim(), size: p.size.trim(), color: p.color.trim(), rentPrice: prices.rent!, salePrice: prices.sale!, cost: prices.cost! });
    toast(old ? 'Ürün güncellendi' : 'Ürün eklendi');
    nav.goBack();
  };

  return (
    <Page footer={<Button title="Kaydet" onPress={save} />}>
      <View style={[css.row, { gap: 16 }]}>
        <ProductPhoto product={p} size={120} />
        <View style={{ flex: 1, gap: 8 }}>
          <Button small kind="soft" icon={Camera} title="Fotoğraf çek" onPress={() => void pick('camera')} />
          <Button small kind="soft" icon={ImageIcon} title="Galeriden seç" onPress={() => void pick('library')} />
        </View>
      </View>
      <Section title="Tür">
        <Wrap>{(Object.keys(CATEGORIES) as Category[]).map((c) => (
          <Chip key={c} label={CATEGORIES[c]} on={p.category === c} onPress={() => change({ category: c, ...(!old && p.code === suggestCode(products, p.category) ? { code: suggestCode(products, c) } : {}) })} />
        ))}</Wrap>
      </Section>
      <Section title="Bilgiler" gap={14}>
        <Field label="Ad" value={p.name} onChangeText={(name) => change({ name })} error={tried ? errors.name : null} placeholder="Zümrüt drape" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field label="Kod" value={p.code} onChangeText={(code) => change({ code })} error={tried || codeTaken ? errors.code : null} autoCapitalize="characters" style={{ flex: 1 }} />
          <Field label="Beden" value={p.size} onChangeText={(size) => change({ size })} placeholder="38" style={{ flex: 1 }} />
        </View>
        <Field label="Renk" value={p.color} onChangeText={(color) => change({ color })} placeholder="Lacivert" />
        <ChipScroll>{COLOUR_NAMES.map((c) => <Chip key={c} label={c} on={p.color === c} onPress={() => change({ color: c })} />)}</ChipScroll>
        <Stepper label="Aynısından kaç adet var" value={p.quantity} min={1} max={999} onChange={(quantity) => change({ quantity })} />
      </Section>
      <Section title="Fiyat" gap={14}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <MoneyField label="Kiralama" value={prices.rent} onChange={(rent) => setPrices((x) => ({ ...x, rent }))} style={{ flex: 1 }} />
          <MoneyField label="Satış" value={prices.sale} onChange={(sale) => setPrices((x) => ({ ...x, sale }))} style={{ flex: 1 }} />
        </View>
        <MoneyField label="Alış maliyeti (bir adet)" value={prices.cost} onChange={(cost) => setPrices((x) => ({ ...x, cost }))} />
      </Section>
      <Section title="Ara süreler">
        <ToggleRow title="Bu ürüne özel süre" sub={`Kapalıyken işletme ayarı geçerli: ${settings.prepDays} gün hazırlık, ${settings.careDays} gün bakım`} value={p.prepDays !== null || p.careDays !== null}
          onChange={(on) => change(on ? { prepDays: settings.prepDays, careDays: settings.careDays } : { prepDays: null, careDays: null })} />
        {(p.prepDays !== null || p.careDays !== null) && (
          <>
            <Stepper label="Teslimden önce hazırlık" suffix=" gün" max={30} value={p.prepDays ?? settings.prepDays} onChange={(prepDays) => change({ prepDays })} />
            <Stepper label="İadeden sonra bakım" suffix=" gün" max={30} value={p.careDays ?? settings.careDays} onChange={(careDays) => change({ careDays })} />
          </>
        )}
      </Section>
      <Field label="Not" value={p.note} onChangeText={(note) => change({ note })} multiline placeholder="Kumaş, eksik düğme, askı yeri" />
    </Page>
  );
}
