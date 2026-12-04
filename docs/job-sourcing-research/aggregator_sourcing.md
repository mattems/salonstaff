# How job aggregators in Australia source listings (and whether SEEK jobs appear on them)

Research date: 4 December 2026. Sources were checked live where possible. Several official help-centre pages (support.jora.com, adzuna.com.au) returned 403 to automated fetches, and au.jora.com served a Cloudflare bot challenge, so some Jora points rely on secondary sources quoting Jora. Each such point is marked. "Inference" means my reasoning, not a sourced fact.

## 1. SEEK and Jora: ownership, positioning, and whether SEEK jobs reach Jora or other aggregators

### Takeaway
Jora is owned by SEEK and has been in SEEK's group reporting since at least FY2016. In 2026 SEEK cut it back hard: employer posting stopped on 20 July 2026, it became "fully aggregated" on 17 August 2026, and every market except Australia closed on 9 September 2026. SEEK does not appear to feed its ads to third-party aggregators. Its live robots.txt blocks every crawler (Googlebot included) from SEEK job-detail pages, and the only exceptions are LinkedInBot and Facebook's link-preview bot. No public source confirms how, or whether, SEEK ads appear on Jora.

### Cited Findings
**Ownership and history**
- SEEK's FY2016 annual report describes Jora as a SEEK technology asset that was expanding into new markets and partnering with other SEEK businesses. This is the earliest group-report mention found. — [SEEK Annual Report 2016](https://www.annualreports.com/HostedData/AnnualReportArchive/S/ASX_SEK_2016.pdf) (via search summary; PDF not opened)
- SEEK's FY2020 report lists Jora under "Other entities", says it is present in 36 countries, and has a cash-flow "Acquisition of interest" line with a Jora row. The stake bought was not visible in the excerpt. — [SEEK Annual Report 2020](https://au.seek.com/content/media/2020-09-29-SEK-2020-Annual-Report.pdf) (via search summary)
- FY2022: Jora sits under "platform support", meaning businesses that "complement and/or have synergies with the core operating businesses", and is in 36 countries. — [SEEK Annual Report 2022](https://au.seek.com/content/media/2022-10-18-SEK-2022-Annual-Report.pdf) (via search summary)
- FY2023: Jora is "an online employment marketplace which plays a key role in growing ad scale and supporting new product development", present in 25 countries including all of SEEK's APAC markets. — [SEEK Annual Report 2023](https://au.seek.com/content/media/2023-10-16-SEK-2023-Annual-Report.pdf) (via search summary)
- A NZ recruitment commentary dated 25 Sep 2026 says Jora was founded in Melbourne in 2012 as an aggregator, that SEEK "actually invested in it", and that it is now "owned by SEEK". — [Rice, "Scraping the recruitment barrel"](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)
- A hiring-software vendor says Jora is owned by SEEK through Job Seeker Pty Ltd, headquartered in Cremorne, Victoria (SEEK's head office is also at 60 Cremorne St). — [AvaHR Jora review 2026](https://avahr.com/jora-reviews/); SEEK's address: [SEEK ASX filing](https://announcements.asx.com.au/asxpdf/20211018/pdf/451rvxdd1zzp3l.pdf)
- Conflicting claims: BetterTeam's FAQ says "No, Jora is partnering with SEEK". Founding dates also vary by source (2000, 2007 or 2012). — [WebSearch summary of BetterTeam, Tracxn, remote-job.org](https://www.betterteam.com/uk/jora)
- The commonly repeated story that "SEEK acquired Jora in 2012" could not be confirmed. A targeted search found no ASX announcement of the acquisition. — [search: financialreports.eu SEEK 2012 filings](https://financialreports.eu/filings/seek-limited/annual-report/2012/44631488/)

**The 2026 retrenchment (confirmed by Jora's support centre, as quoted in search results and secondary sources)**
- Jora stopped accepting new employer postings on 20 July 2026. On 17 August 2026 it moved to "a fully aggregated site", showing only jobs sourced from across the web. — [Jora support: "Jora Employer has closed"](https://support.jora.com/hc/en-us/articles/16818144682127-Jora-Employer-has-closed) (403 to fetch; content from search snippet); [AvaHR](https://avahr.com/jora-reviews/)
- Jora closed in Hong Kong, Indonesia, Malaysia, New Zealand and Singapore on 9 September 2026 and "will only operate in Australia". The US homepage now redirects to the AU site. — [Jora support: "Why is Jora closing in my market?"](https://support.jora.com/hc/en-us/articles/17112986994191-Why-is-Jora-closing-in-my-market) (search snippet); [AvaHR](https://avahr.com/jora-reviews/); [Rice](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)
- During the wind-down, paid ads ran for their full term, employers were told to export applications before 17 Aug, and unused "Jora Coins" were refundable. — [AvaHR](https://avahr.com/jora-reviews/)
- Rice's view on Jora's commercial model: it "pulled jobs from everywhere and sent candidates back to the source to apply". Destination boards paid "a few cents for traffic". The author speculates the paying customers were "probably just SEEK". The author also expects Jora to survive only "probably not for very long". — [Rice](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)

**Do SEEK jobs appear on Jora?**
- A job-seeker listicle surfaced in search describes Jora as "a job aggregator site and a partner site to Seek, so jobs posted to Seek by a employer may be specifically promoted via Jora". Which page the snippet came from was not verified. — [search result set incl. summerjobs.com.au](https://summerjobs.com.au/blog/career-advice-17-excellent-alternatives-to-seek-com-au) / [arielle.com.au](https://arielle.com.au/best-job-sites-australia/)
- I could not inspect live Jora results to see whether listings link out to au.seek.com, because au.jora.com returned a Cloudflare "Just a moment…" challenge to a plain HTTP client on 4 Dec 2026. — direct fetch, 4 Dec 2026

**SEEK's crawler posture (robots.txt, fetched verbatim 4 Dec 2026)**
- www.seek.com.au now redirects (308) to **au.seek.com**. — [www.seek.com.au/robots.txt redirect](https://www.seek.com.au/robots.txt)
- For `User-agent: *`, which includes Googlebot, Bingbot, Indeed's crawler and any aggregator bot because none has its own group, the file sets `Disallow: */job/` (every job-detail page), `Disallow: *?` (every query-string URL), `/graphql` and `/api/jobsearch/`. It allows `*?keywords` and `*?advertiserid`. Path-style category pages such as `/hairdresser-jobs` are therefore crawlable, but individual ads are not. — [au.seek.com/robots.txt](https://au.seek.com/robots.txt)
- `Mediapartners-Google` (AdSense) and `AdIdxBot` (Microsoft Ads) get unrestricted access. — [au.seek.com/robots.txt](https://au.seek.com/robots.txt)
- `LinkedInBot` is listed under "Disallowed bots" with `Disallow: /`, but a later group gives it `Allow: */job/` and `Allow: /recruiters`. `facebookexternalhit` is allowed on `*/job/*`, `*/jobs*` and `*/*-jobs*`. These are probably for link previews when job URLs are shared (inference). — [au.seek.com/robots.txt](https://au.seek.com/robots.txt)
- AI crawlers (`anthropic-ai`, `GPTBot`, `CCBot`, `Google-Extended`, `Bytespider`, `Diffbot`, `omgili`) are disallowed from `/companies` and `*/job/`. `Baiduspider` and `PetalBot` are blocked entirely. — [au.seek.com/robots.txt](https://au.seek.com/robots.txt)
- A scraping vendor claims SEEK's robots.txt "permits crawling of job listing pages by major search engine bots (Googlebot, Bingbot)". The live file contradicts this: Googlebot has no group of its own and falls under `*`, which disallows `*/job/`. The vendor also says SEEK's terms prohibit "automated data extraction, scraping, crawling". — [Kolvera blog](https://www.kolvera.io/blog/seek-scraping-legal-australia) (vendor, sells a SEEK-scraping service)
- One scraper vendor says SEEK blocks datacenter IPs. This is an unverified vendor claim. — [WebSearch summary of Apify SEEK scraper listings](https://apify.com/websift/seek-job-scraper)
- Searches found no public report of a SEEK vs Indeed crawling dispute and no SEEK statement about syndicating ads to Indeed, LinkedIn or Google for Jobs. — [search results](https://ahrefs.com/websites/seek.com.au/competitors) (no relevant hits)
- Rice names Zeil (NZ) as having "openly scraped jobs from SEEK and TradeMe without permission". Zeil's defence was that "Job aggregation is a common practice across the recruitment industry". Rice also says Indeed "once made a business of" scraping. — [Rice](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)

### Inferences
- SEEK's robots.txt is a deliberate wall around individual ads. Ordinary search engines and third-party aggregators may crawl SEEK category and search pages (for SEO), but not ad pages. Because the job-detail pages are blocked, Google cannot read any JobPosting markup on them, so SEEK ads almost certainly do not reach Google for Jobs from SEEK's own site. Any SEEK ad seen on Indeed, Adzuna and similar sites more likely comes from the employer's career site, ATS or a multiposter sending the same job there, not from SEEK.
- If Jora shows SEEK ads, it would be through an internal arrangement inside the SEEK group (a feed or shared data), not by crawling: a crawler that obeyed SEEK's robots.txt could not fetch ad pages. This is plausible given common ownership and Rice's "probably just SEEK" remark, but it is unconfirmed.
- For Salon Staff: SEEK is a closed source. Getting SEEK hair and beauty ads legitimately, via feed or crawl, is not an option. Scraping would go against both robots.txt and, per vendors, SEEK's terms.

### Gaps
- The exact date and terms of SEEK's acquisition of Jora, and of any later buyout of minority interests, were not found in primary sources. The FY2020 cash-flow "Acquisition of interest – Jora" line points to an increase in SEEK's stake that year (unconfirmed).
- I could not check whether au.jora.com currently lists SEEK ads (Cloudflare challenge). SEEK job-page `x-robots-tag`/JSON-LD was not checked: a direct fetch of a SEEK job page was refused by my tool permissions.
- I found no official SEEK statement, in ASX filings or the press, on syndication or on aggregator access.

## 2. How Jora says it sources jobs

### Takeaway
Jora calls itself "a search engine just for jobs". It gathers listings from job boards, ATSs and company career pages and usually sends applicants to the original posting. Job boards and platforms can submit a free XML or JSON feed. From 17 Aug 2026 aggregated listings are all it has: the Jora Employer direct-posting product (paid "Jora Coins" ads) is closed.

### Cited Findings
- Jora collects listings from job boards, applicant tracking systems and company career pages. On apply it usually redirects to the original posting, and employers need no Jora account to be indexed. — [AvaHR, quoting Jora](https://avahr.com/jora-reviews/) (Jora's own pages not reachable)
- Job boards and hiring platforms can send Jora an XML or JSON feed at no cost. Feeds must contain real, open jobs, and Jora may cap how many it accepts. — [AvaHR, quoting Jora feed terms](https://avahr.com/jora-reviews/)
- Board software Cavuno generates a ready-made Jora feed at `/feeds/jora.xml`. Its docs say that to be accepted you send the feed URL to Jora, and that Jora "requires unique jobs posted directly on your board", not jobs copied from elsewhere. — [Cavuno XML feed docs](https://cavuno.com/docs/xml-feeds)
- ATS Recruitee has a Jora marketplace integration (feed). — [Recruitee Jora integration](https://recruitee.com/marketplace-integration/jora)
- The WorkinAUS ecosystem says Workforce Australia, Adzuna and Jora are "connected by default". — [WorkinAUS multiposting settings](https://workinaus.document360.io/docs/multipostingsettings) (via search summary)
- Jora's terms still mention sponsored listings, but since the employer platform closed there is no public way to buy them and no published prices. — [AvaHR](https://avahr.com/jora-reviews/)
- Rice describes the historic model: scrape and aggregate, send traffic back, and charge destination boards CPC. A "large share" of listings were scraped content that earned nothing. — [Rice](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)
- The earlier free tier ("post up to 100 job ads per month for free") is older and pre-dates the 2026 closure. — [Zippia](https://www.zippia.com/employer/jora/)

### Inferences
- A niche AU board like Salon Staff could probably still get its own original (not scraped) salon ads onto Jora AU through a free feed. The "unique jobs posted directly on your board" rule fits a board whose ads are first-party. Whether Jora will keep accepting new feed partners after the 2026 cuts is uncertain.

### Gaps
- Jora's own "submit an XML feed" support article (support.jora.com) returned 403, so the current feed spec, field names, refresh frequency and approval criteria were not verified first-hand.
- No source said whether Jora pays feed partners or charges them per click today.

## 3. How Indeed, Adzuna, Careerjet, Jooble and Talent.com source jobs, and who pays whom

### Takeaway
All of them mix (a) direct employer posting, (b) XML/API feeds from job boards and ATSs, and (c) crawling of employer career sites. Money mostly flows from the job source (employer or board) to the aggregator, as CPC/CPA for sponsored placement or traffic. Some aggregators, such as Adzuna, Careerjet and Jooble, also pay publishers per click when those publishers display the aggregator's jobs. Indeed has steadily cut free "organic" exposure for feed-, job-board- and agency-sourced jobs. The latest change, reported for 31 March 2026, is a step toward pay-to-play.

### Cited Findings
**Indeed**
- Indeed's employer page: "Indeed aggregates posts from various career sites to provide jobseekers with a comprehensive search". Employers may see listings they did not post. Indeed "integrates with hundreds of leading ATS platforms". Direct posting is free, and sponsorship (pay only when candidates engage) keeps a job visible. — [Indeed, How Indeed works](https://www.indeed.com/hire/how-indeed-works)
- Indeed's ATS docs cover Indeed Apply integration (on-site apply) for direct employers. — [Indeed Apply integration guide](https://docs.indeed.com/indeed-apply/direct-employer)
- Older third-party feed guidance (~2019) says Indeed requires a feed to contain *all* jobs on the career page and "does not support partial opt-in". — [qhse-professionals feed docs](https://docs.qhse-professionals.nl/job-feeds/xml-feeds/indeed) (older; verify)
- Policy changes as reported by vendors and analysts, not from Indeed's own policy page:
  - From 31 March 2026, jobs arriving through a single-source XML/API feed lose free organic visibility unless they use an ATS integration with Indeed Apply.
  - Manual free posts are reportedly capped at 3 a month, each visible for 30 days rather than 120.
  - Job boards, some staffing agencies and some role categories are ineligible for the free tier.
  - Organic traffic for ATS-indexed jobs was already cut from 1 Oct 2024.
  - In 2018–19 Indeed announced the removal of free postings from staffing agencies and some job boards.
  — [Workology](https://workology.com/the-end-of-free-hiring-what-indeeds-changes-mean-for-your-recruiting-strategy/); [Fountain](https://www.fountain.com/posts/indeed-organic-visibility-change-2026); [ArrayHQ](https://www.arrayhq.com/blog/indeed-policy-change) (sources differ on the exact scope; whether this applies in AU, or only the US, is unclear)
- A vendor summary calls Indeed "hybrid at the largest scale" (direct, feeds, crawling, sponsored) with no open read API, and says SimplyHired is tied to Indeed's index. — [Jobspipe, 22 Jul 2026](https://jobspipe.dev/blog/job-aggregator-sites)

**Adzuna**
- Adzuna is feed- and partner-driven and has a free, documented public API (including salary data). — [Jobspipe](https://jobspipe.dev/blog/job-aggregator-sites)
- A board-software vendor says Adzuna takes feeds under its "Adzuna XML import specification" on a paid PPC model, with a reported minimum of $600 a month, and "only accepted jobs that have been directly posted on the job board". — [WebSearch summary of JBoard / Cavuno job-feeds articles](https://jboard.io/blog/job-feeds) (vendor; verify)
- Adzuna's API terms (per a developer spec) require displays to be labelled "Jobs by Adzuna", and Apply must use Adzuna's `redirect_url`. These are the attribution and redirect requirements for publishers that reuse Adzuna jobs. — [GitHub spec, aafre/resume-builder #818](https://github.com/aafre/resume-builder/issues/818) (secondary)

**Careerjet, Jooble, Talent.com**
- Vendor summary: Careerjet, Jooble and Talent.com are "classic feed-plus-crawl aggregators" with strong international coverage, usually reached through partner APIs rather than open ones. — [Jobspipe](https://jobspipe.dev/blog/job-aggregator-sites)
- Jooble, Careerjet, Talent.com, Jobsora, Jora and WhatJobs all accept publisher XML feeds. The usual flow is: generate a feed, apply as a publisher, and the aggregator's crawler pulls it on a schedule. Jooble, Adzuna and Careerjet accept most publishers. Talent.com requires contacting its team. — [JBoard / Cavuno job-feeds articles via search summary](https://cavuno.com/blog/job-feeds)
- Jooble's official PPC partner page offers paid promotion: segmentation, "dynamic bids per click", PPJ (pay-per-job) and API statistics. Setup needs an XML feed or a link to the vacancies page. — [Jooble partner PPC (UK)](https://uk.jooble.org/partner/ppc); [Jooble SG](https://sg.jooble.org/partner/ppc)
- Jooble PPC reportedly "starts at $0.10 per click", and pay-per-action is also offered. — [Recooty](https://recooty.com/blog/how-to-post-a-job-on-jooble/) (secondary; verify)
- Publisher-side payouts reported: Careerjet CPC around $0.05–0.25 per click with a $100 minimum payout. Talent.com CPC is undisclosed. These affiliate programmes "pay per click and require a link back". — [JBoard / Cavuno via search summary](https://jboard.io/blog/job-feeds) (vendor; verify)

**LinkedIn**
- LinkedIn takes direct postings plus XML "job wrapping" feeds from ATSs and boards. The feed is scraped on a schedule ("expected job count for the next feed scrape"). — [Microsoft Learn, LinkedIn XML feeds development guide](https://learn.microsoft.com/en-us/linkedin/talent/job-postings/xml-feeds-development-guide)

### Inferences
- There are two money flows:
  1. Sources pay aggregators for traffic or applies (sponsored CPC/CPA: Indeed, Jooble PPC, Adzuna PPC, historically Jora).
  2. Aggregators pay publishers for clicks on their redistributed jobs (Careerjet, Adzuna and Jooble affiliate APIs). A small board can sit on either side.
- Indeed's 2024–2026 squeeze on free organic exposure for feed and board jobs suggests a niche AU board would have to pay (sponsor) to get meaningful Indeed visibility for its jobs.

### Gaps
- Australian-specific CPC rates and minimums for Indeed, Adzuna, Jooble and Talent.com were not found. Figures above are generic or USD and come from vendors.
- I found no official Careerjet, Talent.com, Jobted or WhatJobs AU partner pages, so their terms are unverified.
- Adzuna AU's about page returned 403.

## 4. How Google for Jobs collects listings and how Australian boards appear

### Takeaway
Google reads schema.org `JobPosting` structured data from individual job pages. It recommends the Indexing API, with sitemaps as backup, for fast crawling and removal. Google's documentation does not list Australia among the regions with the jobs search experience, and Australian sources conflict on whether it is fully live there. SEEK's robots.txt blocks Google from SEEK job pages.

### Cited Findings
- Google collects jobs from `JobPosting` structured data on individual job pages. It also accepts them through third-party job-site services.
- Required properties: `title`, `description` (HTML), `datePosted`, `hiringOrganization`, `jobLocation`. For remote jobs, `jobLocation` may be replaced by `applicantLocationRequirements`.
- The optional `directApply` flag marks short, simple on-site apply.
- Google recommends the Indexing API over sitemaps for job URLs because it "prompts Googlebot to crawl your page sooner", and the API can also remove expired jobs.
- Third-party sites should not rewrite employer titles. Use one job per page, canonical URLs for duplicates, and no markup on list pages.
- Availability is listed for parts of Asia, Europe, LatAm, MENA, North America and Sub-Saharan Africa. Australia is not listed.

All of the above: [Google Search Central, Job posting structured data](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- AU agencies wrote years ago that Google for Jobs "has not yet launched in Australia" or was "coming". A later LinkedIn article reported AU employer and job-site ads already in the index when the location is set to Australia, and a more recent piece describes AU results with salary ranges. — [Alley Group](https://alleygroup.com.au/news/google-for-jobs-coming-australia/); [Sixgun](https://sixgun.com.au/insights/google-for-jobs-australia/); [LinkedIn, Con Sakis](https://www.linkedin.com/pulse/take-sneak-peek-google-jobs-australia-con-sakis); [Big Wave Digital 2026](https://bigwavedigital.com/googles-ai-driven-job-search-feature-will-change-job-hunt/) (conflicting; mostly older or agency sources)
- Vendors describe Google for Jobs as a SERP feature that ingests `JobPosting` markup, with no public read API. — [Jobspipe](https://jobspipe.dev/blog/job-aggregator-sites)
- SEEK disallows `*/job/` for all user agents, Googlebot included. — [au.seek.com/robots.txt](https://au.seek.com/robots.txt)

### Inferences
- Australian boards and employers appear in Google's job results only if they publish `JobPosting` JSON-LD on crawlable per-job pages. SEEK has opted its ad pages out of crawling, which leaves room for boards that do mark up their jobs. For Salon Staff, markup plus sitemaps or the Indexing API is cheap and worth doing even though official AU availability is unclear.

### Gaps
- No official Google announcement of an Australian launch, or an AU-specific availability statement, was found.

## 5. ATS platforms and multiposters distributing jobs to many boards in Australia

### Takeaway
In Australia, distribution runs mainly through (a) SEEK's certified partner API, used by ATSs such as JobAdder and PageUp to post straight to SEEK, and (b) multiposters (Broadbean, idibu) that push one ad to SEEK, Indeed, LinkedIn, CareerOne and others. Free aggregators like Jora and Adzuna are often connected "by default" through feeds. Paid boards need the employer's own account and credentials.

### Cited Findings
- SEEK runs a developer API ("SEEK API") for posting ads. Its newer "Enhanced Job Posting" is an embedded panel, rolled out first to Partner Program members, and requires SEEK certification. — [SEEK Developer, job posting](https://developer.seek.com/use-cases/job-posting); [SEEK API terms](https://developer.seek.com/introduction/terms-of-use)
- SEEK's partner directory lists ATS and recruitment-software partners including PageUp, Springboard, Avature, Workable, SmartRecruiters and Teamtailor. — [SEEK "Connect with SEEK"](https://my.employer.seek.com/partners/connect-with-seek) (via search summary)
- JobAdder posts ads straight to SEEK and pulls applications back into the ATS, with brand selection and tracking URLs. It is also a preferred partner for SEEK Talent Search Connect (ANZ). — [JobAdder + SEEK](https://jobadder.com/job-board/seek); [SEEK Talent Search Connect](https://talent.seek.com.au/partners/integrations/talent-search-connect)
- Broadbean (AU) claims coverage of 7,000+ job boards in 100 countries, and JobAdder integrates with Broadbean. — [Broadbean AU Aplitrak](https://www.broadbean.com/au/product-suite/aplitrak/); [JobAdder–Broadbean](https://jobadder.com/integration/broadbean/)
- idibu is the integration partner used for multiposting to SEEK (and LinkedIn) by AU platforms WorkinAUS and Workinitiatives. Supported paid boards include SEEK, Indeed, LinkedIn and CareerOne, and "third-party fees may apply". CareerOne posting needs the employer's account email and an access key. — [Workinitiatives help](https://intercom.help/workinitiatives/en/articles/9830078-multiposting-how-to-connect-paid-job-boards); [WorkinAUS docs](https://workinaus.document360.io/docs/multipostingsettings) (sources disagree on idibu→SEEK vs idibu→LinkedIn)
- WorkinAUS connects Workforce Australia, Adzuna and Jora by default. — [WorkinAUS docs](https://workinaus.document360.io/docs/multipostingsettings)

### Inferences
- The same salon job often reaches many sites because the salon's ATS or multiposter sends it to each one, not because the aggregators crawl SEEK. For a niche board, the route to supply is becoming a destination in those multiposters and ATSs (idibu, Broadbean, JobAdder, Employment Hero). Most small salons, though, probably post by hand on SEEK or Indeed and use no ATS.

### Gaps
- No verified data on whether Employment Hero, Workday, PageUp, LogicMelon or Snaphire offer AU multiposting lists that include small niche boards, or what onboarding a new board costs.
- I found nothing on how common ATS use is among AU hair and beauty salons.

## 6. Commercial norms: CPC/CPA, organic vs sponsored, apply flow, attribution

### Takeaway
Aggregator traffic is sold per click (CPC) or, increasingly, per apply (CPA) or per job (PPJ). "Organic" (free) slots are shrinking, Indeed most clearly. Most aggregators redirect to the source to apply, while Indeed pushes on-site apply (Indeed Apply). Publishers that reuse aggregator jobs must label the source and use tracked redirect URLs.

### Cited Findings
- Appcast's 2026 benchmark (2025 US data, about 302M clicks and 27M applies) reports that CPC, cost-per-application and cost-per-hire all rose in 2025. The earlier 2025 report (2024 data, 379M clicks) found apply rates of 6.1% at the end of 2024, which kept cost per application nearly flat while CPC rose. — [Appcast 2026 benchmark PDF](https://info.appcast.io/hubfs/Whitepaper/Final%20Content%20PDFs/Whitepapers/%5BWhitepaper%5D%202026%20Recruitment%20Marketing%20Benchmark%20Report.pdf); [HR Dive](https://www.hrdive.com/news/cost-per-hire-application-increase-2025-recruitment-appcast/812612/) (US-centric)
- DirectEmployers claims that moving from flat-fee postings to programmatic cuts cost per applicant by 25–50%. This is a vendor claim. — [DirectEmployers, Aug 2026](https://directemployers.org/2026/08/26/cost-per-applicant-vs-cost-per-click/)
- Jooble sells dynamic CPC bids and pay-per-job. Indeed sponsorship charges "only when candidates engage". Jora historically charged boards CPC for traffic sent back. — [Jooble PPC](https://uk.jooble.org/partner/ppc); [Indeed](https://www.indeed.com/hire/how-indeed-works); [Rice](https://rice.co.nz/2026/09/25/scraping-the-recruitment-barrel/)
- Apply flow: Jora usually redirects to the original posting. Indeed offers Indeed Apply through its ATS integrations, and from 2026 that is reportedly needed for free visibility of feed jobs. Google's `directApply` rewards a short on-site apply. — [AvaHR](https://avahr.com/jora-reviews/); [Indeed Apply docs](https://docs.indeed.com/indeed-apply/direct-employer); [Fountain](https://www.fountain.com/posts/indeed-organic-visibility-change-2026); [Google](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Attribution: Adzuna requires a "Jobs by Adzuna" label and its `redirect_url`. Affiliate aggregators (Careerjet, Jooble, Talent.com) require a link back. — [GitHub spec #818](https://github.com/aafre/resume-builder/issues/818); [JBoard via search summary](https://jboard.io/blog/job-feeds)
- Several aggregators accept feeds only for jobs posted directly on the submitting board (Adzuna, Jora per Cavuno). This rules out re-feeding scraped or backfilled jobs. — [Cavuno](https://cavuno.com/docs/xml-feeds); [JBoard](https://jboard.io/blog/job-feeds)

### Inferences
- A niche board has two ways to work with aggregators:
  - **Outbound:** feed its own first-party salon ads to free and paid aggregators (Jora, Adzuna, Jooble, Careerjet, LinkedIn, Google markup) to win extra applicants. Free acceptance usually requires original jobs, while paid CPC buys reach.
  - **Inbound:** backfill its pages with aggregator jobs through affiliate APIs (Adzuna, Careerjet, Jooble), earning per click but with required attribution and redirect.
- Backfill from SEEK itself is not possible legitimately.

### Gaps
- I found no Australian CPC/CPA benchmarks, and none for hair and beauty roles specifically. The Appcast figures are US and UK.
- Current publisher payout rates for AU traffic were not found from official sources.
