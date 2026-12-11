# D-54 Formatting in job ads, and no contact details in them

**Status:** Accepted (2026-12-11).

**Problem.** A job ad's "About the role" and "What you need" were plain text, so ads came out as
walls of text with home-made bullets. And nothing stopped a salon putting its phone number, email,
website or Instagram in the ad, which sends people around Salon Staff instead of applying (D-13).

## Decision

**Formatting.** Bold, italic, bulleted and numbered lists, and nothing else.

- **Stored as a small part of Markdown** in the same `description` and `requirements` columns:
  `**bold**`, `*italic*`, `- ` and `1. ` lines, a blank line between paragraphs, `\` to keep a
  character as written. Ads written before read the same, there's no migration, and an app from
  before (which shows the text as it is) sees only a few stars and dashes, not HTML.
- **One parser,** `parseRichText` in `packages/shared/src/rich-text.ts` (table-tested), is all that
  ever reads it: the website's job page, Google's `JobPosting` HTML (every word escaped), and the
  app's job screen each draw its blocks themselves. Nothing written can become HTML or a link.
- **The website's editor is Tiptap** (`apps/web/src/components/rich-text.tsx`) with only those
  marks and lists, and list items that don't nest. Anything else pasted in (headings, links,
  pictures) comes through as plain words. `richTextToTiptap` and `richTextFromTiptap` convert.
- The API takes and gives the text as it is (`JobDetail.description` says how to read it).

**No contact details.** `contactDetailIn` in `packages/shared/src/contact-details.ts`
(table-tested) finds an email address (also "name (at) gmail (dot) com"), an Australian or NZ phone
number, a link or web address, or a social media handle ("@salon", "Instagram: salon") in the
words of the ad. `jobInputSchema` refuses a title, description or requirements with one, saying
which and on which field: "Take out the phone number: people apply through Salon Staff". The
website checks it before sending, and the API on every post and change, so an ad that already has
one can't be saved again until it's taken out.

- Short phone numbers (an 8-digit landline, a 13 number) count only written in groups
  ("9123 4567"), since one run of digits is more often a reference. Pay ("$4000-5000"), years
  ("2019-2020"), postcodes and ABNs aren't phone numbers.
- Saying "we're on Instagram" is fine; a handle isn't.

## Why

Matt: salons should be able to add bold, italic and lists, and must not be able to put any contact
details or links in a job ad.
