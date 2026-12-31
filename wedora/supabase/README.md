# Üyelik sunucusu

Uygulama Supabase'e yalnızca `public.wedora_*` işlevleriyle ulaşır. Tablolar API'ye kapalı `wedora` şemasındadır.

## Kurulum

1. Supabase'de proje aç. Avrupa bölgesi seç (Frankfurt).
2. `migrations/` içindeki dosyayı SQL Editor'de çalıştır.
3. Authentication > Sign In / Providers > Email: "Confirm email" açık, en kısa şifre 8.
4. Authentication > Emails: "Confirm signup" için `templates/onay.html`, "Reset password" için `templates/sifre.html`. Uygulama bağlantı değil **kod** bekler; şablonda `{{ .Token }}` olmalı.
5. Authentication > Emails > SMTP: kendi e-posta servisini bağla. Supabase'in deneme e-postası yalnızca proje ekibine ve saatte birkaç ileti gönderir; gerçek müşteriye ulaşmaz.
6. Project Settings > API Keys: proje adresini ve **publishable** anahtarı `src/cloud/config.ts` dosyasına yaz. `secret` anahtarı uygulamaya ya da depoya yazılmaz.

Adres ve anahtar boşken uygulama üyeliksiz, yalnızca telefonda çalışır.

## Yerelde deneme

```bash
node tests/mock-supabase.ts     # aynı göçü bellek içi Postgres'te çalıştırır
EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321 EXPO_PUBLIC_SUPABASE_KEY=deneme npm run web
```

## Kurallar

- Bir hesap tek işletmeye bağlıdır. İlk kuran sahiptir; sahip davet kodu üretir, personel çıkarır.
- Üyeler işletmenin bütün kayıtlarını ve kasayı görür.
- İnternet yokken yapılan değişiklikler telefonda bekler, bağlanınca gider. Aynı kaydı iki kişi değiştirdiyse son düzenleyen kalır.
- İki telefon internetsizken aynı güne kayıt açarsa ikisi de kaydolur; eşitlenince kayıt sayfasında çakışma uyarısı çıkar.
- Ürün fotoğrafları eşitlenmez, çekildiği telefonda durur.
