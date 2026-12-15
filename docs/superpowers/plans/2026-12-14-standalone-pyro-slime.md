# Standalone Pyro Slime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a portable Windows Electron application that renders the existing pyro slime above other apps, supports drag movement, click bounce, and a double-click walk to the left edge and back.

**Architecture:** The Electron main process owns a transparent always-on-top window and a narrow IPC surface. The renderer owns animation playback and pointer interactions; pure manifest, state-machine, and walk-geometry modules remain testable with Node's built-in test runner. Existing pet artwork is copied unchanged into application resources.

**Tech Stack:** Node.js 24, npm 11, Electron, electron-builder, browser JavaScript modules, `node:test`.

## Global Constraints

- Target Windows x64 and produce one portable `.exe` without installation.
- Use the existing `pets/pyro-slime/spritesheet.png` and `pets/pyro-slime/pet.json` unchanged.
- Keep the window transparent, frameless, and always above other applications.
- Single left click plays `click_bounce`; a drag threshold of 6 CSS pixels prevents click-versus-drag ambiguity.
- Double left click walks to the current display's left edge and returns to the original position.
- Right click opens a native menu containing «Закрыть».
- Do not add Kimi integration, network calls, autostart, or a system tray.
- Do not initialize Git or create commits unless the owner explicitly requests them.

---

### Task 1: Project Scaffold And Manifest Validation

**Files:**
- Create: `standalone-pet/package.json`
- Create: `standalone-pet/assets/pet.json`
- Create: `standalone-pet/assets/spritesheet.png`
- Create: `standalone-pet/src/shared/manifest.mjs`
- Create: `standalone-pet/tests/manifest.test.mjs`

**Interfaces:**
- Consumes: the existing eight-column pet manifest and atlas.
- Produces: `validateManifest(value) -> manifest`, throwing `Error` with a readable reason for invalid input.

- [ ] **Step 1: Create the npm scaffold and copy the existing assets**

Write `standalone-pet/package.json`:

```json
{
  "name": "standalone-pyro-slime",
  "version": "1.0.0",
  "private": true,
  "description": "Autonomous desktop pyro slime",
  "main": "src/main.cjs",
  "scripts": {
    "start": "electron .",
    "test": "node --test tests/*.test.mjs",
    "test:smoke": "electron . --smoke",
    "dist": "electron-builder --win portable --x64"
  },
  "build": {
    "appId": "local.pyroslime.desktop",
    "productName": "Pyro Slime",
    "directories": { "output": "dist" },
    "files": ["src/**/*", "assets/**/*", "package.json"],
    "win": {
      "target": [{ "target": "portable", "arch": ["x64"] }],
      "artifactName": "PyroSlime-Portable.${ext}"
    }
  }
}
```

Run from the workspace root:

```bash
mkdir -p standalone-pet/assets standalone-pet/src/shared standalone-pet/tests
cp pets/pyro-slime/pet.json standalone-pet/assets/pet.json
cp pets/pyro-slime/spritesheet.png standalone-pet/assets/spritesheet.png
cd standalone-pet && npm install --save-dev electron electron-builder
```

Expected: both asset files exist and npm adds Electron plus electron-builder without dependency errors.

- [ ] **Step 2: Write the failing manifest tests**

Write `standalone-pet/tests/manifest.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateManifest } from '../src/shared/manifest.mjs';

const manifest = JSON.parse(readFileSync(new URL('../assets/pet.json', import.meta.url), 'utf8'));

test('accepts the existing pet manifest', () => {
  assert.equal(validateManifest(manifest), manifest);
});

test('requires every interaction used by the standalone app', () => {
  const invalid = structuredClone(manifest);
  delete invalid.states.click_bounce;
  assert.throws(() => validateManifest(invalid), /click_bounce/);
});

test('rejects an atlas with unexpected frame geometry', () => {
  const invalid = structuredClone(manifest);
  invalid.atlas.frameWidth = 128;
  assert.throws(() => validateManifest(invalid), /frameWidth/);
});
```

