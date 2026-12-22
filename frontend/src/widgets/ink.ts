import { Image } from 'react-native';

// Android widgets only have the phone's own fonts, so the time is spelled with small images of the app's title font (Unbounded).
// All share one height and are white; the widget tints them.
const GLYPHS: Record<string, number> = {
  0: require('../../assets/widget/d0.png'), 1: require('../../assets/widget/d1.png'), 2: require('../../assets/widget/d2.png'),
  3: require('../../assets/widget/d3.png'), 4: require('../../assets/widget/d4.png'), 5: require('../../assets/widget/d5.png'),
  6: require('../../assets/widget/d6.png'), 7: require('../../assets/widget/d7.png'), 8: require('../../assets/widget/d8.png'),
  9: require('../../assets/widget/d9.png'), ':': require('../../assets/widget/colon.png'),
};
const HEIGHT = 20; // dp in the widget

// Only an image inside the app works in a widget; under the dev server they are web addresses, so the widget uses plain text.
const local = (uri: string | undefined) => (uri && !uri.startsWith('http') ? uri : null);

export const courtLines = () => local(Image.resolveAssetSource(require('../../assets/widget/court.png'))?.uri);

/** The images that spell a time like "20:30", or none when a character has no image. */
export function digitsOf(time: string): { uri: string; width: number }[] {
  const out = [...time].map((c) => {
    const a = GLYPHS[c] ? Image.resolveAssetSource(GLYPHS[c]) : null;
    return { uri: local(a?.uri) ?? '', width: a ? Math.round(((a.width ?? 0) * HEIGHT) / (a.height || 1)) : 0 };
  });
  return out.every((d) => d.uri) ? out : [];
}
