# My VEVO email (D-08)

Visa holders prove their work rights by emailing their visa details to us from Home Affairs' VEVO
(the myVEVO app, or VEVO on the website). Each gets an address of their own,
`vevo-<token>@salonstaff.com.au`. Email Routing hands the mail to the API Worker's `email` handler
(`apps/api/src/lib/inbound-email.ts`). The handler keeps only mail that Cloudflare found really came
from Home Affairs, files it in the private bucket, and puts the check in the staff queue. The email
is deleted once staff decide.

## 1. Set up Email Routing (M, once)

Email Routing is already on for `salonstaff.com.au` (first-deploy.md §3b), with literal rules for
`support@`, `hello@` and `appreview@`. Those rules come first; only other addresses reach the
catch-all.

1. Deploy the API first (`bun run deploy`). The Worker must have its `email` handler before mail is
   sent to it.
2. Dashboard → `salonstaff.com.au` → Email → Email Routing → Routing rules → **Catch-all address**:
   action **Send to a Worker**, Worker `salonstaff-api`, then turn it on. The Worker turns away
   anything that isn't a My VEVO address, as an unknown address was before.

Every refusal says only "No such address.", whatever the reason, so nobody probing can tell a real
address from a made-up one or learn what gets in. The reason is in the Worker's logs.

Catch-all rules work only on the apex domain, which is why the addresses aren't on a subdomain.
If you'd rather not send the catch-all to the Worker: add a literal rule `vevo@salonstaff.com.au` →
Worker `salonstaff-api`, and turn on **Subaddressing** in Email Routing's settings. The Worker also
takes `vevo+<token>@`. The website and app still show `vevo-<token>@` addresses, though, so that
change needs `myVevoAddress` in `packages/shared/src/my-vevo.ts` to write `+`.

## 2. Test it with a real VEVO email (M)

Done on 2026-12-18, and it worked: the email came from `VEVO-noreply@homeaffairs.gov.au`, passed
DMARC (the log's `my_vevo_received` says `via: "dmarc"`), and had the visa's details as a PDF. Its
subject is "VEVO Visa Details Check for <NAME> as of <date and time> …". Repeat these steps if VEVO
emails start being turned away.

1. Sign in to the website as a job seeker. Go to Verification → Right to work, choose "A visa
   holder", then **Get my address**.
2. Ask someone on a visa to look up their visa in the myVEVO app, tap Send Email, and send it to
   that address.
3. One of these happens:
   - **It's filed.** The check shows "In review" and is in the admin portal's Checks queue. Open the
     VEVO email there and see that it shows what staff need: name, visa, work entitlements and
     conditions. Then approve or reject it (the email is deleted).
   - **It's turned away.** The bounce goes to Home Affairs, not to the visa holder, and says only
     "No such address.". Look in Workers → `salonstaff-api` → Logs for the event
     `inbound_email_refused`. Its `outcome` and `reason` say why:
     - `not_home_affairs` with `fromDomain`: VEVO sends from a domain that isn't in
       `HOME_AFFAIRS_DOMAINS` (`packages/shared/src/my-vevo.ts`). Add it there, with a test.
     - `not_home_affairs` with reason `not_authenticated`: Cloudflare's DMARC or DKIM checks didn't
       pass. Look at the message's `Authentication-Results`: route a test address to your inbox and
       send it there to see the raw message (Gmail: ⋮ → Show original).
     - `unknown_address`: the address was typed wrong, or VEVO changed it (some forms refuse
       certain characters).
   - **Nothing arrives.** VEVO may have refused the address. Try sending to your own inbox to
     compare.
4. Write down what you found in D-08 (sender, PDF or not).

## Reviewing one (staff)

The review panel's checklist ticks the name from the email's subject when it matches the person's profile name. If they
differ, it shows a red cross, and the queue says **Name differs**: a genuine VEVO email can still be someone
else's, sent to this person's address. Open the email and check whose visa it is before approving.
A middle name missing on either side still matches; a nickname doesn't, so look.

The Worker also reads the PDF, so the checklist ticks or crosses when the VEVO check was done (within
7 days of the email), whether the visa is in effect (and until when) and its work rights: unlimited
is ticked, none crossed, limited left for you with its conditions (8105: limited hours, 8607: one
employer and so on). If a PDF can't be read, the log says `my_vevo_unread` and those stay as empty
circles for you to check in the PDF: VEVO may have changed its layout, so look at
`vevoDetailsOf` in `packages/shared/src/my-vevo.ts`. Visa holders are told
this beside their address, with their profile's name, before they send.

Everything without a green tick is a box to tick once you've checked it, and Approve stays off until
they're all ticked. A red cross can be ticked too, when you've looked and it's right anyway (a
shortened name, say). If it isn't, reject.

### Double-checking one that approved itself (D-78)

When every item ticks (the name, checked within 7 days, a visa in effect, unlimited work rights),
the email approves itself: the person is verified and told at once, and it waits in **Checks →
Double-check**. Open it, open the VEVO email, and click **Looks right**, or **Unverify…** with a
reason they're sent. Either way the email is deleted. Limited work rights, a cross or a PDF that
couldn't be read still come to **Waiting** for you to decide.

## What's kept

- While it waits for staff: the email's PDF if it has one (VEVO's own record), else the email itself
  as HTML or text, in `salonstaff-private`. The check notes the sender, subject and time.
- Once decided: only the basis (`visa`), how it was checked (`VEVO`), the outcome, the date and, if
  it passed, the verification ID (D-03). The file is deleted.
- One that approved itself (D-78) keeps the file and what was noted until staff double-check it or
  unverify it, then it's deleted as above. If nobody does within 14 days, the daily clean-up deletes
  it and the approval stands.
- If nobody decides within 30 days of the email arriving, the daily clean-up closes the check as failed and deletes the
  file. A check still waiting for its email holds nothing, so it stays and the address keeps working.
- A second email before staff decide takes the first one's place. After the decision the address
  is spent, and mail to it is turned away.

## Locally

The tests (`apps/api/test/my-vevo.test.ts`) give the handler messages like Email Routing would.
Locally, addresses are on `salonstaff.localhost` (`INBOUND_EMAIL_DOMAIN`). No real mail reaches
them, so a local check stays "Waiting for your email" unless a test files one.
