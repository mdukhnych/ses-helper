/**
 * Єдине джерело нейтральної кольорової палітри SES-helper (база shadcn/ui `neutral`).
 * Використовується для синхронізації дизайну між Web (Tailwind v4 + shadcn/ui)
 * та Android (Expo + NativeWind + React Native Reusables).
 */
export interface ThemePalette {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
}

export const NEUTRAL_THEME_HEX: Record<'light' | 'dark', ThemePalette> = {
  light: {
    background: '#f5f6f8',
    foreground: '#0a0a0a',
    card: '#ffffff',
    cardForeground: '#0a0a0a',
    popover: '#ffffff',
    popoverForeground: '#0a0a0a',
    primary: '#171717',
    primaryForeground: '#fafafa',
    secondary: '#eceef2',
    secondaryForeground: '#171717',
    muted: '#eef0f4',
    mutedForeground: '#666b75',
    accent: '#eceef2',
    accentForeground: '#171717',
    destructive: '#dc2626',
    destructiveForeground: '#fafafa',
    border: '#dcdde2',
    input: '#d4d6dc',
    ring: '#8f96a3',
  },
  dark: {
    background: '#0a0a0a',
    foreground: '#fafafa',
    card: '#171717',
    cardForeground: '#fafafa',
    popover: '#171717',
    popoverForeground: '#fafafa',
    primary: '#e5e5e5',
    primaryForeground: '#171717',
    secondary: '#262626',
    secondaryForeground: '#fafafa',
    muted: '#262626',
    mutedForeground: '#a3a3a3',
    accent: '#262626',
    accentForeground: '#fafafa',
    destructive: '#ef4444',
    destructiveForeground: '#fafafa',
    border: '#262626',
    input: '#262626',
    ring: '#737373',
  },
};
