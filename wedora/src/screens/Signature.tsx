import { useRef, useState } from 'react';
import { ScrollView, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { fullDay, today } from '../domain/dates';
import { safePath, SIGNATURE_SIZE } from '../domain/documents';
import { useNav, useParams } from '../nav';
import { useStore } from '../store/useStore';
import { toast } from '../ui/feedback';
import { Button, css, T } from '../ui/kit';
import { useLookups } from '../ui/records';
import { useTheme } from '../ui/theme';

/** Sunucu 64 KB'tan büyük kaydı almaz; imza bunun yarısını geçmesin. */
const MAX_PATH = 32_000;

export function SignatureScreen() {
  const t = useTheme();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { id, of } = useParams<'Signature'>();
  const { rentals, jobs, patch, settings } = useStore();
  const { customers } = useLookups();
  const r = of === 'job' ? jobs.find((x) => x.id === id) : rentals.find((x) => x.id === id);
  const [path, setPath] = useState(safePath(r?.signature));
  const [width, setWidth] = useState(SIGNATURE_SIZE.width);
  const drawing = useRef(false);
  const point = (e: GestureResponderEvent) => {
    const k = SIGNATURE_SIZE.width / width;
    return `${(e.nativeEvent.locationX * k).toFixed(1)} ${(e.nativeEvent.locationY * k).toFixed(1)}`;
  };
  if (!r) return null;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={[css.page, { flex: 1, gap: 14, paddingTop: 18 }]}>
        <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
          <T>{settings.terms.split('\n').filter(Boolean).map((x, i) => `${i + 1}. ${x}`).join('\n')}</T>
        </ScrollView>
        <T w={600}>{customers.get(r.customerId)?.name}, {r.signature && path === r.signature ? `${fullDay(r.signedAt ?? today())} tarihinde imzaladı` : 'aşağıya parmağınla imzala'}</T>
        <View
          accessibilityLabel="İmza alanı"
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => { drawing.current = true; const p = point(e); setPath((d) => `${d}M${p}L${p}`); }}
          onResponderMove={(e) => { if (drawing.current) { const p = point(e); setPath((d) => (d.length < MAX_PATH ? `${d}L${p}` : d)); } }}
          onResponderRelease={() => { drawing.current = false; }}
          style={{ width: '100%', aspectRatio: SIGNATURE_SIZE.width / SIGNATURE_SIZE.height, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: t.line, overflow: 'hidden' }}
        >
          <View pointerEvents="none" style={{ flex: 1 }}>
            <Svg width="100%" height="100%" viewBox={`0 0 ${SIGNATURE_SIZE.width} ${SIGNATURE_SIZE.height}`}>
              <Path d="M30 128H290" stroke="#D3C9CB" strokeWidth={1} />
              {!!path && <Path d={path} fill="none" stroke="#23171A" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />}
            </Svg>
          </View>
        </View>
      </View>
      <View style={[css.page, { flexDirection: 'row', gap: 10, paddingBottom: insets.bottom + 12 }]}>
        <Button title="Temizle" kind="soft" style={{ flex: 1 }} onPress={() => setPath('')} />
        <Button title="İmzayı kaydet" style={{ flex: 1.4 }} disabled={path.length < 40} onPress={() => { patch(of === 'job' ? 'jobs' : 'rentals', id, { signature: path, signedAt: today() }); nav.goBack(); toast('İmza sözleşmeye eklendi'); }} />
      </View>
    </View>
  );
}
