import type { ReactNode } from 'react';
import { Linking, ScrollView, Share, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem, Signature, Wordmark } from '../components/Brand';
import { PageHeader } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { Badge, Row, Section, SecondaryButton, T } from '../components/ui';
import { MODEL_ID } from '../lib/languages';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { APP_VERSION } from './SettingsScreens';

function Body({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: insets.bottom + 28 }}>{children}</ScrollView>;
}

function P({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <T v="body" color={t.c.silver} style={{ paddingHorizontal: 6, lineHeight: t.fs(22) }}>
      {children}
    </T>
  );
}

export function OfflineScreen() {
  const t = useTheme();
  const app = useApp();
  const favorites = app.history.filter((h) => h.favorite).length;
  const backup = async () => {
    const data = JSON.stringify({ app: 'Qelixa Translate Pro', exportedAt: new Date().toISOString(), history: app.history, glossary: app.glossary }, null, 2);
    await Share.share({ title: 'qelixa-yedek.json', message: data }).catch(() => undefined);
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Çevrimdışı" />
      <Body>
        <View style={{ borderWidth: 1, borderColor: 'rgba(40,117,184,0.5)', backgroundColor: 'rgba(40,117,184,0.08)', borderRadius: 16, padding: 14, gap: 6 }}>
          <T v="bodyStrong">İnternetsiz çeviri henüz yok</T>
          <T v="small" color={t.c.silver} style={{ lineHeight: t.fs(19) }}>
            Çeviri modeli (M2M100) bulutta, Cloudflare üzerinde çalışır. Bağlantı yokken yeni çeviri yapılamaz; ama aşağıdaki kayıtlarınız telefonda durduğu için internetsiz de açılır.
          </T>
        </View>
        <Section icon="cloudDownload" title="Cihazdaki veriler">
          <Row icon="history" label="Geçmiş" right={<T v="label">{app.history.length}</T>} />
          <Row icon="star" label="Kaydedilenler" right={<T v="label">{favorites}</T>} />
          <Row icon="bookOpen" label="Sözlük terimleri" right={<T v="label">{app.glossary.length}</T>} />
        </Section>
        <Section icon="download" title="Çevrimdışı dil paketleri">
          <Row icon="download" label="Cihaz içi çeviri paketleri" hint="Telefonda çalışan model desteği planlanıyor." right={<Badge text="Yakında" />} disabled />
        </Section>
        <SecondaryButton text="Verilerimi yedekle (JSON paylaş)" icon="share" onPress={backup} />
      </Body>
    </View>
  );
}

export function AboutScreen() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 520);
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Hakkında" />
      <Body>
        <View style={{ alignItems: 'center', paddingVertical: 8, backgroundColor: t.dark ? 'transparent' : '#05070A', borderRadius: 24 }}>
          <Emblem width={W * 0.5} />
          <Wordmark width={W * 0.5} />
          <View style={{ marginTop: 6 }}>
            <Signature width={W * 0.26} lineWidth={W * 0.14} />
          </View>
          <View style={{ marginTop: 12 }}>
            <Badge text={`Sürüm ${APP_VERSION} · 2027`} tone="accent" />
          </View>
        </View>
        <P>
          Qelixa Translate Pro; metin, belge ve sözlük iş akışlarını tek bir mobil uygulamada toplayan bir çeviri stüdyosudur.
        </P>
        <Section icon="zap" title="Teknoloji">
          <Row icon="sparkles" label="Çeviri modeli" hint={`Meta M2M100 1.2B · ${MODEL_ID}`} />
          <Row icon="volume" label="Sesli okuma" hint="Microsoft Edge neural sesleri (edge-tts) · yoksa telefonun sesi" />
          <Row icon="mic" label="Konuşma tanıma" hint="Telefonun kendi servisi (Android: Google, iPhone: Apple)" />
          <Row icon="scanText" label="Görselden yazı" hint="Telefonun içinde: Google ML Kit / Apple Vision" />
          <Row icon="server" label="Altyapı" hint="Cloudflare Workers · Render · MongoDB Atlas" />
          <Row icon="smartphone" label="Uygulama" hint="React Native (Expo) · Android ve iOS" />
        </Section>
        <View style={{ borderWidth: 1, borderColor: 'rgba(215,38,56,0.5)', backgroundColor: 'rgba(215,38,56,0.08)', borderRadius: 16, padding: 14 }}>
          <T v="small">Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın.</T>
        </View>
        <T v="caption" color={t.c.muted} style={{ textAlign: 'center', fontWeight: '400', lineHeight: t.fs(16) }}>
          "2027" rozeti markanın tasarım öğesidir; resmî bir sertifika veya onay anlamına gelmez.
        </T>
      </Body>
    </View>
  );
}

function WebLink({ path, label }: { path: string; label: string }) {
  const app = useApp();
  if (!app.apiUrl) return null;
  return <SecondaryButton text={label} icon="externalLink" onPress={() => void Linking.openURL(`${app.apiUrl}${path}`).catch(() => undefined)} />;
}

/** Policy line with the full text (never truncated, unlike settings rows). */
function Item({ icon, label, text }: { icon: IconName; label: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: t.dark ? 'rgba(191,197,206,0.08)' : t.c.border }}>
      <Icon name={icon} size={20} color={t.c.silver} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label">{label}</T>
        <T v="small" color={t.c.muted} style={{ lineHeight: t.fs(18) }}>
          {text}
        </T>
      </View>
    </View>
  );
}

function Box({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'red' }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: tone === 'red' ? 'rgba(215,38,56,0.5)' : 'rgba(40,117,184,0.5)',
        backgroundColor: tone === 'red' ? 'rgba(215,38,56,0.08)' : 'rgba(40,117,184,0.08)',
        borderRadius: 16,
        padding: 14,
        gap: 6,
      }}
    >
      {children}
    </View>
  );
}

