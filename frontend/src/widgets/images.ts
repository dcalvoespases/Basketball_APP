import { File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';

/** A crest saved where the widget can read it (widgets cannot load from the internet). The name comes from the address, so a
 * club's new crest is a new file. Null when there is none or it could not be downloaded: the widget shows the abbreviation.
 * shortcut: full-size files, and iOS may refuse the two largest (over 1000 px); shrink them here if the iOS app ever ships. */
export async function crestFile(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const file = new File(widgetsDirectory, url.replace(/[^a-z0-9.]+/gi, '_').slice(-100));
    if (!file.exists) await File.downloadFileAsync(url, file);
    return file.uri;
  } catch {
    return null;
  }
}
