# Salon Staff — the app (iOS / Android)

Expo SDK 58 + Expo Router app for Salon Staff. An account is one of two kinds (D-61), decided by how
it signs in:

- **Job seekers** sign in with a code to their mobile, set up a profile and verify themselves (the
  Verification centre: identity, right to work, qualifications). One without a verified mobile (after
  "Lost your number?") adds one first (`add-mobile`).
- **Salons** sign in with an email code, Google or Apple. A salon's account with no salon finds its
  salon and claims it, or adds it, or opens a team invite (`salon-setup/`, as the website's wizard,
  D-22). Then: its salons' jobs, applicants and messages, posting jobs and the salons' details
  (D-20, D-55). Billing stays on the website; the app shows no prices.

The tabs follow `user.kind`; there's no switching. Locally, sign in with "Demo salon owner" (owner1,
who owns two salons) on the salon sign-in screen.

It talks to the API's `/v1` (reference: http://localhost:8890/docs locally) with types generated
from its OpenAPI description, and shares constants and zod schemas with the website via `@salonstaff/shared`
(`packages/shared`, resolved through `tsconfig.json` paths + `metro.config.js`).

> This is a standalone npm project (not a root workspace member) with its own `node_modules`.

## Run it

Start the API first: `bun dev` from the repo root (the API is `cf dev` on :8890). Then:

```bash
cd apps/mobile
npm install
npx expo start --ios          # installs Expo Go on the simulator and opens the app
```

