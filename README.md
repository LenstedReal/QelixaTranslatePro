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
- 🔊 Çevirileri Microsoft’un doğal sesleriyle okuma (sunucu yoksa telefonun sesi)
- 🚩 Çeviriyi bildir (Google Play yapay zekâ içerik kuralı), yapay zekâ uyarısı
- Hesap yok; "Tüm verilerimi sil"; gizlilik politikası hem uygulamada hem web'de

## Kurulum sırası (PC gerekmez)

Ayrıntılar: [docs/KURULUM.md](docs/KURULUM.md) · Play Store: [docs/PLAY_STORE.md](docs/PLAY_STORE.md)

1. **Cloudflare secret'larını ekleyin (bir kez):** `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" şablonuyla oluşturulan token) ve `CLOUDFLARE_ACCOUNT_ID`.
2. Actions › **Cloudflare Worker** › Run workflow.
3. Ardından **Android APK** iş akışı kendiliğinden başlar ve çeviri adresini kendisi bulur (başlamazsa Actions › **Android APK** › Run workflow). Releases › **Latest APK** › indirip kurun.

İsteğe bağlı (doğal sesler ve çeviri bildirimleri): MongoDB Atlas + Render kurulumu, ardından GitHub ayarları:

| Tür | Ad | Değer |
| --- | --- | --- |
| Secret | `QELIXA_SERVER_KEY` | Render'daki `SERVER_KEY` ile aynı |
| Variable | `QELIXA_SERVER_URL` | `https://qelixa-server.onrender.com` (Render adresiniz) |
| Variable | `SUPPORT_EMAIL` | İletişim e-postanız (gizlilik sayfasında görünür) |
| Variable | `EXPO_PUBLIC_QELIXA_API_URL` | Yalnızca kendi adresinizi zorlamak isterseniz; boşsa APK adresi kendisi bulur |

Bunlardan sonra Actions › **Cloudflare Worker** › Run workflow. Denetim: tarayıcıda `…workers.dev/v1/health` adresinde `"speak":true, "report":true` görünmeli.

## Testler
```
cd qelixa-worker && npm install && npm test        # 83 test
cd qelixa-mobile && npm install && npm test        # 22 test
cd qelixa-server && python -I -m unittest discover -s tests   # 13 test
```
