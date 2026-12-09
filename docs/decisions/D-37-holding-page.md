# D-37 A holding page until the website is finished

**Status:** Accepted (2026-12-06)

**Decision.** Production runs the API, the admin portal and the apps for real, but `salonstaff.com.au`
shows a plain holding page until the website is finished. The website Worker checks `HOLDING_PAGE`
(`"on"` in `apps/web/cloudflare.config.ts`, production only): every path goes to `/` (302), a plain page with the name and a line about
it, except what the app stores, the app and referees need (`openWhileHolding` in
`packages/shared/src/urls.ts`): `/privacy`, `/terms`, `/api/*`, shared profiles `/p/…`, endorsements
`/endorse/…`, the site's own files and `/.well-known/*`. `robots.txt` lets search engines see only those.
Opening any page with `?preview=<HOLDING_PREVIEW_KEY>` (a secret) leaves a 90-day cookie, holding the key's
hash, that shows that browser the whole site, with a "Preview · Exit" badge in the corner; Exit, or
any page with `?preview=off`, takes the cookie away (2026-12-08). To open the site: remove the line and
deploy.

The server only sees full page loads: once a page is open the website's router moves between pages in
the browser, with data from `/api/*`. So in holding mode an open page renders on its own (no header or
footer), and the router turns any move to a page that isn't open into a full page load, which goes to
the holding page (`apps/web/src/lib/holding-mode.ts`; added 2026-12-06, after the privacy page's header
led into the whole site).

**Why.** Matt wants the app live for job seekers before the website is done. The stores need the privacy
policy and terms, the app's sign-in runs through `/api`, and shared profiles and endorsement links come
from the app. A setting rather than a separate holding Worker keeps those pages the real ones.

**Consequences.** Until the site opens, salons can't post or edit jobs (the app's salon side opens the
website for that), and links in notice emails (`/inbox`, `/applications`, `/account/…`) land on the
holding page. The admin portal stays behind Cloudflare Access (D-06), which is its sign-in.
