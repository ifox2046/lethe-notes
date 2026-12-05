import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import { loadSettings } from './lib/settings';
import { applyPaperTheme } from './lib/theme';
import './index.css';
import App from './App';

const isDesktopShell = typeof window !== 'undefined' && Boolean(window.letheDesktop?.isDesktop);
const isNativeMobile = Capacitor.isNativePlatform();

// Apply persisted paper theme (and sync native Android status bar) before initial mount
applyPaperTheme(loadSettings().theme);

// Register PWA Service Worker in web browsers only (skip inside Electron & Capacitor native shells)
if (
  typeof window !== 'undefined' &&
  !isDesktopShell &&
  !isNativeMobile &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
