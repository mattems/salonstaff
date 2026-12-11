# D-53 Profile strength counts the work, not the photos

**Status:** Accepted (2026-12-11). Changes the weights in D-24.

**Problem.** A profile with only a photo and portfolio shots showed "Good". The basics (20),
portfolio (15) and photo (10) made 45 of 90 (the ID check is off, so its 10 was taken out and the
rest scaled up), which is 50. Experience, specialties, availability and pay were worth no more than
a photo, and qualifications didn't count at all.

## Decision

`PROFILE_PARTS` in `rules.ts`, out of 100, most valuable first:

| Part | Points |
|---|---|
| Basics (always, once there's a profile) | 10 |
| Experience | 15 |
| Specialties | 10 |
| When you can work | 10 |
| Pay | 10 |
| A qualification (new) | 10 |
| An endorsement | 10 |
| Headline and about | 10 |
| 3 portfolio photos | 10 |
| Profile photo | 5 |

- **The ID check is no longer part of it.** Checks are the verification score (D-41, D-52), so
  profile strength is only what someone has filled in, and nothing scales with site settings.
- Photos, portfolio and basics alone make 25: "Just started". Without anything about the work
  (experience, specialties, availability, pay, a qualification, an endorsement) a profile can't get
  past 35, "Getting there". The words and where they start (`STRENGTH_LEVELS`) are unchanged.
- AI can write the headline and about without a qualification (an apprentice may have none yet).

## Why

Matt: the strength should come from what makes a profile complete for a salon: availability and
pay, skills, endorsements, experience and qualifications.
