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
let dragFrame = 0;
let dragUpdateRunning = false;
let dragDirty = false;

function render(now) {
  const state = manifest.states[machine.state] || manifest.states.idle;
  if (renderedState !== machine.state) {
    renderedState = machine.state;
    frame = 0;
    lastFrameAt = now;
  }
  const interval = 1000 / state.fps;
  if (now - lastFrameAt >= interval) {
    const steps = Math.max(1, Math.floor((now - lastFrameAt) / interval));
    if (!state.loop && frame >= state.frames - 1) {
      machine.completeOneShot();
    } else {
      frame = state.loop ? (frame + steps) % state.frames : Math.min(state.frames - 1, frame + steps);
      lastFrameAt += steps * interval;
    }
  }
  const visibleState = manifest.states[machine.state] || manifest.states.idle;
  const safeFrame = frame % visibleState.frames;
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
  if (machine.walking || machine.dragging) return;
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

function queueDragUpdate() {
  dragDirty = true;
  if (dragUpdateRunning || dragFrame) return;
  dragFrame = requestAnimationFrame(() => {
    dragFrame = 0;
    void flushDragUpdate();
  });
}

async function flushDragUpdate() {
  if (dragUpdateRunning) return;
  const active = pointer;
  if (!active || (!active.dragging && !active.released)) {
    dragDirty = false;
    return;
  }
  dragUpdateRunning = true;
  try {
    do {
      dragDirty = false;
      if (pointer !== active) break;
      if (!active.bounds) active.bounds = await window.desktopPet.getWindowBounds();
      if (!active.area) active.area = await window.desktopPet.getWorkArea();
      if (pointer !== active) break;
      const dx = active.currentX - active.startX;
      const dy = active.currentY - active.startY;
      await window.desktopPet.setPosition(clampPosition(
        { x: active.bounds.x + dx, y: active.bounds.y + dy },
        active.bounds,
        active.area,
        0
      ));
      if (active.released && !dragDirty) {
        if (pointer === active) pointer = null;
        break;
      }
    } while (pointer === active && (active.dragging || dragDirty));
  } catch (error) {
    if (pointer === active) {
      pointer = null;
      machine.endDrag();
      pet.classList.remove('dragging');
    }
    await window.desktopPet.reportError(error.message);
  } finally {
    dragUpdateRunning = false;
    if (dragDirty && pointer?.dragging && !pointer.released) queueDragUpdate();
  }
}

pet.addEventListener('click', () => {
  if (performance.now() < suppressClickUntil) return;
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
  dragDirty = false;
  pointer = {
    id: event.pointerId,
    startX: event.screenX,
    startY: event.screenY,
    currentX: event.screenX,
    currentY: event.screenY,
    bounds: null,
    area: null,
    dragging: false
  };
  pet.setPointerCapture(event.pointerId);
});
pet.addEventListener('pointermove', (event) => {
  if (!pointer || pointer.id !== event.pointerId || pointer.released) return;
  const movementX = event.screenX - pointer.currentX;
  pointer.currentX = event.screenX;
  pointer.currentY = event.screenY;
  const dx = pointer.currentX - pointer.startX;
  const dy = pointer.currentY - pointer.startY;
  if (!pointer.dragging && Math.hypot(dx, dy) < 6) return;
  if (!pointer.dragging) {
    pointer.dragging = true;
    clearTimeout(clickTimer);
    walkGeneration += 1;
    machine.startDrag(dx >= 0 ? 'running_right' : 'running_left');
    pet.classList.add('dragging');
  } else if (movementX !== 0) {
    machine.updateDrag(movementX > 0 ? 'running_right' : 'running_left');
  }
  queueDragUpdate();
});

function endPointer(event) {
  if (!pointer || pointer.id !== event.pointerId || pointer.released) return;
  if (pointer.dragging) {
    pointer.released = true;
    machine.endDrag();
    suppressClickUntil = performance.now() + 300;
    pet.classList.remove('dragging');
    queueDragUpdate();
  } else {
    pointer = null;
    dragDirty = false;
  }
}
pet.addEventListener('pointerup', endPointer);
pet.addEventListener('pointercancel', endPointer);

async function initialize() {
  try {
    manifest = validateManifest(await window.desktopPet.getManifest());
    pet.style.backgroundSize = `${manifest.atlas.frameWidth * manifest.atlas.columns}px ${manifest.atlas.frameHeight * manifest.atlas.rows}px`;
    const sprite = new Image();
    sprite.src = '../../assets/spritesheet.png';
    await sprite.decode();
    window.__pyroSlimeSmoke = {
      ready: true,
      bodyTransparent: getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)',
      states: Object.keys(manifest.states)
    };
    scheduleRandom();
    requestAnimationFrame(render);
  } catch (error) {
    window.__pyroSlimeSmoke = { ready: false, bodyTransparent: false, states: [] };
    await window.desktopPet.reportError(error.message);
  }
}
void initialize();
