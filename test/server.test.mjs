import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { newCampaign, perform, register, tokenDigest } from '../src/game.mjs';

const dmCode = 'test-hollowwatch-dm';
const playerCode = 'test-hollowwatch-player';

async function startServer(saveFile, { fresh = false } = {}) {
  if (!fresh) {
    try {
      await writeFile(saveFile, JSON.stringify(newCampaign()), { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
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

// Legacy gameplay scenarios use already-approved players; approval itself is tested through raw requests below.
const testDmTokens = new Map();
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
    join: async (role, name, code, expected = [200, 201]) => {
      const result = await request('/api/join', { role, name, code }, expected);
      if (role === 'dm' && result.token) testDmTokens.set(base, result.token);
      if (role !== 'player' || result.status !== 'account-required') return result;
      let dmToken = testDmTokens.get(base);
      if (!dmToken) {
        dmToken = (await request('/api/join', { role: 'dm', name: 'Test account approver', code: dmCode })).token;
        testDmTokens.set(base, dmToken);
      }
      await api(base, dmToken).request('/api/admin/accounts', { type: 'createPlayerAccount', name });
      return request('/api/join', { role, name, code }, expected);
    },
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

test('first DM setup persists blank and starter campaigns without replacing an existing save', { timeout: 20000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-first-setup-'));
  const blankFile = join(directory, 'blank.json');
  let blank = await startServer(blankFile, { fresh: true });
  const starter = await startServer(join(directory, 'starter.json'), { fresh: true });
  t.after(async () => {
    await Promise.all([blank.stop(), starter.stop()]);
    await rm(directory, { recursive: true, force: true });
  });

  const first = await api(blank.base).join('dm', 'Guide', dmCode);
  assert.equal(first.view.setupPending, true);
  assert.deepEqual(first.view.maps, []);
  const director = api(blank.base, first.token);
  const playerSeat = await api(blank.base).join('player', 'Guest', playerCode);
  const player = api(blank.base, playerSeat.token);
  assert.equal(playerSeat.view.setupPending, undefined);
  await player.action('setupCampaign', { name: 'Unauthorized', includeStarter: true }, [403]);
  await player.action('createCharacter', { name: 'Waiting', classId: 'fighter' }, [409]);
  await director.action('createMap', { name: 'Too early', width: 12, height: 10 }, [409]);
  await director.action('setupCampaign', { name: ' ', includeStarter: false }, [400]);
  const configured = await director.action('setupCampaign', { name: 'Blank campaign', includeStarter: false });
  assert.equal(configured.setupPending, undefined);
  assert.equal(configured.campaignName, 'Blank campaign');
  assert.equal(configured.mapId, null);
  assert.deepEqual(configured.maps, []);
  assert.deepEqual(configured.actors, []);

  await blank.stop();
  blank = await startServer(blankFile, { fresh: true });
  const resumed = api(blank.base, first.token);
  assert.equal((await resumed.state()).campaignName, 'Blank campaign');
  await resumed.action('setupCampaign', { name: 'Replacement', includeStarter: true }, [409]);
  const withMap = await resumed.action('createMap', { name: 'First scene', width: 12, height: 10 });
  assert.equal(withMap.mapId, withMap.maps[0].id);
  assert.equal((await api(blank.base, playerSeat.token).state()).mapId, withMap.mapId);
  await api(blank.base, playerSeat.token).action('createCharacter', { name: 'Waiting', classId: 'fighter' });

  const starterSeat = await api(starter.base).join('dm', 'Guide', dmCode);
  const seeded = await api(starter.base, starterSeat.token).action('setupCampaign', { name: 'Our table', includeStarter: true });
  assert.equal(seeded.campaignName, 'Our table');
  assert.deepEqual(seeded.maps.map(map => map.name), ['Hollowwatch Crossing', 'The Lantern Vault']);
  assert.ok(seeded.actors.length);
  assert.equal(seeded.mapId, seeded.maps[0].id);
});

test('the DM publishes a map ping to the selected live seat without changing campaign state', { timeout: 10000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-ping-'));
  const saveFile = join(temp, 'campaign.json');
  const server = await startServer(saveFile);
  const streams = [];
  t.after(async () => {
    await Promise.all(streams.map(stream => stream.close()));
    await server.stop();
    await rm(temp, { recursive: true, force: true });
  });
  const guest = api(server.base);
  const [dmSeat, oneSeat, twoSeat] = await Promise.all([
    guest.join('dm', 'Ping DM', dmCode), guest.join('player', 'Ping one', playerCode), guest.join('player', 'Ping two', playerCode),
  ]);
  const dm = api(server.base, dmSeat.token);
  const one = api(server.base, oneSeat.token);
  const two = api(server.base, twoSeat.token);
  const first = await one.action('createCharacter', { name: 'Alder' });
  const second = await two.action('createCharacter', { name: 'Birch' });
  const before = await dm.action('setGamePause', { paused: true });
  const previousSave = await readFile(saveFile, 'utf8');
  streams.push(...await Promise.all([openEvents(server.base, oneSeat.token), openEvents(server.base, twoSeat.token)]));
  for (const stream of streams) assert.deepEqual((await stream.next()).mapPings, []);
  const point = { mapId: before.mapId, x: 2, y: 2, recipientIds: [first.characterId] };
  await one.action('pingMap', point, [403]);
  const sent = await dm.action('pingMap', point);
  const received = await streams[0].next();
  assert.equal(received.mapPings.length, 1);
  assert.equal(received.mapPings[0].id, sent.mapPings[0].id);
  assert.equal(received.revision, before.revision);
  assert.deepEqual((await two.state()).mapPings, []);
  assert.deepEqual((await one.state()).mapPings, received.mapPings);
  assert.equal(await readFile(saveFile, 'utf8'), previousSave);

  const broadcast = await dm.action('pingMap', { ...point, recipientIds: undefined, x: 3 });
  const otherReceived = await streams[1].next();
  assert.equal(otherReceived.characterId, second.characterId);
  assert.deepEqual(otherReceived.mapPings, [broadcast.mapPings.at(-1)], 'the excluded seat never received the first ping');
  assert.equal(await readFile(saveFile, 'utf8'), previousSave);
});

function assertFaces(group, sides, count = group?.faces?.length) {
  assert.equal(group?.sides, sides);
  assert.ok(group.faces.length > 0);
  assert.equal(group.faces.length, count);
  assert.ok(group.faces.every(face => Number.isInteger(face) && face >= 1 && face <= sides));
}

test('two player sessions finish all four tavern activities without a DM event stream', { timeout: 12000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-tavern-'));
  const saveFile = join(temp, 'tavern.json');
  const server = await startServer(saveFile);
  t.after(async () => {
    await server.stop();
    await rm(temp, { recursive: true, force: true });
  });
  const guest = api(server.base);
  const guides = await guest.join('dm', 'Tavern guide', dmCode);
  const dm = api(server.base, guides.token);
  const created = await dm.action('createMap', { name: 'Test tavern', width: 12, height: 12 });
  const mapId = created.maps.find(map => map.name === 'Test tavern').id;
  await dm.action('activateMap', { mapId });
  await dm.action('setSpawn', { mapId, x: 2, y: 2 });
  const first = await guest.join('player', 'First patron', playerCode);
  const second = await guest.join('player', 'Second patron', playerCode);
  const one = api(server.base, first.token), two = api(server.base, second.token);
  const {characterId:a} = await one.action('createCharacter', { name:'Alder' });
  const {characterId:b} = await two.action('createCharacter', { name:'Birch' });
  await dm.action('updateActor', { actorId:a, x:4, y:4 });
  await dm.action('updateActor', { actorId:b, x:4, y:6 });
  await dm.action('placeObject', { mapId, objectType:'table', x:5, y:5 });
  for (const [seat,y] of [[one,4],[two,6]]) {
    const furnished = await dm.action('placeObject', { mapId, objectType:'stool', x:5, y });
    const objectId = mapIn(furnished,mapId).objects.at(-1).id;
    await seat.action('interactObject', { objectId, action:'use' });
  }
  for (const actorId of [a,b]) await dm.action('giveItem', { actorId, itemId:'ale' });
  const recent=view=>view.tavernGames.at(-1);
  const command=(game,actorId,extra)=>({gameId:game.id,version:game.version,actorId,...extra});
  for (const type of ['dice','cards','arm-wrestling','drinking']) {
    const prompt=recent(await one.action('inviteTavern',{actorId:a,targetId:b,gameType:type}));
    assert.equal(recent(await two.state()).id,prompt.id);
    await one.action('answerTavern',command(prompt,b,{accept:true}),[403]);
    const accepted=recent(await two.action('answerTavern',command(prompt,b,{accept:true})));
    assert.equal(accepted.playerLed,true);
    if (type==='arm-wrestling'||type==='drinking') {
      assert.equal(accepted.status,'complete');
      assert.deepEqual(accepted.rounds[0].values,accepted.rounds[0].checks.map(check=>check.die+check.modifier));
      await two.action('answerTavern',command(prompt,b,{accept:true}),[409]);
      continue;
    }
    for (let round=1;round<=3;round++) {
      const current=recent(await one.state());
      const pick=type==='cards'?{cardId:current.hands[a][0].id}:undefined;
      await one.action('playTavern',command(current,a,pick));
      const pending=recent(await two.state());
      assert.equal(pending.rounds.length,round-1);
      assert.deepEqual(pending.playedIds,[a]);
      if (type==='cards') assert.deepEqual(Object.keys(pending.hands),[b]);
      const final=recent(await two.action('playTavern',command(pending,b,type==='cards'?{cardId:pending.hands[b][0].id}:undefined)));
      assert.equal(final.rounds.length,round);
      if (type==='cards') assert.equal(final.rounds.at(-1).cards.length,2);
      else assert.ok(final.rounds.at(-1).dice.every(roll=>roll.length===2));
    }
    assert.equal(recent(await one.state()).status,'complete');
  }
  const view=await one.state();
  assert.ok(actorIn(view,a).inventory.includes('ale'));
  assert.equal(actorIn(view,a).drunkUntil,undefined);
});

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

  await dm.action('updateActor', { actorId: hidden.id, x: 4, y: 2 });
  view = await dm.action('attack', { actorId: hidden.id, targetId: enemyId });
  const hiddenAttack = view.log.findLast(entry => entry.animation?.actorId === hidden.id);
  assert.equal(hiddenAttack.animation.kind, 'attack');
  assert.equal(hiddenAttack.animation.targetId, enemyId);
  assert.ok(!(await player.state()).log.some(entry => entry.id === hiddenAttack.id
    || entry.animation?.actorId === hidden.id));
  await dm.action('updateActor', { actorId: hidden.id, x: 7, y: 2 });
  await dm.action('updateActor', { actorId: enemyId, hp: 100 });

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
  const swing = attackRoll.animation;
  assert.equal(swing.kind, 'attack');
  assert.equal(swing.mapId, mapId);
  assert.equal(swing.actorId, playerId);
  assert.equal(swing.targetId, enemyId);
  assert.equal(swing.weaponId, 'longsword');
  assert.equal(swing.style, 'slash');
  assert.equal(swing.mode, 'melee');
  assert.equal(attackRoll.dice.attack.hit, swing.hit);
  assert.equal(attackRoll.dice.attack.checkTotal, attackRoll.dice.total);
  assert.equal(swing.damageType, 'slashing');
  assert.deepEqual(swing.from, { x: 2, y: 2 });
  assert.deepEqual(swing.to, { x: 3, y: 2 });
  assert.equal(swing.hit, attackRoll.dice.summary.includes('Hit') || swing.critical);
  assert.deepEqual((await guest.state()).log.find(entry => entry.id === attackRoll.id).animation, swing);
  await player.action('attack', { targetId: enemyId }, [400, 403, 409, 422]);
  view = await player.action('endTurn');
  assert.equal(view.combat.activeId, enemyId);
  view = await dm.action('step', { actorId: enemyId, dx: 1, dy: 0 });
  assert.equal(actorIn(view, enemyId).x, 3);
  const opportunity = (await player.state()).combat.reaction;
  assert.equal(opportunity.kind, 'opportunity');
  await player.action('resolveReaction', { reactionId: opportunity.id, choice: 'pass' });
  view = await dm.state();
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
  const missileEntry = view.log.findLast(entry => /magic missile/i.test(entry.text));
  const spellRoll = missileEntry.dice;
  assert.ok(spellRoll.groups.length > 0);
  for (const group of spellRoll.groups) assertFaces(group, 4);
  assert.equal(enemyHp - actorIn(await dm.state(), enemyId).hp, spellRoll.total);
  const missile = missileEntry.animation;
  assert.equal(missile.kind, 'spell');
  assert.equal(missile.mapId, mapId);
  assert.equal(missile.actorId, guestId);
  assert.equal(missile.targetId, enemyId);
  assert.equal(missile.spellId, 'magic-missile');
  assert.equal(missile.damageType, 'force');
  assert.deepEqual(missile.from, { x: 8, y: 2 });
  assert.deepEqual(missile.to, { x: 4, y: 2 });
  await dm.action('endCombat');

  view = await guest.action('cast', { targetId: enemyId, spellId: 'fire-bolt' });
  const fireBolt = view.log.findLast(entry => entry.animation?.spellId === 'fire-bolt').animation;
  assert.equal(fireBolt.kind, 'spell');
  assert.equal(fireBolt.damageType, 'fire');
  assert.equal(fireBolt.spellType, 'attack');
  assert.equal(typeof fireBolt.hit, 'boolean');
  assert.deepEqual(fireBolt.to, missile.to);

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
  assert.deepEqual(resumedPlayer.log.find(entry => entry.id === attackRoll.id).animation, swing);
  assert.deepEqual(resumedDm.log.find(entry => entry.id === hiddenAttack.id).animation, hiddenAttack.animation);
  assert.ok(!resumedPlayer.log.some(entry => entry.id === hiddenAttack.id));

  const changedScene = await api(server.base, dmSession.token).action('activateMap', { mapId: dmSession.view.mapId });
  assert.equal(actorIn(changedScene, playerId).lastMove, undefined);
});

test('player name sign-in restores a private roster and the last active character', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-accounts-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const first = await anon.join('player', '  Rowan  ', playerCode);
  assert.equal(first.view.characterId, null);
  const firstBrowser = api(server.base, first.token);
  const started = await firstBrowser.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  const hazel = started.characterId;
  const returned = await anon.join('player', 'rowan', playerCode);
  assert.equal(returned.view.name, 'Rowan');
  assert.equal(returned.view.characterId, hazel);
  await anon.join('player', 'Rowan', 'wrong-code', [401]);
  const otherBrowser = api(server.base, returned.token);

  await otherBrowser.action('createCharacter', { name: 'Ash', classId: 'wizard' });
  const withThree = await otherBrowser.action('createCharacter', { name: 'Elm', classId: 'cleric' });
  assert.deepEqual(withThree.characters.map(character => character.name).sort(), ['Ash', 'Elm', 'Hazel']);
  assert.equal(withThree.characterId, hazel);
  const elm = withThree.characters.find(character => character.name === 'Elm').id;
  assert.ok(!withThree.actors.some(actor => actor.id === elm));

  const guest = await anon.join('player', 'Guest account', playerCode);
  assert.deepEqual(guest.view.characters, []);
  await api(server.base, guest.token).action('selectCharacter', { characterId: elm }, [404]);
  const dm = api(server.base, (await anon.join('dm', 'Guide', dmCode)).token);
  await dm.action('updateActor', { actorId: hazel, hp: 5 });
  const guideView = await dm.state();
  const foe = guideView.actors.find(actor => actor.mapId === guideView.mapId && actor.kind === 'enemy');
  await dm.action('startCombat', { actorIds: [hazel, foe.id] });
  await otherBrowser.action('selectCharacter', { characterId: elm }, [409]);
  await dm.action('endCombat');
  await dm.action('setVisionPreview', { actorId: hazel });
  await otherBrowser.action('selectCharacter', { characterId: elm });
  assert.equal((await firstBrowser.state()).characterId, elm);
  assert.equal((await dm.state()).previewActorId, undefined);
  await firstBrowser.action('move', { actorId: hazel, x: 1, y: 1 }, [403]);
  assert.ok(!(await otherBrowser.state()).actors.some(actor => actor.id === hazel));

  await server.stop();
  server = await startServer(save);
  const afterRestart = await api(server.base).join('player', 'Rowan', playerCode);
  assert.equal(afterRestart.view.characterId, elm);
  assert.equal(afterRestart.view.characters.length, 3);
  const backToHazel = await api(server.base, afterRestart.token).action('selectCharacter', { characterId: hazel });
  assert.equal(backToHazel.characterId, hazel);
  assert.equal(actorIn(backToHazel, hazel).hp, 5);
});

test('players can delete only their own characters and active deletion clears the encounter', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-delete-character-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const guide = await anon.join('dm', 'Guide', dmCode);
  const dm = api(server.base, guide.token);
  const owner = api(server.base, (await anon.join('player', 'Rowan', playerCode)).token);
  const observer = api(server.base, (await anon.join('player', 'Rowan', playerCode)).token);
  const stranger = api(server.base, (await anon.join('player', 'Guest', playerCode)).token);
  const { characterId: activeId } = await owner.action('createCharacter', { name: 'Active', classId: 'fighter' });
  const roster = await owner.action('createCharacter', { name: 'Inactive', classId: 'fighter' });
  const inactiveId = roster.characters.find(character => character.name === 'Inactive').id;
  const kept = await owner.action('createCharacter', { name: 'Kept', classId: 'cleric' });
  const keptId = kept.characters.find(character => character.name === 'Kept').id;

  const remove = characterId => ({ characterId, confirm: true });
  await owner.action('deleteCharacter', { characterId: inactiveId }, [409]);
  await stranger.action('deleteCharacter', remove(inactiveId), [404]);
  await stranger.action('deleteCharacter', remove(activeId), [404]);
  await dm.action('deleteCharacter', remove(activeId), [403]);
  await owner.action('deleteCharacter', remove(inactiveId));
  await owner.action('deleteCharacter', remove(inactiveId), [404]);
  assert.equal((await observer.state()).characterId, activeId);
  assert.ok(!(await observer.state()).characters.some(character => character.id === inactiveId));

  const foe = guide.view.actors.find(actor => actor.mapId === guide.view.mapId && actor.kind === 'enemy');
  await dm.action('requestRoll', { actorIds: [activeId], kind: 'ability', ability: 'str' });
  await dm.action('startCombat', { actorIds: [activeId, foe.id] });
  await owner.action('deleteCharacter', remove(activeId));
  const after = await dm.state();
  assert.ok(!after.actors.some(actor => actor.id === activeId));
  assert.equal(after.combat, null);
  assert.equal(after.rollRequests.find(request => request.actorId === activeId).status, 'cancelled');
  const otherView = await observer.state();
  assert.equal(otherView.characterId, null);
  assert.deepEqual(otherView.characters.map(character => character.id), [keptId]);
  await owner.action('selectCharacter', { characterId: keptId });
  await dm.action('setCharacterPresence', { actorId: keptId, present: false });
  await observer.action('deleteCharacter', remove(keptId));
  assert.ok(!(await dm.state()).outOfPlay.some(character => character.id === keptId));

  await server.stop();
  server = await startServer(save);
  const resumed = await api(server.base).join('player', 'Rowan', playerCode);
  assert.equal(resumed.view.characterId, null);
  assert.deepEqual(resumed.view.characters, []);
});

test('the DM can take characters out of play and bring them back with their sheets', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-presence-'));
  const save = join(directory, 'campaign.json');
  const oldState = newCampaign();
  const legacy = register(oldState, 'player', 'An earlier account');
  perform(oldState, legacy.session, { type: 'createCharacter', name: 'Kestrel' });
  legacy.session.removed = true;
  delete oldState.sessions[tokenDigest(legacy.token)];
  delete oldState.outOfPlay;
  await writeFile(save, JSON.stringify(oldState));

  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const dmSeat = await anon.join('dm', 'Guide', dmCode);
  const dm = api(server.base, dmSeat.token);
  assert.ok(actorIn(dmSeat.view, legacy.session.characterId));
  const legacyParked = await dm.action('setCharacterPresence', { actorId: legacy.session.characterId, present: false });
  assert.equal(actorIn(legacyParked, legacy.session.characterId), undefined);
  assert.ok(legacyParked.outOfPlay.some(character => character.name === 'Kestrel'));
  await anon.join('player', legacy.session.name, playerCode, [403]);

  const joined = await anon.join('player', 'Rowan', playerCode);
  const player = api(server.base, joined.token);
  const active = await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  const id = active.characterId;
  const roster = await player.action('createCharacter', { name: 'Ash', classId: 'wizard' });
  const spare = roster.characters.find(character => character.name === 'Ash').id;
  await dm.action('updateActor', { actorId: id, hp: 4 });
  await player.action('setCharacterPresence', { actorId: id, present: false }, [403]);
  const watcher = api(server.base, (await anon.join('dm', 'Preview', dmCode)).token);
  await watcher.action('setVisionPreview', { actorId: id });
  const parked = await dm.action('setCharacterPresence', { actorId: id, present: false });
  assert.equal(actorIn(parked, id), undefined);
  assert.ok(parked.outOfPlay.some(character => character.id === id));
  assert.equal((await watcher.state()).previewActorId, undefined);
  const absent = await player.state();
  assert.equal(absent.characterId, id);
  assert.equal(absent.characterOutOfPlay, true);
  assert.ok(absent.characters.some(character => character.id === id));
  assert.equal(absent.outOfPlay, undefined);
  assert.equal(actorIn(absent, id), undefined);
  await player.action('move', { actorId: id, x: 1, y: 1 }, [409]);
  await player.action('selectCharacter', { characterId: spare }, [409]);

  await server.stop();
  server = await startServer(save);
  const guide = api(server.base, dmSeat.token);
  const resumedPlayer = api(server.base, joined.token);
  assert.equal((await resumedPlayer.state()).characterOutOfPlay, true);
  const mapId = parked.maps.find(map => map.id !== active.mapId).id;
  await guide.action('setCharacterPresence', { actorId: id, mapId, present: true });
  const returned = await resumedPlayer.state();
  assert.equal(returned.characterOutOfPlay, false);
  assert.equal(returned.mapId, mapId);
  assert.equal(actorIn(returned, id).hp, 4);
  assert.equal(actorIn(returned, id).classId, 'fighter');
});

