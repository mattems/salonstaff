# D-52 The verification score as a list

**Status:** Accepted (2026-12-11). Builds on D-41 (the score) and D-46 (the app's look).

**Problem.** The app's Verification screen opened with a heading, a badge, a paragraph about the
badge and a sentence holding the score and every weight ("Mobile 20, email 15, ID 30…"). Nobody
could see at a glance what they had, what was missing or what each check was worth. Salons saw the
score only as "Verification score 35/100" text or a pill, with no breakdown.

## Decision

- **One card, the same everywhere:** "Verification score" with the score out of 100 and a bar,
  then each part on its own row with its points: Mobile +20, Email +15, ID +30, Right to work +25,
  Qualification +10. A green tick and green points once passed, an empty circle until then.
- `verificationScoreParts` in `rules.ts` (table-tested) gives the rows; `verificationScore` is
  their sum, so the list and the number can't disagree.
- **The job seeker** sees it at the top of Verification, with one line ("Salons see your score,
  never your documents.") and "How we verify". The badge, the "N of M checks" heading and the
  paragraphs went. "How we verify" is short points now, keeping every promise it made (D-03, D-25).
- **Salons** see the same card on a candidate's profile and on an application in the app, in place
  of the "X verified" ticks and pills. The website's verification panel shows each check's points.
- **While the ID check is off (D-29)** its row stays, marked "Soon", so the points add up to 100.
  It offers nothing to start.

## Why

Matt: "no more blobs of text". A score you can read as a checklist tells the job seeker what to do
next, and lets salons pick the better-checked candidates quickly.
