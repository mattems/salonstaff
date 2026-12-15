# D-32 Pay per job, free until Matt says

**Status:** Accepted (2026-12-04). Replaces D-05. Amended by D-76: listings, free periods and
payments are a business's, shared by its salons, and a listing is paid for on the job ("Pay and
publish") instead of bought ahead.

**Decision.**
- **Free for now.** Every salon publishes jobs free while the site-wide switch "Free job listings"
  (`freeListings`, D-29's site settings) is on. It's on by default; Matt turns it off in the admin portal
  (Settings) when charging starts. No per-salon free period for new or claimed salons any more.
- **Then $49 a job** (GST included) for a 30-day listing, bought as a listing credit. (Both prices
  are now set in the admin portal, starting at these: D-65.)
- **Featured: $29** (GST included) on a live job, featured for the rest of that listing. Bought from
  the job's page, also while listings are free. Relisting a job starts it unfeatured.
- **No Salon Plan and no founding pricing.** Bigger salons and chains contact us for volume pricing; staff
  give them listing credits in the admin portal.
- Staff can still give one salon a free period (Free period in the admin portal) or listing credits.

**Why.** Matt (2026-12-04): "I just want to be super affordable." SEEK's basic ad starts at about $400 plus
GST. Most salons hire once or twice a year, so paying per job fits how they hire better than a monthly plan.

**Not yet.** The `salons.founding`, `stripe_subscription_id`, `subscription_status`,
`subscription_current_period_end` columns and the `launch_terms` table are no longer read or written. Drop
them in a later migration.
