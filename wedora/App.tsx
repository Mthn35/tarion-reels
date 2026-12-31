import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ComponentType } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { startCloud, useCloud } from './src/cloud/cloud';
import { JOBS } from './src/domain/panels';
import type { PanelKey } from './src/domain/types';
import type { Routes, Tabs } from './src/nav';
import { syncReminders } from './src/platform/reminders';
import { setWriteErrorHandler } from './src/platform/storage';
import { NoShopScreen } from './src/screens/Account';
import { AppointmentFormScreen } from './src/screens/Appointment';
import { CalendarScreen } from './src/screens/Calendar';
import { CashScreen, EntryFormScreen } from './src/screens/Cash';
import { CustomerFormScreen, CustomerScreen, CustomersScreen } from './src/screens/Customers';
import { ProductFormScreen, ProductScreen, ProductsScreen } from './src/screens/Products';
import { RentalScreen, RentalsScreen, ReturnFormScreen } from './src/screens/Rental';
import { RentalFormScreen } from './src/screens/RentalForm';
import { ScanScreen } from './src/screens/Scan';
import { PanelPickScreen, SettingsScreen, StaffScreen } from './src/screens/Settings';
import { SignatureScreen } from './src/screens/Signature';
import { JobScreen } from './src/screens/jobs/JobDetail';
import { JobFormScreen } from './src/screens/jobs/JobForm';
import { JobToday } from './src/screens/jobs/JobToday';
import { OrgEvents, OrgStock, PhotoDeliveries, PhotoShoots } from './src/screens/jobs/Lists';
import { SalonDay } from './src/screens/jobs/SalonDay';
import { ServicesPage, ServicesTab } from './src/screens/jobs/Services';
import { VenueCalendar, VenueHalls } from './src/screens/jobs/Venue';
import { TodayScreen } from './src/screens/Today';
import { WelcomeScreen } from './src/screens/Welcome';
import { dataOf, useBoot, useStore } from './src/store/useStore';
import { DocumentPreview } from './src/ui/DocumentPreview';
import { Boxes, Building, Calendar, Camera, Party, Send, Shirt, Sun, Tags, Users, Wallet, type LucideIcon } from './src/ui/icons';
import { toast } from './src/ui/feedback';
import { Button, FeedbackHost, T } from './src/ui/kit';
import { FONT, useTheme } from './src/ui/theme';

void SplashScreen.preventAutoHideAsync();

setWriteErrorHandler(() => toast('Kayıt yazılamadı. Telefonda yer aç ve yeniden dene.'));

const Stack = createNativeStackNavigator<Routes>();
const Tab = createBottomTabNavigator<Tabs>();
const icon = (Icon: LucideIcon) => ({ color }: { color: string }) => <Icon size={23} color={color} />;

/** Kırmızı başlık yalnızca Bugün'de var; saat ve pil orada açık renk olmalı. */
function Today() {
  const panel = useStore((s) => s.settings.panel);
  return (
    <>
      {useIsFocused() && <StatusBar style="light" />}
      {panel === 'gelinlik' ? <TodayScreen /> : <JobToday />}
    </>
  );
}

type TabDef = [title: string, icon: LucideIcon, screen: ComponentType];
/** Bugün, Müşteriler ve Kasa her panelde ortak; ortadaki iki sayfa işe göre değişir. */
const PANEL_TABS: Record<PanelKey, [TabDef, TabDef]> = {
  gelinlik: [['Takvim', Calendar, CalendarScreen], ['Ürünler', Shirt, ProductsScreen]],
  salon: [['Takvim', Calendar, VenueCalendar], ['Salonlar', Building, VenueHalls]],
  foto: [['Çekimler', Camera, PhotoShoots], ['Teslimler', Send, PhotoDeliveries]],
  organizasyon: [['Etkinlikler', Party, OrgEvents], ['Depo', Boxes, OrgStock]],
  kuafor: [['Randevular', Calendar, SalonDay], ['Hizmetler', Tags, ServicesTab]],
};

function TabsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const panel = useStore((s) => s.settings.panel) ?? 'gelinlik';
  const [second, third] = PANEL_TABS[panel];
  return (
    <Tab.Navigator key={panel} screenOptions={{
      headerShown: false, tabBarActiveTintColor: t.primary, tabBarInactiveTintColor: t.sub,
      tabBarLabelStyle: { fontFamily: FONT[600], fontSize: 12, lineHeight: 16 },
      tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.line, height: 60 + insets.bottom, paddingTop: 4 }, tabBarLabelPosition: 'below-icon',
    }}>
      <Tab.Screen name="Today" component={Today} options={{ title: 'Bugün', tabBarIcon: icon(Sun) }} />
      <Tab.Screen name="Calendar" component={second[2]} options={{ title: second[0], tabBarIcon: icon(second[1]) }} />
      <Tab.Screen name="Products" component={third[2]} options={{ title: third[0], tabBarIcon: icon(third[1]) }} />
      <Tab.Screen name="Customers" component={CustomersScreen} options={{ title: 'Müşteriler', tabBarIcon: icon(Users) }} />
      <Tab.Screen name="Cash" component={CashScreen} options={{ title: 'Kasa', tabBarIcon: icon(Wallet) }} />
    </Tab.Navigator>
  );
}

