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
**upload key**, which you keep. Make it outside the repo:
```bash
mkdir -p ~/keys
keytool -genkeypair -v -keystore ~/keys/salonstaff-upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000
```
Then add these four lines to **your own** `~/.gradle/gradle.properties` (not the project's), with the
passwords you chose:
```
SALONSTAFF_UPLOAD_STORE_FILE=/Users/<you>/keys/salonstaff-upload.jks
SALONSTAFF_UPLOAD_STORE_PASSWORD=<store password>
SALONSTAFF_UPLOAD_KEY_ALIAS=upload
SALONSTAFF_UPLOAD_KEY_PASSWORD=<key password>
```
`plugins/android-release-signing.js` signs release builds with it. Without these lines `npm run play`
stops, and `npm run play -- --apk` signs with the debug key. Keep a copy of the `.jks` and the passwords
in your password manager: if they're lost, Play Console can reset the upload key, but it takes days.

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
   bunx wrangler secret put FCM_PROJECT_ID --env production     # project_id
   bunx wrangler secret put FCM_CLIENT_EMAIL --env production   # client_email
   bunx wrangler secret put FCM_PRIVATE_KEY --env production    # private_key, as it is in the JSON
   ```
   Then delete the downloaded JSON. Without the three, Android phones still register but get no pushes;
   email still goes.

## 3. Sign-in on Android
- **Email and SMS codes** work as on iOS once production has Resend and Twilio.
- **Apple** isn't offered on Android.
- **Google** shows once the build has its client IDs. In Google Cloud (the project with the API's
  `GOOGLE_CLIENT_ID`) make an **Android** OAuth client: package `au.com.salonstaff.app` and the SHA-1 of
  the **app signing key** (Play Console → Test and release → App integrity), plus another for the upload
  key's SHA-1 to try `--apk` builds (`keytool -list -v -keystore ~/keys/salonstaff-upload.jks`). Then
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
   phone, photos, approximate location, ID check, messages; all linked to the account, none sold,
   deletable in the app), government app (no), financial features (none).
3. **Store listing**: short and full description, icon (512×512), feature graphic (1024×500), phone
   screenshots.

## 5. Build and upload
```bash
cd apps/mobile
npm run play
```
It takes 5–15 minutes and writes `build/android/SalonStaff-<version>-<code>.aab`. The version code is the
time in UTC (`yyDDDHHMM`), so every build is new; change `version` in `app.json` for a new release number.

Play Console → **Test and release → Testing → Internal testing → Create new release**: upload the
`.aab` (the first upload turns on Play App Signing), add testers by email, and share the opt-in link.
Internal testing needs no review. Then:
- **Closed testing first.** A personal developer account must run a closed test with 12 or more testers
  for 14 days before it can publish; an organisation account doesn't, but a short closed test is
  worth it anyway.
- **Production**: promote the tested release; Google reviews it, usually within a few days.

### To try a release build on a phone or emulator
```bash
npm run play -- --apk
adb install -r build/android/SalonStaff-*.apk
```

## If it fails
- **"No upload key in ~/.gradle/gradle.properties":** step 1.
- **"The app's bundle doesn't point at the production API":** something sets `EXPO_PUBLIC_API_URL` over
  the script's value.
- **Play Console: "signed with the wrong key":** the bundle was signed with another upload key (or the
  debug key). Check the four lines in `~/.gradle/gradle.properties`.
- **"Version code has already been used":** two builds in the same minute; build again.
- **Google sign-in says `DEVELOPER_ERROR`:** the Android OAuth client's SHA-1 isn't the key the
  installed build was signed with (step 3).
