import type { DetailsInput, SeekerProfile } from '@/lib/api';

/**
 * Skills, availability and pay are saved together (PUT /v1/me/profile/details) but edited on two
 * screens: each sends the other's current values unchanged.
 */
export function currentDetails(p: SeekerProfile): DetailsInput {
  return {
    specialties: p.specialties,
    brands: p.brands,
    availableDays: p.availableDays as DetailsInput['availableDays'],
    employmentTypes: p.employmentTypes,
    availableFrom: p.availableFrom ?? '',
    travelKm: p.travelKm,
    payMin: p.payMin,
    payPeriod: p.payPeriod,
  };
}

/** "Balayage, Foils ,," → ["Balayage", "Foils"] */
export function splitList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * "118/120" for under a field once what's typed nears its limit (or always, with `always`), so
 * typing doesn't just stop. Undefined until then.
 */
export function countHint(text: string, max: number, always = false): string | undefined {
  return always || text.length >= max * 0.8 ? `${text.length}/${max}` : undefined;
}

/**
 * An Instagram or TikTok handle as it's typed or pasted: a link to the profile, an @ or spaces come
 * down to the handle ("https://www.tiktok.com/@jess/" → "jess").
 */
export function handleFrom(text: string): string {
  return text
    .replace(/\s+/g, '')
    .replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\//i, '')
    .replace(/^@+/, '')
    .replace(/[/?#].*$/, '');
}

/** Letters, numbers, full stops and underscores: what both let a handle have. */
export const isHandle = (text: string) => /^[A-Za-z0-9._]*$/.test(text);
