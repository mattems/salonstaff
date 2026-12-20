import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { BRAND } from "@salonstaff/shared";
import type { AppEnv } from "../env";
import { isLocal } from "../lib/local";

const ApiInfo = z
  .object({
    name: z.string().openapi({ example: `${BRAND.name} API` }),
    version: z.string().openapi({ example: "v1" }),
    environment: z.enum(["local", "production"]),
    docs_url: z
      .string()
      .nullable()
      .openapi({ description: "The API reference. Local development only: null deployed." }),
    openapi_url: z
      .string()
      .nullable()
      .openapi({ description: "The OpenAPI document. Local development only: null deployed." }),
  })
  .openapi("ApiInfo");

const route = createRoute({
  method: "get",
  path: "/v1",
  summary: "API information",
  description:
    "Which API this is, and, in local development, where to find its reference and OpenAPI document.",
  tags: ["Meta"],
  responses: {
    200: { description: "API information", content: { "application/json": { schema: ApiInfo } } },
  },
});

export const root = new OpenAPIHono<AppEnv>().openapi(route, (c) => {
  const origin = new URL(c.req.url).origin;
  // Only where they're served (D-79).
  const local = isLocal(c.env);
  return c.json(
    {
      name: `${BRAND.name} API`,
      version: "v1",
      environment: c.env.ENVIRONMENT ?? "production",
      docs_url: local ? `${origin}/docs` : null,
      openapi_url: local ? `${origin}/v1/openapi.json` : null,
    },
    200,
  );
});
