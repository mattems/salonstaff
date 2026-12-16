import { describe, expect, it } from "vitest";
import {
  businessRoute,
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
type Business = { id: string; name: string; role: string; canPay: boolean; salons: number };
type Salons = { items: { id: string; business: { id: string; name: string } | null }[] };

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
  const team = await owner.api<Team>("GET", await businessRoute(owner.salonId, "/team"));
  return team.body.members.find((m) => m.email === email)?.userId as string;
}

/** A route of the owner's salon's business. */
const of = (person: SalonPerson, path = "") => businessRoute(person.salonId, path);

describe("a business (D-76)", () => {
  it("is made with the first salon, and named after it", async () => {
    const app = createTestApp();
    const { owner, salon } = await salonOwner(app);
    const business = await owner.api<Business>("GET", await of(owner));
    expect(business.body).toMatchObject({
      id: expect.stringMatching(/^biz_/),
      name: salon.name,
      role: "owner",
      salons: 1,
    });
    await addSalon(owner);
    expect((await owner.api<Business>("GET", await of(owner))).body.salons).toBe(2);

    // Owners rename it; a manager can't.
    const manager = await teamMember(app, owner);
    expect((await manager.api("PATCH", await of(owner), { name: "Not mine" })).status).toBe(403);
    const renamed = await owner.api<Business>("PATCH", await of(owner), { name: "Toni Group" });
    expect(renamed.body.name).toBe("Toni Group");
    // A manager can't add a salon to it either.
    const into = { ...salonInput(), businessId: business.body.id };
    expect((await manager.api("POST", "/v1/employer/salons", into)).status).toBe(403);
    // Someone not on it can't see it.
    const stranger = await salonOwner(app);
    expect((await stranger.owner.api("GET", await of(owner))).status).toBe(404);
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
    const changed = await owner.api("PATCH", await of(owner, `/team/${userId}`), {
      salonIds: null,
    });
    expect(changed.status).toBe(200);
    expect(await reach(manager)).toEqual([salon.id, second.id].sort());
    const third = await addSalon(owner);
    expect(await reach(manager)).toEqual([salon.id, second.id, third.id].sort());

    // And back to one: the others' jobs are out of reach again.
    const job = await postJob(asAt(owner, second.id));
    await owner.api("PATCH", await of(owner, `/team/${userId}`), { salonIds: [third.id] });
    expect(await reach(manager)).toEqual([third.id]);
    expect(
      (await manager.api("GET", `/v1/employer/salons/${second.id}/jobs/${job.id}`)).status,
    ).toBe(404);
    // Salons that aren't the business's can't be given.
    const other = await salonOwner(app);
    const refused = await owner.api("PATCH", await of(owner, `/team/${userId}`), {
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
    await owner.api("PATCH", await of(owner, `/team/${userId}`), { canPay: true });
    expect((await manager.api<MySalon>("GET", manager.at())).body.canPay).toBe(true);
    const team = await owner.api<Team>("GET", await of(owner, "/team"));
    expect(team.body.members.find((m) => m.userId === userId)).toMatchObject({
      role: "manager",
      salonIds: null,
      canPay: true,
    });
    // Managers don't change the team, even one who can pay.
    expect(
      (await manager.api("PATCH", await of(owner, `/team/${userId}`), { role: "owner" })).status,
    ).toBe(403);
    expect(
      (
        await manager.api("POST", await of(owner, "/team/invites"), {
          email: "someone@example.test",
          role: "manager",
        })
      ).status,
    ).toBe(403);
  });
});

describe("an account on several businesses (D-76)", () => {
  it("joins another business's team, and sees each business apart", async () => {
    const app = createTestApp();
    const a = await salonOwner(app);
    const b = await salonOwner(app);
    const aJob = await postJob(a.owner);
    const bJob = await postJob(b.owner);
    await a.owner.api("POST", await of(a.owner, "/team/invites"), {
      email: b.owner.email,
      role: "manager",
    });
    const joined = await b.owner.api(
      "POST",
      `/v1/invites/${inviteToken(app, b.owner.email)}/accept`,
    );
    expect(joined.status).toBe(200);

    // Both businesses, their own first, and every salon, each saying whose it is.
    const theirs = await b.owner.api<{ items: Business[] }>("GET", "/v1/employer/businesses");
    expect(theirs.body.items.map((x) => [x.name, x.role])).toEqual([
      [b.salon.name, "owner"],
      [a.salon.name, "manager"],
    ]);
    const [own, other] = theirs.body.items as [Business, Business];
    const salons = await b.owner.api<Salons>("GET", "/v1/employer/salons");
    const businessOfSalon = new Map(salons.body.items.map((s) => [s.id, s.business?.id]));
    expect(businessOfSalon).toEqual(
      new Map([
        [a.salon.id, other.id],
        [b.salon.id, own.id],
      ]),
    );

    // The lists across salons, one business at a time; or all of them.
    const jobsIn = async (businessId?: string) =>
      (
        await b.owner.api<{ items: { id: string }[] }>(
          "GET",
          `/v1/employer/jobs${businessId ? `?businessId=${businessId}` : ""}`,
        )
      ).body.items.map((j) => j.id);
    expect(await jobsIn(own.id)).toEqual([bJob.id]);
    expect(await jobsIn(other.id)).toEqual([aJob.id]);
    expect((await jobsIn()).sort()).toEqual([aJob.id, bJob.id].sort());
    // Not one of theirs: a 404, never someone else's jobs.
    const c = await salonOwner(app);
    const cBusiness = (await c.owner.api<Business>("GET", await of(c.owner))).body.id;
    expect((await b.owner.api("GET", `/v1/employer/jobs?businessId=${cBusiness}`)).status).toBe(
      404,
    );
    expect((await b.owner.api("GET", await of(c.owner))).status).toBe(404);

    // Their place in each is its own: an owner of theirs, a manager of a's, who can't pay there.
    expect((await b.owner.api("GET", await of(b.owner, "/billing"))).status).toBe(200);
    expect((await b.owner.api("GET", await of(a.owner, "/billing"))).status).toBe(403);
  });

  it("adds a salon to the business chosen, and asks which when there are several", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const first = (await owner.api<Business>("GET", await of(owner))).body.id;
    // One business: it goes there.
    const second = await addSalon(owner);
    expect(second.business?.id).toBe(first);

    // A new business of its own.
    const started = await owner.api<MySalon>("POST", "/v1/employer/salons", {
      ...salonInput(),
      businessId: "new",
    });
    expect(started.status).toBe(201);
    expect(started.body.business?.id).not.toBe(first);
    expect(started.body.business?.name).toBe(started.body.name);

    // Two now: left out, it asks which; given, it goes there.
    const unsaid = await owner.api<{ hint: string }>("POST", "/v1/employer/salons", salonInput());
    expect(unsaid.status).toBe(409);
    const chosen = await owner.api<MySalon>("POST", "/v1/employer/salons", {
      ...salonInput(),
      businessId: first,
    });
    expect(chosen.body.business?.id).toBe(first);

    // Up to 3 started by one account.
    const third = await owner.api("POST", "/v1/employer/salons", {
      ...salonInput(),
      businessId: "new",
    });
    expect(third.status).toBe(201);
    const fourth = await owner.api("POST", "/v1/employer/salons", {
      ...salonInput(),
      businessId: "new",
    });
    expect(fourth.status).toBe(409);
  });

  it("lets a manager start a business of their own", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const manager = await teamMember(app, owner);
    // They own none, so a salon they add starts one, with them as its owner.
    const added = await manager.api<MySalon>("POST", "/v1/employer/salons", salonInput());
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ role: "owner", canPay: true });
    const theirs = await manager.api<{ items: Business[] }>("GET", "/v1/employer/businesses");
    expect(theirs.body.items.map((x) => x.role)).toEqual(["manager", "owner"]);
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
      { to: buyer.owner.email, confirmation: SKIP },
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
      to: buyer.owner.email,
      confirmation: SKIP,
    });
    expect(await reach(seller.owner)).toEqual([]);

    // Their empty business doesn't keep them from joining another.
    const chain = await salonOwner(app);
    await chain.owner.api("POST", await of(chain.owner, "/team/invites"), {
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

  it("moves to a business by its ID, or to the one business an email's account owns", async () => {
    const app = createTestApp();
    const staff = await staffMember("support");
    const { owner, salon } = await salonOwner(app);
    const other = await salonOwner(app);
    const manager = await teamMember(app, other.owner);
    const move = (to: string) =>
      admin<{ business: { id: string } }>(staff, "POST", `/salons/${salon.id}/move`, {
        to,
        confirmation: SKIP,
      });
    expect((await move("nobody-here@example.test")).status).toBe(404);
    expect((await move("biz_nonsense")).status).toBe(404);
    expect(await reach(owner)).toEqual([salon.id]);

    // By ID: into that business, whoever owns it.
    const target = (await other.owner.api<Business>("GET", await of(other.owner))).body.id;
    const moved = await move(target);
    expect(moved.status).toBe(200);
    expect(moved.body.business.id).toBe(target);
    expect(await reach(other.owner)).toEqual([other.salon.id, salon.id].sort());

    // An account that owns none (a manager): a new business, with them as its owner.
    const given = await move(manager.email);
    expect(given.status).toBe(200);
    expect(given.body.business.id).not.toBe(target);
    const mine = await manager.api<MySalon>("GET", `/v1/employer/salons/${salon.id}`);
    expect(mine.body).toMatchObject({ role: "owner", business: { id: given.body.business.id } });

    // One that owns several: which one? Its ID says.
    await other.owner.api("POST", "/v1/employer/salons", { ...salonInput(), businessId: "new" });
    expect((await move(other.owner.email)).status).toBe(409);

    // A read-only staff member can't move salons.
    const readonly = await staffMember("readonly");
    const refused = await admin(readonly, "POST", `/salons/${salon.id}/move`, {
      to: other.owner.email,
      confirmation: SKIP,
    });
    expect(refused.status).toBe(403);
  });
});

/** The same person, at another of their salons. */
function asAt(person: SalonPerson, salonId: string): SalonPerson {
  return { ...person, salonId, at: (path = "") => `/v1/employer/salons/${salonId}${path}` };
}
