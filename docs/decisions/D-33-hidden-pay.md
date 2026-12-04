# D-33 Salons can hide a job's pay

**Status:** Accepted (2026-12-04).

**Decision.**
- **A per-job switch, `jobs.hide_pay`** (migration 0023, off by default). The salon still enters the
  pay, and can switch hiding on or off whenever they edit the job.
- **Who sees hidden pay:** only the salon's team (`SalonJob`: `pay`, `payMin`, `payMax` and
  `hidePay`). Everywhere else a job is shown (the ad, lists, search, saved jobs, applications, the
  directory, the app and the ad's JSON-LD) has `pay`, `payMin` and `payMax` null, the same as a job
  with no pay. This is done once, in `jobSummaryJson`, and job seekers can't tell hidden pay from
  no pay.
- **Where it's set:** a checkbox under the pay on the website's job form, and a "Hide the pay"
  switch on the job's page on the app's salon side (shown when the job has pay), since the app
  edits nothing else about a job. Both show "(hidden from job seekers)" by the salon's own view of
  the pay. Anyone on the salon's team can change it, as with the rest of the job.

**Why.** Matt asked that a listing's salary range can be hidden by the salon. Keeping the numbers
(not clearing them) means switching it back is one click, and leaves room to use the pay in
matching later without showing it.

**Fixed on the way.** A `PATCH` to a job filled in zod's defaults for fields it didn't send
(`payPeriod`, `requireQualification`, and now `hidePay`), so changing only the pay reset them.
`JobChanges` drops the defaults.
