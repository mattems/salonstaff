# Store listings: App Store and Google Play

_Drafted 2026-12-19, for version 1.0._ Paste from here into App Store Connect and Play Console, and
change this file first so both stores say the same. The answers follow `/privacy` and the terms; when
the app starts collecting something new, change `/privacy`, Apple's privacy label and Play's data
safety form together (STATUS.md, Launch).

The listing talks to job seekers first (docs/launch-checklist.md). It never says salons can search or
find profiles: they can't yet (D-13). It doesn't mention the ID check, which is off at launch (D-29),
or prices, which change.

## The words (both stores)

**App name / Play title** (30 characters):
```
Salon Staff – Hair & Beauty
```

**Subtitle** (App Store, 30):
```
Jobs for stylists and barbers
```

**Short description** (Play, 80):
```
Hair, barbering, beauty and nail jobs across Australia. Apply in a tap.
```

**Promotional text** (App Store, 170; can change without a new build):
```
Make one profile and apply in a tap. Hair, barbering, beauty, nail and lash jobs at salons across Australia, and you'll know the moment a salon replies.
```

**Keywords** (App Store, 100; commas, no spaces; words in the name and subtitle count already):
```
hairdresser,hairdressing,colourist,beautician,therapist,nail,lash,brow,apprentice,career,hiring,work
```

**Description** (both stores, 4,000):
```
Salon Staff is where hair and beauty people find their next job in Australia. Stylists, colourists, barbers, beauty therapists, nail and lash techs: make one profile, apply in a tap and chat with the salon in the app.

Looking for work
• Jobs near you: hair, barbering, beauty and nail jobs at salons across Australia, with the pay when the salon shows it.
• Apply in a tap: your profile goes with every application, so there's no CV to write each time.
• Chat with salons: know the moment a salon replies, and block or report a salon at any time.
• New jobs near you: while you're open to work, we tell you when a salon posts a job in your roles within the distance you'll travel.
• A profile that shows your work: your photos and portfolio, roles, experience, specialties, brands, availability and the pay you're after. Write with AI helps with your headline and about.
• Endorsements: ask the people you've worked with to vouch for you.
• Share your profile: one link with your photos, skills and experience, ready to send to any salon or put in your bio.
• You choose who sees it: Public, Salons only or Hidden, and you can hide it from any salon.
• Checked, so salons trust you: your mobile is verified, visa holders show their right to work with a VEVO email from Home Affairs, and our team checks your qualifications.

Free for job seekers.

Hiring for a salon
• Post a job and know the moment someone applies.
• See each applicant's work, experience and checks, and message them back.
• Every applicant has a verified Australian or New Zealand mobile and has confirmed they can work in Australia.
• Run your salons with your team: invite managers and work from one account.

No ads, and we don't sell your data
Salon Staff is owned and built in Melbourne. We don't show ads, sell your information or track you across other apps.

Questions? support@salonstaff.com.au
```

## Both stores: settings

| Field | Value |
|---|---|
| Category | Business (App Store secondary: Lifestyle) |
| Price | Free, no in-app purchases |
| Countries | Australia. (New Zealand too only if you want people moving over to find it: applying needs living in Australia.) |
| Support URL | `https://salonstaff.com.au/help` (open behind the holding page) |
| Marketing URL / website | Leave empty on Apple until the website comes off the holding page; Play's website field: `https://salonstaff.com.au` |
| Privacy policy | `https://salonstaff.com.au/privacy` |
| Support email | `support@salonstaff.com.au` |
| Copyright (Apple) | `2026 Studio 372 Pty Ltd` |

## App Store Connect

### Age rating
Answer what the app does, then override up to 16+, as the terms say 16 and over. Apple: an app
whose terms set a higher minimum age than the questionnaire's result "must override" to it.

| Question | Answer |
|---|---|
| Parental controls, age assurance | No |
| Unrestricted web access | No (the app opens only our own pages) |
| User-generated content | Yes (profiles, photos and job ads other people see) |
| Social media | No: Apple's definition is a feed or similar discovery of other people's posts; we have one-to-one messages and no feed. Our reading, not Apple's ruling. |
| Messaging and chat | Yes |
| Shared location | No: the app never uses the phone's location; people type a suburb. Required on every app by 12 Jan 2027. |
| Advertising | No |
| Medical or wellness, mature themes, dating, sexuality, violence, gambling, contests, loot boxes | None / No |
| **Override to higher age rating** | **16+** |

