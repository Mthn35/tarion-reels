import { Image, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Category, Product } from '../domain/types';
import { photoUri } from '../platform/files';
import { garmentColour, useTheme } from './theme';

const GOWN = ['M24 9 26 19Q30 23 34 19L36 9 38 22Q36 29 37 33 47 54 55 73 30 80 5 73 13 54 23 33 24 29 22 22Z', 'M23 33Q30 37 37 33M27 40Q21 58 17 74M33 40Q39 58 43 74M30 38V77'];
const SLIM = ['M24 9 26 18Q30 22 34 18L36 9 38 23Q36 30 38 39 39 54 41 60 45 69 49 73 30 78 11 73 15 69 19 60 21 54 22 39 24 30 22 23Z', 'M23 32Q30 36 38 31M24 38Q33 46 39 58M20 60Q30 64 40 60'];
const KAFTAN = ['M24 10 30 17 36 10 51 18 57 43 46 46 42 34 47 74H13L18 34 14 46 3 43 9 18Z', 'M30 17V74M24 10 30 24 36 10M18 40H42'];
const SHAPES: Record<Category, string[]> = {
  gelinlik: GOWN,
  nisanlik: GOWN,
  abiye: SLIM,
  fistan: KAFTAN,
  kina: KAFTAN,
  damatlik: ['M22 11 30 27 38 11 48 16 53 47 46 48 43 32V71H17V32L14 48 7 47 12 16Z', 'M22 11 19 24 30 40 41 24 38 11M30 40V71M22 52H26M34 52H38'],
  cocuk: ['M24 20 27 28Q30 31 33 28L36 20 38 32 37 40Q46 52 50 62 30 68 10 62 14 52 23 40L22 32Z', 'M23 40Q30 43 37 40M30 43V65'],
  aksesuar: ['M30 9Q42 9 44 21 47 50 54 73 45 69 38 74 30 69 22 74 15 69 6 73 13 50 16 21 18 9 30 9Z', 'M18 17Q30 23 42 17M24 21Q20 48 17 70M36 21Q40 48 43 70M30 21V71'],
};

export function Garment({ category, color, size }: { category: Category; color: string; size: number }) {
  const t = useTheme();
  const [shape, folds] = SHAPES[category];
  return (
    <Svg width={size * 0.75} height={size} viewBox="0 0 60 82">
      <Path d={shape} fill={garmentColour(color)} stroke={t.dark ? '#F7F0F866' : '#22132A66'} strokeWidth={1.2} strokeLinejoin="round" />
      <Path d={folds} fill="none" stroke={t.dark ? '#17101A55' : '#22132A2E'} strokeWidth={1} strokeLinecap="round" />
    </Svg>
  );
}

export function ProductPhoto({ product, size = 56 }: { product: Product; size?: number }) {
  const t = useTheme();
  const uri = photoUri(product.photo);
  const box = { width: size * 0.8, height: size, borderRadius: Math.min(14, size / 6), backgroundColor: t.surface } as const;
  if (uri) return <Image source={{ uri }} style={box} accessibilityLabel={product.name} />;
  return (
    <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
      <Garment category={product.category} color={product.color} size={size * 0.84} />
    </View>
  );
}
