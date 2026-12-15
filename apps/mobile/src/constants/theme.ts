import { Platform } from 'react-native';

/** Salon Staff palette. Deep teal brand on warm neutrals (D-45). */
export const Colors = {
  light: {
    brand: '#1f4e57',
    /**
     * Filled brand surfaces (buttons, badges, your chat bubbles): the same teal with white text in
     * light and dark, so the app looks alike whichever mode a phone is in. `brand` itself lightens in
     * dark mode, for text and icons that must read on a dark background.
     */
    brandFill: '#1f4e57',
    brandFillPressed: '#173c43',
    onBrandFill: '#ffffff',
    brandSoft: '#dde9eb',
    /** A faint wash of the brand, for a card that should stand out quietly (a featured job). */
    brandTint: '#f2f7f8',
    onBrand: '#ffffff',
    background: '#faf7f5',
    surface: '#ffffff',
    surfaceMuted: '#f3eeea',
    border: '#e7e0da',
    text: '#1c1917',
    textSecondary: '#57534e',
    textMuted: '#8a817a',
    success: '#15803d',
    successSoft: '#dcfce7',
    warning: '#b45309',
    warningSoft: '#fef3c7',
    danger: '#b91c1c',
    dangerSoft: '#fee2e2',
    info: '#1d4ed8',
    infoSoft: '#dbeafe',
    /**
     * Soft tiles, as on the website (D-75): rose for job seekers, the brand's pale teal for salons
     * and featured jobs. Also what to add next on the Profile tab (D-43).
     */
    tileRose: '#f2dfe3',
    tileTeal: '#dde9eb',
  },
  dark: {
    brand: '#8cc3cc',
    brandFill: '#1f4e57',
    brandFillPressed: '#173c43',
    onBrandFill: '#ffffff',
    brandSoft: '#182a2e',
    brandTint: '#141c1e',
    onBrand: '#1c1917',
    background: '#141110',
    surface: '#1f1b19',
    surfaceMuted: '#2a2522',
    border: '#3a3330',
    text: '#f5f1ee',
    textSecondary: '#c9c1bb',
    textMuted: '#968c85',
    success: '#4ade80',
    successSoft: '#12301d',
    warning: '#fbbf24',
    warningSoft: '#3a2a0c',
    danger: '#f87171',
    dangerSoft: '#3b1414',
    info: '#93c5fd',
    infoSoft: '#172554',
    tileRose: '#3a2229',
    tileTeal: '#182a2e',
  },
} as const;

export type ThemeColors = { [K in keyof typeof Colors.light]: string };
export type ThemeColor = keyof ThemeColors;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
});

/** The display serif (D-43) for names and big numbers, loaded before the splash screen hides. */
export const DisplayFont = {
  regular: 'InstrumentSerif_400Regular',
  italic: 'InstrumentSerif_400Regular_Italic',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
  seven: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;