- [ ] **Step 3: Run the tests and verify the import fails**

Run: `cd standalone-pet && npm test`

Expected: FAIL with `Cannot find module ... src/shared/manifest.mjs`.

- [ ] **Step 4: Implement manifest validation**

Write `standalone-pet/src/shared/manifest.mjs`:

```js
const REQUIRED_STATES = [
  'idle',
  'running_left',
  'running_right',
  'idle_random_1',
  'idle_random_2',
  'click_bounce'
];

export function validateManifest(value) {
  if (!value || typeof value !== 'object') throw new Error('pet.json must contain an object');
  const atlas = value.atlas;
  if (!atlas || atlas.frameWidth !== 256) throw new Error('atlas.frameWidth must be 256');
  if (atlas.frameHeight !== 288) throw new Error('atlas.frameHeight must be 288');
  if (atlas.columns !== 8 || atlas.rows < 9) throw new Error('atlas must have 8 columns and at least 9 rows');
  for (const name of REQUIRED_STATES) {
    const state = value.states?.[name];
    if (!state) throw new Error(`missing required state: ${name}`);
    if (!Number.isInteger(state.row) || !Number.isInteger(state.frames) || state.frames < 1 || state.frames > 8) {
      throw new Error(`invalid frame layout for state: ${name}`);
    }
    if (!Number.isFinite(state.fps) || state.fps <= 0) throw new Error(`invalid fps for state: ${name}`);
  }
  if (value.spritesheet !== 'spritesheet.png') throw new Error('spritesheet must be spritesheet.png');
  return value;
}
```

- [ ] **Step 5: Run the tests**

Run: `cd standalone-pet && npm test`

Expected: three manifest tests PASS.

---

### Task 2: Animation State Machine

**Files:**
- Create: `standalone-pet/src/renderer/state-machine.mjs`
- Create: `standalone-pet/tests/state-machine.test.mjs`

**Interfaces:**
- Produces: `new PetStateMachine()` with `state`, `dragging`, `walking`, `startBounce()`, `startRandom(name)`, `startDrag(direction)`, `updateDrag(direction)`, `endDrag()`, `startWalk()`, `reverseWalk()`, `finishWalk()`, `cancelWalk()`, and `completeOneShot()`.

- [ ] **Step 1: Write the failing transition tests**

Write `standalone-pet/tests/state-machine.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { PetStateMachine } from '../src/renderer/state-machine.mjs';

test('single click bounce completes back to idle', () => {
  const machine = new PetStateMachine();
  assert.equal(machine.startBounce(), true);
  assert.equal(machine.state, 'click_bounce');
  machine.completeOneShot();
  assert.equal(machine.state, 'idle');
});

test('drag selects direction and cancels a walk', () => {
  const machine = new PetStateMachine();
  machine.startWalk();
  machine.startDrag('running_right');
  assert.equal(machine.walking, false);
  assert.equal(machine.dragging, true);
  assert.equal(machine.state, 'running_right');
  machine.updateDrag('running_left');
  assert.equal(machine.state, 'running_left');
  machine.endDrag();
  assert.equal(machine.state, 'idle');
});

test('walk reverses and returns to idle exactly once', () => {
  const machine = new PetStateMachine();
  assert.equal(machine.startWalk(), true);
  assert.equal(machine.startWalk(), false);
  assert.equal(machine.state, 'running_left');
  machine.reverseWalk();
  assert.equal(machine.state, 'running_right');
  machine.finishWalk();
  assert.equal(machine.walking, false);
  assert.equal(machine.state, 'idle');
});

test('random one-shots are accepted only from idle', () => {
  const machine = new PetStateMachine();
  assert.equal(machine.startRandom('idle_random_1'), true);
  assert.equal(machine.startRandom('idle_random_2'), false);
  machine.completeOneShot();
  assert.equal(machine.state, 'idle');
});
```

- [ ] **Step 2: Run the tests and verify the import fails**

Run: `cd standalone-pet && npm test`

Expected: FAIL because `state-machine.mjs` does not exist.

