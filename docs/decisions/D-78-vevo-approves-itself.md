# D-78 A VEVO email that passes everything approves itself, and staff double-check it

**Status:** Accepted and built (2026-12-18). Deployed 2026-12-19. Amends D-03 (how long a VEVO email
is kept) and D-08 (who decides a visa holder's right to work).

**Problem.** Since the Worker reads the VEVO PDF (D-08), most emails come with every item ticked,
and a visa holder still waits for staff to click Approve. Matt wanted them approved automatically,
"but i still want to do the double check".

## Decision

- **It approves itself when everything passes** (`vevoApprovesItself` in `packages/shared`):
  from Home Affairs (as every filed email is), its PDF read, checked in VEVO within 7 days of the
  email, the name matching their profile, a visa in effect and not expired, and unlimited work
  rights. Anything else waits for staff as before: a cross, limited work (whether its conditions
  suit is a judgement), or a PDF that couldn't be read.
- **They're verified at once.** The check gets its verification ID, and the person gets the same
  email and push as when staff approve one. The audit log records the approval as the system's
  (`check.verified`, reason "Approved automatically").
- **Staff double-check it afterwards.** Checks → Double-check lists them, and the menu's count
  includes them. The panel shows the checklist and the VEVO email, with **Looks right**
  (`check.double_checked`: the email is deleted, as on any decision) or **Unverify…** (the person
  is told your reason and asked to verify again; the email is deleted).
- **The email is kept until then, 14 days at most** (`VEVO_DOUBLE_CHECK_DAYS`). Not double-checked
  by then, the daily clean-up deletes it and what was noted from it (`check.double_check_lapsed`);
  the approval stands. So the D-03 rule bends only here: a decided check keeps its VEVO email for
  up to 14 days, never longer.

## Not covered

Someone could set their profile name to a friend's and have the friend send their VEVO email:
every item would pass, here and in a review by eye alike. Only the ID check, which compares the
profile name with an ID document, would catch it, and it isn't in place yet. Once it is,
approving by itself could require a passed ID check too.
