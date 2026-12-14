import { router } from 'expo-router';
import { useEffect } from 'react';

/** Google's sign-in sends the phone back to <package name>:/oauth2redirect; the router lands here, so step back to
 * the screen the user was on (the sign-in result itself is picked up by lib/gcal). */
export default function GoogleReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
