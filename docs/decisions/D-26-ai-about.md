# D-26 Headline and about written with AI

**Status:** Accepted (2026-12-02).

**Decision.**
- **Who and when:** job seekers, on the headline and about fields (the website's Basics form, the
  app's Edit profile). A "Write with AI" button fills both fields; they edit and save as usual.
  Writing them by hand always works, with or without the button.
- **Only once their work is filled in:** specialties, experience, availability and pay
  (`aboutDraftReadiness` in `rules.ts`). Not photos, since it writes from words and never sees them
  (until 2026-12-09 it waited for a photo and 3 portfolio photos too), nor the ID check or an
  endorsement, which wait on someone else. The button is always there; before
  then its sheet lists what's still to add instead of writing (in the app, each a way to its screen).
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's API (`@anthropic-ai/sdk` in
  `apps/api`, `lib/about-writer.ts`), at low effort, with structured output (`headline`, `about`)
  and Anthropic's server-side fallback if it declines. `ANTHROPIC_API_KEY` is a secret Matt sets.
- **What goes to Anthropic:** the work facts only: first name, roles, years, suburb and state,
  specialties, brands, kinds of work and days, travel distance, experience, qualifications, shown
  endorsements, and the current headline and about. Never the last name, contact details, pay,
  work rights or verification details.
- **A sheet first, and a style** (2026-12-09): the button opens a sheet saying what happens (what
  is read from the profile and what never is, that it replaces both fields and saves nothing, once
  every 24 hours) and asks for a writing style: Relaxed, Professional, Concise, Fun or Neutral
  (`ABOUT_STYLES`; Neutral unless they choose, and for apps that send no style). Each style is a
  line in the prompt (`STYLE_GUIDES` in `about-writer.ts`); Concise is shorter (30 to 60 words).
- **Nothing is kept:** `POST /v1/me/profile/about-draft` returns the draft and saves nothing. Each
  draft is an audit entry (`profile.about_drafted`, with the model and style), which also starts
  the wait: **one every 24 hours** (`CONTACT_LIMITS.aboutDraftEveryHours`; it was 10 a day until
  2026-12-09). `GET /v1/me/profile/about-draft` says when the next one is (`availableAt`). Until
  then the button is disabled, with that time under it. A failed call isn't counted.
- **Without a key:** locally a template written from the profile stands in (it says it isn't
  AI); deployed the route answers 503 and the form says so.

**Why.** A good headline and about are worth 10% of profile strength and many people find them
hard to write. A complete profile gives the model enough to write from without inventing; one
draft a day keeps the cost bounded (a draft is a few thousand tokens) and makes it something to
choose with care rather than press until it reads right. The sheet says so before they press it,
and the style helps it sound like them the first time.

**Privacy.** The privacy page says what is sent to Anthropic, and only when someone presses the
button.

**In the app (2026-12-27).** It says the draft is written by Claude, from Anthropic, and asks before
the first one (App Review 5.1.2(i)). A yes is remembered on that phone for that account. The website
doesn't ask.
