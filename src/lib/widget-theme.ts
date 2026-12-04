import type { CSSProperties } from 'react';

export type WidgetThemeMode = 'auto' | 'light' | 'dark';
export type ResolvedThemeMode = 'light' | 'dark';

export interface WidgetThemePalette {
  bg: string;
  surface: string;
  card: string;
  cardHover: string;
  border: string;
  borderSubtle: string;
  text: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentGradient: string;
  accentForeground: string;
  accentSoft: string;
  accentBorder: string;
  userBubble: string;
  userText: string;
  inputBg: string;
  inputBorder: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
  errorBg: string;
  errorBorder: string;
  errorText: string;
  statusOnline: string;
}

export interface WidgetThemeInput {
  preset?: string;
  light?: Partial<WidgetThemePalette>;
  dark?: Partial<WidgetThemePalette>;
  radius?: string;
  fontFamily?: string;
}

export interface ResolvedWidgetTheme {
  preset: string;
  light: WidgetThemePalette;
  dark: WidgetThemePalette;
  radius: string;
  fontFamily?: string;
}

export const DEFAULT_WIDGET_THEME: ResolvedWidgetTheme = {
  preset: 'default',
  radius: '16px',
  light: {
    bg: '#f8fafc',
    surface: '#ffffff',
    card: '#ffffff',
    cardHover: '#f4f4f5',
    border: '#e4e4e7',
    borderSubtle: '#f4f4f5',
    text: '#18181b',
    textMuted: '#71717a',
    accent: '#18181b',
    accentHover: '#27272a',
    accentGradient: '#18181b',
    accentForeground: '#fafafa',
    accentSoft: 'rgba(24, 24, 27, 0.08)',
    accentBorder: 'rgba(24, 24, 27, 0.16)',
    userBubble: '#18181b',
    userText: '#fafafa',
    inputBg: '#ffffff',
    inputBorder: '#e4e4e7',
    scrollbarThumb: 'rgba(113, 113, 122, 0.35)',
    scrollbarThumbHover: 'rgba(113, 113, 122, 0.65)',
    errorBg: 'rgba(244, 63, 94, 0.08)',
    errorBorder: 'rgba(244, 63, 94, 0.25)',
    errorText: '#be123c',
    statusOnline: '#10b981',
  },
  dark: {
    bg: '#09090b',
    surface: '#111113',
    card: '#18181b',
    cardHover: '#27272a',
    border: '#27272a',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    text: '#fafafa',
    textMuted: '#a1a1aa',
    accent: '#fafafa',
    accentHover: '#e4e4e7',
    accentGradient: '#fafafa',
    accentForeground: '#18181b',
    accentSoft: 'rgba(250, 250, 250, 0.10)',
    accentBorder: 'rgba(250, 250, 250, 0.18)',
    userBubble: '#fafafa',
    userText: '#18181b',
    inputBg: '#09090b',
    inputBorder: '#27272a',
    scrollbarThumb: 'rgba(161, 161, 170, 0.3)',
    scrollbarThumbHover: 'rgba(161, 161, 170, 0.6)',
    errorBg: 'rgba(244, 63, 94, 0.14)',
    errorBorder: 'rgba(244, 63, 94, 0.32)',
    errorText: '#fda4af',
    statusOnline: '#10b981',
  },
};

export const WIDGET_THEME_PRESETS: Record<string, ResolvedWidgetTheme> = {
  default: DEFAULT_WIDGET_THEME,
  slate: {
    preset: 'slate',
    radius: '16px',
    light: {
      ...DEFAULT_WIDGET_THEME.light,
      bg: '#f8fafc',
      surface: '#ffffff',
      card: '#ffffff',
      cardHover: '#f1f5f9',
      border: '#e2e8f0',
      borderSubtle: '#f1f5f9',
      text: '#0f172a',
      textMuted: '#64748b',
      accent: '#2563eb',
      accentHover: '#1d4ed8',
      accentGradient: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
      accentForeground: '#ffffff',
      accentSoft: 'rgba(37, 99, 235, 0.1)',
      accentBorder: 'rgba(37, 99, 235, 0.22)',
      userBubble: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
      userText: '#ffffff',
      inputBg: '#f8fafc',
      inputBorder: '#e2e8f0',
    },
    dark: {
      ...DEFAULT_WIDGET_THEME.dark,
      bg: '#0f172a',
      surface: '#1e293b',
      card: '#1e293b',
      cardHover: '#273549',
      border: '#334155',
      borderSubtle: 'rgba(148, 163, 184, 0.16)',
      text: '#f8fafc',
      textMuted: '#94a3b8',
      accent: '#3b82f6',
      accentHover: '#2563eb',
      accentGradient: 'linear-gradient(135deg, #3b82f6, #2563eb)',
      accentForeground: '#ffffff',
      accentSoft: 'rgba(59, 130, 246, 0.15)',
      accentBorder: 'rgba(59, 130, 246, 0.3)',
      userBubble: 'linear-gradient(135deg, #3b82f6, #2563eb)',
      userText: '#ffffff',
      inputBg: '#0f172a',
      inputBorder: '#334155',
    },
  },
};

