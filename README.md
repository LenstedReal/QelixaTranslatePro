# Qelixa Translate Pro

Android ve iOS için çeviri uygulaması (React Native / Expo SDK 58). by lenstedreal

| Parça | Klasör | Nerede çalışır |
| --- | --- | --- |
| Mobil uygulama | `qelixa-mobile/` | GitHub Actions APK üretir → Releases › **Latest APK** |
| API (çeviri, web sayfası, yasal sayfalar) | `qelixa-worker/` | Cloudflare Workers (+ Workers AI: **Meta M2M100 1.2B**) |
| Ses + bildirim sunucusu | `qelixa-server/` | Render (ücretsiz) + MongoDB Atlas |

```
Telefon ──HTTPS──► Cloudflare Worker ──► Workers AI (Meta M2M100)  ← çeviri
                        │
                        ├──► Render: qelixa-server ──► Microsoft Edge sesleri (edge-tts)   ← sesli okuma
                        │                     └──────► MongoDB Atlas (bildirimler, 90 gün)
                        └──► web sayfaları (URL çevirisi)
Telefonun içinde: konuşma tanıma (Google/Apple), görselden yazı (ML Kit/Vision), geçmiş, sözlük, ayarlar
```

## Özellikler
- Metin çevirisi (20 dil, otomatik dil algılama, sözlük koruması, geçmiş, kaydedilenler)
- 🎤 Sesle yazma (mikrofon), 🗣️ Sesli Sohbet (karşılıklı konuşma, çeviriyi sesli okur)
- 📷 Kameradan / galeriden çeviri (yazı telefonun içinde okunur)
- 🔗 Web sayfası çevirisi, 📄 belge (.txt .md .srt .vtt), toplu çeviri
- 🔊 Çevirileri Microsoft neural seslerle okuma (sunucu yoksa telefonun sesi)
- 🚩 Çeviriyi bildir (Google Play yapay zekâ içerik kuralı), yapay zekâ uyarısı
- Hesap yok; "Tüm verilerimi sil"; gizlilik politikası hem uygulamada hem web'de

## Kurulum sırası (PC gerekmez)

Ayrıntılar: [docs/KURULUM.md](docs/KURULUM.md) · Play Store: [docs/PLAY_STORE.md](docs/PLAY_STORE.md)

1. **Kodu gönder** (Termux) → Actions kendiliğinden çalışır, ilk APK test anahtarıyla imzalanır.
2. **Cloudflare:** `CLOUDFLARE_API_TOKEN` ve `CLOUDFLARE_ACCOUNT_ID` secret'larını ekle → Actions › **Cloudflare Worker** › Run workflow → özetteki `https://qelixa-api.…workers.dev` adresini al.
3. **MongoDB Atlas:** kullanıcı + bağlantı adresi (`mongodb+srv://…`), Network Access: `0.0.0.0/0`.
4. **Render:** New › Blueprint › bu repo → `MONGODB_URI`'yi yapıştır → servis adresini ve Environment'taki `SERVER_KEY`'i kopyala.
5. **GitHub ayarları** (Settings › Secrets and variables › Actions):

   | Tür | Ad | Değer |
   | --- | --- | --- |
   | Secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API token ("Edit Cloudflare Workers" şablonu) |
   | Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID |
   | Secret | `QELIXA_SERVER_KEY` | Render'daki `SERVER_KEY` ile aynı |
   | Variable | `QELIXA_SERVER_URL` | `https://qelixa-server.onrender.com` (Render adresin) |
   | Variable | `EXPO_PUBLIC_QELIXA_API_URL` | `https://qelixa-api.<hesabın>.workers.dev` |
   | Variable | `SUPPORT_EMAIL` | İletişim e-postan (gizlilik sayfasında görünür) |

6. Actions › **Cloudflare Worker** › Run workflow (sunucu adresi/anahtarı işlensin) → Actions › **Android APK** › Run workflow → Releases › **Latest APK** › indir, kur.

Kontrol: tarayıcıda `…workers.dev/v1/health` → `"speak":true, "report":true` görmelisin.

## Testler
```
cd qelixa-worker && npm install && npm test        # 83 test
cd qelixa-mobile && npm install && npm test        # 22 test
cd qelixa-server && python -m unittest discover -s tests   # 13 test
```
