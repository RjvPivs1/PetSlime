const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const WINDOW_SIZE = { width: 180, height: 200 };
const WINDOW_OPTIONS = {
  ...WINDOW_SIZE,
  transparent: true,
  frame: false,
  resizable: false,
  maximizable: false,
  minimizable: false,
  skipTaskbar: true,
  hasShadow: false,
  alwaysOnTop: true,
  backgroundColor: '#00000000'
};
let petWindow = null;

function ownerWindow(event) {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) throw new Error('Pet window is unavailable');
  return win;
}

ipcMain.handle('pet:manifest', async () => {
  const file = path.join(__dirname, '..', 'assets', 'pet.json');
  return JSON.parse(await fs.readFile(file, 'utf8'));
});
ipcMain.handle('pet:bounds', (event) => ownerWindow(event).getBounds());
ipcMain.handle('pet:work-area', (event) => {
  const win = ownerWindow(event);
  return screen.getDisplayMatching(win.getBounds()).workArea;
});
ipcMain.handle('pet:position', (event, position) => {
  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y)) throw new Error('Invalid position');
  ownerWindow(event).setPosition(Math.round(position.x), Math.round(position.y), false);
});
ipcMain.handle('pet:menu', (event) => {
  const win = ownerWindow(event);
  Menu.buildFromTemplate([{ label: 'Закрыть', click: () => win.close() }]).popup({ window: win });
});
ipcMain.handle('pet:error', async (event, message) => {
  await dialog.showMessageBox(ownerWindow(event), { type: 'error', title: 'Пиро-слайм', message: String(message) });
  app.quit();
});

async function waitForSmokeResult(win, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await win.webContents.executeJavaScript('window.__pyroSlimeSmoke ?? null');
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Renderer smoke result timed out');
}

async function createPetWindow() {
  await fs.access(path.join(__dirname, '..', 'assets', 'spritesheet.png'));
  petWindow = new BrowserWindow({
    ...WINDOW_OPTIONS,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  petWindow.setAlwaysOnTop(true, 'screen-saver');
  if (process.platform !== 'win32') {
    petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }
  const area = screen.getPrimaryDisplay().workArea;
  petWindow.setPosition(
    area.x + area.width - WINDOW_SIZE.width - 24,
    area.y + area.height - WINDOW_SIZE.height - 24
  );
  await petWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (process.argv.includes('--smoke')) {
    const rendererResult = await waitForSmokeResult(petWindow);
    const image = await petWindow.webContents.capturePage();
    const bitmap = image.toBitmap();
    const transparentPixel = bitmap.length >= 4 && bitmap[3] === 0;
    const result = {
      ...rendererResult,
      alwaysOnTop: petWindow.isAlwaysOnTop(),
      transparent: WINDOW_OPTIONS.transparent && rendererResult.bodyTransparent === true && transparentPixel
    };
    console.log(JSON.stringify(result));
    app.exit(result.ready && result.alwaysOnTop && result.transparent ? 0 : 1);
  }
}

app.whenReady().then(createPetWindow).catch(async (error) => {
  if (process.argv.includes('--smoke')) {
    console.error(error);
    app.exit(1);
    return;
  }
  await dialog.showMessageBox({ type: 'error', title: 'Пиро-слайм', message: error.message });
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