test('only the DM can list and pre-create player accounts', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-account-admin-'));
  const server = await startServer(join(directory, 'campaign.json'));
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const path = '/api/admin/accounts';
  const anon = api(server.base);
  const dm = api(server.base, (await anon.join('dm', 'Guide', dmCode)).token);
  assert.deepEqual((await dm.request(path)).accounts, []);
  const joined = await anon.join('player', 'Rowan', playerCode);
  const player = api(server.base, joined.token);
  await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  await player.action('createCharacter', { name: 'Ash', classId: 'wizard' });

  await anon.request(path, undefined, [401]);
  await player.request(path, undefined, [403]);
  await player.request(path, { type: 'createPlayerAccount', name: 'Wrong seat' }, [403]);
  await player.action('createPlayerAccount', { name: 'Wrong seat' }, [403]);
  await dm.request(path, { type: 'setCampaignName', name: 'Wrong page' }, [400]);
  await dm.request(path, { type: 'createPlayerAccount', name: '   ' }, [400]);
  const add = await dm.request(path, { type: 'createPlayerAccount', name: '  Juniper  ' });
  assert.deepEqual(add.accounts.map(account => account.name), ['Juniper', 'Rowan']);
  assert.deepEqual(add.accounts[0].characters, []);
  assert.deepEqual(add.accounts[1].characters, [{ name: 'Hazel', active: true }, { name: 'Ash', active: false }]);
  await dm.request(path, { type: 'createPlayerAccount', name: 'juniper' }, [409]);

  const preCreated = await anon.join('player', 'JUNIPER', playerCode);
  assert.equal(preCreated.view.name, 'Juniper');
  assert.equal(preCreated.view.characterId, null);
  assert.equal((await dm.request(path)).accounts.length, 2);
});

