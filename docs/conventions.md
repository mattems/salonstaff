# Conventions

Short rules per area. `CLAUDE.md` has the ones that apply everywhere.

## API (`apps/api`)
- Routes: `router.openapi(createRoute({...}), handler)` on `createRouter()`; zod schemas with `.openapi("Name")`;
  admin-only schemas are named `Admin…` so they stay out of the public reference. A named schema that may be
  null is `orNull(Schema)`, never `Schema.nullable()` (that marks the shared component nullable everywhere).
- `PATCH` bodies: left out keeps a value; for optional text, blank or `null` clears it.
- Errors: `throw new ApiError(code, { detail, hint })`, always with a hint. Add new codes to `packages/shared/src/errors.ts`.
- IDs: `encodeId` on the way out, `decodeId` on the way in (null → `not_found`).
- Who's calling: `await c.get("session")()`. Wrong role → `forbidden`; nobody → `unauthenticated`.
- Every account is one kind, `session.user.kind` (D-61). A job seeker's route starts with
  `requireSeekerAccount` (or `requireSeeker`, which also needs the verified mobile); a salon's with
  `requireSalonAccount` (or `requireSalon`, below). The wrong kind → `forbidden`, with a hint saying
  the other kind has its own account.
- Salon routes are `/v1/employer/salons/{salonId}/…` and start with `requireSalon(c, salonId, "manager" | "owner")`:
  not on the team → `not_found`, a manager doing an owner's job → `forbidden` (D-11). Lists across all your
  salons (`/v1/employer/jobs`, `/applicants`, `/conversations`, D-20) only read; anything they show is acted
  on through its own salon's route, so the role is always checked there.
- A business's routes (`/v1/employer/businesses/{businessId}`, `…/team…`, `…/billing…`, D-76) start with
  `requireBusiness(c, businessId, "manager" | "owner" | "payer")`: not on it → `not_found`; not an owner, or
  can't pay → `forbidden`. An account can be on several businesses, so a business is always named: by the
  path, or (`/payment-requests/{id}`) by what's acted on (`requireBusinessById`). Paying for a job is on the
  job (`…/jobs/{id}/checkout`), behind `requireSalon` and `canPay`. Adding or claiming a salon takes
  `businessId` (one you own, or `new`) through `businessChoiceFrom`.
- Every change: `recordAudit` in the same transaction. Honour `c.get("dryRun")`. `Idempotency-Key` works on any `POST`.
- Notifications never fail a request: log and carry on. People without an email get an SMS.
- A job list a job seeker may see gets its `applied` and `saved` from `jobMarksFor(c, rows)` (two reads
  for the list), passed to `jobSummaryJson`; without it both are false.
- After changing a route: `bun run api:types`.

