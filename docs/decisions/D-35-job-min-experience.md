# D-35 A job can ask for a minimum of experience, which the salon can hide

**Status:** Accepted (2026-12-05).

**Decision.**
- **`jobs.min_years_experience`** (whole years, 1 to 40; null asks for none) and
  **`jobs.hide_min_years_experience`** (off by default), migration 0025.
- **Who sees a hidden minimum:** only the salon's team (`SalonJob`: `minYearsExperience` and
  `hideMinYearsExperience`). The ad (`JobDetail.minYearsExperience`) and its JSON-LD have it null,
  the same as a job that asks for none, as with hidden pay (D-33).
- **Shown on:** the job ad (a "3+ years' experience" badge, worded by `formatYearsWanted`), the
  app's job screen ("Experience: 3+ years") and the ad's JSON-LD (`experienceRequirements` in
  months). Not on job cards or in search.
- **Where it's set:** the website's job form (a number, and a checkbox to hide it). The app's
  salon side shows it on the job's page with a "Hide the minimum experience" switch, as for pay,
  since the app edits nothing else about a job.
- **Nothing is enforced.** Anyone can still apply; the salon sees each applicant's years as before.

**Why.** Matt asked that a job can have a minimum years of experience, hidden if the salon wants.

**Fixed on the way.** A job `PATCH` read a blank pay or requirements as "not sent", so they could
never be cleared once set. Now `null` clears `payMin`, `payMax`, `minYearsExperience` and
`requirements` (left out still keeps them), and the website's edit form sends null for blanks.
