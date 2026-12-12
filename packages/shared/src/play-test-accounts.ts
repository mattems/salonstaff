/**
 * The accounts Google Play's pre-launch report leaves behind (D-59). Each Android upload to a
 * testing track sets Google's robot loose on the app on its own test phones: it signs in with
 * Google (a made-up Gmail address), which makes a salon's account (D-61), and never adds a salon,
 * so stays "Not set up".
 *
 * What gives it away is where it connects from: Google's own networks (Firebase Test Lab's
 * phones, its fetchers and crawlers), whose addresses Google publishes. A real job seeker
 * connects from their own internet or phone company, so one address outside those blocks is
 * enough to rule an account out.
 */
import type { AccountKind } from "./rules";

/**
 * Where Google's own machines connect from. Firebase Test Lab's published blocks, physical and
 * virtual devices (https://firebase.google.com/docs/test-lab/android/get-started, "IP address
 * blocks", or `gcloud beta firebase test ip-blocks list`), checked 2026-12-12; Google says the
 * list changes about once a year. Google's fetchers for its own products
 * (https://developers.google.com/static/crawling/ipranges/user-triggered-fetchers-google.json),
 * where most of the robots actually came from. And Google's crawlers (66.249.64.0/19), where
 * the first robot accounts were seen connecting from in December 2026. None of these is where
 * a person's phone or computer connects from.
 */
