# D-31 Everyone's picture

**Status:** Accepted (2026-12-04).

**Decision.**
- **One picture per person.** A job seeker's is their profile's photo (`seeker_profiles.photo_key`,
  as before, D-13). Someone without a profile, a salon's team, has the account's
  (`users.photo_key`, migration 0020). This follows the name: a job seeker's name comes from their
  profile, a team member's from the account.
- **One way to set it:** `POST` and `DELETE /v1/me/photo` for anyone signed in; the API puts it in
  the right place (`seeker(db, id).setPhoto`). A job seeker still makes their profile first. JPG,
  PNG, WebP or HEIC up to 8MB, metadata taken out, in the public media bucket, as every upload.
  Replacing or removing deletes the old file; deleting the account (theirs or by staff) deletes it.
- **Where it shows:** `photoUrl` on `GET /v1/me`, on team members, on the salon side's
  conversations (list and thread) and, as before, on applicants and profiles. Every message
  carries its writer's (`senderPhotoUrl`), drawn on both sides of a conversation: by every message
  on the website, by the first of a run in the app. Null means "show their initials".
- **Who sees a job seeker's photo:** only where the salon may see their profile (D-13's
  `salonAccessTo`). In a salon's conversations the name always shows, but the photo goes (on the
  row and on their messages in the list) once the person hides from (or blocks) that salon, unless
  they applied there. Nothing new is shown to salons that couldn't already open the profile.
- **Who sees a team member's picture:** themselves, their salons' teams, and the job seekers they
  write to, by their messages (Matt, 2026-12-04: "have the profile photo in the job seeker
  messages").

**Why.** Matt asked for people to be able to add their profile picture. Job seekers already could
(D-13); salon teams couldn't, and the salon side showed names without the photos it was allowed to
see. Keeping the job seeker's photo where it was avoided moving every profile's picture.
