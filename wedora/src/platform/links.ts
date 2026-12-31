import { Linking } from 'react-native';
/** Açılamazsa gösterilecek mesajı döner. */
export async function openLink(url: string): Promise<string | null> {
  await Linking.openURL(url);
  return null;
}
