import { useRef, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Emblem } from '../components/Brand';
import { PageHeader } from '../components/chrome';
import { Icon, type IconName } from '../components/Icon';
import { SCard, SRow, useCardGap } from '../components/settings/kit';
import { SecondaryButton, T } from '../components/ui';
import { useRouter } from '../navigation/router';
import { useApp } from '../state/AppState';
import { useTheme } from '../theme/theme';
import { APP_VERSION } from './SettingsScreens';

function Body({ children, doc }: { children: ReactNode; doc?: boolean }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const gap = useCardGap();
  return <ScrollView contentContainerStyle={{ gap: doc ? t.sp(20) : gap, paddingTop: t.sp(8), paddingBottom: insets.bottom + t.sp(32) }}>{children}</ScrollView>;
}

/** Running text of document pages: 16 sp, line height 1.5, never truncated. */
function P({ children, color }: { children: ReactNode; color?: string }) {
  const t = useTheme();
  return (
    <T v="body" color={color ?? t.c.silver} style={{ paddingHorizontal: t.sp(20), fontSize: t.fs(16), lineHeight: t.fs(24) }}>
      {children}
    </T>
  );
}

/** Document heading (section of a legal page). */
function H({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <T v="heading" weight="semibold" accessibilityRole="header" style={{ paddingHorizontal: t.sp(20), fontSize: t.fs(20), lineHeight: t.fs(26), marginTop: t.sp(8) }}>
      {children}
    </T>
  );
}

/** One clause of a policy: subheading + full paragraph. `icon` kept for readability of the call sites. */
function Item({ label, text }: { icon?: IconName; label: string; text: string }) {
  const t = useTheme();
  return (
    <View style={{ paddingHorizontal: t.sp(20), gap: t.sp(4) }}>
      <T v="bodyStrong" weight="semibold" style={{ fontSize: t.fs(16.5), lineHeight: t.fs(23) }}>
        {label}
      </T>
      <T v="body" color={t.c.silver} style={{ fontSize: t.fs(16), lineHeight: t.fs(24) }}>
        {text}
      </T>
    </View>
  );
}

