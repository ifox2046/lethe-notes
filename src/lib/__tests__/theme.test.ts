import { describe, expect, it } from 'vitest';
import { isValidPaperTheme, PAPER_THEMES, resolveEffectiveTheme } from '../theme';

describe('paper themes and auto night mode', () => {
  it('validates all 4 built-in paper themes', () => {
    expect(PAPER_THEMES.map((t) => t.id)).toEqual(['xuan', 'ink', 'bamboo', 'antique']);
    expect(isValidPaperTheme('xuan')).toBe(true);
    expect(isValidPaperTheme('ink')).toBe(true);
    expect(isValidPaperTheme('bamboo')).toBe(true);
    expect(isValidPaperTheme('antique')).toBe(true);
    expect(isValidPaperTheme('neon')).toBe(false);
  });

  it('switches to ink (夜宣) only when autoNightMode is enabled and OS prefers dark', () => {
    expect(resolveEffectiveTheme('bamboo', false, true)).toBe('bamboo');
    expect(resolveEffectiveTheme('bamboo', true, false)).toBe('bamboo');
    expect(resolveEffectiveTheme('bamboo', true, true)).toBe('ink');
    expect(resolveEffectiveTheme('antique', true, true)).toBe('ink');
    expect(resolveEffectiveTheme('xuan', true, true)).toBe('ink');
  });
});
