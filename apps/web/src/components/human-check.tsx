/**
 * Cloudflare Turnstile (D-41): proves a person is asking before a code is sent or an account made
 * with Google or Apple. One widget per page, in `<HumanCheck>`; anything inside asks it for a
 * token with `useHumanToken()` and sends it with `humanHeaders`. The widget stays out of sight
 * unless Turnstile needs the person to tick a box. Without a site key there's no widget and the
 * token is undefined (the API doesn't ask for one then).
 */
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useRef } from "react";
import { TURNSTILE_ORIGIN, turnstileSiteKey } from "@/lib/turnstile";

interface TurnstileApi {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      appearance?: "always" | "execute" | "interaction-only";
      size?: "normal" | "flexible" | "compact";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let script: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  script ??= new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const tag = document.createElement("script");
    tag.src = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;
    tag.async = true;
    tag.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("No Turnstile"));
    tag.onerror = () => {
      script = null;
      reject(new Error("Turnstile didn't load"));
    };
    document.head.appendChild(tag);
  });
  return script;
}

/** How long to wait for Turnstile to finish before letting the API say no. */
const WAIT_MS = 20_000;

type TokenFn = () => Promise<string | undefined>;

const HumanContext = createContext<TokenFn | null>(null);

const none: TokenFn = async () => undefined;

/** A token for one request (each is good once), or undefined when there's no check. */
export function useHumanToken(): TokenFn {
  return use(HumanContext) ?? none;
}

export function HumanCheck({ children }: { children: ReactNode }) {
  const siteKey = turnstileSiteKey();
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const ready = useRef<string | null>(null);
  const waiting = useRef<((token: string | undefined) => void)[]>([]);

  const settle = useCallback((token: string | undefined) => {
    const callers = waiting.current;
    waiting.current = [];
    for (const resolve of callers) resolve(token);
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    let alive = true;
    loadTurnstile()
      .then((turnstile) => {
        if (!alive || !box.current) return;
        widget.current = turnstile.render(box.current, {
          sitekey: siteKey,
          appearance: "interaction-only",
          size: "flexible",
          callback: (token) => {
            if (waiting.current.length > 0) settle(token);
            else ready.current = token;
          },
          "expired-callback": () => {
            ready.current = null;
          },
          "error-callback": () => {
            ready.current = null;
            settle(undefined);
          },
        });
      })
      .catch(() => settle(undefined));
    return () => {
      alive = false;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey, settle]);

  const token = useCallback<TokenFn>(async () => {
    if (!siteKey) return undefined;
    const have = ready.current;
    ready.current = null;
    const token =
      have ??
      (await new Promise<string | undefined>((resolve) => {
        waiting.current.push(resolve);
        setTimeout(() => resolve(undefined), WAIT_MS);
      }));
    // Each token is good once: get the next one ready.
    if (widget.current) window.turnstile?.reset(widget.current);
    return token;
  }, [siteKey]);

  const value = useMemo(() => token, [token]);
  return (
    <HumanContext value={value}>
      {children}
      {siteKey && <div ref={box} className="empty:hidden" />}
    </HumanContext>
  );
}
