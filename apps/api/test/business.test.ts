import { describe, expect, it } from "vitest";
import {
  inviteToken,
  type MySalon,
  postJob,
  type SalonPerson,
  salonInput,
  salonOwner,
  teamMember,
} from "./fixtures";
import { createTestApp } from "./helpers";
import { admin, SKIP, staffMember } from "./staff";

type Team = {
  members: {
    userId: string;
    email: string | null;
    role: string;
    salonIds: string[] | null;
    canPay: boolean;
  }[];
};
type Business = { id: string; name: string; role: string; salons: number };

/** Another salon in the owner's business. */
async function addSalon(owner: SalonPerson) {
  const made = await owner.api<MySalon>("POST", "/v1/employer/salons", salonInput());
  expect(made.status).toBe(201);
  return made.body;
}

/** The salons someone reaches, by ID. */
async function reach(person: SalonPerson) {
  const me = await person.api<{ salons: { id: string }[] }>("GET", "/v1/me");
  return me.body.salons.map((s) => s.id).sort();
}

/** Someone's user ID on the business's team. */
async function userIdOf(owner: SalonPerson, email: string) {
  const team = await owner.api<Team>("GET", "/v1/employer/team");
  return team.body.members.find((m) => m.email === email)?.userId as string;
}

describe("a business (D-76)", () => {
  it("is made with the first salon, and named after it", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const business = await owner.api<Business>("GET", "/v1/employer/business");
    expect(business.body).toMatchObject({
      id: expect.stringMatching(/^biz_/),
      name: salon.name,
      role: "owner",
      salons: 1,
    });
    await addSalon(owner);
    expect((await owner.api<Business>("GET", "/v1/employer/business")).body.salons).toBe(2);

    // Owners rename it; a manager can't.
    const manager = await teamMember(app, owner);
    expect((await manager.api("PATCH", "/v1/employer/business", { name: "Not mine" })).status).toBe(
      403,
    );
    const renamed = await owner.api<Business>("PATCH", "/v1/employer/business", {
      name: "Toni Group",
    });
    expect(renamed.body.name).toBe("Toni Group");
    // A manager can't add a salon to it either.
    expect((await manager.api("POST", "/v1/employer/salons", salonInput())).status).toBe(403);
  });

  it("gives a manager the salons ticked, and every salon when none are", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const second = await addSalon(owner);
    const manager = await teamMember(app, owner, { salonIds: [salon.id] });
    expect(await reach(manager)).toEqual([salon.id]);
    expect((await manager.api("GET", `/v1/employer/salons/${second.id}`)).status).toBe(404);
    expect((await manager.api("GET", `/v1/employer/salons/${salon.id}/team`)).status).toBe(200);

    // The owner gives them every salon, including ones added later.
    const userId = await userIdOf(owner, manager.email);
    const changed = await owner.api("PATCH", `/v1/employer/team/${userId}`, { salonIds: null });
    expect(changed.status).toBe(200);
    expect(await reach(manager)).toEqual([salon.id, second.id].sort());
    const third = await addSalon(owner);
    expect(await reach(manager)).toEqual([salon.id, second.id, third.id].sort());

    // And back to one: the others' jobs are out of reach again.
    const job = await postJob(asAt(owner, second.id));
    await owner.api("PATCH", `/v1/employer/team/${userId}`, { salonIds: [third.id] });
    expect(await reach(manager)).toEqual([third.id]);
    expect(
      (await manager.api("GET", `/v1/employer/salons/${second.id}/jobs/${job.id}`)).status,
    ).toBe(404);
    // Salons that aren't the business's can't be given.
    const other = await salonOwner(app);
    const refused = await owner.api("PATCH", `/v1/employer/team/${userId}`, {
      salonIds: [other.salon.id],
    });
    expect(refused.status).toBe(404);
    expect(await reach(manager)).toEqual([third.id]);
  });

  it("lets owners change who can pay, and keeps the team to owners", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    const userId = await userIdOf(owner, manager.email);
    expect((await manager.api<MySalon>("GET", manager.at())).body.canPay).toBe(false);
    await owner.api("PATCH", `/v1/employer/team/${userId}`, { canPay: true });
    expect((await manager.api<MySalon>("GET", manager.at())).body.canPay).toBe(true);
    const team = await owner.api<Team>("GET", "/v1/employer/team");
    expect(team.body.members.find((m) => m.userId === userId)).toMatchObject({
      role: "manager",
      salonIds: null,
      canPay: true,
    });
    // Managers don't change the team, even one who can pay.
    expect(
      (await manager.api("PATCH", `/v1/employer/team/${userId}`, { role: "owner" })).status,
    ).toBe(403);
    expect(
      (
        await manager.api("POST", "/v1/employer/team/invites", {
          email: "someone@example.test",
          role: "manager",
        })
      ).status,
    ).toBe(403);
  });

  it("is one per account: joining another needs leaving the first", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    await a.owner.api("POST", "/v1/employer/team/invites", {
      email: b.owner.email,
      role: "manager",
    });
    const refused = await b.owner.api<{ hint: string }>(
      "POST",
      `/v1/invites/${inviteToken(app, b.owner.email)}/accept`,
    );
    expect(refused.status).toBe(409);
  });
});