test('removing an account revokes its browsers and keeps its saved character and journal for restoration', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-account-removal-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const path = '/api/admin/accounts';
  const anon = api(server.base);
  const dmSeat = await anon.join('dm', 'Guide', dmCode);
  const dm = api(server.base, dmSeat.token);
  const joined = await anon.join('player', 'Rowan', playerCode);
  const player = api(server.base, joined.token);
  const started = await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  await player.action('saveJournalEntry', { category: 'note', title: 'The sheltered trail' });
  const second = await anon.join('player', 'ROWAN', playerCode);
  const [account] = (await dm.request(path)).accounts;
  await player.request(path, { type: 'removePlayerAccount', accountId: account.id }, [403]);
  await player.action('removePlayerAccount', { accountId: account.id }, [403]);
  const events = await openEvents(server.base, second.token);
  t.after(() => events.close());
  await events.next();

  const removed = await dm.request(path, { type: 'removePlayerAccount', accountId: account.id });
  assert.equal(removed.accounts[0].removed, true);
  await assert.rejects(events.next(), /event stream closed/);
  await events.close();
  await player.request('/api/state', undefined, [401]);
  await api(server.base, second.token).request('/api/state', undefined, [401]);
  await anon.join('player', '  rowan  ', playerCode, [403]);
  await dm.request(path, { type: 'createPlayerAccount', name: 'Rowan' }, [409]);
  const dmView = await dm.state();
  assert.equal(actorIn(dmView, started.characterId), undefined);
  assert.ok(dmView.outOfPlay.some(character => character.id === started.characterId));
  assert.deepEqual(removed.accounts[0].characters, [{ name: 'Hazel', active: false, outOfPlay: true }]);

  await server.stop();
  server = await startServer(save);
  const afterRestart = api(server.base);
  const restoredDm = api(server.base, dmSeat.token);
  assert.equal((await restoredDm.request(path)).accounts[0].removed, true);
  await afterRestart.join('player', 'Rowan', playerCode, [403]);
  const restored = await restoredDm.request(path, { type: 'restorePlayerAccount', accountId: account.id });
  assert.equal(restored.accounts[0].removed, false);
  await api(server.base, joined.token).request('/api/state', undefined, [401]);
  const returning = await afterRestart.join('player', 'Rowan', playerCode);
  assert.equal(returning.view.characterId, started.characterId);
  assert.equal(returning.view.characterOutOfPlay, true);
  assert.equal(returning.view.journal.find(entry => entry.title === 'The sheltered trail').canEdit, true);
});

