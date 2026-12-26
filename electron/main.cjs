// Desktop shell: runs the built game (dist/) in its own window with its own
// Chromium, served from an app:// origin so absolute asset paths and saves
// (localStorage) work exactly as they do on the dev server.
const { app, BrowserWindow, protocol, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const DIST = path.join(__dirname, '..', 'dist');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.hdr': 'application/octet-stream', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// Let the game use the laptop's full GPU and never be throttled.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force_high_performance_gpu'); // (the stronger of two chips: Windows hands out the weak one)
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
// Music on the title screen, before the first click.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// (without `stream`, <audio> and <video> refuse every file: "Format error")
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

async function serve(req) {
  const url = new URL(req.url);
  let p = decodeURIComponent(url.pathname);
  if (p === '/' || p === '') p = '/index.html';
  const file = path.normalize(path.join(DIST, p));
  if (!file.startsWith(DIST)) return new Response('forbidden', { status: 403 });
  try {
    const data = await fs.readFile(file);
    const headers = { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
    // Music asks for parts of a file, to loop it or take it up again where it stopped.
    const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('range') ?? '');
    if (!part || +part[1] >= data.length) return new Response(data, { headers });
    const from = +part[1], to = part[2] ? Math.min(+part[2], data.length - 1) : data.length - 1;
    return new Response(data.subarray(from, to + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${data.length}` } });
  } catch {
    return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    fullscreen: true,
    backgroundColor: '#0b0a09',
    title: 'Fantasy RPG',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      contextIsolation: true,
    },
  });
  win.removeMenu();
  // F11 or Alt+Enter toggles fullscreen; F12 opens dev tools.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    } else if (input.key === 'F12') win.webContents.toggleDevTools();
  });
  // Links (e.g. model credits) open in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  const url = new URL('app://game/');
  if (process.argv.includes('--architecture')) url.searchParams.set('architecture', '1');
  if (process.argv.includes('--journey')) {
    url.searchParams.set('journey', '1');
    const stop = process.argv.find(arg => /^--stop=\d+$/.test(arg));
    if (stop) url.searchParams.set('stop', stop.slice(7));
  }
  if (process.argv.includes('--safe-ground')) url.searchParams.set('ground', 'safe');
  win.loadURL(url.href);
}

ipcMain.on('quit', () => app.quit());
ipcMain.on('fullscreen', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) w.setFullScreen(!w.isFullScreen());
});

app.whenReady().then(() => {
  protocol.handle('app', serve);
  createWindow();
});
app.on('window-all-closed', () => app.quit());
