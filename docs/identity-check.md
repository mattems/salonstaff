# The ID check: what the website and app call

The ID check is done one of two ways, as `features.idCheckMethod` on `GET /v1/me` says (staff pick
it in Settings, beside the switch that turns it on, D-29).

## By photos (`manual`, D-80)

```
app ── POST /v1/me/checks/identity/photos (multipart: front, selfie) ──► API ──► private bucket
admin ── GET /admin/v1/checks?status=pending … /document, /selfie, /decision ──► API
app ── GET /v1/me/checks ──► API      (identity: pending → verified or failed, with `message`)
```

- `front`: the front of a driver licence, passport or photo card. `selfie`: a selfie holding the
  same ID. JPG, PNG or WebP, 8MB at most each (not HEIC: staff's browser can't show it).
- `201` with the same body as `GET /v1/me/checks`; `identity` is `pending` until staff decide.
- `409`: no profile yet, already verified, or one already waiting. `415`: not a JPG, PNG or WebP.
  `429`: more than 3 in 24 hours (deployed only). `503`: deployed, while the ID check is off or
  done by Vericheck.
- Staff decide it in the admin's Checks. A failed one's `message` on `GET /v1/me/checks` is the
  reason they gave; the person is also emailed and pushed. Both photos are deleted on the decision,
  or after 30 days undecided (the check fails).

## By Vericheck (`vericheck`, D-25)

Job seekers verify their ID with Vericheck (D-25). The API holds the Vericheck key; the website
and app only ever see a session's capture link or token. The capture screens themselves are
Vericheck's: the hosted page for the website, `@vericheck/react-native` for the app (the
Verification screen, `apps/mobile/src/app/(app)/verification.tsx`; see apps/mobile/README.md).

```
app ── POST /v1/me/checks/identity ──► API ── sessions.create ──► Vericheck
app ◄─ { url, sessionId, captureToken } ─ API
app ── <VericheckCapture token={captureToken} onFinish=…/> ──► Vericheck
API ◄─ POST /v1/webhooks/vericheck (session.approved / rejected / expired) ─ Vericheck
app ── GET /v1/me/checks ──► API      (the result: the app is never trusted with it)
```

## 1. Start a check: `POST /v1/me/checks/identity`

Signed in as a job seeker (cookie, or `Authorization: Bearer <session token>` from the app).

Request (JSON, all optional):

| Field | |
|---|---|
| `returnUrl` | Where Vericheck's hosted page sends them afterwards. The app passes `salonstaff://verify-complete`; the website defaults to `/account/verify`. Only the website or the app's scheme. |
| `testOutcome` | Locally with a test key only: `approved` (default), `rejected`, `retry` (one more attempt, then approved), or `real`: Vericheck's real checks run on the photos and the result is theirs (still a test session). |

`200`:

```json
{
  "url": "http://localhost:37402/capture/cap_…",
  "sessionId": "ses_…",
  "captureToken": "cap_…"
}
```

- **App:** pass `captureToken` to `<VericheckCapture>`, with `baseUrl` the origin of `url` (or
  `EXPO_PUBLIC_VERICHECK_CAPTURE_URL`, locally on a phone or the Android emulator). It's shown once:
  keep it in memory for this attempt, never store or log it. To try again, start a new check.
- **Website:** send the person to `url`.
- Locally without a Vericheck key, `url` is the mock page and `sessionId` and `captureToken` are
  `null`.

Errors (problem details with `code` and `hint`):

| Status | `code` | When |
|---|---|---|
| 400 | `validation_failed` | A `returnUrl` elsewhere, or `testOutcome` without a test key |
| 401 / 403 | | Not signed in, or not a job seeker |
| 409 | `conflict` | No profile yet (save it first: the name is compared), or already verified |
| 429 | `rate_limited` | More than 3 started in 24 hours (deployed only: locally there's no limit) |
| 502 | `upstream_unavailable` | Vericheck didn't answer: try again |
| 503 | `not_configured` | No Vericheck here (or a test key deployed) |

## 2. When the capture ends

`onFinish` gets `approved`, `rejected`, `cancelled`, or `finished` (the link was already used).
Don't show it as the result: re-read `GET /v1/me/checks` (the webhook may take a moment: the app
reads it every 2 seconds, up to 5 times, until `identity` isn't `pending`). `cancelled` just closes
the screens; the check stays `pending` until Vericheck expires the session, so the app offers to
start again.

`verification.identity` there is:

| Value | Means |
|---|---|
| `pending` | Started, no result yet (also while a `retry` asks for another attempt) |
| `verified` | Passed. `verification.references.identity` is the `SSV-…` ID; `nameMatched` says whether the ID's name matched the profile |
| `failed` | Rejected, or the session expired unused. They can start again |
| `expired` | They passed, then changed their name (D-16): verify again |
| `not_started` | Never started |

## 3. The webhook (Vericheck → API): `POST /v1/webhooks/vericheck`

Not for the app. Standard Webhooks signatures (`webhook-id`, `webhook-timestamp`,
`webhook-signature`) with `VERICHECK_WEBHOOK_SECRET`. A repeated `webhook-id` changes nothing.
`204` when handled; `400` when the signature or the receipt isn't good.

| Event | Does |
|---|---|
| `session.approved` | Checks the receipt (Vericheck's keys, issued to `VERICHECK_APP`, same session and user), compares the name with the profile, passes the check, keeps the receipt and `person_id` |
| `session.rejected`, `session.expired` | Fails the check |
| `person.forgotten` | Drops the `person_id` (the check stays passed) |

## 4. Closing the account

`DELETE /v1/me` (and staff deleting a person or resetting their checks) first asks Vericheck to
forget each remembered person. If Vericheck can't be reached it answers `502` and nothing is
deleted.