test('the DM can layer uploaded music and ambience in the intended scene', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-music-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const dmSeat = await anon.join('dm', 'Sound director', dmCode);
  const dm = api(server.base, dmSeat.token);
  const created = await dm.action('createMap', { name: 'Listening field', width: 18, height: 12 });
  const listeningMap = created.maps.find(map => map.name === 'Listening field');
  await dm.action('activateMap', { mapId: listeningMap.id });
  const playerSeat = await anon.join('player', 'Listener', playerCode);
  const player = api(server.base, playerSeat.token);
  const listener = await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  const mapId = listener.mapId;
  const { x, y } = actorIn(listener, listener.characterId);
  const guestSeat = await anon.join('player', 'Other listener', playerCode);
  const guest = api(server.base, guestSeat.token);
  await guest.action('createCharacter', { name: 'Oak', classId: 'fighter', ancestryId: 'human' });
  const otherMapId = dmSeat.view.maps.find(map => map.id !== mapId).id;
  const upload = (token, body) => fetch(`${server.base}/api/music?filename=Evening%20theme.wav`, {
    method: 'POST', body, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
  });

  const wav = Buffer.alloc(44 + 2048);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);

  const rejected = await upload(playerSeat.token, wav);
  assert.equal(rejected.status, 403);
  await rejected.json();
  const invalid = await upload(dmSeat.token, 'this is not a wave file');
  assert.equal(invalid.status, 415);
  await invalid.json();
  const uploaded = await upload(dmSeat.token, wav);
  assert.equal(uploaded.status, 201);
  const [music] = (await uploaded.json()).view.musicLibrary;
  assert.equal(music.name, 'Evening theme');
  assert.equal((await player.state()).musicLibrary, undefined);
  const media = `/api/music/${music.id}`;
  await player.request(media, undefined, [404]);
  await player.action('setSceneSound', { mapId, trackId: 'tavern', playing: true }, [403]);
  await player.action('setWeatherSound', { mapId, enabled: false }, [403]);

  await dm.action('setSceneSound', { mapId, trackId: 'tavern', playing: true });
  await dm.action('setSceneSound', { mapId, trackId: music.id, playing: true, volume: 40 });
  const scene = mapIn(await player.state(), mapId);
  assert.deepEqual(scene.soundscape.layers.map(layer => [layer.id, layer.kind]), [['tavern', 'ambience'], [music.id, 'music']]);
  assert.equal(scene.soundscape.weatherEnabled, true);
  const startedAt = scene.soundscape.layers[1].startedAt;
  assert.ok(Number.isFinite(startedAt));
  const adjusted = await dm.action('setSceneSound', { mapId, trackId: music.id, volume: 25 });
  assert.equal(mapIn(adjusted, mapId).soundscape.layers[1].volume, 25);
  assert.equal(mapIn(adjusted, mapId).soundscape.layers[1].startedAt, startedAt);
  const position = { x, y };
  await player.action('setSceneSound', { mapId, trackId: music.id, position }, [403]);
  await dm.action('setSceneSound', { mapId, trackId: music.id, position: { x: -1, y } }, [400]);
  await dm.action('setSceneSound', { mapId, trackId: music.id, position: { x, y: .5 } }, [400]);
  await dm.action('setSceneSound', { mapId, trackId: music.id, position });
  assert.deepEqual(mapIn(await player.state(), mapId).soundscape.layers[1].position, position);
  assert.equal(mapIn(await guest.state(), mapId).soundscape.layers[1].startedAt, startedAt);

  await dm.action('setSceneVision', { mapId, enabled: true, ambient: 'darkness' });
  assert.deepEqual(mapIn(await dm.state(), mapId).soundscape.layers[1].position, position);
  assert.deepEqual(mapIn(await guest.state(), mapId).soundscape.layers.map(layer => layer.id), ['tavern']);
  await guest.request(media, undefined, [404]);
  await dm.action('setSceneVision', { mapId, enabled: false });
  await dm.action('setSceneSound', { mapId, trackId: music.id, volume: 101 }, [400]);
  await dm.action('setSceneSound', { mapId, trackId: 'missing', playing: true }, [404]);
  await dm.action('setWeatherSound', { mapId, enabled: false });
  await dm.action('setSceneWeather', { mapId, weather: 'thunderstorm' });
  assert.equal(mapIn(await player.state(), mapId).soundscape.weatherEnabled, false);
  assert.equal(mapIn(await player.state(), mapId).weather.type, 'thunderstorm');

  const range = await fetch(`${server.base}${media}`, {
    headers: { Authorization: `Bearer ${playerSeat.token}`, Range: 'bytes=0-15' },
  });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), `bytes 0-15/${wav.length}`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), wav.subarray(0, 16));

  await dm.action('sendCharacters', { mapId: otherMapId, actorIds: [listener.characterId] });
  assert.deepEqual(mapIn(await player.state(), otherMapId).soundscape.layers, []);
  await player.request(media, undefined, [404]);
  await dm.action('sendCharacters', { mapId, actorIds: [listener.characterId] });
  await server.stop();
  server = await startServer(save);
  const resumedPlayer = api(server.base, playerSeat.token);
  const savedScene = mapIn(await resumedPlayer.state(), mapId);
  assert.equal(savedScene.soundscape.layers[1].startedAt, startedAt);
  assert.deepEqual(savedScene.soundscape.layers[1].position, position);
  assert.equal(savedScene.soundscape.weatherEnabled, false);
  const persisted = await fetch(`${server.base}${media}`, { headers: { Authorization: `Bearer ${playerSeat.token}` } });
  assert.equal(persisted.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(Buffer.from(await persisted.arrayBuffer()), wav);
  const resumedDm = api(server.base, dmSeat.token);
  await resumedDm.action('setSceneSound', { mapId, trackId: music.id, position: null });
  const sceneWide = mapIn(await resumedPlayer.state(), mapId).soundscape.layers[1];
  assert.equal(sceneWide.position, undefined);
  assert.equal(sceneWide.startedAt, startedAt);
  await resumedDm.action('setSceneSound', { mapId, trackId: music.id, playing: false });
  assert.deepEqual(mapIn(await resumedPlayer.state(), mapId).soundscape.layers.map(layer => layer.id), ['tavern']);
  await resumedPlayer.request(media, undefined, [404]);
});

