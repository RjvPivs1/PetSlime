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
