# D-14 Mobile releases are built on Matt's Mac

**Status:** Accepted (2026-11-27)

**Decision.** The app stays an Expo app for development (`expo start`, Expo Go), but release builds are made
and uploaded locally with Xcode, as for a Swift app: `expo prebuild` writes the native project, Xcode
archives, signs and uploads it to App Store Connect. No Expo account, EAS Build or EAS Submit.
`apps/mobile/scripts/testflight.sh` does it in one command (docs/runbooks/testflight.md).

**Why.** Builds, signing keys and uploads stay on Matt's machine and his Apple account, with no other
service or account in the chain.

**Consequences.**
- The native project (`ios/`) is generated and git-ignored: never edit it by hand; change `app.json`,
  `app.config.js` or a config plugin and build again.
- No over-the-air updates (EAS Update): every change, JS included, ships as a new build.
- Signing and upload can use an App Store Connect API key (Admin role, cloud-managed signing) instead of
  Xcode's signed-in account (2026-12-07). Its `.p8` stays in 1Password and the build reads it only while
  it runs; the two IDs are in `.envrc`.
- The build number is the UTC time, set at build time, so builds never repeat one.
- Android is the same (2026-12-03): `apps/mobile/scripts/play.sh` builds a signed app bundle with
  Gradle, uploaded by hand in Play Console (docs/runbooks/play-store.md). The upload key stays on Matt's
  Mac (`~/keys`) and its password in 1Password, read by the script at build time (2026-12-07: they were
  in plain text in `~/.gradle/gradle.properties`); Google holds the app signing key (Play App
  Signing). The version code is the UTC time too. `npm run play -- --upload` uploads and releases it on
  Internal testing through the Google Play Developer API (2026-12-07), as a service account allowed
  only to release to testing tracks; its JSON key stays in 1Password (`PLAY_KEY_OP` in `.envrc`) and is read at build time.
