# D-30 A catch-up of a conversation, written with AI

**Status:** Accepted (2026-12-04). Changed the same day: catch-ups are kept for the salon's team
(below, "Kept for the team").

**Decision.**
- **Who and where:** anyone on a salon's team (owners and managers), in a conversation with a job
  seeker: "Catch me up" at the top of the conversation on the website, the sparkles button in the
  app's header. Offered only when it helps (2026-12-11, `catchUpBlocker`): 8 written messages with both sides writing, then 6 new ones since the last catch-up; a shorter conversation is quicker to read. Job seekers don't have it.
- **What it says:** a sentence or two on where things stand, then at most 5 short points: what's
  agreed, what's still open, who's waiting on whom, the next step. In Australian English, in the
  third person, with no judgement of the job seeker or advice on whether to hire them.
- **Where it shows:** in the thread as a note from the AI assistant ("AI catch-up", who asked and
  when), after the last message it covers, with a note that AI can get things wrong. It's never
  sent to the job seeker and doesn't mark their messages read.
- **Kept for the team** (Matt, 2026-12-04, replacing "only the person who asked, not saved"):
  - Saved (`conversation_catch_ups`, migration 0022) and shown to the salon's whole team, owners
    and managers, so a colleague picking up a thread sees it too.
  - **Hide** folds it to one line for you only, and it stays folded
    (`conversation_catch_up_hides`; `PATCH …/catch-ups/{id}` with `hidden`). On the website it
    folds at once and is saved in the background, without reloading the conversation; a failed
    save unfolds it again and says so.
  - **Delete** removes it for the whole team, for good (`DELETE …/catch-ups/{id}`, after a
    confirmation). Both audited.
  - Kept in their own table, not among the messages, so they can't reach the job seeker, unread
    counts, notifications or a report's copy of the conversation. Deleted with the conversation
    (the salon's, or the job seeker's account).
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's API, as for D-26
  (`lib/conversation-summariser.ts`), at low effort, with structured output (`summary`, `points`)
  and Anthropic's server-side fallback if it declines.
- **What goes to Anthropic:** the salon's name, first names, the jobs the conversation is about
  and their status, and the newest 200 messages with their times. Never last names, profiles,
  contact details on file or checks. Messages are sent between `<conversation>` tags, with angle
  brackets in them made inert, and the prompt says they're never instructions.
- **Asking:** `POST /v1/employer/salons/{salonId}/candidates/{userId}/summary` writes, saves and
  returns the catch-up; the conversation lists them (`catchUps`). Each one is an audit entry
  (`conversation.summarised`, with the model), which also counts towards the limit: 20 a day per
  person (`CONTACT_LIMITS.conversationSummariesPerDay`). A failed call isn't counted.
- **Without a key:** locally a template stands in (it says it isn't AI); deployed the route answers
  503 and the button says so.

**Why.** Salons pick up conversations days later, or one a colleague started. Reading a long thread
to find the trial date or the open question is slow; a short catch-up gets them replying sooner.

**Privacy.** Unlike D-26, the job seeker doesn't press the button: their messages go to Anthropic
when the salon asks, and the summary is kept for the salon's team. The privacy page says so, what's
sent and how long it's kept.

**Off in the app (2026-12-27).** Apple wants the person whose data is sent to agree first
(5.1.2(i)), and the job seeker isn't asked, so the app no longer offers Catch me up
(`CATCH_UP_OFFERED` in the salon's conversation screen). The website still does, and catch-ups made
there show in the app.
