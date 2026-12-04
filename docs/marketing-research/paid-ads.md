# Paid ads for Salon Staff (AU): research, Dec 2026

Scope: reach AU hair & beauty pros (job seekers) and salon owners on A$500/month.
Conventions: **[src]** = sourced fact; **[INF]** = my inference. "$" without a code in a source = probably USD, flagged.
FX assumption for conversions: A$1 ≈ US$0.65 [INF, check the current rate]. Benchmarks are mostly US/global vendor data. Treat them as rough, and replace them with your own numbers after 2–4 weeks of spend.

---

## 0. Things that change the plan

- **Meta's Employment Special Ad Category (SAC) is NOT mandatory in Australia.** I found no evidence that it was expanded to AU. Meta's own pages say self-identification is required for "advertisers in the United States, [or] targeting the United States, Canada, or certain parts of Europe". Dates: US 4 Dec 2019, Canada 3 Dec 2020, Europe 7 Dec 2021. Advertisers elsewhere must still pass the SAC field in the API, but **can opt in or out** of the restrictions. [src: https://developers.facebook.com/docs/marketing-api/audiences/special-ad-category, https://transparency.meta.com/policies/ad-standards/, https://wevion.ai/en/blog/meta-special-ad-categories/]. The brief's premise (that it was "expanded beyond US/Canada") holds only for Europe (2021), not for AU.
- **Google** employment targeting limits also apply to **US & Canada only**. [src: https://support.google.com/adspolicy/answer/16700442]
- **TikTok's** HEC (housing/employment/credit) SAC applies to advertisers in or targeting **US/Canada only** (page updated Apr 2026). [src: https://ads.tiktok.com/help/article/list-of-targeting-restrictions-for-special-ad-categories?lang=en]
- **AU under-16 social media ban (in force 10 Dec 2025):** covers Facebook, Instagram, Threads, Snapchat, TikTok, X, YouTube, Reddit, Kick and Twitch. Pinterest is exempt. Under-16 apprentices can't be reached on those platforms. [src: https://www.esafety.gov.au/social-media-age-restrictions, https://aljazeera.com/news/2025/12/9/australias-social-media-ban-for-young-people-takes-effect]. TikTok: "ads will not be delivered to audiences under 16" in AU. [src: https://ads.tiktok.com/resources/help/article/about-advertising-to-people-under-the-age-of-18]
- **Meta teen ads (16–17):** only age and location can be used to target them, with no gender (global policy, Jan 2023, **older than 2025, re-check**). [src: https://about.fb.com/news/2023/01/age-appropriate-ads/]
- **AU anti-discrimination law:** the Age Discrimination Act 2004 s.50 makes discriminatory *advertisements* unlawful. The Sex Discrimination Act and state Acts have similar rules. [src: https://www.legislation.gov.au/C2004A01302/2024-12-11/2024-12-11/text/original/epub/OEBPS/document_1/document_1.html]. [INF, not legal advice] The statute covers ad *content*, and I found no AU case law on *targeting*. Even though Meta doesn't force the SAC in AU, don't narrow job ads by age or gender. Targeting by occupation or interest is the safe lever.

---

## 1. Meta (Facebook + Instagram)

**Employment SAC: what it removes where it applies** [src: Meta dev docs above; https://www.jonloomer.com/special-ad-categories-meta-ads/; https://boostpoint.com/meta-special-ad-category/]
- Age fixed at 18–65+. Gender: all. No postcode/ZIP. Locations need a minimum 15 mi (US/CA) or 15 km (EU) radius around city/address/pin. No location exclusions.
- Detailed targeting: limited approved list. No demographic or behaviour targeting, no exclusions.
- Lookalikes: unavailable. Saved audiences: unavailable. Custom audiences: allowed, but must not discriminate.
- Advantage+ audience: now usable with SACs, per Jon Loomer and Wevion (date unconfirmed).
- Instant forms can't ask for age, gender or location.

**Does "create your profile, get hired" count as an employment ad?** Meta defines one as an ad that "promotes or directly links to an employment opportunity", and lists **job boards / aggregation services**, job fairs and apprenticeships as examples. Career advice and company ads with no openings don't count. [src: https://boostpoint.com/meta-special-ad-category/, Jon Loomer]
- [INF] Yes: an ad for a jobs marketplace counts where the rule applies. **In AU (and NZ, also not listed) it isn't enforced.** Meta's ad-review classifier may still label the ad (detection moved to "multimodal" in 2026 per one vendor blog, unconfirmed: https://dhruboduti.com/blog/metas-expanded-special-ad-category-enforcement-in-2026-what-changed-for-housing-employment-and-credit-ads). If it does, choose "None/opt out" for AU-only targeting.

**What you can target in AU (no SAC):** location down to postcode/radius, interests (hairdressing, cosmetology, barbering, beauty therapy, nail art, lashes, etc.), custom audiences (site/app visitors, email list), lookalikes, Advantage+ audience.
- Meta removed detailed-targeting *exclusions* in Jan 2025. [src: https://developers.facebook.com/blog/post/2025/01/21/removal-of-detailed-targeting-exclusions/]
- More interests were retired or merged from mid-Jan 2026 (weak source: LinkedIn). [src: https://www.mediapost.com/publications/article/408262/]
- Job-title targeting: availability is unconfirmed, so check it in Ads Manager.

**Benchmarks**
| Metric | Value | Scope | Source |
|---|---|---|---|
| CPM | A$11.04 avg (FB) | AU, 2025 | https://advisible.com.au/?p=31316 (1 Jul 2025) |
| CPC | A$1.15–3.20 (FB), A$1.10–3.00 (IG) | AU, 2025 | same |
| CTR | ~2.8% | AU | same |
| CPA (lead gen) | A$20–50 | AU, all industries | same |
| CPM median | ~$13.41 12-mo avg; Nov 2026 spike $37.07 (Q4 seasonality) | AU, Dec 2025–Nov 2026, currency unclear | https://www.superads.ai/facebook-ads-costs/cpm-cost-per-mille/australia |
| CPC | ~$1.00 avg | AU, currency unclear | https://www.superads.ai/facebook-ads-costs/cpc-cost-per-click/australia |
| Lead campaigns, **Career & Employment** | CTR 3.52%, CPC $0.73, CVR 5.38%, **CPL $12.30** | US-centric, 2026 report | https://localiq.com/blog/facebook-advertising-benchmarks/ |
| Lead campaigns, **Beauty & Personal Care** | CTR 1.35%, CPC $2.97, CPL $50.91 | same | same |
| Lead campaigns, all industries | CPC $1.80, CVR 8.54%, CPL $27.39 | same | same |
| Median cost per job applicant (Meta, SAC) | $13.88 | US, 891 campaigns, recruitment vendor | https://boostpoint.com/meta-special-ad-category/ |
| App install CPI median | ~11.63 avg (range 6.70–28.42); "Software dev" 4.39 | AU, Meta, currency unclear | https://www.superads.ai/facebook-ads-costs/cost-per-app-install/australia |

**Minimum budgets:** Meta's commonly cited floor is about US$1/day for impression-billed ads and about US$5/day for conversion-optimised ones. The real AUD floor appears in Ads Manager. [src: https://cropink.com/minimum-budget-for-facebook-ads]. For a lifetime budget, the floor is the daily minimum × days.
- [INF] At A$8/day Meta can't get out of the "learning phase" (about 50 conversions/week). Optimise for a higher-volume event (landing-page view or sign-up start) or run Advantage+ broad. Expect noisy data.

---

## 2. TikTok (AU)

- **Minimums** (TikTok help, "$", no currency stated, likely USD or equivalent) [src: https://ads.tiktok.com/help/article/budget?lang=en]:
  - Daily: campaign > $50, ad group > $20.
  - Lifetime: campaign > $50. Ad group floor = total days × $20 (31 days = $620).
  - [INF] You can set the campaign budget to "no limit" and control spend at ad-group level. Then the real floor is $20/day ≈ **A$31/day ≈ A$930/month**, which is over the whole budget. A 5–7-day burst (~A$150–215) is possible.
  - Recommended: $100+ for conversion campaigns, $200+ for app installs. [src: https://ads.tiktok.com/resources/help/article/budget-best-practices?lang=en]
- **Spark Ads:** boost an organic post (yours or a creator's).
  - The creator turns on ad authorisation and generates a code for one video, valid for 7, 30, 60 or 365 days. You paste the code into Ads Manager; up to 20 codes can be batch-authorised. [src: https://ads.tiktok.com/help/article/spark-ads-creation-guide?lang=en, https://help.archive.com/en/articles/11019419-creating-spark-ads-on-tiktok-ads-manager]
  - Spark CPM is about $5–10 vs $4–8 for standard in-feed. Creators typically charge **+20–30%** of the post fee for Spark authorisation. [src: https://influee.co/au/blog/tiktok-ads-cost, 24 Jul 2026]
- **CPM/CPC:**
  - AU CPM ~$8.50–17.00, CPC ~$1.35–2.10 (2026, currency unstated). [src: https://megadigital.ai/en/blog/how-much-do-tiktok-ads-cost/]
  - Global: TikTok CPM rose 16% in 2025 to $13.26, vs Meta $14.19. [src: https://influee.co/au/blog/tiktok-cpm]
  - Sydney agency: avg CPC $1, CPM $9.16. [src: https://www.webtonic.io/locations/sydney-tiktok-ads]
- **Employment restrictions:** none specific to AU. The HEC SAC applies to US/Canada only. The general anti-discrimination ad policy applies everywhere. [src: https://ads.tiktok.com/help/article/tiktok-anti-discrimination-ad-policy]
- **Reach:** 10.9M AU adults 18+ (TikTok ad tools, late 2025), +13.9% YoY. [src: https://datareportal.com/reports/digital-2026-australia]

---

## 3. Google Ads

- **Keyword CPCs** ("hairdresser jobs", "beauty therapist jobs", "barber jobs near me", "hairdressing apprenticeship"): **I found no published AU figure**. These need Keyword Planner in a Google Ads account (free; set location to Australia).
  - Proxies:
    - "jobs near me" est. $1.50–2.50, "job openings" $1.00–2.00 (US-ish, blog estimate). [src: https://megadigital.ai/en/blog/google-ads-for-recruiting/]
    - Career & Employment search ads (2026 report, US-centric): CTR 5.88%, **CPC $5.81**, CVR 3.05%, **CPL $67.36**. Beauty & Personal Care: CPC $4.62, CVR 10.35%, CPL $39.25. All industries: CPC $5.42, CPL $66.69. [src: https://localiq.com/blog/search-advertising-benchmarks/]
    - AU average search CPC across industries: A$2–4. [src: https://digital8.com.au/how-much-does-running-google-ads-cost-in-australia/]
  - [INF] Long-tail job-seeker queries ("barber jobs Geelong") are probably A$0.80–2.50, because the auction is set by aggregators. Employer-intent queries ("advertise hairdresser job") probably cost more.
- **Who you bid against (AU recruitment search, Nov 2026, share of clicks):** Indeed 31.1%, Jora 24.6%, Jooble 6.5%, Jobeka 4.6%, SEEK 2.7%. [src: https://www.adthena.com/?p=30797]. [INF] Aggregators bid broadly on "X jobs" terms, so generic terms are contested and long-tail/local ones less so.
- **Employment ad policy:** restrictions (no age, gender, parental/marital status or postcode targeting) apply to US & Canada only. **AU unrestricted.** [src: https://support.google.com/adspolicy/answer/16700442]
- **App campaigns:** Google says daily budget should be **≥50× target CPI** (tCPI) or ≥10× target CPA. [src: https://support.google.com/google-ads/answer/14104492?hl=en]
  - [INF] At a A$3 tCPI that means A$150/day, so **not viable at A$500/month**.
  - Generic CPI: iOS $2–5+, Android $1–3 (undated, not AU). [src: https://www.superads.ai/facebook-ads-costs/cost-per-app-install/australia]
  - I found no AU Google App-campaign CPI benchmark.

---

## 4. Apple Ads (formerly Apple Search Ads)

- **Available in AU:** yes, since 2017–18; served by Apple Pty Ltd (terms effective 3 Oct 2025). [src: https://ads.apple.com/countries-regions-terms, https://techcrunch.com/2018/07/25/apples-search-ads-expand-to-six-more-markets-in-europe-and-asia]
- **Basic vs Advanced:** Basic charges per install, with a monthly cap and one placement. Advanced charges per tap. [src: https://adapty.io/blog/apple-search-ads/]. I couldn't confirm that Basic is available in AU; check at ads.apple.com.
- **AU benchmarks (search results ads, 2025, "$" ≈ USD):**
  - AppTweak: median **CPT $1.15**, **CPI $2.19**, CR 56%. [src: https://www.apptweak.com/en/aso-blog/apple-ads-benchmarks]
  - Adapty: CPT $1.17, **CPA $1.89**, TTR 8.7%, CR 61.8% (90 countries, updated Jul 2026). [src: https://adapty.io/blog/apple-ads-benchmarks-2026/]
  - Business category (US only): CPT $3.33, CPI $6.86. [src: AppTweak]
  - No figures found for "job search" keywords in AU.
  - [INF] Generic "jobs" terms will be contested by SEEK/Indeed/Jora (CPT likely A$2–5). Niche terms ("hairdresser jobs", "salon jobs", "barber jobs") are likely low-volume and cheap (A$1–2.50 CPT). At a ~55–60% CR that is **~A$2–4.50 per install**. The volume may be too low to spend even A$50/month.

---

## 5. Other channels

- **Reddit:**
  - Min ~US$5/day for self-serve. Reportedly US$20/day for the newer "Max" campaigns (unverified). [src: https://www.stackmatix.com/blog/reddit-ads-minimum-spend]
  - Under-16s banned in AU. [INF] AU hair/beauty subreddits are tiny. **Skip.**
- **Snapchat:** min US$5/day per ad squad (Snap API: 5,000,000 micro-currency); Smart Budget needs ≥$50/day. [src: https://developers.snap.com/api/marketing-api/Ads-API/ad-squads, https://www.sprinklr.com/help/articles/compose-snapchat-ads/snapchat-smart-budget/68fb5f5f68135a3d59a7255b]. [INF] Its audience skews young (an apprentice pool) but there's no occupation intent. **Skip for now.**
- **Pinterest:** no published minimum; exempt from the AU under-16 ban. [src: https://aljazeera.com/news/2025/12/9/australias-social-media-ban-for-young-people-takes-effect]. [INF] Strong beauty *consumer* audience, weak job intent. **Skip.**
- **Micro-influencers (AU):**
  | Tier | Instagram | TikTok | Source |
  |---|---|---|---|
  | Nano (1k–10k) | A$16–156/post | A$5–75 | https://wise.com/au/blog/influencer-marketing (26 Aug 2025) |
  | Micro (10k–100k) | A$150–750/post | A$75–1,800 | same |
  | 10k–50k | ~A$200–800/feed post | – | https://www.lilachbullock.com/?p=231562 |
  | Micro | A$100–500/post ex-GST | – | https://www.goodfirms.co/blog/micro-vs-macro-influencers-australia |
  - Add +20–30% for Spark/whitelisting rights. [src: influee above]
  - [INF] A 5k–50k AU hair/beauty educator: **~A$100–400 per reel** for a plain post, **A$150–500** with 30-day ad rights. Educators with salon-owner followings reach *both* sides.
  - Meta's version of Spark is **partnership ads**. They run with the normal Meta minimums (~A$5–10/day), much lower than TikTok's.

---

## 6. Recommended A$500/month split (all [INF] unless cited)

**Principle:** at A$500, pick one main paid channel (Meta) plus one creator test. TikTok ad minimums (~A$930/month) and Google App campaigns (50× tCPI) rule those two out. Salon owners are cheaper to reach through directory-claim outreach (free) than through ads, so keep salon-side spend small and search-intent only.

| Side | Channel | A$/mo | Setup | Expected result [INF] |
|---|---|---|---|---|
| Seeker | Meta (FB+IG) conversions to a web sign-up/profile page | 220 | AU 18+, Advantage+ audience or interest stack (hairdressing, barbering, beauty therapy, nails, lashes, makeup), SAC = none, 3–4 Reels-style creatives; optimise for "profile complete" if you get ≥10/week, otherwise "sign-up started" | CPC A$0.80–2.00 → 110–275 clicks; at 8–15% click→verified profile (the D-08 SMS + work-rights friction cuts conversion) → **~10–30 profiles, A$8–22 each** |
| Seeker | 1 AU micro-creator (5k–30k hair/beauty educator), reel + 30-day ad rights | 150 | Pay a flat fee; then run their reel as a Meta partnership ad out of the Meta line above, or split A$50 off it | 3–15k organic views; **0–15 sign-ups** (high variance); creative reusable in Meta ads |
| Seeker | Apple Ads Advanced, exact match: "hairdresser jobs", "salon jobs", "barber jobs", "beauty therapist jobs", brand | 50 (cap) | CPT bid cap ~A$2 | ~15–25 installs at A$2–3.50 (if volume exists); ~40–60% complete a profile → **~6–15 profiles** |
| Salon | Google Search, employer intent: "advertise hairdresser job", "hire a hairdresser", "hairdressing job ad free", "salon staff recruitment" + city | 80 | Exact/phrase match, AU, landing page = "Post a job free for 90 days" | CPC A$2.50–6 (Career & Employment avg US$5.81 ≈ A$8.90 is the high end) → 13–30 clicks → **1–3 salon sign-ups**; may not spend fully because of low volume |
| Salon | Meta retargeting: directory/salon-page visitors + uploaded salon-owner email list (custom audience) | 0–(from seeker line) | Only once the audience reaches ~1k | Cheap claims; measure cost per claimed salon |

**Total month 1:** ~A$500, giving **~15–50 job-seeker profiles and 1–4 salon job posts** [INF].
- Benchmarks behind it: Meta Career & Employment CPL US$12.30 ≈ A$19 [LocaliQ]; AU Meta CPC A$1.15–3.20 [Advisible]. A recruitment-vendor median of US$13.88 per applicant [Boostpoint] supports **A$10–25 per seeker profile** as the planning number.
- If month 1 comes in under A$15/profile on Meta: move the Apple and creator money into Meta, or into a second creator.
- Avoid Nov–Dec for tests if you can: AU Meta CPMs spike in Q4 (superads Nov 2026 ~2.8× the yearly average).

**What to measure (per channel, weekly)**
- Seeker funnel:
  - impressions → CPM, CTR, CPC
  - landing view
  - sign-up started
  - **mobile verified**
  - **work rights declared / profile complete** (the real conversion: cost per complete profile)
  - first application (cost per applicant), 30-day retention
- App:
  - Apple Ads taps → installs (CPT, CR, CPI)
  - install → profile complete
  - attribution via Apple's AdServices token; Meta SDK/Conversions API for Meta. [INF]
- Salon funnel: click → salon account → job posted (cost per job post) → still posting at day 91 (when paid listings start). [INF] One salon converting to the A$69–99/month plan covers ~1–1.5 months of total ad spend.
- Marketplace health: applications per job (target ≥5 [INF]), share of jobs with 0 applicants. Spend on the side that is short.
- Hygiene: UTM on every link; a "how did you hear about us" field; Meta Pixel + CAPI events for `CompleteRegistration` and `SubmitApplication`; Google Ads conversion for "job posted".

**Gaps / to verify in-account**
- Google keyword CPCs and volumes: run Keyword Planner (AU).
- Exact AUD minimums: shown in Meta, TikTok and Snap ads managers.
- Whether Meta auto-flags AU job ads as employment.
- Apple Ads Basic availability in AU.
- Current Meta job-title targeting options.
