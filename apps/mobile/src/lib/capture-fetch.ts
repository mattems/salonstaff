/** How long a request to Vericheck may take before it counts as failed; uploading photos takes longer. */
const TIMEOUT_MS = 20_000;
const UPLOAD_TIMEOUT_MS = 90_000;

/**
 * `fetch` for Vericheck's capture screens, with a time limit. Without one, a request that never
 * gets an answer (an address the phone can't reach) leaves them on a spinner with no way out; with
 * one it fails, and their error page offers Try again and a close button.
 */
export function captureFetch(baseUrl: string): typeof fetch {
  const send = async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const controller = new AbortController();
    const ms = init?.body instanceof FormData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } catch (err) {
      if (!controller.signal.aborted) throw err;
      throw new Error(
        __DEV__
          ? `Couldn’t reach Vericheck at ${baseUrl}. Is it running, and is this the Mac’s current address?`
          : 'Couldn’t reach the ID check. Check your connection and try again.',
      );
    } finally {
      clearTimeout(timer);
    }
  };
  return send as typeof fetch;
}
