import { File } from 'expo-file-system';

/** A crest saved where the widget can read it (widgets cannot load from the internet). The name comes from the address, so a
 * club's new crest is a new file. '' when there is none or it could not be downloaded: the widget shows the abbreviation.
 * shortcut: full-size files, and iOS may refuse the two largest (over 1000 px); shrink them here if the iOS app ever ships. */
export async function crestFile(url: string): Promise<string> {
  if (!url) return '';
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when used: Expo Go has no widgets, and importing it there stops the app
    const { widgetsDirectory } = require('expo-widgets') as typeof import('expo-widgets');
    const file = new File(widgetsDirectory, url.replace(/[^a-z0-9.]+/gi, '_').slice(-100));
    if (!file.exists) await File.downloadFileAsync(url, file);
    return file.uri;
  } catch {
    return '';
  }
}
