import { useRef, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem, Signature, Wordmark } from '../components/Brand';
import { PageHeader } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { SCard, SRow, useCardGap } from '../components/settings/kit';
import { SecondaryButton, T } from '../components/ui';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { APP_VERSION } from './SettingsScreens';

function Body({ children }: { children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const gap = useCardGap();
  return <ScrollView contentContainerStyle={{ gap, paddingTop: t.sp(4), paddingBottom: insets.bottom + t.sp(28) }}>{children}</ScrollView>;
}

/** Running text for legal and info pages: comfortable size and line height, never truncated. */
function P({ children, color }: { children: ReactNode; color?: string }) {
  const t = useTheme();
  return (
    <T v="body" color={color ?? t.c.silver} style={{ paddingHorizontal: t.px(16), paddingVertical: t.sp(4), fontSize: t.fs(13), lineHeight: t.fs(20) }}>
      {children}
    </T>
  );
}

/** One fact of a policy: icon · title · full text (wraps freely). */
function Item({ icon, label, text }: { icon: IconName; label: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: t.sp(10), paddingHorizontal: t.px(16), paddingVertical: t.sp(7), borderRadius: t.px(16), borderWidth: t.m.hair, borderColor: t.dark ? 'rgba(150,160,175,0.32)' : t.c.border }}>
      <View style={{ paddingTop: 1 }}>
        <Icon name={icon} size={t.sp(16)} color={t.c.silver} strokeWidth={1.6} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" weight="semibold" style={{ fontSize: t.fs(12.5) }}>
          {label}
        </T>
        <T v="small" color={t.c.silver} style={{ fontSize: t.fs(12.5), lineHeight: t.fs(18.5) }}>
          {text}
        </T>
      </View>
    </View>
  );
}

function Box({ title, children, tone = 'blue' }: { title: string; children: ReactNode; tone?: 'blue' | 'red' }) {
  const t = useTheme();
  return (
    <View
      style={{
        marginHorizontal: t.px(37),
        borderWidth: t.m.hair,
        borderColor: tone === 'red' ? 'rgba(215,38,56,0.6)' : 'rgba(40,117,184,0.6)',
        backgroundColor: tone === 'red' ? 'rgba(215,38,56,0.08)' : 'rgba(40,117,184,0.08)',
        borderRadius: t.px(20),
        padding: t.sp(12),
        gap: t.sp(4),
      }}
    >
      <T v="bodyStrong" style={{ fontSize: t.fs(13) }}>
        {title}
      </T>
      <T v="small" color={t.c.silver} style={{ fontSize: t.fs(12.5), lineHeight: t.fs(19) }}>
        {children}
      </T>
    </View>
  );
}

const AI_NOTICE = 'Çeviriler yapay zekâ ile yapılır ve hata içerebilir. Tıbbi, hukuki veya resmî metinleri kullanmadan önce bir uzmana doğrulatın.';

export function OfflineScreen() {
  const app = useApp();
  const favorites = app.history.filter((h) => h.favorite).length;
  const exportData = async () => {
    const data = JSON.stringify({ app: 'Qelixa Translate Pro', exportedAt: new Date().toISOString(), history: app.history, glossary: app.glossary }, null, 2);
    await Share.share({ title: 'Qelixa verilerim', message: data }).catch(() => undefined);
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Çevrimdışı Paketler" />
      <Body>
        <Box title="Çeviri için internet gerekir">
          Çevrimdışı dil paketleri henüz yok. İnternet yokken yeni çeviri yapılamaz; geçmiş, kaydedilenler ve sözlük yine açılır.
        </Box>
        <SCard icon="smartphone" title="Bu Telefondaki Veriler">
          <SRow icon="history" label="Geçmiş" value={String(app.history.length)} />
          <SRow icon="star" label="Kaydedilenler" value={String(favorites)} />
          <SRow icon="bookOpen" label="Sözlük Terimleri" value={String(app.glossary.length)} />
          <SRow icon="share" label="Verilerimi Dışa Aktar" hint="Geçmiş ve sözlük metin olarak paylaşılır." chevron onPress={() => void exportData()} />
        </SCard>
      </Body>
    </View>
  );
}

