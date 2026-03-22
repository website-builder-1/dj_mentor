import { app, BrowserWindow, ipcMain, shell, dialog, net, session } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = process.env.NODE_ENV === 'development' || Boolean(process.env.VITE_DEV_SERVER_URL || process.env.ELECTRON_START_URL);
const startUrl = process.env.VITE_DEV_SERVER_URL || process.env.ELECTRON_START_URL || 'http://localhost:8080';
const DEV_CSP = [
  "default-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: data: file:",
  "connect-src 'self' ws://localhost:* http://localhost:* http://127.0.0.1:* https://api.openai.com https://api-inference.huggingface.co https://huggingface.co",
  "worker-src 'self' blob:",
].join('; ');
const PROD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: data: file:",
  "connect-src 'self' http://localhost:* http://127.0.0.1:* https://api.openai.com https://api-inference.huggingface.co https://huggingface.co",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function isSafeHttpUrl(candidate) {
  if (typeof candidate !== 'string' || candidate.trim().length === 0) {
    return false;
  }

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

app.commandLine.appendSwitch('enable-web-midi');
app.commandLine.appendSwitch('audio-buffer-size', '256');
app.commandLine.appendSwitch('disable-audio-output-resampler');

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.aac') return 'audio/aac';
  if (ext === '.flac') return 'audio/flac';
  if (ext === '.aiff' || ext === '.aif') return 'audio/aiff';
  if (ext === '.webm') return 'audio/webm';
  return 'application/octet-stream';
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await net.fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readAudioFile(filePath) {
  const stat = await fs.stat(filePath);
  const buffer = await fs.readFile(filePath);
  return {
    name: path.basename(filePath),
    path: filePath,
    size: stat.size,
    type: getMimeType(filePath),
    lastModified: stat.mtimeMs,
    arrayBuffer: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  };
}

let mainWindow = null;

function createWindow() {
  const preloadPath = path.join(__dirname, 'preload.mjs');
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 1024,
    minWidth: 1280,
    minHeight: 840,
    show: false,
    backgroundColor: '#060815',
    title: 'DJ Mentor',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!isSafeHttpUrl(url)) {
      return { action: 'deny' };
    }
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isSafeHttpUrl(url)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('[Electron] Failed to load:', validatedURL, errorCode, errorDescription);
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Electron] Render process gone:', details);
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (isDev) {
    void mainWindow.loadURL(startUrl);
  } else {
    void mainWindow.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle('desktop:open-audio-files', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Open audio files',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Audio',
        extensions: ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'aiff', 'aif', 'webm'],
      },
    ],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return [];
  }

  return Promise.all(result.filePaths.map((filePath) => readAudioFile(filePath)));
});

ipcMain.handle('desktop:open-external', async (_event, url) => {
  if (!isSafeHttpUrl(url)) {
    return false;
  }
  await shell.openExternal(url);
  return true;
});

ipcMain.handle('desktop:get-api-base-url', async () => null);

ipcMain.handle('ollama-request', async (_event, url, body) => {
  try {
    const target = new URL(url);
    const allowedHost =
      (target.protocol === 'http:' || target.protocol === 'https:') &&
      (target.hostname === 'localhost' || target.hostname === '127.0.0.1');
    if (!allowedHost) {
      return { ok: false, error: 'Invalid Ollama URL' };
    }
    const response = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }, 10000);
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown Ollama error',
    };
  }
});

ipcMain.handle('ollama-ping', async () => {
  try {
    const response = await fetchWithTimeout('http://localhost:11434/api/tags', {
      method: 'GET',
    }, 1500);
    return { ok: response.ok };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown Ollama error',
    };
  }
});

app.whenReady().then(async () => {
  const contentSecurityPolicy = isDev ? DEV_CSP : PROD_CSP;
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const responseHeaders = Object.fromEntries(
      Object.entries(details.responseHeaders ?? {}).filter(([key]) => key.toLowerCase() !== 'content-security-policy'),
    );
    callback({
      responseHeaders: {
        ...responseHeaders,
        'Content-Security-Policy': [contentSecurityPolicy],
      },
    });
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
