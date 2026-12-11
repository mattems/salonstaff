# Salon owner pages: wording review (2026-12-11)

Every page a salon owner or manager sees, read for wording: headings, labels, helper text, empty
states, errors, confirmations, emails and pushes. Fixed means changed in this pass; Left says why.

**Pages checked.** Website: `/employer` (Overview), Jobs, Post a job, a job, Edit job, Applicants
(list, board, side panel, move dialog), Messages (and a conversation), a salon's Overview, Team,
Billing, Salon details, Your account, Add a salon, claiming a listing (`claim-flow`,
`/claim/verify`), `/invite`, `/for-salons`, Salon sign in, an application and a profile. App (salon
side): Jobs, Applicants, Messages and Account tabs, a job, an application, a profile, a
conversation, Settings (salon topics), For salons. API: error `detail`s salons can see (the website
and app show the detail, not the hint), the new applicant, withdrawn, reply, invite, claim and new
owner emails and pushes.

## Across the salon side
- Page intros explained what the page is ("Every job at your salons. Open one to edit it…"). Fixed:
  dropped on Jobs, Applicants, Messages, Edit job, Salon details and the Overview's cards.
- "Post your first job: it goes live straight away" was wrong for a salon without a listing. Fixed:
  "Post your first job to start getting applicants."
- Listings were "listing credits", "credits" and "a listing" on one page. Fixed: "listings" everywhere
  a salon reads it ("2 listings left", "You need a listing to publish this job"). Admin and API docs
  still say credits.
- No page is called a dashboard, but claiming said "Go to your dashboard". Fixed.
- Hiding pay or the minimum experience: four wordings between website and app. Fixed: "Hide the pay on
  the ad", "Hide the minimum on the ad".
- The applicant's note was "Cover note" on the website and "Their note" in the app. Fixed: "Cover note".
- ABN badge mixed "checked" and "verified". Fixed: "ABN verified", "ABN being checked", "ABN not
  verified", "ABN not checked yet".

## Website
- **Overview.** The fourth number was "Salons" with several salons and "Drafts" with one. Fixed:
  always Drafts, opening the Drafts tab.
- **Jobs.** Every empty tab said "Nothing here". Fixed: "No drafts", "No ended jobs"…
- **Post a job.** Helper under Salon cut. "About the role" hint shortened.
- **A job.** "Live until 3 Jan (free period)" showed the raw payment code. Fixed: "free launch period",
  "a listing you bought", "added by Salon Staff". Empty applicants said "We'll email you"; it may be
  a push. Fixed: "We'll let you know when someone applies."
- **Applicants.** Needs action empty: "Everyone has been decided on and all replies are read…".
  Fixed: "You're all caught up". Move dialog and the keyboard hint shortened. Left: the row's "To
  decide" for a viewed applicant (a to-do, not a stage name).
- **Messages.** The empty thread, AI catch-up note and the line under Show number cut to one line
  each. "Hasn't applied to your salon" is "Hasn't applied to you", as in the app.
- **Salon overview.** "Business" card holds only the ABN: now "ABN". "Not in the directory: your jobs
  show without a link…" is "Not in the directory".
- **Billing.** Payment notice is one line.
- **Salon details.** Directory listing explanation is one line.
- **Team.** Intro and invite card one line each. Left: removing someone uses the browser's confirm,
  unlike the rest of the area.
- **Your account.** Name, photo and delete descriptions shortened.
- **Add a salon.** Every step's explanation cut to a line.
- **Claiming.** Pending and "already managed" notices shortened; "Confirm you run this business" as
  everywhere else; the confirmed claim no longer promises a launch period. Left: the agreement dialog
  and code hints (D-04, D-36: they're there on purpose).
- **Profile page.** Its applications said "Submitted"; the salon side says "New". Fixed.
- **For salons.** The description hardcoded $49 and $29. Fixed: from `PRICING`.

## App (salon side)
- Jobs: "Nothing ended" is "No ended jobs"; empty line shortened.
- Applicants: "Nobody here" is "Nobody at this stage".
- Application: the caption under the status cut (the picker asks "Tell {name}?" anyway).
- Job: the switches lost their helper lines.
- Account: a suspended salon showed "suspended" in lower case. Fixed. Caption shortened.
- Settings: the salon footnote and the "New applicants" description shortened.

## Emails and errors
- New applicant: "Someone applied… Their profile and contact details are waiting for you." Fixed: its
  text names them ("Jess S. applied for…"), as the withdrawal email already did. The subject stays
  "New applicant for {job}".
- Team invite email body is shorter.
- "Max pay must be at least min pay" is "Pay to can't be less than pay from", as the form says.
  "Not a web address" is "Enter a web address, like…".

## For Matt (bigger than wording)
- Done (D-55): the app's Applicants tab opens on **Needs action**, as the website does (D-40).
- Status changes, withdrawals and closing a conversation: Matt's request of 2026-12-11, built as
  D-51.
