# Runbook: the Android app on Google Play

As for iOS (D-14), everything builds on your Mac, with Android Studio's Java and SDK: no Expo account
and no EAS. `apps/mobile/scripts/play.sh` makes the native project (`expo prebuild`), builds a signed app
bundle with Gradle, and checks it talks to the production API. You upload it in Play Console yourself.
No key, password or Firebase file goes in chat or git.

## Before the first build
- **A Google Play developer account** for Studio 372 Pty Ltd (play.google.com/console, one-off US$25).
  As an organisation it needs a D-U-N-S number; Google verifies it before you can publish.
- **Android Studio**, with an SDK installed (it does that on first launch). The script uses its Java
  and `~/Library/Android/sdk`; set `JAVA_HOME` or `ANDROID_HOME` to use others.
- The mobile app's packages (`npm install` in `apps/mobile`).
- **The production API is live** at `https://api.salonstaff.com.au` ([first-deploy.md](first-deploy.md)).

## 1. The upload key (once)
Google Play signs the app for phones with its own key (Play App Signing). You sign each upload with an
**upload key**, which you keep. It proves a bundle came from you; if it's lost or leaks, Play Console
resets it (it takes a few days) and installed apps aren't affected.

1. In 1Password, make an item **Salon Staff Upload Key (Google)** with a **password** field (let 1Password
   generate it).
