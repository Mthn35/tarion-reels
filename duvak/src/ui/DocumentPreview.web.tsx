import { View } from 'react-native';
// Metro .web dosyasını seçer; TypeScript ise yolu açık yazmazsak telefon sürümünü okur.
import { useDocumentPreview } from '../platform/files.web';
import { X } from './icons';
import { IconButton, T } from './kit';

export function DocumentPreview() {
  const html = useDocumentPreview((s) => s.html);
  if (!html) return null;
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: '#FFFFFF' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, borderBottomWidth: 1, borderBottomColor: '#CFC6D1' }}>
        <T s={15} c="#22132A">Telefonda PDF olarak paylaşılır</T>
        <IconButton icon={X} label="Kapat" color="#22132A" onPress={() => useDocumentPreview.setState({ html: null })} />
      </View>
      <iframe title="Belge" srcDoc={html.replace('body{', 'body{padding:20px!important;')} sandbox="" style={{ flex: 1, border: 0 }} />
    </View>
  );
}
