import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { PaperTheme } from '../types/note';

export interface PaperThemeOption {
  id: PaperTheme;
  label: string;
  desc: string;
  paperColor: string;
  inkColor: string;
  sealColor: string;
  isDark: boolean;
}

export const PAPER_THEMES: PaperThemeOption[] = [
  {
    id: 'xuan',
    label: '生宣',
    desc: '暖白宣纸',
    paperColor: '#f6f2e9',
    inkColor: '#2b2926',
    sealColor: '#94342b',
    isDark: false,
  },
  {
    id: 'ink',
    label: '夜宣',
    desc: '松烟暗色',
    paperColor: '#1c1a17',
    inkColor: '#e8e1d3',
    sealColor: '#dd7164',
    isDark: true,
  },
  {
    id: 'bamboo',
    label: '竹青',
    desc: '淡青竹纸',
    paperColor: '#edf2ec',
    inkColor: '#222a24',
    sealColor: '#933830',
    isDark: false,
  },
  {
    id: 'antique',
    label: '旧笺',
    desc: '茶染古宣',
    paperColor: '#efe5d2',
    inkColor: '#2e241b',
    sealColor: '#8f3127',
    isDark: false,
  },
];

export function isValidPaperTheme(value: unknown): value is PaperTheme {
  return value === 'xuan' || value === 'ink' || value === 'bamboo' || value === 'antique';
}

export function getPaperThemeMeta(theme: PaperTheme): PaperThemeOption {
  return PAPER_THEMES.find((t) => t.id === theme) ?? PAPER_THEMES[0];
}

export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveEffectiveTheme(
  theme: PaperTheme,
  autoNightMode: boolean,
  prefersDark: boolean = systemPrefersDark(),
): PaperTheme {
  if (autoNightMode && prefersDark) {
    return 'ink';
  }
  return theme;
}

export function applyPaperTheme(theme: PaperTheme): void {
  const meta = getPaperThemeMeta(theme);

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = meta.id;
    document.body.style.backgroundColor = meta.paperColor;
    document.body.style.color = meta.inkColor;

    const themeMetaTag = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMetaTag) {
      themeMetaTag.content = meta.paperColor;
    }
  }

  if (Capacitor.isNativePlatform()) {
    void StatusBar.setStyle({ style: meta.isDark ? Style.Dark : Style.Light }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: meta.paperColor }).catch(() => {});
  }
}