**Content rights:** "Contains, shows or accesses third-party content": Yes, with the rights to it
(salons' job ads and photos and job seekers' profiles, under the terms).

### App Privacy (the privacy label)
Tracking: **No**. Everything below is **linked to the user**, used for **App Functionality** (which
covers security and fraud prevention), never for tracking.

| Apple's type | What it is |
|---|---|
| Contact Info: Name, Email Address, Phone Number | The account; job seekers sign in with their mobile, salons with email |
| Location: Coarse Location | The suburb and postcode typed on a profile or salon (also **Product Personalization**: jobs near you). Never the phone's location. |
| User Content: Photos or Videos | Profile photo, portfolio, salon logo and cover, a photo of a certificate |
| User Content: Emails or Text Messages | Messages between job seekers and salons |
| User Content: Customer Support | Contact us (D-66) |
| User Content: Other User Content | Profile details, applications, endorsements, job ads, certificates sent as files |
| Identifiers: User ID | The account ID |
| Usage Data: Product Interaction | A salon opening a profile (counted for the job seeker, D-43) |
| Other Data: Other Data Types | Right to work (citizen, permanent resident or visa) |

Not collected: health, financial info and purchases (billing is on the website), contacts, browsing
and search history, diagnostics (no crash or analytics SDK), sensitive info, device ID, advertising
data. Face ID stays on the phone. Before the ID check is turned on (D-29), add the identity data:
by photos (D-80), add "a photo of their ID and a selfie holding it" to Photos or Videos, and "identity
documents (seen by our staff, deleted once checked)" to Other Data Types.

### App Review Information
Tick **Sign-in required**. User name: the review mobile (`APP_REVIEW_MOBILE`, `+61…`); password: the
review code (`APP_REVIEW_CODE`). Contact: your name, mobile and email. Notes:
```
Salon Staff is a jobs app for hair and beauty workers in Australia, with two kinds of account.

To look for work: tap Get started, then Looking for work. Enter the mobile from the user name field, tap Text me a code, then enter the password as the code.

To hire: sign out from the Profile tab, tap Get started, then Hiring for a salon. Enter appreview@salonstaff.com.au, tap Email me a code, then enter the same code. No text or email is sent for either account.

Report and block (guideline 1.2): open a conversation with a salon and tap More (top right): Report and Block are there. Reports go to our staff, who look at them within 24 hours.

Deleting an account (5.1.1(v)): Profile → Settings → Delete account.

The app has no purchases.
```
Before submitting, set up both review accounts as testflight.md says (a profile, and a salon with a
job), and keep the three secrets set until **both** stores have approved the build.

## Google Play Console

### Store settings
App category **Business**; tags: the closest to jobs and careers Play offers. Contact details: email
`support@salonstaff.com.au`, website `https://salonstaff.com.au`.

### App content
| Section | Answer |
|---|---|
| Privacy policy | `https://salonstaff.com.au/privacy` |
| App access | All or some functionality is restricted. Two sets of instructions, with the notes above: the review mobile and code (Looking for work), and `appreview@salonstaff.com.au` and the code (Hiring for a salon). Play may review again at any update, so these must keep working while a review can happen. |
| Ads | No ads |
| Content rating (IARC) | Category: all other app types. Violence, sexuality, language, drugs, gambling: none. Users interact: yes. Shares the user's location with others: no. Digital purchases: no. Unrestricted internet: no. |
| Target audience | 16–17 and 18 and over. Appeals to children: no. |
| Data safety | Below |
| Government app, financial features, health, news | No / none |
| Account deletion | In the app: Profile → Settings → Delete account. URL: `https://salonstaff.com.au/privacy#delete-account` |
| Advertising ID | Not used |

### Data safety
Collects data: **yes**. Shares data: **no** (our services process it for us, and salons see a
profile only because the person applied or chose its visibility, which Play counts as
user-initiated). Encrypted in transit: **yes**. People can ask for deletion: **yes** (in the app, on
the website, or by email).

