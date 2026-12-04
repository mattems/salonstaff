# D-34 A job ad's salon: its cover, a link to it and its other jobs

**Status:** Accepted (2026-12-04).

**Decision.**
- **Per job, the salon chooses** whether its ad links to the salon's page (`jobs.show_salon_link`)
  and whether it lists the salon's other live jobs (`jobs.show_other_jobs`). Both start on
  (migration 0024). They're checkboxes on the website's job form; the app edits nothing else
  about a job, so has no switch for them.
- **The ad** (`GET /v1/jobs/by-path`) says `job.showSalonLink`, and carries `otherJobs`: up to 10
  of the salon's other live jobs, featured first, or none when the salon turned it off. Off, the
  website shows the salon's name without a link and the app's salon row doesn't open anything.
  The salon page itself stays public either way (the directory lists it).
- **The cover** is the salon's existing hero picture, now on every `SalonSummary` as `heroUrl`. In
  the app (`CoverScrollView` and `SalonCover`) it stays fixed, edge to edge, at the top of the
  job's page, the Apply screen and the salon's page, under a see-through header so the back and
  save buttons sit on it. The page scrolls up over it as a sheet with rounded corners, and a
  heavily blurred copy of the cover fades in over the first part of the scroll (no native blur module needed). Pulling down
  stretches the cover. A soft shade at the top and light status bar text keep the buttons and
  clock readable until the cover is scrolled under. The salon's logo stands up out of the sheet,
  over the cover, beside the name. Without a cover the screens look as before. The website's job
  page is unchanged (it has no design yet).
- **The app has a salon page** (`salons/[id]`, from `GET /v1/salons/by-path`): cover, logo, name,
  website, Instagram and TikTok, about, and its live jobs.
- **Salons have a TikTok handle** (`salons.tiktok`) beside Instagram: on the salon details form,
  the salon's page (website and app), its JSON-LD `sameAs`, and the admin portal. Both are kept as
  handles: "@salon" or a profile link becomes "salon", as for job seekers (D-13).

**Why.** Matt asked for the cover on the job and Apply screens in the app, a link to the salon and
its other jobs that the salon can turn off per job, and a TikTok for salons. "Other jobs at this
location" is read as the salon's other jobs.
