import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { BRAND } from "@salonstaff/shared";
import type { AppEnv } from "../env";
import { isLocal } from "../lib/local";

const ApiInfo = z
  .object({
    name: z.string().openapi({ example: `${BRAND.name} API` }),
    version: z.string().openapi({ example: "v1" }),
    environment: z
      .literal("local")
      .optional()
      .openapi({ description: "Local development only: left out deployed." }),
    docs_url: z
      .string()
      .optional()
      .openapi({ description: "The API reference. Local development only." }),
    openapi_url: z
      .string()
      .optional()
      .openapi({ description: "The OpenAPI document. Local development only." }),
  })
  .openapi("ApiInfo");

const route = createRoute({
  method: "get",
  path: "/v1",
  summary: "API information",
  description:
    "Which API this is. Locally, also that it is local and where its reference and OpenAPI document are.",
  tags: ["Meta"],
  responses: {
    200: { description: "API information", content: { "application/json": { schema: ApiInfo } } },
  },
});

export const root = new OpenAPIHono<AppEnv>().openapi(route, (c) => {
  const info = { name: `${BRAND.name} API`, version: "v1" };
  // Deployed, it says only which API this is: not where it runs, nor a reference that isn't
  // served there (D-79, pentest 2026-12-20).
  if (!isLocal(c.env)) return c.json(info, 200);
  const origin = new URL(c.req.url).origin;
  return c.json(
    {
      ...info,
      environment: "local" as const,
      docs_url: `${origin}/docs`,
      openapi_url: `${origin}/v1/openapi.json`,
    },
    200,
  );
});
