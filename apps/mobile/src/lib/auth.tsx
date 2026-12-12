import type { AccountKind } from '@salonstaff/shared';
import { createContext, type PropsWithChildren, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking } from 'react-native';

import {
  api,
  ApiProblem,
  setApiToken,
  setUnauthorizedHandler,
  type CodeTarget,
  type Me,
  type OAuthProvider,
} from '@/lib/api';
import { clearSetupDraft } from '@/lib/setup-draft';
import { tokenStore } from '@/lib/token-store';

const TOKEN_KEY = 'salonstaff.session-token';

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** We have a stored token but couldn't load the account (e.g. offline at launch). */
  | { status: 'unreachable'; token: string; message: string }
  | { status: 'signedIn'; token: string; user: Me };

type AuthContextValue = {
  status: AuthState['status'];
  /** Only non-null while signed in. */
  user: Me | null;
  unreachableMessage: string | null;
  sendCode: (target: CodeTarget) => Promise<void>;
  verifyCode: (target: CodeTarget, code: string) => Promise<Me>;
  /** Native Google / Apple sign-in: the provider's ID token becomes a session. */
  signInWithOAuth: (provider: OAuthProvider, idToken: string, name?: string) => Promise<Me>;
  /** Local development only: the demo job seeker (or salon owner), without a code. */
  devLogin: (kind?: AccountKind, email?: string) => Promise<Me>;
  /** Re-fetch `/v1/me` (e.g. after a profile update or verification). */
  refresh: () => Promise<Me | null>;
  /** Ends the session. Pass `{ revoke: false }` when the token is already invalid. */
  signOut: (opts?: { revoke?: boolean }) => Promise<void>;
  /** Retry loading the account after an `unreachable` launch. */
  retry: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

/** For screens inside the signed-in group, where `user` is guaranteed. */
export function useUser(): Me {
  const { user } = useAuth();
  if (!user) throw new Error('useUser called while signed out');
  return user;
}

/**
 * Development builds only: the session token in `salonstaff://dev-sign-in?token=…`, the link the
 * admin portal's Log in as gives (it exists only in local development). Null for anything else.
 */
function devSignInToken(url: string | null | undefined): string | null {
  if (!__DEV__ || !url) return null;
  const match = /^salonstaff:\/\/\/?dev-sign-in\?(?:[^#]*&)?token=([^&#]+)/.exec(url);
  return match ? decodeURIComponent(match[1]) : null;
}

async function clearStoredToken() {
  setApiToken(null);
  try {
    await tokenStore.remove(TOKEN_KEY);
  } catch {
    // Nothing we can do; the token is already dropped from memory.
  }
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const loadAccount = useCallback(async (token: string) => {
    setApiToken(token);
    try {
      const user = await api.me(token);
      setState({ status: 'signedIn', token, user });
    } catch (err) {
      if (err instanceof ApiProblem && err.status === 401) {
        await clearStoredToken();
        setState({ status: 'signedOut' });
      } else {
        const message = err instanceof ApiProblem ? err.message : 'Could not load your account.';
        setState({ status: 'unreachable', token, message });
      }
    }
  }, []);

  // Restore the session on launch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let token: string | null = null;
      try {
        // Opened by the admin portal's Log in as (development builds only): that session wins.
        const linked = devSignInToken(await Linking.getInitialURL());
        if (linked) await tokenStore.set(TOKEN_KEY, linked);
        token = linked ?? (await tokenStore.get(TOKEN_KEY));
      } catch {
        token = null;
      }
      if (cancelled) return;
      if (token) await loadAccount(token);
      else setState({ status: 'signedOut' });
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAccount]);

  // Any 401 from an authenticated call ends the session.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearStoredToken();
      setState({ status: 'signedOut' });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const sendCode = useCallback((target: CodeTarget) => api.sendCode(target), []);

  /** A new session token: keep it, then load the account with it. */
  const startSession = useCallback(async (token: string) => {
    const user = await api.me(token);
    await tokenStore.set(TOKEN_KEY, token);
    setApiToken(token);
    setState({ status: 'signedIn', token, user });
    return user;
  }, []);

  /**
   * As `startSession`, straight after a code (or Apple, Google) was accepted. If only loading the
   * account fails, the session is kept and the "Can't load your account" screen offers Try again:
   * the code is used up, so asking for it again would never work.
   */
  const startAcceptedSession = useCallback(
    async (token: string) => {
      try {
        return await startSession(token);
      } catch (err) {
        if (err instanceof ApiProblem && err.status === 401) throw err;
        try {
          await tokenStore.set(TOKEN_KEY, token);
        } catch {
          // Kept in memory for this launch at least.
        }
        setApiToken(token);
        const message = err instanceof ApiProblem ? err.message : 'Could not load your account.';
        setState({ status: 'unreachable', token, message });
        throw err;
      }
    },
    [startSession],
  );

  // Development builds only: the admin portal's Log in as, while the app is already open.
  useEffect(() => {
    if (!__DEV__) return;
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const token = devSignInToken(url);
      if (token) startSession(token).catch(() => {});
    });
    return () => subscription.remove();
  }, [startSession]);

  const verifyCode = useCallback(
    async (target: CodeTarget, code: string) =>
      startAcceptedSession(await api.verifyCode(target, code)),
    [startAcceptedSession],
  );

  const signInWithOAuth = useCallback(
    async (provider: OAuthProvider, idToken: string, name?: string) =>
      startAcceptedSession(await api.signInWithIdToken(provider, idToken, name)),
    [startAcceptedSession],
  );

  const devLogin = useCallback(
    async (kind: AccountKind = 'seeker', email?: string) =>
      startSession(await api.devLogin(kind, email)),
    [startSession],
  );

  // Several screens ask at once (a tab switch, a focus, the badge poll): one request serves them.
  const refreshing = useRef<Promise<Me | null> | null>(null);
  const refresh = useCallback(() => {
    if (refreshing.current) return refreshing.current;
    const task = (async () => {
      try {
        const user = await api.me();
        setState((prev) =>
          prev.status === 'signedIn' || prev.status === 'unreachable'
            ? { status: 'signedIn', token: prev.token, user }
            : prev,
        );
        return user;
      } catch {
        return null;
      } finally {
        refreshing.current = null;
      }
    })();
    refreshing.current = task;
    return task;
  }, []);

  const signOut = useCallback(async ({ revoke = true }: { revoke?: boolean } = {}) => {
    // Best effort: end the session on the server, but never block signing out on it.
    // (The token is read as the call starts, before it's cleared below.)
    if (revoke) api.signOut().catch(() => {});
    await clearStoredToken();
    // Answers from a half-done setup stay with the account that gave them.
    await clearSetupDraft();
    setState({ status: 'signedOut' });
  }, []);

  const retry = useCallback(async () => {
    if (state.status !== 'unreachable') return;
    // The screen stays up (its button shows the progress) until the account loads or fails again.
    await loadAccount(state.token);
  }, [state, loadAccount]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.status === 'signedIn' ? state.user : null,
      unreachableMessage: state.status === 'unreachable' ? state.message : null,
      sendCode,
      verifyCode,
      signInWithOAuth,
      devLogin,
      refresh,
      signOut,
      retry,
    }),
    [state, sendCode, verifyCode, signInWithOAuth, devLogin, refresh, signOut, retry],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