export function AboutScreen() {
  const t = useTheme();
  const app = useApp();
  const { navigate } = useRouter();
  const taps = useRef({ n: 0, at: 0 });
  // Hidden developer entry: seven quick taps on the version row (no visual hint).
  const onVersion = () => {
    const now = Date.now();
    const s = taps.current;
    s.n = now - s.at < 1500 ? s.n + 1 : 1;
    s.at = now;
    if (s.n >= 7) {
      s.n = 0;
      navigate('engine');
    }
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Hakkında" />
      <Body>
        <View style={{ alignItems: 'center', paddingVertical: t.sp(10), marginHorizontal: t.px(37), backgroundColor: t.dark ? 'transparent' : '#05070A', borderRadius: t.px(24) }}>
          <Emblem width={t.px(300)} />
          <Wordmark width={t.px(280)} style={{ marginTop: t.sp(2) }} />
          <View style={{ marginTop: t.sp(6) }}>
            <Signature width={t.px(150)} lineWidth={t.px(80)} />
          </View>
        </View>
        <P>Metni, sesi, fotoğraftaki yazıyı, belgeleri ve web sayfalarını çevirir; çevirileri sesli okur. Hesap gerekmez. Geçmişiniz, kaydedilenler ve sözlüğünüz yalnızca bu telefonda saklanır.</P>
        <SCard icon="info" title="Uygulama">
          <Pressable onPress={onVersion} accessibilityRole="text" accessibilityLabel={`Sürüm ${APP_VERSION}`}>
            <SRow icon="sparkles" label="Sürüm" value={APP_VERSION} />
          </Pressable>
          <SRow icon="shieldCheck" label="Gizlilik Politikası" chevron onPress={() => navigate('privacy')} />
          <SRow icon="fileText" label="Kullanım Şartları" chevron onPress={() => navigate('terms')} />
          {app.apiUrl ? (
            <SRow icon="messages" label="İletişim" external onPress={() => void Linking.openURL(`${app.apiUrl}/privacy#iletisim`).catch(() => undefined)} />
          ) : null}
        </SCard>
        <Box title="Yapay Zekâ ile Çeviri" tone="red">
          {AI_NOTICE}
        </Box>
      </Body>
    </View>
  );
}

function WebLink({ path, label }: { path: string; label: string }) {
  const t = useTheme();
  const app = useApp();
  if (!app.apiUrl) return null;
  return <SecondaryButton text={label} icon="externalLink" onPress={() => void Linking.openURL(`${app.apiUrl}${path}`).catch(() => undefined)} style={{ marginHorizontal: t.px(37) }} />;
}

export function PrivacyScreen() {
  const { navigate } = useRouter();
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Gizlilik Politikası" />
      <Body>
        <Box title="Kısaca">
          Hesap yok, anonim hesap da açılmaz. Çevirdiğiniz ve sesli okunan metinler saklanmaz. Fotoğraflar telefonunuzdan çıkmaz. Reklam, analitik ve izleme yok; verileriniz satılmaz.
        </Box>
        <SCard icon="shieldCheck" title="Veriler ve Saklama Süreleri">
          <Item icon="languages" label="Çevrilecek metin" text="Çevir’e dokunduğunuzda çevrilmek üzere Cloudflare’a gönderilir. Saklanmaz; yalnızca çeviri yapılırken bellekte tutulur." />
          <Item icon="volume" label="Sesli okunan metin" text="Doğal sesle Dinle’ye dokunduğunuzda Cloudflare ve Render aracılığıyla Microsoft’un sesli okuma hizmetine gönderilir. Bu hizmetlerde saklanmaz; oluşan ses yalnızca telefonunuzda geçici olarak tutulur." />
          <Item icon="link" label="Web sayfası adresi" text="Sayfayı Qelixa sizin yerinize açar ve metnini alır; bu yüzden site sizin IP adresinizi görmez. Adres saklanmaz." />
          <Item icon="mic" label="Mikrofon" text="Yalnızca mikrofon düğmesine bastığınızda kullanılır. Sesiniz, telefonunuzun konuşma tanıma hizmetiyle (Android’de Google, iPhone’da Apple) yazıya dönüştürülür; Qelixa ses kaydı tutmaz." />
          <Item icon="camera" label="Kamera ve galeri" text="Yalnızca kamera veya galeri düğmesine bastığınızda kullanılır. Yazı telefonunuzun içinde okunur (Android’de Google ML Kit, iPhone’da Apple Vision); görsel telefonunuzdan dışarı gönderilmez." />
          <Item icon="flag" label="Çeviri bildirimi" text="Yalnızca Bildir’i kullanırsanız kaynak metin, çeviri, diller, seçtiğiniz neden ve notunuz MongoDB Atlas’ta saklanır. IP adresi ve cihaz kimliği kaydedilmez. Bildirim 90 gün sonra kendiliğinden silinir." />
          <Item icon="lock" label="IP adresi" text="Her istekte, kötüye kullanımı önleyen sayaçta kullanılır ve 60 saniye sonra silinir." />
        </SCard>
        <SCard icon="smartphone" title="Bu Telefondaki Veriler">
          <P>Çeviri geçmişi (en fazla 500 kayıt), kaydedilenler, sözlük, ayarlar ve kayıtlı okuma sesleri yalnızca uygulamanın kendi alanında saklanır ve telefon yedeklerine (Google Drive vb.) dahil edilmez. Hepsi Ayarlar › Veriler ve Gizlilik › Tüm Verilerimi Sil ile veya uygulamayı kaldırarak tamamen silinir. Geçmişin kaydedilmesini aynı bölümden kapatabilirsiniz.</P>
          <SecondaryButton text="Ayarlar’a Git" icon="settings" onPress={() => navigate('settings')} />
        </SCard>
        <SCard icon="globe" title="Hizmet Sağlayıcılar">
          <P>Cloudflare, Inc. (çeviri ve uygulamanın altyapısı), Render Services, Inc. (sesli okuma ve bildirimlerin altyapısı), MongoDB, Inc. (bildirimlerin saklanması), Microsoft Corporation (sesli okuma), Google LLC (Android’de konuşma tanıma ve ML Kit), Apple Inc. (iPhone’da konuşma tanıma ve Vision). Bu şirketler verileri yalnızca hizmeti sunmak için işler; IP adresi ve zaman gibi teknik kayıtları kendi gizlilik politikalarında belirtilen süre boyunca tutabilir. ML Kit, yazı tanımanın performansıyla ilgili teknik ölçümleri Google’a gönderebilir; görselin kendisi gönderilmez.</P>
        </SCard>
        <SCard icon="info" title="Diğer">
          <Item icon="mic" label="İzinler" text="Mikrofon ve kamera yalnızca ilgili düğmeye bastığınızda kullanılır; arka planda dinleme yapılmaz. Konum, rehber veya reklam kimliği izni istenmez." />
          <Item icon="lock" label="Güvenlik" text="Tüm bağlantılar şifrelidir (HTTPS). Hizmetlere erişim şifreleri uygulamanın içinde bulunmaz. Kötüye kullanıma karşı istek sınırı uygulanır." />
          <Item icon="user" label="Çocuklar" text="Uygulama 13 yaşından küçük çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamaz." />
          <Item icon="shieldCheck" label="Haklarınız (KVKK ve GDPR)" text="Qelixa’da size bağlanabilecek bir hesap veya içerik kaydı tutulmaz; telefonunuzdaki veriler tamamen sizin kontrolünüzdedir. Gönderdiğiniz bir bildirimin 90 günü beklemeden silinmesini istemek için web sayfasındaki iletişim adresine yazın." />
        </SCard>
        <Box title="Yapay Zekâ ile Çeviri" tone="red">
          {AI_NOTICE}
        </Box>
        <WebLink path="/privacy" label="Politikanın Web Sürümü" />
        <T v="caption" weight="regular" color={t.c.muted} style={{ textAlign: 'center' }}>
          Son güncelleme: 4 Aralık 2026
        </T>
      </Body>
    </View>
  );
}

