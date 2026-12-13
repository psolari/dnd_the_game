import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_MINIATURE, MINIATURE_OPTIONS, normalizeMiniature } from '../public/miniature.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';

function render(actor, pose = {}, flags = {}) {
  const mesh = new Mesh();
  const anchors = actorMesh(mesh, { kind: 'player', name: 'Adventurer', hp: 10, color: '#748c66', ...actor }, {
    x: 0, z: 0, floor: 0, yaw: 0, gait: 0, phase: 0, ...pose,
  }, flags);
  return { anchors, vertices: mesh.values };
}

function upperBodyWidth(vertices) {
  let width = 0;
  for (let index = 0; index < vertices.length; index += 10) {
    if (vertices[index + 1] >= .52) width = Math.max(width, Math.abs(vertices[index]));
  }
  return width;
}

test('miniature height, frame, build, clothes and facial features change the shared actor mesh', () => {
  const original = render({ armorId: 'unarmored' });
  const design = miniature => render({ armorId: 'unarmored', miniature });
  assert.deepEqual(design(DEFAULT_MINIATURE), original);
  assert.ok(design({ height: 96 }).anchors.height > original.anchors.height + .4);
  assert.ok(design({ height: 36 }).anchors.height < original.anchors.height - .4);
  assert.ok(upperBodyWidth(design({ frame: 'large' }).vertices) > upperBodyWidth(original.vertices));
  assert.ok(upperBodyWidth(design({ build: 'slender' }).vertices) < upperBodyWidth(original.vertices));

  for (const key of ['outfit', 'hairStyle', 'facialHair', 'headDetail']) {
    const variants = MINIATURE_OPTIONS[key].map(({ id }) => JSON.stringify(design({ [key]: id }).vertices));
    assert.equal(new Set(variants).size, variants.length, `Every ${key} option changes the model`);
  }
  for (const key of ['skinTone', 'hairColor', 'eyeColor']) {
    assert.notDeepEqual(design({ [key]: '#887ade' }).vertices, original.vertices);
  }
});

test('custom proportions retain the armor, shield and animated weapon anchors', () => {
  const actor = {
    armorId: 'plate-armor', shieldId: 'shield', weaponId: 'longsword',
    miniature: { height: 86, frame: 'large', build: 'athletic', outfit: 'mantle' },
  };
  const armored = render(actor);
  assert.notDeepEqual(armored.vertices, render({ ...actor, armorId: 'unarmored' }).vertices);
  assert.notDeepEqual(armored.vertices, render({ ...actor, shieldId: null }).vertices);
  assert.notDeepEqual(armored.vertices, render({ ...actor, miniature: { ...actor.miniature, showHelmet: false } }).vertices);
  const action = { event: { weaponId: 'longsword' }, strength: .8, yaw: .5, stance: [.36, .85, -.3, .65, -.6, .15, .12, .145] };
  const striking = render(actor, { moving: true, gait: .8, phase: 1.1 }, { action });
  assert.ok(striking.vertices.every(Number.isFinite));
  assert.notDeepEqual(striking.anchors.hand, armored.anchors.hand);
  assert.notDeepEqual(striking.anchors.tip, striking.anchors.hand);
});

test('miniature edits survive saved campaign data and follow player visibility', () => {
  const state = newCampaign();
  const owner = register(state, 'player', 'Miniature maker').session;
  const party = register(state, 'player', 'Party member').session;
  perform(state, owner, { type: 'createCharacter', name: 'Ash', buildSheet: true,
    miniature: { height: 63, build: 'stocky', outfit: 'robe', showHelmet: false }, appearance: 'A secret scar.' });
  perform(state, party, { type: 'createCharacter', name: 'Tern' });
  const id = owner.characterId;
  const inView = (campaign, seat) => viewFor(campaign, seat).actors.find(actor => actor.id === id);
  assert.equal(viewFor(state, party).actors.find(actor => actor.id === party.characterId).miniature, undefined);
  const first = inView(state, owner);
  assert.deepEqual(first.miniature, { ...DEFAULT_MINIATURE, height: 63, build: 'stocky', outfit: 'robe', showHelmet: false });
  const update = { hairStyle: 'swept', facialHair: 'mustache', headDetail: 'scar' };
  perform(state, owner, { type: 'editCharacter', sheet: { miniature: update } });
  const loaded = JSON.parse(JSON.stringify(state));
  const teammate = inView(loaded, party);
  const edited = inView(loaded, owner);
  assert.deepEqual(teammate.miniature, { ...first.miniature, ...update });
  assert.equal(edited.appearance, 'A secret scar.');
  assert.equal(teammate.appearance, undefined);
  assert.equal(edited.ac, first.ac);
  assert.equal(edited.speed, first.speed);
  assert.equal(edited.armorId, first.armorId);

  for (const miniature of [{ height: 97 }, { eyeColor: 'blue' }, { build: 'giant' }, { showHelmet: 'yes' }, { unknown: true }]) {
    assert.throws(() => perform(state, owner, { type: 'editCharacter', sheet: { miniature } }), /valid miniature appearance/i);
  }
});

test('editing a legacy miniature fills in the selected species and lineage defaults', () => {
  const state = newCampaign();
  const owner = register(state, 'player', 'Keeper of dragons').session;
  perform(state, owner, { type: 'createCharacter', name: 'Beryl', ancestryId: 'dragonborn' });
  const actor = () => viewFor(state, owner).actors.find(entry => entry.id === owner.characterId);
  assert.equal(actor().miniature, undefined);

  const lineageId = 'draconic-ancestor-blue';
  perform(state, owner, { type: 'editCharacter', sheet: { lineageId, miniature: { outfit: 'coat' } } });
  assert.deepEqual(actor().miniature, { ...DEFAULT_MINIATURE, height: 77, skinTone: '#536da8', outfit: 'coat' });
  assert.equal(actor().lineageId, lineageId);
  const stored = normalizeMiniature({ height: 71, skinTone: '#ce9787' }, actor());
  assert.equal(stored.height, 71);
  assert.equal(stored.skinTone, '#ce9787');
});
