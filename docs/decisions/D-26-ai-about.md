# D-26 Headline and about written with AI

**Status:** Accepted (2026-12-02).

**Decision.**
- **Who and when:** job seekers, on the headline and about fields (the website's Basics form, the
  app's Edit profile). A "Write with AI" button fills both fields; they edit and save as usual.
  Writing them by hand always works, with or without the button.
- **Only for complete profiles:** everything a job seeker fills in themselves: photo, 3 portfolio
  photos, specialties, experience, availability and pay (`aboutDraftReadiness` in `rules.ts`). Not
  the ID check or an endorsement, which wait on someone else. Before then the button is replaced by
  "Finish your profile…" and what's still to add.
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's API (`@anthropic-ai/sdk` in
  `apps/api`, `lib/about-writer.ts`), at low effort, with structured output (`headline`, `about`)
  and Anthropic's server-side fallback if it declines. `ANTHROPIC_API_KEY` is a secret Matt sets.
- **What goes to Anthropic:** the work facts only: first name, roles, years, suburb and state,
  specialties, brands, kinds of work and days, travel distance, experience, qualifications, shown
  endorsements, and the current headline and about. Never the last name, contact details, pay,
  work rights or verification details.
- **Nothing is kept:** `POST /v1/me/profile/about-draft` returns the draft and saves nothing. Each
  draft is an audit entry (`profile.about_drafted`, with the model), which also counts towards the
  limit: 10 a day (`CONTACT_LIMITS.aboutDraftsPerDay`). A failed call isn't counted.
- **Without a key:** locally a template written from the profile stands in (it says it isn't
  AI); deployed the route answers 503 and the form says so.

**Why.** A good headline and about are worth 10% of profile strength and many people find them
hard to write. A complete profile gives the model enough to write from without inventing; the
daily limit keeps the cost bounded (a draft is a few thousand tokens).

**Privacy.** The privacy page says what is sent to Anthropic, and only when someone presses the
button.
