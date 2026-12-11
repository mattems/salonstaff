/** The sitemap is built from the whole directory, so deployed it's answered from the cache (C-7). */
import { describe, expect, it } from "vitest";
import type { Env } from "../src/env";
import { postJob, salonOwner } from "./fixtures";
import { createTestApp } from "./helpers";

const DEPLOYED = { ENVIRONMENT: undefined } as unknown as Partial<Env>;

interface Sitemap {
  entries: { path: string }[];
}

describe("the sitemap, deployed", () => {
  it("is built once and served from the cache, whatever the query string", async () => {
    const app = createTestApp({ env: DEPLOYED });
    // Signing up a salon needs the local stand-ins; the sitemap is read as deployed.
    const local = createTestApp();
    const read = async (path = "/v1/site/sitemap") => {
      const response = await app.call(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toContain("s-maxage=600");
      return ((await response.json()) as Sitemap).entries.map((e) => e.path);
    };
    const before = await read();
    // A new job: not in the cached answer, even when asked with a query string to dodge it.
    const { owner } = await salonOwner(local);
    const job = await postJob(owner);
    const after = await read(`/v1/site/sitemap?nocache=${crypto.randomUUID()}`);
    expect(after).not.toContain(job.path);
    expect(after).toEqual(before);
  });

  it("is built fresh locally", async () => {
    const app = createTestApp();
    const { owner } = await salonOwner(app);
    const job = await postJob(owner);
    const response = await app.call("/v1/site/sitemap");
    const entries = ((await response.json()) as Sitemap).entries.map((e) => e.path);
    expect(entries).toContain(job.path);
  });
});
