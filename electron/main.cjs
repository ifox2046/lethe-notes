const { app, BrowserWindow, Menu, ipcMain, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');
const APP_ORIGIN = 'app://lethe';

// Register a privileged custom scheme so IndexedDB / localStorage have a stable, standard origin
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

function registerAppProtocol() {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let relPath = decodeURIComponent(url.pathname || '/');
    if (relPath === '/' || relPath === '') {
      relPath = '/index.html';
    }

    const resolved = path.resolve(DIST_DIR, '.' + relPath);
    const safeBase = path.resolve(DIST_DIR);

    // Guard against path traversal; fallback SPA routes to index.html
    let targetFile = resolved;
    if (!resolved.startsWith(safeBase) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      targetFile = path.join(safeBase, 'index.html');
    }

    return net.fetch(pathToFileURL(targetFile).toString());
  });
}

function registerLlmBridge() {
  ipcMain.handle('lethe:llm-request', async (_event, payload) => {
    const { url, method = 'POST', headers = {}, body, timeoutMs = 25000 } = payload || {};

    let parsed;
    try {
      parsed = new URL(String(url));
    } catch {
      throw new Error('INVALID_URL');
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('UNSUPPORTED_PROTOCOL');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(Math.max(1000, Number(timeoutMs) || 25000), 60000));

    try {
      const fetchOptions = {
        method,
        headers,
        signal: controller.signal,
      };
      if (method !== 'GET' && method !== 'HEAD' && body !== undefined) {
        fetchOptions.body = body;
      }

      const response = await net.fetch(parsed.toString(), fetchOptions);

      const text = await response.text();
      return {
        ok: response.ok,
        status: response.status,
        text,
      };
    } finally {
      clearTimeout(timer);
    }
  });
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1040,
    height: 740,
    minWidth: 390,
    minHeight: 560,
    title: '忘川笔记 · Lethe Notes',
    backgroundColor: '#f6f2e9',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  // Open external links in the OS browser instead of spawning Electron windows
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadURL(`${APP_ORIGIN}/index.html`);
  }

  return win;
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const existing = BrowserWindow.getAllWindows()[0];
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerAppProtocol();
    registerLlmBridge();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
