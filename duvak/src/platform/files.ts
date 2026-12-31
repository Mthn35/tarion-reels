import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const photosDir = () => new Directory(Paths.document, 'photos');

/** iOS her güncellemede uygulama klasörünün yolunu değiştirir; bu yüzden tam yol değil dosya adı saklanır. */
export const photoUri = (ref: string | undefined): string | undefined => (ref ? new File(photosDir(), ref).uri : undefined);

export type PhotoResult = { ref: string } | 'denied' | null;

export async function takePhoto(from: 'camera' | 'library'): Promise<PhotoResult> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return 'denied';
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [3, 4] };
  const picked = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  const dir = photosDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const ref = `${Date.now().toString(36)}.jpg`;
  await new File(asset.uri).copy(new File(dir, ref));
  return { ref };
}

export function deletePhoto(ref: string | undefined): void {
  if (!ref) return;
  const file = new File(photosDir(), ref);
  if (file.exists) file.delete();
}

export function deleteAllPhotos(): void {
  const dir = photosDir();
  if (dir.exists) dir.delete();
}

async function share(file: File, mimeType: string): Promise<void> {
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: file.name });
}

async function freshCacheFile(name: string): Promise<File> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  return file;
}

export async function shareDocument(html: string, name: string): Promise<string | null> {
  const { uri } = await Print.printToFileAsync({ html });
  const file = await freshCacheFile(`${name}.pdf`);
  await new File(uri).copy(file);
  await share(file, 'application/pdf');
  return null;
}

export async function shareText(text: string, name: string, mimeType: string): Promise<string | null> {
  const file = await freshCacheFile(name);
  await file.write(text);
  await share(file, mimeType);
  return null;
}

export async function pickText(): Promise<string | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', 'application/octet-stream'], copyToCacheDirectory: true });
  const asset = picked.canceled ? undefined : picked.assets[0];
  return asset ? new File(asset.uri).text() : null;
}
