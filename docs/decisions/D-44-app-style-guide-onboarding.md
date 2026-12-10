# D-44 The app's style guide, and onboarding in it

**Status:** Accepted (2026-12-10). In the app only; not yet deployed.

**Decision.** The Profile tab's look (D-43) is the app's style, written up as a style guide:
https://claude.ai/artifact/H2xfp2fpem831311R4VxWp (tokens from `constants/theme.ts`, type,
components and usage rules). The welcome screen and onboarding now follow it, as mocked up on the
design canvas (https://claude.ai/artifact/5Rf2aUTgGMQnBH8vfNCj6e, second row).

- **Shared pieces.** `Text variant="hero"` (Instrument Serif 42/46) for a screen's one question and
  `variant="name"` (32/38) for a person's or job's name at the top of its page; an `arrowRight`
  icon; `UpNextTile` takes an `onPress`.
- **Across the app.** The main `Button` (`primary`) is ink with a bone label everywhere, not berry.
  Selected chips and weekdays fill with ink. Screens have 24px side margins (`Screen`, the jobs list,
  and the filter chips that run to the edges). List rows (`ListRow`) have regular-weight titles and
  `textSecondary` subtitles. Names in the serif: a job's title, the profile preview, the salon
  account. The Profile tab has no dot on its photo any more. Berry stays for the logo, links, header buttons, badges, chat bubbles and Write with AI. (Berry was replaced by deep teal in D-45.)
- **Welcome.** The video through the S is unchanged. The slides' words are left-aligned in the
  serif, the dots are white, and Get started is a white pill.
- **What brings you.** No heading: just two soft tiles (rose: looking for work, sage: hiring),
  each with a line and an ink arrow, and "Already have an account? Sign in" at the bottom.
- **Auth header.** The S in the middle and a plain back button, in ink, on Who, sign-in, the code
  screen, For salons and Lost your number.
- **Sign in and the code.** Serif titles, ink buttons (`primary`).
- **Setup steps.** Ink progress bars with "3 of 8", the serif question, ink Continue; selected chips
  fill with ink (with a tick for roles).
- **Done.** The photo in its strength ring, "You're in, Jess" in the serif, then a white card with
  the strength word and the two most valuable things to add as tiles (in place of the bar and the
  "+N%" list). Finish my profile in ink.

**Why.** Matt wanted the home screen and onboarding to feel as slick as the new Profile tab, keeping
the video, with one style to build new screens from. Berry stays the one accent (logo, links,
badges); the main action is ink.
