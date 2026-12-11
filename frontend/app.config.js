// Adds what must not live in the public repository, or needs the EAS project id, on top of app.json:
// - google-services.json (Firebase, needed for Android push): uploaded to EAS as the file variable
//   GOOGLE_SERVICES_JSON; a local copy next to this file also works and is git-ignored.
// - EAS Update: the update server URL comes from the project id that `eas init` puts in app.json.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (fs.existsSync(local) ? './google-services.json' : undefined);
  const projectId = config.extra?.eas?.projectId;
  return {
    ...config,
    // an update only reaches APKs with the same app version; bump "version" in app.json for native changes
    runtimeVersion: { policy: 'appVersion' },
    ...(projectId ? { updates: { url: `https://u.expo.dev/${projectId}`, checkAutomatically: 'NEVER' } } : {}),
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