## Data (`packages/db`)
- No table imports outside `packages/db`. Scopes: `publicSite`, `publicProfiles` (share links and
  referees' links), `seeker(db, userId)`, `signIns(db, userId)`, `salonScope(db, salonId)`,
  `businessScope(db, businessId)` (billing and requests to pay, D-76), `businessTeam(db, businessId)`,
  `salonTeam(db, salonId)`, `employerDesk(db, userId, businessId?)` (lists across the salons someone is
  on, or one business's, D-20), `adReports(db, reporter)` (reporting an ad or a page, D-81),
  `invites`, `claims`, `checks`, `jobRoles` (reading the job roles, D-72), `backOffice` (behind
  `requireStaff` only), `housekeeping` (the cron only).
- Job roles are rows in `job_roles` (D-72), never a list in code. A role's `value` is stored and
  never changes; its `slug` can, so links to a role's page come from the role (`role.slug`). Pickers
  offer `offeredRoles(roles, chosen)`: retired roles only where already chosen. The API checks a
  job's or profile's roles with `requireOfferedRoles`.
- Who reaches a salon is `salon_members` (D-11), kept from the business's team by `syncAccess` in
  `team.ts`, the only code that writes it (D-76). Billing and the team are the business's; a salon
  keeps only its own details. `salons.owner_id` and the salon billing columns are deprecated.
  Claimed means `isClaimed`/`claimed()` (made by its owner, or `claimed_at` set).
- Migrations: `bun db:generate -- --name <name>`; forward only, expand then contract.
- `latitude`/`longitude` on salons and jobs are set by the database (trigger `set_coordinates`, D-10) from
  `localities`/`postcodes`; never write them from code.

## Auth (`packages/auth`)
- Only this package imports Better Auth. No passwords. Rate limits come from the API's Cloudflare bindings.
- Two kinds of account (D-61). The way in decides the kind: `/phone-number/*` and "Lost your number?"
  are a job seeker's, email codes, Google and Apple a salon's (`kindOfPath`). Every `createAuth`
  for a sign-in is given that kind, and `scopedToKind` keeps Better Auth's lookups by email or
  mobile, and the accounts it makes, to it: email and mobile are unique per kind.
- Dev login (`POST /v1/auth/dev-login`, `{ kind }`) exists only locally.
- So does Log in as (`POST /admin/v1/users/{id}/sign-in-as`, then `POST /v1/dev/session` for the website):
  it makes a session row in `backOffice` and signs it with `signSessionToken`.
- Changes to how someone signs in go through audited `/v1/me` routes (D-12). The API answers 404 for Better
  Auth's own versions (`update-user`, `change-email`, session listing and revoking, `unlink-account`);
  add any new one to `HIDDEN` in `apps/api/src/routes/auth.ts`.

## Admin portal (`apps/admin`, `/admin/v1/*`)
- Every route starts with `requireStaff(c, permission)`; permissions are in `packages/shared/src/staff.ts`.
- Dangerous changes (`STAFF_CONFIRMED_ACTIONS`) need `requireConfirmation` (a staff passkey). Skippable only locally.
- Basic shadcn only. Never edit generated files in `packages/ui/src/components`.

## Website (`apps/web`)
- Two looks. The redesigned public pages are in the app's brand (D-63): bone, ink pills, teal for
  links and badges, Instrument Serif (`font-display`) only for a page's one big moment and never
  below 22px. They are the home page, `/jobs…`, `/salons…` with its claim pages (D-64, D-71),
  `/for-salons`, `/sign-in` (D-67), the pages of writing (help, terms, privacy, how we verify,
  why we built it, data sources: `DocPage` in `components/brand/doc-page.tsx`, D-70) and the
  pages an email's link opens (`/endorse/…`, `/invite`, `/claim/verify`: `FormPage` in
  `components/brand/form-page.tsx`, D-71)
  (`publicFrame` in `lib/frames.ts`, with the header and footer in
  `components/brand/public-frame.tsx`), and the job seeker's share page (`/p/<code>`, D-60, its own
  frame). Build them from `components/brand/` (`pill()`, `JobCard`, `SalonCard`, `Overline`,
  `RowBox`, `SoftTile`, `Facts`, `StoreBadges` (the official badges, never redrawn), and
  `BrandField`/`BrandTextArea`/`BrandSelectField`/`BrandCheckbox`/`BrandNotice`/`BrandError`
  for forms, `BrandDialogContent` for a dialog…) and the tokens in
  `styles.css`. The salon area is shadcn in the brand's colours (D-77): its theme in `styles.css`
  maps shadcn's tokens to the palette, so its pages use shadcn's components and tokens
  (`bg-primary`, `text-muted-foreground`, `border`) and get teal, ink and hairlines; its frame may
  use the brand tokens too. Every other page, the account area included, is plain shadcn with the
  default theme and never uses the brand tokens, until Matt has it redesigned; a page that is
  joins `publicFrame`. A piece on pages of both looks (the claim form, the 404 page) picks with
  `useBrandFrame()`.
- The brand's palette is the one written at the top of `styles.css` (D-75): bone neutrals, teal in
  its four strengths, rose as the one warm accent, green/red/amber only for a status. No other
  colour and no hex in the markup; a hover on white is `teal-tint`, a teal link's is `teal-dark`.
- A salon's calls to action ("Post a job", "Add your salon") come from `lib/salon-cta.ts`, by who is
  signed in: a salon's account goes straight there, never to sign in; signed out, the salon
  sign-in; a job seeker's account gets none (D-61).
- To let people reach us, open the contact form (D-66): `<ContactLink subject="billing">` or
  `useContact()?.open()`, or link to `?contact=<subject>`. It takes the page's look by itself.