- [ ] **Step 3: Implement the state machine**

Write `standalone-pet/src/renderer/state-machine.mjs`:

```js
const RANDOM_STATES = new Set(['idle_random_1', 'idle_random_2']);

export class PetStateMachine {
  constructor() {
    this.state = 'idle';
    this.dragging = false;
    this.walking = false;
  }

  startBounce() {
    if (this.dragging || this.walking || this.state === 'click_bounce') return false;
    this.state = 'click_bounce';
    return true;
  }

  startRandom(name) {
    if (!RANDOM_STATES.has(name) || this.dragging || this.walking || this.state !== 'idle') return false;
    this.state = name;
    return true;
  }

  startDrag(direction) {
    this.walking = false;
    this.dragging = true;
    this.state = direction === 'running_right' ? 'running_right' : 'running_left';
  }

  updateDrag(direction) {
    if (!this.dragging) return;
    this.state = direction === 'running_right' ? 'running_right' : 'running_left';
  }

  endDrag() {
    this.dragging = false;
    if (!this.walking) this.state = 'idle';
  }

  startWalk() {
    if (this.walking || this.dragging) return false;
    this.walking = true;
    this.state = 'running_left';
    return true;
  }

  reverseWalk() {
    if (this.walking) this.state = 'running_right';
  }

  finishWalk() {
    this.walking = false;
    this.state = 'idle';
  }

  cancelWalk() {
    this.walking = false;
    if (!this.dragging) this.state = 'idle';
  }

  completeOneShot() {
    if (this.state === 'click_bounce' || RANDOM_STATES.has(this.state)) this.state = 'idle';
  }
}
```

- [ ] **Step 4: Run the tests**

Run: `cd standalone-pet && npm test`

Expected: all manifest and state-machine tests PASS.

---

### Task 3: Walk Geometry

**Files:**
- Create: `standalone-pet/src/renderer/walk.mjs`
- Create: `standalone-pet/tests/walk.test.mjs`

**Interfaces:**
- Produces: `clampPosition(position, size, workArea, margin = 12)`, `createWalkPlan(bounds, workArea, margin = 12)`, and `interpolatePosition(from, to, progress)`.

- [ ] **Step 1: Write the failing geometry tests**

Write `standalone-pet/tests/walk.test.mjs`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPosition, createWalkPlan, interpolatePosition } from '../src/renderer/walk.mjs';

const area = { x: 100, y: 50, width: 1600, height: 900 };

test('walk keeps y and visits the left work-area margin', () => {
  const plan = createWalkPlan({ x: 1400, y: 700, width: 180, height: 200 }, area, 20);
  assert.deepEqual(plan.left, { x: 120, y: 700 });
  assert.deepEqual(plan.origin, { x: 1400, y: 700 });
});

test('return origin is clamped to the visible work area', () => {
  const plan = createWalkPlan({ x: 1800, y: 980, width: 180, height: 200 }, area, 20);
  assert.deepEqual(plan.origin, { x: 1500, y: 730 });
});

test('interpolation is linear and clamped', () => {
  assert.deepEqual(interpolatePosition({ x: 100, y: 200 }, { x: 300, y: 200 }, 0.5), { x: 200, y: 200 });
  assert.deepEqual(interpolatePosition({ x: 100, y: 200 }, { x: 300, y: 200 }, 2), { x: 300, y: 200 });
});
```

- [ ] **Step 2: Run the tests and verify the import fails**

Run: `cd standalone-pet && npm test`

Expected: FAIL because `walk.mjs` does not exist.

- [ ] **Step 3: Implement walk geometry**

Write `standalone-pet/src/renderer/walk.mjs`:

```js
export function clampPosition(position, size, workArea, margin = 12) {
  const maxX = workArea.x + workArea.width - size.width - margin;
  const maxY = workArea.y + workArea.height - size.height - margin;
  return {
    x: Math.round(Math.min(maxX, Math.max(workArea.x + margin, position.x))),
    y: Math.round(Math.min(maxY, Math.max(workArea.y + margin, position.y)))
  };
}

