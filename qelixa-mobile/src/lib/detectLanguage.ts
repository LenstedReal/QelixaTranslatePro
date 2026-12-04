import { isSupported } from './languages';

export interface Detection {
  language: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

const SCRIPTS: ReadonlyArray<{ code: string; regex: RegExp; minRatio: number }> = [
  { code: 'ko', regex: /[가-힯ᄀ-ᇿ]/g, minRatio: 0.2 },
  { code: 'ja', regex: /[぀-ゟ゠-ヿ]/g, minRatio: 0.12 },
  { code: 'zh', regex: /[一-鿿]/g, minRatio: 0.25 },
  { code: 'el', regex: /[Ͱ-Ͽ]/g, minRatio: 0.2 },
  { code: 'hi', regex: /[ऀ-ॿ]/g, minRatio: 0.2 },
  { code: 'fa', regex: /[پچژگیک]/g, minRatio: 0.04 },
  { code: 'ar', regex: /[؀-ۿ]/g, minRatio: 0.2 },
  { code: 'uk', regex: /[ЄІЇҐєіїґ]/g, minRatio: 0.03 },
  { code: 'ru', regex: /[Ѐ-ӿ]/g, minRatio: 0.2 },
];

const LATIN: Record<string, { chars?: RegExp; words: ReadonlySet<string> }> = {
  tr: {
    chars: /[ğĞşŞıİ]/g,
    words: new Set(['ve', 'bir', 'bu', 'için', 'ile', 'olarak', 'daha', 'çok', 'değil', 'ama', 'fakat', 'ancak', 'olan', 'gibi', 'kadar', 'sonra', 'önce', 'merhaba', 'teşekkür', 'nasıl', 'ben', 'sen', 'biz', 'evet', 'hayır', 'bugün', 'yarın', 'güzel', 'iyi']),
  },
  az: { chars: /[əƏ]/g, words: new Set(['və', 'üçün', 'ilə', 'deyil', 'salam', 'necə', 'mən', 'sən']) },
  en: {
    words: new Set(['the', 'and', 'is', 'are', 'was', 'were', 'have', 'has', 'with', 'that', 'this', 'from', 'for', 'not', 'you', 'your', 'hello', 'world', 'please', 'what', 'which', 'their', 'would', 'will', 'can', 'how', 'thank', 'thanks', 'good', 'morning']),
  },
  de: { chars: /[äÄöÖüÜß]/g, words: new Set(['der', 'die', 'das', 'und', 'ist', 'nicht', 'mit', 'ein', 'eine', 'für', 'auf', 'den', 'dem', 'von', 'sich', 'auch', 'hallo', 'danke', 'ich', 'wir']) },
  fr: { chars: /[éèêëàâçùûôîïœæ]/gi, words: new Set(['le', 'la', 'les', 'des', 'est', 'dans', 'pour', 'pas', 'une', 'avec', 'que', 'qui', 'bonjour', 'merci', 'vous', 'nous', 'sur', 'je', 'et']) },
  es: { chars: /[ñÑ¿¡áéíóúÁÉÍÓÚ]/g, words: new Set(['el', 'los', 'las', 'que', 'con', 'por', 'para', 'una', 'como', 'pero', 'hola', 'gracias', 'está', 'son', 'este', 'esta', 'yo', 'muy']) },
  it: { chars: /[àèéìòù]/gi, words: new Set(['il', 'lo', 'gli', 'che', 'non', 'per', 'con', 'una', 'sono', 'ciao', 'grazie', 'della', 'nella', 'questo', 'questa', 'anche']) },
  pt: { chars: /[ãõçáéíóúâêô]/gi, words: new Set(['que', 'não', 'com', 'uma', 'para', 'por', 'mais', 'como', 'olá', 'obrigado', 'você', 'está', 'isso', 'pelo', 'pela', 'dos', 'das']) },
  nl: { words: new Set(['de', 'het', 'een', 'van', 'en', 'in', 'op', 'dat', 'niet', 'voor', 'met', 'zijn', 'hallo', 'dank', 'maar', 'ook', 'naar']) },
  pl: { chars: /[ąćęłńśźżĄĆĘŁŃŚŹŻ]/g, words: new Set(['jest', 'nie', 'się', 'że', 'jak', 'ale', 'dla', 'cześć', 'dziękuję']) },
  sv: { chars: /[åÅ]/g, words: new Set(['och', 'att', 'det', 'som', 'för', 'med', 'inte', 'hej', 'tack']) },
};

/**
 * Small on-device detector limited to the supported languages. It is honest about
 * uncertainty: short or ambiguous input returns null so the user picks the language.
 */
export function detectLanguage(raw: string): Detection {
  const text = raw.trim();
  if (!text) return { language: null, confidence: 'low', reason: 'Çevirmek için bir metin yazın.' };
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '');
  if (!letters) return { language: null, confidence: 'low', reason: 'Metin yalnızca sayı veya işaretten oluşuyor. Çevrilecek bir kelime yazın.' };

  for (const s of SCRIPTS) {
    const m = letters.match(s.regex);
    if (m && m.length / letters.length >= s.minRatio && isSupported(s.code)) {
      return { language: s.code, confidence: 'high', reason: 'Yazı sisteminden tanındı.' };
    }
  }

  if (letters.length < 10) {
    return { language: null, confidence: 'low', reason: 'Metin, dilini tanımak için çok kısa. Kaynak dili seçin.' };
  }

  const tokens = text
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const tokensEn = text
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const scores: Array<{ code: string; score: number }> = [];
  for (const [code, profile] of Object.entries(LATIN)) {
    let score = 0;
    if (profile.chars) score += (text.match(profile.chars)?.length ?? 0) * 2.2;
    const list = code === 'tr' || code === 'az' ? tokens : tokensEn;
    for (const t of list) if (profile.words.has(t)) score += 3;
    if (score > 0 && isSupported(code)) scores.push({ code, score });
  }
  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const second = scores[1];
  if (!top || top.score < 3) {
    return { language: null, confidence: 'low', reason: 'Metnin dili anlaşılamadı. Kaynak dili seçin.' };
  }
  const margin = second ? top.score - second.score : top.score;
  if (margin < 2 && top.score < 8) {
    return { language: null, confidence: 'low', reason: 'Metin birden fazla dile benziyor. Kaynak dili seçin.' };
  }
  return {
    language: top.code,
    confidence: top.score >= 9 && margin >= 4 ? 'high' : 'medium',
    reason: 'Telefonda tahmin edildi.',
  };
}
