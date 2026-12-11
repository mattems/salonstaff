# D-48 New jobs near you: a push when a job first goes live

**Status:** Accepted (2026-12-11). The app has the switch (Settings) and opens the job from the push.

**Decision.**
- **A new topic**, `new_jobs` ("New jobs near you"), on the job seeker's side of
  `NOTIFICATION_TOPICS`. Push only: no email is ever sent for it (`PUSH_ONLY_TOPICS`), so its
  `email` choice is stored but nothing reads it. On until switched off, like every topic (no row
  means on; `notification_preferences.topic` is text, so no migration).
- **When:** the first time a job is published (`salonScope.publish` answers `first`), from the
  salon's create-and-publish and publish routes. Relisting, staff relisting and edits never tell
  anyone again, so nobody hears about one job twice and nothing extra is stored.
- **Who** (`matchesNewJob` in `rules.ts`; candidates from `jobAlerts(db).forNewJob`): open to
  work, the job's role is one of theirs, and the job's suburb is within their travel distance of
  their postcode's centre (`travelKm`; 25km when they gave none, never less than 5km). They need
  the app on a phone and the topic's push on. Never the salon's own team, anyone who hid their
  profile from the salon or blocked it, or a banned account. The job must be live (`liveJob`), so
  a suspended salon's job tells nobody.
- **How many:** the nearest 500 people a job (`NEW_JOB_ALERTS`), sent after the response
  (`c.get("background")`), 20 phones at a time, with no icon number (it's left as it was).
  A failure is logged (`push_new_job`, `notification_failed`) and never fails the publish.
- **Opening it:** the push carries `url`, the job's public page
  (`https://salonstaff.com.au/jobs/{state}/{suburb}/{slug}`), like every push (D-15). The app's
  job screen loads by that path, so it opens its own screen for a `/jobs/…/…/…` link.

**Why.** The app audit found job seekers only learn of a job by searching. A push for the jobs
they could take brings them back when there's something for them, without email noise.

**Not done.** No digest, no email, no pushes for relisted jobs. People in a postcode with no area
(PO boxes) or jobs in a suburb we can't place get none.
