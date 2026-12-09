# Runbook: SMS codes and calls (Twilio)

Codes are sent and checked by **Twilio Verify** (D-23): sign-in and mobile-change codes by SMS, and
salon claim codes by SMS to a listing's mobile or a voice call to its landline. Twilio makes the
code, sends it (in its own words: "Your Salon Staff verification code is: 123456") and checks it.

## Set up (once, in Twilio)

1. In the company's Twilio account, make a **subaccount** called "Salon Staff" (Account → Subaccounts),
   so its usage and bills are separate. Use the subaccount's **Account SID** and **Auth Token**.
2. **Verify → Services → Create**: friendly name **Salon Staff** (it's in every message), code length
   **6**, channels **SMS** and **Voice** on. Note the service's SID (`VA…`).
3. **Verify → Geo permissions** (or the service's settings): allow **Australia** and **New Zealand** for SMS
   (accounts can have a NZ mobile, D-08), and **Australia** for Voice.
   Turn on **Fraud Guard** for SMS.
4. Nothing else: Verify sends from Twilio's own numbers, so no number or sender ID is needed for codes.

## Try it locally

1. In `apps/api/.dev.vars` (Matt sets these; they're secrets):
   ```
   TWILIO_ACCOUNT_SID=AC…
   TWILIO_AUTH_TOKEN=…
   TWILIO_VERIFY_SERVICE_SID=VA…
   TWILIO_LOCAL_ALLOW=+614xxxxxxxx,+613xxxxxxxx
   ```
   `TWILIO_LOCAL_ALLOW` is your own mobile (and a landline you can answer, for calls). **Locally,
   no other number ever gets a real text or call**: the imported directory is real salons. Sign-in
   with any other number is refused while Verify is set; claims on other listings fall back to our
   own codes in Mailpit (http://localhost:8036).

   To try claims on real listings (or sign-ups with made-up numbers) on your phone, set
   `TWILIO_LOCAL_REDIRECT=+614xxxxxxxx` as well: **every** real text, call and Verify code then
   goes to that one number instead, whoever it was for. Texts start with "[Local test, for +61…]"
   and calls say who they were for. Calls to a landline still only happen 8am to 8pm in the
   salon's time.
2. Restart `bun dev` so the API reads them.
3. **Sign-in:** the website's sign-in → Mobile → your number. The code comes by SMS from Twilio.
4. **Claim by SMS:** in the admin portal, open an unclaimed listing (Salons) and set its phone to your
   mobile. Then Add a salon → find that listing → "This is mine" → "Text a code to the salon's mobile".
5. **Claim by call:** "Call the salon's phone with a code", on a listing with your mobile or a
   landline you can answer (02/03/07/08), between 8am and 8pm in the listing's state. Verify rings
   and reads out the code.

## Deployed

Production has its own subaccount, **Salon Staff Production**, with its own Verify service, so a
local key can't send production texts. Its Account SID, Auth Token and service SID are in 1Password.

**Australian sender ID.** Since 1 July 2026 every alphanumeric sender ID in Australia must be on ACMA's
register. Without one, Verify sends codes from Twilio's shared `TWVerify` in a brandless template ("Your
OTP code is…"), which needs a business Primary Customer Profile in the Trust Hub. Ours, `SalonStaff`, is
registered through the subaccount (Phone Numbers → Alphanumeric sender IDs → Australia registration form),
for Studio 372 Pty Ltd with its registered office address from the ASIC extract. A sender ID works only in
the account it was registered in: to use it elsewhere, email senderid@twilio.com with the sender ID, that
Account SID and the other Account SIDs. Once approved, select it in the Verify service's settings.


Secrets on the API Worker (`cf workers secrets update … --worker salonstaff-api`): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
`TWILIO_VERIFY_SERVICE_SID`. `TWILIO_LOCAL_ALLOW` and `TWILIO_LOCAL_REDIRECT` are ignored outside local. `TWILIO_FROM` (a number or
an alphanumeric sender ID) is only for texts that aren't codes: notices to accounts with no email, and
the note to an old number after a mobile change.

## Line-type lookup (D-41)

Before a code goes to a mobile that isn't on an account yet (signing up, adding or changing a
mobile), the API asks **Twilio Lookup** for its line type and refuses landlines and VoIP or online
numbers (`lineTypeAllowed` in `rules.ts`). It uses the same `TWILIO_ACCOUNT_SID` and
`TWILIO_AUTH_TOKEN`; nothing to turn on in Twilio. Each lookup costs a little (Line Type
Intelligence), so numbers already on an account aren't looked up. If the lookup fails, the code
goes anyway. Locally, only numbers in `TWILIO_LOCAL_ALLOW` are looked up. Refusals are logged as
`line_type_refused`.

## Without Verify

Leave out `TWILIO_VERIFY_SERVICE_SID` and we make the codes ourselves: they're texted from `TWILIO_FROM`
and calls come from `TWILIO_VOICE_FROM` (a voice-capable number, or `TWILIO_FROM` when that's a
number). Locally without Twilio, texts go to Mailpit as `sms+<number>@local.test` and calls as
`call+<number>@local.test` (the words the call would say). Production refuses SMS sign-in with a clear
error when neither is set.
