#!/usr/bin/env bash
# Builds the iOS app on this Mac and uploads it to App Store Connect for TestFlight.
# No Expo account or EAS. Xcode signs and uploads with the App Store Connect API key when ASC_KEY_ID,
# ASC_ISSUER_ID and the key itself are set (below), else with the Apple account it's signed in to.
# docs/runbooks/testflight.md
#
#   npm run testflight              # build and upload
#   npm run testflight -- --no-upload  # build the .ipa only
set -euo pipefail
cd "$(dirname "$0")/.."

# Studio 372 Pty Ltd's team, from app.json; APPLE_TEAM_ID (the environment or .env.local) overrides it.
if [[ -z "${APPLE_TEAM_ID:-}" && -f .env.local ]]; then
  APPLE_TEAM_ID="$(sed -n 's/^APPLE_TEAM_ID=//p' .env.local | tr -d '"' | tail -1)"
fi
APPLE_TEAM_ID="${APPLE_TEAM_ID:-$(node -p "require('./app.json').expo.ios.appleTeamId ?? ''")}"
export APPLE_TEAM_ID
: "${APPLE_TEAM_ID:?Set ios.appleTeamId in app.json (developer.apple.com → Account → Membership details).}"
destination=upload
[[ "${1:-}" == "--no-upload" ]] && destination=export

# The App Store Connect API key (Admin role, for Apple's cloud-managed signing), so Xcode needn't be signed
# in. ASC_KEY_ID and ASC_ISSUER_ID aren't secret (.envrc sets them); the .p8 is: ASC_KEY_PATH names a file,
# or ASC_KEY_OP a 1Password reference, read now into a private temporary file that's gone when this ends.
auth=()
if [[ -n "${ASC_KEY_ID:-}" && -n "${ASC_ISSUER_ID:-}" ]]; then
  key="${ASC_KEY_PATH:-}"
  if [[ -z "$key" && -n "${ASC_KEY_OP:-}" ]]; then
    keydir="$(mktemp -d "${TMPDIR:-/tmp}/salonstaff-asc.XXXXXX")"
    trap 'rm -rf "$keydir"' EXIT
    key="$keydir/AuthKey_$ASC_KEY_ID.p8"
    (umask 077 && op read "$ASC_KEY_OP" >"$key") || {
      echo "Couldn't read the App Store Connect API key from 1Password ($ASC_KEY_OP): unlock it and try again." >&2
      exit 1
    }
  fi
  if [[ -z "$key" ]] || ! grep -q "BEGIN PRIVATE KEY" "$key"; then
    echo "ASC_KEY_ID is set but there's no .p8 key: set ASC_KEY_OP (1Password) or ASC_KEY_PATH." >&2
    exit 1
  fi
  auth=(-authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
  echo "Signing and uploading with App Store Connect API key $ASC_KEY_ID."
else
  echo "No App Store Connect API key (ASC_KEY_ID, ASC_ISSUER_ID): using the Apple account Xcode is signed in to."
fi

export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 # CocoaPods needs a UTF-8 locale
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
# App Store Connect refuses a build number it has seen, so use the time (UTC).
export IOS_BUILD_NUMBER="${IOS_BUILD_NUMBER:-$(date -u +%Y%m%d%H%M)}"

out=build/ios
archive="$out/SalonStaff.xcarchive"
rm -rf "$out" && mkdir -p "$out"

npx expo prebuild --platform ios --clean --no-install
# A build that offers Google but lacks its URL scheme crashes when Google is tapped.
if [[ -n "${EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID:-}" ]] && ! grep -q 'com.googleusercontent.apps' ios/SalonStaff/Info.plist; then
  echo "Info.plist has no URL scheme for Google's iOS client (app.config.js); stopping." >&2
  exit 1
fi
(cd ios && pod install)

echo "Building Salon Staff $(node -p "require('./app.json').expo.version") ($IOS_BUILD_NUMBER)"
xcodebuild archive \
  -workspace ios/SalonStaff.xcworkspace -scheme SalonStaff -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  -allowProvisioningUpdates ${auth[@]+"${auth[@]}"} \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic

# Never ship a bundle that talks to a local API.
bundle="$archive/Products/Applications/SalonStaff.app/main.jsbundle"
if grep -qaE 'localhost:8890|10\.0\.2\.2' "$bundle" || ! grep -qa 'api.salonstaff.com.au' "$bundle"; then
  echo "The app's bundle doesn't point at the production API; stopping." >&2
  exit 1
fi

cat >"$out/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$destination</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict>
</plist>
PLIST

xcodebuild -exportArchive -archivePath "$archive" -exportPath "$out/export" \
  -exportOptionsPlist "$out/ExportOptions.plist" -allowProvisioningUpdates ${auth[@]+"${auth[@]}"}

if [[ "$destination" == upload ]]; then
  echo "Uploaded build $IOS_BUILD_NUMBER. App Store Connect → TestFlight shows it once it's processed."
else
  echo "Built $out/export/SalonStaff.ipa (not uploaded)."
fi
