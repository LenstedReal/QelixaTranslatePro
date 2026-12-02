import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectLanguage } from '../src/lib/detectLanguage';
import { applyPlaceholders, restorePlaceholders } from '../src/lib/glossary';
import { isRtl, isSupported, LANGUAGES, speechLocale } from '../src/lib/languages';
import { capHistory, DEFAULT_SETTINGS, sanitizeSettings, type HistoryItem } from '../src/lib/model';
import { chunkText, cleanOcrText, hash32, looksLikeUrl } from '../src/lib/text';
import { checkText, normalizeApiUrl } from '../src/lib/validation';
import { appendTranscript, pickDictationLang, sttErrorMessage } from '../src/lib/voice';

describe('chunkText', () => {
  it('never exceeds the limit and rebuilds the text exactly', () => {
    const samples = ['Merhaba dünya.', 'Bir. İki!\n\nÜç paragraf.\nAlt satır.', 'x'.repeat(2500), 'Uzun cümle burada devam ediyor. '.repeat(80), '  baş\n\n\n\nson  ', 'kelime '.repeat(500)];
    for (const s of samples)
      for (const max of [50, 300, 900]) {
        const ch = chunkText(s, max);
        assert.equal(ch.map((c) => c.text + c.sep).join(''), s.replace(/\r\n?/g, '\n').trim());
        for (const c of ch) assert.ok(c.text.length > 0 && c.text.length <= max && c.text === c.text.trim());
      }
    assert.deepEqual(chunkText('   ', 10), []);
  });
});

describe('cleanOcrText', () => {
  it('joins lines that continue a sentence and repairs hyphenation', () => {
    assert.equal(cleanOcrText(['The quick brown fox', 'jumps over the', 'lazy dog.', 'NEXT TITLE', 'trans-', 'lation']), 'The quick brown fox jumps over the lazy dog.\nNEXT TITLE translation');
    assert.equal(cleanOcrText(['  Merhaba   dünya  ', '', '', 'Yeni satır']), 'Merhaba dünya\n\nYeni satır');
    assert.equal(cleanOcrText([]), '');
  });
});

describe('voice helpers', () => {
  it('maps recognizer errors to Turkish messages and keeps cancel silent', () => {
    assert.equal(sttErrorMessage('aborted'), null);
    assert.match(sttErrorMessage('not-allowed') ?? '', /Mikrofon izni/);
    assert.match(sttErrorMessage('no-speech') ?? '', /Ses algılanamadı/);
    assert.ok(sttErrorMessage('weird-code'));
  });
  it('picks a sensible dictation language when the source is "auto"', () => {
    assert.equal(pickDictationLang({ source: 'de', target: 'tr' }), 'de');
    assert.equal(pickDictationLang({ source: 'auto', target: 'tr' }), 'en');
    assert.equal(pickDictationLang({ source: 'auto', target: 'en' }), 'tr');
    assert.equal(pickDictationLang({ source: 'auto', target: 'tr', lastDetected: 'fr' }), 'fr');
  });
  it('appends transcripts naturally', () => {
    assert.equal(appendTranscript('', ' merhaba '), 'merhaba');
    assert.equal(appendTranscript('Bir.', 'İki'), 'Bir. İki');
    assert.equal(appendTranscript('Satır\n', 'devam'), 'Satır\ndevam');
  });
});

describe('languages, validation, model', () => {
  it('has 20 languages with speech locales', () => {
    assert.equal(LANGUAGES.length, 20);
    assert.equal(speechLocale('tr'), 'tr-TR');
    assert.equal(speechLocale('pt'), 'pt-BR');
    assert.ok(isRtl('ar') && !isRtl('tr'));
    assert.ok(isSupported('TR') && !isSupported('xx'));
  });
  it('validates text and API addresses', () => {
    assert.equal(checkText('  ').ok, false);
    assert.equal(checkText('a'.repeat(4001)).ok, false);
    assert.equal(normalizeApiUrl('https://x.workers.dev/v1/translate/'), 'https://x.workers.dev');
    assert.equal(normalizeApiUrl('ftp://x'), null);
    assert.ok(looksLikeUrl('ornek.com/haber') && looksLikeUrl('https://a.b/c') && !looksLikeUrl('merhaba dünya'));
  });
  it('repairs stored settings, including the new voice settings', () => {
    const s = sanitizeSettings({ theme: 'neon', voiceGender: 'robot', speechRate: 'fast', ttsEngine: 'device', aiNoticeSeen: true, defaultSource: 'tr', defaultTarget: 'tr' });
    assert.equal(s.theme, DEFAULT_SETTINGS.theme);
    assert.equal(s.voiceGender, 'female');
    assert.equal(s.speechRate, 'fast');
    assert.equal(s.ttsEngine, 'device');
    assert.equal(s.aiNoticeSeen, true);
    assert.notEqual(s.defaultSource, s.defaultTarget);
    assert.equal(sanitizeSettings(null).aiNoticeSeen, false);
  });
  it('keeps favourites when trimming history', () => {
    const items: HistoryItem[] = Array.from({ length: 10 }, (_, i) => ({ id: String(i), source: 's', translated: 't', sourceLang: 'en', targetLang: 'tr', createdAt: i, favorite: i === 9 }));
    const kept = capHistory(items, 3);
    assert.equal(kept.length, 3);
    assert.ok(kept.some((h) => h.id === '9'));
  });
  it('hash32 is stable', () => {
    assert.equal(hash32('abc'), hash32('abc'));
    assert.notEqual(hash32('abc'), hash32('abd'));
  });
});

describe('detection and glossary', () => {
  it('detects scripts and common languages, and admits uncertainty', () => {
    assert.equal(detectLanguage('こんにちは、元気ですか').language, 'ja');
    assert.equal(detectLanguage('Bugün hava çok güzel ve ben de yürüyüşe çıkacağım.').language, 'tr');
    assert.equal(detectLanguage('ok').language, null);
  });
  it('protects glossary terms through translation', () => {
    const entries = [{ id: '1', sourceTerm: 'Qelixa', targetTerm: 'Qelixa', sourceLang: 'en', targetLang: 'tr', category: 'word' as const, note: '', createdAt: 0, updatedAt: 0 }];
    const { masked, tokens } = applyPlaceholders('I love Qelixa.', entries, 'en', 'tr');
    assert.equal(masked, 'I love QXT0X.');
    const back = restorePlaceholders('QXT0X seviyorum.', tokens);
    assert.equal(back.integrityOk, true);
    assert.equal(back.text, 'Qelixa seviyorum.');
    assert.equal(restorePlaceholders('seviyorum.', tokens).integrityOk, false);
  });
});
