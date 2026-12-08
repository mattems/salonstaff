/**
 * What only the Worker knows about the request being served, for code that runs on both sides
 * (loaders, the API client). src/server.ts installs it; in the browser there is none.
 *
 * Kept behind a global rather than imported, so nothing server-only (the API binding, the
 * incoming request) can end up in the browser's bundle.
 */
export interface ServerContext {
  /** The page request being served. Its cookie is forwarded to the API. */
  request: Request;
  /** This response's CSP nonce: the framework's inline scripts carry it. */
  nonce: string;
  /**
   * The website shows this visitor its holding page (D-37), and this is one of the few pages that
   * stay open: it renders on its own, with no way into the rest of the site (src/lib/holding-mode.ts).
   */
  holding: boolean;
  /** The holding page is on, but this browser has the preview cookie: it sees the whole site (D-37). */
  preview: boolean;
  /** Cloudflare Turnstile's site key (D-41), or null when it's off. */
  turnstileSiteKey: string | null;
}

export interface ServerHooks {
  /** The current request's context, or undefined outside a request. */
  current(): ServerContext | undefined;
  /** Sends a request to the API: over the service binding deployed, or to localhost. */
  fetchApi(request: Request): Promise<Response>;
}

const KEY = "__salonstaffServer";

export function installServerHooks(hooks: ServerHooks) {
  (globalThis as Record<string, unknown>)[KEY] = hooks;
}

/** The server's hooks while rendering on the Worker; undefined in the browser. */
export function serverHooks(): ServerHooks | undefined {
  if (typeof window !== "undefined") return undefined;
  return (globalThis as Record<string, unknown>)[KEY] as ServerHooks | undefined;
}