describe("moving a salon (D-76)", () => {
  it("moves a sold salon to its new owner's business, with its jobs", async () => {
    const app = createTestApp();
    const staff = await staffMember("support");
    const seller = await salonOwner(app);
    const sold = await addSalon(seller.owner);
    const job = await postJob(asAt(seller.owner, sold.id), {}, false);
    const buyer = await salonOwner(app);

    const moved = await admin<{ business: { id: string } }>(
      staff,
      "POST",
      `/salons/${sold.id}/move`,
      { owner_email: buyer.owner.email, confirmation: SKIP },
    );
    expect(moved.status).toBe(200);
    expect(await reach(buyer.owner)).toEqual([buyer.salon.id, sold.id].sort());
    expect(await reach(seller.owner)).toEqual([seller.salon.id]);
    const theirs = await buyer.owner.api<{ id: string; status: string }>(
      "GET",
      `/v1/employer/salons/${sold.id}/jobs/${job.id}`,
    );
    expect(theirs.body).toMatchObject({ id: job.id, status: "draft" });
  });

  it("lets an owner whose business has no salons left join another", async () => {
    const app = createTestApp();
    const staff = await staffMember("support");
    const seller = await salonOwner(app);
    const buyer = await salonOwner(app);
    await admin(staff, "POST", `/salons/${seller.salon.id}/move`, {
      owner_email: buyer.owner.email,
      confirmation: SKIP,
    });
    expect(await reach(seller.owner)).toEqual([]);

    // Their empty business doesn't keep them from joining another.
    const chain = await salonOwner(app);
    await chain.owner.api("POST", "/v1/employer/team/invites", {
      email: seller.owner.email,
      role: "manager",
    });
    const joined = await seller.owner.api(
      "POST",
      `/v1/invites/${inviteToken(app, seller.owner.email)}/accept`,
    );
    expect(joined.status).toBe(200);
    expect(await reach(seller.owner)).toEqual([chain.salon.id]);
  });

  it("only moves to an owner's salon account", async () => {
    const app = createTestApp();
    const staff = await staffMember("support");
    const { owner, salon } = await salonOwner(app);
    const other = await salonOwner(app);
    const manager = await teamMember(app, other.owner);
    const move = (email: string) =>
      admin<{ code: string }>(staff, "POST", `/salons/${salon.id}/move`, {
        owner_email: email,
        confirmation: SKIP,
      });
    expect((await move("nobody-here@example.test")).status).toBe(404);
    expect((await move(manager.email)).status).toBe(409);
    expect(await reach(owner)).toEqual([salon.id]);
    // A read-only staff member can't move salons.
    const readonly = await staffMember("readonly");
    const refused = await admin(readonly, "POST", `/salons/${salon.id}/move`, {
      owner_email: other.owner.email,
      confirmation: SKIP,
    });
    expect(refused.status).toBe(403);
  });
});

/** The same person, at another of their salons. */
function asAt(person: SalonPerson, salonId: string): SalonPerson {
  return { ...person, salonId, at: (path = "") => `/v1/employer/salons/${salonId}${path}` };
}
