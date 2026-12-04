/** D-31: everyone's picture. A salon's team sets one on the account; salons see job seekers' photos in conversations. */
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { form, PNG, readySeeker, salonOwner, uid } from "./fixtures";
import { createTestApp, query } from "./helpers";

const png = () => form({ file: { bytes: PNG, name: "me.png", type: "image/png" } });
const keyOf = (url: string) => url.split("/").pop() as string;

interface Team {
  members: { name: string; photoUrl: string | null; you: boolean }[];
}

describe("a salon team member's picture", () => {
  it("is set, replaced and removed on the account, and shows on the team", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    expect((await owner.api<{ photoUrl: null }>("GET", "/v1/me")).body.photoUrl).toBeNull();

    // A dry run checks the file and stores nothing.
    const dry = await owner.api<{ photoUrl: null }>("POST", "/v1/me/photo?dry_run=true", png());
    expect(dry.status).toBe(200);
    expect((await owner.api<{ photoUrl: null }>("GET", "/v1/me")).body.photoUrl).toBeNull();

    const first = await owner.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    expect(first.status).toBe(200);
    expect(first.body.photoUrl).toMatch(/^http:\/\/localhost:8890\/media\/[0-9A-Za-z]+\.png$/);
    expect((await owner.api<{ photoUrl: string }>("GET", "/v1/me")).body.photoUrl).toBe(
      first.body.photoUrl,
    );
    const team = await owner.api<Team>("GET", owner.at("/team"));
    expect(team.body.members.find((m) => m.you)?.photoUrl).toBe(first.body.photoUrl);
    // Its file, for drawing.
    const image = await app.call("/v1/me/photo/image", { headers: { Cookie: owner.cookie } });
    expect(image.status).toBe(200);
    expect(image.headers.get("Content-Type")).toBe("image/png");

    // A new one replaces (and deletes) the old.
    const second = await owner.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    expect(second.body.photoUrl).not.toBe(first.body.photoUrl);
    expect((await app.call(`/media/${keyOf(first.body.photoUrl)}`)).status).toBe(404);

    const gone = await owner.api<{ photoUrl: null }>("DELETE", "/v1/me/photo");
    expect(gone.status).toBe(200);
    expect(gone.body.photoUrl).toBeNull();
    expect((await app.call(`/media/${keyOf(second.body.photoUrl)}`)).status).toBe(404);
    expect((await owner.api<{ photoUrl: null }>("GET", "/v1/me")).body.photoUrl).toBeNull();
    expect((await owner.api("GET", "/v1/me/photo/image")).status).toBe(404);

    const rows = await query<{ action: string }>(
      sql`select action from audit_log where actor_id = (select id from users where email = ${owner.email})
        and action like 'profile.photo%' order by occurred_at, id`,
    );
    expect(rows.map((r) => r.action)).toEqual([
      "profile.photo_set",
      "profile.photo_set",
      "profile.photo_removed",
    ]);
  });

  it("goes with the account when it's deleted", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const photo = await owner.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    expect((await owner.api("DELETE", "/v1/me")).status).toBe(200);
    expect((await app.call(`/media/${keyOf(photo.body.photoUrl)}`)).status).toBe(404);
  });

  it("is a job seeker's profile photo, so they make a profile first", async () => {
    const app = createTestApp();
    const fresh = await app.person(`Fresh ${uid()}`);
    expect((await fresh.api("POST", "/v1/me/photo", png())).status).toBe(409);

    const seeker = await readySeeker(app, "Pictured");
    const photo = await seeker.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    const me = await seeker.api<{ photoUrl: string; profile: { photoUrl: string } }>(
      "GET",
      "/v1/me",
    );
    expect(me.body.photoUrl).toBe(photo.body.photoUrl);
    expect(me.body.profile.photoUrl).toBe(photo.body.photoUrl);
  });
});

interface Sent {
  from: string;
  senderPhotoUrl: string | null;
}

interface Conversations {
  items: {
    candidateId: string;
    name: string;
    photoUrl: string | null;
    lastMessage: Sent | null;
  }[];
}

describe("a job seeker's photo in a salon's conversations", () => {
  it("shows while the salon may see their profile", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const seeker = await readySeeker(app, "Seen");
    const photo = await seeker.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    const { id } = (await seeker.api<{ id: string }>("GET", "/v1/me")).body;
    const wrote = await owner.api("POST", owner.at(`/candidates/${id}/messages`), {
      body: "Hi! Would you like to come in for a chat?",
    });
    expect(wrote.status).toBe(201);

    const mine = async () =>
      (await owner.api<Conversations>("GET", owner.at("/conversations"))).body.items.find(
        (c) => c.candidateId === id,
      );
    expect((await mine())?.photoUrl).toBe(photo.body.photoUrl);
    const thread = await owner.api<{ photoUrl: string | null }>(
      "GET",
      owner.at(`/candidates/${id}/conversation`),
    );
    expect(thread.body.photoUrl).toBe(photo.body.photoUrl);
    const desk = await owner.api<Conversations>("GET", "/v1/employer/conversations");
    expect(desk.body.items.find((c) => c.candidateId === id)?.photoUrl).toBe(photo.body.photoUrl);

    // Hidden from this salon (they never applied): the name stays, the photo goes.
    expect((await seeker.api("PUT", `/v1/me/hidden-salons/${salon.id}`)).status).toBe(200);
    const hidden = await mine();
    expect(hidden?.name).not.toBe("");
    expect(hidden?.photoUrl).toBeNull();
  });

  it("is on each message, with the team member's own picture on theirs", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const teamPhoto = await owner.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    const seeker = await readySeeker(app, "Chatty");
    const seekerPhoto = await seeker.api<{ photoUrl: string }>("POST", "/v1/me/photo", png());
    const { id } = (await seeker.api<{ id: string }>("GET", "/v1/me")).body;
    const wrote = await owner.api<Sent>("POST", owner.at(`/candidates/${id}/messages`), {
      body: "Hi! Would you like to come in for a chat?",
    });
    expect(wrote.body.senderPhotoUrl).toBe(teamPhoto.body.photoUrl);

    // The job seeker sees who wrote, with their picture.
    const inbox = await seeker.api<{ items: { id: string; lastMessage: Sent }[] }>(
      "GET",
      "/v1/me/conversations",
    );
    const conversation = inbox.body.items.find((c) => c.lastMessage.from === "salon");
    expect(conversation?.lastMessage.senderPhotoUrl).toBe(teamPhoto.body.photoUrl);
    const reply = await seeker.api<Sent>(
      "POST",
      `/v1/me/conversations/${conversation?.id}/messages`,
      { body: "Yes please!" },
    );
    expect(reply.status).toBe(201);
    expect(reply.body.senderPhotoUrl).toBe(seekerPhoto.body.photoUrl);
    const thread = await seeker.api<{ messages: Sent[] }>(
      "GET",
      `/v1/me/conversations/${conversation?.id}`,
    );
    expect(thread.body.messages.map((m) => m.senderPhotoUrl)).toEqual([
      teamPhoto.body.photoUrl,
      seekerPhoto.body.photoUrl,
    ]);

    // The salon sees the job seeker's, until they hide from it.
    const last = async () =>
      (await owner.api<Conversations>("GET", owner.at("/conversations"))).body.items.find(
        (c) => c.candidateId === id,
      )?.lastMessage;
    expect((await last())?.senderPhotoUrl).toBe(seekerPhoto.body.photoUrl);
    await seeker.api("PUT", `/v1/me/hidden-salons/${salon.id}`);
    expect((await last())?.senderPhotoUrl).toBeNull();
  });
});
