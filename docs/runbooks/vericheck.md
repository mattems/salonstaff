# Runbook: Vericheck (ID checks)

ID checks for job seekers go through Vericheck (D-25). The endpoints the website and app use are
in [identity-check.md](../identity-check.md).

## Locally
1. Run Vericheck (`bun dev` in `~/www/vericheck`): API on http://localhost:37402, admin on
   http://localhost:37401.
2. In Vericheck's admin, under Customers, make an app for Salon Staff (or use one you have).
   Note its ID (`svc_…`).
3. On that app: make a **test** key (`vck_test_…`, shown once), and add a **test** webhook endpoint
   `http://localhost:8890/v1/webhooks/vericheck` with the events `session.approved`,
   `session.rejected`, `session.expired` and `person.forgotten`. Its secret (`whsec_…`) is shown
   once.
4. Put them in `apps/api/.dev.vars` yourself (never commit it):
   ```
   VERICHECK_KEY=vck_test_…
   VERICHECK_URL=http://localhost:37402
   VERICHECK_APP=svc_…
   VERICHECK_WEBHOOK_SECRET=whsec_…
   ```
   `bun dev` picks them up when the API restarts. Without `VERICHECK_KEY` the mock page stands in.
5. With a test key, `POST /v1/me/checks/identity` takes `testOutcome`: `approved` (default),
   `rejected`, or `retry` (one more attempt, then approved), and no real checks run; or `real`,
   which runs Vericheck's real checks on the photos and takes their result (still a test session,
   so the same key, webhook and forgetting work). The app's development builds ask which before
   each check. Locally there's no limit on how many checks a day (deployed: 3).

## The app (native screens)
The app shows Vericheck's own screens (`@vericheck/react-native`, on expo-camera), so it needs a
development build, not Expo Go: `npx expo run:ios` in `apps/mobile`, or `bun run ios:device` at the
root for a real iPhone. Rebuild after the camera plugin (`app.json`) or the SDK's native needs change.
A real try needs a phone: the simulator has no usable camera.
- **Where the capture API is:** the app uses the origin of the API's capture link
  (`http://localhost:37402`), which the iOS simulator reaches. On the Android emulator set
  `EXPO_PUBLIC_VERICHECK_CAPTURE_URL=http://10.0.2.2:37402`, and on a phone
  `http://<this Mac's network address>:37404` (Vericheck's `bun dev` prints it as "App capture
  (React Native SDK, development)"), in `apps/mobile/.env.local`. Phone and Mac on the same Wi-Fi.
- **Plain HTTP:** the development build allows local networking (`NSAllowsLocalNetworking`, Expo's
  default), so the phone can reach the Mac's address.
- **What to see:** Verification → Verify my identity → the notice and consent → a passport, or a
  licence front and back → the selfie → back on Verification, showing the server's result. In
  Vericheck's admin (Sessions) the receipt says `capture: "app"` and `attested: false`.
- **Not in the SDK yet:** the circle selfie (head turns instead), attestation, the passport chip.

## Deployed
Not hosted yet (Vericheck is local only). When it is:
1. A **live** key (`vck_live_…`) and a live webhook endpoint
   `https://api.salonstaff.com.au/v1/webhooks/vericheck`.
2. `cf workers secrets update VERICHECK_KEY --worker salonstaff-api` and the same for
   `VERICHECK_WEBHOOK_SECRET`; `VERICHECK_URL` and `VERICHECK_APP` as vars in
   `apps/api/cloudflare.config.ts` (`productionVars`). A test key deployed is refused.

## When something's wrong
- Starting a check answers 502: Vericheck didn't answer. The log has `vericheck_failed`.
- Webhooks answer 400: the secret doesn't match the endpoint's, or the receipt wasn't issued to
  `VERICHECK_APP`. Vericheck's admin shows each delivery and its answer, and can retry one.
- Deleting an account answers 502: Vericheck couldn't forget the person, so nothing was deleted.
  Try again once Vericheck is up.
