# D-73 The app's call to action: a phone showing the app at work

**Status:** Accepted and built (2026-12-15). Deployed 2026-12-19.

**Problem.** The app is on the App Store and Google Play, but the website only said so on
sign-in. Neither the home page nor For salons told anyone there was an app, or showed what it does.

## Decision

- **A teal panel on both pages** (`components/brand/app-promo.tsx`, `AppPromo`): a headline, a
  line on what the app does, and the store badges (`StoreBadges`), beside a phone (below it on a
  narrow screen). The same rounded teal as the home page's photo panel (D-68), with the faint S
  in its corner. No new colours or fonts.
- **Where.** The home page: after Latest jobs, before the two soft tiles. For salons: after How it
  works, before Pricing.
- **Two sides, by who's looking** (D-61). Job seekers: "Find your perfect role". Salons: "Hire
  between clients" (in the serif since D-75; "Your next job, in your pocket" and "Hire from your
  phone" until then). The home page shows the salon side to a salon's account and the job
  seeker's to everyone else; For salons always shows the salon side.
- **The phone plays a short story of the app**, drawn in HTML to look like the app (D-45: its job
  card, tabs, colours and the serif for numbers), in a 16 second loop:
  - Job seekers: the Jobs tab scrolls, a featured job is tapped and opens, Apply is tapped,
    "Application sent" rises, and the salon's message arrives as a notification.
  - Salons: a "New applicant" notification, the new row on the Applicants tab, their profile
    (checks, verification score, portfolio), Message, the message sent, and the reply.
  - Taps show as a soft ring. The notifications' words are the app's real ones (`jobs.ts`,
    `message-notice.ts`).
- **It plays only while the phone is on screen** (40% of it), from the start each time, and not at
  all with reduced motion: then the first screen just sits there. The animation is CSS
  (`.app-demo` in styles.css); the script only sets `data-play`. The photos to come load when the
  phone is first seen, so they're there before they slide in.
- **An illustration, not a screenshot.** Hidden from screen readers. Made-up people: Jess Demo
  (the home page's example profile, D-68), Ruby Tran, Kai Morgan; the salon is Salon Studio 372,
  our own company's name. Change the app and this may need changing to match.

## Not done

- No screenshot or video of the real app: it would go stale with every change and needs updating
  for both platforms.
- No "Get the app" smart banner or QR code. The badges link straight to the store pages
  (`APP_STORE_URL`, `PLAY_STORE_URL`).
