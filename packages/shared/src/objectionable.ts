/**
 * A basic filter for words nobody should have to read here (D-81; App Review, 1.2). It stops the
 * plain cases as they're written. Reports, blocks and staff catch the rest.
 */

/** Who reads it: everyone (an ad, a profile, a salon's page), or the one person written to. */
export type TextAudience = "public" | "private";

export const OBJECTIONABLE_MESSAGE = "Take out the offensive language and try again";

/** Slurs, threats and sexual demands: never, to anyone. */
const NEVER = [
  "nigg(?:er|a)s?",
  "faggots?",
  "trann(?:y|ies)",
  "boongs?",
  "abos",
  "gooks?",
  "kikes?",
  "pakis?",
  "(?<!maine )coons?",
  "retard(?:s|ed)?",
  "kys",
  "kill (?:yourself|urself|yourselves)",
  "(?:rape|kill) (?:you|u)",
  "(?:send|show) (?:me )?(?:some |your |ur )?nudes",
  "blowjobs?",
  "handjobs?",
];

/** Swearing: not where everyone reads it. Between two people it's theirs to report. */
const NOT_IN_PUBLIC = [
  "(?:mother)?fuck(?:s|er|ers|ed|ing|in|wit|wits)?",
  "cunts?",
  "(?:bull)?shit(?:s|ty|head|heads)?",
  "bitch(?:es|y)?",
  "sluts?",
  "whores?",
  "wank(?:er|ers|ing)?",
  "arseholes?",
  "assholes?",
  "porno?",
  "nudes",
];

/** A whole word or phrase, with any spacing: letters or digits on either side make another word. */
const matcher = (words: string[]) =>
  new RegExp(`(?<![a-z0-9])(?:${words.join("|").replaceAll(" ", "\\s+")})(?![a-z0-9])`);

const NEVER_MATCH = matcher(NEVER);
const PUBLIC_MATCH = matcher([...NEVER, ...NOT_IN_PUBLIC]);

/** Digits and symbols people use for letters ("sh1t"). */
const STAND_INS: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "@": "a",
  $: "s",
  "!": "i",
};

/** Whether the text has language we don't allow there. Give it plain words (`richTextPlain`). */
export function isObjectionable(text: string, audience: TextAudience): boolean {
  const match = audience === "public" ? PUBLIC_MATCH : NEVER_MATCH;
  // Accents off, so "fück" is read as it's meant.
  const plain = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  // As written too: a "!" or "1" beside a word isn't always a letter ("shit!").
  return match.test(plain) || match.test(plain.replace(/[01345@$!]/g, (c) => STAND_INS[c] ?? c));
}
