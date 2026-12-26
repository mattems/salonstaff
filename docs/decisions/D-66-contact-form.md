# D-66 A contact form, for the website and the app

**Status:** Accepted (2026-12-13). Built on the website and in the app.

**Problem.** The only way to reach us was "email support@salonstaff.com.au": on Help, For salons'
"Hiring a lot?", the billing page and a few others. Matt wants a form any page can open, and the
same thing in the app.

## Decision

- **One endpoint, `POST /v1/contact`,** for the website and the app. What it's about (a list:
  Looking for work, Hiring for a salon, Billing and payments, Volume pricing, Claiming a salon,
  Reporting a problem, Other; `CONTACT_SUBJECTS`), name, email and/or phone, how they'd like us to
  reply (one they gave), the message, and the page or screen it came from. The list and the rules
  are in `packages/shared` (`contactMessageSchema`), so the app shows the same.
- **Nothing is stored.** It's emailed to `support@` (`contactEmail` in `packages/email`; Mailpit
  locally) with reply-to the email they gave, and the account's ID and kind when signed in. Nothing
  is sent to the email or phone they give: the form can't be used to send mail to someone else. No
  audit entry, since nothing changes. If the email can't be sent, the request fails
  (`upstream_unavailable`) so they can try again, rather than being lost.
- **Bots, as D-56.** Signed out, a browser's request needs a Turnstile token, asked for when Send is
  pressed (`useHumanCheck`). A signed-in account isn't asked. The app sends no `Origin`, so it isn't
  asked either (logged as `contact_without_origin`, as for codes). The limits hold all of them: one
  IP address 10 an hour and 30 a day, one sender (the account, else the email or phone given) 3 an
  hour and 10 a day (`CONTACT_FORM_LIMITS`), counted in `code_requests` as hashes and dropped after
  two days.
- **On the website, a dialog any page opens:** `useContact().open(subject)`, `<ContactLink>`, or
  `?contact=<subject>` in the address (`?contact=volume_pricing`). Signed in, name, email and phone
  are filled in from the account. In the brand's look (D-63) on the redesigned pages and the share
  page, plain shadcn everywhere else. Opened from a Contact link in both footers, Help, For salons'
  "Hiring a lot?" (volume pricing chosen), the billing page, How we verify and Why Salon Staff. The
  email address stays beside it, and on the privacy policy and terms.
- **In the app, a sheet:** Settings → Help → Contact support, for job seekers and salons
  (`app/(app)/contact.tsx`; `?subject=` chooses one, `?from=` names the screen, sent as
  `page: app:<from>`). The same fields, validated with `contactMessageSchema`, prefilled from the
  account, and "Message sent" with how we'll reply, as the Apply sheet. The
  address is under the form; its own "Email support" row went on 2026-12-26 (Matt: too many rows
  doing the same thing). It collects nothing the app didn't already (name, email, phone), apart from the
  message itself: Apple's privacy label lists it as Customer Support, Play's data safety form as a
  message.

**Why.** A form gets us what we need to answer (what it's about, how to reach them) and works in
the app, where an email link opens a mail app people may not use. Keeping nothing means no new data
to look after, delete or show in the admin portal: the support inbox is where it's answered.
