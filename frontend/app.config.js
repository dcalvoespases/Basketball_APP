// Adds what must not live in the public repository on top of app.json:
// - google-services.json (Firebase, needed for Android push): uploaded to EAS as the file variable
//   GOOGLE_SERVICES_JSON; a local copy next to this file also works and is git-ignored.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (fs.existsSync(local) ? './google-services.json' : undefined);
  return { ...config, android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) } };
};
