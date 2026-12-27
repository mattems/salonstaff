# D-28 App Review's sign-in, and reporting and blocking salons

**Status:** Accepted (2026-12-03). App Review now has two accounts, one of each kind: the review
email (a salon's) and `APP_REVIEW_MOBILE` (a job seeker's), with the same fixed code (D-61).

**Decision.**
- **App Review's account:** Apple's reviewer can't receive a sign-in code, so one address may sign
  in with a fixed code. `APP_REVIEW_EMAIL` and `APP_REVIEW_CODE` (six digits) are API secrets; with
  both set, an email-code sign-in for that address takes that code and nothing is sent. Unset (the
  default), there's no such account. Set them for a submission, remove them once it's approved. The
  usual limits on codes still apply (5 tries a code, codes per address an hour and a day), and its
  sign-ins are in the audit log like anyone's. While they're set, the account counts as having a
  verified mobile (2026-12-07), so the reviewer can apply for a job (D-08 needs one, and they can't
  receive an SMS); salons see no number on its applications. A malformed setting (a code that isn't
  six digits, a mobile not in `+614…` form) turns both review accounts off and logs
  `app_review_misconfigured` with the setting's name (2026-12-20); it used to throw from the auth
  config, which every session read builds, and took the whole API down.
- **Blocking a salon:** from a conversation (the app's menu, the website's inbox), or with
  `PUT /v1/me/blocked-salons/{salonId}`. A blocked salon is hidden from too, and even after an
  application it can't message the job seeker or see their number: it sees only the applications
  they sent. It isn't told it's blocked; it sees "doesn't take messages". The job seeker can't
  write to it until they unblock it. Stored as `seeker_hidden_salons.blocked_at` (migration 0018).
  Unblocking leaves the profile hidden; showing it again (`DELETE /v1/me/hidden-salons/{salonId}`)
  unblocks too.
- **Reporting a salon's messages:** from the same menu (`POST /v1/me/conversations/{id}/report`), with
  a reason from `REPORT_REASONS` (words needed for "Something else"). It blocks the salon unless the
  job seeker unticks it. The report keeps a copy of the conversation's last 20 messages, so it still
  stands if messages or accounts go. 10 a day per person. The salon isn't told who reported it.
- **Staff:** a Reports queue in the admin portal (`reports:review`: owners and support), with the
  count beside the menu and on the Overview. Staff act from the salon's or person's own page
  (suspend, ban) and record the outcome on the report: acted on, or no action, with a note.
  The job seeker isn't told the outcome.

**Why.** App Review: the reviewer must be able to sign in (guideline 2.1), and an app where people
message each other must let them report and block (guideline 1.2). Job seekers also need a way to
stop a salon that's misbehaving, and staff need to hear about it.

**Since.** D-81 (2026-12-27) adds reports of job ads, salons' pages and job seekers, and lets a salon
block a job seeker. Staff who review reports are emailed when one comes in.
