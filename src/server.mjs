import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, statSync, unlinkSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canStreamSceneMusic, createMapPing, dryRunTrigger, expireCompanions, GameError, mapIdForSeat, migrateCreatureSizes, newCampaign, perform, previewAreaSpell, previewAttackCover, previewEnvironmentalAttack, previewMovement, previewMovementRange, previewSelectedSpell, register, requestPlayerAccess, tokenDigest, viewFor } from './game.mjs';
import { catalog, migratePactMagic } from './rules.mjs';
import { expireLights, nextLightExpiry } from './scene-objects.mjs';
import { browserSession, migratePlayerAccounts, playerAccountAdminView } from './player-accounts.mjs';
import { discardMusic, receiveMusic, streamMusic, streamSound, validMusicBytes } from './music-files.mjs';
import { musicTrack } from './soundscape.mjs';
import { portableState, validatePortableState } from './portable-campaign.mjs';
import { restorable } from './checkpoints.mjs';
import { TILE_TYPES } from './maps.mjs';
import { travelDistance } from '../public/travel-route.mjs';
import { previewGroupRelocation } from './game.mjs';

const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
const saveFile = resolve(process.env.SAVE_FILE ?? fileURLToPath(new URL('../data/campaign.json', import.meta.url)));
const musicDirectory = `${saveFile}.audio`;
const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be a whole number from 0 to 65535.');
}

const dmCode = process.env.DM_CODE || randomBytes(12).toString('base64url');
const playerCode = process.env.PLAYER_CODE || randomBytes(9).toString('base64url');
if (dmCode === playerCode) throw new Error('DM_CODE and PLAYER_CODE must be different.');
const codes = { dm: digest(dmCode), player: digest(playerCode) };

function digest(value) {
  return createHash('sha256').update(value).digest();
}

function load() {
  if (!existsSync(saveFile)) return newCampaign({ setupPending: true });
  const saved = JSON.parse(readFileSync(saveFile, 'utf8'));
  if (saved.version !== 1 || !Array.isArray(saved.maps) || !Array.isArray(saved.actors) || !saved.sessions) {
    throw new Error(`Unrecognized campaign save at ${saveFile}.`);
  }
  migratePlayerAccounts(saved);
  migrateCreatureSizes(saved);
  for (const actor of [...saved.actors, ...(saved.outOfPlay ?? [])]) migratePactMagic(actor);
  for (const account of Object.values(saved.playerAccounts)) {
    for (const actor of account.inactiveCharacters) migratePactMagic(actor);
  }
  return saved;
}

function persist(next) {
  mkdirSync(dirname(saveFile), { recursive: true, mode: 0o700 });
  const temporary = `${saveFile}.next`;
  writeFileSync(temporary, JSON.stringify(next), { mode: 0o600 });
  renameSync(temporary, saveFile);
}

let campaign = load();
let mapPings = [];
const streams = new Set();
const attempts = new Map();
const commands = new Map();
const movementQueries = new Map();
const catalogJson = JSON.stringify(catalog);
let lightTimer;

function sendJson(response, status, body) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(data),
  });
  response.end(data);
}

async function readJson(request, limit = 64 * 1024) {
  if (!request.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    throw new GameError('Send a JSON request.', 415);
  }
  if (Number(request.headers['content-length']) > limit) throw new GameError('Request is too large.', 413);
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new GameError('Request is too large.', 413);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new GameError('Request contains invalid JSON.');
  }
}

function sessionFor(token, state = campaign) {
  if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(token)) {
    throw new GameError('Sign in to continue.', 401);
  }
  const session = browserSession(state, tokenDigest(token));
  if (!session) throw new GameError('This browser session has expired. Sign in again.', 401);
  return session;
}

function bearer(request) {
  return request.headers.authorization?.match(/^Bearer ([a-zA-Z0-9_-]+)$/i)?.[1];
}

function requireAccountAdmin(session) {
  if (session.role !== 'dm') throw new GameError('Only the Dungeon Master can manage player accounts.', 403);
  if (session.previewActorId) throw new GameError('Exit player preview at the campaign table to manage accounts.', 409);
}

