# D-49 Share link visitors: different people who opened your link

**Status:** Accepted (2026-12-11). Shown on the app's Profile tab once it's above 0 (D-50) and on
the website's sharing page.

**Decision.**
- **What's counted:** each time `GET /v1/profiles/{code}` answers (the share page `/p/{code}`),
  one row in `share_link_visits` per visitor a day (seeker, visitor, day). The job seeker sees
  `linkVisitors` in `GET /v1/me/activity`: different visitors in the last 30 days. Housekeeping
  drops rows past 30 days.
- **Who's a visitor** (`shareLinkVisitor` in `rules.ts`): signed in, their account, so one person on
  a phone and a laptop counts once; signed out, their IP address and browser together. Never the
  job seeker themselves, link previews and crawlers (WhatsApp, Facebook, Slack, Googlebot…,
  matched in the User-Agent), or a request with no browser, or signed out with no IP address.
- **Stored as a keyed hash** (HMAC-SHA-256 with `AUTH_SECRET`, salted with the job seeker's ID):
  never the IP address, and no way to link one visitor across two people's links. Changing
  `AUTH_SECRET` starts everyone's visitors afresh.
- **Separate from profile views** (D-43), which stay "a salon's team opened your full profile".
  A salon's team member opening the share link is a link visitor, not a profile view.

**Why.** Job seekers post their link to Instagram, Facebook and the like and want to know it's
being looked at. Raw page loads would count every refresh and every link preview, so the number
is different people, like a visitor count.

**Not done.** No list of who visited, no daily chart, no count from before this shipped. Signed
out, two people behind one IP address with the same browser count once; one person on mobile data
whose address changes may count twice.
