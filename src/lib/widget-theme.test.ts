import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WIDGET_THEME,
  WIDGET_THEME_PRESETS,
  getWidgetCssVariables,
  parseWidgetThemeMode,
  resolveWidgetTheme,
  sanitizeCssColor,
  sanitizeCssLength,
  sanitizeFontFamily,
} from './widget-theme';

describe('Widget Theme Configuration Engine', () => {
  it('retains default AnswerDesk monochrome branding when no theme is provided', () => {
    const resolved = resolveWidgetTheme(undefined);
    expect(resolved.preset).toBe('default');
    expect(resolved.light.accent).toBe(DEFAULT_WIDGET_THEME.light.accent);
    expect(resolved.dark.bg).toBe(DEFAULT_WIDGET_THEME.dark.bg);
  });

  it('resolves built-in generic presets cleanly', () => {
    const slate = resolveWidgetTheme('slate');
    expect(slate.preset).toBe('slate');
    expect(slate.dark.bg).toBe(WIDGET_THEME_PRESETS.slate.dark.bg);
    expect(slate.light.bg).toBe(WIDGET_THEME_PRESETS.slate.light.bg);
  });

  it('merges custom JSON host themes without clobbering unspecified tokens', () => {
    const customJson = JSON.stringify({
      preset: 'slate',
      radius: '20px',
      dark: {
        bg: '#0f172a',
        surface: '#1e293b',
        accent: '#f97316',
        userBubble: 'linear-gradient(135deg, #f97316, #ea580c)',
      },
      light: {
        accent: '#f97316',
      },
    });

    const resolved = resolveWidgetTheme(customJson);
    expect(resolved.radius).toBe('20px');
    expect(resolved.dark.bg).toBe('#0f172a');
    expect(resolved.dark.surface).toBe('#1e293b');
    expect(resolved.dark.accent).toBe('#f97316');
    expect(resolved.dark.userBubble).toBe('linear-gradient(135deg, #f97316, #ea580c)');
    expect(resolved.dark.border).toBe(WIDGET_THEME_PRESETS.slate.dark.border);
    expect(resolved.light.accent).toBe('#f97316');
  });

  it('rejects malicious or malformed CSS values cleanly', () => {
    expect(sanitizeCssColor('red; background: url(https://evil.com)')).toBeUndefined();
    expect(sanitizeCssColor('expression(alert(1))')).toBeUndefined();
    expect(sanitizeCssColor('#f97316')).toBe('#f97316');
    expect(sanitizeCssColor('rgba(249, 115, 22, 0.35)')).toBe('rgba(249, 115, 22, 0.35)');
    expect(sanitizeCssLength('16px')).toBe('16px');
    expect(sanitizeCssLength('16px; color: red')).toBeUndefined();
    expect(sanitizeFontFamily('system-ui, sans-serif')).toBe('system-ui, sans-serif');
    expect(sanitizeFontFamily('Arial; } body { display:none')).toBeUndefined();
  });

  it('produces scoped CSS custom properties and colorScheme for light and dark modes', () => {
    const custom = resolveWidgetTheme({
      preset: 'slate',
      dark: { bg: '#0f172a', accent: '#f97316' },
      light: { bg: '#f8fafc', accent: '#ea580c' },
    });

    const darkVars = getWidgetCssVariables(custom, 'dark') as Record<string, string>;
    expect(darkVars['--ad-bg']).toBe('#0f172a');
    expect(darkVars['--ad-accent']).toBe('#f97316');
    expect(darkVars.colorScheme).toBe('dark');

    const lightVars = getWidgetCssVariables(custom, 'light') as Record<string, string>;
    expect(lightVars['--ad-bg']).toBe('#f8fafc');
    expect(lightVars['--ad-accent']).toBe('#ea580c');
    expect(lightVars.colorScheme).toBe('light');
  });

  it('parses themeMode values with safe auto fallback', () => {
    expect(parseWidgetThemeMode('dark')).toBe('dark');
    expect(parseWidgetThemeMode('light')).toBe('light');
    expect(parseWidgetThemeMode('auto')).toBe('auto');
    expect(parseWidgetThemeMode('invalid')).toBe('auto');
  });
});