test('object emitter updates reach live players and persist without exposing hidden attachments', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-emitters-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const dmSeat = await anon.join('dm', 'Sound director', dmCode);
  const playerSeat = await anon.join('player', 'Listener', playerCode);
  const dm = api(server.base, dmSeat.token);
  const player = api(server.base, playerSeat.token);
  const created = await dm.action('createMap', { name: 'Bell tower', width: 12, height: 12 });
  const mapId = created.maps.find(map => map.name === 'Bell tower').id;
  await dm.action('activateMap', { mapId });
  await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  const placed = await dm.action('placeObject', { mapId, objectType: 'arch', x: 1, y: 1 });
  const objectId = mapIn(placed, mapId).objects.at(-1).id;
  const saved = await dm.action('saveSoundEmitter', { mapId, soundId: 'bell', target: { objectId }, range: 45, volume: 72 });
  const { id: emitterId } = mapIn(saved, mapId).soundscape.emitters[0];
  const events = await openEvents(server.base, playerSeat.token);
  t.after(() => events.close());
  assert.deepEqual(mapIn(await events.next(), mapId).soundscape.emitters, []);
  await dm.action('setSoundEmitterPlaying', { mapId, emitterId, playing: true });
  const [playing] = mapIn(await events.next(), mapId).soundscape.emitters;
  assert.equal(playing.id, emitterId);
  assert.equal(playing.range, 45);
  assert.equal(playing.target, undefined);
  const media = await fetch(`${server.base}/audio/bell.mp3`, { headers: { Range: 'bytes=0-31' } });
  assert.equal(media.status, 206);
  assert.match(media.headers.get('content-type'), /^audio\/mpeg/);
  await media.arrayBuffer();
  await dm.action('updateObject', { mapId, objectId, hidden: true });
  assert.deepEqual(mapIn(await events.next(), mapId).soundscape.emitters, []);
  assert.deepEqual(mapIn(await player.state(), mapId).soundscape.emitters, []);
  await events.close();

  await server.stop();
  server = await startServer(save);
  const resumedDm = api(server.base, dmSeat.token);
  const resumedPlayer = api(server.base, playerSeat.token);
  const [hidden] = mapIn(await resumedDm.state(), mapId).soundscape.emitters;
  assert.equal(hidden.startedAt, playing.startedAt);
  assert.equal(hidden.propHidden, true);
  assert.deepEqual(mapIn(await resumedPlayer.state(), mapId).soundscape.emitters, []);
  await resumedDm.action('updateObject', { mapId, objectId, hidden: false });
  assert.deepEqual(mapIn(await resumedPlayer.state(), mapId).soundscape.emitters, [playing]);
});

test('legacy browser seats keep their characters and ownership when names collide', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-legacy-accounts-'));
  const save = join(directory, 'campaign.json');
  const state = newCampaign();
  const first = register(state, 'player', 'Explorer');
  const second = register(state, 'player', 'Duplicate placeholder');
  perform(state, first.session, { type: 'createCharacter', name: 'Tern' });
  perform(state, second.session, { type: 'createCharacter', name: 'Kestrel' });
  perform(state, second.session, { type: 'saveJournalEntry', category: 'note', title: 'The old road' });
  for (const { token, session } of [first, second]) {
    const { id, role, characterId } = session;
    state.sessions[tokenDigest(token)] = { id, role, characterId, name: 'Explorer' };
  }
  delete state.playerAccounts;
  await writeFile(save, JSON.stringify(state));
  const server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });

  const anon = api(server.base);
  const returning = await anon.join('player', 'EXPLORER', playerCode);
  assert.deepEqual(returning.view.characters.map(actor => actor.name), ['Tern']);
  const oldBrowser = await api(server.base, second.token).state();
  assert.equal(oldBrowser.name, 'Explorer (2)');
  assert.deepEqual(oldBrowser.characters.map(actor => actor.name), ['Kestrel']);
  const duplicate = await anon.join('player', oldBrowser.name, playerCode);
  assert.equal(duplicate.view.characterId, second.session.characterId);
  assert.equal(duplicate.view.journal.find(entry => entry.title === 'The old road').canEdit, true);
  assert.equal(returning.view.journal.find(entry => entry.title === 'The old road').canEdit, false);
  const dm = await anon.join('dm', 'Guide', dmCode);
  assert.equal(actorIn(dm.view, second.session.characterId).playerName, oldBrowser.name);
});

