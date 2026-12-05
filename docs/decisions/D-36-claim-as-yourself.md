# D-36 Claims are made as yourself, and an email code needs the email typed in full

**Status:** Accepted (2026-12-05).

**Decision.**
- **Who asked is the account.** The business is told who asked (in the code's email, text or call)
  by the account's own name, and the claim keeps the account's phone. `StartClaim.contactName` and
  `phone` are used only when the account has none; the website asks only for what's missing and
  otherwise shows "Claiming as …".
- **A code by email needs the listing's email typed in full** (`StartClaim.email`). The listing's
  address is only ever shown masked, as `e•••@t•••.com.au` (`maskEmail`: one letter of the name and
  of the domain, always three dots, the ending kept), so knowing it is part of the proof. The
  match ignores case and surrounding spaces (`sameEmail` in `rules.ts`). A wrong one sends nothing
  and is kept as a declined claim ("Wrong email"), so guesses count towards the 5 claims a day; it's
  never shown as the person's claim.
- **So does a code by text or call: the listing's number, typed in full** (`StartClaim.listingPhone`,
  added the same day at Matt's request). It's shown as `04•• ••• 678`; the match compares numbers
  as we'd dial them (`samePhone`), so spaces and `+61` don't matter but a landline needs its area
  code. A wrong one is kept as "Wrong number", the same as a wrong email.
- **The checkbox is short** ("I own or manage this business, or act for it"). Ticking it opens a
  dialog with what it means and a link to the terms for salons (`/terms#hiring`); it's ticked only
  once they press I agree.

**Why.** Matt found it odd to confirm a claim under a different name or phone from the account's,
wanted the business's email and number kept from claimants, and wanted the declaration shorter with its terms
explained.