- The salon area (`/employer`, D-20) has its own frame, `components/salon-shell.tsx`: shadcn's inset
  sidebar (Radix, like every component in `packages/ui`) on the bone ground instead of the site's
  header and footer, marked `data-salon-area` for its theme (D-77). New salon pages go in its
  sidebar: across all salons under Hiring, or one salon's under its name. Their title is
  `PageHeader`'s (set in the serif there), and they start at the page's left edge, on a wide screen
  too (the shell's `max-w-6xl` column isn't centred): a form keeps a
  readable `max-w-3xl`, never `mx-auto`. A page with several parts (settings, mostly) splits them
  into `PageTabs` (`components/page-tabs.tsx`) rather than stacking every card. An applicant's
  profile is always `ApplicantProfile` (`components/applicant-profile.tsx`), wherever it shows:
  add to it rather than writing another summary of them.
- A table in a card goes in `<CardTable>` (`components/card-table.tsx`), not `<CardContent>`: its rows
  run the card's full width and the card ends one row's padding after the last row.
- Public pages are server-rendered with canonical tags, titles, descriptions and JSON-LD (D-07).
- Links to public pages come from `packages/shared/src/urls.ts`. A state in an address is its name
  (`victoria`); its old code still reads and 301s (D-74).
- Job roles come from the root route (`useJobRoles()` in `lib/job-roles.ts`; `roleLabel` and
  `roleSlug` outside components), never from code (D-72).
- Nothing preloads on hover by default (`router.tsx`): some page reads have effects (opening an
  application marks it viewed) and the account and salon areas don't need to be instant. Links for
  browsing public jobs and salons opt in: `<Link preload="intent">`, `<AppLink preload>`.
