import { sha256Hex } from "./crypto";

/**
 * Staff (the people who run Salon Staff) and what each role may do in the admin portal.
 * Staff are not users: Cloudflare Access proves who they are, by email address.
 */
export const STAFF_PERMISSIONS = [
  "users:read",
  "users:flag",
  // Banning (suspending) and lifting a ban, signing someone out everywhere, changing their role.
  "users:ban",
  "users:delete",
  "salons:read",
  // Suspending, removing and reinstating a business; its details, ABN status and owner.
  "salons:moderate",
  "salons:delete",
  // Listing credits and the free period.
  "salons:credits",
  "jobs:moderate",
  "checks:review",
  "claims:review",
  // Reports of salons, job ads and job seekers (D-28, D-81).
  "reports:review",
  "directory:import",
  "audit:read",
  "staff:manage",
  // Site-wide switches, such as the ID check (D-29). Owners only.
  "settings:manage",
  // The job roles and how much each is used (D-72). Every staff role.
  "job_roles:read",
  // Adding, renaming, reordering and retiring job roles (D-72). Owners only.
  "job_roles:manage",
] as const;

export type StaffPermission = (typeof STAFF_PERMISSIONS)[number];

export const STAFF_ROLES = ["owner", "support", "readonly"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

const READ: readonly StaffPermission[] = [
  "users:read",
  "salons:read",
  "audit:read",
  "job_roles:read",
];

export const STAFF_ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<StaffPermission>> = {
  owner: new Set(STAFF_PERMISSIONS),
  support: new Set([
    ...READ,
    "users:flag",
    "users:ban",
    "salons:moderate",
    "salons:credits",
    "jobs:moderate",
    "checks:review",
    "claims:review",
    "reports:review",
    "directory:import",
  ]),
  readonly: new Set(READ),
};

export function staffCan(role: StaffRole, permission: StaffPermission): boolean {
  return STAFF_ROLE_PERMISSIONS[role].has(permission);
}

/** Changes a staff member must confirm with a passkey, per action and target. */
export const STAFF_CONFIRMED_ACTIONS = [
  "passkey.add",
  "passkey.remove",
  "staff.reset_passkeys",
  "staff.add",
  "staff.change_role",
  "staff.remove",
  "user.ban",
  "user.delete",
  // Deleting accounts Google Play's pre-launch robot made, several at once (D-59).
  "user.delete_play_test",
  "salon.suspend",
  "salon.remove",
  "salon.delete",
  // Who runs a salon: approving a claim, taking its team off, and changing the email or phone
  // claim codes are sent to (D-22). A change to both is confirmed once, as `salon.change_email`.
  "claim.approve",
  "salon.unclaim",
  // Moving a salon to another business (D-76): one that changed hands, or joined a chain.
  "salon.move",
  "salon.change_email",
  "salon.change_phone",
  // Money and trust: a free period, listing credits, an ABN marked checked by hand, a job relisted
  // for free, and the site-wide switches (free listings among them). Their targets carry the value.
  "salon.free_period",
  "salon.credits",
  "salon.verify_abn",
  // Marking a salon checked (D-62), or taking that away: it decides whether it sees numbers.
  "salon.check",
  "job.relist",
  "settings.change",
] as const;
export type StaffConfirmedAction = (typeof STAFF_CONFIRMED_ACTIONS)[number];

/**
 * The target a passkey confirms, for the actions whose change is more than "this thing": the
 * value is part of it, so an answer given for one change can't be sent with another (a body
 * swapped after the key was touched). The admin portal and the API build them the same way.
 */
export const confirmationTargets = {
  /**
   * A salon's new claim email and phone (D-22). Each is the value being set (trimmed, the email
   * lowercased, blank meaning none) or left out when it doesn't change.
   */
  salonContact(
    salonId: string,
    change: { email?: string | null | undefined; phone?: string | null | undefined },
  ): string {
    const part = (value: string | null | undefined, lower = false) => {
      if (value === undefined) return "same";
      const cleaned = (value ?? "").trim();
      return cleaned ? `"${lower ? cleaned.toLowerCase() : cleaned}"` : "none";
    };
    return `${salonId} email=${part(change.email, true)} phone=${part(change.phone)}`;
  },
  freePeriod: (salonId: string, change: { days: number } | { end: true }) =>
    `${salonId} ${"end" in change ? "end" : `days=${change.days}`}`,
  credits: (salonId: string, delta: number) => `${salonId} delta=${delta}`,
  /** `to`: a business's ID (`biz_…`) or a salon account's email (D-76). */
  move: (salonId: string, to: string) => `${salonId} to=${to.trim().toLowerCase()}`,
  abnStatus: (salonId: string, status: "verified" | "failed") => `${salonId} ${status}`,
  salonCheck: (salonId: string, checked: boolean) =>
    `${salonId} ${checked ? "checked" : "not_checked"}`,
  /** Site settings: the ones given, in a fixed order. */
  settings(change: {
    id_check?: boolean | undefined;
    id_check_method?: string | undefined;
    free_listings?: boolean | undefined;
    listing_price_cents?: number | undefined;
    featured_price_cents?: number | undefined;
  }) {
    const parts = (
      [
        "id_check",
        "id_check_method",
        "free_listings",
        "listing_price_cents",
        "featured_price_cents",
      ] as const
    )
      .filter((key) => change[key] !== undefined)
      .map((key) => `${key}=${change[key]}`);
    return parts.length ? parts.join(" ") : "nothing";
  },
  /**
   * Play test accounts being deleted together (D-59): how many, and a hash of their IDs in
   * order, which stays short however many there are.
   */
  async playTestAccounts(ids: readonly string[]) {
    const sorted = [...new Set(ids)].sort();
    return `${sorted.length} ${await sha256Hex(sorted.join(" "))}`;
  },
} as const;

/** How long a passkey challenge stays usable. */
export const STAFF_CONFIRMATION_SECONDS = 120;

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}