const SAFE_COLOR_OR_GRADIENT_REGEX =
  /^(#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^;{}<>]+\)|linear-gradient\([^;{}<>]+\))$/;
const UNSAFE_CSS_PATTERN = /url\s*\(|expression\s*\(|javascript:|data:|[;{}\\<>]/i;
const SAFE_LENGTH_REGEX = /^\d+(?:\.\d+)?(?:px|rem|em)$/;
const SAFE_FONT_FAMILY_REGEX = /^[a-zA-Z0-9\s,'"-]{1,120}$/;

export function sanitizeCssColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 160) return undefined;
  if (UNSAFE_CSS_PATTERN.test(trimmed)) return undefined;
  if (!SAFE_COLOR_OR_GRADIENT_REGEX.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeCssLength(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!SAFE_LENGTH_REGEX.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeFontFamily(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || UNSAFE_CSS_PATTERN.test(trimmed)) return undefined;
  if (!SAFE_FONT_FAMILY_REGEX.test(trimmed)) return undefined;
  return trimmed;
}

export function parseWidgetThemeMode(value: unknown): WidgetThemeMode {
  if (value === 'light' || value === 'dark' || value === 'auto') {
    return value;
  }
  return 'auto';
}

function mergePalette(
  base: WidgetThemePalette,
  overrides?: Partial<WidgetThemePalette>
): WidgetThemePalette {
  if (!overrides || typeof overrides !== 'object') return base;

  const result: WidgetThemePalette = { ...base };
  const keys = Object.keys(base) as Array<keyof WidgetThemePalette>;
  for (const key of keys) {
    const safeColor = sanitizeCssColor(overrides[key]);
    if (safeColor) {
      result[key] = safeColor;
    }
  }
  return result;
}

export function resolveWidgetTheme(input?: WidgetThemeInput | string | null): ResolvedWidgetTheme {
  if (!input) return DEFAULT_WIDGET_THEME;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed in WIDGET_THEME_PRESETS) {
      return WIDGET_THEME_PRESETS[trimmed];
    }
    try {
      const parsed = JSON.parse(trimmed) as WidgetThemeInput;
      return resolveWidgetTheme(parsed);
    } catch {
      return DEFAULT_WIDGET_THEME;
    }
  }

  if (typeof input !== 'object') return DEFAULT_WIDGET_THEME;

  const presetName =
    typeof input.preset === 'string' && input.preset in WIDGET_THEME_PRESETS
      ? input.preset
      : 'default';
  const base = WIDGET_THEME_PRESETS[presetName];

  return {
    preset: presetName,
    radius: sanitizeCssLength(input.radius) || base.radius,
    fontFamily: sanitizeFontFamily(input.fontFamily) || base.fontFamily,
    light: mergePalette(base.light, input.light),
    dark: mergePalette(base.dark, input.dark),
  };
}

export function getWidgetCssVariables(
  theme: ResolvedWidgetTheme,
  mode: ResolvedThemeMode
): CSSProperties {
  const p = mode === 'dark' ? theme.dark : theme.light;
  const vars: Record<string, string> = {
    '--ad-bg': p.bg,
    '--ad-surface': p.surface,
    '--ad-card': p.card,
    '--ad-card-hover': p.cardHover,
    '--ad-border': p.border,
    '--ad-border-subtle': p.borderSubtle,
    '--ad-text': p.text,
    '--ad-text-muted': p.textMuted,
    '--ad-accent': p.accent,
    '--ad-accent-hover': p.accentHover,
    '--ad-accent-gradient': p.accentGradient,
    '--ad-accent-foreground': p.accentForeground,
    '--ad-accent-soft': p.accentSoft,
    '--ad-accent-border': p.accentBorder,
    '--ad-user-bubble': p.userBubble,
    '--ad-user-text': p.userText,
    '--ad-input-bg': p.inputBg,
    '--ad-input-border': p.inputBorder,
    '--ad-scrollbar': p.scrollbarThumb,
    '--ad-scrollbar-hover': p.scrollbarThumbHover,
    '--ad-error-bg': p.errorBg,
    '--ad-error-border': p.errorBorder,
    '--ad-error-text': p.errorText,
    '--ad-status-online': p.statusOnline,
    '--ad-radius': theme.radius,
    colorScheme: mode,
  };

  if (theme.fontFamily) {
    vars.fontFamily = theme.fontFamily;
  }

  return vars as CSSProperties;
}
