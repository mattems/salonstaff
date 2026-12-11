/** D-31: everyone's picture. A salon's team sets one on the account; salons see job seekers' photos in conversations. */
import { env } from "cloudflare:test";
import { randomBase62 } from "@salonstaff/shared";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { CLEAN_VERSION, cleanStoredPhotos } from "../src/lib/storage";
import { form, PNG, readySeeker, salonOwner, uid, verifiedSalonOwner } from "./fixtures";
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
    const { owner, salon } = await verifiedSalonOwner(app);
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

    // Hidden from this salon (they never applied): a first name and initial stay, the photo goes.
    expect((await seeker.api("PUT", `/v1/me/hidden-salons/${salon.id}`)).status).toBe(200);
    const hidden = await mine();
    expect(hidden?.name).not.toBe("");
    expect(hidden?.photoUrl).toBeNull();
  });

  it("is on each message, with the team member's own picture on theirs", async () => {
    const app = createTestApp();
    const { owner, salon } = await verifiedSalonOwner(app);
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

describe("what a published picture keeps (2026-12-11 audit, T-07)", () => {
  const jfif = [0xff, 0xe0, 0x00, 0x07, 0x4a, 0x46, 0x49, 0x46, 0x00];
  const scan = [0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9];
  const ascii = (s: string) => [...s].map((ch) => ch.charCodeAt(0));
  const jpeg = (...parts: number[][]) => new Uint8Array([0xff, 0xd8, ...parts.flat()]);
  const upload = (bytes: Uint8Array) =>
    form({ file: { bytes, name: "me.jpg", type: "image/jpeg" } });

  it("cuts a Motion Photo's video, and refuses a picture that can't be read", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const motion = jpeg(jfif, scan, ascii("ftypmp42 the video, with sound"));
    const saved = await owner.api<{ photoUrl: string }>("POST", "/v1/me/photo", upload(motion));
    expect(saved.status).toBe(200);
    const stored = await env.MEDIA.get(keyOf(saved.body.photoUrl));
    expect(new Uint8Array(await (stored as R2ObjectBody).arrayBuffer())).toEqual(jpeg(jfif, scan));
    expect(stored?.customMetadata?.clean).toBe(CLEAN_VERSION);

    // Cut short: no end to the picture. Refused, by a dry run too.
    const broken = jpeg(jfif, [0xff, 0xda, 0x00, 0x02, 0x11, 0x22]);
    for (const path of ["/v1/me/photo?dry_run=true", "/v1/me/photo"]) {
      const refused = await owner.api<{ code: string }>("POST", path, upload(broken));
      expect(refused.status, path).toBe(415);
      expect(refused.body.code).toBe("file_not_supported");
    }
  });

  it("re-cleans pictures stored under the old rules, and leaves unreadable ones marked", async () => {
    const motion = `${randomBase62(20)}.jpg`;
    const unreadable = `${randomBase62(20)}.jpg`;
    const http = { contentType: "image/jpeg" };
    await env.MEDIA.put(motion, jpeg(jfif, scan, ascii("the video")), {
      httpMetadata: http,
      customMetadata: { clean: "1" },
    });
    await env.MEDIA.put(unreadable, jpeg(jfif, ascii("not a picture")), { httpMetadata: http });
    // The local bucket is shared by every test file: run until ours are done.
    for (let i = 0; i < 20; i++) {
      const [a, b] = await Promise.all([env.MEDIA.head(motion), env.MEDIA.head(unreadable)]);
      if (a?.customMetadata?.clean === CLEAN_VERSION && b?.customMetadata?.clean) break;
      await cleanStoredPhotos(env as unknown as Env, 1000);
    }
    const cleaned = await env.MEDIA.get(motion);
    expect(new Uint8Array(await (cleaned as R2ObjectBody).arrayBuffer())).toEqual(jpeg(jfif, scan));
    expect(cleaned?.customMetadata?.clean).toBe(CLEAN_VERSION);
    expect((await env.MEDIA.head(unreadable))?.customMetadata?.clean).toBe(
      `unreadable-${CLEAN_VERSION}`,
    );
  });
});
