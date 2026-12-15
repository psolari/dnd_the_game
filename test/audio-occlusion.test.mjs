import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAudioOcclusion } from '../public/audio-occlusion.mjs';
import { spatialMix } from '../public/spatial-audio.mjs';
import { createMap } from '../src/maps.mjs';

const floor = () => createMap({ id: 'room', name: 'Listening room', width: 8, height: 8 });
const point = (x, z, y = .6, mapId = 'room') => ({ x, y, z, mapId, rightX: 1, rightZ: 0 });

test('walls interrupt only the sound paths they actually cross', () => {
  const map = floor();
  map.tiles[3][3] = 'wall';
  map.tiles[3][4] = 'wall';
  const occlusion = createAudioOcclusion(map);
  const left = point(1.5, 3.5), right = point(6.5, 3.5);
  assert.equal(occlusion(left, right), 2);
  assert.equal(occlusion(right, left), 2);
  assert.equal(occlusion(point(1.5, 2.5), point(6.5, 2.5)), 0);
  assert.equal(occlusion(point(1.5, 3.5, 2), point(6.5, 3.5, 2)), 0);
  assert.equal(occlusion(point(2.5, 3.5), point(3.5, 3.5)), 0, 'a source mounted on a wall can radiate into the scene');
});

test('a new door state changes the acoustic path without relocating the source', () => {
  const map = floor();
  map.objects = [{ id: 'door', type: 'wood-door', x: 3, y: 3, open: false }];
  const source = point(5.5, 3.5);
  const outside = point(1.5, 3.5), inside = point(4.5, 3.5);
  const closed = createAudioOcclusion(map);
  assert.ok(closed(outside, source) > 0);
  assert.equal(closed(inside, source), 0);
  const opened = createAudioOcclusion({ ...map, objects: [{ ...map.objects[0], open: true }] });
  assert.equal(opened(outside, source), 0);
  const hidden = createAudioOcclusion({ ...map, objects: [{ ...map.objects[0], hidden: true }] });
  assert.equal(hidden(outside, source), 0);
});

test('off-center movement and diagonal wall corners respect the continuous ray', () => {
  const map = floor();
  map.tiles[1][2] = 'wall';
  map.tiles[2][1] = 'wall';
  const source = point(2.5, 2.5);
  assert.ok(createAudioOcclusion(map)(point(1.5, 1.5), source) > 0);
  map.tiles[2][1] = 'grass';
  const occlusion = createAudioOcclusion(map);
  assert.equal(occlusion(point(1.5, 1.5), source), 0);
  assert.ok(occlusion(point(1.9, 1.5), source) > 0);
});

test('solid terrain, room ceilings and upper floors muffle vertical paths', () => {
  const map = floor();
  const low = point(3.5, 3.5), high = point(3.5, 3.5, 4);
  assert.equal(createAudioOcclusion(map)(low, high), 0);

  map.roofOverrides = { '3,3': 'cover' };
  assert.ok(createAudioOcclusion(map)(low, high) > 0);
  assert.ok(createAudioOcclusion(map)(high, low) > 0);
  assert.equal(createAudioOcclusion(map)(low, point(3.5, 3.5, 1)), 0);

  map.roofOverrides['3,3'] = 'open';
  map.storeyExterior = [{ level: 1, enclosed: false, cells: [[3, 3, 15]] }];
  assert.ok(createAudioOcclusion(map)(low, high) > 0);
  assert.equal(createAudioOcclusion(map)(point(2.5, 3.5), point(2.5, 3.5, 4)), 0);

  map.elevations = { '4,3': 2 };
  assert.ok(createAudioOcclusion(map)(low, point(5.5, 3.5)) > 0);
  map.tiles[3][4] = 'void';
  assert.equal(createAudioOcclusion(map)(low, point(5.5, 3.5)), 0);
});

test('positional audio stays isolated between separate map and storey scenes', () => {
  const lower = point(3.5, 3.5);
  const upper = point(3.5, 3.5, 3, 'upper');
  assert.equal(createAudioOcclusion(floor())(lower, upper), 0);
  assert.deepEqual(spatialMix(lower, upper), { gain: 0, pan: 0 });
  assert.deepEqual(spatialMix(lower, undefined), { gain: 1, pan: 0 });
});
