import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../store/useStore';
import { Garment } from '../ui/Garment';
import { Button, css, Field, T } from '../ui/kit';
import { useTheme } from '../ui/theme';

export function WelcomeScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { setSettings, loadDemo } = useStore();
  const [name, setName] = useState('');
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== 'web'} style={{ flex: 1, backgroundColor: t.field }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ flex: 1, minHeight: 300, paddingTop: insets.top + 24, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <View style={{ width: '88%', maxWidth: 460, height: 3, borderRadius: 2, backgroundColor: t.onFieldSub }} />
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginTop: -6, marginBottom: 24 }}>
            <Garment category="abiye" color="Zümrüt" size={128} />
            <Garment category="gelinlik" color="Kırık beyaz" size={176} />
            <Garment category="damatlik" color="Lacivert" size={128} />
          </View>
        </View>
        <View style={{ backgroundColor: t.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 26, paddingBottom: insets.bottom + 24 }}>
          <View style={[css.page, { gap: 16 }]}>
            <View style={{ gap: 6 }}>
              <T s={34} w={700} accessibilityRole="header">Duvak</T>
              <T s={17} c={t.sub}>Gelinlik ve abiye kiralama defteri: takvim, sözleşme, prova ve kasa bir arada.</T>
            </View>
            <Field label="İşletmenin adı" value={name} onChangeText={setName} returnKeyType="done" />
            <Button title="Başla" disabled={!name.trim()} onPress={() => setSettings({ shopName: name.trim(), onboarded: true })} />
            <Button title="Örnek kayıtlarla gez" kind="soft" onPress={loadDemo} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
