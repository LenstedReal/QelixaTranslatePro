# Kurulum (yalnızca telefonla)

## 1. Kodu GitHub'a gönder (Termux)

```sh
pkg update -y && pkg install -y git gh unzip
termux-setup-storage            # "İzin ver" de
gh auth login -h github.com -p https -w -s workflow   # çıkan kodu tarayıcıda github.com/login/device'a gir
gh auth setup-git
git config --global user.name "LenstedReal"
git config --global user.email "LenstedReal@users.noreply.github.com"

cd ~ && rm -rf QelixaTranslatePro
unzip -o ~/storage/downloads/QelixaTranslatePro.zip
cd QelixaTranslatePro
git init -b main
git add .
git commit -m "Qelixa Translate Pro"
git remote add origin https://github.com/LenstedReal/QelixaTranslatePro.git
git push -u origin main
```

`-s workflow` şart: GitHub, `.github/workflows` dosyalarını bu izin olmadan kabul etmez.
Repo'yu README ile oluşturduysan push "rejected" der; bu yeni repo için `git push -u origin main --force` kullan.

Gönderince Actions'ta üç iş başlar: **Android APK** (ilk APK, test anahtarıyla), **Cloudflare Worker** (testler; secret yoksa yayın atlanır), **Qelixa server tests**.

## 2. Cloudflare Worker
1. dash.cloudflare.com › sağ üst profil › **My Profile › API Tokens › Create Token** › **Edit Cloudflare Workers** şablonu › Account: hesabın › Create. Token'ı kopyala.
   - Yayında "Authentication error / AI" hatası görürsen token'a **Account › Workers AI › Read** izni ekle.
2. **Workers & Pages** sayfasında sağdaki **Account ID**'yi kopyala. (workers.dev alt alan adın yoksa bu sayfada bir kez seç.)
3. GitHub › repo › Settings › Secrets and variables › Actions › **New repository secret**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
4. Actions › **Cloudflare Worker** › Run workflow. Bitince özet kısmında Worker adresi, sağlık ve gizlilik sayfası linkleri yazar.

## 3. MongoDB Atlas (bildirimler)
velvetcakeai'deki ücretsiz kümeyi kullanabilirsin; veriler ayrı `qelixa` veritabanına yazılır.
1. **Database Access**: bir kullanıcı (şifreyle).
2. **Network Access**: `0.0.0.0/0` (Render'ın ücretsiz planında sabit IP yok).
3. **Connect › Drivers** › `mongodb+srv://KULLANICI:SIFRE@…` adresini kopyala.

Bildirimler `reports` koleksiyonuna IP/cihaz kimliği olmadan yazılır, **90 gün sonra MongoDB tarafından otomatik silinir** (TTL index). Atlas › Browse Collections'tan okuyabilirsin.

## 4. Render (ses + bildirim sunucusu)
1. render.com › **New › Blueprint** › GitHub'dan `QelixaTranslatePro`'yu seç.
2. `MONGODB_URI` sorulunca 3. adımdaki adresi yapıştır › Apply.
3. Servis açılınca: adresini (`https://qelixa-server-xxxx.onrender.com`) ve **Environment** sekmesindeki `SERVER_KEY` değerini kopyala.
4. Kontrol: `…onrender.com/health` → `"ok": true, "reports": "mongodb"`.

Ücretsiz plan 15 dk boşta kalınca uyur. Uygulama açılırken Worker sunucuyu uyandırır (açılış ekranı en fazla 13 sn bekler). Uyanmadan okuma istenirse telefonun sesi kullanılır.

## 5. Ayarları bağla ve APK'yı derle
GitHub › Settings › Secrets and variables › Actions:
- Secret `QELIXA_SERVER_KEY` = Render'daki `SERVER_KEY`
- Variable `QELIXA_SERVER_URL` = Render adresi
- Variable `EXPO_PUBLIC_QELIXA_API_URL` = Worker adresi
- Variable `SUPPORT_EMAIL` = iletişim e-postan

Sonra Actions › **Cloudflare Worker** › Run workflow, ardından Actions › **Android APK** › Run workflow.
APK: repo › **Releases › Latest APK › qelixa-translate-pro.apk**. Telefonda "bilinmeyen kaynaklar"a izin verip kur.

## 6. Play Store'a hazırlık (sonra)
- Actions › **Play imza anahtarı oluştur** (bir kez) → artifact'taki `SECRETS.txt` değerlerini secret olarak ekle → Android APK iş akışı imzalı **AAB** de üretir (Play AAB ister).
- Veri güvenliği formu ve mağaza metinleri: [PLAY_STORE.md](PLAY_STORE.md).

## Sorun giderme
| Belirti | Çözüm |
| --- | --- |
| Uygulamada "Çeviri sunucusu adresi ayarlanmamış" | `EXPO_PUBLIC_QELIXA_API_URL` ekleyip APK'yı yeniden derle; ya da uygulamada Ayarlar › Çeviri Motoru'na adresi yaz |
| Sesli okuma hep telefon sesiyle | `/v1/health`'te `"speak": false` ise `QELIXA_SERVER_URL` eksik; `true` ise Render uyuyor olabilir, birkaç saniye sonra tekrar dene |
| "Sunucu anahtarı uyuşmuyor" | GitHub `QELIXA_SERVER_KEY` ≠ Render `SERVER_KEY`; aynı yapıp Worker'ı yeniden yayınla |
| Render logunda `403 Invalid response status` | Microsoft Edge sesini yine değiştirmiş; Render › Manual Deploy › "Clear build cache & deploy" en yeni edge-tts'i kurar |
| "Günlük çeviri kotası doldu" | Workers AI ücretsiz günlük payı bitti; ertesi gün açılır |
