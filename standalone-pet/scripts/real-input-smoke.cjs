const { app, BrowserWindow } = require('electron');
const { execFile } = require('node:child_process');
const path = require('node:path');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
require('../src/main.cjs');

app.whenReady().then(async () => {
  let win;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    win = BrowserWindow.getAllWindows()[0];
    if (win && await win.webContents.executeJavaScript('window.__pyroSlimeSmoke?.ready === true')) break;
    await sleep(60);
  }
  if (!win) throw new Error('No pet window');
  win.setPosition(400, 300);
  await sleep(200);
  const initial = win.getBounds();
  await win.webContents.executeJavaScript(`window.__realEvents = []; window.__realRows = [];
    const pet = document.querySelector('#pet');
    pet.addEventListener('pointermove', (event) => {
      window.__realEvents.push({ clientX: event.clientX, screenX: event.screenX, screenY: event.screenY });
      requestAnimationFrame(() => window.__realRows.push(getComputedStyle(pet).backgroundPositionY));
    });`);
  const script = path.join(__dirname, 'real-drag.ps1');
  await new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-X', String(initial.x + 90), '-Y', String(initial.y + 100), '-Distance', '400'], (error, stdout, stderr) => {
      if (error) reject(new Error(stderr || error.message));
      else resolve();
    });
  });
  await sleep(300);
  const final = win.getBounds();
  const events = await win.webContents.executeJavaScript('window.__realEvents');
  const rows = await win.webContents.executeJavaScript('window.__realRows');
  console.log(JSON.stringify({ initial, final, events, rows }));
  app.exit(0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
