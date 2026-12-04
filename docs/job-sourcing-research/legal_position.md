# Legal position in Australia on scraping, copying or republishing job ads (SEEK, Indeed, Jora, LinkedIn, employer careers pages)

Research notes for a founder, not legal advice. Researched 4 December 2026. Most Australian material here is law-firm commentary rather than judgments: Australia has **no reported judgment on web scraping of job ads or on scraping as a breach of website terms**. Where a point is settled law it is labelled **[settled]**; where it is commentary or an inference it is labelled **[commentary]** or **[inference]**. A technology/IP lawyer should review the final design before any automated ingestion of third-party listings goes live.

## 1. Copyright: are job ads and job-listing databases protected? Does title + link + snippet differ from copying full descriptions?

### Takeaway
An individual job ad's full description is very likely an original literary work (written by the employer or recruiter, not the board), so copying full descriptions is the main copyright risk. Bare facts (title, salon name, suburb, pay, job type) and a database of them are weakly protected after *IceTV* and *Telstra v Phone Directories*, and Australia has no separate database right. A short title plus link plus minimal factual fields is far lower risk; a short snippet is probably fine but untested for job ads.

### Cited Findings
- **[settled]** *IceTV Pty Ltd v Nine Network Australia Pty Ltd* [2009] HCA 14: the High Court held IceTV did not infringe Nine's copyright in its weekly TV schedules by reproducing programme time-and-title information; the decision raised the originality bar for compilations and focused on the independent intellectual effort of human authors directed to expression, not effort in gathering facts. — [Wikipedia summary](https://en.wikipedia.org/wiki/IceTV_Pty_Ltd_v_Nine_Network_Australia_Pty_Ltd); [Allens (Mallesons) summary via search, firm page blocked fetching](https://www.mallesons.com/au/en/insights/latest-thinking/screen-scraping.html) (judgment: [AustLII [2009] HCA 14](http://www.austlii.edu.au/au/cases/cth/HCA/2009/14.html))
- **[settled]** *Telstra Corporation Ltd v Phone Directories Company Pty Ltd* [2010] FCAFC 149: the Full Federal Court upheld the finding that copyright did not subsist in the White and Yellow Pages, because they were produced largely by automated processes without identifiable human authors exercising independent intellectual effort; this effectively displaced the earlier *Desktop Marketing* (2002) "sweat of the brow" approach. — [Federal Court judgment](https://www.judgments.fedcourt.gov.au/judgments/Judgments/fca/full/2010/2010fcafc0149); [LegalVision](https://legalvision.com.au/scrape-data/)
- **[commentary]** Australia has no stand-alone database right; database content is only protected if its selection or arrangement is original; individual facts are generally not protected, but original text, images and substantial parts of compilations often are; copying substantial chunks of content is higher risk than extracting minimal factual fields. — [Sprintlaw (2 July 2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/)
- **[settled, first instance]** *Fairfax Media Publications v Reed International Books Australia* [2010] FCA 984 (Bennett J, 7 Sep 2010): newspaper headlines were generally too insubstantial to be copyright works; even if protected, Reed's abstracts (which reproduced AFR headlines) were fair dealing for reporting news under s 42(1)(b) with sufficient acknowledgement; the compilation/edition claim failed because the abstracts did not reproduce the AFR's arrangement. Fairfax did not argue the abstracts infringed the articles themselves. — [Federal Court judgment](https://www.judgments.fedcourt.gov.au/judgments/Judgments/fca/single/2010/2010fca0984); [Mondaq commentary](https://mondaq.com/australia/media-telecoms-it-entertainment/109846/is-there-copyright-in-this-headline-not-according-to-the-federal-court)
- **[settled]** *Hardingham v RP Data* [2022] HCA 39: concerned real-estate listing photos and floor plans reused by RP Data (CoreLogic) after REA listings; the High Court found no infringement because of the scope of the licence granted via the agency, reversing the Full Federal Court. Shows that listing photos are copyright works and the outcome turned on licence terms. — [High Court judgment summary](https://mta-sts.hcourt.gov.au/assets/publications/judgment-summaries/2022/hca-39-2022-12-14.pdf); [MinterEllison](https://www.minterellison.com/insights/2023/03/implied-ip-licences-high-court-rules-in-favour-of-realestate-com-au)
- **[pending/unknown]** REA Group sued Domain in the Federal Court (reported late 2024) alleging Domain scraped 181 exclusive realestate.com.au listings onto its Pricefinder and Insight platforms and infringed copyright in photos and floor plans; Domain said it obtained the data under contractual arrangements and removed the 181 listings after seeing REA's evidence. — [OnlineMarketplaces](https://www.onlinemarketplaces.com/articles/rea-group-sues-domain-for-data-scraping-and-copyright-infringement/). I found no judgment or reported settlement.
- SEEK's AU terms claim "The SEEK Group owns all intellectual property rights associated with our websites and apps" but contain no clause specifically on ownership of copyright in individual job ads. — [SEEK website terms, updated 20 July 2026](https://au.seek.com/terms)

### Inferences
- **[inference]** Copyright in a job ad's description most likely belongs to the employer/recruiter who wrote it (or is licensed to the board), not to SEEK per se; but the board can still sue in contract and may hold an exclusive licence. Either way, copying full descriptions from a board without permission is the riskiest pattern.
- **[inference]** A job title is analogous to a headline (*Fairfax v Reed*): probably not a substantial part. Factual fields (salon, suburb, pay, hours) are facts. A one-to-two sentence snippet is probably not a "substantial part" of the description, but substantiality is qualitative, so a distinctive opening paragraph could still be. Fair dealing for "reporting news" (s 42) is unlikely to cover a commercial job board.
- **[inference]** Copying a board's *selection/ordering* (e.g. "all hairdresser jobs in Bondi") is weak copyright territory post-*Telstra*, but contract and ACL still apply.
- **[inference]** Logos and salon photos in ads are separate artistic works; do not copy them.

### Gaps
- No Australian case specifically on copying classified or job ads was found. Danish *Jobindex v Google* (2023) was mentioned in search results but not verified.
- REA v Domain (181 listings) outcome not found; worth a Federal Court file search.
- IceTV holding detail is from secondary summaries; judgment not fetched.

## 2. Contract / terms of use (SEEK, Indeed, Jora, LinkedIn); enforceability of browse-wrap; litigation; overseas analogues

### Takeaway
All four platforms prohibit scraping and reuse in their terms. Whether those terms bind a scraper that never signs up (browse-wrap) is untested in Australia and commonly assumed to be weak, but any account holder (e.g. if Salon Staff ever registers as an advertiser or uses SEEK's API) is clearly bound. No Australian court has ruled on scraping as breach of contract. Overseas cases (hiQ, Ryanair) show the contract route is where platforms win.

### Cited Findings
**SEEK (au.seek.com/terms, last updated 20 July 2026; Victorian law, exclusive jurisdiction of Victorian courts, cl 20(b))** — [SEEK terms](https://au.seek.com/terms)
- cl 7(d): "You may not use data mining, robots, screen scraping, or similar automated data gathering..."
- cl 9(b): must not use "any automated process, script, tool, bot, scraper or other technical means" to "access, query, search, copy, collect, mine or harvest information"; cl 9(d): circumventing these measures is prohibited.
- cl 7(b)(ii)/8(d): no "aggregating, copying or duplicating in any manner any of the Content", "including expired job postings".
- cl 5(c): content only for "personal, non-commercial purposes"; cl 7(c): no "unauthorised commercial use".
- SEEK offers a licensed API with its own terms (sanctioned programmatic route). — [SEEK API terms PDF](https://www.seek.com.au/content/terms/new-api-terms-seek-au.pdf)
- SEEK's employer product terms say ads may appear on partner sites such as Jora. — [SEEK product terms (via search)](https://talent.seek.com.au/support/productterms)

**Indeed (au.indeed.com/legal, last updated 29 September 2026)** — [Indeed terms](https://au.indeed.com/legal)
- Job seeker licence is for the "personal, non-commercial purpose of seeking employment"; licence "automatically revoked upon your attempt to use the Site for any other purpose".
- Prohibits automation/bots of the Indeed Apply process.
- Indeed says job ads "are indexed and posted in an automated manner" (i.e. Indeed itself crawls); job boards may only post ads on their own behalf unless they conform to Indeed's Job Board Inclusion Guidelines.

**Jora (au.jora.com terms)** — [Jora terms](https://au.jora.com/cms/terms-of-service) (summarised via search; direct fetch failed)
- Site owned by Job Seeker Pty Ltd; users may not use data mining, robots, screen scraping or similar tools to reproduce its information elsewhere. Jora itself indexes jobs automatically and does not review them. Third-party sources say Jora is SEEK-owned; not verified from a primary source.

**LinkedIn (User Agreement effective 3 November 2025; California law, Santa Clara County courts for non-EU users)** — [LinkedIn User Agreement](https://www.linkedin.com/legal/user-agreement)
- s 8.2: must not "use software, devices, scripts, robots or any other means or processes... to scrape or copy the Services, including profiles and other data"; must not "Copy, use, display or distribute any information (including content) obtained from the Services... without the consent of the content owner"; no bypassing "access controls or use limits"; no bots; no monetising "the Services or related data".

**Enforceability in Australia**
- **[commentary]** "It is generally assumed that a 'browsewrap contract' will not be enforceable in Australia"; clickwrap likely enforceable; scraping in breach of terms prohibiting commercial scraping "could" be breach of contract but "this issue has not been judicially considered in Australia"; further difficulty establishing contract formation where no human is involved (bots). — [Allens/Mallesons (via search)](https://www.mallesons.com/au/en/insights/latest-thinking/screen-scraping.html)
- **[settled, first instance]** *Dialogue Consulting v Instagram* [2020] FCA 1846: Beach J held Instagram's sign-in-wrap terms formed an enforceable contract, emphasising conspicuous notice. — [Gilbert + Tobin](https://www.gtlaw.com.au/insights/dialogue-v-instagram-drafting-enforceable-internet-contracts)

**Australian disputes found**
- No SEEK lawsuit against a scraper or a job-ad copier was found. The only SEEK Federal Court matter found was *Employment Hero v SEEK* (2025): Employment Hero alleged anticompetitive conduct when SEEK cut its API access; SEEK said the dispute concerned contractual and privacy breaches under its API terms; the proceedings were discontinued and SEEK restored API access. — [SmartCompany](https://www.smartcompany.com.au/exclusive/seek-employment-hero-federal-court-case-discontinued-api/); [Employment Hero](https://employmenthero.com/blog/employment-hero-seek-update/); [SEEK statement](https://nz.seek.com/about/news/article/statement-seek-employment-hero)
- REA v Domain scraping claim (2024): see section 1.

**Overseas analogues (not Australian law)**
- *hiQ Labs v LinkedIn* (US): after the Ninth Circuit's 2022 view that scraping public data likely was not "without authorization" under the CFAA, the district court on 4 Nov 2022 found hiQ breached LinkedIn's User Agreement by scraping; the case ended with a December 2022 stipulated consent judgment: US$500,000 against hiQ, permanent injunction to stop scraping and delete scraped data and code; no binding precedent from the settlement. — [Proskauer](https://newmedialaw.proskauer.com/2022/12/08/hiq-and-linkedin-reach-proposed-settlement-in-landmark-scraping-case/); [Morgan Lewis](https://www.morganlewis.com/blogs/sourcingatmorganlewis/2022/12/linkedin-v-hiq-landmark-data-scraping-suit-provides-guidance-to-data-scrapers-and-web-operators); [Wikipedia](https://en.wikipedia.org/wiki/HiQ_Labs_v._LinkedIn)
- *Ryanair v PR Aviation* (CJEU, C-30/14, Jan 2015): where a database is protected by neither copyright nor the EU sui generis right, the Database Directive does not stop the owner restricting use by contract (website terms prohibiting automated extraction for commercial purposes), subject to national law. — [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case); [Kluwer Copyright Blog](https://legalblogs.wolterskluwer.com/copyright-blog/ryanair-ltd-v-pr-aviation-bv-contracts-rights-and-users-in-a-low-cost-database-law/)

### Inferences
- **[inference]** Ryanair is the closest analogy to post-*Telstra* Australia: where copyright is weak, platforms will rely on contract. Australia has no database right, so terms are SEEK's main lever, and SEEK's terms are explicit and commercially motivated.
- **[inference]** Even if browse-wrap is weak, a competitor-board scraping program invites a cease-and-desist, IP blocking and possibly claims framed under the ACL or trespass-to-chattels-style theories; the legal cost of defending an untested point is itself the main risk for a start-up.
- **[inference]** Any Salon Staff staff account on SEEK, Indeed or LinkedIn (e.g. to post ads or research) would make clickwrap/sign-in-wrap terms clearly binding on the company.
- **[inference]** Indeed's Job Board Inclusion Guidelines are a route for Salon Staff's *own* jobs to be distributed via Indeed, not a licence to take Indeed's.

### Gaps
- Indeed's full terms (clauses on scraping/crawling, governing law for AU) were truncated in fetch; Indeed's Job Board Inclusion Guidelines not read.
- Jora terms read only through search snippet.
- No Australian judgment on browse-wrap in a scraping context.

## 3. Computer misuse: Criminal Code Act 1995 (Cth) Part 10.7

### Takeaway
Scraping publicly accessible pages is very unlikely to be "unauthorised access to restricted data". The criminal risk starts when a scraper gets past an access control: logins, paywalls, using credentials, or (arguably) defeating technical blocks such as CAPTCHAs or IP bans.

### Cited Findings
- s 478.1: offence to cause unauthorised access to or modification of "restricted data", intending to and knowing it is unauthorised; "restricted data" is data held in a computer and protected by an access control system (e.g. password); Commonwealth nexus includes access via a telecommunications service; max 2 years' imprisonment. State equivalents exist (e.g. Crimes Act 1900 (NSW) s 308H). — [Mondaq: unauthorised computer function offences](https://www.mondaq.com/australia/crime/1308696/unauthorised-computer-function-offences-in-australia); [Council of Europe Octopus legal profile: Australia](https://rm.coe.int/octocom-legal-profile-australia/16809e5931)
- **[commentary]** Criminal risk in scraping is mainly where scrapers bypass logins, paywalls or technical barriers such as CAPTCHAs; criminal issues are unusual in everyday scraping. — [Sprintlaw (2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/); [LegalVision](https://legalvision.com.au/scrape-data/)
- Other Part 10.7 offences (e.g. s 477.3 unauthorised impairment of electronic communication) could be relevant to aggressive crawling that degrades a site. — [Mondaq](https://www.mondaq.com/australia/crime/1308696/unauthorised-computer-function-offences-in-australia) (general discussion of Part 10.7 offences)

### Inferences
- **[inference]** Ignoring robots.txt alone is not an "access control system", but continuing after IP blocks or using rotating proxies/headless browsers to evade bot detection makes "knowing it is unauthorised" much easier to argue, and is reputationally damaging.
- **[inference]** CAPTCHA-solving and logged-in scraping of LinkedIn/SEEK should be treated as off-limits.

### Gaps
- No Australian prosecution or civil case applying s 478.1 to web scraping was found.

## 4. Privacy Act 1988 and APPs: personal information in job ads; OAIC on scraping; 2024 reforms

### Takeaway
Job ads often contain personal information (contact names, direct mobiles, personal emails). Publicly available information is still regulated: collection must be reasonably necessary and by "lawful and fair means" (APP 3.5), with notice (APP 5) and data quality (APP 10). The OAIC has found scraping unfair in the right facts. Salon Staff should strip personal contact details from any ingested listing and point applicants to the source instead.

### Cited Findings
- 24 Aug 2023 joint statement by the OAIC and 11 other privacy regulators: publicly accessible personal information is still subject to privacy law; platforms should protect against unlawful scraping; mass scraping incidents can be reportable data breaches. A concluding joint statement followed on 28 Oct 2024. — [OAIC media release](https://www.oaic.gov.au/news/media-centre/global-expectations-of-social-media-platforms-and-other-sites-to-safeguard-against-unlawful-data-scraping); [OAIC follow-up](https://www.oaic.gov.au/news/media-centre/global-privacy-authorities-issue-follow-up-joint-statement-on-data-scraping)
- OAIC determinations: *Clearview AI* (2021) found breaches of APP 3 (collecting sensitive biometric information without consent) and APP 1, with the OAIC noting Clearview kept collecting after the investigation began; on review the AAT did not uphold the APP 3.5 (lawful and fair) and APP 5 findings. *DG Institute / Property Lovers* (2025): scraping court lists and death/funeral notices for lead lists was unfair collection under APP 3.5 given individuals' vulnerability and possible harm, breached APP 5 notification and APP 10 data quality, privacy policies did not describe the scraping; data ordered destroyed and an apology published. "Publication online does not negate the need for compliance with the APPs." — [DLA Piper Privacy Matters, 8 Sep 2025](https://privacymatters.dlapiper.com/2025/09/australia-scraping-the-barrel-when-data-scraping-breaches-the-privacy-act/)
- Privacy Act applies to "APP entities", generally organisations with annual turnover above $3 million plus certain small businesses. — [Sprintlaw (2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/)
- Privacy and Other Legislation Amendment Act 2024 (assent 10 Dec 2024): first tranche of reforms, including a statutory tort for serious invasions of privacy (commencing by 10 June 2025), new penalty tiers and OAIC infringement notice powers, automated decision-making transparency from 10 Dec 2026, and a Children's Online Privacy Code due by 10 Dec 2026. — [MinterEllison](https://www.minterellison.com/insights/2025/01/privacy-and-other-legislation-amendment-act-2024-now-in-effect); [OAIC](https://www.oaic.gov.au/news/media-centre/pasing-of-bill-a-significant-step-for-australias-privacy-law); [Bills Digest](https://www.aph.gov.au/Parliamentary_Business/Bills_Legislation/bd/bd2425/25bd016)

### Inferences
- **[inference]** Salon Staff verifies job seekers' phones and collects work-rights declarations; it may be an APP entity regardless of turnover if it trades in personal information, or will grow into one. Plan as if the APPs apply.
- **[inference]** Republishing a salon manager's personal mobile scraped from a SEEK ad, without the salon's involvement, is the kind of context where the OAIC could find collection unfair. Low-risk pattern: do not store or show individual names/phones/emails from third-party ads; link to the source.
- **[inference]** The new statutory tort targets serious, intentional or reckless invasions; ordinary business contact details in job ads are unlikely to meet that threshold, but it adds to the downside of careless handling.

### Gaps
- Whether a 2026 "tranche 2" (e.g. removal of the small business exemption, a "fair and reasonable" test) has been introduced or passed was not confirmed in this research. Check current status before launch.
- OAIC determination texts were not read directly (DLA Piper summary only).

## 5. Spam Act 2003: contacting salons whose emails were harvested from ads

### Takeaway
Do not build an outreach list by scraping salon emails from job ads and cold-emailing them. Harvested-address lists are specifically regulated, and published-address "inferred consent" is narrow: it only covers messages relevant to the recipient's work role and only if the address wasn't published with a no-spam statement. Phone calls are not covered by the Spam Act (they fall under Do Not Call rules), but SMS are.

### Cited Findings
- s 4: "address-harvesting software" means software specifically designed or marketed for searching the internet for electronic addresses and collecting/compiling them; a "harvested-address list" is one whose production is "to any extent... directly or indirectly attributable to the use of address-harvesting software". — [Spam Act 2003, compilation 10 March 2016](https://www.legislation.gov.au/C2004A01214/2016-03-10/2016-03-10/text/original/epub/OEBPS/document_1/document_1.html) (older compilation; check the latest)
- ss 20–22 prohibit supplying, acquiring or using address-harvesting software or harvested-address lists; under s 22(2) the use prohibition does not apply if the use was not in connection with sending commercial electronic messages in contravention of s 16. — same source
- Sch 2 cl 4: consent "may not be inferred... from the mere fact that the relevant electronic address has been published"; exception where the address is conspicuously published, it is reasonable to assume publication was with the holder's agreement, there is no statement that the holder does not want unsolicited commercial messages, and the message is relevant to the recipient's work-related business, functions or role. — same source
- ACMA: inferred consent is "not as reliable" as express consent, and the sender bears the onus of proving consent. — [ACMA (via search)](https://www.acma.gov.au/Industry/Marketers/Anti-Spam)
- Federal Court has enforced the harvesting provisions (e.g. *ACMA v Clarity1* [2006] FCA 410, where harvesting software was used to compile lists). — [Federal Court judgment](https://www.judgments.fedcourt.gov.au/judgments/Judgments/fca/single/2006/2006fca0410)

### Inferences
- **[inference]** A one-off, individually written email to a salon's conspicuously published business address offering to list their job for free may fall within cl 4 inferred consent (it relates to their hiring function), but needs sender identification and a functional unsubscribe. A scraped bulk list is the danger zone.
- **[inference]** Using a scraper that harvests emails from job ads is arguably "address-harvesting software" if marketed/designed for that; even a custom script feeding a mailing list could produce a "harvested-address list".

### Gaps
- Current civil penalty amounts were not retrieved; check ACMA enforcement pages.

## 6. Australian Consumer Law: stale or filled jobs, implied relationships

### Takeaway
Republishing jobs that are filled, expired or not genuinely open, or implying the salon advertises with or endorses Salon Staff, risks misleading or deceptive conduct (ACL s 18) and false representations about sponsorship/affiliation (s 29). The safer design is freshness checks, clear "Found on [source]/via employer site" attribution, and quick removal.

### Cited Findings
- **[commentary]** Misleading conduct under ACL s 18 may arise if scraped data is inaccurate or misrepresented. — [Sprintlaw (2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/)
- REA v Domain (2017): Domain's "most listings" advertising claims in Sydney were found misleading; most other claims were puffery. Shows the major marketplaces litigate comparative listing-volume claims. — [B&T](https://www.bandt.com.au/rea-domain-end-long-running-spat-court/)
- Google's JobPosting policies: "We don't allow expired job postings"; jobs no longer open "must be expired" (validThrough in the past, or remove the page/markup); if filled early, "remove the job posting"; no fake or non-existent jobs; third-party job sites must not modify the employer's job title. — [Google Search Central: JobPosting](https://developers.google.com/search/docs/appearance/structured-data/job-posting)

### Inferences
- **[inference]** Boasting "1,000+ salon jobs" when most are scraped or stale is the kind of claim a competitor (SEEK) or the ACCC could challenge.
- **[inference]** Showing a salon's name and logo on a scraped job in the same layout as paying/claimed salons could imply a relationship (s 29(1)(h)); label imported jobs clearly and don't put them on the salon's directory page as if the salon posted them unless claimed.
- **[inference]** Directing job seekers to apply on Salon Staff for a job the salon never posted there (so the salon never sees the application) is a misleading-conduct and reputational risk; link out to the original application route instead.

### Gaps
- No ACCC action or case specifically about job aggregators republishing stale ads was found. ACL ss 18/29 text not fetched in this session ([Competition and Consumer Act 2010, Sch 2](https://www.legislation.gov.au/C2004A00109/latest/text)).

## 7. Safer patterns used by aggregators

### Takeaway
Lowest-risk order: (1) jobs salons post themselves or via feeds they authorise; (2) jobs from employers' own careers pages and their published schema.org JobPosting markup, shown as title + key facts + short snippet + link out, with robots.txt honoured and fast takedown; (3) licensed feeds/APIs (SEEK API, ATS partner feeds). Scraping SEEK, Indeed, Jora or LinkedIn is the highest-risk option on every axis (contract, copyright in descriptions, ACL, relationship with the market's dominant player).

### Cited Findings
- Indeed and Jora themselves index jobs automatically from other sites, showing aggregation is an accepted industry model, but both forbid others from scraping them. — [Indeed terms](https://au.indeed.com/legal); [Jora terms](https://au.jora.com/cms/terms-of-service)
- SEEK provides a licensed API with terms; SEEK has cut API access for alleged breaches of those terms (Employment Hero, 2025). — [SEEK API terms](https://www.seek.com.au/content/terms/new-api-terms-seek-au.pdf); [SmartCompany](https://www.smartcompany.com.au/exclusive/seek-employment-hero-federal-court-case-discontinued-api/)
- Google supports JobPosting markup from employers and job sites; only employers can provide baseSalary; third-party sites must keep the title as received from the employer; expired postings must be expired or removed. — [Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/job-posting)
- Data-minimisation and lawful/fair-means expectations for scrapers of personal information (prefer direct collection; minimise fields; describe scraping in the privacy policy). — [DLA Piper (Sep 2025)](https://privacymatters.dlapiper.com/2025/09/australia-scraping-the-barrel-when-data-scraping-breaches-the-privacy-act/)
- Copying minimal factual fields is lower copyright risk than copying substantial text. — [Sprintlaw (2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/)
- Avoid logins, CAPTCHAs and technical protections. — [Sprintlaw (2025)](https://sprintlaw.com.au/articles/is-web-scraping-legal-in-australia-essential-business-compliance-guide/)

### Inferences (suggested checklist; lawyer to confirm)
- **[inference]** Source only from employer-controlled pages (salon websites, ATS-hosted careers pages) or feeds the employer or ATS has authorised; never from SEEK/Indeed/Jora/LinkedIn.
- **[inference]** Honour robots.txt and the site's terms; identify the crawler in the User-Agent with a contact URL; rate-limit; stop on any block; never use logins, proxies to evade bans, or CAPTCHA solving.
- **[inference]** Display title, salon name, suburb, job type, pay (if stated), posted date and a 1–2 sentence snippet; "Apply on [salon] website" link to the original; no full description, no logos/photos unless licensed, no personal contact details.
- **[inference]** Re-check source URLs frequently (e.g. daily) and drop jobs whose page or JobPosting markup has gone or whose validThrough has passed; auto-expire after a short maximum age.
- **[inference]** Label imported jobs clearly ("Imported from the salon's website, not posted on Salon Staff"); offer the salon a one-click claim to take over or remove the listing; publish a takedown contact and act within e.g. 24–48 hours; keep an audit trail.
- **[inference]** Prefer opt-in: invite salons to connect their careers page or ATS feed. This turns scraping into a licence and aligns with the directory "claim your salon" flow.
- **[inference]** Do not use scraped contact details for marketing (Spam Act) and update the privacy policy to describe any automated collection.

### Gaps
- Australian aggregators' own published policies (e.g. how Jora or Adzuna handle robots.txt or takedown) were not researched.
- Whether major salon-industry ATS/booking platforms offer job feeds was out of scope.
- Points that need a lawyer: whether SEEK's terms bind a non-registered crawler; whether snippets of job descriptions are a "substantial part"; APP entity status and privacy-policy wording; ACL labelling of imported jobs; any outreach program to salons.