test('map objects support editing, discovery, looting, seats, doors, traps and linked scenes', { timeout: 15000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-objects-'));
  const server = await startServer(join(temp, 'campaign.json'));
  t.after(async () => {
    await server.stop();
    await rm(temp, { recursive: true, force: true });
  });
  const unauthenticated = api(server.base);
  const dmSeat = await unauthenticated.join('dm', 'Builder', dmCode);
  const playerSeat = await unauthenticated.join('player', 'Player', playerCode);
  const dm = api(server.base, dmSeat.token);
  const player = api(server.base, playerSeat.token);
  const guestSeat = await unauthenticated.join('player', 'Guest', playerCode);
  const guest = api(server.base, guestSeat.token);
  let view = await dm.action('createMap', { name: 'Object workshop', width: 14, height: 12 });
  const mapId = view.maps.find(map => map.name === 'Object workshop').id;
  view = await dm.action('createMap', { name: 'Furnished inn', width: 14, height: 12, theme: 'tavern' });
  const inn = view.maps.find(map => map.name === 'Furnished inn');
  assert.ok(inn.objects.some(object => object.type === 'chair'));
  assert.ok(inn.objects.some(object => object.type === 'chest'));
  assert.ok(inn.objects.some(object => object.type === 'candle'));
  const workshop = view => mapIn(view, mapId);
  const place = async (objectType, x, y) => {
    const next = await dm.action('placeObject', { mapId, objectType, x, y });
    return workshop(next).objects.at(-1);
  };
  const findProp = (view, objectId) => workshop(view).objects.find(object => object.id === objectId);
  const edit = (object, changes) => dm.action('updateObject', { mapId, objectId: object.id, ...changes });
  const use = (object, action, extra) => player.action('interactObject', { objectId: object.id, action, ...extra });

  await dm.action('setSpawn', { mapId, x: 2, y: 2 });
  const chest = await place('chest', 4, 2);
  await edit(chest, { name: 'Frozen coffer', items: ['potion-of-healing', 'rope'], coins: 17 });
  const chair = await place('chair', 4, 4);
  const door = await place('wood-door', 7, 4);
  const lever = await place('lever', 7, 5);
  await edit(lever, { linkId: door.id });
  const trap = await place('spike-trap', 6, 4);
  await edit(trap, { hidden: true, discoverable: true, dc: 40 });
  const sign = await place('signpost', 3, 1);
  await edit(sign, { text: 'The lamp points east.' });
  const hidden = await place('sack', 3, 3);
  await edit(hidden, { hidden: true, discoverable: true, dc: 1 });
  const portal = await place('portal', 9, 4);
  await edit(portal, { targetMapId: inn.id });

  await dm.action('placeObject', { mapId, objectType: 'crate', x: 4, y: 4 }, [409]);
  view = await dm.action('paintTiles', { mapId, tiles: [{ x: 4, y: 4 }, { x: 4, y: 5 }], tile: 'wall' });
  assert.equal(workshop(view).tiles[4][4], 'grass', 'terrain strokes protect placed objects');
  assert.equal(workshop(view).tiles[5][4], 'wall');
  view = await dm.action('placeObject', { mapId, copyId: chair.id, x: 5, y: 5, rotation: 1 });
  const duplicate = workshop(view).objects.at(-1);
  assert.notEqual(duplicate.id, chair.id);
  assert.equal(duplicate.rotation, 1);

  await dm.action('activateMap', { mapId });
  view = await player.action('createCharacter', { name: 'Delver', classId: 'fighter', ancestryId: 'human', backgroundId: 'soldier' });
  const id = view.characterId;
  assert.equal(findProp(view, chest.id).items, undefined, 'closed contents are private');
  assert.equal(findProp(view, sign.id).text, undefined, 'clues must be read in reach');
  assert.equal(findProp(view, trap.id), undefined, 'hidden props are absent from player snapshots');
  await player.action('placeObject', { mapId, objectType: 'table', x: 5, y: 2 }, [403]);
  await player.action('interactObject', { objectId: chest.id, action: 'use' }, [409]);
  view = await player.action('searchObjects');
  assert.ok(findProp(view, hidden.id), 'an easy concealed object nearby is discoverable');
  view = await use(sign, 'use');
  assert.match(view.log.at(-1).text, /The lamp points east/);
  assert.deepEqual(view.log.at(-1).reading, { title: sign.name, body: 'The lamp points east.' });
  assert.equal((await dm.state()).log.at(-1).reading, undefined);
  assert.ok(!(await guest.state()).log.some(entry => entry.reading || entry.text.includes('The lamp points east.')));
  view = await player.action('approachObject', { objectId: chest.id });
  const position = actorIn(view, id);
  assert.ok(Math.max(Math.abs(position.x - chest.x), Math.abs(position.y - chest.y)) <= 1);
  view = await use(chest, 'use');
  assert.deepEqual(findProp(view, chest.id).items, ['potion-of-healing', 'rope']);
  const before = actorIn(view, id).inventory.length;
  view = await use(chest, 'take-all');
  assert.equal(actorIn(view, id).gold, 17);
  assert.equal(actorIn(view, id).inventory.length, before + 2);
  assert.deepEqual(findProp(view, chest.id).items, []);
  await player.action('interactObject', { objectId: chest.id, action: 'take-all' }, [409]);

  await player.action('approachObject', { objectId: chair.id });
  view = await use(chair, 'use');
  assert.equal(actorIn(view, id).seatedAt, chair.id);
  await dm.action('deleteObject', { mapId, objectId: chair.id }, [409]);
  view = await player.action('standFromSeat');
  assert.equal(actorIn(view, id).seatedAt, undefined);
  await dm.action('updateActor', { actorId: id, x: 5, y: 4, hp: 48, maxHp: 48 });
  view = await player.action('step', { dx: 1, dy: 0 });
  assert.equal(findProp(view, trap.id).armed, false);
  assert.ok(view.log.some(entry => entry.text.includes('triggers Spike trap')));
  assert.ok(actorIn(view, id).hp < 48);
  await player.action('move', { x: 7, y: 4 }, [409]);
  view = await use(lever, 'use');
  assert.equal(findProp(view, door.id).open, true);
  view = await player.action('move', { x: 7, y: 4 });
  assert.equal(actorIn(view, id).x, 7);
  await player.action('interactObject', { objectId: door.id, action: 'use' }, [409]);

  await player.action('approachObject', { objectId: portal.id });
  view = await use(portal, 'use');
  assert.equal(view.mapId, inn.id);
  assert.equal(actorIn(view, id).mapId, inn.id);
  assert.equal(actorIn(view, id).gold, 17);
});

