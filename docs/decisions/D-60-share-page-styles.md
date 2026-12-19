# D-60 Share pages have a design, in three styles the job seeker picks

**Status:** Accepted (2026-12-12). Deployed 2026-12-19.

**Decision.** A job seeker's share page (`/p/<code>`, D-13) is their online résumé: a landing page
for the people they send it to, not a page of the site. It is the website's first designed page;
the rest of the site stays plain shadcn until Matt designs it.

- **Its own frame.** No site header or footer (`ownFrame` in `__root.tsx`). The top bar has only the
  logo (the S mark, `Logomark`, linking to the homepage) and a Dashboard link for anyone signed in
  (`/employer` with the salon side, else `/account`). Its footer has two tiles: "Get your own Salon
  Staff profile" (sign in, then the account) and "Want to hire people like {first name}?" (`/for-salons`), then Privacy and Terms.
- **Three styles**, from the mockups (artifact "Public profile mockups"), chosen in settings on the
  web and in the app. `seeker_profiles.share_style`, default `editorial`:
  - **Editorial**: centred photo and big name, a strip of big numbers, the work as a masonry,
    then their story, experience, references in the serif, qualifications, availability and checks.
  - **Profile card**: who they are in a card that stays beside the work on a wide screen; the rest
    in cards. The most like the app.
  - **Lookbook**: the first three photos beside a very large name on a dark ground, then a classic
    résumé with labels on the left, and a dark footer. Without photos the name runs full width.
  The choice is a setting (`PATCH /v1/me/profile/settings` `shareStyle`, audited with the others)
  and comes back on the page (`SharedProfile.style`). `?style=` on the page previews another style
  without saving it; the settings' Preview links use it. Share links leave it off.
- **Contact.** Contact opens a dialog with what the page offered before (D-13): a salon's team gets
  Message and Show number as one of its salons, someone signed in without a salon is asked to add
  one, and anyone signed out to sign in. A job seeker without the salon side gets no Contact button.
  On a phone Contact and Share stay at the bottom of the screen. The dialog is in the page's look on
  every style (bone, serif title, ink pills): `ContactActions` takes a `look` with its class names,
  and keeps the site's plain buttons everywhere else.
- **Look.** The app's brand (D-43–D-45): bone, ink, deep teal, the rose and sage tiles (rose and teal-soft since D-75), Instrument
  Serif for names, numbers and quotes (`@fontsource/instrument-serif`, Latin only) and the site's
  sans for the rest. The tokens are in `apps/web/src/styles.css` (`bg-bone`, `text-teal`, `font-display`…)
  and only the share page uses them. Main actions are ink pills, as in the app.
- **Privacy** is unchanged (D-13): first name and last initial, no postcode, work rights, pay or
  contact details, and checks show what passed, never verification IDs.

**Why.** Job seekers post the link in their Instagram and TikTok bios and send it to salons, so it
should look like something they're proud of, not a settings page. Matt wanted to see mockups first
and then let people choose between the three directions rather than pick one for everyone.
