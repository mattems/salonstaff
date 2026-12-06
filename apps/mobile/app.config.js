// Extends app.json with values that depend on environment variables.
// https://docs.expo.dev/workflow/configuration/#dynamic-configuration
const fs = require('node:fs');
const path = require('node:path');

/** `123-abc.apps.googleusercontent.com` → `com.googleusercontent.apps.123-abc` */
function reversedClientId(clientId) {
  return `com.googleusercontent.apps.${clientId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
}

module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const plugins = [...(config.plugins ?? [])];

  // Native Google Sign-In (no Firebase). The iOS URL scheme is the reversed iOS client ID.
  // Without an iOS client ID the plugin is skipped and the app falls back to the dev mock in __DEV__.
  if (iosClientId) {
    plugins.push([
      '@react-native-google-signin/google-signin',
      { iosUrlScheme: reversedClientId(iosClientId) },
    ]);
  }

  // Release builds (scripts/testflight.sh) set a new build number each time.
  const buildNumber = process.env.IOS_BUILD_NUMBER?.trim();
  // The Apple team that signs builds: Studio 372 Pty Ltd's, in app.json. APPLE_TEAM_ID overrides it.
  const appleTeamId = process.env.APPLE_TEAM_ID?.trim();
  const ios = {
    ...config.ios,
    ...(buildNumber ? { buildNumber } : {}),
    ...(appleTeamId ? { appleTeamId } : {}),
  };

  // Android release builds (scripts/play.sh) set a new version code each time.
  const versionCode = Number(process.env.ANDROID_VERSION_CODE?.trim());
  // Firebase's config for pushes on Android (D-15), downloaded from the Firebase console. Git ignores
  // it; without it the app still builds and simply doesn't offer notifications.
  // eslint-disable-next-line no-undef -- Node's, as this file runs in Node
  const googleServices = path.join(__dirname, 'google-services.json');
  const android = {
    ...config.android,
    ...(Number.isInteger(versionCode) && versionCode > 0 ? { versionCode } : {}),
    ...(fs.existsSync(googleServices) ? { googleServicesFile: './google-services.json' } : {}),
  };
  plugins.push(
    './plugins/android-release-signing',
    './plugins/android-theme',
    './plugins/android-shortcut-icons',
  );

  return { ...config, ios, android, plugins };
};