function requireMusicDirector(session) {
  if (session.role !== 'dm') throw new GameError('Only the Dungeon Master can upload music.', 403);
  if (session.previewActorId) throw new GameError('Exit player preview before uploading music.', 409);
}

function rateLimit(bucket, key, limit, windowMs) {
  const now = Date.now();
  const entry = bucket.get(key);
  if (!entry || entry.until <= now) {
    bucket.set(key, { count: 1, until: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > limit) throw new GameError('Too many requests. Try again in a few moments.', 429);
}

function clientView(session, now = Date.now()) {
  return viewFor(campaign, session, { now, mapPings });
}

function sendView(stream, now = Date.now()) {
  const session = browserSession(campaign, stream.key);
  if (!session || stream.response.writableLength > 1024 * 1024) {
    stream.response.end();
    return;
  }
  const view = clientView(session, now);
  const map = view.maps.find(map => map.id === view.mapId);
  stream.travelSlice = map?.travel?.projected ? travelSlice(map, map.travel.projectedAt) : undefined;
  stream.response.write(`data: ${JSON.stringify(view)}\n\n`);
}

function publish(next, clearPings = false) {
  next.revision += 1;
  persist(next);
  campaign = next;
  if (clearPings) mapPings = [];
  else mapPings = mapPings.filter(({ mapId, x, y, expiresAt }) => {
    const map = campaign.maps.find(entry => entry.id === mapId);
    return map && map.travel?.startedAt == null && x < map.width && y < map.height && expiresAt > Date.now();
  });
  scheduleLightExpiry();
  for (const stream of streams) sendView(stream);
}

function publishMapPing(session, data) {
  const now = Date.now();
  const ping = createMapPing(campaign, session, data, now);
  mapPings = [...mapPings.filter(entry => entry.expiresAt > now).slice(-7), ping];
  for (const stream of streams) {
    const seat = browserSession(campaign, stream.key);
    if ((seat?.role === 'dm' && !seat.previewActorId)
      || ping.audience.includes(seat?.previewActorId ?? seat?.characterId)) sendView(stream, now);
  }
}

function scheduleLightExpiry() {
  clearTimeout(lightTimer);
  const expiry = nextLightExpiry(campaign);
  if (!Number.isFinite(expiry)) return;
  lightTimer = setTimeout(() => {
    const next = structuredClone(campaign);
    if (expireLights(next)) publish(next);
    else scheduleLightExpiry();
  }, Math.max(1, Math.min(expiry - Date.now(), 2_147_483_647)));
  lightTimer.unref();
}

scheduleLightExpiry();

const fileTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
};
const entryPages = { '/': '/index.html', '/admin': '/admin.html', '/admin/': '/admin.html' };
const accountChanges = new Set(['createPlayerAccount', 'removePlayerAccount', 'restorePlayerAccount', 'approvePlayerRequest', 'rejectPlayerRequest', 'deletePlayerAccount']);

async function staticFile(pathname, request, response) {
  const route = entryPages[pathname] ?? decodeURIComponent(pathname);
  const file = resolve(publicDirectory, `.${route}`);
  const type = fileTypes[extname(file)];
  if (!file.startsWith(`${resolve(publicDirectory)}${sep}`) || !type) throw new GameError('Page not found.', 404);
  const info = await stat(file).catch((error) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw new GameError('Page not found.', 404);
    throw error;
  });
  if (!info.isFile()) throw new GameError('Page not found.', 404);
  if (type === 'audio/mpeg') return streamSound(request, response, file, info.size, type, 'public, max-age=3600');
  response.writeHead(200, {
    'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
  });
  response.end(request.method === 'HEAD' ? undefined : await readFile(file));
}