export const PLAY_TEST_IP_BLOCKS = [
  // Test Lab: Android and iOS physical devices, Arm virtual devices.
  "70.32.128.0/19",
  "70.32.128.48/28",
  "70.32.150.192/27",
  "108.177.6.0/23",
  "108.177.6.0/27",
  "108.177.18.192/26",
  "108.177.24.160/27",
  "108.177.25.128/27",
  "108.177.26.128/26",
  "108.177.29.0/27",
  "108.177.29.64/27",
  "108.177.29.192/26",
  "108.177.31.160/27",
  "172.217.120.64/26",
  "172.217.120.128/26",
  "199.36.156.8/29",
  "199.36.156.16/28",
  "209.85.131.0/27",
  "2001:4860:1008::/48",
  "2001:4860:1018::/48",
  "2001:4860:1019::/48",
  "2001:4860:101d::/48",
  "2001:4860:101e::/48",
  "2001:4860:1020::/48",
  "2001:4860:1022::/48",
  "2001:4860:1031::/48",
  "2001:4860:1037::/48",
  "2001:4860:1038::/48",
  "2001:4860:103a::/48",
  // Test Lab: Android virtual devices (not Arm).
  "34.68.194.64/29",
  "34.69.234.64/29",
  "34.73.34.72/29",
  "34.73.178.72/29",
  "34.74.10.72/29",
  "34.136.2.136/29",
  "34.136.50.136/29",
  "34.145.234.144/29",
  "35.192.160.56/29",
  "35.196.166.80/29",
  "35.196.169.240/29",
  "35.203.128.0/28",
  "35.234.176.160/28",
  "35.243.2.0/27",
  "35.245.243.240/29",
  "199.192.115.0/30",
  "199.192.115.8/30",
  "199.192.115.16/29",
  // Google's fetchers for its own products (user-triggered-fetchers-google.json, created
  // 2026-12-11; its 504 prefixes merged where they touch, nothing added). Where the
  // pre-launch robots connected from in December 2026: 74.125.209-214.x and 192.178.15.x.
  "64.233.172.0/23",
  "66.102.6.0/23",
  "66.102.8.0/23",
  "66.249.80.0/22",
  "66.249.84.0/24",
  "66.249.85.0/25",
  "66.249.85.128/26",
  "66.249.88.0/24",
  "66.249.93.0/24",
  "74.125.208.0/24",
  "74.125.209.0/25",
  "74.125.209.128/26",
  "74.125.209.192/27",
  "74.125.210.0/24",
  "74.125.211.0/25",
  "74.125.212.0/24",
  "74.125.213.0/25",
  "74.125.214.0/23",
  "142.250.32.0/24",
  "142.250.33.0/25",
  "142.250.33.128/27",
  "172.253.180.0/26",
  "172.253.180.64/27",
  "172.253.181.0/24",
  "172.253.182.0/25",
  "172.253.182.128/27",
  "172.253.183.0/24",
  "192.178.8.0/25",
  "192.178.8.128/27",
  "192.178.9.0/24",
  "192.178.10.0/25",
  "192.178.10.128/27",
  "192.178.11.0/24",
  "192.178.12.0/25",
  "192.178.12.128/26",
  "192.178.12.192/27",
  "192.178.13.0/24",
  "192.178.14.0/27",
  "192.178.15.0/24",
  "2001:4860:4801:4004::/64",
  "2001:4860:4801:4008::/63",
  "2001:4860:4801:400f::/64",
  "2001:4860:4801:4010::/64",
  "2001:4860:4801:4015::/64",
  "2001:4860:4801:4016::/63",
  "2001:4860:4801:4018::/64",
  "2001:4860:4801:401a::/63",
  "2001:4860:4801:401c::/64",
  "2001:4860:4801:4020::/61",
  "2001:4860:4801:4028::/62",
  "2001:4860:4801:4030::/60",
  "2001:4860:4801:4040::/59",
  "2001:4860:4801:4060::/61",
  "2001:4860:4801:4068::/62",
  "2001:4860:4801:406c::/63",
  "2001:4860:4801:406e::/64",
  "2001:4860:4801:4070::/60",
  "2001:4860:4801:4080::/61",
  "2001:4860:4801:4088::/62",
  "2001:4860:4801:4090::/62",
  "2001:4860:4801:4094::/63",
  "2001:4860:4801:4096::/64",
  "2001:4860:4801:40a0::/62",
  "2001:4860:4801:40a4::/64",
  "2001:4860:4801:40b0::/61",
  "2001:4860:4801:40b8::/63",
  "2001:4860:4801:40ba::/64",
  "2001:4860:4801:40c0::/62",
  "2001:4860:4801:40c4::/63",
  "2001:4860:4801:40c6::/64",
  "2001:4860:4801:40d0::/60",
  "2001:4860:4801:40e0::/62",
  "2001:4860:4801:40f0::/60",
  "2001:4860:4801:4100::/61",
  "2001:4860:4801:4110::/62",
  "2001:4860:4801:4114::/64",
  "2001:4860:4801:4120::/60",
  "2001:4860:4801:4130::/62",
  "2001:4860:4801:4134::/63",
  "2001:4860:4801:4136::/64",
  "2001:4860:4801:4140::/61",
  "2001:4860:4801:4150::/61",
  "2001:4860:4801:4158::/62",
  "2001:4860:4801:415c::/63",
  "2001:4860:4801:415e::/64",
  "2001:4860:4801:4160::/61",
  "2001:4860:4801:4168::/62",
  // Google's crawlers.
  "66.249.64.0/19",
] as const;

type Address = { version: 4 | 6; value: bigint };

function ipv4(text: string): bigint | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null;
    value = (value << 8n) | BigInt(part);
  }
  return value;
}

/** Both `2001:db8::1` and the long form the database keeps (`2001:0db8:0000:…`). */
function ipv6(text: string): bigint | null {
  let groups = text;
  // A trailing IPv4 address (`::ffff:1.2.3.4`) is the last two groups.
  const lastColon = groups.lastIndexOf(":");
  if (groups.includes(".", lastColon)) {
    const tail = ipv4(groups.slice(lastColon + 1));
    if (tail === null) return null;
    groups = `${groups.slice(0, lastColon + 1)}${(tail >> 16n).toString(16)}:${(tail & 0xffffn).toString(16)}`;
  }
  const halves = groups.split("::");
  if (halves.length > 2) return null;
  const split = (half: string | undefined) => (half ? half.split(":") : []);
  const head = split(halves[0]);
  const rest = split(halves[1]);
  const gap = 8 - head.length - rest.length;
  if (halves.length === 1 ? gap !== 0 : gap < 1) return null;
  let value = 0n;
  for (const group of [
    ...head,
    ...Array<string>(halves.length === 2 ? gap : 0).fill("0"),
    ...rest,
  ]) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    value = (value << 16n) | BigInt(`0x${group}`);
  }
  return value;
}