test('editable sheets and map lighting survive a restart and respect seat permissions', { timeout: 15000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-sheets-'));
  const save = join(temp, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(temp, { recursive: true, force: true });
  });
  const anon = api(server.base);
  const dmSeat = await anon.join('dm', 'Director', dmCode);
  const playerSeat = await anon.join('player', 'Player', playerCode);
  const guestSeat = await anon.join('player', 'Guest', playerCode);
  const dm = api(server.base, dmSeat.token);
  const player = api(server.base, playerSeat.token);
  const guest = api(server.base, guestSeat.token);
  const mapId = (await dm.state()).mapId;
  const square = { x: 3, y: 4 };
  await player.action('setSceneLighting', { mapId, lighting: 'night' }, [403]);
  await player.action('paintRoof', { mapId, tiles: [square], roof: 'cover' }, [403]);
  await dm.action('setSceneLighting', { mapId, lighting: 'dusk' });
  await dm.action('paintRoof', { mapId, tiles: [square], roof: 'cover' });
  const openSquare = { x: 3, y: 5 };
  await dm.action('paintRoof', { mapId, tiles: [openSquare], roof: 'open' });
  let view = await dm.action('paintRoof', { mapId, tiles: [openSquare], roof: 'auto' });
  assert.deepEqual(mapIn(view, mapId).roofOverrides, { '3,4': 'cover' });

  const sheet = {
    name: 'Nyra', buildSheet: true, ancestryId: 'elf', lineageId: 'elven-lineage-wood-elf', backgroundId: 'custom',
    classLevels: [{ classId: 'wizard', level: 3, subclassName: 'Evoker' }, { classId: 'warlock', level: 2 }],
    abilityMethod: 'standard', abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    abilityBonuses: { int: 2, cha: 1 }, skillIds: ['arcana'], expertiseIds: ['arcana'], saveIds: ['int', 'wis'],
    languages: ['Common', 'Draconic'], toolProficiencies: ['Alchemist’s Supplies'], trainingIds: ['simple-weapons'],
    knownSpellIds: ['detect-magic', 'fire-bolt', 'mage-hand'], spellIds: ['detect-magic', 'fire-bolt'],
    inventory: ['quarterstaff', 'spellbook', 'rope', 'rope'], weaponId: 'quarterstaff',
    currencies: { gp: 16, sp: 4 }, hp: 9, maxHp: 20,
    customItems: ['A copper astrolabe'], customSpells: ['Thread the Mist'],
    characterNotes: 'A private note.', resources: [{ name: 'Wand charges', current: 2, max: 3 }],
  };
  await player.action('createCharacter', { ...sheet, abilityMethod: 'point-buy', abilities: { ...sheet.abilities, str: 15 } }, [400]);
  view = await player.action('createCharacter', sheet);
  const id = view.characterId;
  const getPlayer = async () => actorIn(await player.state(), id);
  let nyra = actorIn(view, id);
  assert.equal(nyra.level, 5);
  assert.equal(nyra.speed, 35);
  assert.equal(nyra.abilities.int, 17);
  assert.equal(nyra.gold, 16);
  assert.deepEqual(nyra.pactMagic, { level: 1, max: 2, current: 2 });
  assert.deepEqual(nyra.maxSlots, { 1: 4, 2: 2 });
  assert.deepEqual(nyra.spellIds, ['detect-magic', 'fire-bolt']);
  assert.ok(nyra.knownSpellIds.includes('mage-hand'));
  assert.equal(nyra.inventory.filter(item => item === 'rope').length, 2);

  const visitorView = await guest.action('createCharacter', { name: 'Visitor', classId: 'warlock' });
  const visitorId = visitorView.characterId;
  assert.deepEqual(actorIn(visitorView, visitorId).maxSlots, {});
  assert.deepEqual(actorIn(visitorView, visitorId).pactMagic, { level: 1, max: 1, current: 1 });
  const visitorCast = await guest.action('cast', { spellId: 'detect-magic', slotLevel: 1 });
  assert.equal(actorIn(visitorCast, visitorId).pactMagic.current, 0);
  await guest.action('editCharacter', { actorId: id, sheet: { hp: 20 } }, [403]);
  assert.equal(actorIn(await guest.state(), id).characterNotes, undefined);
  await player.action('editCharacter', { sheet: { hp: 5, inventory: ['fake-item'] } }, [400]);
  assert.equal((await getPlayer()).hp, 9, 'a rejected edit leaves the character untouched');
  await dm.action('updateActor', { actorId: id, hp: 6 });
  view = await player.action('editCharacter', { sheet: {
    maxHp: 26, temporaryHp: 4, overrides: { ac: 18 }, exhaustion: 1,
    currencies: { gp: 22 }, slots: { 1: 1 }, pactCurrent: 1, featureOverrides: ['A custom feat'],
  } });
  nyra = actorIn(view, id);
  assert.equal(nyra.hp, 6, 'saving other fields preserves the latest hit points');
  assert.equal(nyra.maxHp, 26);
  assert.equal(nyra.ac, 18);
  assert.equal(nyra.speed, 30);
  assert.equal(nyra.currencies.sp, 4);
  assert.equal(nyra.gold, 22);
  assert.deepEqual(nyra.slots, { 1: 1, 2: 2 });
  assert.equal(nyra.pactMagic.current, 1);
  view = await player.action('check', { skill: 'arcana' });
  assert.equal(view.log.at(-1).dice.groups[0].modifier, 7, 'Expertise and exhaustion affect automated checks');
  await player.action('editCharacter', { sheet: { hp: 0, deathSaves: { successes: 2, failures: 1 }, featureOverrides: null } });
  nyra = await getPlayer();
  assert.equal(nyra.deathSaves.successes, 2);
  assert.equal(nyra.featureOverrides, undefined);
  await player.action('editCharacter', { sheet: { hp: 11 } });
  await server.stop();
  server = await startServer(save);
  const saved = await api(server.base, playerSeat.token).state();
  nyra = actorIn(saved, id);
  assert.equal(nyra.hp, 11);
  assert.equal(nyra.deathSaves, undefined);
  assert.equal(nyra.characterNotes, 'A private note.');
  assert.deepEqual(nyra.resources, sheet.resources);
  assert.equal(mapIn(saved, mapId).lighting, 'dusk');
  assert.deepEqual(mapIn(saved, mapId).roofOverrides, { '3,4': 'cover' });
});


test('secret dice and blind requests are filtered from HTTP and SSE until explicitly revealed', { timeout: 20000 }, async t => {
  const temp = await mkdtemp(join(tmpdir(), 'tablebound-secret-rolls-'));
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
  const dmSession = await anon.join('dm', 'Guide', dmCode);
  const playerSession = await anon.join('player', 'One', playerCode);
  const otherSession = await anon.join('player', 'Two', playerCode);
  let dm = api(server.base, dmSession.token);
  let player = api(server.base, playerSession.token);
  let other = api(server.base, otherSession.token);
  const created = await player.action('createCharacter', { name: 'Mira', classId: 'wizard' });
  await other.action('createCharacter', { name: 'Pip', classId: 'fighter' });
  events = await openEvents(server.base, playerSession.token);
  await events.next();
  const secret = (await dm.action('roll', { notation: '2d6+3', label: 'Sentry secret', secret: true })).log.at(-1);
  assert.equal(secret.secretRoll.revealed, false);
  assert(!(await events.next()).log.some(entry => entry.id === secret.id));
  assert(!(await player.state()).log.some(entry => entry.id === secret.id));
  const request = (await dm.action('requestRoll', { actorIds: [created.characterId], kind: 'dice', notation: '1d2+14', dc: 15,
    privateDc: true, secretResult: true })).rollRequests.at(-1);
  assert.equal((await events.next()).rollRequests.at(-1).status, 'pending');
  const resolved = await player.action('answerRollRequest', { requestId: request.id });
  assert.equal(resolved.rollRequests.at(-1).status, 'resolved');
  assert.equal(resolved.rollRequests.at(-1).result, undefined);
  const streamed = await events.next();
  assert.equal(streamed.rollRequests.at(-1).result, undefined);
  const privateEvent = (await dm.state()).log.at(-1);
  assert(!streamed.log.some(entry => entry.id === privateEvent.id));
  assert(!(await other.state()).log.some(entry => entry.id === privateEvent.id));
  await events.close();
  events = undefined;
  await server.stop();
  server = await startServer(saveFile);
  dm = api(server.base, dmSession.token);
  player = api(server.base, playerSession.token);
  other = api(server.base, otherSession.token);
  assert.equal((await player.state()).rollRequests.at(-1).result, undefined);
  assert(!(await player.state()).log.some(entry => entry.id === secret.id || entry.id === privateEvent.id));
  events = await openEvents(server.base, playerSession.token);
  await events.next();
  await dm.action('revealSecretRoll', { entryId: secret.id });
  const revealed = (await events.next()).log.at(-1);
  assert.deepEqual(revealed.dice, secret.dice);
  assert((await other.state()).log.some(entry => entry.id === revealed.id));
  await dm.action('revealRequestedRoll', { requestId: request.id });
  const last = await events.next();
  assert([15, 16].includes(last.rollRequests.at(-1).result.total));
  assert.equal(last.rollRequests.at(-1).result.passed, undefined);
  assert.equal(last.log.at(-1).dice.summary, undefined);
  assert(!(await other.state()).log.some(entry => entry.id === last.log.at(-1).id));
  await dm.action('revealRequestedRoll', { requestId: request.id }, [409]);
});


