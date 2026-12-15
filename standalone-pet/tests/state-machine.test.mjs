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
