# Runbook: sign-in providers

Email codes need only Resend ([resend.md](resend.md)); SMS codes need Twilio ([twilio.md](twilio.md)).

## Google
1. Google Cloud console → APIs & Services → Credentials → **OAuth client ID** → Web application.
2. Authorised redirect URI: `https://salonstaff.com.au/api/v1/auth/callback/google`
   (locally: `http://localhost:5300/api/v1/auth/callback/google`).
3. Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (`cf workers secrets update … --worker salonstaff-api`; locally `apps/api/.dev.vars`).
4. The apps (2026-12-07, project `salon-staff-3ecd7`): an **iOS** client (bundle ID `au.com.salonstaff.app`)
   and **Android** clients for package `au.com.salonstaff.app`, one per SHA-1: each key Play signs with
   (a classic one for Android 16 and older, a hybrid one for 17 and newer) and the upload key
   (play-store.md §3). Their IDs go in `apps/mobile/.env.production.local`
   (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `_ANDROID_CLIENT_ID`, `_IOS_CLIENT_ID`). Android's ID tokens are
   issued for the web client; iOS's may carry the iOS client, so the API accepts `GOOGLE_IOS_CLIENT_ID`
   (a var in `apps/api/cloudflare.config.ts`, not a secret) as an audience too. A new iOS client ID needs a deploy and a
   new TestFlight build (the app's URL scheme is made from it).
5. Google Auth Platform → **Audience → Publish app**. While it's in Testing only listed test users can
   sign in, and on Android everyone else gets `DEVELOPER_ERROR`. The app asks only for name, email and
   photo (non-sensitive scopes), so publishing needs no review by Google.

## Apple
1. Apple Developer → Identifiers: an App ID (`au.com.salonstaff.app`) with Sign in with Apple, and a **Services ID**
   (e.g. `au.com.salonstaff.web`) with domain `salonstaff.com.au` and return URL
   `https://salonstaff.com.au/api/v1/auth/callback/apple`.
2. Keys → a key with Sign in with Apple → download the `.p8`.
3. Secrets: `APPLE_CLIENT_ID` (the Services ID), `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (the `.p8`
   contents). The API makes Apple's client-secret JWT from these itself.
4. Apple needs HTTPS and a verified domain, so it can't be tried on localhost.
5. **Hide My Email:** people who sign in with Apple can give us a `…@privaterelay.appleid.com` address,
   and Apple drops mail to it unless we're registered. Apple Developer → Certificates, Identifiers &
   Profiles → Services → **Sign in with Apple for Email Communication** → add the domain
   `salonstaff.com.au` and the sender `hello@salonstaff.com.au` (`EMAIL_FROM`). Apple checks SPF, which
   Resend's records already pass. Without it they get no email codes or notification emails.
