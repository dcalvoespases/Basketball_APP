import { type Href, router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

const AGAIN = 700; // ms: a second tap this soon is the same double tap

let here = '';
let last = { opened: 0, closed: 0 };

/** Remembers which page is on screen; drawn once, at the root. */
export function PageWatch() {
  const path = usePathname();
  useEffect(() => { here = path; }, [path]);
  return null;
}

/** Whether a tap counts: not when it follows another one at once, nor when what it opens is already on screen (a slow phone can deliver
 * the second tap of a double tap long after the first). */
export const counts = (to: string, on: string, since: number) => to !== on && since >= AGAIN;

/** Opens a page of the app, once however fast it is tapped. Every tap that opens a page goes through here. */
export function openPage(to: string) {
  const now = Date.now();
  if (!counts(to, here, now - last.opened)) return;
  last.opened = now;
  router.push(to as Href);
}

/** Goes back one page, once however fast it is tapped; `home` is where to go when there is nothing behind. */
export function closePage(home = '/') {
  const now = Date.now();
  if (now - last.closed < AGAIN) return;
  last = { opened: 0, closed: now };
  if (router.canGoBack()) router.back(); else router.replace(home as Href);
}

/** Opens a web page outside the app, once however fast it is tapped. */
export function openLink(url: string) {
  const now = Date.now();
  if (now - last.opened < AGAIN) return;
  last.opened = now;
  Linking.openURL(url).catch(() => undefined);
}