export function PrivacyScreen() {
  const t = useTheme();
  const { navigate } = useRouter();
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Gizlilik Politikası" />
      <Body>
        <Box>
          <T v="bodyStrong">Kısaca</T>
          <T v="small" color={t.c.silver} style={{ lineHeight: t.fs(19) }}>
            Hesap yok, anonim hesap bile açılmaz. Çevrilen ve sesli okunan metinler sunucuda saklanmaz. Fotoğraflar telefondan çıkmaz. Reklam, analitik ve izleme yok; verileriniz satılmaz.
          </T>
        </Box>
        <Section icon="shieldCheck" title="Veriler ve saklama süreleri">
          <Item icon="languages" label="Çevrilecek metin" text="Qelixa sunucusu → Meta M2M100 (Cloudflare). Saklanmaz, yalnızca işlem sırasında bellekte." />
          <Item icon="volume" label="Sesli okunan metin" text="Qelixa sunucusu → Render → Microsoft sesli okuma. Sunucuda saklanmaz; ses yalnızca telefonda geçici önbellekte." />
          <Item icon="link" label="Web sayfası adresi" text="Sayfa sunucu tarafından indirilir; site sizin IP adresinizi görmez. Saklanmaz." />
          <Item icon="mic" label="Mikrofon" text="Yalnızca mikrofon düğmesine basınca. Ses, telefonun konuşma tanıma servisinde (Google/Apple) yazıya çevrilir; Qelixa kayıt tutmaz." />
          <Item icon="camera" label="Kamera ve galeri" text="Yalnızca düğmeye basınca. Yazı telefonun içinde okunur; görsel hiçbir yere gönderilmez." />
          <Item icon="flag" label="Çeviri bildirimi" text="Yalnızca siz bildirirseniz: metin, çeviri, diller ve notunuz IP/cihaz kimliği olmadan kaydedilir; 90 gün sonra otomatik silinir." />
          <Item icon="server" label="IP adresi" text="Kötüye kullanımı önleyen sayaçta 60 saniye tutulur." />
        </Section>
        <Section icon="smartphone" title="Telefonunuzdaki veriler">
          <P>
            Geçmiş (en fazla 500 kayıt), kaydedilenler, sözlük, ayarlar ve ses önbelleği yalnızca uygulamanın kendi alanındadır ve telefon yedeklerine (Google Drive vb.) dahil edilmez. Ayarlar › Tüm verilerimi sil ile veya uygulamayı kaldırarak tamamen silinir.
          </P>
          <SecondaryButton text="Ayarlar'a git" icon="settings" onPress={() => navigate('settings')} />
        </Section>
        <Section icon="server" title="Hizmet sağlayıcılar">
          <P>
            Cloudflare (sunucu ve Meta M2M100 modeli), Render (ses ve bildirim sunucusu), MongoDB Atlas (bildirim veritabanı), Microsoft (sesli okuma), Google ve Apple (konuşma tanıma, cihaz içi yazı tanıma). Bu şirketler verileri yalnızca hizmeti sunmak için işler; teknik kayıtları (IP, zaman) kendi politikalarındaki süre boyunca tutabilir.
          </P>
        </Section>
        <Section icon="info" title="Diğer">
          <Item icon="user" label="Çocuklar" text="Uygulama 13 yaş altına yönelik değildir." />
          <Item icon="lock" label="Güvenlik" text="Tüm bağlantılar HTTPS ile şifrelenir; servis anahtarları yalnızca sunucuda tutulur." />
          <Item icon="shieldCheck" label="Haklarınız (KVKK / GDPR)" text="Sunucuda size bağlı kayıt yoktur. Bildiriminizin erken silinmesi için web sürümündeki iletişim adresine yazın." />
        </Section>
        <WebLink path="/privacy" label="Politikanın tam metni (web)" />
      </Body>
    </View>
  );
}

export function TermsScreen() {
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Kullanım Şartları" />
      <Body>
        <Box tone="red">
          <T v="bodyStrong">Yapay zekâ uyarısı</T>
          <T v="small" color={t.c.silver} style={{ lineHeight: t.fs(19) }}>
            Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın. Çeviriler profesyonel tercümanın yerini tutmaz ve resmî belge olarak kullanılamaz.
          </T>
        </Box>
        <P>Qelixa Translate Pro; metin, ses, görsel, belge ve web sayfası çevirisi ile sesli okuma sunan ücretsiz bir uygulamadır. Çeviriler Meta M2M100 yapay zekâ modeliyle üretilir.</P>
        <P>Uygulamayı yasa dışı içerik, nefret söylemi, taciz, dolandırıcılık veya başkalarının haklarını ihlal eden içerikler için kullanmayın; sunuculara otomatik toplu istek göndermeyin. Uygunsuz ya da hatalı bir çeviride "Çeviriyi bildir" düğmesini kullanın.</P>
        <P>Çeviri ve sesli okuma üçüncü taraf altyapılara (Cloudflare, Microsoft, Render) dayanır; ücretsiz kotalar dolduğunda veya bu hizmetler kesintiye uğradığında özellikler geçici olarak çalışmayabilir. Sesli okuma bu durumda telefonun kendi sesine geçer.</P>
        <P>Uygulama "olduğu gibi" sunulur; çevirilerin doğruluğu garanti edilmez ve yasaların izin verdiği ölçüde çevirilere dayanılarak verilen kararlardan doğan zararlardan geliştirici sorumlu tutulamaz.</P>
        <WebLink path="/terms" label="Şartların tam metni (web)" />
      </Body>
    </View>
  );
}
