# Duvak

Gelinlik, abiye ve damatlık kiralayan işletmeler için iPhone, iPad ve Android uygulaması. Tek kod tabanı: Expo SDK 58, React Native, TypeScript.

## Neler var

- **Takvim:** her ürünün hazırlık, kargo, kira ve bakım günleri tek çizelgede.
- **Çakışma koruması:** dolu ürün kaydedilmez. Uygulama ilk uygun tarihi ve aynı tarihte boş benzer ürünleri önerir. Yalnızca hazırlık ya da bakım günü çakışıyorsa uyarır ve kararı sana bırakır.
- **Kiralama ve satış:** kapora, kalan ödeme, indirim, ek hizmet, depozito. İadede gecikme ve hasar bedeli depozitodan düşülür.
- **Sözleşme:** parmakla imza, PDF paylaşma.
- **Randevu:** prova, saç/makyaj, tadilat. Personelin saati çakışırsa uyarı, personele prim hesabı.
- **Müşteri kartı:** ölçüler, geçmiş, borç, hazır WhatsApp mesajları.
- **Kasa:** gelir, gider, alacaklar, elde tutulan depozito, Excel'e aktarma. Ürün bazında kâr ve maliyetini kaç kiralamada çıkaracağı.
- **QR etiket:** ürün etiketi yazdırma ve kamerayla okutma.
- Sabah iş özeti bildirimi, yedek alma ve yükleme, koyu tema. İnternet gerekmez.

## Henüz yok

- Kayıtlar tek cihazda durur; birden çok telefonun aynı defteri görmesi için sunucu ve üyelik sistemi gerekir.
- Ürün fotoğrafları yedek dosyasına girmez.
- E-fatura ve mağaza içi abonelik yok.

## Çalıştırma

```bash
npm install
npm start          # telefonda Expo Go ile QR okut
npm test           # hesap ve takvim kuralları
npm run typecheck
```

## Mağazaya gönderme

`app.json` içindeki `app.duvak.kiralama` kimliği yayından sonra değiştirilemez. İlk gönderimden önce kendi alan adına göre belirle.

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform all --profile preview      # önce kendi telefonunda dene
npx eas-cli@latest build --platform all --profile production
npx eas-cli@latest submit --platform ios
npx eas-cli@latest submit --platform android
```

Mağaza metinleri ve gizlilik metni taslağı `store/` klasöründe. Simgeler `node scripts/icons.mjs` ile yeniden üretilir.
