import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CREATURE_MODELS, resolveCreatureVisual } from '../public/creature-appearance.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';
import { catalog } from '../src/rules.mjs';

function render(actor, pose = {}) {
  const mesh = new Mesh();
  const anchors = actorMesh(mesh, actor, { x: 0, z: 0, yaw: 0, phase: 0, gait: 0, floor: 0, ...pose }, {});
  assert(mesh.values.length > 300);
  assert(mesh.values.every(Number.isFinite), actor.name);
  assert(anchors.center.every(Number.isFinite), actor.name);
  return { anchors, vertices: mesh.values };
}

test('each playable species and selectable creature base has distinct geometry', () => {
  const species = catalog.ancestries.map(({ id }) => render({ kind: 'player', name: 'Tester', ancestryId: id }).vertices);
  assert.equal(new Set(species.map(vertices => JSON.stringify(vertices))).size, species.length);
  const choices = CREATURE_MODELS.filter(({ id }) => id !== 'auto');
  const models = choices.map(({ id }) => render({ kind: 'npc', name: 'Tester', creatureAppearance: { model: id } }).vertices);
  assert.equal(new Set(models.map(vertices => JSON.stringify(vertices))).size, models.length);
});

test('every SRD bestiary model resolves, and an airborne dragon changes its pose', () => {
  for (const template of catalog.monsters) {
    const actor = { name: template.name, kind: 'enemy', creatureVisual: resolveCreatureVisual(template, template) };
    render(actor);
  }
  const dragon = { kind: 'enemy', name: 'Young Red Dragon' };
  const grounded = render(dragon);
  const flyer = render(dragon, { floor: 3, groundFloor: 0, airborne: true, now: 100 });
  assert(flyer.anchors.center[1] > grounded.anchors.center[1] + 2.5);
  assert.notDeepEqual(flyer.vertices, render(dragon, { floor: 3, groundFloor: 0, airborne: true, now: 650 }).vertices);
});
