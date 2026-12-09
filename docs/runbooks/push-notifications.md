# Runbook: push notifications (APNs and Firebase)

The API sends pushes to Apple, and for Android phones to Firebase Cloud Messaging, itself (D-15). It
needs an APNs key and a Firebase service account; Matt sets them, nothing goes in chat or git.
**Android:** setting up Firebase is step 2 of [play-store.md](play-store.md); the rest of this page is iOS.

## 1. The key (once)
1. developer.apple.com → Certificates, Identifiers & Profiles → **Keys** → **+**. Name it "Salon Staff push",
   tick **Apple Push Notifications service (APNs)** → **Configure**: environment **Production**, key
   restriction **Topic Specific**, topic `au.com.salonstaff.app`. (Studio 372's team is at Apple's limit
   of team-scoped APNs keys, and Topic Specific is only offered for one environment.) TestFlight and App
   Store builds use production; for real pushes to a development build, add a **related key** for
   Sandbox (the key → APNs → Edit → Create Related Key) and use it in `.dev.vars` only. Keep it separate
   from the Sign in with Apple key, so each can be rotated alone.
2. Download the `.p8` (only once) and note the **Key ID**.
3. The App ID `au.com.salonstaff.app` needs the **Push Notifications** capability. Xcode's automatic signing
   adds it on the next build (the app's entitlements ask for it).

## 2. Secrets
```bash
cd apps/api
printf %s <key ID> | bunx cf workers secrets update APNS_KEY_ID --worker salonstaff-api --type secret_text
bunx cf workers secrets update APNS_PRIVATE_KEY --worker salonstaff-api --type secret_text < AuthKey_<key ID>.p8
```
Send the `.p8` in from the file (or `op read … |`), not pasted at the prompt. Production sent no pushes
until these were set again this way (2026-12-07), and nothing said so; the API now logs
`"skipped":"cannot_send"` when it has no key to send with.
It also uses `APPLE_TEAM_ID` (a Sign in with Apple secret, [set-up-sign-in.md](set-up-sign-in.md)) and
`APPLE_BUNDLE_ID` (already in `cloudflare.config.ts`). Without all four, production sends no pushes; email still goes.

## Locally
Without a key, pushes land in Mailpit as `push+<userId>@local.test`. To get real ones on the simulator (or a
phone running a development build), put the four values in `apps/api/.dev.vars`: development builds use
Apple's sandbox, and the app tells the API which. Without them the app knows pushes won't arrive and
checks its Inbox badge every 15 seconds instead.

To see how the app opens a push, without the API:
```bash
cat > /tmp/push.apns <<'EOF'
{ "aps": { "alert": { "title": "Test salon", "body": "Hello" } }, "body": { "url": "http://localhost:5300/inbox" } }
EOF
xcrun simctl push booted au.com.salonstaff.app /tmp/push.apns
```
Expo Go can't receive this app's pushes: use a development build (`npx expo run:ios`).

## If pushes don't arrive
- Every push logs one `push` line (Workers logs) listing the person's phones and what became of each:
  `sent` (Apple or Google took it), `failed` (`notification_failed` has the reason) or `forgotten`
  (the token was refused: `apns_token_refused`). No phones: the app hasn't registered this account.
  A push that didn't go says why in `skipped`: `cannot_send` (the API has no APNs or FCM key),
  `turned_off` (their setting for that topic) or `no_account`.
  `sent` and still nothing on the phone: check its notification settings and Focus.
- Android: `SENDER_ID_MISMATCH` means `google-services.json` and the `FCM_*` secrets are from different
  Firebase projects; `PERMISSION_DENIED`, a wrong service account. No row in `push_devices` from an
  Android phone: the build had no `google-services.json`.
- `BadDeviceToken` for every push: a sandbox token sent to production or the other way round. TestFlight
  and App Store builds are production; builds from `expo run:ios` are sandbox. The app decides with
  `usesApnsSandbox` (`apps/mobile/src/lib/push-notifications.ts`): a store build has no provisioning
  profile to read, so on a phone that counts as production. Apple's refusal is logged as
  `apns_token_refused` (with the host and reason): the API forgets a token Apple refuses, and the phone
  registers again next time the app opens.
- `InvalidProviderToken`: wrong key ID, team ID or `.p8`.
