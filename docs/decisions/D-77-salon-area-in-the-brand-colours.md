# D-77 The salon area in the brand's colours, starting with its frame

**Status:** Accepted and built (2026-12-16): the frame, then a review of every page. Not yet
deployed. Amends D-20 and D-63's "the account and salon areas stay plain shadcn".

**Problem.** The salon area (`/employer`, where salons post jobs and hire) was shadcn with its
default theme: kaybee's blue, cool greys, a plain grey sidebar. Matt found it "very techy" and asked
to keep it shadcn but give it "a bit more character", in the brand kit's colours, starting with the
frame and the sidebar.

## Decision

- **Still shadcn, in the brand's colours.** The area keeps shadcn's components and layouts; only
  the theme changes, in `styles.css`, while the area's frame is on the page (`data-salon-area`, set
  on the whole page so menus, dialogs and the phone's sidebar take it too):
  - teal where shadcn had blue: buttons, badges, ticks, focus rings, the page you're on;
  - warm ink (`stone-900`) for type, `stone-500` for quieter type, `hairline` for borders;
  - white cards and sheets, `bone-muted` for quiet fills, `teal-tint` for a hover on white.
  The public pages' main action is an ink pill; here buttons are teal, because shadcn has one
  primary colour for buttons and accents alike, and teal is the salons' colour (their tiles and
  initials). One line in `styles.css` (`--primary`) changes it.
- **The frame.** The sidebar is on the bone ground and the page is a white sheet beside it, with a
  hairline edge (shadcn's inset sidebar). At the top, the teal S and "Salon Staff", the business
  switcher (when you're on two or more) with the business's initials on teal, and Post a job as a
  full-width teal button, its corners those of the switcher above it (not a pill: nothing else in
  the area is round). Group labels are the brand's small overline. A row is ink with a quieter
  icon; a hover is ink at 5% on the bone, as in the public header; the page you're on is teal on
  `teal-soft`. Counts (unread messages, requests to pay) are teal pills, as on the public header's
  Inbox. Each salon shows its logo, or its initials on `teal-soft`. The account at the bottom has the
  salon account's teal initials, and its menu adds Help and Contact us (the contact form, D-66). On a
  phone the teal S sits beside the menu button.
- **The pages, reviewed for the people using them** (same day). Matt: salons are hairdressers,
  "pretty savvy" but not technical, and he'd "rather simplicity". Still shadcn's layouts, with:
  - plain words: "Hi" and your first name on Overview, "Messages to answer", "Job type", experience spelt out
    ("5 years' experience"), the verification score as "85/100" with a bar and the checks passed in
    words, never "WR" or "QL" (D-52);
  - no keyboard hints on screen (the keys still work, D-40) and no IP addresses on Account;
  - Applicants: the stages as tabs across the top, as on Jobs, and columns that drop out by the room
    beside the sidebar, so the list never scrolls sideways. An applicant opens in a column beside
    the list on a wide screen (80rem and up; the list narrows, nothing is under it, their row is
    tinted), a sheet over it on a narrower one, with arrows and close in its top bar;
  - an applicant's profile is the same wherever a salon sees one (`components/applicant-profile.tsx`):
    beside the applicants list, on an application's page, beside a conversation and on their
    profile's own page. Who they are, with Message, Show number and "Full profile"; then the
    application, always in view and never folded, as it's what you act on (the job and its stage,
    the next step, Not progressing, "Move to…" any stage, their cover note, their other
    applications); then the rest in sections that fold, all open at first: about them (experience,
    where they live, work rights, what they're after, when they can start, days, travel, pay,
    Instagram, their bio), verification, portfolio, skills, where they've worked, qualifications
    and endorsements. A folded section stays folded for the next applicant (kept in the browser).
    What the list or conversation knows shows at once and the rest loads beside it, which counts
    as a profile view (D-43) as opening their profile always has. The job seeker's own preview of
    their profile keeps its two-column card (`ProfileView`), built from the same parts;
  - a job's page says where it's up to on one line under its title ("Live · until 3 Jan 2027 ·
    Free listing"), what it is on the next; live jobs are listed ending soonest first, so "Live
    until" reads in order; a salon's page drops its stray ABN badge (it's in Salon details);
  - the same words everywhere: "Under a year" or "5 years" for experience, never "0 years";
    "Looking for" for the roles they're after; "Full profile"; Messages' title in the serif, and
    no ⌘↵ on Send (it's in the button's tooltip);
  - each stage has its colour wherever it shows (`StageBadge`), from the brand's colours for how
    something stands (D-75): New in teal, Viewed plain, Shortlisted and Interview in amber (on
    their way), Hired in green, Not progressing in red;
  - an AI catch-up (D-30) is a card of its own with a purple to green border and a faint wash of
    the same, its sparkle in the purple: outside the brand's palette (D-75), for the AI only, at
    Matt's request. Its top line (sparkle, "AI catch-up", who asked and when, the fold, delete)
    sits on one centre line;
  - a conversation is organised by what each part is for: who it's with along the top, with
    Profile (when their profile isn't beside it) and Close conversation (in a "⋯" menu on a phone);
    the messages; then the composer with only what helps you write, Quick replies and Catch me up,
    beside Send. The stage moved out of the composer to the application in their profile, where
    the next step is; the conversation open in the list is teal-soft, as the sidebar's current
    page, so it never looks like the row under the pointer;
  - Post a job in sections (the job, pay, where, the ad), with the rarer settings (experience,
    qualification, what the ad shows, who's emailed) folded under "More options";
  - a jobs table says "Live" only when it mixes statuses and lists live jobs first; a job's buttons
    are Edit, View ad, then Close job, which asks first;
  - every page's title in the brand's serif (Instrument Serif, as on the public pages), and every
    page starts at the same left edge: the forms (Post a job, Edit job, Salon details, Add a salon)
    keep a readable width but no longer sit centred, nor does the shell's column (`max-w-6xl`) on a
    wide screen;
  - the settings pages in tabs (`components/page-tabs.tsx`: underlined, the open one in `?tab=`),
    one part at a time: Your account (Your details, with deleting it last; Signing in; Devices),
    Salon details (Details, Photos, Salon page), Team (People, Invites waiting; owners invite
    from an "Invite someone" dialog by the title, and each person's "⋯" menu says what it does:
    "Change role…", "Remove from team…" or "Leave the business…", which asks first) and Billing (Payments,
    Prices, and Business name for owners). Your account drops its list of your salons (the
    sidebar, the switcher and Team show them), and your photo changes in one step, as a salon's
    logo does;
  - Billing lists what you've paid (a checkout abandoned, expired or declined charged nothing, so
    it's left out), with one Invoice link; "Directory listing" is "Your salon's page"; shorter notices and intros.

**Why.** One brand across the app, the public site and the salons' own workspace, without
redesigning every page at once: shadcn's tokens carry the colours into every page, and the frame,
which a salon sees on every page, carries the character.
