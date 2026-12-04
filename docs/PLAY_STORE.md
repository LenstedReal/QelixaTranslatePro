# Google Play hazırlığı

Bu dosya, Play Console'da sorulanlara uygulamanın gerçek davranışına göre hazır cevaplar verir. Hukuki danışmanlık değildir; yayından önce kendi durumunuzla karşılaştırın.

## Bağlantılar (Worker yayınlar)
- Gizlilik politikası URL: `https://qelixa-api.<hesabın>.workers.dev/privacy`
- Veri silme URL: `https://qelixa-api.<hesabın>.workers.dev/data-deletion`
- Kullanım şartları: `https://qelixa-api.<hesabın>.workers.dev/terms`
- Aynı metinler uygulamada: Ayarlar › Gizlilik ve Güvenlik.

## Uygulama içeriği (App content)
| Soru | Cevap |
| --- | --- |
| Uygulama erişimi | Tüm işlevler giriş gerektirmeden kullanılabilir |
| Reklam | Hayır |
| Hedef kitle | 13–15, 16–17, 18+ (13 yaş altı seçme; aile programına girmez) |
| Hesap oluşturma | **Uygulama hesap oluşturmaz** (hesap silme bağlantısı gerekmez) |
| Haber uygulaması / sağlık / finans / devlet | Hayır |
| Yapay zekâ içerik | Var: çeviri yapay zekâ ile üretilir. Uygulama içinde **Çeviriyi bildir** düğmesi var (Ana ekran, Sesli Sohbet, Web Sayfası) ve yapay zekâ uyarısı gösteriliyor |

## Veri güvenliği formu (Data safety)
**Veri topluyor veya paylaşıyor mu?** Evet (toplama). **Paylaşım:** Hayır — Cloudflare, Render, MongoDB ve Microsoft yalnızca bizim adımıza işleyen hizmet sağlayıcıdır.
**Aktarımda şifreli mi?** Evet (HTTPS). **Silme talebi?** Evet: uygulamada "Tüm verilerimi sil" + `/data-deletion`.

| Veri türü (Play kategorisi) | Toplanıyor | Geçici işleme | Zorunlu mu | Amaç | Not |
| --- | --- | --- | --- | --- | --- |
| Uygulama etkinliği › Diğer kullanıcı içerikleri (çevrilen metin, web adresi) | Evet | **Evet** (saklanmaz) | Evet | Uygulama işlevi | Sunucuda 0 gün |
| Uygulama etkinliği › Diğer kullanıcı içerikleri (çeviri bildirimi) | Evet | Hayır | Hayır (kullanıcı isterse) | Uygulama işlevi | 90 gün, IP/cihaz kimliği yok |
| Ses › Ses kayıtları (mikrofon) | Evet* | **Evet** | Hayır | Uygulama işlevi | *Telefonun konuşma tanıma servisi işler; Qelixa kaydetmez |
| Uygulama bilgisi ve performansı › Teşhis | Evet* | Hayır | Evet | Analiz | *Google ML Kit SDK performans ölçümü gönderebilir (görsel gönderilmez) |

Beyan **edilmeyenler**: konum, kişiler, fotoğraflar (telefonda işlenir, gönderilmez), cihaz kimlikleri, reklam kimliği (izin engellendi), kişisel bilgiler, finans, sağlık.

## İzinler (Android manifest)
- `RECORD_AUDIO` — yalnızca mikrofon düğmesiyle (sesle yazma, sesli sohbet)
- `CAMERA` — yalnızca kamera düğmesiyle
- `INTERNET`, `VIBRATE` (dokunma geri bildirimi)
- Engellenenler (`app.json › blockedPermissions`): depolama/galeri okuma, konum, reklam kimliği (`AD_ID`), ön plan servisi, üstte gösterme. Galeri, Android'in fotoğraf seçicisiyle açılır → **Fotoğraf/Video izinleri beyan formu gerekmez**.
- `allowBackup: false` → veriler Google Drive yedeğine gitmez (politikadaki "yalnızca telefonda" ifadesi doğru kalır).

## İçerik derecelendirme anketi (özet)
Kategori: Yardımcı programlar / Üretkenlik. Şiddet, cinsellik, kumar, uyuşturucu: Hayır. Kullanıcılar birbirine içerik gönderebiliyor mu: Hayır. Konum paylaşımı: Hayır. Dijital satın alma: Hayır.

## Mağaza metinleri (taslak)
**Kısa açıklama (80):** Metin, ses, kamera ve web sayfası çevirisi; 20 dil, sesli okuma, hesapsız.

**Uzun açıklama:**
Qelixa Translate Pro ile yazdığınız, söylediğiniz veya fotoğrafını çektiğiniz metni 20 dil arasında çevirin.
• Sesle yazma ve karşılıklı Sesli Sohbet
• Kameradan ve galeriden çeviri — fotoğraflar telefonunuzdan çıkmaz
• Web sayfası, belge (.txt .md .srt .vtt) ve toplu çeviri
• Çevirileri doğal seslerle dinleyin
• Sözlük ile terimlerinizi koruyun, geçmiş ve kaydedilenler
• Hesap yok, reklam yok, izleme yok; tüm verileriniz tek dokunuşla silinir
Çeviriler yapay zekâ ile yapılır ve hata içerebilir; önemli metinleri bir uzmana doğrulatın.

## Yayın dosyası
Play yeni uygulamalarda **AAB** ister: Actions › "Play imza anahtarı oluştur" (bir kez) → secret'ları ekleyin → Android APK iş akışı `qelixa-translate-pro.aab` üretir (Artifacts › qelixa-android).
