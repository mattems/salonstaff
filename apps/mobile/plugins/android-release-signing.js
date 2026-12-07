// Signs Android release builds with Salon Staff's upload key (docs/runbooks/play-store.md).
//
// The key and its password never go in the project or on disk in plain text: scripts/play.sh reads
// the password from 1Password and hands Gradle these four properties for that build only, as
// ORG_GRADLE_PROJECT_* environment variables:
//   SALONSTAFF_UPLOAD_STORE_FILE (~/keys/salonstaff-upload.jks), SALONSTAFF_UPLOAD_STORE_PASSWORD,
//   SALONSTAFF_UPLOAD_KEY_ALIAS (upload), SALONSTAFF_UPLOAD_KEY_PASSWORD.
// Without them a release build is signed with the debug key, which is fine on an emulator and
// refused by Google Play (scripts/play.sh stops before building).
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// salonstaff: upload key';

const SIGNING_CONFIG = `
        release {
            ${MARK}
            if (project.hasProperty('SALONSTAFF_UPLOAD_STORE_FILE')) {
                storeFile file(SALONSTAFF_UPLOAD_STORE_FILE)
                storePassword SALONSTAFF_UPLOAD_STORE_PASSWORD
                keyAlias SALONSTAFF_UPLOAD_KEY_ALIAS
                keyPassword SALONSTAFF_UPLOAD_KEY_PASSWORD
            }
        }`;

module.exports = function withAndroidReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    let gradle = mod.modResults.contents;
    if (gradle.includes(MARK)) return mod;

    // A release signing config next to the template's debug one.
    const signingConfigs = /signingConfigs\s*\{/;
    if (!signingConfigs.test(gradle)) {
      throw new Error('android-release-signing: no signingConfigs block in app/build.gradle');
    }
    gradle = gradle.replace(signingConfigs, (match) => `${match}${SIGNING_CONFIG}`);

    // The release build type uses it when the key is set up, else the debug key as before.
    const releaseUsesDebug = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
    if (!releaseUsesDebug.test(gradle)) {
      throw new Error('android-release-signing: the release build type has no signingConfig line');
    }
    gradle = gradle.replace(
      releaseUsesDebug,
      "$1signingConfig project.hasProperty('SALONSTAFF_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );

    mod.modResults.contents = gradle;
    return mod;
  });
};
