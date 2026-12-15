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