Signed out, the app opens on the welcome screen (D-24). Locally the job seeker's sign-in has **Demo job
seeker** and **New job seeker** buttons, and the salon's has **Demo salon owner** and **New salon
account** (the API's dev login, local only).
Email codes land in Mailpit (linked from the springboard, http://localhost:4100); SMS codes too.

### On your phone

With `bun dev` running, in another terminal at the repo root, either:

```bash
bun run ios:device
```

A development build installed on your iPhone, as in the other apps (`expo run:ios --device`),
with push notifications and Sign in with Apple. It's signed with Studio 372 Pty Ltd's Apple team
(`ios.appleTeamId` in `app.json`), so Xcode must be signed in to an Apple account on that team
(Xcode → Settings → Accounts). Plug the phone in (or pair it in Xcode) and unlock it. The first time, turn on Developer Mode on the
phone (Settings → Privacy & Security) and pick it from the list. Run it again whenever you want to
use the app: later builds only redo what changed.

After updating Expo or adding a native package (or when `pod install` fails), regenerate the native
projects first; `ios/` and `android/` aren't in git, they're made from `app.json` and the installed
packages. `app:prebuild` does both; `ios:prebuild` and `android:prebuild` do one. (Not `prebuild`:
Bun would run that before every `bun run build`.)

```bash
bun run app:prebuild
```

If it fails with `Provisioning Profile "iOS Team Provisioning Profile: *" does not support the Push
Notifications capability` (the first time, or with a new phone): the team's App ID and profile for
`au.com.salonstaff.app` aren't set up yet, and `expo run:ios` doesn't let Xcode make them when the
team is set in `app.json`. Open the project once in Xcode (`xed apps/mobile/ios`), select the
SalonStaff target → Signing & Capabilities, keep automatic signing with Studio 372 Pty Ltd, wait for
Xcode to fix the profile, then run `bun run ios:device` again.

```bash
bun run phone
```

Expo Go instead: scan the QR code with the Camera (install Expo Go from the App Store first). No
build, but no push notifications or Google sign-in.

Both open the local API and site to your Wi-Fi on :8891 and :8892 while they run, and point the
app at them; Ctrl-C closes them again. The phone must be on the same Wi-Fi as the Mac. Anyone on
that Wi-Fi can reach the local API meanwhile, dev login included, so use it on a network you
trust. The first time, macOS may ask whether `bun` can accept incoming connections: allow it.
Sign in with the demo job seeker, or an email code from Mailpit on the Mac (http://localhost:8036).

### API URL

`EXPO_PUBLIC_API_URL` is the API's origin (it serves `/v1/*`):

| Where you run the app | Value |
|---|---|
| iOS simulator | `http://localhost:8890` (default in development) |
| Android emulator | `http://10.0.2.2:8890` (default on Android in development) |
| Your phone | set for you by `bun run phone` (below) |
| Release build | `https://api.salonstaff.com.au` (default when not in development) |

**Android 17 and later** ask a development build for "nearby devices" on first launch: that's local
network access, which `10.0.2.2` needs. Allow it. If you said no, sign-in spins forever (the
requests are silently dropped); grant it again with
`adb shell pm grant au.com.salonstaff.app android.permission.ACCESS_LOCAL_NETWORK`. Release builds
don't ask: production is on the internet.

`EXPO_PUBLIC_SITE_URL` is the website, for share links and salon pages: `http://localhost:5300`
in development (`10.0.2.2` on Android), `https://salonstaff.com.au` in release builds.

`EXPO_PUBLIC_VERICHECK_CAPTURE_URL` is where Vericheck's capture API is, for the ID check's native
screens (`.env.example`). Unset, the app uses the address of the capture link the API returns, which
is right on the iOS simulator (`http://localhost:37402` locally) and in release builds. Set it in
`.env.local` on the Android emulator (`http://10.0.2.2:37402`) and on your phone
(`http://<this Mac's network address>:37404`: Vericheck's `bun dev` prints it as "App capture (React
Native SDK, development)"). `bun run phone` / `ios:device` don't set it for you.

`EXPO_PUBLIC_*` values are inlined at bundle time: restart `expo start` (with `-c`) after changing it.

### How it talks to the API

- Types come from the API's OpenAPI description: `bun run api:types` at the repo root writes
  `src/lib/api/schema.d.ts`. Run it after any API change, then `npx tsc --noEmit` here.
- Sign-in is Better Auth at `/v1/auth/*` (email code, SMS code, Google/Apple ID tokens). The
  session token comes back in the `set-auth-token` header and is sent as `Authorization: Bearer`;
  it's kept in SecureStore. Cookies are never sent.
- Google and Apple appear only when the build can use them (Apple on iOS; Google needs
  `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` and a development build). The API needs the matching client IDs.

### Native modules

`expo-secure-store`, `expo-document-picker`, `expo-file-system` and `expo-web-browser` are in
Expo Go. A development build (`npm run ios` / `npm run android` here, or `bun run ios:device` at the
root for your phone) is needed for Google sign-in and for the ID check: its screens are Vericheck's
(`@vericheck/react-native`) on **expo-camera**, a native module, so rebuild after pulling it in.
Push notifications also need one: Expo Go can't receive this app's pushes
([docs/runbooks/push-notifications.md](../../docs/runbooks/push-notifications.md)).

### The ID check (Vericheck)

`@vericheck/react-native` is a file dependency on `~/www/vericheck/sdks/react-native`, which ships
TypeScript source. `metro.config.js` watches that folder and resolves its imports (`react`,
`react-native`, `expo-camera`…) from this app's `node_modules`, never Vericheck's: two copies of
React break hooks. The camera message is in `app.json`, the same text for `expo-camera` and
`expo-image-picker` (iOS has one per app).

Verification → **Verify my identity** starts a check (`POST /v1/me/checks/identity`) and shows
Vericheck's screens full screen with its `captureToken`, kept only for that attempt. When they're
done the app re-reads `GET /v1/me/checks` (every 2 seconds, up to 5 times) and shows the server's
answer, never the screens' own. Locally without a Vericheck key the API returns the mock page, opened
in the browser as before. Development builds first ask how a test check should end (approved,
rejected, or one retry), which the API's test key honours. Contract: docs/identity-check.md; setup:
docs/runbooks/vericheck.md. A real try needs a phone: the simulator has no usable camera.

## Checks

```bash
npx tsc --noEmit   # typecheck
npx expo lint      # eslint (eslint-config-expo, incl. React Compiler rules)
npx expo export --platform ios --output-dir /tmp/salonstaff-export   # bundle smoke test
```

## Build & release

Releases are built on your Mac, not on EAS. To put the iOS app on TestFlight, follow
[docs/runbooks/testflight.md](../../docs/runbooks/testflight.md); for Google Play,
[docs/runbooks/play-store.md](../../docs/runbooks/play-store.md):

```bash
bun run testflight      # iOS, with Xcode, uploaded to App Store Connect
bun run play --upload   # Android, with Gradle, released on Internal testing (--apk for an installable APK)
```

Release from `main`, and deploy the API first (`bun run deploy` at the root) when the build needs new
API changes: release builds only talk to production. The whole release, in order, is in the root
[README](../../README.md#releasing-from-main).

Bundle identifier / package: `au.com.salonstaff.app`. Deep-link scheme: `salonstaff`.

## Layout

```
src/
  app/                    Expo Router routes
    _layout.tsx           theme, AuthProvider, Stack.Protected guards
    +native-intent.tsx    handles salonstaff://verify-complete
    (auth)/               welcome (video, slides) → who (looking for work or hiring) →
                          sign-in (job seekers: mobile; lost-number) or for-salons (salons: email
                          code, Google, Apple) → verify-code (6 digits)
    (app)/                signed-in stack (sends each account to its first step, pushes, badges in _layout)
      setup/              setting up a new job seeker, one question per screen (D-24)
      add-mobile.tsx      a job seeker without a verified mobile adds one first (D-61)
      salon-setup/        a salon's account adds a salon: name, find, claim or add, pictures; invite
      account-details.tsx a salon account's name and contact phone
      (tabs)/             native tab bar, each tab a group with its own stack for the title bar:
                          job seeker: (jobs) · (saved) · (applications) · (inbox) · (profile);
                          salon account: (hiring) · (applicants) · (messages) · (salon), the
                          other kind's tabs `hidden`
      hire/               a salon account's screens: job/[salonId]/[id], application/[salonId]/[id],
                          candidate/[salonId]/[userId], conversation/[salonId]/[userId]
      jobs/[id].tsx       job detail by path (save, apply, the API's `blocker` as the next step)
      apply/[id].tsx      apply modal with optional cover note
      edit-profile.tsx    SeekerProfileInput form (validated with seekerProfileSchema)
      profile/            the website's account sections: photo, skills, availability, portfolio,
                          experience, endorsements, sharing, contact, security
      inbox/[id].tsx      one message or number view (the list is the Inbox tab)
      applications/[id]   an application and the conversation with the salon (D-17)
      settings.tsx        notifications, appearance, version, developer details
      verification.tsx    Verification centre (ID, right to work, a certificate per qualification)
  components/             small presentational components
  hooks/                  theme, debounce, useRequest
  lib/api.ts              typed client (openapi-fetch) + Better Auth sign-in; ApiProblem errors
  lib/api/schema.d.ts     generated by `bun run api:types`, never edited by hand
  lib/auth.tsx            token in SecureStore, user: Me, refresh(), signOut(); 401 → signed out
  lib/salons.tsx          a salon account's salons and their unread count
  lib/salon-setup.tsx     what the salon setup's steps share (what was searched, found, claimed)
  lib/biometric-lock.tsx  Face ID / Touch ID / fingerprint to open the app (D-21), the lock screen
  lib/config.ts           API URL, picture URLs
```
