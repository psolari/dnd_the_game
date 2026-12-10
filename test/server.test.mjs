import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dmCode = 'test-hollowwatch-dm';
const playerCode = 'test-hollowwatch-player';

async function startServer(saveFile) {
  const entrypoint = fileURLToPath(new URL('../src/server.mjs', import.meta.url));
  const child = spawn(process.execPath, [entrypoint], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', DM_CODE: dmCode, PLAYER_CODE: playerCode, SAVE_FILE: saveFile },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = new Promise(resolve => child.once('close', resolve));
  const stop = async () => {
    child.kill('SIGTERM');
    const forceStop = setTimeout(() => child.kill('SIGKILL'), 1500);
    try {
      await closed;
    } finally {
      clearTimeout(forceStop);
    }
  };

  let stdout = '';
  let stderr = '';
  try {
    const base = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out waiting for Tablebound')), 5000);
      const done = (settle, value) => {
        clearTimeout(timeout);
        settle(value);
      };
      child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
      child.stdout.setEncoding('utf8').on('data', chunk => {
        stdout += chunk;
        const address = stdout.match(/Tablebound listening at (http:\/\/127\.0\.0\.1:\d+)/);
        if (address) done(resolve, address[1]);
      });
      child.once('error', error => done(reject, error));
      child.once('exit', code => done(reject, new Error(`Tablebound exited with status ${code}`)));
    });
    return { base, stop };
  } catch (error) {
    await stop();
    throw new Error(`${error.message}\n${stdout}${stderr}`, { cause: error });
  }
}

function api(base, token) {
  async function request(path, body, expected = [200]) {
    const method = body === undefined ? 'GET' : 'POST';
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const data = await response.json();
    assert.ok(expected.includes(response.status), `${method} ${path} returned ${response.status}: ${JSON.stringify(data)}`);
    if (response.status >= 400) assert.ok(data.error, 'Error responses should explain the rejection');
    return data;
  }

  return {
    request,
    action: (type, payload, expected) => request('/api/action', { type, ...payload }, expected),
    state: () => request('/api/state'),
    join: (role, name, code, expected = [200, 201]) => request('/api/join', { role, name, code }, expected),
  };
}

async function openEvents(base, token) {
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]);
  const response = await fetch(`${base}/api/events?token=${encodeURIComponent(token)}`, { signal });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream\b/);

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return {
    async next() {
      while (true) {
        const separator = /\r?\n\r?\n/.exec(buffer);
        if (separator) {
          const frame = buffer.slice(0, separator.index);
          buffer = buffer.slice(separator.index + separator[0].length);
          const lines = frame.split(/\r?\n/).filter(line => line.startsWith('data:'));
          if (lines.length) return JSON.parse(lines.map(line => line.slice(5).trimStart()).join('\n'));
        } else {
          const { done, value } = await reader.read();
          assert.ok(!done, 'The event stream closed before delivering a state');
          buffer += value;
        }
      }
    },
    async close() {
      controller.abort();
      await reader.cancel().catch(() => {});
    },
  };
}

const actorIn = (view, id) => view.actors.find(actor => actor.id === id);
const mapIn = (view, id) => view.maps.find(map => map.id === id);

function assertFaces(group, sides, count = group?.faces?.length) {
  assert.equal(group?.sides, sides);
  assert.ok(group.faces.length > 0);
  assert.equal(group.faces.length, count);
  assert.ok(group.faces.every(face => Number.isInteger(face) && face >= 1 && face <= sides));
}