- Pages change in one step (D-57). Anything around a page (a menu's highlight, breadcrumbs, the
  frame or width) follows the page on screen, `useShownPathname()`, not the address
  (`useLocation()`, `Link`'s `activeProps`). A layout reads its data in a `loader`, never in
  `beforeLoad` (which runs before every loader): pages under the salon area read it with
  `useSalons()` / `useSalon()`, or await `parentMatchPromise` alongside their own requests.
- The salon area works in one business at a time (D-76): `?business=`, else a salon in the path or
  `?salon=`, else the `ss_business` cookie, else the first (`businessFor` in `lib/salon-area.ts`).
  A page about one business (its lists, team, billing) reads in its loader with `forBusiness`, which
  starts with the cookie's guess alongside the layout and reads again only if the layout chose
  another. Emails link to a business's team or billing with `?business=biz_…`.

## Mobile app (`apps/mobile`)
- It ships on iOS and Android: check a new screen on both (`npx expo run:android` on the emulator).
- Job roles are `useUser().jobRoles` (D-72), never a list in code.
- A salon account works in one business at a time (D-76): `useSalons()` gives its `salons`, and
  `allSalons` for every business. A screen about one salon calls `useEnterSalon(salonId)`, which
  moves you into its business (how a notification opens in the right one); a business's team and
  invites take `businessOf(salonId, allSalons)`.
- Header buttons: `HeaderTextButton` for words (Save, Cancel), `useToolbarIcon` for a `Stack.Toolbar`
  icon (`components/header-items.tsx`). On Android `Stack.Toolbar` draws only image icons, so a bare SF
  Symbol name or label shows nothing there.
- Icons by concept from `components/icon.tsx` (SF Symbol and Material Symbol), never a bare SF name.
- Pull to refresh is `PullToRefresh` (`components/pull-to-refresh.tsx`), never React Native's
  `RefreshControl`, with `<RefreshBadge refreshing={…} />` first in the scrolling content (in a
  FlatList's header, with `inset` = the list's top padding): iOS draws only a bare spinner, so the
  badge is ours there. `Screen` does both.
- Switches are `components/switch.tsx`, never React Native's own: it colours Android's thumb and track
  so they show on a card in light and dark.
- Native config changes go in `app.json`, `app.config.js` or `plugins/`, never in the generated
  `ios/` or `android/` (D-14).
- Keyboards: `KeyboardAvoidingView` with `behavior="padding"` on both platforms (React Native 0.88
  draws Android edge to edge, so the window no longer shrinks for the keyboard and `adjustResize`
  does nothing), and under a stack header `keyboardVerticalOffset={useKeyboardOffset()}`
  (`hooks/use-keyboard-offset.ts`: the header's height on Android, 100 on iOS). `Screen`,
  `SetupScreen`, `Chat` and the Apply screen do this already. A sheet whose last field is a long
  text (Apply, Contact us) uses its own scroll view instead: `automaticallyAdjustKeyboardInsets` on
  iOS (the padding only on Android), and Contact us scrolls to the end as the message changes so
  each new line stays above the keyboard. Android has only
  `keyboardDidShow`/`keyboardDidHide`, never the `keyboardWill*` events.
- Dates are `components/date-field.tsx`: on Android it mounts `@expo/ui`'s picker dialog only while
  open (mounted all the time, the dialog sticks).
- Android's own colours (alert buttons, ripples) come from `plugins/android-theme.js` (`colorAccent`
  in the light and dark themes); a change needs `npx expo prebuild` and a rebuild.
- Settings-style lists (a salon, Account) are `MenuGroup` and `MenuRow` (`components/menu.tsx`): an
  overline label, hairline box, leading icon in brand, value or switch on the right. A few actions on
  one item are `showActions` (`lib/action-sheet.ts`): an action sheet on iOS, a dialog on Android
  (two actions at most there). A number to stand out is `StatRow` (`components/stat-row.tsx`).
- Lists of rows go in a `Card` with `{ padding: 0, gap: 0, overflow: 'hidden' }` and a `RowDivider`
  between rows (`components/swipe-row.tsx`); rows carry their own padding. Chip bars run to the
  screen's edges (`marginHorizontal: -Spacing.four`, `paddingHorizontal: Spacing.four` inside).
- Locally the "Development only" sign-in buttons sign in as the seeded job seeker or salon owner, or
  start a fresh job seeker at setup (`POST /v1/auth/dev-login`). "Text me a code" sends a real SMS
  to `TWILIO_LOCAL_REDIRECT`; email codes go to Mailpit.
- The app builds with React Compiler: in a worklet, a shared value passed in as a prop is read and
  written with `.get()` and `.set()`, never `.value` (the compiler would read `.value` while
  rendering to memoise on it, and Reanimated warns "Reading from `value` during component render").

## Job seeker profiles (D-13)
- Who may see or contact a profile is `salonAccessTo` in `packages/shared/src/rules.ts`; contact caps are
  `CONTACT_LIMITS`. Salons get `contact: { message, phone }`, never an address or number in a profile:
  messages go through us (reply-to the sender) and the number is revealed by request, both recorded.
- A salon the job seeker blocked (D-28, `seeker_hidden_salons.blocked_at`) sees only their applications:
  `salonAccessTo` gives it no messages and no number. Showing the profile to it again unblocks it.
- A job seeker the salon blocked (D-81, `salon_blocked_seekers`): neither writes and they can't apply.
  Never tell the job seeker they're blocked.
- Words people write go through the filter (D-81, `isObjectionable`) in their zod schema: a new field
  everyone reads takes `okInPublic`, one sent to a person `okInPrivate`.
- Share pages and anything they return leave out the surname, postcode, work rights, pay and contact details.
- The number salons see is the account's verified mobile. `seeker_profiles.phone`, `pay_expectation`
  and `qualifications` are deprecated: never read or write them.
- Qualifications are `seeker_education` rows; a qualification check names its entry (`education_id`).

## Verification (D-03)
- Never store ID images or document numbers after a decision. Certificates and ID photos (D-80) live in the private bucket only until reviewed: every path that ends a check or a person deletes them (`evidenceOf` gives both of an ID check's files).
- A visa's right to work is My VEVO (D-08): never ask for a visa grant or passport number. Whether an
  email came from Home Affairs is `homeAffairsEmail` (`packages/shared/src/my-vevo.ts`), from the
  first `Authentication-Results` only (Cloudflare's); mail it refuses is bounced, never kept.

## Files
- Uploads are judged by their bytes (`storeUpload`), get unguessable names, and are never overwritten.
- A salon's pictures are `logo_key` and `hero_key`; anything that deletes a salon deletes both files.

## Claims (D-04, D-22)
- Codes and links only ever go to the email, mobile or landline already on the listing, never to details the
  claimant gives, and are shown masked. How a listing can be claimed is `claimMethods` in `rules.ts`.

## Tests
- Real Postgres, parallel, shared database: create your own rows with unique values; never change others'.