/** Depodaki kayıt okunana kadar bekler; yoksa ilk karede boş uygulama görünür. */
function useHydrated() {
  const [done, setDone] = useState(useStore.persist.hasHydrated());
  useEffect(() => {
    const stop = useStore.persist.onFinishHydration(() => setDone(true));
    if (useStore.persist.hasHydrated()) setDone(true);
    return stop;
  }, []);
  return done;
}

function useReminders(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const sync = () => void syncReminders(dataOf(useStore.getState())).catch(() => {});
    sync();
    let timer: ReturnType<typeof setTimeout>;
    const stop = useStore.subscribe(() => { clearTimeout(timer); timer = setTimeout(sync, 1500); });
    return () => { clearTimeout(timer); stop(); };
  }, [ready]);
}

/** Kayıt dosyası okunamadıysa boş defter açılmaz; yoksa ilk kayıt eskilerin üzerine yazar. */
function BrokenData() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, justifyContent: 'center', padding: 28, gap: 14 }}>
      <T s={24} w={700}>Kayıtlar okunamadı</T>
      <T c={t.sub}>Dosyan duruyor ama açılamadı. Uygulamayı silme, yeniden dene. Düzelmezse telefonunu yeniden başlat.</T>
      <Button title="Yeniden dene" onPress={() => void useStore.persist.rehydrate()} />
    </View>
  );
}

export default function App() {
  const t = useTheme();
  const [fonts, fontError] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold });
  const hydrated = useHydrated();
  const opened = useStore((s) => s.settings.onboarded && !!s.settings.panel);
  const demo = useStore((s) => s.settings.demo);
  const cloud = useCloud((s) => s.status);
  // Üyelik açıkken defter yalnızca giriş yapana ya da örnek kayıtlarla gezene görünür.
  const onboarded = opened && (cloud === 'off' || cloud === 'in' || demo);
  const panel = useStore((s) => s.settings.panel);
  const jobs = panel && panel !== 'gelinlik' ? JOBS[panel] : null;
  const failed = useBoot((s) => s.failed);
  const loaded = (fonts || !!fontError) && hydrated && !failed;
  const ready = loaded && (cloud !== 'loading' || demo);
  useReminders(ready);
  useEffect(() => (loaded ? startCloud() : undefined), [loaded]);
  useEffect(() => { if (ready || failed) void SplashScreen.hideAsync(); }, [ready, failed]);
  if (failed) return <BrokenData />;
  if (!ready) return <View style={{ flex: 1, backgroundColor: t.field }} />;

  const base = t.dark ? DarkTheme : DefaultTheme;
  return (
    <SafeAreaProvider>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {onboarded ? (
        <NavigationContainer documentTitle={{ enabled: false }} theme={{ ...base, colors: { ...base.colors, primary: t.primary, background: t.bg, card: t.bg, text: t.ink, border: t.line } }}>
          <Stack.Navigator screenOptions={{ headerTitleStyle: { fontFamily: FONT[600], fontSize: 17 }, headerTintColor: t.primary, headerStyle: { backgroundColor: t.bg }, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="Tabs" component={TabsScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Rentals" component={RentalsScreen} options={{ title: 'Kiralama ve satışlar' }} />
            <Stack.Screen name="Product" component={ProductScreen} options={{ title: '' }} />
            <Stack.Screen name="ProductForm" component={ProductFormScreen} options={({ route }) => ({ title: route.params?.id ? 'Ürünü düzenle' : 'Yeni ürün' })} />
            <Stack.Screen name="Customer" component={CustomerScreen} options={{ title: '' }} />
            <Stack.Screen name="CustomerForm" component={CustomerFormScreen} options={({ route }) => ({ title: route.params?.id ? 'Müşteriyi düzenle' : 'Yeni müşteri' })} />
            <Stack.Screen name="Rental" component={RentalScreen} options={{ title: '' }} />
            <Stack.Screen name="RentalForm" component={RentalFormScreen} options={({ route }) => ({ title: route.params?.id ? 'Düzenle' : 'Yeni işlem' })} />
            <Stack.Screen name="ReturnForm" component={ReturnFormScreen} options={{ title: 'İade al' }} />
            <Stack.Screen name="Signature" component={SignatureScreen} options={{ title: 'İmza', gestureEnabled: false }} />
            <Stack.Screen name="AppointmentForm" component={AppointmentFormScreen} options={({ route }) => ({ title: route.params?.id ? 'Randevu' : 'Yeni randevu' })} />
            <Stack.Screen name="EntryForm" component={EntryFormScreen} options={{ title: 'Kasa hareketi' }} />
            <Stack.Screen name="Job" component={JobScreen} options={{ title: '' }} />
            <Stack.Screen name="JobForm" component={JobFormScreen} options={({ route }) => ({ title: route.params?.id ? 'Düzenle' : jobs?.newTitle ?? 'Yeni kayıt' })} />
            <Stack.Screen name="Services" component={ServicesPage} options={{ title: jobs?.serviceNoun ?? 'Fiyat listesi' }} />
            <Stack.Screen name="PanelPick" component={PanelPickScreen} options={{ title: 'Panelini seç' }} />
            <Stack.Screen name="Scan" component={ScanScreen} options={{ title: 'Etiket okut' }} />
            <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Ayarlar' }} />
            <Stack.Screen name="Staff" component={StaffScreen} options={{ title: 'Personel' }} />
          </Stack.Navigator>
        </NavigationContainer>
      ) : cloud === 'noshop' ? <NoShopScreen /> : <WelcomeScreen />}
      <FeedbackHost />
      <DocumentPreview />
    </SafeAreaProvider>
  );
}