const stateLimit=8*1024*1024,audioLimit=32*1024*1024,archiveLimit=56*1024*1024;
let archiveBusy=false;
const archiveCheck=(ok,message,status=400)=>{if(!ok)throw new GameError(message,status);};
const audioPath=t=>join(musicDirectory,t.id+t.extension);
function ensureIdle(state){archiveCheck(restorable(state)&&!state.combat&&!Object.values(state.encounters??{}).some(Boolean),'End encounters, stop journeys and finish pending rolls/rest dice first.',409);}
function checkArchiveState(state){archiveCheck(state&&Buffer.byteLength(JSON.stringify(state),'utf8')<=stateLimit,'Campaign exceeds 8 MiB or is missing.',413);return validatePortableState(state,TILE_TYPES,archiveCheck);}
function exportCampaign(state){
  ensureIdle(state);const snapshot=checkArchiveState(portableState(state));let total=0;
  const assets=(snapshot.musicLibrary??[]).map(t=>{
    const file=audioPath(t);archiveCheck(existsSync(file),'Referenced music is missing.',409);
    const info=statSync(file);total+=info.size;archiveCheck(info.isFile()&&total<=audioLimit,'Portable music exceeds 32 MiB.',413);
    const bytes=readFileSync(file);archiveCheck(bytes.length===info.size&&validMusicBytes(t.extension,bytes),'Invalid audio file.',409);
    return {id:t.id,base64:bytes.toString('base64')};
  });return {format:'tablebound-portable',version:1,campaign:snapshot,assets};
}
function importCampaign(archive,session,token){
  archiveCheck(archive?.format==='tablebound-portable'&&archive.version===1&&Object.keys(archive).every(k=>['format','version','campaign','assets'].includes(k)),'Unsupported portable campaign format.');
  const next=checkArchiveState(archive.campaign);
  archiveCheck(Array.isArray(archive.assets)&&archive.assets.length===(next.musicLibrary??[]).length,'Asset list does not match the campaign.');
  const tracks=new Map((next.musicLibrary??[]).map(t=>[t.id,t])),assets=[],seen=new Set();let total=0;
  for(const asset of archive.assets){
    const track=tracks.get(asset?.id),encoded=asset?.base64;
    archiveCheck(track&&!seen.has(track.id)&&typeof encoded==='string'&&encoded.length<=Math.ceil(audioLimit/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(encoded),'Invalid asset.');
    seen.add(track.id);const bytes=Buffer.from(encoded,'base64');total+=bytes.length;
    archiveCheck(total<=audioLimit&&bytes.toString('base64')===encoded&&validMusicBytes(track.extension,bytes),'Invalid or oversized audio.');
    const file=audioPath(track);
    if(existsSync(file))archiveCheck(statSync(file).isFile()&&statSync(file).size===bytes.length&&readFileSync(file).equals(bytes),'Conflicting audio file; use a fresh campaign instead.',409);
    else assets.push({file,bytes});
  }
  next.sessions={[tokenDigest(token)]:{id:session.id,name:session.name,role:'dm',characterId:null}};
  next.visualReset = randomUUID();
  next.revision=campaign.revision;next.outOfPlay??=[];next.playerAccounts??={};next.encounters??={};next.log??=[];next.journal??=[];next.rollRequests??=[];
  try{
    migratePlayerAccounts(next);migrateCreatureSizes(next);
    for(const actor of [...next.actors,...next.outOfPlay,...Object.values(next.playerAccounts).flatMap(a=>a.inactiveCharacters)])migratePactMagic(actor);
    JSON.stringify(viewFor(next,next.sessions[tokenDigest(token)]));playerAccountAdminView(next);nextLightExpiry(next);
    for(const player of Object.values(next.playerAccounts))if(!player.removed)JSON.stringify(viewFor(next,player));
  }catch{throw new GameError('Campaign failed migration or projection validation. No live data replaced.');}
  const added=[];
  try{
    mkdirSync(dirname(saveFile),{recursive:true,mode:0o700});
    writeFileSync(saveFile+'.before-import-'+randomUUID()+'.json',JSON.stringify(campaign),{flag:'wx',mode:0o600});
    if(assets.length)mkdirSync(musicDirectory,{recursive:true,mode:0o700});
    for(const asset of assets){writeFileSync(asset.file,asset.bytes,{flag:'wx',mode:0o600});added.push(asset.file);}
    publish(next, true);
  }catch(error){if(campaign!==next)for(const file of added){try{unlinkSync(file);}catch{}}throw error;}
}
const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const url = new URL(request.url, 'http://localhost');
    const { pathname } = url;
    const accountsRoute = pathname === '/api/admin/accounts';
    if(pathname==='/api/admin/campaign'&&['GET','POST'].includes(request.method)){
      const token=bearer(request),seat=sessionFor(token);requireAccountAdmin(seat);
      rateLimit(commands,'portable:'+seat.id,4,60_000);archiveCheck(!archiveBusy,'Another transfer is running.',409);archiveBusy=true;
      try{
        if(request.method==='GET'){sendJson(response,200,exportCampaign(campaign));return;}
        const data=await readJson(request,archiveLimit),current=sessionFor(token);requireAccountAdmin(current);
        archiveCheck(data?.confirm===true&&data.expectedRevision===campaign.revision,'Confirm the current revision; reopen import if it changed.',409);
        ensureIdle(campaign);importCampaign(data.archive,current,token);
        sendJson(response,200,{view:clientView(sessionFor(token))});return;
      }finally{archiveBusy=false;}
    }
    if (request.method === 'GET' && pathname === '/health') {
      sendJson(response, 200, { status: 'ok' });
      return;
    }
    if (request.method === 'GET' && pathname === '/api/catalog') {
      sendJson(response, 200, catalogJson);
      return;
    }
    if (request.method === 'POST' && pathname === '/api/join') {
      rateLimit(attempts, request.socket.remoteAddress, 30, 60_000);
      const data = await readJson(request);
      const key = Object.hasOwn(codes, data?.role) ? codes[data.role] : null;
      if (!key || typeof data.code !== 'string' || !timingSafeEqual(digest(data.code), key)) {
        throw new GameError('The access code does not match that seat.', 401);
      }
      const next = structuredClone(campaign);
      if (data.role === 'player') {
        const access = requestPlayerAccess(next, data.name, data.requestAccount === true);
        if (access.status !== 'approved') {
          if (access.changed) publish(next);
          sendJson(response, 200, { status: access.status });
          return;
        }
      }
      const { token, session } = register(next, data.role, data.name);
      publish(next);
      sendJson(response, 200, { token, view: clientView(session) });
      return;
    }
    if (request.method === 'POST' && pathname === '/api/logout') {
      const token = bearer(request);
      sessionFor(token);
      const next = structuredClone(campaign);
      delete next.sessions[tokenDigest(token)];
      publish(next);
      sendJson(response, 200, { signedOut: true });
      return;
    }
    if (request.method === 'GET' && pathname === '/api/events') {
      const token = url.searchParams.get('token') ?? bearer(request);
      sessionFor(token);
      const key = tokenDigest(token);
      if (streams.size >= 128 || [...streams].filter((stream) => stream.key === key).length >= 6) {
        throw new GameError('Too many open game tabs.', 429);
      }
      response.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      });
      response.flushHeaders();
      const stream = { key, response };
      streams.add(stream);
      response.once('close', () => streams.delete(stream));
      response.write('retry: 1000\n\n');
      sendView(stream);
      return;
    }
    if (request.method === 'GET' && pathname === '/api/state') {
      sendJson(response, 200, clientView(sessionFor(bearer(request))));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/area-spell-preview') {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      const query = url.searchParams;
      const point = { x: Number(query.get('x') ?? NaN), y: Number(query.get('y') ?? NaN) };
      sendJson(response, 200, previewAreaSpell(campaign, session, { actorId: query.get('actorId'), spellId: query.get('spellId'),
        mapId: query.get('mapId') ?? undefined, ritualId: query.get('ritualId') ?? undefined, slotLevel: query.get('slotLevel'), webPlacement: query.get('webPlacement') ?? undefined,
        webHeight: query.has('webHeight') ? Number(query.get('webHeight')) : undefined,
        wall: query.has('wallForm') ? { form: query.get('wallForm'), direction: query.get('wallDirection'),
          side: query.get('wallSide'), length: Number(query.get('wallLength')) } : undefined, point }));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/spell-target-preview') {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      const query = url.searchParams;
      sendJson(response, 200, previewSelectedSpell(campaign, session, {
        actorId: query.get('actorId'), spellId: query.get('spellId'), readyId: query.get('readyId') ?? undefined, ritualId: query.get('ritualId') ?? undefined,
      }));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/attack-cover') {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      const query = url.searchParams;
      sendJson(response, 200, previewAttackCover(campaign, session, {
        actorId: query.get('actorId'), targetId: query.get('targetId'),
        attackId: query.get('attackId') ?? undefined, spellId: query.get('spellId') ?? undefined,
      }));
      return;
    }
    if (request.method === 'POST' && pathname === '/api/trigger-dry-run') {
      const token = bearer(request);
      const session = sessionFor(token);
      if (session.role !== 'dm' || session.previewActorId) throw new GameError('Only the Dungeon Master outside player preview can test triggers.', 403);
      rateLimit(movementQueries, session.id, 120, 10_000);
      const data = await readJson(request);
      try {
        sendJson(response, 200, dryRunTrigger(campaign, sessionFor(token), data));
      } catch (error) {
        if (error instanceof TypeError || error instanceof RangeError || error instanceof GameError) {
          throw error instanceof GameError ? error : new GameError(error.message);
        }
        throw error;
      }
      return;
    }
    if (request.method === 'GET' && pathname === '/api/environmental-attack-preview') {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      sendJson(response, 200, previewEnvironmentalAttack(campaign, session, {
        mapId: url.searchParams.get('mapId'), objectId: url.searchParams.get('objectId'),
      }));
      return;
    }
    if (request.method === 'GET' && pathname === '/api/group-relocation-preview') {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      const query = url.searchParams;
      const number = name => Number(query.get(name) || NaN);
      const target = query.has('x') || query.has('y') ? { x: number('x'), y: number('y') } : undefined;
      sendJson(response, 200, previewGroupRelocation(campaign, session, {
        mapId: query.get('mapId'), actorIds: query.getAll('actorId'), target, dx: number('dx'), dy: number('dy'),
      }));
      return;
    }
    if (request.method === 'GET' && ['/api/movement-preview', '/api/movement-range'].includes(pathname)) {
      const session = sessionFor(bearer(request));
      rateLimit(movementQueries, session.id, 120, 10_000);
      const query = url.searchParams;
      const actorId = query.get('actorId');
      if (pathname === '/api/movement-range') {
        sendJson(response, 200, previewMovementRange(campaign, session, { actorId }));
      } else {
        const number = key => query.has(key) ? Number(query.get(key) || NaN) : undefined;
        const plan = query.get('plan') === '1';
        const waypoints = plan ? query.getAll('waypoint').map(value => {
          const pair = /^([0-9]+),([0-9]+)$/.exec(value);
          return pair ? { x: Number(pair[1]), y: Number(pair[2]) } : null;
        }) : undefined;
        sendJson(response, 200, previewMovement(campaign, session, { actorId, x: number('x'), y: number('y'), plan, waypoints }));
      }
      return;
    }
    if (request.method === 'POST' && pathname === '/api/music') {
      const token = bearer(request);
      const session = sessionFor(token);
      requireMusicDirector(session);
      rateLimit(commands, session.id, 180, 10_000);
      const track = await receiveMusic(request, musicDirectory, url.searchParams.get('filename'));
      try {
        requireMusicDirector(sessionFor(token));
        const next = structuredClone(campaign);
        (next.musicLibrary ??= []).push(track);
        publish(next);
      } catch (error) {
        if (!musicTrack(campaign, track.id)) await discardMusic(musicDirectory, track);
        throw error;
      }
      sendJson(response, 201, { view: viewFor(campaign, sessionFor(token)) });
      return;
    }
    const trackId = /^\/api\/music\/([a-f\d-]{36})$/.exec(pathname)?.[1];
    if (trackId && (request.method === 'GET' || request.method === 'HEAD')) {
      const session = sessionFor(bearer(request) ?? url.searchParams.get('token'));
      const track = musicTrack(campaign, trackId);
      if (!track || !canStreamSceneMusic(campaign, session, trackId)) {
        throw new GameError('That music is unavailable in this scene.', 404);
      }
      await streamMusic(request, response, musicDirectory, track);
      return;
    }
    if (request.method === 'GET' && accountsRoute) {
      requireAccountAdmin(sessionFor(bearer(request)));
      sendJson(response, 200, playerAccountAdminView(campaign));
      return;
    }
    if (request.method === 'POST' && (pathname === '/api/action' || accountsRoute)) {
      const token = bearer(request);
      const session = sessionFor(token);
      if (accountsRoute) requireAccountAdmin(session);
      rateLimit(commands, session.id, 180, 10_000);
      const data = await readJson(request);
      if (accountsRoute && !accountChanges.has(data?.type)) throw new GameError('Choose a player account action.');
      if (data?.type === 'pingMap') {
        const current = sessionFor(token);
        publishMapPing(current, data);
        sendJson(response, 200, clientView(current));
        return;
      }
      const next = structuredClone(campaign);
      const nextSession = sessionFor(token, next);
      try {
        const changed = perform(next, nextSession, data);
        if (changed !== false) publish(next, ['restoreCheckpoint', 'undoCombatAction'].includes(data?.type));
      } catch (error) {
        if (error instanceof GameError || error instanceof TypeError || error instanceof RangeError) {
          throw error instanceof GameError ? error : new GameError(error.message);
        }
        if (error instanceof Error && error.code === undefined) throw new GameError(error.message);
        throw error;
      }
      sendJson(response, 200, accountsRoute ? playerAccountAdminView(campaign) : clientView(sessionFor(token)));
      return;
    }
    if (pathname.startsWith('/api/')) throw new GameError('Endpoint not found.', 404);
    if (request.method === 'GET' || request.method === 'HEAD') {
      await staticFile(pathname, request, response);
      return;
    }
    throw new GameError('Method not allowed.', 405);
  } catch (error) {
    if (response.headersSent || response.destroyed) {
      response.end();
      return;
    }
    if (error instanceof GameError || error instanceof URIError) {
      sendJson(response, error.status ?? 400, { error: error.message });
      return;
    }
    console.error(error);
    sendJson(response, 500, { error: 'The server could not complete that request.' });
  }
});

