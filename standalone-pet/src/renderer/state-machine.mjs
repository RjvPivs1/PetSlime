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
