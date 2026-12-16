import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createManoeuvreTimeline, MANOEUVRE_CONTACT, poseGrapples } from '../public/world-manoeuvres.mjs';
import { createCombatTimeline } from '../public/world-combat.mjs';
import { Mesh } from '../public/world-mesh.mjs';
import { actorMesh } from '../public/world-terrain.mjs';

function pair() {
  const entry = (id, x) => ({
    actor: { id, x, y: 4, kind: 'player', size: 'Medium', hp: 10, conditions: [] },
    visual: { x: x + .5, z: 4.5, yaw: 0, floor: 0, phase: 0, gait: 0 },
    position: {}, visible: true,
  });
  const source = entry('source', 4), target = entry('target', 5);
  return { source, target, displayed: new Map([[source.actor.id, source], [target.actor.id, target]]) };
}

const cue = (verb, outcome) => ({
  id: verb + outcome, startedAt: 1000, kind: 'manoeuvre', verb, outcome, mapId: 'arena',
  actorId: 'source', targetId: 'target', from: { x: 4, y: 4 }, to: { x: 5, y: 4 },
});

test('a shove cue braces until contact, and plays once for a recent visible event', () => {
  const { target, displayed } = pair();
  const timeline = createManoeuvreTimeline();
  const event = { ...cue('push', 'pushed'), destination: { x: 6, y: 4 }, moveId: 'move' };
  target.actor.x = 6;
  timeline.update([event], 'arena', 0, 1020);
  timeline.frame(displayed, 0, false);
  assert.equal(timeline.frame(displayed, 100, false).poses.get('target').label, 'Bracing');
  assert.equal(timeline.frame(displayed, MANOEUVRE_CONTACT, false).poses.get('target').label, 'Pushed');
  assert.equal(timeline.frame(displayed, 375, false).sparks[0].outcome, 'pushed');
  target.visible = false;
  assert.equal(timeline.frame(displayed, 400, false).active, false);
  target.visible = true;
  timeline.update([event], 'arena', 450, 1450);
  assert.equal(timeline.frame(displayed, 451, false).active, false);
  timeline.update([cue('push', 'blocked')], 'arena', 2600, 3600);
  target.actor.x = 5;
  assert.equal(timeline.frame(displayed, 2601, false).active, false);
});

test('a slow frame still displays the resolved result before retiring the animation', () => {
  const { displayed } = pair();
  const timeline = createManoeuvreTimeline();
  timeline.update([cue('push', 'blocked')], 'arena', 0, 1020);
  timeline.frame(displayed, 400, false);
  assert.equal(timeline.frame(displayed, 1400, false).poses.get('target').label, 'Push blocked');
  assert.equal(timeline.frame(displayed, 2000, false).active, false);
});

test('held pairs survive reconnect and clean up without a partner to reach toward', () => {
  const { source, target, displayed } = pair();
  const timeline = createManoeuvreTimeline();
  source.actor.weaponId = 'longsword';
  target.actor.conditions.push('grappled');
  target.actor.grapple = { sourceId: 'source' };
  timeline.update([cue('grapple', 'grappled')], 'arena', 0, 1000);
  poseGrapples(displayed, timeline.frame(displayed, 0, false), 0, false);
  const anticipate = poseGrapples(displayed, timeline.frame(displayed, 180, false), 180, false);
  assert.equal(anticipate.poses.get('source').clasp, undefined);
  poseGrapples(displayed, timeline.frame(displayed, MANOEUVRE_CONTACT, false), MANOEUVRE_CONTACT, false);
  const reach = poseGrapples(displayed, timeline.frame(displayed, 570, false), 570, false);
  assert.equal(reach.poses.get('source').clasp.side, -1);
  assert.equal(reach.poses.get('source').displaysWeapon, true);
  timeline.clear();
  source.position = {};
  target.position = {};
  target.visual.moving = true;
  const reconnect = poseGrapples(displayed, timeline.frame(displayed, 1150, true), 1150, true);
  assert.equal(reconnect.poses.get('source').label, 'Dragging');
  assert.equal(reconnect.poses.get('target').label, 'Being dragged');
  source.visible = false;
  const hidden = poseGrapples(displayed, timeline.frame(displayed, 1310, false), 1310, false);
  assert.equal(hidden.poses.get('target')?.yaw, undefined);
  const settled = poseGrapples(displayed, timeline.frame(displayed, 1700, false), 1700, false);
  assert.equal(settled.poses.size, 0);
});

test('knockdown settles to a grounded pose and standing restores the silhouette', () => {
  const { target, displayed } = pair();
  const timeline = createManoeuvreTimeline();
  target.actor.conditions.push('prone');
  timeline.update([cue('prone', 'prone')], 'arena', 0, 1000);
  poseGrapples(displayed, timeline.frame(displayed, 0, false), 0, false);
  assert.equal(poseGrapples(displayed, timeline.frame(displayed, 120, false), 120, false).poses.get('target').prone, 0);
  poseGrapples(displayed, timeline.frame(displayed, MANOEUVRE_CONTACT, false), MANOEUVRE_CONTACT, false);
  const down = poseGrapples(displayed, timeline.frame(displayed, 715, false), 715, false).poses.get('target');
  assert.equal(down.prone, 1);
  const lowered = actorMesh(new Mesh(), target.actor, target.visual, { manoeuvre: down });
  target.actor.conditions = [];
  const up = poseGrapples(displayed, timeline.frame(displayed, 1000, true), 1000, true).poses.get('target');
  const stood = actorMesh(new Mesh(), target.actor, target.visual, { manoeuvre: up });
  assert(lowered.height < stood.height * .65);
  assert.equal(up, undefined);
});

test('the unarmed strike extends a bare hand and distinguishes a hit from a dodge', () => {
  const base = { ...cue('strike', 'resolved'), kind: 'attack', style: 'unarmed', weaponId: 'unarmed-strike' };
  const reaction = hit => {
    const timeline = createCombatTimeline();
    timeline.update([{ ...base, hit }], 'arena', 0, false, 1000);
    timeline.frame(0, new Map());
    const contact = timeline.frame(300, new Map());
    const strike = contact.attacks.get('source');
    assert.equal(strike.clip, 'unarmed');
    assert(strike.stance[2] < -.50);
    return contact.reactions.get('target');
  };
  const hit = reaction(true), miss = reaction(false);
  assert(hit.offsetX > 0);
  assert.equal(miss.hit, false);
  assert(miss.offsetZ > 0);
});