2. Make the key outside the repo, giving it that password when it asks for the keystore password (it
   doesn't ask for a separate key password: the key has the same one):
   ```bash
   mkdir -p ~/keys && keytool -genkeypair -v -keystore ~/keys/salonstaff-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
3. Attach `~/keys/salonstaff-upload.jks` to the 1Password item too, as the backup.

`bun run play` reads the password with the 1Password CLI (`op`, which asks for Touch ID) and hands
it to Gradle for that build only; nothing goes in `~/.gradle/gradle.properties`.
`plugins/android-release-signing.js` signs release builds with it. Without the key file `bun run play`
stops, and `bun run play --apk` signs with the debug key. Another file or item:
`SALONSTAFF_UPLOAD_STORE_FILE` and `SALONSTAFF_UPLOAD_KEY_ITEM`.

## 2. Push notifications: Firebase (once)
Android pushes go through Firebase Cloud Messaging (D-15). The app needs Firebase's config file and
the API needs a service account key.
1. console.firebase.google.com → **Add project** "Salon Staff" (Analytics off).
2. Project settings → **Add app** → Android, package `au.com.salonstaff.app`. Download
   `google-services.json` into `apps/mobile/` (git ignores it). Builds without it work, but don't offer
   notifications.
3. Project settings → **Service accounts** → **Generate new private key**. From the JSON it downloads:
   ```bash
   cd apps/api
   bunx cf workers secrets update FCM_PROJECT_ID --worker salonstaff-api     # project_id
   bunx cf workers secrets update FCM_CLIENT_EMAIL --worker salonstaff-api   # client_email
   bunx cf workers secrets update FCM_PRIVATE_KEY --worker salonstaff-api    # private_key, as it is in the JSON
   ```
   Then delete the downloaded JSON. Without the three, Android phones still register but get no pushes;
   email still goes.

## 3. Sign-in on Android
- **Email and SMS codes** work as on iOS once production has Resend and Twilio.
- **Apple** isn't offered on Android.
- **Google** shows once the build has its client IDs. In Google Cloud (the project with the API's
  `GOOGLE_CLIENT_ID`) make an **Android** OAuth client, package `au.com.salonstaff.app`, for each key
  Play signs with. Play signs our app with a classic key for Android 16 and older, and hybrid keys for
  Android 17 and newer; Play Console's App signing page shows the newer one, so read both from an
  installed copy (below). Add one more client for the upload key's SHA-1 to try `--apk` builds
  (`keytool -list -v -keystore ~/keys/salonstaff-upload.jks`). Then
  in `apps/mobile/.env.production.local`:
  ```
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<the API's GOOGLE_CLIENT_ID>
  EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<android client id>
  ```

## 4. The app in Play Console (once)
1. **Create app**: "Salon Staff", app, free, English (Australia).
2. Work through **Dashboard → Set up your app**: privacy policy (`https://salonstaff.com.au/privacy`), app
   access (the review account, as for Apple: [testflight.md](testflight.md#app-reviews-sign-in-d-28)),
   ads (none), content rating, target audience (16 and over, as the terms say), data safety (as Apple's privacy label: name, email,
   phone, photos, approximate location, ID check, messages (with salons, and to us from Contact
   us, D-66); all linked to the account, none sold, deletable in the app), government app (no),
   financial features (none).
3. **Store listing**: short and full description, icon (512×512), feature graphic (1024×500), phone
   screenshots.

## 5. Build and upload
```bash
cd apps/mobile
bun run play
```
It takes 5–15 minutes and writes `build/android/SalonStaff-<version>-<code>.aab`. The version code is the
time in UTC (`yyDDDHHMM`), so every build is new; change `version` in `app.json` for a new release number.
`bun run play --upload` also releases it on Internal testing (§6), with no Play Console.

Play Console → **Test and release → Testing → Internal testing → Create new release**: upload the
`.aab` (the first upload turns on Play App Signing), add testers by email, and share the opt-in link.
Internal testing needs no review. Then:
- **Closed testing first.** A personal developer account must run a closed test with 12 or more testers
  for 14 days before it can publish; an organisation account doesn't, but a short closed test is
  worth it anyway.
- **Production**: promote the tested release; Google reviews it, usually within a few days.

### To try a release build on a phone or emulator
```bash
bun run play --apk
adb install -r build/android/SalonStaff-*.apk
```

### The SHA-1s a phone sees
With the Play build installed on a phone plugged in (USB debugging on):
```bash
adb pull "$(adb shell pm path au.com.salonstaff.app | grep base.apk | sed 's/package://')" base.apk
"$(ls -d ~/Library/Android/sdk/build-tools/* | sort -V | tail -1)/apksigner" verify --print-certs base.apk | grep SHA-1
```
"V3.0 Signer" is what Android 16 and older use; "V3.2 Hybrid Classical Signer" is Android 17 and newer.
Ours (2026-12-07): `3D:10:01:C1:46:3D:7B:A4:34:BD:A9:A1:BA:0D:23:0E:45:48:8D:65` (V3.0) and
`4A:68:B8:16:3F:8D:F3:E1:9E:BF:E3:4B:0F:80:D1:56:CA:F2:C7:0C` (V3.2).

## 6. Upload from the build (once, optional)
`bun run play --upload` builds the bundle, uploads it with the Google Play Developer API and releases
it on Internal testing, named "<version> (<version code>)". It signs in as a service account that can
only release to testing tracks; its key stays in 1Password and the build reads it while it runs.
1. Google Cloud (project `salon-staff-3ecd7`) → APIs & Services → Library → **Google Play Android
   Developer API** → Enable.
2. IAM & Admin → Service accounts → **Create service account** `play-upload` (no roles). Open it →
   Keys → Add key → **JSON**.
3. Put the JSON file in 1Password (vault Salon Staff) and delete the downloaded copy. Its secret
   reference (`op://…/….json`, from the file's menu → Copy Secret Reference) is `PLAY_KEY_OP` in `.envrc`;
   run `direnv allow` after changing it.
4. Play Console → Users and permissions → **Invite new users**: the service account's email
   (`play-upload@salon-staff-3ecd7.iam.gserviceaccount.com`). App permissions → Salon Staff →
   **Release apps to testing tracks** only. No account permissions.

Until the app is published, Google may take only draft releases from the API: then the script leaves
it as a draft on Internal testing and says so, and you roll it out in Play Console (Internal testing →
Edit release → Review and roll out).

## If it fails
- **"No upload key at ~/keys/salonstaff-upload.jks":** step 1.
- **"Couldn't read "password" from 1Password item":** the item's name or field label differs from step 1, or the
  1Password app's CLI integration is off (Settings → Developer → Integrate with 1Password CLI).
- **"The app's bundle doesn't point at the production API":** something sets `EXPO_PUBLIC_API_URL` over
  the script's value.
- **Play Console: "signed with the wrong key":** the bundle was signed with another upload key (or the
  debug key). Check the key file and the 1Password item (step 1).
- **"Version code has already been used":** two builds in the same minute; build again.
- **`--upload`: "Google refused the service account":** the file `PLAY_KEY_OP` points at isn't the
  service account's current JSON key (§6, steps 2–3).
- **`--upload`: "Google Play said 401/403":** the API isn't enabled, or the service account isn't
  invited in Play Console with "Release apps to testing tracks" for Salon Staff (§6). Permissions can
  take a few minutes to apply.
- **Google sign-in says `DEVELOPER_ERROR`:** the Android OAuth client's SHA-1 isn't the key the
  installed build was signed with (step 3: on Android 16 and older that's the V3.0 signer, not the
  key Play Console shows), or the consent screen is still in Testing and the account
  isn't a test user (set-up-sign-in.md, Google step 5).
