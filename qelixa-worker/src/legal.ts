/**
 * Public legal pages served by the Worker, so the privacy policy, terms and data deletion
 * instructions always have a permanent web address:
 *
 *   GET /privacy        Gizlilik Politikası (+ English summary)
 *   GET /terms          Kullanım Şartları
 *   GET /data-deletion  Verilerinizi silme
 *
 * The same texts are shown inside the app (Ayarlar › Veriler ve Gizlilik).
 */
import type { QelixaEnv } from './http';
import { engineOrder } from './translate';

export const POLICY_DATE = '5 Aralık 2026';
export const POLICY_VERSION = '1.0';
const APP = 'Qelixa Translate Pro';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function contact(env: QelixaEnv): { name: string; html: string; text: string } {
  const name = (env.DEVELOPER_NAME ?? '').trim() || 'LenstedReal';
  const email = (env.SUPPORT_EMAIL ?? '').trim();
  const valid = /^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email);
  if (valid) return { name, html: `<a href="mailto:${esc(email)}">${esc(email)}</a>`, text: email };
  const gh = 'https://github.com/LenstedReal';
  return { name, html: `<a href="${gh}">${gh}</a>`, text: gh };
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${APP}</title>
<meta name="robots" content="index,follow">
<style>
:root{color-scheme:dark light}
body{margin:0;background:#080A0E;color:#E6EAF0;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif}
main{max-width:760px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:26px;margin:0 0 4px} h2{font-size:19px;margin:30px 0 8px;border-left:3px solid #D72638;padding-left:10px}
p,li{color:#BFC5CE} a{color:#5AA7EA} small{color:#8A929E}
.box{border:1px solid #2875B8;background:rgba(40,117,184,.10);border-radius:14px;padding:14px 16px;margin:18px 0}
.warn{border-color:#D72638;background:rgba(215,38,56,.10)}
table{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0}
th,td{border:1px solid #232A33;padding:8px;vertical-align:top;text-align:left} th{background:#10151B;color:#E6EAF0}
nav a{margin-right:14px}
@media (prefers-color-scheme: light){body{background:#F6F7F9;color:#10141A}p,li{color:#2B323C}th{background:#E9EDF2;color:#10141A}th,td{border-color:#D5DBE3}}
</style></head>
<body><main>
<nav><a href="/privacy">Gizlilik Politikası</a><a href="/terms">Kullanım Şartları</a><a href="/data-deletion">Verilerinizi Silme</a></nav>
${body}
<p><small>${APP} · Sürüm ${POLICY_VERSION} · Son güncelleme: ${POLICY_DATE}</small></p>
</main></body></html>`;
}

export function privacyHtml(env: QelixaEnv): string {
  const c = contact(env);
  const engines = engineOrder(env).includes('azure')
    ? 'Meta M2M100 çeviri modeli (Cloudflare Workers AI) ve Microsoft Translator'
    : 'Meta M2M100 çeviri modeli (Cloudflare Workers AI)';
  return page(
    'Gizlilik Politikası',
    `<h1>Gizlilik Politikası</h1>
<p><small>Son güncelleme: ${POLICY_DATE}</small></p>
<div class="box"><strong>Kısaca</strong><ul>
<li><b>Hesap yok.</b> Üyelik, giriş, e-posta veya telefon numarası istenmez; anonim hesap da açılmaz.</li>
<li><b>İçerik saklanmaz.</b> Çevrilen metin, sesli okunan metin ve girilen web adresleri yalnızca isteği yanıtlamak için işlenir, ardından silinir (saklama süresi: 0 gün).</li>
<li><b>Fotoğraflar telefondan çıkmaz.</b> Görseldeki yazı telefonun içinde okunur.</li>
<li><b>Ücretsiz, reklamla desteklenir.</b> Reklamları InMobi gösterir; kişiselleştirilmiş reklam yalnızca izninizle. Çevirdiğiniz metinler reklam şirketiyle paylaşılmaz. Analitik yok, verileriniz satılmaz.</li>
<li>Geçmiş, kaydedilenler, sözlük ve ayarlar yalnızca telefonunuzdadır; <b>Ayarlar › Veriler ve Gizlilik › Tüm Verilerimi Sil</b> ile tamamen silinir.</li>
</ul></div>

<h2 id="iletisim">1. Veri sorumlusu ve iletişim</h2>
<p>${APP} uygulamasının geliştiricisi: <b>${esc(c.name)}</b>. Gizlilikle ilgili tüm soru ve talepleriniz için: ${c.html}</p>

<h2>2. Hangi verileri, neden işliyoruz?</h2>
<table>
<tr><th>Veri</th><th>Ne zaman</th><th>Nereye gider, neden</th><th>Saklama süresi</th></tr>
<tr><td>Çevrilecek metin</td><td>Çevir’e dokunduğunuzda</td><td>Qelixa sunucusu (Cloudflare Workers) → ${engines}. Yalnızca çeviriyi üretmek için.</td><td>Saklanmaz; işlem süresince bellekte</td></tr>
<tr><td>Sesli okunacak metin</td><td>Dinle’ye dokunduğunuzda</td><td>Qelixa sunucusu → Qelixa ses sunucusu (Render) → Microsoft’un sesli okuma hizmeti. Yalnızca sesi üretmek için.</td><td>Sunucuda saklanmaz; ses dosyası yalnızca telefonunuzda geçici olarak tutulur</td></tr>
<tr><td>Web sayfası adresi</td><td>Web Sayfası aracını kullandığınızda</td><td>Qelixa sunucusu sayfayı indirip metnini çıkarır. Ziyaret edilen site sizin değil, sunucunun IP adresini görür.</td><td>Saklanmaz</td></tr>
<tr><td>Mikrofon sesi</td><td>Yalnızca mikrofon düğmesine bastığınızda</td><td>Telefonunuzun konuşma tanıma hizmeti (Android’de Google, iPhone’da Apple) sesi yazıya çevirir.</td><td>Qelixa ses kaydı tutmaz ve sesi kendi sunucusuna göndermez; tanıma hizmetinin kendi politikası geçerlidir</td></tr>
<tr><td>Kamera / galeri görseli</td><td>Yalnızca kamera veya galeri düğmesine bastığınızda</td><td>Yazı, telefonun içinde okunur (Android’de Google ML Kit, iPhone’da Apple Vision).</td><td>Görsel hiçbir sunucuya gönderilmez</td></tr>
<tr><td>Çeviri bildirimi</td><td>Yalnızca Bildir’i kullanırsanız</td><td>Kaynak metin, çeviri, diller, seçtiğiniz neden ve isteğe bağlı notunuz, hatalı veya uygunsuz çevirileri incelemek için veritabanımıza (MongoDB Atlas) kaydedilir. IP adresi veya cihaz kimliği kaydedilmez.</td><td>90 gün sonra otomatik silinir</td></tr>
<tr><td>IP adresi</td><td>Her istekte (internetin teknik gereği)</td><td>Kötüye kullanımı önleyen istek sayacında kullanılır.</td><td>60 saniye</td></tr>
<tr><td>Reklam verileri: reklam kimliği (Android Advertising ID / Apple IDFA), IP adresi ve ondan çıkarılan yaklaşık konum, cihaz modeli, işletim sistemi, dil, ağ türü, reklam görüntüleme ve tıklama bilgisi</td><td>Reklam gösterildiğinde</td><td>InMobi Pte. Ltd.’ye doğrudan telefonunuzdan gönderilir; reklam göstermek, reklamları ölçmek ve dolandırıcılığı önlemek için. Kişiselleştirme yalnızca onayınızla yapılır.</td><td>InMobi’nin gizlilik politikasındaki süreler</td></tr>
</table>

<h2>3. Telefonunuzda saklananlar</h2>
<p>Çeviri geçmişi (en fazla 500 kayıt), kaydedilenler, sözlük terimleri, ayarlar ve kayıtlı okuma sesleri yalnızca uygulamanın kendi depolama alanındadır. Bu veriler telefon yedeklerine (Google Drive vb.) dahil edilmez. <b>Ayarlar › Veriler ve Gizlilik › Tüm Verilerimi Sil</b> ile veya uygulamayı kaldırarak tamamen silinir. Geçmişin kaydedilmesini aynı bölümden kapatabilirsiniz.</p>

<h2>3a. Reklamlar ve onayınız</h2>
<p>${APP} ücretsizdir ve giderleri reklamlarla karşılanır. Reklamları <b>InMobi Pte. Ltd.</b> gösterir ve yukarıdaki reklam verilerini kendi gizlilik politikasına göre işler. Uygulamayı ilk açtığınızda kişiselleştirilmiş reklam için onayınız istenir (KVKK ve GDPR). Onay vermezseniz yalnızca kişiselleştirilmemiş reklam gösterilir. Kararınızı <b>Ayarlar › Veriler ve Gizlilik › Reklam Tercihleri</b>’nden istediğiniz zaman değiştirebilirsiniz. Reklam kimliğinizi telefonunuzun ayarlarından sıfırlayabilir veya silebilirsiniz. Çevirdiğiniz metinler, sesiniz ve fotoğraflarınız reklam şirketiyle hiçbir zaman paylaşılmaz. Reklamları kaldırmak için ücretli bir seçenek yoktur.</p>

<h2>4. Hizmet sağlayıcılar</h2>
<p>Aşağıdaki şirketler verileri hizmeti sunmak için işler: <b>InMobi Pte. Ltd.</b> (reklamlar; kendi politikasıyla bağımsız olarak da işleyebilir), <b>Cloudflare, Inc.</b> (sunucu ve Meta M2M100 çeviri modeli), <b>Render Services, Inc.</b> (ses ve bildirim sunucusu), <b>MongoDB, Inc.</b> (bildirim veritabanı), <b>Microsoft Corporation</b> (sesli okuma), <b>Google LLC</b> (Android konuşma tanıma ve ML Kit), <b>Apple Inc.</b> (iPhone konuşma tanıma ve Vision). Bu sağlayıcılar, IP adresi ve zaman gibi teknik kayıtları kendi gizlilik politikalarında belirtilen süreler boyunca tutabilir. ML Kit, yazı tanımanın performansıyla ilgili teknik ölçümleri Google’a gönderebilir; görselin kendisi gönderilmez. Çevirdiğiniz içerik reklam veya profil oluşturma için kullanılmaz; verileriniz satılmaz.</p>

<h2>5. İzinler</h2>
<ul>
<li><b>Mikrofon:</b> Yalnızca mikrofon düğmesine bastığınızda ve dinleme süresince kullanılır; arka planda dinleme yapılmaz.</li>
<li><b>Kamera:</b> Yalnızca kamera düğmesine bastığınızda kullanılır.</li>
<li><b>İnternet:</b> Çeviri, sesli okuma ve reklamlar için.</li>
<li><b>Reklam kimliği (Android 13 ve üzeri):</b> Yalnızca reklamlar için ve telefonunuzun reklam ayarlarına uygun olarak kullanılır.</li>
</ul>
<p>Konum, rehber veya galeri okuma izni istenmez. Galeriden görsel, telefonun kendi seçicisiyle yalnızca sizin seçtiğiniz tek fotoğraf olarak alınır.</p>

<h2>6. Güvenlik</h2>
<p>Uygulama ile sunucularımız arasındaki tüm iletişim HTTPS (TLS) ile şifrelenir. Hizmetlere erişim şifreleri yalnızca sunucularda tutulur, uygulamanın içinde bulunmaz. Kötüye kullanıma karşı istek sınırı uygulanır.</p>

<h2>7. Çocuklar</h2>
<p>Uygulama 13 yaşından küçük çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamaz. Çocuklara yönelik kişiselleştirilmiş reklam bilerek gösterilmez.</p>

<h2>8. Haklarınız (KVKK ve GDPR)</h2>
<p>Sunucularımızda size bağlanabilecek bir hesap veya içerik kaydı tutulmadığı için erişilecek ya da silinecek kişisel kayıt bulunmaz; telefonunuzdaki veriler tamamen sizin kontrolünüzdedir. Reklam onayınızı istediğiniz zaman geri alabilirsiniz; reklam verilerine ilişkin talepleriniz için InMobi’ye başvurabilirsiniz. Gönderdiğiniz bir bildirimin 90 günü beklemeden silinmesini istemek için bize yazın: ${c.html}</p>

<h2>9. Yapay zekâ ile çeviri</h2>
<div class="box warn">Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın.</div>

<h2>10. Değişiklikler</h2>
<p>Bu politika değişirse güncel hâli, yeni tarihiyle bu sayfada yayımlanır.</p>

<h2>English summary</h2>
<p>${APP} has no user accounts. Text you translate, text read aloud and web addresses you enter are processed only to answer the request and are not stored on our servers. Photos are read on the device and never uploaded. Speech is converted by the phone's own speech service (Google/Apple). History, saved items, glossary and settings stay on your phone and are excluded from backups; "Delete all my data" in Settings › Data and privacy removes them. If you use "Report translation", the source text, the translation, the languages, the reason and your optional note are stored without IP address or device ID and deleted automatically after 90 days. IP addresses are used for 60 seconds for rate limiting. The app is free and shows ads served by InMobi, which may process your advertising ID, IP address, approximate location, device information and ad interactions; personalised ads are shown only with your consent, which you can change in Settings › Data and privacy › Ad preferences. Translated text, voice and photos are never shared with the ad company. Processors: InMobi, Cloudflare, Render, MongoDB, Microsoft, Google, Apple. No analytics; data is never sold. The app is not directed at children under 13. Translations are AI-generated and may contain mistakes. Contact: ${c.html}</p>`,
  );
}

export function termsHtml(env: QelixaEnv): string {
  const c = contact(env);
  return page(
    'Kullanım Şartları',
    `<h1>Kullanım Şartları</h1>
<p><small>Son güncelleme: ${POLICY_DATE}</small></p>
<div class="box warn"><b>Yapay zekâ uyarısı:</b> Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın. Çeviriler profesyonel tercümanın yerini tutmaz ve resmî belge olarak kullanılamaz.</div>
<h2>1. Hizmet</h2>
<p>${APP}; metin, ses, görsel, belge ve web sayfası çevirisi ile sesli okuma sunan ücretsiz bir mobil uygulamadır. Uygulama GitHub üzerinden dağıtılır; ücret alınmaz ve uygulama içi satın alma yoktur. Çeviri, Meta M2M100 yapay zekâ modeliyle üretilir.</p>
<h2>1a. Reklamlar</h2>
<p>Uygulama InMobi tarafından sunulan reklamlar içerir. Reklamların içeriğinden reklam veren sorumludur; reklamlardan açılan siteler ve yapılan satın almalar kendi şartlarına tabidir. Reklamları kaldırmak için ücretli bir seçenek yoktur. Reklamla ilgili veriler <a href="/privacy">Gizlilik Politikası</a>’nda açıklanmıştır.</p>
<h2>2. Kabul edilebilir kullanım</h2>
<ul>
<li>Uygulamayı yasa dışı içerik, nefret söylemi, taciz, dolandırıcılık veya başkalarının haklarını ihlal eden içerikler için kullanmayın.</li>
<li>Sunuculara otomatik toplu istek göndermeyin, istek sınırlarını aşmaya çalışmayın, hizmeti tersine mühendislikle kötüye kullanmayın.</li>
<li>Uygunsuz veya hatalı bir çeviriyle karşılaşırsanız uygulamadaki <b>Bildir</b> düğmesini kullanın.</li>
</ul>
<h2>3. Üçüncü taraf hizmetler ve kotalar</h2>
<p>Çeviri ve sesli okuma, üçüncü taraf altyapılara (Cloudflare, Microsoft, Render) dayanır. Bu hizmetlerin ücretsiz kullanım sınırları dolduğunda veya hizmetler kesintiye uğradığında bazı özellikler geçici olarak çalışmayabilir; bu durumda sesli okuma telefonun sesiyle devam eder.</p>
<h2>4. İçeriğiniz</h2>
<p>Çevirdiğiniz metinler size aittir. Metinler yalnızca hizmeti sunmak için işlenir ve sunucularda saklanmaz (bkz. <a href="/privacy">Gizlilik Politikası</a>).</p>
<h2>5. Garanti reddi ve sorumluluk</h2>
<p>Uygulama "olduğu gibi" sunulur. Çevirilerin doğruluğu, eksiksizliği veya belirli bir amaca uygunluğu garanti edilmez. Yasaların izin verdiği ölçüde, çevirilere dayanılarak verilen kararlardan doğan zararlardan geliştirici sorumlu tutulamaz.</p>
<h2>6. Değişiklikler ve iletişim</h2>
<p>Bu şartlar güncellenebilir; güncel hâli bu sayfada yayımlanır. İletişim: ${c.html}</p>`,
  );
}

export function dataDeletionHtml(env: QelixaEnv): string {
  const c = contact(env);
  return page(
    'Verilerinizi Silme',
    `<h1>Verilerinizi Silme</h1>
<p>${APP} <b>hesap oluşturmaz</b>; sunucularımızda size bağlı bir hesap veya içerik kaydı yoktur.</p>
<h2>Telefonunuzdaki veriler</h2>
<ol>
<li>Uygulamada <b>Ayarlar › Veriler ve Gizlilik › Tüm Verilerimi Sil</b>’e dokunun ve onaylayın. Geçmiş, kaydedilenler, sözlük, ayarlar ve kayıtlı okuma sesleri kalıcı olarak silinir.</li>
<li>Ya da uygulamayı telefonunuzdan kaldırın; tüm uygulama verileri birlikte silinir.</li>
</ol>
<h2>Sunucudaki veriler</h2>
<ul>
<li>Çevrilen ve sesli okunan metinler ile web adresleri sunucuda saklanmaz (0 gün).</li>
<li>İstek sınırı için kullanılan IP sayaçları 60 saniye sonra silinir.</li>
<li>Reklam verileri InMobi tarafından işlenir. Kişiselleştirilmiş reklam onayınızı <b>Ayarlar › Veriler ve Gizlilik › Reklam Tercihleri</b>’nden geri alabilir, reklam kimliğinizi telefonunuzun ayarlarından silebilir ve InMobi’den verilerinizin silinmesini isteyebilirsiniz.</li>
<li>Bildir ile gönderilen bildirimler 90 gün sonra otomatik silinir. Daha önce silinmesini istiyorsanız bildirimin metnini belirterek bize yazın: ${c.html}</li>
</ul>`,
  );
}

export function legalPage(path: string, env: QelixaEnv): string | null {
  if (path === '/privacy' || path === '/gizlilik') return privacyHtml(env);
  if (path === '/terms' || path === '/kosullar') return termsHtml(env);
  if (path === '/data-deletion' || path === '/veri-silme') return dataDeletionHtml(env);
  return null;
}
