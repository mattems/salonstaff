# D-51 Status changes and withdrawals in the conversation, and closing it

**Status:** Accepted (2026-12-11). Changes D-39 (which statuses can tell the applicant) and D-19
(a conversation can be closed).

**Decision.**

- **Every status change asks first.** On the website and in the app, moving an applicant (one or
  several) opens a confirmation: "Move Jess from Viewed to Shortlisted?", with:
  - **Tell Jess** (on by default for shortlisted, interview, hired and not progressing, off for
    new and viewed, as before; any change can now be shared);
  - **a message** to send with it, shown only while Tell is on. Moving several, the same message
    goes to each, with `{firstName}` filled in;
  - **Close the conversation**, so they can't write back.
- **The thread keeps the history.** A status change is a note in the conversation at the time it
  happened: the salon's team always sees it; the job seeker sees it only if they were told.
  A withdrawal is a note too ("Jess withdrew their application for Senior Colourist"), seen by both,
  and the salon is asked whether to close the conversation. Closing and reopening are notes as well.
- **Closing.** A closed conversation takes no messages from the job seeker ("The salon closed this
  conversation"). The salon can reopen it, writing to them reopens it, and so does a new application
  from them. It's the one conversation per salon and person (D-19), so closing covers all their
  applications to that salon.
- **As built.** `conversation_messages.kind` gains `status_changed`, `withdrawn`, `closed` and
  `reopened`, with `from_status`, `to_status` and `seeker_sees` (false for a status change the job
  seeker wasn't told about: left out of everything they read, their unread counts and the live
  room, and it doesn't move the conversation up their inbox). `conversations.closed_at` and
  `closed_by`. Each note has a plain `body` ("Application moved to Shortlisted") so app versions from
  before show it as a message; `Message` gains `fromStatus`, `toStatus` and `teamOnly`. A
  withdrawal note isn't a reply: it doesn't lift the limits on writing to someone cold (T-03).
  The team can still open, read and close a conversation with someone it can no longer see (they
  withdrew, or hid their profile), under their first name and initial, but not write. `PATCH …/applications/{id}` takes `message` and `closeConversation`;
  `POST …/candidates/{userId}/conversation/close` and `/reopen`. `messageBlockerOf` has
  `conversation_closed`. Older apps that send no `notify` keep D-39's default.

**Why.** Matt: salons should confirm a status change, be able to say something with it and stop
the thread there, and the thread should show where the application got to, for both sides when
the salon shares it. A withdrawal should show up in the conversation, with the choice to close it.