| Play's type | Required or optional | Why |
|---|---|---|
| Location: Approximate location | Required | App functionality, personalisation (the suburb and postcode they type) |
| Personal info: Name, Email address, Phone number, User IDs | Required | App functionality, account management, fraud prevention and security |
| Personal info: Other info | Required | App functionality (right to work, experience and qualifications) |
| Photos and videos: Photos | Optional | App functionality (and, once the ID check is on by photos, D-80, fraud prevention and security: a photo of their ID and a selfie holding it, deleted once checked) |
| Files and docs | Optional | App functionality (certificates) |
| Messages: Other in-app messages | Optional | App functionality (with salons, and Contact us) |
| App activity: Other user-generated content | Required | App functionality (profile, applications, endorsements, job ads) |
| App activity: App interactions | Required | App functionality (a salon opening a profile) |
| Device or other IDs | Optional | App functionality (the notification token for pushes) |

### Graphics
App icon 512×512 PNG, feature graphic 1024×500 (no transparency), and 2–8 phone screenshots in 9:16
(1080×1920). All of them are in `apps/mobile/store/`: `play-icon-512.png`, and
`play-feature-graphic.png` with its source, `play-feature-graphic.html` (the brand's fonts and the
home page's stylist-at-basin photo, from the repo). To change the graphic, edit the HTML and render
it at 1024×500 with headless Chrome (`--window-size=1024,500 --screenshot`), after `bun install`.

## Screenshots
Apple: iPhone only (the app doesn't run on iPad), up to 10 a size. The required size is the 6.1"/6.3"
display (1206×2622): `apps/mobile/store/ios-medium/`, the 6.9-inch ones scaled down. The 6.9-inch
display (1320×2868, `ios/`) is optional; give it too, for the largest phones. Play: 9:16, 1080×1920
(`android/`). Take them from demo data, never a real person's profile. Taken 19 Dec 2026, in order:

1. Jobs (the Jobs tab)
2. A job ad, with its pay and Apply (Willow & Ash, Senior Stylist)
3. A conversation with a salon
4. The Profile tab, with its numbers
5. Your profile, at the portfolio
6. Visibility and sharing: the share link and its QR code
7. Verification, with the checks passed
8. For salons: the applicants of a job (Willow & Ash, Senior Colourist)

To retake them: the job seeker is Jess Harper (`jess.harper@salonstaff.test`) in the local database;
the salon side is Willow & Ash's second owner (`owner2@`, "Hannah Moore"). Sign in with the API's
dev-login and the `salonstaff://dev-sign-in?token=…` link, never an SMS code (local texts go to a real
phone). Start Metro with `EXPO_PUBLIC_SITE_URL=https://salonstaff.com.au` so the share link reads
salonstaff.com.au. Photos are from Unsplash (free licence): Jess `IF9TK5Uy-KI`, the portfolio
`W6cwaL7PMSw`, `KBoUUqE97r8`, `TETR8YLSqt4`, `_0acJIzFw-0`; Willow & Ash's cover is the home page's
stylist-at-basin photo. Android: `adb shell wm size 1080x1920` for 9:16, System UI demo mode for a
clean status bar, and the app set to Light in Settings. Both stores refuse transparency: flatten
with `magick in.png -background white -alpha remove -alpha off out.png`. For the 6.3-inch size:
`magick in.png -resize x2622 -gravity center -crop 1206x2622+0+0 +repage out.png`.

## Before submitting
- Keep "Free job listings" on while a build is in review. App Review can reject a pointer to buying
  outside the app (guideline 3.1.1), and with listings paid for, three places in the salon side say
  to pay on the website: the job form's note (`components/job-form.tsx`), publishing a job without
  a listing, and an owner's payment requests (`hire/job/[salonId]/[id].tsx`). The invite screen's
  "Can pay for jobs" no longer says "on the website" (2026-12-20).
- The licensed welcome video (launch-checklist.md §2).
- Apple's Social Media and Shared Location answers are our reading of Apple's definitions; ask App
  Review if a reviewer questions them.