export function createWalkPlan(bounds, workArea, margin = 12) {
  const origin = clampPosition(bounds, bounds, workArea, margin);
  return {
    origin,
    left: { x: Math.round(workArea.x + margin), y: origin.y }
  };
}

export function interpolatePosition(from, to, progress) {
  const amount = Math.min(1, Math.max(0, progress));
  return {
    x: Math.round(from.x + (to.x - from.x) * amount),
    y: Math.round(from.y + (to.y - from.y) * amount)
  };
}
```

- [ ] **Step 4: Run the tests**

Run: `cd standalone-pet && npm test`

Expected: all unit tests PASS.

---

### Task 4: Electron Window And Renderer Interactions

**Files:**
- Create: `standalone-pet/src/main.cjs`
- Create: `standalone-pet/src/preload.cjs`
- Create: `standalone-pet/src/renderer/index.html`
- Create: `standalone-pet/src/renderer/styles.css`
- Create: `standalone-pet/src/renderer/renderer.mjs`

**Interfaces:**
- Consumes: `validateManifest`, `PetStateMachine`, `clampPosition`, `createWalkPlan`, and `interpolatePosition`.
- Produces: `window.desktopPet.getManifest()`, `getWindowBounds()`, `getWorkArea()`, `setPosition(position)`, `showMenu()`, and `reportError(message)`.
- Smoke contract: `window.__pyroSlimeSmoke` contains `{ ready, alwaysOnTop, transparent, states }` after renderer initialization.

- [ ] **Step 1: Implement the main process**

Write `standalone-pet/src/main.cjs`:

```js
const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const WINDOW_SIZE = { width: 180, height: 200 };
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

async function createPetWindow() {
  await fs.access(path.join(__dirname, '..', 'assets', 'spritesheet.png'));
  petWindow = new BrowserWindow({
    ...WINDOW_SIZE,
    transparent: true,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  petWindow.setAlwaysOnTop(true, 'screen-saver');
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  const area = screen.getPrimaryDisplay().workArea;
  petWindow.setPosition(
    area.x + area.width - WINDOW_SIZE.width - 24,
    area.y + area.height - WINDOW_SIZE.height - 24
  );
  await petWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  if (process.argv.includes('--smoke')) {
    const rendererResult = await petWindow.webContents.executeJavaScript('window.__pyroSlimeSmoke');
    const result = {
      ...rendererResult,
      alwaysOnTop: petWindow.isAlwaysOnTop(),
      transparent: petWindow.isTransparent()
    };
    console.log(JSON.stringify(result));
    if (!result?.ready || !result?.alwaysOnTop || !result?.transparent) app.exit(1);
    app.quit();
  }
}

app.whenReady().then(createPetWindow).catch(async (error) => {
  await dialog.showMessageBox({ type: 'error', title: 'Пиро-слайм', message: error.message });
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
```

- [ ] **Step 2: Implement the preload bridge**

Write `standalone-pet/src/preload.cjs`:

```js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopPet', {
  getManifest: () => ipcRenderer.invoke('pet:manifest'),
  getWindowBounds: () => ipcRenderer.invoke('pet:bounds'),
  getWorkArea: () => ipcRenderer.invoke('pet:work-area'),
  setPosition: (position) => ipcRenderer.invoke('pet:position', position),
  showMenu: () => ipcRenderer.invoke('pet:menu'),
  reportError: (message) => ipcRenderer.invoke('pet:error', message)
});
```

- [ ] **Step 3: Implement the renderer document and styles**

Write `standalone-pet/src/renderer/index.html`:

```html
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' file:; script-src 'self'; style-src 'self'; img-src 'self' file: data:">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Пиро-слайм</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <div id="pet" role="img" aria-label="Пиро-слайм"></div>
  <script type="module" src="./renderer.mjs"></script>
</body>
</html>
```

Write `standalone-pet/src/renderer/styles.css`:

```css
* { box-sizing: border-box; }
html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: transparent; }
body { user-select: none; -webkit-user-select: none; }
#pet {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 256px;
  height: 288px;
  transform: translateX(-50%) scale(0.6);
  transform-origin: 50% 100%;
  background-image: url('../../assets/spritesheet.png');
  background-repeat: no-repeat;
  cursor: grab;
}
#pet.dragging { cursor: grabbing; }
```

- [ ] **Step 4: Implement animation, click, drag, and double-click behavior**

Write `standalone-pet/src/renderer/renderer.mjs`:

```js
import { validateManifest } from '../shared/manifest.mjs';
import { PetStateMachine } from './state-machine.mjs';
import { clampPosition, createWalkPlan, interpolatePosition } from './walk.mjs';

