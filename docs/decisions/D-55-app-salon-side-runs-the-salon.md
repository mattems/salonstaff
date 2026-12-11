# D-55 The app's salon side posts jobs and runs the salon

**Status:** Accepted (2026-12-12).

**Problem.** The app's salon side (D-20) could read jobs, applicants and messages, but posting or
changing a job, a salon's details, its photos, its directory listing and its team all sent the
owner to the website. Salon owners live on their phones; most of what they do in a day had to wait
for a computer.

## Decision

Everything a salon owner does day to day is in the app, on the API the website already uses. No
new routes, no migration.

- **Jobs.** "Post a job" (the Jobs tab's +, a salon's screen, Account) and Edit on a job open one
  form (`components/job-form.tsx`) with the website's fields: which salon first when there are
  several (a picker past three), the role and type, pay, where (from the salon), About the role and
  What you need with bold, italic and lists (D-54, `components/rich-text-field.tsx` writing the same
  small Markdown through `toggleMarker`, `toggleList` and `continueList` in `rich-text.ts`), years of
  experience and the switches. Publish or save a draft; a job is published, closed and relisted from
  its own screen.
- **A salon** (Account → the salon, `hire/salon/[salonId]`): its jobs and applicants, logo and cover
  photo, details (a form over `salonSchema`; blank optional fields clear), the ABN's check, the
  directory listing switch, and the team (roles, taking people off, leaving, invites). Owners change
  them; managers see them, as the API allows. Nothing is offered that would leave a salon without an
  owner.
- **Applicants** opens on Needs action (D-40) with counts per stage and a search; **Messages** has
  All, Unread and Closed and a search by name or job.
- **Billing stays on the website.** The app says what a salon has ("Posting jobs is free for now",
  listings left) and that listings and billing are on the website, with no link to buy: Apple and
  Google take a cut of anything bought in an app and refuse apps that send people to pay elsewhere.

Settings-style screens use `MenuGroup` and `MenuRow` (`components/menu.tsx`); a few actions on one
item are `showActions` (`lib/action-sheet.ts`): an action sheet on iOS, a dialog on Android.
