/**
 * The holding page (D-37). While `HOLDING_PAGE` is "on" (production, until the website is
 * finished), every page but the few the app, the app stores and referees need
 * (`openWhileHolding`) goes to a plain holding page at `/`. The API, the app
 * and the admin portal run as usual.
 *
 * Matt sees the whole site anyway: opening any page with `?preview=<HOLDING_PREVIEW_KEY>` once
 * leaves a cookie in that browser. Without the secret set, nobody can. `?preview=off` (the
 * "Exit" on the preview badge) takes the cookie away again.
 *
 * Server-only: imported by src/server.ts alone.
 */
import { env } from "cloudflare:workers";
import { BRAND, openWhileHolding, sha256Hex } from "@salonstaff/shared";
import { PREVIEW_OFF } from "./holding-mode";

interface HoldingSettings {
  HOLDING_PAGE?: string;
  HOLDING_PREVIEW_KEY?: string;
}

const PREVIEW_COOKIE = `${BRAND.slug}_preview`;
const PREVIEW_DAYS = 90;

const previewCookie = (value: string, maxAge: number) =>
  `${PREVIEW_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

function cookie(request: Request, name: string): string | undefined {
  for (const part of request.headers.get("Cookie")?.split(";") ?? []) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return undefined;
}

/**
 * What answers instead of the website; otherwise whether the website answers in holding mode (an
 * open page, rendered on its own: src/lib/holding-mode.ts), or as a preview of the whole site.
 */
export async function holdingResponse(
  request: Request,
): Promise<Response | { holding: boolean; preview: boolean }> {
  const { HOLDING_PAGE: holding, HOLDING_PREVIEW_KEY: key } = env as HoldingSettings;
  if (holding !== "on") return { holding: false, preview: false };

  const url = new URL(request.url);
  const offered = url.searchParams.get("preview");
  if (offered !== null) url.searchParams.delete("preview");
  const back = (setCookie: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: `${url.pathname}${url.search}`,
        "Set-Cookie": setCookie,
        "Cache-Control": "no-store",
      },
    });
  if (offered === PREVIEW_OFF) return back(previewCookie("", 0));
  if (key) {
    // The cookie holds the key's hash, not the key.
    const pass = await sha256Hex(key);
    if (offered === key) return back(previewCookie(pass, PREVIEW_DAYS * 86400));
    if (cookie(request, PREVIEW_COOKIE) === pass) return { holding: false, preview: true };
  }

  if (url.pathname === "/robots.txt") return robots();
  if (openWhileHolding(url.pathname)) return { holding: true, preview: false };
  if (url.pathname !== "/") return Response.redirect(new URL("/", url).toString(), 302);
  return page();
}

/** Search engines see the holding page and the pages that stay open, nothing else. */
function robots(): Response {
  const body = [
    "User-agent: *",
    "Allow: /$",
    "Allow: /privacy",
    "Allow: /terms",
    "Disallow: /",
    "",
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Plain on purpose: the website has no design yet. Neutral colours as shadcn's default theme. */
function page(): Response {
  const html = `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${BRAND.name}</title>
<meta name="description" content="Hair and beauty jobs across Australia.">
<style>
  :root { color-scheme: light dark; --fg: #09090b; --muted: #71717a; --bg: #ffffff; }
  @media (prefers-color-scheme: dark) { :root { --fg: #fafafa; --muted: #a1a1aa; --bg: #09090b; } }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: var(--bg);
    color: var(--fg); font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 40rem; padding: 2rem; text-align: center; }
  h1 { font-size: clamp(3rem, 13vw, 6rem); font-weight: 700; line-height: 1; letter-spacing: -0.04em;
    margin: 0 0 1rem; }
  .tagline { font-size: 1.25rem; margin-bottom: 2rem; }
  p { margin: 0 0 1rem; color: var(--muted); }
  a { color: inherit; text-underline-offset: 4px; }
  nav { margin-top: 2rem; font-size: 0.875rem; color: var(--muted); }
  nav a { margin: 0 0.5rem; }
</style>
</head>
<body>
<main>
  <h1>${BRAND.name}</h1>
  <p class="tagline">Hair and beauty jobs across Australia.</p>
  <p>Questions? <a href="mailto:${BRAND.supportEmail}">${BRAND.supportEmail}</a></p>
  <nav><a href="/privacy">Privacy</a> <a href="/terms">Terms</a></nav>
</main>
</body>
</html>
`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
