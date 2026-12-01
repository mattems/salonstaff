export type FieldErrors = Record<string, string | undefined>;

/** A zod error's issues as one message per top-level field (the first one found). */
export function issuesOf(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '');
    out[key] ??= issue.message;
  }
  return out;
}