/** An IP address as a number, or null for anything else. An IPv4-mapped IPv6 address is IPv4. */
function parseAddress(text: string): Address | null {
  const cleaned = text.trim().toLowerCase();
  const four = ipv4(cleaned);
  if (four !== null) return { version: 4, value: four };
  if (!cleaned.includes(":")) return null;
  const six = ipv6(cleaned);
  if (six === null) return null;
  if (six >> 32n === 0xffffn) return { version: 4, value: six & 0xffffffffn };
  return { version: 6, value: six };
}

const BLOCKS = PLAY_TEST_IP_BLOCKS.map((block) => {
  const [base = "", bits = ""] = block.split("/");
  const address = parseAddress(base);
  if (!address) throw new Error(`Not an address: ${block}`);
  return { ...address, shift: BigInt((address.version === 4 ? 32 : 128) - Number(bits)) };
});

/** Whether an address is in a block Google publishes for its own machines. */
export function isPlayTestAddress(ip: string | null | undefined): boolean {
  const address = ip ? parseAddress(ip) : null;
  if (!address) return false;
  return BLOCKS.some(
    (block) =>
      block.version === address.version &&
      address.value >> block.shift === block.value >> block.shift,
  );
}

/** The Android app's HTTP client (React Native's OkHttp): `okhttp/4.12.0`. */
const ANDROID_APP = /^okhttp\//i;

export interface PlayTestAccountInput {
  email: string;
  /** Google or Apple, connected to the account. */
  providers: readonly string[];
  /** Google sign-in makes a salon's account (D-61): the robot's is never a job seeker's. */
  kind: AccountKind;
  /** Salons they're on the team of. */
  salons: number;
  applications: number;
  /** Verification checks, any kind or state. */
  checks: number;
  /** Their sessions still on record (they go 60 days after they end). */
  sessions: readonly { ip: string | null; userAgent: string | null }[];
  /** The addresses in the audit log for what they did, signing up and in among it. Kept forever. */
  auditIps: readonly (string | null)[];
}

export type PlayTestVerdict = { robot: true } | { robot: false; because: string };

/**
 * Whether an account is one Google Play's pre-launch robot made (D-59), and if not, why not.
 * Every sign must be there: Google sign-in with a Gmail address, a salon's account still "Not set
 * up" (on no salon's team) with nothing applied for or checked, every session from the Android app, and every address on
 * record in a block Google publishes for its own machines.
 */
export function playTestAccountOf(input: PlayTestAccountInput): PlayTestVerdict {
  const no = (because: string): PlayTestVerdict => ({ robot: false, because });
  if (!/@gmail\.com$/i.test(input.email.trim())) return no("Their email isn't a Gmail address.");
  if (!input.providers.length || input.providers.some((p) => p !== "google"))
    return no("They don't sign in with Google alone.");
  if (input.kind !== "salon") return no("It's a job seeker's account.");
  if (input.salons > 0) return no("They're on a salon's team.");
  if (input.applications > 0) return no("They've applied for a job.");
  if (input.checks > 0) return no("They've started a verification check.");
  if (input.sessions.some((s) => !ANDROID_APP.test(s.userAgent ?? "")))
    return no("They've signed in from something other than the Android app.");
  const addresses = [...input.sessions.map((s) => s.ip), ...input.auditIps].filter(
    (ip): ip is string => Boolean(ip?.trim()),
  );
  if (!addresses.length) return no("There's no record of where they connected from.");
  if (!addresses.every(isPlayTestAddress))
    return no("They've connected from an address that isn't one of Google's own machines.");
  return { robot: true };
}