export function TermsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Kullanım Şartları" />
      <Body>
        <Box title="Yapay Zekâ ile Çeviri" tone="red">
          {`${AI_NOTICE} Çeviriler profesyonel tercümanın yerini tutmaz ve resmî belge olarak kullanılamaz.`}
        </Box>
        <SCard icon="fileText" title="Şartlar">
          <Item icon="sparkles" label="1. Hizmet" text="Qelixa Translate Pro; metin, ses, görsel, belge ve web sayfası çevirisi ile sesli okuma sunan ücretsiz bir mobil uygulamadır. Çeviriler yapay zekâ ile üretilir." />
          <Item icon="shieldCheck" label="2. Kabul edilebilir kullanım" text="Uygulamayı yasa dışı içerik, nefret söylemi, taciz, dolandırıcılık veya başkalarının haklarını ihlal eden içerikler için kullanmayın. Hizmete otomatik toplu istek göndermeyin, istek sınırlarını aşmaya çalışmayın, hizmeti tersine mühendislikle kötüye kullanmayın. Uygunsuz veya hatalı bir çeviriyle karşılaşırsanız Bildir düğmesini kullanın." />
          <Item icon="globe" label="3. Üçüncü taraf hizmetler" text="Çeviri ve sesli okuma Cloudflare, Render ve Microsoft hizmetlerine dayanır. Bu hizmetlerin ücretsiz kullanım sınırları dolduğunda veya hizmetler kesintiye uğradığında bazı özellikler geçici olarak çalışmayabilir; bu durumda sesli okuma telefonun sesiyle devam eder." />
          <Item icon="user" label="4. İçeriğiniz" text="Çevirdiğiniz metinler size aittir. Metinler yalnızca hizmeti sunmak için işlenir ve saklanmaz (bkz. Gizlilik Politikası)." />
          <Item icon="alert" label="5. Garanti reddi ve sorumluluk" text="Uygulama “olduğu gibi” sunulur. Çevirilerin doğruluğu, eksiksizliği veya belirli bir amaca uygunluğu garanti edilmez. Yasaların izin verdiği ölçüde, çevirilere dayanılarak verilen kararlardan doğan zararlardan geliştirici sorumlu tutulamaz." />
          <Item icon="refresh" label="6. Değişiklikler ve iletişim" text="Bu şartlar güncellenebilir; güncel hâli uygulamada ve web sayfasında yayımlanır. Sorularınız için web sayfasındaki iletişim adresine yazabilirsiniz." />
        </SCard>
        <WebLink path="/terms" label="Şartların Web Sürümü" />
      </Body>
    </View>
  );
}
