#!/usr/bin/env bash
# Builds the Android app on this Mac for Google Play: an app bundle (.aab) signed with the upload
# key, to upload in Play Console. No Expo account or EAS. docs/runbooks/play-store.md
#
#   npm run play              # build the .aab for Play Console
#   npm run play -- --upload  # build it and release it on Internal testing (play-store.md §6)
#   npm run play -- --apk     # build an .apk to install on a phone or emulator (adb install)
#
# Signs with the upload key at ~/keys/salonstaff-upload.jks, its password read from the 1Password
# item "Salon Staff Upload Key (Google)" (its "password" field: the key file's and the key's, which are one).
set -euo pipefail
cd "$(dirname "$0")/.."

kind=aab
upload=false
for arg in "$@"; do
  case "$arg" in
    --apk) kind=apk ;;
    --upload) upload=true ;;
    *) echo "Unknown option $arg (--apk, --upload)." >&2; exit 1 ;;
  esac
done
if [[ "$upload" == true && "$kind" == apk ]]; then
  echo "--upload sends an app bundle to Google Play; it doesn't go with --apk." >&2
  exit 1
fi

# Android Studio's own Java and SDK, unless you've set others.
if [[ -z "${JAVA_HOME:-}" && -d "/Applications/Android Studio.app/Contents/jbr/Contents/Home" ]]; then
  export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
: "${JAVA_HOME:?Install Android Studio, or set JAVA_HOME to a JDK.}"
[[ -d "$ANDROID_HOME" ]] || { echo "No Android SDK at $ANDROID_HOME: install it from Android Studio." >&2; exit 1; }

# Google Play only takes bundles signed with the upload key (plugins/android-release-signing.js).
# The key file stays on this Mac; its password stays in 1Password and reaches Gradle only as
# environment variables for this build (ORG_GRADLE_PROJECT_* become Gradle properties).
key_file="${SALONSTAFF_UPLOAD_STORE_FILE:-$HOME/keys/salonstaff-upload.jks}"
key_item="${SALONSTAFF_UPLOAD_KEY_ITEM:-Salon Staff Upload Key (Google)}"
if [[ -f "$key_file" ]]; then
  command -v op >/dev/null || { echo "Install the 1Password CLI (op) to read the upload key's password." >&2; exit 1; }
  # keytool's keys (PKCS12) have one password for the file and the key.
  password="$(op item get "$key_item" --fields label=password --reveal)" ||
    { echo "Couldn't read \"password\" from 1Password item \"$key_item\" (play-store.md §1)." >&2; exit 1; }
  export ORG_GRADLE_PROJECT_SALONSTAFF_UPLOAD_STORE_FILE="$key_file"
  export ORG_GRADLE_PROJECT_SALONSTAFF_UPLOAD_STORE_PASSWORD="$password"
  export ORG_GRADLE_PROJECT_SALONSTAFF_UPLOAD_KEY_ALIAS=upload
  export ORG_GRADLE_PROJECT_SALONSTAFF_UPLOAD_KEY_PASSWORD="$password"
  unset password
elif [[ "$kind" == aab ]]; then
  echo "No upload key at $key_file: see docs/runbooks/play-store.md §1." >&2
  exit 1
else
  echo "Note: no upload key at $key_file, so this APK is signed with the debug key (emulators only)." >&2
fi
# The Play service account's key, for --upload: read now, so a locked 1Password stops the build
# before it starts rather than after. It stays in this script's memory and goes only to play-upload.mjs.
# PLAY_KEY_OP is its 1Password reference (.envrc sets it).
if [[ "$upload" == true ]]; then
  : "${PLAY_KEY_OP:?Set PLAY_KEY_OP to the 1Password reference of the Play service account key (.envrc; play-store.md §6).}"
  play_key="$(op read "$PLAY_KEY_OP")" ||
    { echo "Couldn't read the Play service account key from 1Password ($PLAY_KEY_OP): unlock it and try again." >&2; exit 1; }
fi
if [[ ! -f google-services.json ]]; then
  echo "Note: no google-services.json, so this build won't get push notifications (play-store.md §2)." >&2
fi

export NODE_ENV=production
# Google client IDs, if any, are in .env.production.local (git ignores it). Expo reads .env files
# only for the app's JavaScript, not for app.config.js, which needs the iOS client ID for the URL
# scheme Google's sign-in returns to: without the scheme, tapping Google crashes the iOS app.
if [[ -f .env.production.local ]]; then
  set -a && . ./.env.production.local && set +a
fi
# Production URLs, over anything in .env (that's for local development).
export EXPO_PUBLIC_API_URL=https://api.salonstaff.com.au
export EXPO_PUBLIC_SITE_URL=https://salonstaff.com.au
# Google Play refuses a version code it has seen, so use the time (UTC): yyDDDHHMM, e.g. 263371530.
export ANDROID_VERSION_CODE="${ANDROID_VERSION_CODE:-$(date -u +%y%j%H%M)}"
version="$(node -p "require('./app.json').expo.version")"

out=build/android
rm -rf "$out" && mkdir -p "$out"

npx expo prebuild --platform android --clean --no-install

echo "Building Salon Staff $version ($ANDROID_VERSION_CODE)"
if [[ "$kind" == aab ]]; then
  (cd android && ./gradlew --no-daemon bundleRelease)
  built=android/app/build/outputs/bundle/release/app-release.aab
  bundle_path=base/assets/index.android.bundle
else
  (cd android && ./gradlew --no-daemon assembleRelease)
  built=android/app/build/outputs/apk/release/app-release.apk
  bundle_path=assets/index.android.bundle
fi

# Never ship a bundle that talks to a local API.
bundle="$out/index.android.bundle"
unzip -p "$built" "$bundle_path" >"$bundle"
if grep -qaE 'localhost:8890|10\.0\.2\.2' "$bundle" || ! grep -qa 'api.salonstaff.com.au' "$bundle"; then
  echo "The app's bundle doesn't point at the production API; stopping." >&2
  exit 1
fi
rm "$bundle"

file="$out/SalonStaff-$version-$ANDROID_VERSION_CODE.$kind"
cp "$built" "$file"
if [[ "$upload" == true ]]; then
  PLAY_SERVICE_ACCOUNT_JSON="$play_key" node scripts/play-upload.mjs "$file" "$version ($ANDROID_VERSION_CODE)"
elif [[ "$kind" == aab ]]; then
  echo "Built $file. Upload it in Play Console → Test and release → Internal testing → Create new release."
else
  echo "Built $file. Install it with: adb install -r $file"
fi