/** Calm note card (one surface, radius 16, no border). `red` tone only tints the title icon. */
function Box({ title, children, tone = 'blue' }: { title: string; children: ReactNode; tone?: 'blue' | 'red' }) {
  const t = useTheme();
  return (
    <View style={{ marginHorizontal: t.sp(16), backgroundColor: t.c.panel, borderRadius: 16, padding: t.sp(16), gap: t.sp(6) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: t.sp(8) }}>
        <Icon name={tone === 'red' ? 'alert' : 'info'} size={t.sp(20)} color={tone === 'red' ? t.c.accent : t.c.blueText} strokeWidth={1.8} />
        <T v="bodyStrong" weight="semibold" style={{ flex: 1, fontSize: t.fs(16) }}>
          {title}
        </T>
      </View>
      <T v="body" color={t.c.silver} style={{ fontSize: t.fs(16), lineHeight: t.fs(24) }}>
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
        <View style={{ alignItems: 'center', paddingVertical: t.sp(12), gap: t.sp(4) }}>
          <Emblem composition="none" width={t.sp(64)} />
          <T v="title" weight="semibold" accessibilityRole="header" style={{ fontSize: t.fs(20), marginTop: t.sp(8) }}>
            Qelixa Translate Pro
          </T>
          <T v="small" color={t.c.muted} style={{ fontSize: t.fs(14) }}>
            Sürüm {APP_VERSION}
          </T>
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
  return <SecondaryButton text={label} icon="externalLink" onPress={() => void Linking.openURL(`${app.apiUrl}${path}`).catch(() => undefined)} style={{ marginHorizontal: t.sp(20) }} />;
}

export function PrivacyScreen() {
  const { navigate } = useRouter();
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Gizlilik Politikası" />
      <Body doc>
        <Box title="Kısaca">
          Hesap yok, anonim hesap da açılmaz. Çevirdiğiniz ve sesli okunan metinler saklanmaz ve reklam şirketiyle paylaşılmaz. Fotoğraflar telefonunuzdan çıkmaz. Uygulama ücretsizdir ve reklamlarla desteklenir (InMobi). Kişiselleştirilmiş reklam yalnızca izin verirseniz gösterilir. Verileriniz satılmaz.
        </Box>
        <H>Veriler ve Saklama Süreleri</H>
        <Item icon="languages" label="Çevrilecek metin" text="Çevir’e dokunduğunuzda çevrilmek üzere Cloudflare’a gönderilir. Saklanmaz; yalnızca çeviri yapılırken bellekte tutulur." />
        <Item icon="volume" label="Sesli okunan metin" text="Doğal sesle Dinle’ye dokunduğunuzda Cloudflare ve Render aracılığıyla Microsoft’un sesli okuma hizmetine gönderilir. Bu hizmetlerde saklanmaz; oluşan ses yalnızca telefonunuzda geçici olarak tutulur." />
        <Item icon="link" label="Web sayfası adresi" text="Sayfayı Qelixa sizin yerinize açar ve metnini alır; bu yüzden site sizin IP adresinizi görmez. Adres saklanmaz." />
        <Item icon="mic" label="Mikrofon" text="Yalnızca mikrofon düğmesine bastığınızda kullanılır. Sesiniz, telefonunuzun konuşma tanıma hizmetiyle (Android’de Google, iPhone’da Apple) yazıya dönüştürülür; Qelixa ses kaydı tutmaz." />
        <Item icon="camera" label="Kamera ve galeri" text="Yalnızca kamera veya galeri düğmesine bastığınızda kullanılır. Yazı telefonunuzun içinde okunur (Android’de Google ML Kit, iPhone’da Apple Vision); görsel telefonunuzdan dışarı gönderilmez." />
        <Item icon="flag" label="Çeviri bildirimi" text="Yalnızca Bildir’i kullanırsanız kaynak metin, çeviri, diller, seçtiğiniz neden ve notunuz MongoDB Atlas’ta saklanır. IP adresi ve cihaz kimliği kaydedilmez. Bildirim 90 gün sonra kendiliğinden silinir." />
        <Item icon="lock" label="IP adresi" text="Her istekte, kötüye kullanımı önleyen sayaçta kullanılır ve 60 saniye sonra silinir." />
        <H>Reklamlar</H>
        <P>Qelixa ücretsizdir; giderleri reklamlarla karşılanır. Reklamları InMobi Pte. Ltd. gösterir. Reklam gösterilirken InMobi; reklam kimliğini (Android Advertising ID / Apple IDFA), IP adresini, IP’den çıkarılan yaklaşık konumu, cihaz modeli, işletim sistemi, dil ve ağ bilgisini, reklam görüntüleme ve tıklama bilgisini işleyebilir. Bu veriler reklam göstermek, reklamları ölçmek ve dolandırıcılığı önlemek için kullanılır ve InMobi’nin kendi gizlilik politikasına tabidir. Çevirdiğiniz metinler, sesiniz ve fotoğraflarınız reklam şirketiyle hiçbir zaman paylaşılmaz.</P>
        <Item icon="shieldCheck" label="Onayınız" text="Uygulamayı ilk açtığınızda kişiselleştirilmiş reklam için izninizi sorarız (KVKK ve GDPR). İzin vermezseniz yalnızca kişiselleştirilmemiş reklam görürsünüz. Kararınızı Ayarlar › Veriler ve Gizlilik › Reklam Tercihleri’nden istediğiniz zaman değiştirebilirsiniz." />
        <Item icon="user" label="Reklam kimliği" text="Telefonunuzun ayarlarından reklam kimliğinizi sıfırlayabilir veya silebilirsiniz (Android: Ayarlar › Gizlilik › Reklamlar; iPhone: Ayarlar › Gizlilik ve Güvenlik › İzleme). Bu durumda reklamlar kişiselleştirilmez." />
        <H>Bu Telefondaki Veriler</H>
        <P>Çeviri geçmişi (en fazla 500 kayıt), kaydedilenler, sözlük, ayarlar ve kayıtlı okuma sesleri yalnızca uygulamanın kendi alanında saklanır ve telefon yedeklerine (Google Drive vb.) dahil edilmez. Hepsi Ayarlar › Veriler ve Gizlilik › Tüm Verilerimi Sil ile veya uygulamayı kaldırarak tamamen silinir. Geçmişin kaydedilmesini aynı bölümden kapatabilirsiniz.</P>
        <SecondaryButton text="Ayarlar’a Git" icon="settings" onPress={() => navigate('settings')} style={{ marginHorizontal: t.sp(20) }} />
        <H>Hizmet Sağlayıcılar</H>
        <P>InMobi Pte. Ltd. (reklamlar), Cloudflare, Inc. (çeviri ve uygulamanın altyapısı), Render Services, Inc. (sesli okuma ve bildirimlerin altyapısı), MongoDB, Inc. (bildirimlerin saklanması), Microsoft Corporation (sesli okuma), Google LLC (Android’de konuşma tanıma ve ML Kit), Apple Inc. (iPhone’da konuşma tanıma ve Vision). Bu şirketler verileri yalnızca hizmeti sunmak için işler; IP adresi ve zaman gibi teknik kayıtları kendi gizlilik politikalarında belirtilen süre boyunca tutabilir. ML Kit, yazı tanımanın performansıyla ilgili teknik ölçümleri Google’a gönderebilir; görselin kendisi gönderilmez.</P>
        <H>Diğer</H>
        <Item icon="mic" label="İzinler" text="Mikrofon ve kamera yalnızca ilgili düğmeye bastığınızda kullanılır; arka planda dinleme yapılmaz. Konum veya rehber izni istenmez. Reklam kimliği yalnızca reklamlar için ve telefonunuzun reklam ayarlarına uygun olarak kullanılır." />
        <Item icon="lock" label="Güvenlik" text="Tüm bağlantılar şifrelidir (HTTPS). Hizmetlere erişim şifreleri uygulamanın içinde bulunmaz. Kötüye kullanıma karşı istek sınırı uygulanır." />
        <Item icon="user" label="Çocuklar" text="Uygulama 13 yaşından küçük çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamaz. Çocuklara yönelik veya kişiselleştirilmiş reklam hedeflemesi bilerek yapılmaz." />
        <Item icon="shieldCheck" label="Haklarınız (KVKK ve GDPR)" text="Qelixa’da size bağlanabilecek bir hesap veya içerik kaydı tutulmaz; telefonunuzdaki veriler tamamen sizin kontrolünüzdedir. Reklam iznini istediğiniz zaman geri alabilirsiniz. Reklam verileriyle ilgili haklarınız için InMobi’ye, bildirimlerin 90 günü beklemeden silinmesi için web sayfasındaki iletişim adresine başvurabilirsiniz." />
        <Box title="Yapay Zekâ ile Çeviri" tone="red">
          {AI_NOTICE}
        </Box>
        <WebLink path="/privacy" label="Politikanın Web Sürümü" />
        <T v="small" color={t.c.muted} style={{ textAlign: 'center', fontSize: t.fs(13.5) }}>
          Son güncelleme: 5 Aralık 2026
        </T>
      </Body>
    </View>
  );
}

