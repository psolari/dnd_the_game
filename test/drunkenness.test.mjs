import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRUNK_DURATION, drunkCameraSway } from '../public/drunkenness.mjs';
import { scrambleText } from '../public/drunk-text.mjs';
import { cameraMatrix, groundAt, project } from '../public/world-mesh.mjs';

test('drunk sway leans and changes focus before returning smoothly to neutral', () => {
  assert.deepEqual(drunkCameraSway(DRUNK_DURATION, 0), { yaw: 0, pitch: 0, roll: 0, zoom: 1 });
  const samples = Array.from({ length: 60 }, (_, index) => drunkCameraSway(DRUNK_DURATION, 100 * (index + 5)));
  assert(samples.some(sample => Math.abs(sample.roll) > .15));
  assert(samples.some(sample => sample.zoom > 1.05));
  const last = drunkCameraSway(DRUNK_DURATION, DRUNK_DURATION - 1);
  assert(Math.abs(last.roll) < .001 && Math.abs(last.zoom - 1) < .001);
  assert.equal(drunkCameraSway(DRUNK_DURATION, DRUNK_DURATION), null);
});

test('pointer projection still picks the correct tile when the camera is banked', () => {
  for (const perspective of [true, false]) {
    const camera = cameraMatrix([4, 8, 10], [3, 0, 3], 1.6, { perspective, roll: .20 });
    const { x, y } = project(camera, [3.5, 0, 4.5], 960, 600);
    assert.deepEqual(groundAt(camera, x, y, 960, 600), { x: 3, y: 4 });
  }
});

test('scrambled echoes rearrange letters while preserving punctuation and accented clusters', () => {
  assert.equal(scrambleText('Campaign journal · 15 HP!'), 'Cgiapman janruol · 15 HP!');
  assert.equal(scrambleText('Abe\u0301cd 🐉'), 'Ace\u0301bd 🐉');
});