test('new names require explicit request and DM approval; removed accounts can be permanently deleted', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-account-approval-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => { await server.stop(); await rm(directory, { recursive: true, force: true }); });
  const path = '/api/admin/accounts';
  let anon = api(server.base);
  const dmToken = (await anon.join('dm', 'Guide', dmCode)).token;
  let dm = api(server.base, dmToken);
  const joinRaw = (name, requestAccount = false, code = playerCode, expected = [200]) =>
    anon.request('/api/join', { role: 'player', name, code, requestAccount }, expected);
  await joinRaw('Denied', true, 'wrong-code', [401]);
  assert.deepEqual(await joinRaw('  Alex  '), { status: 'account-required' });
  assert.deepEqual((await dm.request(path)).pendingRequests, []);
  assert.deepEqual(await joinRaw('Alex', true), { status: 'pending' });
  assert.deepEqual(await joinRaw(' ALEX ', true), { status: 'pending' });
  assert.deepEqual(await joinRaw('alex'), { status: 'pending' });
  const pending = (await dm.request(path)).pendingRequests;
  assert.equal(pending.length, 1);
  assert.equal(pending[0].name, 'Alex');
  assert.equal((await dm.state()).pendingAccountRequests, 1);
  assert.deepEqual((await dm.request(path)).accounts, []);
  await anon.request(path, { type: 'approvePlayerRequest', requestId: pending[0].id }, [401]);

  // Pending requests and existing DM access survive a restart.
  await server.stop(); server = await startServer(save);
  anon = api(server.base); dm = api(server.base, dmToken);
  assert.deepEqual((await dm.request(path)).pendingRequests, pending);
  assert.deepEqual(await joinRaw('Alex'), { status: 'pending' });
  const approved = await dm.request(path, { type: 'approvePlayerRequest', requestId: pending[0].id });
  assert.deepEqual(approved.pendingRequests, []);
  const [account] = approved.accounts;
  const session = await joinRaw('ALEX');
  assert.equal(session.view.name, 'Alex');
  assert.ok(session.token);
  assert.equal(session.view.pendingAccountRequests, undefined);
  const player = api(server.base, session.token);
  await player.request(path, { type: 'approvePlayerRequest', requestId: pending[0].id }, [403]);
  await player.action('deletePlayerAccount', { accountId: account.id, confirm: true }, [403]);
  await dm.request(path, { type: 'deletePlayerAccount', accountId: account.id, confirm: true }, [409]);
  const first = await player.action('createCharacter', { name: 'Hazel', classId: 'fighter' });
  const active = await player.action('createCharacter', { name: 'Ash', classId: 'wizard' });
  const journalTitle = 'Account deletion keeps this note';
  const journalBody = 'A historical entry written by the original Alex.';
  const { journal: [note] } = await player.action('saveJournalEntry', { title: journalTitle, body: journalBody, category: 'note' });
  const second = await joinRaw('alex');
  const removed = await dm.request(path, { type: 'removePlayerAccount', accountId: account.id });
  assert.equal(removed.accounts[0].removed, true);
  assert.deepEqual(removed.accounts[0].characters.map(character => character.name).sort(), ['Ash', 'Hazel']);
  await joinRaw('Alex', true, playerCode, [403]);
  await dm.request(path, { type: 'deletePlayerAccount', accountId: account.id }, [409]);
  assert.deepEqual(await dm.request(path), removed);
  assert.equal((await dm.state()).journal.find(entry => entry.id === note.id)?.body, journalBody);
  const deleted = await dm.request(path, { type: 'deletePlayerAccount', accountId: account.id, confirm: true });
  assert.deepEqual(deleted.accounts, []);
  const stateAfterDeletion = await dm.state();
  for (const actorId of [first.characterId, active.characterId]) {
    assert.ok(!stateAfterDeletion.outOfPlay.some(actor => actor.id === actorId));
    assert.equal(actorIn(stateAfterDeletion, actorId), undefined);
  }
  await api(server.base, second.token).request('/api/state', undefined, [401]);
  await player.request('/api/state', undefined, [401]);
  assert.deepEqual(await joinRaw('Alex'), { status: 'account-required' });
  await joinRaw('Alex', true);
  const request = (await dm.request(path)).pendingRequests[0];
  await dm.request(path, { type: 'rejectPlayerRequest', requestId: request.id });
  assert.deepEqual(await joinRaw('Alex'), { status: 'account-required' });
  await joinRaw('Alex', true);
  const fresh = (await dm.request(path)).pendingRequests[0];
  await dm.request(path, { type: 'approvePlayerRequest', requestId: fresh.id });
  const returning = await joinRaw('Alex');
  assert.equal(returning.view.characterId, null);
  assert.deepEqual(returning.view.characters, []);
  assert.notEqual((await dm.request(path)).accounts[0].id, account.id);
  const retained = returning.view.journal.find(entry => entry.id === note.id);
  assert.equal(retained?.title, journalTitle);
  assert.equal(retained.body, journalBody);
  assert.equal(retained.authorName, 'Alex');
  assert.equal(retained.canEdit, false);
});

test('DM code signs in independently in multiple browsers and sign-out revokes only its own session', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'tablebound-dm-sign-in-'));
  const save = join(directory, 'campaign.json');
  let server = await startServer(save);
  t.after(async () => {
    await server.stop();
    await rm(directory, { recursive: true, force: true });
  });
  const visitor = api(server.base);
  await visitor.request('/api/join', { role: 'dm', code: 'wrong-code' }, [401]);
  const first = await visitor.request('/api/join', { role: 'dm', code: dmCode });
  const second = await visitor.request('/api/join', { role: 'dm', code: dmCode });
  assert.equal(first.view.name, 'Dungeon Master');
  assert.equal(second.view.role, 'dm');
  assert.notEqual(first.token, second.token);

  const left = api(server.base, first.token);
  const right = api(server.base, second.token);
  await left.action('setCampaignName', { name: 'DM table' });
  assert.equal((await right.state()).campaignName, 'DM table');
  const events = await openEvents(server.base, first.token);
  t.after(() => events.close());
  await events.next();
  await visitor.request('/api/logout', {}, [401]);
  await left.request('/api/logout', {});
  await assert.rejects(events.next(), /event stream closed/);
  await left.request('/api/state', undefined, [401]);
  assert.equal((await right.state()).role, 'dm');

  await server.stop();
  server = await startServer(save);
  await api(server.base, first.token).request('/api/state', undefined, [401]);
  assert.equal((await api(server.base, second.token).state()).campaignName, 'DM table');
});
