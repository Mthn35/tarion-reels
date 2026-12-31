/** Web yalnızca deneme sürümüdür: fotoğraf küçültülüp kayda gömülür, belgeler ekranda açılır. */
import { create } from 'zustand';
import type { PhotoResult } from './files';

export const useDocumentPreview = create<{ html: string | null }>(() => ({ html: null }));

export const photoUri = (ref: string | undefined) => ref;
export function deletePhoto(): void {}
export function deleteAllPhotos(): void {}

const pick = (accept: string) =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });

export async function takePhoto(_from: 'camera' | 'library'): Promise<PhotoResult> {
  const file = await pick('image/*');
  if (!file) return null;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 480 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { ref: canvas.toDataURL('image/jpeg', 0.7) };
}

export async function shareDocument(html: string, _name: string): Promise<string | null> {
  useDocumentPreview.setState({ html });
  return null;
}

export async function shareText(text: string, name: string, mimeType: string): Promise<string | null> {
  if (window.top !== window) return 'Dosya indirme bu önizlemede kapalı, telefondaki uygulamada çalışır.';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: mimeType }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
  return null;
}

export const pickText = async (): Promise<string | null> => (await pick('.json,application/json'))?.text() ?? null;