test('players and the DM can prepare, explore, fight and resume a shared campaign', { timeout: 20000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-'));
  const saveFile = join(temp, 'campaign.json');
  let server;
  let events;
  t.after(async () => {
    await events?.close();
    await server?.stop();
    await rm(temp, { recursive: true, force: true });
  });

  server = await startServer(saveFile);
  const anon = api(server.base);
  assert.deepEqual(await anon.request('/health'), { status: 'ok' });
  await anon.request('/api/state', undefined, [401]);
  await anon.join('dm', 'Intruder', playerCode, [401, 403]);
  const catalog = await anon.request('/api/catalog');
  assert.ok(catalog.weapons.some(weapon => weapon.id === 'longsword'));
  const goblinId = 'goblin-warrior';
  assert.ok(catalog.monsters.some(monster => monster.id === goblinId));

  const dmSession = await anon.join('dm', 'The Guide', dmCode);
  const playerSession = await anon.join('player', 'First player', playerCode);
  const guestSession = await anon.join('player', 'Second player', playerCode);
  const dm = api(server.base, dmSession.token);
  const player = api(server.base, playerSession.token);
  const guest = api(server.base, guestSession.token);
  assert.equal(dmSession.view.role, 'dm');
  assert.equal(playerSession.view.role, 'player');
  assert.equal(playerSession.view.mode, 'free');
  await player.action('createMap', { name: 'Forbidden', width: 12, height: 12 }, [403]);

  let view = await dm.action('createMap', { name: 'The lantern yard', width: 12, height: 12 });
  const mapId = view.maps.find(map => map.name === 'The lantern yard').id;
  assert.equal(mapIn(await player.state(), mapId), undefined);

  for (const x of [1, 2, 3, 7, 8]) {
    await dm.action('setTile', { mapId, x, y: 2, tile: 'grass' });
  }
  await dm.action('setTile', { mapId, x: 1, y: 1, tile: 'wall' });
  await dm.action('setTile', { mapId, x: 1, y: 3, tile: 'wall' });
  await dm.action('setSpawn', { mapId, x: 1, y: 2 });
  await dm.action('spawnActor', { mapId, x: 7, y: 2, name: 'Hidden lookout', kind: 'enemy', monsterId: goblinId, hidden: true });
  view = await dm.action('spawnActor', { mapId, x: 3, y: 2, name: 'Practice guard', kind: 'enemy', monsterId: goblinId });
  const enemyId = view.actors.find(actor => actor.name === 'Practice guard').id;
  const hidden = view.actors.find(actor => actor.name === 'Hidden lookout');
  assert.ok(hidden.hidden);
  await dm.action('updateActor', { actorId: enemyId, hp: 100, maxHp: 100, notes: 'A private encounter note' });
  await dm.action('activateMap', { mapId });

  view = await player.action('createCharacter', { name: 'Rowan Test', classId: 'fighter', ancestryId: 'human', backgroundId: 'acolyte' });
  const playerId = view.characterId;
  const hero = actorIn(view, playerId);
  assert.equal(view.mapId, mapId);
  assert.deepEqual({ x: hero.x, y: hero.y }, { x: 1, y: 2 });
  assert.equal(hero.level, 1);
  assert.ok(hero.maxHp > 0);
  assert.equal(mapIn(view, mapId).tiles[1][1], 'wall');
  assert.ok(!view.actors.some(actor => actor.name === 'Hidden lookout'));
  assert.equal(actorIn(view, enemyId).notes, undefined);

  view = await player.action('move', { x: 1, y: 4 });
  const detour = actorIn(view, playerId).lastMove;
  assert.ok(detour?.id);
  assert.deepEqual(detour.from, { x: 1, y: 2 });
  assert.deepEqual(detour.path.at(-1), { x: 1, y: 4 });
  assert.ok(detour.path.length > 2, 'The wall forces a detour instead of a straight animation');
  let previous = detour.from;
  for (const point of detour.path) {
    assert.equal(Math.max(Math.abs(point.x - previous.x), Math.abs(point.y - previous.y)), 1);
    assert.equal(mapIn(view, mapId).tiles[point.y][point.x], 'grass');
    previous = point;
  }

  view = await player.action('move', { x: 2, y: 2 });
  assert.equal(actorIn(view, playerId).x, 2);
  assert.notEqual(actorIn(view, playerId).lastMove.id, detour.id);
  assert.deepEqual(actorIn(view, playerId).lastMove.from, { x: 1, y: 4 });
  view = await player.action('move', { x: 1, y: 2 });
  assert.equal(actorIn(view, playerId).x, 1);
  const returnTrail = actorIn(view, playerId).lastMove;
  assert.deepEqual(returnTrail.from, { x: 2, y: 2 });
  assert.deepEqual(returnTrail.path, [{ x: 1, y: 2 }]);
  if (!hero.inventory.includes('longsword')) {
    await dm.action('giveItem', { actorId: playerId, itemId: 'longsword' });
  }
  view = await player.action('equip', { itemId: 'longsword' });
  assert.equal(actorIn(view, playerId).weaponId, 'longsword');

  view = await guest.action('createCharacter', { name: 'Juno Test', classId: 'wizard', ancestryId: 'human', backgroundId: 'acolyte' });
  const guestId = view.characterId;
  assert.ok(!actorIn(view, playerId).inventory, 'Other players cannot read a private inventory');
  await dm.action('updateActor', { actorId: guestId, mapId, x: 8, y: 2 });
  await player.action('step', { actorId: guestId, dx: -1, dy: 0 }, [403]);
  view = await player.action('step', { dx: 0, dy: -1 });
  assert.equal(actorIn(view, playerId).y, 2, 'A movement key cannot carry a player through a wall');
  assert.deepEqual(actorIn(view, playerId).lastMove, returnTrail);
  await player.action('move', { x: 1, y: 1 }, [409]);

  events = await openEvents(server.base, playerSession.token);
  const snapshot = await events.next();
  assert.equal(snapshot.characterId, playerId);
  assert.ok(!snapshot.actors.some(actor => actor.hidden));
  const chat = await guest.action('chat', { text: 'Ready at the lantern yard' });
  const live = await events.next();
  assert.equal(live.revision, chat.revision);
  assert.ok(live.log.some(event => event.text.includes('Ready at the lantern yard')));

  const guestMove = await guest.action('step', { dx: 0, dy: 1 });
  const guestTrail = actorIn(guestMove, guestId).lastMove;
  assert.deepEqual(guestTrail.from, { x: 8, y: 2 });
  assert.deepEqual(guestTrail.path, [{ x: 8, y: 3 }]);
  const moved = await events.next();
  assert.equal(moved.revision, guestMove.revision);
  assert.deepEqual(actorIn(moved, guestId).lastMove, guestTrail);
  const relocated = await dm.action('updateActor', { actorId: guestId, x: 8, y: 2 });
  assert.equal(actorIn(relocated, guestId).lastMove, undefined);
  assert.equal(actorIn(await events.next(), guestId).lastMove, undefined);

  const rolled = await player.action('roll', { notation: '2d6+3', label: 'Travel tally' });
  const publicRoll = rolled.log.at(-1);
  assert.match(publicRoll.text, /Travel tally/);
  assert.match(publicRoll.dice.label, /Travel tally/);
  assert.equal(publicRoll.dice.groups.length, 1);
  const [travelDice] = publicRoll.dice.groups;
  assertFaces(travelDice, 6, 2);
  assert.equal(travelDice.modifier, 3);
  assert.equal(publicRoll.dice.total, travelDice.faces[0] + travelDice.faces[1] + 3);
  assert.deepEqual((await events.next()).log.at(-1), publicRoll);

  const checked = await player.action('check', { ability: 'str', advantage: 'advantage', dc: 10 });
  const checkRoll = checked.log.at(-1).dice;
  const [checkDie] = checkRoll.groups;
  assertFaces(checkDie, 20, 2);
  assert.equal(checkDie.faces[checkDie.kept], Math.max(...checkDie.faces));
  assert.equal(checkRoll.total, checkDie.faces[checkDie.kept] + (checkDie.modifier ?? 0));
  assert.equal((await events.next()).revision, checked.revision);

  const secret = await dm.action('roll', { notation: 'd20', label: 'Private sentry roll', secret: true });
  const secretRoll = secret.log.at(-1);
  assert.match(secretRoll.text, /Private sentry roll/);
  assertFaces(secretRoll.dice.groups[0], 20, 1);
  const afterSecret = await events.next();
  assert.equal(afterSecret.revision, secret.revision);
  assert.ok(!afterSecret.log.some(entry => entry.id === secretRoll.id));
  await events.close();
  events = undefined;

  view = await dm.action('startCombat', { actorIds: [playerId, enemyId, hidden.id] });
  const hiddenRoll = view.log.findLast(entry => entry.dice?.groups.some(group => group.label === hidden.name));
  assert.ok(hiddenRoll);
  assertFaces(hiddenRoll.dice.groups[0], 20, 1);
  const publicEncounter = await player.state();
  assert.ok(!publicEncounter.combat.order.some(turn => turn.id === hidden.id));
  assert.ok(!publicEncounter.log.some(entry => entry.id === hiddenRoll.id
    || entry.dice?.groups.some(group => group.label === hidden.name)));
  await dm.action('endCombat');

  view = await dm.action('startCombat', { actorIds: [playerId, enemyId] });
  assert.equal(view.mode, 'combat');
  assert.equal(view.combat.round, 1);
  assert.deepEqual(new Set(view.combat.order.map(turn => turn.id)), new Set([playerId, enemyId]));
  const initiativeRoll = view.log.findLast(entry => /initiative/i.test(entry.text) && entry.dice);
  assert.equal(initiativeRoll?.dice.groups.length, 2);
  for (const group of initiativeRoll.dice.groups) assertFaces(group, 20, 1);
  if (view.combat.activeId === enemyId) {
    await player.action('step', { dx: 1, dy: 0 }, [400, 403, 409, 422]);
    view = await dm.action('endTurn', { actorId: enemyId });
  }
  assert.equal(view.combat.activeId, playerId);
  assert.equal(view.combat.movement, hero.speed);
  await player.action('attack', { targetId: enemyId }, [400, 403, 409, 422]);
  view = await player.action('step', { dx: 1, dy: 0 });
  assert.equal(actorIn(view, playerId).x, 2);
  assert.equal(view.combat.movement, hero.speed - 5);
  assert.deepEqual(actorIn(view, playerId).lastMove.path, [{ x: 2, y: 2 }]);
  const previousAction = view.combat.action;
  const previousLog = new Set(view.log.map(event => event.id));
  view = await player.action('attack', { targetId: enemyId });
  assert.notEqual(view.combat.action, previousAction);
  const attackRoll = view.log.find(entry => !previousLog.has(entry.id) && entry.dice);
  assertFaces(attackRoll?.dice.groups[0], 20, 1);
  await player.action('attack', { targetId: enemyId }, [400, 403, 409, 422]);
  view = await player.action('endTurn');
  assert.equal(view.combat.activeId, enemyId);
  view = await dm.action('step', { actorId: enemyId, dx: 1, dy: 0 });
  assert.equal(actorIn(view, enemyId).x, 4);
  await dm.action('endCombat');

  view = await dm.action('startCombat', { actorIds: [guestId, enemyId] });
  if (view.combat.activeId === enemyId) {
    view = await dm.action('endTurn', { actorId: enemyId });
  }
  assert.equal(view.combat.activeId, guestId);
  const slots = actorIn(view, guestId).slots[1];
  const enemyHp = actorIn(view, enemyId).hp;
  view = await guest.action('cast', { targetId: enemyId, spellId: 'magic-missile', slotLevel: 1 });
  assert.equal(actorIn(view, guestId).slots[1], slots - 1);
  const spellRoll = view.log.findLast(entry => /magic missile/i.test(entry.text)).dice;
  assert.ok(spellRoll.groups.length > 0);
  for (const group of spellRoll.groups) assertFaces(group, 4);
  assert.equal(enemyHp - actorIn(await dm.state(), enemyId).hp, spellRoll.total);
  await dm.action('endCombat');

  view = await dm.action('startCombat', { actorIds: [playerId, guestId, enemyId] });
  await dm.action('updateActor', { actorId: playerId, hp: 0 });
  view = await dm.action('updateActor', { actorId: guestId, hp: 0 });
  const playerSeats = new Map([[playerId, player], [guestId, guest]]);
  for (let index = 0; index < playerSeats.size; index += 1) {
    if (view.combat.activeId === enemyId) view = await dm.action('endTurn', { actorId: enemyId });
    const seat = playerSeats.get(view.combat.activeId);
    const lastLog = new Set(view.log.map(event => event.id));
    view = await seat.action('deathSave');
    const deathRoll = view.log.find(event => !lastLog.has(event.id) && event.kind === 'dice');
    assertFaces(deathRoll?.dice?.groups[0], 20, 1);
    await seat.action('deathSave', undefined, [409]);
    view = await seat.action('endTurn');
  }
  await dm.action('endCombat');
  await dm.action('updateActor', { actorId: playerId, hp: hero.maxHp });

  await dm.action('awardXp', { actorId: playerId, amount: 300 });
  const beforeRestart = await player.state();
  assert.equal(beforeRestart.mode, 'free');
  assert.equal(actorIn(beforeRestart, playerId).level, 2);
  assert.equal(actorIn(beforeRestart, playerId).xp, 300);

  await server.stop();
  server = await startServer(saveFile);
  const resumedPlayer = await api(server.base, playerSession.token).state();
  const resumedDm = await api(server.base, dmSession.token).state();
  assert.equal(resumedPlayer.characterId, playerId);
  assert.equal(resumedPlayer.mode, 'free');
  assert.equal(resumedPlayer.mapId, mapId);
  assert.equal(mapIn(resumedPlayer, mapId).tiles[1][1], 'wall');
  assert.equal(actorIn(resumedPlayer, playerId).x, 2);
  assert.equal(actorIn(resumedPlayer, playerId).level, 2);
  assert.equal(actorIn(resumedPlayer, playerId).weaponId, 'longsword');
  assert.equal(actorIn(resumedDm, enemyId).notes, 'A private encounter note');
  assert.ok(!resumedPlayer.actors.some(actor => actor.name === 'Hidden lookout'));
  assert.deepEqual(resumedPlayer.log.find(entry => entry.id === publicRoll.id), publicRoll);
  assert.deepEqual(resumedDm.log.find(entry => entry.id === secretRoll.id), secretRoll);
  assert.ok(!resumedPlayer.log.some(entry => entry.id === secretRoll.id));

  const changedScene = await api(server.base, dmSession.token).action('activateMap', { mapId: dmSession.view.mapId });
  assert.equal(actorIn(changedScene, playerId).lastMove, undefined);
});
