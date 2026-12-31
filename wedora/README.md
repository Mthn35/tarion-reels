# Wedora

Düğün sektöründeki işletmeler için iPhone, iPad ve Android uygulaması. İşletme kayıt olurken panelini seçer, uygulama o işe göre açılır. Tek kod tabanı: Expo SDK 58, React Native, TypeScript.

## Paneller

| Panel | Kendine özel sayfalar | Koruduğu şey |
|---|---|---|
| Gelinlik ve abiye | Ürün takvimi, prova ve kuaför randevusu, QR etiket | Dolu elbise ikinci kez kiralanmaz; ilk uygun tarih ve benzer ürün önerilir |
| Düğün salonları | Salon ve seans takvimi, salonlar, boş cumartesiler | Aynı salona aynı seansta iki etkinlik yazılmaz; opsiyon süresi ve kapasite izlenir |
| Fotoğraf ve video | Çekimler, teslim hattı (seçim, kurgu, teslim) | Ekibe aynı saatte iki çekim yazılırsa uyarır; geciken teslim öne çıkar |
| Organizasyon firmaları | Etkinlik planı, depo, tedarikçi ve kâr | Depoda olmayan malzeme yazılmaz; görevler etkinlik gününe göre hatırlatılır |
| Kuaför ve makyaj | Personel çizelgesi, hizmet listesi, prim | Aynı personele üst üste randevuda uyarır |
| Balayı ve düğün alışverişi | Tur ve sipariş satışı, fiyat ve maliyet | Pasaport süresi yetmiyorsa uyarır; geciken sipariş öne çıkar |

Her panelde ortak: müşteri kartı, teklif ve sözleşme (PDF, parmakla imza), kapora ve taksit planı, WhatsApp mesajları, kasa, sabah iş özeti, yedek, koyu tema. İnternet gerekmez. Panel sonradan Ayarlar'dan değiştirilebilir; eski kayıtlar silinmez.

## Henüz yok

- **Üyelik sunucusu:** kayıt formundaki bilgiler ve bütün kayıtlar yalnızca o telefonda durur. Şifreyle giriş, birden çok telefon ve abonelik için sunucu gerekir.
- Ürün fotoğrafları yedek dosyasına girmez.
- E-fatura yok.

## Çalıştırma

```bash
npm install
npm start          # telefonda Expo Go ile QR okut
npm test           # hesap, takvim ve panel kuralları
npm run typecheck
```

Panellerin aşamaları, görevleri, alanları ve hazır fiyat listeleri `src/domain/panels.ts` dosyasındadır.

## Mağazaya gönderme

`app.json` içindeki `com.wedora.app` kimliği yayından sonra değiştirilemez. İlk gönderimden önce kendi alan adına göre belirle.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform all --profile preview      # önce kendi telefonunda dene
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Mağaza metinleri ve gizlilik metni taslağı `store/` klasöründe. Simgeler `src/ui/logo.json` içindeki logodan `node scripts/icons.mjs` ile üretilir.
