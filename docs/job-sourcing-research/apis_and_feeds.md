# Job-data APIs, publisher programs and feeds for Australian hair & beauty jobs (as of Dec 2026)

Research date: 4 December 2026. "Confirmed" means read on the provider's own page this session; anything else is marked as inference, third-party, or a gap. Several provider pages (Careerjet, Jooble, Talent.com) are thin on terms. The detailed rules sit behind sign-up, in publisher T&Cs or with an account manager.

## 1. Publisher APIs that let a third-party site display jobs (Adzuna, Careerjet, Jooble, Talent.com)

### Takeaway
Four aggregators let a small site display their jobs legitimately: Adzuna, Careerjet, Jooble and Talent.com. Careerjet and Talent.com are explicitly "publisher" monetisation programs: you show their jobs, clicks go through their tracked URLs, and they pay you. Adzuna's API is free to evaluate, but any revenue-generating use needs a licence agreement and an "Adzuna" link on every advert. None has a dedicated hair & beauty feed, so coverage would come from keyword searches (hairdresser, barber, beauty therapist, nail technician, lash, brow, salon…).

### Cited Findings

**Adzuna (developer.adzuna.com)**
- Permitted uses: personal job search, "publishing Adzuna ad listings", publishing salary estimates, and personal or academic research. Other uses, such as commercial analysis, resale of data or lead generation, need written agreement. — [Adzuna API Terms of Service](https://developer.adzuna.com/docs/terms_of_service)
- Commercial, government or academic users get a 14-day trial. After the trial, or for any use that generates revenue or leads, a licence agreement is required. No fee is published; you contact Adzuna. — [Adzuna ToS](https://developer.adzuna.com/docs/terms_of_service)
- Registration gives a free API key straight away, with no payment details. Limits are shown in your account, and Adzuna "may vary limits from time to time"; no numbers are published. Limits can be raised for "mutual commercial benefit", such as sending substantial traffic to Adzuna listings. — [Adzuna ToS](https://developer.adzuna.com/docs/terms_of_service)
- Attribution: every displayed advert must carry an "Adzuna" label at least 116 x 23 px, hyperlinked to adzuna.co.uk or the local Adzuna domain (for Australia, presumably adzuna.com.au). Logos are on Adzuna's press page. — [Adzuna ToS](https://developer.adzuna.com/docs/terms_of_service)
- On termination you must "immediately remove all insertion codes and data acquired from Adzuna". You must not contact Adzuna's third-party content providers (for example, the advertisers): doing so revokes access. Multiple accounts are treated as misuse. — [Adzuna ToS](https://developer.adzuna.com/docs/terms_of_service)
- The terms specify no caching or storage limit and no revenue share. — [Adzuna ToS](https://developer.adzuna.com/docs/terms_of_service)
- Fields returned per job: `id`, `title`, `created`, `redirect_url`, `description` (Adzuna "currently only provide[s] a snippet"), `salary_min`/`salary_max`/`salary_is_predicted`, `location` (area hierarchy, display_name, lat/long), `company.display_name`, `category` (label, tag), `contract_type`, `contract_time`. Query parameters include `what`, `what_exclude`, `where`, `salary_min`, `full_time`, `permanent`, `sort_by` and `results_per_page`. A categories endpoint exists (`/docs/categories`). — [Adzuna Search docs](https://developer.adzuna.com/docs/search)
- The official terms were also reproduced in a UK government G-Cloud document dated January 2026, so they were current in 2026. — [G-Cloud T&Cs PDF](https://assets.applytosupply.digitalmarketplace.service.gov.uk/g-cloud-15/documents/702167/617913156478105-terms-and-conditions-2026-01-29-2009.pdf)

**Careerjet (careerjet.com.au/partners)**
- Careerjet runs a publisher program: "Earn revenue by displaying Careerjet's job listings on your site". Integration options are widgets (JobBox, SearchBox), a job search API and XML feeds. You sign up for a publisher account through `/partners/register/as-publisher/terms-and-conditions`. — [Careerjet Partners](https://www.careerjet.com.au/partners/); [Careerjet Publishers](https://www.careerjet.com.au/partners/publishers)
- The API (v4) is live. Calls are `GET https://search.api.careerjet.net/v4/query` with Basic auth: the API key is the username and the password is empty. Each publisher website needs its own key. — [Careerjet API](https://www.careerjet.com.au/partners/api)
- `user_ip` and `user_agent` of the end user are required on every call (403 if missing), so the API is designed for live, per-visitor queries rather than bulk import. — [Careerjet API](https://www.careerjet.com.au/partners/api)
- Other parameters: `locale_code` (format `[lang]_[COUNTRY]`, default `en_GB`; an unsupported code returns 400), `keywords`, `location`, `contract_type`, `work_hours`, `sort`, `radius`, `page` (1–10), `page_size` (1–100) and `fragment_size` (description snippet length, default 120). — [Careerjet API](https://www.careerjet.com.au/partners/api)
- Job fields: `title`, `company`, `date`, `description` (a snippet), `locations`, `salary`, `salary_min`/`salary_max`/`salary_currency_code`/`salary_type`, `url`. — [Careerjet API](https://www.careerjet.com.au/partners/api)
- A third-party affiliate directory describes the program as pay-per-click, with a publisher dashboard. — [affililist (third-party)](https://www.affililist.com/affiliate/careerjet)

**Jooble (jooble.org/api/about)**
- Jooble's REST API is for "webmasters of internet portals or search engines" to show Jooble search results in their own design. You get a key by filling in a form (name, position, email, website, phone). — [Jooble API about](https://in.jooble.org/api/about)
- Calls are `POST https://jooble.org/api/{api_key}` with a JSON body. Parameters: `keywords` and `location` (both required), `radius` (0/4/8/16/26/40/80 km), `salary`, `page`, `ResultOnPage`, `SearchMode`, `companysearch`. — [Jooble REST API documentation](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation)
- Response fields: `totalCount`, then per job `id`, `title`, `location`, `snippet`, `salary`, `source`, `type`, `link` (a URL on Jooble), `company`, `updated`. — [Jooble REST API documentation](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation)
- Each country domain needs its own key, and a key returns only that country's listings. The free plan allows 100 requests per day per key (429 when exceeded); higher limits mean contacting Jooble. — [Jooble REST API documentation](https://jooblehelpcenter.freshdesk.com/en/support/solutions/articles/60001448238-rest-api-documentation)
- Neither the API pages nor the help article says whether publishers are paid. Jooble's partner/PPC pages are aimed at employers buying clicks. — [Jooble API about](https://in.jooble.org/api/about); [Jooble partner PPC](https://uk.jooble.org/partner/ppc)

**Talent.com (talent.com/en/publishers, talent.com/docs/talent-api)**
- Talent.com runs publisher programs to monetise traffic through XML feeds or a self-serve Job API. It claims 30M+ jobs in 79 countries (another page says 78). It pays publishers monthly. To join you contact them, and "monetization consultants" follow up. — [Talent.com Publishers](https://employers.talent.com/publishers); [talent.com/en/publishers](https://talent.com/en/publishers)
- API parameters: `publisher` (ID from your account manager), `k`, `l`, `country`, `ip`, `useragent` (all required); optional `limit`, `format` (xml/json), `cpcfloor`, `subid`, `radius`, `chnl1`–`chnl3`, `language`, `backfill`. — [Talent.com API docs](https://www.talent.com/docs/talent-api)
- Results are ranked by CPC, and clicks are attributed to your publisher account. Intended uses are email alerts, backfill and live searches. For a full-catalogue import you request an XML feed instead. — [Talent.com API docs](https://www.talent.com/docs/talent-api)
- The docs contradict themselves on page size: "a maximum of 25 results per call" in one place, a `limit` range of 1–15 in another. Response fields aren't documented on the public page. — [Talent.com API docs](https://www.talent.com/docs/talent-api)
- Talroo (a separate US company) has a similar CPC publisher program, where publishers earn on valid job-seeker clicks and must have a business history. It is a comparable model, not Talent.com. — [Talroo publisher program](https://docs.talroo.com/docs/guides/publisher-program/)

### Inferences
- Adzuna, Careerjet and Jooble all return snippets plus a tracked or redirect URL, not full descriptions. Salon Staff could show cards and a short teaser, but the apply flow would leave the site. The jobs can't use Salon Staff's own apply flow (verified mobile, work rights).
- Careerjet and Talent.com require the end user's IP and user agent per call, and Jooble's free tier is 100 calls a day. All three are built for live, per-visitor queries (or cached backfill), not for building a permanently indexed SEO catalogue of their jobs. Talent.com's XML feed is the exception: it is offered for full-catalogue use.
- Adzuna's country list was not verified this session. From prior knowledge it includes `au`, and adzuna.com.au exists. Careerjet's `en_AU` locale is very likely supported, since careerjet.com.au exists, but it wasn't on the page. Talent.com and Jooble have Australian domains (au.talent.com, au.jooble.org) by inference; their API coverage for `au` was not confirmed.
- Likely fit for hair & beauty: all four index the same underlying sources (employer career sites, ATS feeds, smaller boards; generally not SEEK). Expect a few hundred AU hair and beauty roles each, with heavy overlap and duplicates. Needs dedupe and keyword filtering.
- Displaying third-party jobs on SEO-indexed pages can raise duplicate-content and expired-job problems. Talent.com and Careerjet are designed for this; Adzuna requires attribution on each advert.

### Gaps
- Adzuna's Australian category taxonomy: whether a "Beauty" or "Hair & Beauty" category exists in the `au` categories endpoint. It needs an API key to call `/v1/api/jobs/au/categories`. Not verified.
- Careerjet's per-click rates, payment thresholds, display/attribution rules and caching rules sit in publisher T&Cs behind sign-up. Not found publicly.
- Jooble: whether publishers are paid, and its display/caching terms. Not found.
- Talent.com: response fields, CPC payout rates, minimum traffic requirements, caching terms. Account-manager only.
- No provider published AU hair & beauty job counts.

## 2. Indeed, Jora, SEEK and LinkedIn: is any read or search access available to third parties?

### Takeaway
No. The Indeed Publisher (job search) API is retired. SEEK's API is for recruitment software that posts jobs and receives applications on behalf of advertisers, not for reading SEEK jobs. Jora (SEEK-owned) has no public API, and its terms forbid scraping and republishing. LinkedIn's job APIs are partner-gated and for posting, not search. These sources cover most AU hair & beauty jobs (SEEK has a "Hair & Beauty Services" subclassification), but none can legitimately be pulled.

### Cited Findings

**Indeed**
- The old Publisher job-search API is retired. A 2020 WP Job Manager notice says its Indeed integration relied on Indeed's Publisher Program, "which is no longer being supported". — [WP Job Manager – Indeed Integration (retired)](https://wpjobmanager.com/document/indeed-integration)
- Third-party sources say the API was fully retired around 2023, that indeed.com/publisher returns 404 and the API host no longer resolves, and that existing keys stopped working. These are vendor sources. — [JobsPipe (third-party)](https://jobspipe.dev/blog/indeed-publisher-api); [scrape.do (third-party)](https://scrape.do/blog/indeed-api/); [100hires (third-party)](https://100hires.com/indeed-api.html)
- Indeed's current developer docs cover employer/ATS-side APIs: Job Sync (posting jobs), Sponsored Jobs and Hiring Lab (labour-market data). The FAQ mentions the "Indeed PLUS Publisher Network" only in the context of partners posting jobs, in Japan, and points publisher questions to partners.indeed.com. — [Indeed Docs FAQ](https://docs.indeed.com/support/faq); [Sponsored Jobs API](https://docs.indeed.com/sponsored-jobs-api/start-here/); [Indeed release notes](https://docs.indeed.com/release-notes)

**SEEK**
- The SEEK API Terms of Use (effective 15 October 2023) define the API around "Recruitment Software" integrating for "Advertisers" and "Mutual Customers" (hirers using your software). "Data" means job applications, profiles and personal information. — [SEEK API Terms (AU PDF)](https://www.seek.com.au/content/terms/new-api-terms-seek-au.pdf)
- The terms prohibit you to "sub-license the SEEK API for use by a third party". The remaining obligations concern posting job ads, ad selection and screening questions. — [SEEK API Terms (AU PDF)](https://www.seek.com.au/content/terms/new-api-terms-seek-au.pdf); [SEEK API Terms of Use (web)](https://sg.employer.seek.com/partners/terms-of-use)
- The developer site positions the API as integrating "your software with SEEK's employment marketplace". The documented use cases are job posting, applications and similar. — [SEEK Developer](https://developer.seek.com/); [Job posting use case](https://developer.seek.com/use-cases/job-posting)
- SEEK lists hair & beauty roles under "Hair & Beauty Services" within "Trades & Services". — [SEEK search page](https://au.seek.com/salon-assistant-jobs)
- Many Apify actors scrape SEEK. Their existence does not mean scraping is permitted. — [Apify SEEK scraper example](https://apify.com/axlymxp/seek-job-scraper.md)

**Jora**
- Jora's AU terms: information is "for personal use only". "You may not use data mining, robots, screen scraping, or similar data gathering and extraction tools". "You may not modify, copy, reproduce, republish…" No partner, publisher, API or feed program is mentioned. — [Jora Terms & conditions](https://au.jora.com/cms/terms-of-service)
- A third-party job-board vendor lists Jora as accepting XML feeds (free, with paid promotion). That is the inbound direction: a board sending its jobs to Jora. — [Jboard job feeds blog (third-party)](https://jboard.io/blog/job-feeds)
- A single vendor page claims Jora closed several Asian markets on 9 September 2026. Unverified. — [Actowiz (third-party)](https://www.actowizsolutions.com/jora-data-scraping.php)

**LinkedIn**
- Job-posting APIs need a partner agreement, through a Relationship Manager and an API agreement "with data restrictions". Promoted jobs are "selective partners" only. One visibility mode serves jobs only to allow-listed partner developers. — [LinkedIn Job Postings API overview](https://learn.microsoft.com/en-us/linkedin/talent/job-postings/api/overview); [LinkedIn Talent release notes](https://learn.microsoft.com/en-ca/linkedin/talent/release-notes)
- LinkedIn is "not currently supporting new partners" for Apply with LinkedIn. — [LinkedIn Talent release notes](https://learn.microsoft.com/en-ca/linkedin/talent/release-notes)

### Inferences
- No public LinkedIn job search API is documented. This is an inference from the partner-only, posting-oriented docs; no LinkedIn page states it in those words.
- The useful direction with Indeed, Jora, SEEK and LinkedIn is outbound: Salon Staff could later syndicate its own salon-posted jobs to Indeed (Job Sync / XML), Jora (XML feed) and possibly SEEK (as recruitment software, under SEEK's partner program) to give salons reach. It cannot pull their jobs in.
- Scraping SEEK, Jora or Indeed (directly, or by buying Apify or Bright Data scrapes of them) would breach their terms. For SEEK and Jora that risk sits with an Australian company operating in SEEK's home market.

### Gaps
- No current Indeed page confirms the retirement date, or whether partners.indeed.com offers any job-display program to non-Japanese publishers in 2026.
- SEEK's general website terms on scraping were not fetched for AU. The JobsDB (SEEK Group) terms bar scraping, by inference from search snippets, and Jora's do (confirmed).
- Jora's inbound XML feed spec and requirements were not found on a Jora-owned page.

## 3. Australian Government sources (Workforce Australia, data.gov.au, Jobs and Skills Australia IVI)

### Takeaway
No official API or open feed of current Workforce Australia job listings was found. data.gov.au has only historical vacancy data from 2009–2015. The Jobs and Skills Australia Internet Vacancy Index is useful for market sizing (monthly ad counts by ANZSCO occupation and state), not as a source of listings.

### Cited Findings
- data.gov.au's "Jobs Services Australia Vacancy Data" covers the 2009–2015 Jobs Services Australia contract, with licence "Not Specified". It is historical only. — [data.gov.au JSA vacancy data](https://data.gov.au/data/dataset/jobs-services-australia-vacancy-data)
- Workforce Australia listings are reachable only through unofficial Apify scrapers of its search pages (one claims 31 fields per record). No official API turned up. — [Apify Workforce Australia scraper](https://apify.com/soft_alexist/workforceaustralia-jobs-search-scraper)
- The IVI publishes monthly Excel files by ANZSCO4 occupation, state/territory and region. The latest release on the page was September 2026 data, published 21 October 2026. — [JSA Internet Vacancy Index](https://www.jobsandskills.gov.au/data/internet-vacancy-index); [IVI methodology](https://www.jobsandskills.gov.au/data/internet-vacancy-index/methodology)
- The IVI is also listed on data.gov.au, licence "Not Specified" on the listing. — [data.gov.au IVI](https://data.gov.au/data/dataset/internet-vacancy-index)
- The October 2023 Vacancy Report spotlighted hairdressers: online ads were declining after a post-COVID surge. — [JSA Vacancy Report Oct 2023](https://www.jobsandskills.gov.au/sites/default/files/2023-11/Internet%20Vacancy%20Report%20October%202023.pdf)
- JSA publishes occupation profiles, for example ANZSCO 451812 Hair and Beauty Salon Assistants. — [JSA occupation profile](https://www.jobsandskills.gov.au/data/occupation-and-industry-profiles/occupations-anzsco/451812-hair-and-beauty-salon-assistants)
- Third-party Microburbs offers an API for Australian job-vacancy economic data. It is aggregated, not listings. — [Microburbs job vacancies API](https://www.microburbs.com.au/developers/api-docs/australia-economy-job-vacancies)

### Inferences
- Hairdressers (ANZSCO 3911) and beauty therapists (ANZSCO 4511) are separate 4-digit groups, so the ANZSCO4 IVI file should give monthly ad counts for both by state. That makes it a good denominator for "what share of the market do we show". Not verified row by row.
- The IVI is built from SEEK, CareerOne and Workforce Australia ads, per JSA's methodology in prior knowledge (not re-verified). It counts ads, not unique jobs.

### Gaps
- Exact IVI row labels and the latest counts for hair and beauty occupations were not extracted.
- Workforce Australia's site terms on reuse and scraping were not checked.

## 4. Commercial job-data vendors (scraped or aggregated data for sale)

### Takeaway
Vendors such as TheirStack, Techmap, Coresignal, Lightcast and LinkUp sell Australian job-posting data. They are priced and licensed for analytics or B2B sales intelligence, not for republishing as job listings on a consumer board. Much of their AU data is scraped from SEEK, Indeed and similar sites, which inherits the terms problem. Entry prices range from about US$49 a month (TheirStack credits) to multi-thousand-dollar contracts (JobsPikr from US$4,000; Lightcast, LinkUp and Techmap by quote).

### Cited Findings
- TheirStack claims about 240.6M postings tracked for Australia from 357,084 sources (as of September 2026). — [TheirStack Australia](https://theirstack.com/en/job-postings-data/australia)
- A third-party guide says TheirStack plans start at $49 a month for 2,500 credits (1 credit per job); another comparison cites $19. Vendor numbers are inconsistent. — [JobsPipe Coresignal vs TheirStack (third-party)](https://jobspipe.dev/blog/coresignal-vs-theirstack); [TheirStack best job datasets](https://theirstack.com/en/blog/best-job-datasets)
- Coresignal sells credit-based plans with per-record pricing tiers, bundled with company and employee data. — [Coresignal vs TheirStack](https://coresignal.com/coresignal-vs-theirstack/)
- JobsPikr: starting price USD 4,000 (usage-based) per Capterra. No AU-specific figures. — [Capterra AU JobsPikr](https://www.capterra.com.au/software/209085/jobspikr)
- Techmap sells an Australia feed on AWS Marketplace: a rolling 3-month feed averaging about 236.7K new postings a month (mid-2026). Priced by contract; no public rate. — [AWS Marketplace Techmap AU](https://aws.amazon.com/marketplace/pp/prodview-2teqr3d5hiy4i)
- Lightcast has had Australian postings data since January 2012 (coverage expanded 2019, 2022, 2025). Its API product is aimed at labour-market analytics; pricing is by engagement. — [Lightcast KB](https://kb.lightcast.io/en/articles/10070429-global-job-posting-start-month); [Lightcast Job Postings API docs](https://docs.lightcast.io/lightcast-api/docs/general-labor-market-data-job-postings)
- LinkUp indexes jobs only from employer websites ("67,000 companies", 195 countries). Pricing is custom. — [LinkUp data](https://linkup.com/data)
- Fantastic.jobs' API endpoints target the US, Canada and UK. Its Apify career-site actor costs from US$4 per 1,000 jobs. — [Fantastic.jobs article](https://fantastic.jobs/article/best-job-posting-apis); [Apify Fantastic.jobs actor](https://apify.com/fantastic-jobs/career-site-job-listing-api)
- Apify hosts many scrapers for SEEK, Jora, Jooble, Careerjet and Workforce Australia. Responsibility for complying with source ToS stays with the user. — [Apify Jora scraper](https://apify.com/ahmed_jasarevic/jora-scraper); [Apify Jooble scraper](https://apify.com/unfenced-group/jooble-scraper.md)

### Inferences
- These vendors' licences generally cover internal analytics. Republishing listings publicly would need explicit redistribution rights; expect a higher price or a refusal. This is an inference: no vendor licence was read in full.
- Data scraped from employer career sites (LinkUp, Fantastic.jobs-style) carries the least legal risk to republish, since the employer published it. Most AU salons are small businesses without ATS career pages, so coverage of salon jobs would be thin.
- For a pre-revenue startup, these are poor value compared with free publisher APIs. They could be a one-off market-sizing purchase.

### Gaps
- No vendor published hair-and-beauty-specific AU volumes or redistribution licence terms.
- Bright Data job datasets: not researched in this pass (tool budget).

## 5. Programmatic and feed marketplaces (paid CPC feeds for a niche board)

### Takeaway
Programmatic exchanges (Appcast, Joveo, JobTarget, Talroo, JobG8) do pay niche boards per click for showing their clients' jobs. Their demand is overwhelmingly US/UK, they have traffic thresholds, and there is little evidence of AU hair & beauty demand. Talent.com's publisher feed (section 1) is the most realistic paid feed for an AU board.

### Cited Findings
- Appcast's network spans "30,000+ job sites". Appcast says it has no spend quotas with publishers and allocates spend by performance. — [Appcast Xcelerate](https://www.appcast.io/?p=21); [Appcast programmatic exchange](https://appcast.io/?p=140993)
- Joveo distributes jobs to major and "niche and diversity-focused boards". The Fountain integration of Joveo is limited to US and Canada openings. — [Fountain announcement](https://new.fountain.com/announcements/ann_VtUkvbMFQVmui); [Joveo on Appcast](https://www.joveo.com/blog/appcast-compare-other-job-advertising-platforms/)
- Talroo's publisher program pays on valid job-seeker clicks (CPC), via XML feed or API, and requires a business history. — [Talroo publisher program](https://docs.talroo.com/docs/guides/publisher-program/); [Talroo publisher feed spec](https://docs.talroo.com/docs/guides/publisher-program/publisher-xml-feed)
- JobTarget's publisher network checks minimum traffic thresholds and integration capability. — [JobTarget publisher network](https://www.jobtarget.com/blog/publisher-network-connects-25000-job-sites)
- WhatJobs runs a publisher program with a Job Feed API. — [WhatJobs publisher program](https://www.whatjobs.com/affiliates)
- JobG8 runs an international job-distribution network. — [JobG8](https://www.jobg8.com/)

### Inferences
- Appcast and Joveo have no public publisher sign-up page; onboarding is by sales contact. A new AU niche board with little traffic is unlikely to get meaningful CPC budget at first.
- The realistic order for Salon Staff: (1) its own salon-posted jobs; (2) Talent.com or Careerjet publisher feeds filtered by hair and beauty keywords, as a backfill that earns per click; (3) Adzuna with a licence. Apply clicks for these jobs leave the site.

### Gaps
- No AU-specific CPC rates or AU publisher eligibility found for Appcast, Joveo, Talroo, JobG8 or WhatJobs.
- Whether any of these exchanges carry AU salon or beauty clients' campaigns (for example national chains) is unknown.
