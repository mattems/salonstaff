/**
 * Cloudflare Turnstile (D-41, D-56): proves a person is asking before a sign-in code is sent or an
 * account made with Google or Apple. A form that asks takes `useHumanCheck()`: `token()` runs the
 * check when the form is sent, not before, and `box` goes just above the form's button, where
 * Turnstile shows a box to tick if it wants one (most people never see it). Each token is good
 * once, so the check is taken down as soon as it answers. Without a site key there's no check and
 * the token is undefined (the API doesn't ask for one then).
 */
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { TURNSTILE_ORIGIN, turnstileSiteKey } from "@/lib/turnstile";

interface TurnstileApi {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      appearance?: "always" | "execute" | "interaction-only";
      size?: "normal" | "flexible" | "compact";
      callback?: (token: string) => void;
      "error-callback"?: () => void;
      "timeout-callback"?: () => void;
      "before-interactive-callback"?: () => void;
      "after-interactive-callback"?: () => void;
    },
  ): string;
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

/**
 * How long the check may take before letting the API say no. Not counted while the box waits for
 * a tick: Turnstile gives up on that itself (`timeout-callback`).
 */
const WAIT_MS = 20_000;

export interface HumanCheck {
  /** A token for one request, or undefined when there's no check or it failed (the API says no). */
  token: () => Promise<string | undefined>;
  /** Goes just above the form's button: Turnstile's box, when it wants a tick. */
  box: ReactNode;
}

export function useHumanCheck(): HumanCheck {
  const siteKey = turnstileSiteKey();
  const element = useRef<HTMLDivElement>(null);
  const running = useRef<Promise<string | undefined> | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const [needsTick, setNeedsTick] = useState(false);

  // The script loads with the page so sending doesn't wait for it; nothing runs until asked.
  useEffect(() => {
    if (siteKey) loadTurnstile().catch(() => {});
    return () => stop.current?.();
  }, [siteKey]);

  const ask = useCallback(async (): Promise<string | undefined> => {
    const turnstile = await loadTurnstile().catch(() => null);
    const box = element.current;
    if (!siteKey || !turnstile || !box) return undefined;
    let widget: string | undefined;
    try {
      return await new Promise<string | undefined>((resolve) => {
        let timer = setTimeout(() => resolve(undefined), WAIT_MS);
        const settle = (token: string | undefined) => {
          clearTimeout(timer);
          resolve(token);
        };
        stop.current = () => settle(undefined);
        widget = turnstile.render(box, {
          sitekey: siteKey,
          appearance: "interaction-only",
          size: "flexible",
          callback: (token) => settle(token),
          "error-callback": () => settle(undefined),
          "timeout-callback": () => settle(undefined),
          "before-interactive-callback": () => {
            clearTimeout(timer);
            setNeedsTick(true);
          },
          "after-interactive-callback": () => {
            setNeedsTick(false);
            timer = setTimeout(() => resolve(undefined), WAIT_MS);
          },
        });
      });
    } catch {
      return undefined;
    } finally {
      stop.current = null;
      setNeedsTick(false);
      if (widget) turnstile.remove(widget);
    }
  }, [siteKey]);

  const token = useCallback(async () => {
    if (!siteKey) return undefined;
    running.current ??= ask().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [siteKey, ask]);

  const box = siteKey ? (
    <>
      {needsTick && <p className="text-sm">Tick the box to show you're a person.</p>}
      <div ref={element} className="empty:hidden" />
    </>
  ) : null;

  return { token, box };
}
