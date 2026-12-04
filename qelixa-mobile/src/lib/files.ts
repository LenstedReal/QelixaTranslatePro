import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

export interface PickedText {
  name: string;
  size: number;
  text: string;
}

export type PickResult = { ok: true; file: PickedText } | { ok: false; cancelled?: boolean; message: string };

/** Lets the user pick a small text file and returns its UTF-8 content. */
export async function pickTextFile(opts: { types: string[]; maxBytes: number; accept: (name: string) => boolean; acceptLabel: string }): Promise<PickResult> {
  let res: DocumentPicker.DocumentPickerResult;
  try {
    res = await DocumentPicker.getDocumentAsync({ type: opts.types, copyToCacheDirectory: true, multiple: false });
  } catch {
    return { ok: false, message: 'Dosya seçici açılamadı.' };
  }
  if (res.canceled) return { ok: false, cancelled: true, message: '' };
  const asset = res.assets[0];
  if (!asset) return { ok: false, message: 'Dosya seçilmedi.' };
  if (!opts.accept(asset.name)) return { ok: false, message: `Bu dosya türü desteklenmiyor. ${opts.acceptLabel} seçebilirsiniz.` };
  if (typeof asset.size === 'number' && asset.size > opts.maxBytes) {
    return { ok: false, message: `Dosya çok büyük. En fazla ${opts.maxBytes >= 1024 * 1024 ? `${Math.round(opts.maxBytes / (1024 * 1024))} MB` : `${Math.round(opts.maxBytes / 1024)} KB`} olabilir.` };
  }
  try {
    const text = await new File(asset.uri).text();
    if (text.length > opts.maxBytes * 1.1) return { ok: false, message: 'Dosya çok büyük.' };
    return { ok: true, file: { name: asset.name, size: asset.size ?? text.length, text } };
  } catch {
    return { ok: false, message: 'Dosya okunamadı. Düz metin dosyası olduğundan emin olun.' };
  }
}
