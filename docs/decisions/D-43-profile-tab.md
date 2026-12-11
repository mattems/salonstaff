# D-43 The Profile tab's look, activity numbers and the Applications badge

**Status:** Accepted (2026-12-10). In the app only; not yet deployed.

**Decision.** The app's Profile tab follows mockup A ("Atelier") from the design canvas
(https://claude.ai/artifact/5Rf2aUTgGMQnBH8vfNCj6e): light, editorial and minimal.

- **Layout.** Who they are stays put at the top: the photo in a ring coloured by profile strength
  (red, amber or green, `TONE`), the name in a display serif (Instrument Serif, loaded before the
  splash screen hides), the headline, and chips for open to work, suburb and, once checked, Verified.
  The rest is a sheet that scrolls up over it; once it's covered, the header shows their name in
  place of the logo. Settings is the last row under Account.
- **In the sheet.** Three numbers (Applications, Seen by salons, Profile views; replaced by D-50), the strength word
  in italic serif with the two most valuable things to add as soft tiles, View profile and Share,
  then plain rows for "Your profile" and "Account" (a dot marks a row with something to add, in
  place of "+N%"), and Sign out as a link. Delete account is at the end of Settings, not on the tab. The tab bar stays the system's own.
- **Activity (`GET /v1/me/activity`).** Applications sent and not withdrawn; of those, how many a
  salon has opened or moved on; and profile views: a salon's team opening the profile
  (`GET …/candidates/{userId}`) counts once a day per salon (`profile_views`), for the last 30 days.
  Never which salons. Older views are deleted by the daily housekeeping.
- **Applications badge.** `applicationUpdates` on `/v1/me` counts applications a salon moved on
  (`applications.status_changed_at`, set by the salon's changes only) since the job seeker last
  opened the tab (`users.applications_seen_at`, `POST /v1/me/applications/seen`). The tab shows it
  as a native badge, like Inbox's unread count.

**Why.** Matt wanted the profile to feel slick and modern for hair and beauty, keeping the logo and
the native tab bar, with numbers that matter to someone looking for work rather than vanity stats.
Profile views were not recorded before; counting once a day per salon keeps one busy salon from
inflating them.
