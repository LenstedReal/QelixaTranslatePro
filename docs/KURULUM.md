# Kurulum (yalnızca telefonla)

## Yapmanız gerekenler: üç adım

### 1. Cloudflare secret'larını ekleyin (bir kez)
1. dash.cloudflare.com › sağ üstteki profil › **My Profile › API Tokens › Create Token** › **Edit Cloudflare Workers** şablonu › Account Resources: kendi hesabınız › **Create Token**. Çıkan token'ı kopyalayın.
   - Yayında "Authentication error" veya Workers AI ile ilgili bir hata görürseniz token'a **Account › Workers AI › Read** iznini ekleyin.
2. **Workers & Pages** sayfasının sağındaki **Account ID** değerini kopyalayın. workers.dev alt alan adınız yoksa bu sayfada bir kez seçin.
3. GitHub › repo › **Settings › Secrets and variables › Actions › New repository secret** ile iki secret ekleyin:
   - `CLOUDFLARE_API_TOKEN` = kopyaladığınız token
   - `CLOUDFLARE_ACCOUNT_ID` = kopyaladığınız Account ID

### 2. Cloudflare Worker'ı yayınlayın
Actions › **Cloudflare Worker** › **Run workflow**. Bitince özet bölümünde Worker adresi ve "Sonraki adım" satırı görünür.

### 3. APK doğru adresle kendiliğinden derlenir
Cloudflare Worker iş akışı başarıyla bitince **Android APK** iş akışı kendiliğinden başlar. APK, çeviri adresini Cloudflare'den kendisi bulur ve çalıştığını denetler; elle adres yazmanız gerekmez. Başlamazsa veya yeniden derlemek isterseniz: Actions › **Android APK** › **Run workflow**.

APK'yı indirmek için: repo › **Releases › Latest APK › qelixa-translate-pro.apk**. Telefonda bilinmeyen kaynaklardan yüklemeye izin verip kurun.

Not: Android APK özetinde "Çeviri adresi bulunamadı" notunu görürseniz 2. adımı tamamlayın, sonra Android APK iş akışını yeniden çalıştırın. Kendi adresinizi kullanmak isterseniz `EXPO_PUBLIC_QELIXA_API_URL` adlı bir **Variable** ekleyin; bu değişken varsa her zaman o kullanılır.

---

## İsteğe bağlı: doğal sesler ve çeviri bildirimleri (Render + MongoDB)
Bu bölüm olmadan da uygulama çeviri yapar; çeviriler telefonun sesiyle okunur ve çeviri bildirimleri saklanmaz.

### MongoDB Atlas (bildirimler)
velvetcakeai'deki ücretsiz kümeyi kullanabilirsiniz; veriler ayrı `qelixa` veritabanına yazılır.
1. **Database Access**: şifreli bir kullanıcı oluşturun.
2. **Network Access**: `0.0.0.0/0` ekleyin (Render'ın ücretsiz planında sabit IP yok).
3. **Connect › Drivers** › `mongodb+srv://KULLANICI:SIFRE@…` adresini kopyalayın.

Bildirimler `reports` koleksiyonuna IP ve cihaz kimliği olmadan yazılır, **90 gün sonra MongoDB tarafından kendiliğinden silinir** (TTL index). Atlas › Browse Collections'tan okuyabilirsiniz.

### Render (ses ve bildirim sunucusu)
1. render.com › **New › Blueprint** › GitHub'dan `QelixaTranslatePro`'yu seçin.
2. `MONGODB_URI` sorulunca MongoDB adresini yapıştırıp **Apply**'a dokunun.
3. Servis açılınca adresini (`https://qelixa-server-xxxx.onrender.com`) ve **Environment** sekmesindeki `SERVER_KEY` değerini kopyalayın.
4. Denetim: `…onrender.com/health` adresinde `"ok": true, "reports": "mongodb"` görünmeli.

Ücretsiz plan 15 dakika boşta kalınca uyur. Uygulama açılırken Worker sunucuyu uyandırır (açılış ekranı en fazla 13 saniye bekler). Sunucu uyanmadan okuma istenirse telefonun sesi kullanılır.

### Bağlayın
GitHub › **Settings › Secrets and variables › Actions**:
- Secret `QELIXA_SERVER_KEY` = Render'daki `SERVER_KEY`
- Variable `QELIXA_SERVER_URL` = Render adresi

Sonra Actions › **Cloudflare Worker** › **Run workflow**. APK'yı yeniden derlemeniz gerekmez.

---

## Play Store'a hazırlık (sonra)
- Variable `SUPPORT_EMAIL` = iletişim e-postanız (gizlilik sayfasında görünür), ardından Cloudflare Worker'ı yeniden çalıştırın.
- Actions › **Play imza anahtarı oluştur** (bir kez) → artifact'taki `SECRETS.txt` değerlerini secret olarak ekleyin → Android APK iş akışı imzalı **AAB** dosyasını da üretir (Play AAB ister).
- Veri güvenliği formu ve mağaza metinleri: [PLAY_STORE.md](PLAY_STORE.md).

## Sorun giderme
| Belirti | Çözüm |
| --- | --- |
| Uygulama çeviri yapmıyor, adres eksik diyor | Cloudflare Worker'ı çalıştırın, sonra Android APK'yı yeniden çalıştırıp yeni APK'yı kurun |
| Sesli okuma hep telefonun sesiyle | `…workers.dev/v1/health` adresinde `"speak": false` görünüyorsa `QELIXA_SERVER_URL` eksiktir; `true` ise Render uyuyor olabilir, birkaç saniye sonra yeniden deneyin |
| "Sunucu anahtarı uyuşmuyor" | GitHub'daki `QELIXA_SERVER_KEY` ile Render'daki `SERVER_KEY` aynı olmalı; eşitleyip Cloudflare Worker'ı yeniden çalıştırın |
| Render kaydında `403 Invalid response status` | Microsoft ses servisini değiştirmiş olabilir; Render › Manual Deploy › "Clear build cache & deploy" en yeni edge-tts'i kurar |
| "Günlük çeviri kotası doldu" | Workers AI'ın ücretsiz günlük payı bitti; ertesi gün yeniden açılır |

## Ek: kodu ilk kez GitHub'a gönderme (Termux)
Kod zaten GitHub'daysa bu bölümü atlayın.

```sh
pkg update -y && pkg install -y git gh unzip
termux-setup-storage            # "İzin ver"e dokunun
gh auth login -h github.com -p https -w -s workflow   # çıkan kodu tarayıcıda github.com/login/device adresine girin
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

`-s workflow` şarttır: GitHub, `.github/workflows` dosyalarını bu izin olmadan kabul etmez.
Repo'yu README ile oluşturduysanız push "rejected" der; bu yeni repo için `git push -u origin main --force` kullanın.