const heartbeat = setInterval(() => {
  if (campaign.actors.some(actor => actor.companionExpiresAt <= Date.now()) && !campaign.gameplayRollReview) {
    try {
      const next = structuredClone(campaign);
      if (expireCompanions(next)) publish(next);
    } catch (error) { console.error('Could not expire summons', error); }
  }
  for (const stream of streams) stream.response.write(': heartbeat\n\n');
  for (const bucket of [attempts, commands, movementQueries]) {
    for (const [key, value] of bucket) {
      if (value.until <= Date.now()) bucket.delete(key);
    }
  }
}, 15_000);
heartbeat.unref();

const travelSlice = (map, row) => `${map.id}:${map.travel.startedAt}:${row}`;
const travelTicker = setInterval(() => {
  if (!streams.size) return;
  const now = Date.now();
  const routes = new Map(campaign.maps.filter(map => map.travel?.startedAt != null && map.vision?.enabled === true)
    .map(map => [map.id, travelSlice(map, Math.floor(travelDistance(map.travel, now)))]));
  if (!routes.size) return;
  for (const stream of streams) {
    const seat = browserSession(campaign, stream.key);
    if (!seat?.previewActorId && seat?.role !== 'player') continue;
    const slice = routes.get(mapIdForSeat(campaign, seat));
    if (slice && slice !== stream.travelSlice) sendView(stream, now);
  }
}, 100);
travelTicker.unref();

server.listen(port, host, () => {
  const address = server.address();
  const printHost = host.includes(':') ? `[${host}]` : host;
  console.log(`Tablebound listening at http://${printHost}:${address.port}`);
  console.log(`Campaign save: ${saveFile}`);
  if (!process.env.DM_CODE) console.log(`Dungeon Master access code: ${dmCode}`);
  if (!process.env.PLAYER_CODE) console.log(`Player invite code: ${playerCode}`);
});

function stop() {
  for (const stream of streams) stream.response.end();
  server.close();
}

process.once('SIGINT', stop);
process.once('SIGTERM', stop);
