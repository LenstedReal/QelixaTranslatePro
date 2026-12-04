/**
 * Text from photos, fully on the phone: camera or gallery (expo-image-picker) →
 * Google ML Kit (Android) / Apple Vision (iOS) via expo-text-extractor. Images never leave the device.
 */
import * as ImagePicker from 'expo-image-picker';
import { extractTextFromImage, isSupported } from 'expo-text-extractor';
import { Platform } from 'react-native';
import { cleanOcrText } from './text';

export type OcrSource = 'camera' | 'library';
export type OcrProblem = 'cancelled' | 'denied' | 'blocked' | 'unsupported' | 'empty' | 'error';
export type OcrOutcome = { ok: true; text: string } | { ok: false; reason: OcrProblem; message: string };

const MESSAGES: Record<OcrProblem, string> = {
  cancelled: '',
  denied: 'Kamera izni verilmedi. Görsel çevirmek için izin verin.',
  blocked: 'Kamera izni kapalı. Telefon ayarlarından Qelixa’ya kamera izni verin.',
  unsupported: 'Bu telefon fotoğraftaki yazıyı okumayı desteklemiyor.',
  empty: 'Görselde yazı bulunamadı. Daha net bir fotoğraf deneyin.',
  error: 'Fotoğraftaki yazı okunamadı. Tekrar deneyin.',
};

const problem = (reason: OcrProblem, message = MESSAGES[reason]): OcrOutcome => ({ ok: false, reason, message });

export async function recognizeImage(uri: string): Promise<OcrOutcome> {
  try {
    const blocks = await extractTextFromImage(uri);
    const text = cleanOcrText(blocks);
    return text ? { ok: true, text } : problem('empty');
  } catch {
    return problem('error');
  }
}

async function cameraAllowed(): Promise<OcrProblem | null> {
  try {
    const cur = await ImagePicker.getCameraPermissionsAsync();
    if (cur.granted) return null;
    if (!cur.canAskAgain) return 'blocked';
    const r = await ImagePicker.requestCameraPermissionsAsync();
    if (r.granted) return null;
    return r.canAskAgain ? 'denied' : 'blocked';
  } catch {
    return 'denied';
  }
}

/** Opens the camera or the photo picker and returns the recognized text. */
export async function captureText(source: OcrSource): Promise<OcrOutcome> {
  if (!isSupported) return problem('unsupported');
  if (source === 'camera') {
    const p = await cameraAllowed();
    if (p) return problem(p);
  }
  const options = {
    mediaTypes: ['images' as const],
    quality: 0.9,
    // Android offers a free-form crop (select just the text); the iOS crop is square only.
    allowsEditing: Platform.OS === 'android',
    exif: false,
  };
  let result: ImagePicker.ImagePickerResult;
  try {
    result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  } catch {
    return problem('error', source === 'camera' ? 'Kamera açılamadı.' : 'Galeri açılamadı.');
  }
  const uri = result.canceled ? null : result.assets?.[0]?.uri;
  if (!uri) return problem('cancelled');
  return recognizeImage(uri);
}

/** Android may kill the app while the camera is open; this recovers that photo on the next start. */
export async function recoverPendingCapture(): Promise<OcrOutcome | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const r = (await ImagePicker.getPendingResultAsync()) as { canceled?: boolean; assets?: Array<{ uri: string }> | null } | null;
    const uri = r && !r.canceled ? r.assets?.[0]?.uri : undefined;
    return uri ? recognizeImage(uri) : null;
  } catch {
    return null;
  }
}
