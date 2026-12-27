# D-81 Reporting ads, pages and job seekers, salons blocking, and a word filter

**Status:** Accepted, built (2026-12-27), not deployed. Extends D-28.

**Problem.** App Review's 1.2 asks an app with people's own content for a filter, a way to report it
and a way to block whoever's abusive. D-28 covered only a salon's messages: nobody could report a job
ad or a salon's page, a salon couldn't report or block a job seeker, and nothing was filtered.

## Decision

- **Reporting a job ad or a salon's page** (`POST /v1/jobs/{id}/report`, `/v1/salons/{id}/report`):
  anyone signed in, from the app's More menu. The report keeps a copy of the words. A job seeker can
  block the salon with it; that's off unless they turn it on.
- **Reporting a job seeker** (`POST …/candidates/{userId}/report`): a salon's team, about anyone it can
  see or is talking to. It keeps the last 20 messages and their headline and About, and blocks them
  unless the team turns that off.
- **A salon blocking a job seeker** (`PUT`/`DELETE …/blocked-candidates/{userId}`; table
  `salon_blocked_seekers`): neither can write, and they can't apply. They aren't told they're blocked:
  they see the salon isn't taking messages or applications from them. The salon still sees their
  profile and earlier applications, and can unblock them.
- **One queue.** All reports are in `conversation_reports` (`about` says which kind; migration 0039) and
  the admin's Reports page. The reasons depend on the kind (`reportReasonsFor`). 10 a day a person,
  over all kinds. Reviewers are emailed, as before.
- **The word filter** (`packages/shared/src/objectionable.ts`): a short list. Slurs, threats and
  sexual demands are refused everywhere; swearing only where everyone reads it (ads, salon pages,
  profiles, captions, endorsements), not in messages and cover notes. The form says to take it out.

**Not done.** Photos aren't checked automatically: people report them. The website has no Report on ads
or pages and no Block for salons; it only shows a block made in the app, with Unblock. People's names
aren't filtered, as real names would be caught.
