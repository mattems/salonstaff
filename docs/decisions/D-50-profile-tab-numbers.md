# D-50 The Profile tab's numbers: what's in play and what needs you

**Status:** Accepted (2026-12-11). Replaces the numbers in D-43; the rest of D-43 stands.

**Decision.** The app's Profile tab shows four numbers from `GET /v1/me/activity`, each with a
short label on one line and no explanation under them: nobody reads a block of text, and tapping a
number opens the list it counts.
- **Active** (`activeApplications`, `applicationIsActive` in `rules.ts`): shortlisted
  or at interview, even once the ad closes (salons often close it when interviews start); submitted
  or viewed only while the job is live, so an ad that closed without an answer stops counting.
  Not hired, not progressing or withdrawn. Taps to Applications.
- **To reply** (`awaitingReply`, `awaitingReply` in `rules.ts`): conversations where the newest
  text message is the salon's, the salon is active and they haven't blocked it. A number look
  isn't something to answer. Different from unread: they may have read it and not replied. Taps
  to Inbox, where each of those conversations has a "To reply" tag (`awaitingReply` on
  `MyConversation`, worked out with the same rule and the same SQL, `lastTextFromSql`).
- **Salon views**: profile views (D-43), unchanged.
- **Link visits**: share link visitors (D-49), only once it's above 0: a 0 reads as a nudge to share they didn't ask for.

`applications` and `seenBySalons` stay in the API for app versions already on phones; the app no
longer shows them.

**Why.** Matt found "Applications sent" meaningless: a total that only grows says nothing about
where things stand. What's still in play, and what's waiting on them, are what someone looking for
work acts on.

**Not done.** The website shows none of these numbers.
