# Qelixa Translate Pro

Android için ücretsiz, açık kaynaklı çeviri uygulaması. Google Play'de değil; APK olarak yalnızca GitHub Releases'tan dağıtılır. by lenstedreal

**İndir:** [Releases](../../releases/latest) › `qelixa-translate-pro.apk` · **Sürüm notları:** [CHANGELOG.md](CHANGELOG.md) · **Lisans:** [GPL-3.0](LICENSE). Qelixa adı ve logosu lisansa dahil değildir ([TRADEMARK.md](TRADEMARK.md)).

| Parça | Klasör | Nerede çalışır |
| --- | --- | --- |
| Mobil uygulama | `qelixa-mobile/` | GitHub Actions APK üretir → Releases |
| API (çeviri, web sayfası, yasal sayfalar) | `qelixa-worker/` | Cloudflare Workers (+ Workers AI: **Meta M2M100 1.2B**) |
| Ses + bildirim sunucusu | `qelixa-server/` | Render (ücretsiz) + MongoDB Atlas |

```
Telefon ──HTTPS──► Cloudflare Worker ──► Workers AI (Meta M2M100)  ← çeviri
                        │
                        ├──► Render: qelixa-server ──► Microsoft Edge sesleri (edge-tts)   ← sesli okuma
                        │                     └──────► MongoDB Atlas (bildirimler, 90 gün)
                        └──► web sayfaları (URL çevirisi)
Telefonun içinde: konuşma tanıma (Google), görselden yazı (ML Kit), geçmiş, sözlük, ayarlar
```

## Özellikler
- Metin çevirisi (20 dil, otomatik dil algılama, sözlük koruması, geçmiş, kaydedilenler)
- 🎤 Sesle yazma (mikrofon), 🗣️ Sesli Sohbet (karşılıklı konuşma, çeviriyi sesli okur)
- 📷 Kameradan / galeriden çeviri (yazı telefonun içinde okunur)
- 🔗 Web sayfası çevirisi, 📄 belge (.txt .md .srt .vtt), toplu çeviri
- 🔊 Çevirileri Microsoft’un doğal sesleriyle okuma (sunucu yoksa telefonun sesi)
- 🚩 Hatalı veya uygunsuz çeviriyi bildirme, yapay zekâ uyarısı
- Hesap yok; "Tüm verilerimi sil"; gizlilik politikası hem uygulamada hem web'de

## Kurulum sırası (PC gerekmez)

Ayrıntılar: [docs/KURULUM.md](docs/KURULUM.md) · Güvenlik: [SECURITY.md](SECURITY.md)

1. **Cloudflare secret'larını ekleyin (bir kez):** `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" şablonuyla oluşturulan token) ve `CLOUDFLARE_ACCOUNT_ID`.
2. Actions › **Cloudflare Worker** › Run workflow.
3. Ardından **Android APK** iş akışı kendiliğinden başlar ve çeviri adresini kendisi bulur (başlamazsa Actions › **Android APK** › Run workflow). Releases sayfasındaki en son sürümden APK'yı indirip kurun.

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
