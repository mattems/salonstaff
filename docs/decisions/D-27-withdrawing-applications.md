# D-27 Withdrawing an application

**Status:** Accepted (2026-12-02).

**Decision.**
- **Who and when:** the applicant, from their application (website `/applications/{id}`, the app's
  application screen), after confirming. Only while it's undecided: submitted, viewed, shortlisted
  or interview (`WITHDRAWABLE_STATUSES`). Not once they're hired or the salon isn't progressing it;
  they message the salon instead.
- **A status, not a deletion:** `withdrawn`, set only by the applicant
  (`POST /v1/me/applications/{id}/withdraw`, audited as `application.withdrawn`). It stays in the
  applicant's own list, marked Withdrawn. Salons can't set it (`SALON_APPLICATION_STATUSES`).
- **The salon stops seeing it:** withdrawn applications are left out of every salon-side list, count
  and conversation, and no longer give the salon the access applying gave (seeing a hidden profile,
  writing to them). The people who hear about the job's applicants get a notice under "New
  applicants".
- **Applying again:** while the job is open they can apply again, from the job ad as usual. The same
  application comes back as new (`application.resubmitted`): dated then, with the new cover note,
  counted in the day's applications, and the salon is told as for any new applicant. The
  conversation with the salon stays throughout.

**Why.** Applicants need a way out when they take another job or change their mind. A status
keeps the record (and the daily application limit honest); hiding it from the salon is what
"removing yourself" means to the applicant.
