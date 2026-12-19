import assert from 'node:assert/strict';
import test from 'node:test';
import { newCampaign, perform, register, viewFor } from '../src/game.mjs';
import { createMap } from '../src/maps.mjs';
import { createTableVisuals, projectedVisualChanges } from '../public/table-visuals.mjs';

test('committed named cues are scene-scoped and Ready never projects the secret trigger', () => {
  const state = newCampaign();
  const dm = register(state, 'dm', 'Guide').session;
  const a = register(state, 'player', 'One').session;
  const b = register(state, 'player', 'Two').session;
  const act = (seat, type, fields = {}) => perform(state, seat, { type, ...fields });
  act(a, 'createCharacter', { classId: 'fighter', name: 'Ash' });
  act(b, 'createCharacter', { classId: 'fighter', name: 'Elm' });
  const map = createMap({ id: 'test-hall', name: 'Hall', width: 12, height: 12 });
  state.maps.push(map);
  const [ash, elm] = [a, b].map(seat => state.actors.find(actor => actor.id === seat.characterId));
  Object.assign(ash, { mapId: map.id, hp: 1, x: 4, y: 4 });
  Object.assign(elm, { mapId: map.id, x: 5, y: 4 });
  act(a, 'useClassFeature', { actorId: ash.id, featureId: 'second-wind', expectedRemaining: 2 });
  const healed = viewFor(state, b).visualEvents.find(event => event.cue === 'second-wind');
  assert.equal(healed.targetId, ash.id);
  assert.equal(viewFor(state, b, { now: healed.startedAt + 2500 }).visualEvents.length, 0);
  elm.mapId = state.mapId;
  assert.equal(viewFor(state, b).visualEvents.length, 0);
  elm.mapId = map.id;
  ash.hidden = true;
  assert.equal(viewFor(state, b).visualEvents.length, 0);
  ash.hidden = false;
  act(dm, 'startCombat', { mapId: map.id });
  const combat = state.encounters[map.id];
  if (combat.activeId !== ash.id) act(dm, 'endTurn', { mapId: map.id, actorId: combat.activeId });
  act(a, 'readyAction', { actorId: ash.id, kind: 'manual', trigger: 'Private door signal', description: 'Move closer' });
  const observer = viewFor(state, b);
  assert.equal(observer.actors.find(actor => actor.id === ash.id).readied, true);
  assert.ok(!JSON.stringify(observer).includes('Private door signal'));
  const ready = combat.readyActions[ash.id];
  act(a, 'resolveReady', { actorId: ash.id, readyId: ready.id, choice: 'use', confirmTrigger: true });
  assert.equal(viewFor(state, b).actors.find(actor => actor.id === ash.id).readied, undefined);
  assert.equal(viewFor(state, b).visualEvents.at(-1).cue, 'ready-release');
});

test('projected changes ignore newly visible state, duplicate snapshots and restores', () => {
  const mapId = 'room';
  const before = { revision: 4, actors: [{ id: 'a', mapId }], maps: [{ id: mapId, objects: [{ id: 'lock', locked: true }] }], log: [] };
  const after = { revision: 5, actors: [{ id: 'a', mapId, readied: true, conditions: ['blinded'] },
    { id: 'hidden-until-now', mapId, raging: true }], maps: [{ id: mapId, objects: [{ id: 'lock', locked: false }] }], log: [] };
  const cues = projectedVisualChanges(before, after, mapId);
  assert.deepEqual(cues.map(event => event.cue), ['ready-start', 'condition-start', 'unlock']);
  assert.deepEqual(projectedVisualChanges(after, after, mapId), []);
  assert.deepEqual(projectedVisualChanges(before, { ...after, visualReset: 'restore' }, mapId), []);
  const timeline = createTableVisuals();
  timeline.update(cues, 1000);
  timeline.update(cues, 1100);
  assert.equal(timeline.frame(1200).length, 3);
  assert.equal(timeline.frame(2300).length, 0);
});
