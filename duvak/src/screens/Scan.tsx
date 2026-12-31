import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { addDays, today } from '../domain/dates';
import { codeFromScan } from '../domain/documents';
import type { Product } from '../domain/types';
import { useNav } from '../nav';
import { successFeedback } from '../platform/haptics';
import { useStore } from '../store/useStore';
import { ProductPhoto } from '../ui/Garment';
import { Button, Field, ListRow, Page, Section, T } from '../ui/kit';
import { productSub, RentalRow } from '../ui/records';
import { useTheme } from '../ui/theme';

export function ScanScreen() {
  const t = useTheme();
  const [permission, ask] = useCameraPermissions();
  const { products } = useStore();
  const [code, setCode] = useState('');
  const [found, setFound] = useState<Product | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const last = useRef('');
  const look = (raw: string) => {
    const value = codeFromScan(raw);
    if (!value) return;
    const p = products.find((x) => x.code.toLocaleLowerCase('tr') === value.toLocaleLowerCase('tr'));
    setFound(p ?? null);
    setMissing(p ? null : value);
    if (p) successFeedback();
  };
  const camera = Platform.OS !== 'web';
  return (
    <Page>
      {camera && (permission?.granted ? (
        <View style={{ height: 300, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'ean13'] }}
            // Kamera aynı etiketi saniyede onlarca kez bildirir.
            onBarcodeScanned={({ data }) => { if (data !== last.current) { last.current = data; look(data); } }}
          />
        </View>
      ) : permission && !permission.canAskAgain ? (
        <Section><T c={t.sub}>Kamera izni kapalı. Telefon ayarlarından açabilir ya da kodu elle yazabilirsin.</T><Button kind="soft" title="Ayarları aç" onPress={() => void Linking.openSettings()} /></Section>
      ) : (
        <Section><T c={t.sub}>Etiketteki kodu okumak için kamerayı kullanır, görüntü kaydedilmez.</T><Button title="Devam et" onPress={() => void ask()} /></Section>
      ))}
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <Field label="Ürün kodu" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} returnKeyType="search" onSubmitEditing={() => look(code)} style={{ flex: 1 }} />
        <Button title="Bul" kind="soft" onPress={() => look(code)} />
      </View>
      {missing && <T c={t.danger}>"{missing}" kodlu ürün yok.</T>}
      {found && <Found product={found} />}
    </Page>
  );
}

function Found({ product }: { product: Product }) {
  const nav = useNav();
  const rentals = useStore((s) => s.rentals);
  const own = rentals.filter((r) => r.kind === 'rental' && r.lines.some((l) => l.productId === product.id));
  const out = own.filter((r) => r.status === 'out');
  const next = own.filter((r) => (r.status === 'reserved' || r.status === 'preparing') && r.pickup <= addDays(today(), 7)).sort((a, b) => a.pickup.localeCompare(b.pickup)).slice(0, 2);
  return (
    <>
      <ListRow left={<ProductPhoto product={product} size={72} />} title={product.name} sub={productSub(product)} onPress={() => nav.navigate('Product', { id: product.id })} last right={<Button small kind="soft" title="Aç" onPress={() => nav.navigate('Product', { id: product.id })} />} />
      {out.length > 0 && <Section title="Şu an kirada" gap={0}>{out.map((r, i) => <RentalRow key={r.id} rental={r} last={i === out.length - 1} right={<Button small title="İade al" onPress={() => nav.navigate('ReturnForm', { id: r.id })} />} />)}</Section>}
      {next.length > 0 && <Section title="Sıradaki teslim" gap={0}>{next.map((r, i) => <RentalRow key={r.id} rental={r} last={i === next.length - 1} />)}</Section>}
    </>
  );
}