const pet = document.querySelector('#pet');
const machine = new PetStateMachine();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let manifest;
let frame = 0;
let renderedState = '';
let lastFrameAt = performance.now();
let clickTimer = 0;
let pointer = null;
let suppressClickUntil = 0;
let walkGeneration = 0;

function render(now) {
  const state = manifest.states[machine.state] || manifest.states.idle;
  if (renderedState !== machine.state) {
    renderedState = machine.state;
    frame = 0;
    lastFrameAt = now;
  }
  const interval = 1000 / state.fps;
  if (!reducedMotion.matches && now - lastFrameAt >= interval) {
    const steps = Math.max(1, Math.floor((now - lastFrameAt) / interval));
    if (!state.loop && frame >= state.frames - 1) {
      machine.completeOneShot();
    } else {
      frame = state.loop ? (frame + steps) % state.frames : Math.min(state.frames - 1, frame + steps);
      lastFrameAt += steps * interval;
    }
  }
  const visibleState = manifest.states[machine.state] || manifest.states.idle;
  const safeFrame = reducedMotion.matches ? 0 : frame % visibleState.frames;
  pet.style.backgroundPosition = `${-safeFrame * manifest.atlas.frameWidth}px ${-visibleState.row * manifest.atlas.frameHeight}px`;
  requestAnimationFrame(render);
}

function scheduleRandom() {
  setTimeout(() => {
    if (!reducedMotion.matches && machine.state === 'idle' && !machine.dragging && !machine.walking) {
      machine.startRandom(Math.random() < 0.5 ? 'idle_random_1' : 'idle_random_2');
    }
    scheduleRandom();
  }, 120000 + Math.random() * 180000);
}

async function moveBetween(from, to, generation) {
  const distance = Math.abs(to.x - from.x);
  const duration = Math.max(350, distance / 0.45);
  const started = performance.now();
  while (generation === walkGeneration && machine.walking) {
    const progress = Math.min(1, (performance.now() - started) / duration);
    await window.desktopPet.setPosition(interpolatePosition(from, to, progress));
    if (progress >= 1) return true;
    await new Promise(requestAnimationFrame);
  }
  return false;
}

