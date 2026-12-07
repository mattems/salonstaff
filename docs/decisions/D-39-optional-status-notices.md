# D-39 Salons choose whether a status change tells the applicant

**Status:** Accepted (2026-12-07).

**Decision.** Moving an application to shortlisted, interview, hired or not progressing
(`NOTIFIED_APPLICATION_STATUSES`) still tells the applicant by default, but the salon can choose not
to: `PATCH /v1/employer/salons/{salonId}/applications/{id}` takes `notify: false`. Left out means
tell them, so older app builds behave as before. The audit keeps whether they were told (`told`).
The app asks "Tell {name}?" after each such pick; the website has a "Tell them" checkbox (on by
default) beside the status. Both also change the status from the salon's conversation with them.

**Why.** Salons tidy up statuses after they've already spoken to someone (marking a person declined
after a phone call, or hired after the trial), and a push for that is noise or, worse, the wrong way
to hear it.
