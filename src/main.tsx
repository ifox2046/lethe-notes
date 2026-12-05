import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App';

const isDesktopShell = typeof window !== 'undefined' && Boolean(window.letheDesktop?.isDesktop);
const isNativeMobile = Capacitor.isNativePlatform();

// Style Android/iOS native status bar to match warm Xuan paper
if (isNativeMobile) {
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#f6f2e9' }).catch(() => {});
}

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