async function startWalk() {
  if (reducedMotion.matches || machine.walking || machine.dragging) return;
  const [bounds, area] = await Promise.all([window.desktopPet.getWindowBounds(), window.desktopPet.getWorkArea()]);
  if (!machine.startWalk()) return;
  const generation = ++walkGeneration;
  const plan = createWalkPlan(bounds, area, 12);
  try {
    if (!await moveBetween(plan.origin, plan.left, generation)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (generation !== walkGeneration || !machine.walking) return;
    machine.reverseWalk();
    if (!await moveBetween(plan.left, plan.origin, generation)) return;
    machine.finishWalk();
  } catch {
    if (generation === walkGeneration) machine.cancelWalk();
  }
}

pet.addEventListener('click', () => {
  if (performance.now() < suppressClickUntil || reducedMotion.matches) return;
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => machine.startBounce(), 260);
});
pet.addEventListener('dblclick', () => {
  clearTimeout(clickTimer);
  clickTimer = 0;
  void startWalk();
});
pet.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  void window.desktopPet.showMenu();
});
pet.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, bounds: null, dragging: false };
  pet.setPointerCapture(event.pointerId);
});
pet.addEventListener('pointermove', async (event) => {
  if (!pointer || pointer.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (!pointer.dragging && Math.hypot(dx, dy) < 6) return;
  if (!pointer.dragging) {
    pointer.dragging = true;
    pointer.bounds = await window.desktopPet.getWindowBounds();
    clearTimeout(clickTimer);
    walkGeneration += 1;
    machine.startDrag(dx >= 0 ? 'running_right' : 'running_left');
    pet.classList.add('dragging');
  }
  machine.updateDrag(dx >= 0 ? 'running_right' : 'running_left');
  const area = await window.desktopPet.getWorkArea();
  await window.desktopPet.setPosition(clampPosition(
    { x: pointer.bounds.x + dx, y: pointer.bounds.y + dy },
    pointer.bounds,
    area,
    0
  ));
});

function endPointer(event) {
  if (!pointer || pointer.id !== event.pointerId) return;
  if (pointer.dragging) {
    machine.endDrag();
    suppressClickUntil = performance.now() + 300;
    pet.classList.remove('dragging');
  }
  pointer = null;
}
pet.addEventListener('pointerup', endPointer);
pet.addEventListener('pointercancel', endPointer);

async function initialize() {
  try {
    manifest = validateManifest(await window.desktopPet.getManifest());
    pet.style.backgroundSize = `${manifest.atlas.frameWidth * manifest.atlas.columns}px ${manifest.atlas.frameHeight * manifest.atlas.rows}px`;
    window.__pyroSlimeSmoke = {
      ready: true,
      alwaysOnTop: true,
      transparent: getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)',
      states: Object.keys(manifest.states)
    };
    scheduleRandom();
    requestAnimationFrame(render);
  } catch (error) {
    window.__pyroSlimeSmoke = { ready: false, alwaysOnTop: false, transparent: false, states: [] };
    await window.desktopPet.reportError(error.message);
  }
}
void initialize();
```

- [ ] **Step 5: Run unit tests and the Electron smoke test**

Run:

```bash
cd standalone-pet
npm test
npm run test:smoke
```

Expected: unit tests PASS; the smoke command prints JSON with `ready: true`, `alwaysOnTop: true`, `transparent: true`, and exits with code 0 without leaving Electron running.

---

### Task 5: Portable Build And Final Verification

**Files:**
- Create by build: `standalone-pet/dist/PyroSlime-Portable.exe`
- Create: `standalone-pet/README.md`

**Interfaces:**
- Consumes: the verified Electron source and assets.
- Produces: the owner-facing portable Windows executable and concise launch instructions.

- [ ] **Step 1: Write launch instructions**

Write `standalone-pet/README.md`:

```markdown
# Пиро-слайм для Windows

Запустите `dist/PyroSlime-Portable.exe`. Установка и Kimi Work не требуются.

- Одиночный левый клик: прыжок.
- Перетаскивание левой кнопкой: перемещение по экрану.
- Двойной левый клик: прогулка к левому краю текущего экрана и обратно.
- Правый клик: меню «Закрыть».

Окно остаётся поверх других приложений. Для повторного запуска снова откройте `.exe`.
```

- [ ] **Step 2: Build the portable executable**

Run: `cd standalone-pet && npm run dist`

Expected: electron-builder exits 0 and creates `dist/PyroSlime-Portable.exe`.

- [ ] **Step 3: Verify the artifact and run its smoke mode**

Run:

```bash
cd standalone-pet
test -s dist/PyroSlime-Portable.exe
./dist/PyroSlime-Portable.exe --smoke
```

Expected: the file is non-empty; smoke JSON reports `ready: true`, `alwaysOnTop: true`, and `transparent: true`; the process exits without leaving the pet or Electron running.

- [ ] **Step 4: Run the complete verification set**

Run:

```bash
cd standalone-pet
npm test
npm run test:smoke
```

Expected: all tests PASS, both smoke checks succeed, and the original `pets/pyro-slime` package remains unchanged.
