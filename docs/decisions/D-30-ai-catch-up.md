# D-30 A catch-up of a conversation, written with AI

**Status:** Accepted (2026-12-04).

**Decision.**
- **Who and where:** anyone on a salon's team (owners and managers), in a conversation with a job
  seeker: "Catch me up" at the top of the conversation on the website, the sparkles button in the
  app's header. Needs at least 2 written messages. Job seekers don't have it.
- **What it says:** a sentence or two on where things stand, then at most 5 short points: what's
  agreed, what's still open, who's waiting on whom, the next step. In Australian English, in the
  third person, with no judgement of the job seeker or advice on whether to hire them.
- **Where it shows:** in the thread, below the message that was newest when it was asked for,
  marked "Catch-up by AI" with a note that AI can get things wrong. Only the person who asked sees
  it, and it's gone when they leave or close it. It isn't saved, isn't sent to the job seeker, and
  doesn't mark their messages read.
- **Model:** Claude Opus 5.5 (`claude-opus-5-5`) through Anthropic's API, as for D-26
  (`lib/conversation-summariser.ts`), at low effort, with structured output (`summary`, `points`)
  and Anthropic's server-side fallback if it declines.
- **What goes to Anthropic:** the salon's name, first names, the jobs the conversation is about
  and their status, and the newest 200 messages with their times. Never last names, profiles,
  contact details on file or checks. Messages are sent between `<conversation>` tags, with angle
  brackets in them made inert, and the prompt says they're never instructions.
- **Nothing is kept:** `POST /v1/employer/salons/{salonId}/candidates/{userId}/summary` returns the
  catch-up. Each one is an audit entry (`conversation.summarised`, with the model), which also
  counts towards the limit: 20 a day per person (`CONTACT_LIMITS.conversationSummariesPerDay`). A
  failed call isn't counted.
- **Without a key:** locally a template stands in (it says it isn't AI); deployed the route answers
  503 and the button says so.

**Why.** Salons pick up conversations days later, or one a colleague started. Reading a long thread
to find the trial date or the open question is slow; a short catch-up gets them replying sooner.

**Privacy.** Unlike D-26, the job seeker doesn't press the button: their messages go to Anthropic
when the salon asks. The privacy page says so, and what's sent.
