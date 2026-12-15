const { app, BrowserWindow, screen } = require('electron');
const assert = require('node:assert/strict');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeout, label) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await check();
    if (value) return value;
    await sleep(60);
  }
  throw new Error(`Timed out: ${label}`);
}

function input(win, type, x, y, clickCount = 0) {
  win.webContents.sendInputEvent({
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseUp' ? 0 : 1,
    clickCount
  });
}

require('../src/main.cjs');

app.whenReady().then(async () => {
  const win = await waitFor(async () => {
    const candidate = BrowserWindow.getAllWindows()[0];
    if (!candidate) return null;
    const ready = await candidate.webContents.executeJavaScript('window.__pyroSlimeSmoke?.ready === true');
    return ready ? candidate : null;
  }, 15000, 'renderer initialization');

  const initial = win.getBounds();
  await win.webContents.executeJavaScript(`window.__pointerId = null;
    document.querySelector('#pet').addEventListener('pointerdown', (event) => {
      window.__pointerId = event.pointerId;
    });`);
  input(win, 'mouseDown', 90, 100, 1);
  await sleep(60);
  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new PointerEvent('pointerdown', {
    pointerId: window.__pointerId,
    clientX: 90,
    clientY: 100,
    screenX: ${initial.x + 90},
    screenY: ${initial.y + 100},
    button: 0,
    buttons: 1,
    bubbles: true
  }))`);
  for (let step = 1; step <= 6; step += 1) {
    const clientX = 90 - step * 10;
    const clientY = 100 - step * 3;
    await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new PointerEvent('pointermove', {
      pointerId: window.__pointerId,
      clientX: ${clientX},
      clientY: ${clientY},
      screenX: ${initial.x + clientX},
      screenY: ${initial.y + clientY},
      button: 0,
      buttons: 1,
      bubbles: true
    }))`);
    await sleep(35);
  }
  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new PointerEvent('pointermove', {
    pointerId: window.__pointerId,
    clientX: 40,
    clientY: 82,
    screenX: ${initial.x + 40},
    screenY: ${initial.y + 82},
    button: 0,
    buttons: 1,
    bubbles: true
  }))`);
  await sleep(100);
  const reverseRow = await win.webContents.executeJavaScript(
    "Number(getComputedStyle(document.querySelector('#pet')).backgroundPositionY.replace('px', '')) / -288"
  );
  assert.equal(reverseRow, 2, 'moving right after a leftward drag must show running_right');
  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new PointerEvent('pointermove', {
    pointerId: window.__pointerId,
    clientX: 30,
    clientY: 82,
    screenX: ${initial.x + 30},
    screenY: ${initial.y + 82},
    button: 0,
    buttons: 1,
    bubbles: true
  }))`);
  await sleep(400);
  input(win, 'mouseUp', 30, 82, 1);
  await sleep(150);
  const dragged = win.getBounds();
  assert.ok(Math.abs(dragged.x - (initial.x - 60)) <= 2, `drag x: ${dragged.x}, expected ${initial.x - 60}`);
  assert.ok(Math.abs(dragged.y - (initial.y - 18)) <= 2, `drag y: ${dragged.y}, expected ${initial.y - 18}`);

  const edgeStart = win.getBounds();
  const area = screen.getDisplayMatching(edgeStart).workArea;
  input(win, 'mouseDown', 90, 100, 1);
  await sleep(60);
  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new PointerEvent('pointerdown', {
    pointerId: window.__pointerId,
    clientX: 90,
    clientY: 100,
    screenX: ${edgeStart.x + 90},
    screenY: ${edgeStart.y + 100},
    button: 0,
    buttons: 1,
    bubbles: true
  }))`);
  await win.webContents.executeJavaScript(`const pet = document.querySelector('#pet');
    pet.dispatchEvent(new PointerEvent('pointermove', {
      pointerId: window.__pointerId,
      clientX: 500,
      clientY: 100,
      screenX: ${edgeStart.x + 5000},
      screenY: ${edgeStart.y + 100},
      button: 0,
      buttons: 1,
      bubbles: true
    }));
    pet.dispatchEvent(new PointerEvent('pointerup', {
      pointerId: window.__pointerId,
      clientX: 500,
      clientY: 100,
      screenX: ${edgeStart.x + 5000},
      screenY: ${edgeStart.y + 100},
      button: 0,
      buttons: 0,
      bubbles: true
    }));`);
  await sleep(500);
  const edgeDragged = win.getBounds();
  const expectedRight = area.x + area.width - edgeStart.width;
  assert.ok(Math.abs(edgeDragged.x - expectedRight) <= 2, `right edge: ${edgeDragged.x}, expected ${expectedRight}`);

  const returnOrigin = win.getBounds();
  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new MouseEvent('dblclick', {
    button: 0,
    clientX: 90,
    clientY: 100,
    bubbles: true
  }))`);
  await waitFor(() => win.getBounds().x <= area.x + 14, 12000, 'walk to left edge');
  await waitFor(() => Math.abs(win.getBounds().x - returnOrigin.x) <= 2, 12000, 'walk return');

  await win.webContents.executeJavaScript(`document.querySelector('#pet').dispatchEvent(new MouseEvent('click', {
    button: 0,
    clientX: 90,
    clientY: 100,
    bubbles: true
  }))`);
  await sleep(350);
  const bounceRow = await win.webContents.executeJavaScript(
    "Number(getComputedStyle(document.querySelector('#pet')).backgroundPositionY.replace('px', '')) / -288"
  );
  assert.equal(bounceRow, 8);
  await sleep(700);

  console.log(JSON.stringify({ drag: true, dragDirectionOnReversal: true, fastDragToRightEdge: true, doubleClickWalk: true, singleClickBounce: true }));
  app.exit(0);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});