export function TermsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Kullanım Şartları" />
      <Body doc>
        <Box title="Yapay Zekâ ile Çeviri" tone="red">
          {`${AI_NOTICE} Çeviriler profesyonel tercümanın yerini tutmaz ve resmî belge olarak kullanılamaz.`}
        </Box>
        <H>Şartlar</H>
        <Item icon="sparkles" label="1. Hizmet" text="Qelixa Translate Pro; metin, ses, görsel, belge ve web sayfası çevirisi ile sesli okuma sunan ücretsiz bir mobil uygulamadır. Uygulama GitHub üzerinden dağıtılır, ücret alınmaz ve uygulama içi satın alma yoktur. Çeviriler yapay zekâ ile üretilir." />
        <Item icon="shieldCheck" label="2. Kabul edilebilir kullanım" text="Uygulamayı yasa dışı içerik, nefret söylemi, taciz, dolandırıcılık veya başkalarının haklarını ihlal eden içerikler için kullanmayın. Hizmete otomatik toplu istek göndermeyin, istek sınırlarını aşmaya çalışmayın, hizmeti tersine mühendislikle kötüye kullanmayın. Uygunsuz veya hatalı bir çeviriyle karşılaşırsanız Bildir düğmesini kullanın." />
        <Item icon="globe" label="3. Üçüncü taraf hizmetler" text="Çeviri ve sesli okuma Cloudflare, Render ve Microsoft hizmetlerine dayanır. Bu hizmetlerin ücretsiz kullanım sınırları dolduğunda veya hizmetler kesintiye uğradığında bazı özellikler geçici olarak çalışmayabilir; bu durumda sesli okuma telefonun sesiyle devam eder." />
        <Item icon="sparkles" label="3a. Reklamlar" text="Uygulama, InMobi tarafından sunulan reklamlar içerir. Reklamların içeriğinden reklam veren sorumludur; reklamlardan açılan siteler ve satın almalar kendi şartlarına tabidir. Reklamları kaldırmak için ücretli bir seçenek yoktur." />
        <Item icon="user" label="4. İçeriğiniz" text="Çevirdiğiniz metinler size aittir. Metinler yalnızca hizmeti sunmak için işlenir ve saklanmaz (bkz. Gizlilik Politikası)." />
        <Item icon="alert" label="5. Garanti reddi ve sorumluluk" text="Uygulama “olduğu gibi” sunulur. Çevirilerin doğruluğu, eksiksizliği veya belirli bir amaca uygunluğu garanti edilmez. Yasaların izin verdiği ölçüde, çevirilere dayanılarak verilen kararlardan doğan zararlardan geliştirici sorumlu tutulamaz." />
        <Item icon="refresh" label="6. Değişiklikler ve iletişim" text="Bu şartlar güncellenebilir; güncel hâli uygulamada ve web sayfasında yayımlanır. Sorularınız için web sayfasındaki iletişim adresine yazabilirsiniz." />
        <WebLink path="/terms" label="Şartların Web Sürümü" />
      </Body>
    </View>
  );
}
