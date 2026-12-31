import { buildingSight } from '../public/building-sight.mjs';
import { cleanOverworld, overworldActions, overworldView } from './overworld.mjs';
import { canRotateMechanism, isPuzzleSwitch, ropeSpan, validMechanism, validRopeCheck } from '../public/prop-mechanics.mjs';
import { configureEnvironmentalAttack, environmentalAttackPlan } from './environmental-attacks.mjs';
import { elevationLinkAt } from '../public/map-geometry.mjs';
import { planElevationRoute } from '../public/elevation-route.mjs';
import { mapOccupants } from './map-resize.mjs';
import { jumpPlan } from './jumping.mjs';
import { swimmingAt } from '../public/swimming.mjs';
import { guardianCells, guardianTouches, isDamagingArea, planFireWall, wallHeatTiles, wallTouches } from './damaging-spell-areas.mjs';
import { MAX_MOVEMENT_WAYPOINTS } from '../public/movement-planning.mjs';
import { customRitualDuration, hasSelectedTargets, isCustomSpellId, normalizeCustomSpells } from '../public/custom-spells.mjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as rules from './rules.mjs';
import { COVER_BONUSES, COVER_LABELS, COVER_LEVELS } from '../public/cover.mjs';
import { attackCover } from './cover.mjs';
import {eligibleReactionResource,refundInterruptedSpell,rebukeDice,rebukeRaw} from './additional-reactions.mjs';
import { createRollRequestActions, rollRequestView } from './roll-requests.mjs';
import { createSecretRollActions, markSecretRoll } from './secret-rolls.mjs';
import { createShortRestActions, shortRestView, interruptShortRest } from './short-rests.mjs';
import { createInspirationActions, inspirationView, rememberInspirationRoll, clearInspirationRoll, offerInspiration } from './heroic-inspiration.mjs';
import { hasPendingRollReview } from './roll-reviews.mjs';
import { featureResources, setFeatureRemaining, startRage, extendRage, finishRageTurn, classLevel, sneakAttackDice, bardicDie, hasBardicInspiration } from '../public/class-features.mjs';
import { gameplayTime, gameplayDie } from './gameplay-dice.mjs';
import { duplicateScene, recapHistory, pauseAllows } from './dm-preparation.mjs';
import { readyView, clearReady, readyValid, cleanReady, consumeReady } from './ready-actions.mjs';
import { configureLegendary, openLegendaryWindow, spendLegendary, resetLegendary } from './legendary.mjs';
import { checkpointView, checkpointAction, beforeCombatUndo, afterCombatUndo } from './checkpoints.mjs';
import { addEffect, canTrackSpellCondition, removeEffect, expireEffects, cleanEffects, hazardDefaults, tickSpellConditions, validateHazard } from './dm-effects.mjs';
import { configureLock, grantKey, trySpecialLock, lockView, renewLock } from './special-locks.mjs';
import { conditionPasses, triggerReady, executeTrigger, advanceTriggers, cleanTriggerQueue, advanceSequence } from './advanced-triggers.mjs';
import { levelGain, levelHp } from '../public/level-up.mjs';
import { tavernActions, tavernView, cleanTavernGames } from './tavern-games.mjs';
import { canGrappleSize, grappleDC, dragExtra, heldCreature, clearGrapple, applyGrapple, freeHand, cleanGrapples, pushPoint, dragPoint } from './grappling.mjs';
import { performWithGameplayReview, gameplayReviewView } from './gameplay-roll-review.mjs';
import { itemLight, lightItemForProp, lightPropForItem, lightSourcesForScene, nextPropRotation, placedPropRotation, remainingLightMs } from '../public/light-sources.mjs';
import { clearSeat, clearTargetLinks, configureTrigger, newLight, setLightBurning } from './scene-objects.mjs';
import { LIGHT_LEVELS, SIGHT, playerCanSee, projectVision, refreshExploration, resetVisibilityCache, sceneVision, visionActive, visibleTo } from './vision.mjs';
import { endHiding, HIDE_DC, stealthScene as buildStealthScene } from './stealth.mjs';
import { applyCharacterSheet, createBuiltCharacter } from './character-sheet.mjs';
import { canConfigureEnvironmentalAttack, canDamageProp, canMoveProp, propBlocks, propCovers, propSize, propSupport, propTiles, propType, propWeight } from '../public/prop-catalog.mjs';
import { bodyWeight, durabilityConfig, objectDamageStage, SCENERY_DIRECTIONS, validMoveWeight } from '../public/object-interactions.mjs';
import { MAP_PRESETS, standardObject } from './map-prefabs.mjs';
import { describeRooms } from '../public/world-lighting.mjs';
import { planDungeon } from '../public/map-geometry.mjs';
import { presetActions, presetView } from './presets.mjs';
import { addTravelLeadingRow, createTravelMap, projectTravelMap, setTravelMotion, setTravelPace, travelActionBlocked } from './travel.mjs';
import { editCreatureSheet, makeCustomCreature, readCreatureAppearance } from './custom-creatures.mjs';
import { deleteMap } from './map-deletion.mjs';
import { captureMapEdit, mapEditActions, mapEditHistoryView, recordMapEdit } from './map-editing.mjs';
import { clearStairLink, stairArrival, storeyActions } from './storey-maps.mjs';
import { projectStoreyExterior } from './storey-exteriors.mjs';
import { encounterAt, setEncounter } from './encounters.mjs';
import { captureJournalReading, journalActions, journalView } from './campaign-journal.mjs';
import { playerAccountForCharacter, playerAccountNamed, revokePlayerBrowsers, pendingPlayerRequestNamed } from './player-accounts.mjs';
import { musicLibraryView, sceneSoundscapeView, soundscapeActions } from './soundscape.mjs';
import { soundEmitterActions } from './sound-emitters.mjs';
import { canBeAffected, planSpellArea } from './spell-area.mjs';
import { hasSpellSurface, isAreaSpell, obscurementRadius, spellFootprint } from '../public/spell-area.mjs';
import {
  addSpellArea, advanceWebFire, atSpellArea, beginConcentration, cleanSpellAreas, difficultSpellTiles, endConcentration,
  greaseAt, igniteWeb, MAX_SPELL_AREAS, projectSpellAreas, releaseExitedSpellAreas, removeSpellArea, spellAreaName, spellAreasFor, tickSpellAreas,
} from './persistent-spell-areas.mjs';
import { obscurementSurfaceCell } from './spell-obscurement.mjs';
import { planWeb, spellCellPosition } from './web-area.mjs';
import { DEFAULT_WEATHER, isWeatherIntensity, isWeatherType, normalizeWeather } from '../public/weather.mjs';
import { isOffensiveSpell, needsAttackConfirmation } from '../public/targeting.mjs';
import { DRUNK_DURATION, staggerStep } from '../public/drunkenness.mjs';
import { canEmote, emoteById, EMOTE_COOLDOWN_MS } from '../public/emotes.mjs';
import { resolveCreatureVisual } from '../public/creature-appearance.mjs';
import { carryWeaponId } from '../public/weapon-carry.mjs';
import { creatureTemplate, creatureTokenColor } from '../public/creature-stat-block.mjs';
import { actorLevel, actorPosition, isAirborne } from '../public/flight.mjs';
import { SIZE_CATEGORIES, gridWidth, sizeCategory, spaceGap, spaceTiles, spacesOverlap } from '../public/creature-size.mjs';
import { canFlyStep, difficultFlightTile, findFlightPath, flightDestination, flightMovementCost, flightSpeed, reachableFlight, sameLevelOccupied } from './flight.mjs';
import { describeAirspace } from './airspace.mjs';
import { groundObstructed, groundSpaceOpen, nearestGroundSpace, occupied, standsOn } from './creature-space.mjs';
import {
  TILE_TYPES, acceptsProp, canTraverse, createMap, createStarterCampaign, elevationAt, findPath, hasLineOfSight, hasSpaceLineOfSight,
  isWalkable, isWalkableSpace, paintElevation, reachableGround, setElevationLink, stepCost, stepMovement,
} from './maps.mjs';

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function requireGame(condition, message, status) {
  if (!condition) throw new GameError(message, status);
}

function text(value, max, label) {
  requireGame(typeof value === 'string' && value.trim().length > 0, `Enter ${label}.`);
  return value.trim().slice(0, max);
}

function integer(value, minimum, maximum, label) {
  requireGame(Number.isInteger(value) && value >= minimum && value <= maximum,
    `${label} must be a whole number from ${minimum} to ${maximum}.`);
  return value;
}

export function tokenDigest(token) {
  return createHash('sha256').update(token).digest('hex');
}

function catalogEntry(collection, id) {
  return rules.catalog[collection].find((entry) => entry.id === id);
}

function makePlacement(placement) {
  const { monsterId, name } = placement;
  const sheet = rules.makeMonster(monsterId, name);
  return { ...sheet, ...placement, name: name ?? sheet.name, id: randomUUID() };
}

export function migrateCreatureSizes(state) {
  if (state.creatureSpaceVersion === 1) return;
  for (const actor of state.actors) {
    const previous = actor.size;
    actor.size = sizeCategory(previous) ?? rules.canonicalSize(actor);
    if (gridWidth(actor) <= 1) continue;
    const map = state.maps.find(({ id }) => id === actor.mapId);
    if (!map || map.travel?.startedAt != null) continue;
    if (isAirborne(actor) && describeAirspace(map).canHover(actor) && !sameLevelOccupied(state, map, actor, actor.id)) continue;
    if (!isAirborne(actor) && groundSpaceOpen(state, map, actor)) continue;
    const spot = nearestGroundSpace(state, map, actor);
    if (!spot) continue;
    Object.assign(actor, spot);
    delete actor.lastMove;
    delete actor.altitude;
    clearSeat(actor);
    const encounter = encounterAt(state, map.id);
    const reaction = encounter?.reaction;
    if (encounter && [encounter.interruptedMove?.actorId, reaction?.responderId, reaction?.strike?.actorId, reaction?.strike?.targetId].includes(actor.id)) {
      delete encounter.reaction;
      delete encounter.interruptedMove;
    }
  }
  const stored = [...(state.outOfPlay ?? []), ...Object.values(state.playerAccounts ?? {}).flatMap(account => account.inactiveCharacters ?? [])];
  for (const actor of stored) actor.size = sizeCategory(actor.size) ?? rules.canonicalSize(actor);
  state.creatureSpaceVersion = 1;
}

export function newCampaign({ setupPending = false } = {}) {
  const starter = setupPending ? null : createStarterCampaign();
  return {
    version: 1,
    creatureSpaceVersion: 1,
    revision: 0,
    name: starter?.name ?? 'New campaign',
    mapId: starter?.mapId ?? null,
    maps: starter?.maps ?? [],
    actors: starter?.placements.map(makePlacement) ?? [],
    ...(setupPending ? { setupPending: true } : {}),
    outOfPlay: [],
    playerAccounts: {},
    sessions: {},
    encounters: {},
    log: [],
    journal: [],
    rollRequests: [],
  };
}

function playerName(value) {
  const name = text(value, 40, 'a player name');
  requireGame(value.trim().length <= 40, 'Keep your player name to 40 characters or fewer.');
  return name;
}

function requireAccountSpace(state) {
  const dungeonMasters = Object.values(state.sessions).filter(seat => seat.role === 'dm').length;
  const players = Object.values(state.playerAccounts ?? {}).filter(account => !account.removed).length;
  requireGame(players + dungeonMasters < 128, 'This campaign has reached its account limit.', 409);
}

function newSeat(state, role, name) {
  requireAccountSpace(state);
  const seat = { id: randomUUID(), role, name, characterId: null };
  if (role === 'player') {
    seat.inactiveCharacters = [];
    (state.playerAccounts ??= {})[seat.id] = seat;
  }
  return seat;
}

function findPlayerAccount(state, id) {
  const accounts = state.playerAccounts ?? {};
  requireGame(typeof id === 'string' && Object.hasOwn(accounts, id), 'That player account is unavailable.', 404);
  return accounts[id];
}

// HTTP join calls this before creating any authenticated browser session.
export function requestPlayerAccess(state, name, confirm = false) {
  const displayName = playerName(name);
  const account = playerAccountNamed(state, displayName);
  requireGame(!account?.removed, 'The Dungeon Master removed this player account.', 403);
  if (account) return { status: 'approved' };
  if (pendingPlayerRequestNamed(state, displayName)) return { status: 'pending' };
  if (confirm !== true) return { status: 'account-required' };
  const requests = state.playerAccountRequests ??= [];
  requireGame(requests.length < 128, 'Too many pending account requests. Ask the Dungeon Master to review them.', 409);
  requests.push({ id: randomUUID(), name: displayName, requestedAt: Date.now() });
  return { status: 'pending', changed: true };
}

export function register(state, role, name) {
  requireGame(role === 'dm' || role === 'player', 'Choose Dungeon Master or player.');
  const displayName = role === 'player' ? playerName(name) : text(name ?? 'Dungeon Master', 40, 'a display name');
  const account = role === 'player' ? playerAccountNamed(state, displayName) : undefined;
  requireGame(!account?.removed, 'The Dungeon Master removed this player account.', 403);
  const session = account ?? newSeat(state, role, displayName);
  const token = randomBytes(32).toString('base64url');
  if (role === 'player') {
    state.sessions[tokenDigest(token)] = { accountId: session.id };
    const browsers = Object.keys(state.sessions).filter(digest => state.sessions[digest].accountId === session.id);
    for (const digest of browsers.slice(0, Math.max(0, browsers.length - 16))) delete state.sessions[digest];
  } else {
    state.sessions[tokenDigest(token)] = session;
  }
  return { token, session };
}

function findActor(state, actorId) {
  const actor = state.actors.find(({ id }) => id === actorId);
  requireGame(actor, 'That creature is unavailable.', 404);
  return actor;
}

function outOfPlayCharacter(state, id) {
  return state.outOfPlay?.find(character => character.id === id);
}

function stealthScene(state, map) {
  const areas = spellAreasFor(state, map);
  const webs = areas.filter(area => area.spellId === 'web');
  return buildStealthScene(map, state.actors, incapacitated, point => webs.some(area => atSpellArea(map, point, area)), areas);
}

function actorVisible(state, map, viewer, actor, field, stealth) {
  if (actor.id === viewer?.id) return true;
  if (actor.hidden || (field && !field.canSee(actor))) return false;
  return !actor.stealth || (stealth ?? stealthScene(state, map)).detects(viewer, actor);
}

function creatureInSight(state, map, viewer, actor) {
  if (actor.hidden && viewer.id !== actor.id) return false;
  if (actor.conditions?.includes('invisible') && !visionActive(state, map)) {
    const stealth = stealthScene(state, map);
    return stealth.observe(viewer, actor) > SIGHT.unseen && actorVisible(state, map, viewer, actor, null, stealth);
  }
  const field = visionActive(state, map) ? visibleTo(state, map, viewer) : null;
  return actorVisible(state, map, viewer, actor, field);
}

function visibleCombat(combat, actors, viewerId, full, companionIds = [], map) {
  if (!combat) return null;
  const visibleIds = new Set(actors.map(({ id }) => id));
  const order = combat.order.filter(({ id }) => visibleIds.has(id));
  const activeId = visibleIds.has(combat.activeId) ? combat.activeId : null;
  const active = activeId ? actors.find(actor => actor.id === activeId) : null;
  return {
    round: combat.round, activeId, order, ...(activeId ? { turnId: combat.turnId ?? null } : {}), movement: active?.hp > 0 ? movementAt(map, active, combat) : 0,
    ...(full && active && flightSpeed(active) ? { flightMovement: remainingMovement(active, combat, true) } : {}),
    action: activeId ? combat.action : false, bonus: activeId ? combat.bonus : false,
    initiativeRecovery: (combat.initiativeRecovery ?? []).filter(id => visibleIds.has(id)),
    sneakAttackUsed: (combat.sneakAttackUsed ?? []).filter(id => full || id === viewerId),
    surgeUsed: Boolean(activeId && combat.surgeUsed), surgeAction: Boolean(activeId && combat.surgeAction),
    attacksRemaining: activeId ? combat.attacksRemaining : 0,
    ...(full ? { legendaryWindow: combat.legendaryWindow ?? null, legendaryTurnId: combat.turnId } : {}),
    readyActions: readyView(combat, actors, viewerId, full, canReact, companionIds),
    reaction: visibleReaction(combat, actors, viewerId, full, companionIds),
    shieldedIds: (combat.shields ?? []).filter(id => visibleIds.has(id)),
  };
}

function visibleReaction(combat, actors, viewerId, full, companionIds) {
  const reaction = combat.reaction;
  if (!reaction) return null;
  const responder = actors.find(actor => actor.id === reaction.responderId);
  const canChoose = full || reaction.responderId === viewerId || companionIds.includes(reaction.responderId);
  if (!canChoose) return { canChoose: false, responderName: responder?.name };
  const targetId = reaction.kind === 'opportunity' ? combat.interruptedMove?.actorId : reaction.strike.actorId;
  return {
    id: reaction.id, kind: reaction.kind, responderId: reaction.responderId, responderName: responder?.name,
    targetName: actors.find(actor => actor.id === targetId)?.name,
    weaponName: reaction.profile?.name, spellId: ['counterspell', 'custom-spell'].includes(reaction.kind) && !full ? undefined : reaction.strike?.spellId,
    checkTotal: reaction.checkTotal, canChoose,
    ...(reaction.kind === 'custom-spell' ? {
      trigger: reaction.trigger,
      options: reaction.spellIds.flatMap(id => {
        const spell = rules.spellFor(responder, id);
        const target = spell?.target === 'self' ? responder : actors.find(actor => actor.id === targetId);
        return spell && target ? [{ id, level: spell.level, name: spell.name, targetName: target.name,
          warn: !full && isOffensiveSpell(spell) && needsAttackConfirmation(responder, target) }] : [];
      }),
    } : {}),
  };
}

function characterForSeat(state, session) {
  const id = session.role === 'dm' ? session.previewActorId : session.characterId;
  return id && state.actors.find(actor => actor.id === id && actor.kind === 'player');
}

export function mapIdForSeat(state, session) {
  return characterForSeat(state, session)?.mapId ?? state.mapId;
}

export function createMapPing(state, session, data, now = Date.now()) {
  requireGame(session.role === 'dm', 'Only the Dungeon Master can ping the map.', 403);
  requireGame(!session.previewActorId, 'Exit player preview before pinging the map.', 409);
  const map = findMap(state, data.mapId);
  requireGame(map.travel?.startedAt == null, 'Pause the journey before pinging the map.', 409);
  const point = coordinates(map, data.x, data.y);
  const { recipientIds, allowUnseen = false } = data;
  requireGame(typeof allowUnseen === 'boolean', 'Choose whether to share the tile through fog.');
  // Resolve character IDs through live, non-revoked accounts; the ping belongs to
  // the characters already here, so switching characters cannot inherit it.
  const viewers = Object.values(state.playerAccounts ?? {}).filter(account => !account.removed)
    .map(account => characterForSeat(state, account)).filter(actor => actor?.mapId === map.id);
  requireGame(viewers.length > 0, 'No player characters are in this scene yet.', 409);
  requireGame(recipientIds === undefined || (Array.isArray(recipientIds) && recipientIds.length > 0
    && recipientIds.length <= viewers.length && new Set(recipientIds).size === recipientIds.length
    && recipientIds.every(id => viewers.some(actor => actor.id === id))), 'Choose players in this scene.', 409);
  const restricted = visionActive(state, map) && !allowUnseen;
  const audience = viewers.filter(actor => (!recipientIds || recipientIds.includes(actor.id))
    && (!restricted || visibleTo(state, map, actor).at(point.x, point.y) >= SIGHT.darkvision)).map(actor => actor.id);
  requireGame(audience.length > 0, 'No selected player can see this tile. Choose another tile or allow sharing through fog.', 409);
  return { id: randomUUID(), mapId: map.id, ...point, audience, allowUnseen, expiresAt: now + 6500 };
}

function mapPingView(state, mapPings, now, { full, active, viewer, field }) {
  return mapPings.flatMap(({ id, mapId, x, y, audience, allowUnseen, expiresAt }) => {
    if (expiresAt <= now) return [];
    const map = full ? state.maps.find(entry => entry.id === mapId) : active;
    if (!map || map.id !== mapId || map.travel?.startedAt != null || x >= map.width || y >= map.height) return [];
    if (!full && (!audience.includes(viewer?.id) || (!allowUnseen && field && field.at(x, y) < SIGHT.darkvision))) return [];
    return [{ id, mapId, x, y, expiresAt }];
  });
}

function isDeadCharacter(actor) {
  return actor?.kind === 'player' && actor.hp === 0 && actor.deathSaves?.dead === true;
}

function eligibleWitness(actor, candidate) {
  return candidate?.kind === 'player' && candidate.mapId === actor.mapId && candidate.hp > 0
    && !candidate.hidden && !candidate.conditions?.includes('unconscious');
}

function ghostWitness(state, actor) {
  const grant = actor?.ghostSpectator;
  if (!isDeadCharacter(actor) || grant?.mapId !== actor.mapId) return;
  return state.actors.find(candidate => candidate.id === grant.witnessId && eligibleWitness(actor, candidate));
}

function playerSight(state, map, actor) {
  const dead = isDeadCharacter(actor);
  const witness = ghostWitness(state, actor);
  const observer = witness ?? actor;
  const restricted = dead || visionActive(state, map);
  return { observer, witness, restricted, dead };
}

function forceLineOfSight(map, forced) {
  return forced ? { ...map, vision: { ...sceneVision(map), enabled: true } } : map;
}

export function canStreamSceneMusic(state, session, id) {
  if (session.role === 'dm' && !session.previewActorId) return true;
  const viewer = characterForSeat(state, session);
  const map = state.maps.find(entry => entry.id === (viewer?.mapId ?? state.mapId));
  const layer = map?.soundscape?.layers?.find(entry => entry.id === id);
  if (!layer) return false;
  const { observer, restricted, dead } = playerSight(state, map, viewer);
  if (!layer.position || !restricted) return true;
  const scene = forceLineOfSight(projectTravelMap(map, { restricted: true, player: true }), dead);
  return visibleTo(state, scene, observer).canSee(layer.position);
}

export function viewFor(state, session, { now = Date.now(), mapPings = [] } = {}) {
  const viewer = characterForSeat(state, session);
  const away = session.role === 'player' && outOfPlayCharacter(state, session.characterId);
  const character = viewer || away;
  const mapId = viewer?.mapId ?? state.mapId;
  const active = state.maps.find(map => map.id === mapId);
  const preview = session.role === 'dm' && viewer;
  const full = session.role === 'dm' && !preview;
  const viewerId = viewer?.id;
  const viewerSessionId = preview ? playerAccountForCharacter(state, preview.id)?.id : session.id;
  const { observer, witness, restricted, dead } = full ? {} : playerSight(state, active, viewer);
  const scene = active && !full ? forceLineOfSight(projectTravelMap(active, { restricted, now, player: true }), dead) : null;
  const field = restricted ? visibleTo(state, scene, observer) : null;
  const stealth = !full && active && state.actors.some(actor => actor.mapId === mapId && actor.stealth)
    ? stealthScene(state, scene) : null;
  const positionKnown = position => !restricted || Boolean(position && field.canSee(position));
  const maps = full ? state.maps.map(map => ({
    ...projectTravelMap(map, { now }), vision: sceneVision(map), soundscape: sceneSoundscapeView(state, map, { director: true }),
    storeyExterior: projectStoreyExterior(state.maps, map),
  })) : active ? [addTravelLeadingRow(state, forceLineOfSight(active, dead), {
    ...projectVision(state, scene, viewer, field),
    soundscape: sceneSoundscapeView(state, active, { positionKnown }),
    storeyExterior: projectStoreyExterior(state.maps, active, field),
    objects: (scene.objects ?? []).filter(object => !object.hidden && positionKnown(object)).map(object => {
      const { id, type, x, y, rotation, name, open, locked, lit, light, lightDiagonal, hooded, armed, spent, on, items, coins, linkId, targetMapId, travelScope } = object;
      const rubbleLoot = object.destroyed && propType(type)?.interaction === 'loot';
      const ropeEnd = object.ropeLink && (scene.objects ?? []).find(other => other.id === object.ropeLink.targetId
        && other.ropeLink?.targetId === id && !other.hidden);
      return {
        id, type, x, y, rotation, ...(object.illusionRevealed ? { illusionRevealed: true } : {}), name: object.illusion&&!object.illusionRevealed?'Stone wall':name,
        open: rubbleLoot || open, locked: !rubbleLoot && locked, lit, light, lightDiagonal, hooded, armed, spent, on,
        ...(!object.destroyed ? lockView(object, viewer) : { destroyed: true }),
        ...(object.durability ? { damageStage: objectDamageStage(object), damaged: object.durability.hp < object.durability.maxHp,
          attackable: !object.destroyed, canBreak: !object.destroyed && object.durability.breakDc != null } : {}),
        ...(object.movable === true && canMoveProp(object) ? { movable: true } : {}),
        ...(object.slideId ? { slideId: object.slideId } : {}),
        ...(object.environmentSpent === true && type === 'chandelier' ? { environmentSpent: true } : {}),
        ...(ropeEnd && ropeSpan(scene, object, ropeEnd) ? { canTraverseRope: true,
          ...(positionKnown(ropeEnd) ? { visibleRopeEnd: ropeEnd.id } : {}) } : {}),
        ...(object.mechanism && !object.destroyed ? { mechanismSteps: object.mechanism.steps, mechanismPosition: object.mechanism.position } : {}),
        canUse: rubbleLoot || !object.destroyed && !object.illusion && Boolean(propType(type)?.interaction || object.trigger?.event==='use' || object.placementPuzzle),
        ...(object.placementPuzzle?{canPlace:!object.placementPuzzle.completed}:{}),
        canLink: Boolean(linkId), canTravel: Boolean(targetMapId), travelScope, canActivate: !object.destroyed && object.trigger?.event === 'use' && !object.triggerFired,
        ...(open || rubbleLoot ? { items, coins } : {}),
      };
    }),
  }, observer)] : [];
  let fromBuilding;
  const partyHasSight = actor => {
    if (restricted || actor.kind !== 'player' || !observer) return true;
    if (isAirborne(observer) || isAirborne(actor)) return hasSpaceLineOfSight(scene, observer, actor, { architectureOnly: true });
    fromBuilding ??= buildingSight(scene);
    return fromBuilding({ x: observer.x + .5, z: observer.y + .5, size: observer.size },
      { x: actor.x + .5, z: actor.y + .5, size: actor.size });
  };
  const actors = state.actors.filter(actor => full || (actor.mapId === mapId
    && (actor.id === viewerId || (partyHasSight(actor) && actorVisible(state, scene, observer, actor, field, stealth)))));
  const actorIds = new Set(actors.map(actor => actor.id));
  const log = state.log.flatMap(entry => {
    const { id, text, kind, dice, animation, reading, readerId, journalEntryId, audience, audioCue } = entry;
    if (!full && entry.dmOnly === true) return [];
    // A witness grants board visibility only, never access to their dice, rolls, or readings.
    if (witness && kind !== 'chat') {
      if (entry.privateTo || !animation || (entry.mapId ?? animation.mapId) !== mapId
        || !actorIds.has(animation.actorId) || !actorIds.has(animation.targetId)
        || !positionKnown(animation.from) || !positionKnown(animation.to)
        || (animation.destination && !positionKnown(animation.destination))) return [];
      return [{ id, kind, animation: {
        ...animation, targets: animation.targets?.filter(target => actorIds.has(target.id) && positionKnown(target)),
        cells: animation.cells?.filter(positionKnown),
      } }];
    }
    const privateForViewer = !full && entry.privateTo && entry.privateTo !== viewerSessionId;
    const visibleEscape = privateForViewer && entry.playerPrivateRoll
      && animation?.kind === 'manoeuvre' && animation.verb === 'escape';
    if (privateForViewer && !visibleEscape) return [];
    const eventMapId = entry.mapId ?? animation?.mapId;
    if (!full && eventMapId && eventMapId !== mapId) return [];
    if (entry.areaResults) {
      const results = entry.areaResults.filter(result => full || result.id === viewerId
        || (actorIds.has(result.id) && result.seenBy.includes(viewerId)));
      const environmental = animation.kind === 'environment';
      const canSeeCast = full || (environmental ? audience?.includes(viewerId) && positionKnown(animation.to)
        : animation.actorId === viewerId || ((!audience || audience.includes(viewerId))
          && actorIds.has(animation.actorId) && positionKnown(animation.from) && positionKnown(animation.to)));
      if (!canSeeCast) {
        const own = results.find(result => result.id === viewerId);
        if (!own) return [];
        const outcome = environmental && own.passed == null ? '' : (own.passed ? 'Save passed · ' : 'Save failed · ');
        const introduction = environmental ? 'An environmental attack reaches you.' : 'An area spell reaches you.';
        return [{ id, kind, text: `${introduction} ${outcome}${own.damage} damage.` }];
      }
      const visibleIds = new Set(results.map(result => result.id));
      const rolls = environmental ? results.filter(result => result.passed != null) : results;
      const passed = rolls.filter(result => result.passed).length;
      const summary = rolls.length ? `${passed} passed · ${rolls.length - passed} failed`
        : environmental ? 'Environmental impact' : 'Area damage';
      const groups = dice?.groups.filter(group => !group.actorId || visibleIds.has(group.actorId));
      const targets = animation.targets.filter(target => visibleIds.has(target.id) && (target.id === viewerId || positionKnown(target)));
      return [{ id, text, kind, dice: dice && { ...dice, summary, groups }, animation: { ...animation, targets,
        cells: animation.cells.filter(positionKnown) } }];
    }
    const ownsEscape = animation?.kind === 'manoeuvre' && animation.verb === 'escape' && animation.actorId === viewerId && !privateForViewer;
    if (!full && audience && !audience.includes(viewerId) && !ownsEscape) return [];
    if (!full && animation && (restricted || audience || animation.kind === 'manoeuvre' || animation.customSpell) && (!actorIds.has(animation.actorId)
      || !actorIds.has(animation.targetId) || !positionKnown(animation.from) || !positionKnown(animation.to)
      || (animation.destination && !positionKnown(animation.destination)))) {
      if (ownsEscape) return [{ id, kind, text, dice, playerPrivateRoll: true }];
      return !privateForViewer && animation.targetId === viewerId ? [{ id, kind, text: 'Something happens beyond your vision.' }] : [];
    }
    if (visibleEscape) return [{ id, kind, text, animation }];
    let publicDice = !full && dice?.groups.some(group => group.actorId)
      ? { ...dice, groups: dice.groups.filter(group => !group.actorId || actorIds.has(group.actorId)) } : dice;
    const targets = restricted && animation?.targets?.filter(target => actorIds.has(target.id) && positionKnown(target));
    if (targets && targets.length !== animation.targets.length && publicDice) {
      publicDice = { ...publicDice, groups: publicDice.groups.filter(group => group.label?.startsWith('Damage')), summary: 'Area damage' };
    }
    return [{ id, text: full ? text : entry.playerText ?? text, kind, dice: publicDice, animation: targets ? { ...animation, targets } : animation,
      ...(full && entry.secretRoll ? { secretRoll: { ...entry.secretRoll } } : {}),
      ...(entry.playerPrivateRoll === true ? { playerPrivateRoll: true } : {}),
      ...(audioCue ? { audioCue } : {}), ...(readerId === viewerSessionId ? { reading, journalEntryId } : {}) }];
  });
  const companionIds = viewerId ? actors.filter(actor => companionOf(viewer, actor, now)).map(actor => actor.id) : [];
  const visualEvents = witness ? [] : state.log.flatMap(entry => {
    const visual = entry.visual;
    if (!visual || !Number.isFinite(visual.startedAt) || now - visual.startedAt > 2400) return [];
    if (!full && visual.propId && !maps[0]?.objects.some(object => object.id === visual.propId)) return [];
    if (!full && (entry.dmOnly || visual.mapId !== mapId
      || (entry.privateTo && entry.privateTo !== viewerSessionId)
      || (entry.audience && !entry.audience.includes(viewerId))
      || (visual.actorId && (!actorIds.has(visual.actorId) || !actorIds.has(visual.targetId)))
      || !positionKnown(visual.from) || !positionKnown(visual.to))) return [];
    return [{ ...visual, id: entry.id }];
  });
  const combat = visibleCombat(encounterAt(state, mapId), actors, viewerId, full, companionIds, active);
  const encounters = full ? Object.fromEntries(state.maps.flatMap(map => {
    const encounter = encounterAt(state, map.id);
    return encounter ? [[map.id, visibleCombat(encounter, actors, viewerId, full, [], map)]] : [];
  })) : undefined;
  return {
    overworld: overworldView(state, session, full, viewerSessionId ?? null),
    visualEvents, visualReset: state.visualReset,
    revision: state.revision, serverTime: now, role: session.role, name: session.name, characterId: session.characterId,
    ...(!full ? { partyMembers: state.actors.filter(actor => actor.kind === 'player' && actor.mapId === mapId
      && (!actor.hidden || actor.id === viewerId)).map(({ id, name, color }) => ({ id, name, color })) } : {}),
    playerRoofs: state.playerRoofs !== false,
    ...(session.role === 'player' ? {
      characterOutOfPlay: Boolean(away),
      characters: [...(character ? [character] : []), ...(session.inactiveCharacters ?? [])].map(({ id, name, classId, level, color }) => ({
        id, name, classId, level, color,
      })),
    } : {}),
    ...(preview ? { previewActorId: preview.id } : {}),
    ...(full ? {
      pendingAccountRequests: (state.playerAccountRequests ?? []).length,
      ...presetView(state), encounters, checkpoints: checkpointView(state), triggerQueue:state.triggerQueue??[], timedConditions: state.timedConditions??[], hazards: state.hazards??[], hazardDefaults, recapHistory: recapHistory(state), musicLibrary: musicLibraryView(state), mapEditHistory: mapEditHistoryView(state),
      outOfPlay: (state.outOfPlay ?? []).map(({ id, name, mapId, color }) => ({
        id, name, mapId, color, playerName: playerAccountForCharacter(state, id)?.name,
      })),
    } : {}),
    ...(!full && viewerId ? { companionIds } : {}),
    ...(dead ? { characterDead: true } : {}),
    ...(witness ? { spectator: { witnessId: witness.id } } : {}),
    gamePaused: state.gamePaused === true,
    tavernGames: witness ? [] : tavernView(state,session,full,actorIds),
    ...(full && state.setupPending ? { setupPending: true } : {}),
    campaignName: state.name, mode: combat ? 'combat' : 'free', maps, mapId,
    spellAreas: projectSpellAreas(state, full ? state.maps : scene ? [scene] : [], {
      full, canSee: positionKnown, canSeeVeil: (point, id) => field?.canSeeVeil(point, id),
    }),
    webRestraints: (state.timedConditions ?? []).filter(row => row.spellAreaId && !row.spellEffect && (full || row.targetId === viewerId))
      .map(({ spellAreaId, targetId }) => ({ areaId: spellAreaId, actorId: targetId })),
    spellConditions: (state.timedConditions ?? []).filter(row => row.spellEffect && (full || row.targetId === viewerId))
      .map(({ targetId, condition, remaining, spellAreaId }) => ({ targetId, condition, remaining: spellAreaId ? null : remaining })),
    mapPings: mapPingView(state, mapPings, now, { full, active, viewer, field }),
    actors: actors.map(({ emote, ghostSpectator, ...actor }) => {
      const encounter = encounterAt(state, actor.mapId);
      const ready = encounter?.readyActions?.[actor.id];
      const pending = encounter?.reaction?.strike;
      const readied = Boolean(!witness && ready && !actor.seatedAt && readyValid(encounter, actor, ready, incapacitated)
        && !(encounter.reaction?.kind === 'counterspell' && pending?.mode === 'ready' && pending.actorId === actor.id));
      const activeEmote = visibleEmote(state, actor, emote, now);
      const creatureVisual = actor.kind === 'player' ? undefined : resolveCreatureVisual(actor, creatureTemplate(rules.catalog, actor.monsterId));
      if (readied) actor.readied = true;
      if (!full && actor.grapple && !actors.some(other => other.id === actor.grapple.sourceId)) actor = { ...actor, grapple: {} };
      if (!full && actor.stealth && actor.id === viewerId) actor = { ...actor, stealth: { dc: actor.stealth.dc } };
      if (full || actor.id === viewerId) actor = { ...actor, holdingGrapple: Boolean(heldCreature(state,actor)) };
      if (full || actor.id === viewerId) return actor.kind === 'player' ? {
        ...actor, ...activeEmote, swimSpeed: rules.swimmingSpeed(actor), load: rules.carryingLoad(actor), travelWalking: actor.travelWalking !== false,
        ...(full ? { ghostSpectator, playerName: playerAccountForCharacter(state, actor.id)?.name } : {}),
      } : { ...actor, ...activeEmote, creatureVisual, travellingCompanion: actor.companionFollow === true, swimSpeed: rules.swimmingSpeed(actor), flySpeed: flightSpeed(actor) };
      if (companionIds.includes(actor.id)) {
        const { id, name, mapId, x, y, altitude, kind, color, hp, maxHp, ac, size, speed, senses,
          attacks, attackId, abilities, conditions, skillBonuses, saveBonuses, proficiency, featureNames, attacksPerAction,
          lastMove, seatedAt, lyingDown, weaponId, concentration, guardianSlow, companionFollow, companionExpiresAt } = actor;
        const visibleMove = !lastMove?.concealed && (!restricted || (lastMove && [lastMove.from, ...(lastMove.path ?? [])].every(positionKnown)));
        return { id, name, mapId, x, y, altitude, kind, color, hp, maxHp, ac, size, speed, swimSpeed: rules.swimmingSpeed(actor), senses,
          attacks, attackId, abilities, conditions, skillBonuses, saveBonuses, proficiency, featureNames, attacksPerAction,
          ...(visibleMove ? { lastMove } : {}), seatedAt, lyingDown, weaponId, concentration, guardianSlow,
          companionFollow, companionExpiresAt, ...(readied ? { readied: true } : {}), isCompanion: true, travellingCompanion: companionFollow === true, creatureVisual, flySpeed: flightSpeed(actor), ...activeEmote };
      }
      const { id, name, mapId, x, y, kind, color, hp, maxHp, conditions, level, lastMove,
        weaponId, armorId, shieldId, seatedAt, lyingDown, light, miniature, ancestryId, lineageId, altitude, size } = actor;
      const seenMove = lastMove && !actor.stealth && !lastMove.concealed && [lastMove.from, ...(lastMove.path ?? [])].every(point => point
        && (restricted ? (isAirborne(point) ? field.canSee(point) : field.at(point.x, point.y) >= SIGHT.darkvision)
          : partyHasSight({ ...point, kind, size })));
      return {
        id, name, mapId, x, y, kind, color, conditions, level, weaponId, armorId, shieldId, seatedAt, lyingDown, light, size, ...activeEmote,
        ...(readied ? { readied: true } : {}),
        ...(isDeadCharacter(actor) ? { deathSaves: { dead: true } } : {}),
        ...(actor.weaponSheathed === true ? { weaponSheathed: true } : {}),
        ...(rules.isRaging(actor) ? { raging: true } : {}),
        ...(actor.grapple && actors.some(other => other.id === actor.grapple.sourceId) ? { grapple: { sourceId: actor.grapple.sourceId } } : {}),
        ...(isAirborne(actor) ? { altitude } : {}),
        ...(actor.companionOwnerId ? { isCompanion: true, travellingCompanion: actor.companionFollow === true } : {}),
        ...(kind === 'player' ? { miniature, ancestryId, lineageId, travelWalking: actor.travelWalking !== false }
          : { creatureVisual }),
        ...(seenMove ? { lastMove } : {}),
        ...(actor.hp === 0 && actor.bodyMovable === true ? { bodyMovable: true } : {}),
        hp: hp === 0 ? 0 : Math.ceil((hp / maxHp) * 4), maxHp: 4,
      };
    }),
    combat: witness && combat ? { round: combat.round, order: combat.order } : combat, log,
    ...(!witness ? {
      rollRequests: rollRequestView(state, session, full),
      shortRests: shortRestView(state, session, full, rules, encounterAt),
      inspiration: inspirationView(state, session, full),
      gameplayReview: gameplayReviewView(state, session, full),
    } : {}),
    journal: journalView(state, { full, sessionId: viewerSessionId, privateAccountId: session.role === 'player' ? session.id : undefined, readOnly: Boolean(preview || witness) }),
  };
}

function tell(state, message, kind = 'system', privateTo = null, dice, animation) {
  const entry = { id: randomUUID(), text: message, kind, privateTo, dice, animation };
  state.log.push(entry);
  if (state.log.length > 150) state.log.splice(0, state.log.length - 150);
  return entry;
}

function withVisual(entry, cue, actor, target = actor) {
  entry.visual = { cue, ...animationLocation('table-visual', actor, target) };
  entry.mapId = actor.mapId;
  entry.sightActors = [actor.id, target.id];
  if (actor.hidden || target.hidden) entry.dmOnly = true;
  return entry;
}

function bardicSpendVisual(state, actor, accountId) {
  if (!actor || !accountId) return;
  withVisual(tell(state, '', 'visual', accountId), 'bardic-spend', actor);
}

function objectVisual(state, map, object, cue) {
  const entry = tell(state, '', 'visual');
  const at = { x: object.x, y: object.y };
  entry.mapId = map.id;
  entry.visual = { mapId: map.id, cue, propId: object.id, from: at, to: at };
  if (object.hidden) entry.dmOnly = true;
  else if (visionActive(state, map)) {
    resetVisibilityCache(state);
    entry.audience = state.actors.filter(actor => actor.kind === 'player' && actor.mapId === map.id
      && visibleTo(state, map, actor).canSee(object)).map(actor => actor.id);
  }
}

function diceEvent(label, roll, { total = roll.total, summary, outcome } = {}) {
  if (!roll.diceGroups?.length) return undefined;
  return { label, groups: roll.diceGroups, total, summary, outcome };
}

function findMap(state, mapId) {
  const map = state.maps.find(({ id }) => id === (mapId ?? state.mapId));
  requireGame(map, 'Map not found.', 404);
  return map;
}

function openSquare(state, map, actor, options) {
  const spot = nearestGroundSpace(state, map, actor, options);
  requireGame(spot, 'This map has no open space for that creature.', 409);
  return spot;
}

function returnSquare(state, map, character, except) {
  const origin = character.mapId === map.id ? character : map.spawn;
  const { x, y } = origin;
  return groundSpaceOpen(state, map, { x, y, size: character.size }, except ?? character.id)
    ? { x, y } : openSquare(state, map, character, { origin, except });
}

function clearCharacterPreviews(state, actorId) {
  for (const seat of Object.values(state.sessions)) {
    if (seat.previewActorId === actorId) delete seat.previewActorId;
  }
}

function transferCharacters(state, characters, map, arrival = map.spawn) {
  const travellers = characters.filter(actor => actor.mapId !== map.id);
  if (!travellers.length) return false;
  requireGame(!map.travel?.startedAt && travellers.every(actor => !findMap(state, actor.mapId).travel?.startedAt),
    'Pause the journey before moving characters between maps.', 409);
  requireGame(!encounterAt(state, map.id) && travellers.every(actor => !encounterAt(state, actor.mapId)?.order?.some(turn => turn.id === actor.id)),
    'Finish the encounter before moving its participants between maps.', 409);
  const reserved = [];
  const arrivals = travellers.map(actor => {
    const spot = openSquare(state, map, actor, { origin: arrival, reserved });
    reserved.push({ ...spot, size: actor.size });
    return { actor, spot, previousMapId: actor.mapId };
  });
  for (const { actor, spot } of arrivals) {
    clearTargetLinks(findMap(state, actor.mapId), actor.id);
    Object.assign(actor, spot, { mapId: map.id });
    delete actor.lastMove;
    clearSeat(actor);
    delete actor.altitude;
  }
  for (const { actor: owner, spot, previousMapId } of arrivals) {
    if (owner.kind !== 'player') continue;
    for (const creature of state.actors.filter(other => other.companionOwnerId === owner.id && other.companionFollow
      && other.mapId === previousMapId && other.hp > 0 && !other.hidden && !travellers.includes(other)
      && !(other.companionExpiresAt <= gameplayTime()))) {
      const origin = findMap(state, creature.mapId);
      if (origin.travel?.startedAt != null || encounterAt(state, origin.id)?.order.some(turn => turn.id === creature.id)) continue;
      const nearby = nearestGroundSpace(state, map, creature, { origin: spot });
      if (!nearby || Math.max(Math.abs(nearby.x - spot.x), Math.abs(nearby.y - spot.y)) > 3) continue;
      clearTargetLinks(origin, creature.id);
      Object.assign(creature, nearby, { mapId: map.id });
      clearSeat(creature);
      delete creature.altitude;
      delete creature.lastMove;
    }
  }
  return true;
}

function companionOf(owner, creature, now = gameplayTime()) {
  return owner?.kind === 'player' && creature?.kind !== 'player' && creature?.companionOwnerId === owner.id
    && owner.mapId === creature.mapId && owner.hp > 0 && creature.hp > 0 && !creature.hidden
    && !(creature.companionExpiresAt <= now);
}

function controlledCreature(state, session, actorId) {
  if (session.role === 'player' && actorId && actorId !== session.characterId) {
    const owner = controlled(state, session);
    const creature = state.actors.find(actor => actor.id === actorId);
    const map = findMap(state, owner.mapId);
    const field = visionActive(state, map) ? visibleTo(state, map, owner) : null;
    requireGame(companionOf(owner, creature) && actorVisible(state, map, owner, creature, field),
      'You do not control this creature.', 403);
    return creature;
  }
  return controlled(state, session, actorId);
}

function movementViewer(state, session, actor) {
  return session.role === 'player' && actor.id !== session.characterId ? findActor(state, session.characterId) : actor;
}

function controlled(state, session, actorId) {
  if (session.role === 'player') {
    requireGame(session.characterId, 'Create your character first.', 409);
    requireGame(!actorId || actorId === session.characterId, 'You can only control your own character.', 403);
    requireGame(!outOfPlayCharacter(state, session.characterId), 'The Dungeon Master can bring your character back into play.', 409);
    const actor = findActor(state, session.characterId);
    requireGame(!ghostWitness(state, actor), 'Ghost spectators can only watch the scene.', 403);
    return actor;
  }
  requireGame(actorId, 'Select a creature to control.');
  return findActor(state, actorId);
}

function targetFor(state, session, actor, id) {
  const target = findActor(state, id);
  const map = findMap(state, actor.mapId);
  const field = session.role !== 'dm' && visionActive(state, map) ? visibleTo(state, map, actor) : null;
  const viewer = movementViewer(state, session, actor);
  const ownerCanSee = viewer === actor || actorVisible(state, map, viewer, target, field ? visibleTo(state, map, viewer) : null);
  requireGame(ownerCanSee && target.mapId === actor.mapId && (session.role === 'dm' || actorVisible(state, map, actor, target, field)),
    'That creature is unavailable.', 404);
  return target;
}

function incapacitated(actor) {
  return actor.conditions?.some(condition => ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious'].includes(condition));
}

function liveActor(actor) {
  requireGame(actor.hp > 0, `${actor.name} is at 0 HP.`, 409);
  requireGame(!incapacitated(actor), `${actor.name} is incapacitated.`, 409);
}

function stealthMessage(state, actor, message, dice) {
  const owner = playerAccountForCharacter(state, actor.id);
  const entry = tell(state, message, dice ? 'dice' : 'system', owner?.id ?? null, dice);
  entry.mapId = actor.mapId;
  if (!owner) entry.dmOnly = true;
}

function detectHidingCreatures(state, map) {
  const hidden = state.actors.filter(actor => actor.mapId === map.id && actor.stealth);
  if (!hidden.length) return;
  const stealth = stealthScene(state, map);
  for (const actor of hidden) {
    if (actor.stealth.mapId !== actor.mapId || actor.hp <= 0 || incapacitated(actor)) {
      endHiding(actor);
    } else if (stealth.foundByFoe(actor)) {
      endHiding(actor);
      stealthMessage(state, actor, `${actor.name} was spotted and is no longer hiding.`);
    }
  }
}

function visibleEmote(state, actor, event, now) {
  const emote = emoteById(event?.id);
  if (!emote || !Number.isFinite(event.startedAt) || now - event.startedAt >= emote.duration || !canEmote(actor, emote)) return;
  if (actor.mapId !== event.mapId || actor.x !== event.x || actor.y !== event.y || actor.altitude !== event.altitude
    || actor.lastMove?.id !== event.moveId || state.maps.find(map => map.id === actor.mapId)?.travel?.startedAt != null) return;
  return { emote: { id: event.id, startedAt: event.startedAt } };
}

const combatResources = {
  action: 'Your action has already been used.',
  bonus: 'Your bonus action has already been used.',
};

function turnFor(state, actor, resource) {
  const combat = encounterAt(state, actor.mapId);
  if (!combat) return null;
  requireGame(!combat.reaction, 'Resolve the pending reaction before continuing this encounter.', 409);
  requireGame(combat.activeId === actor.id, 'Wait for your turn.', 409);
  if (resource) requireGame(combat[resource], combatResources[resource], 409);
  return combat;
}

function spend(combat, resource) {
  if (combat) {
    combat[resource] = false;
    if (resource === 'action') combat.attacksRemaining = 0;
  }
}

function distance(map, actor, target) {
  const height = Math.abs(actorLevel(map, actor) - actorLevel(map, target));
  return Math.max(...spaceGap(actor, target), height) * 5;
}

function checkRange(state, actor, target, range, effect) {
  const map = findMap(state, actor.mapId);
  requireGame(distance(map, actor, target) <= range, `${target.name} is out of range (${range} ft).`, 409);
  if (effect) {
    const cover = attackCover(map, actor, target, state.actors, range);
    requireGame(cover !== 'total', effect === 'spell' ? 'Total cover blocks this spell.' : 'Total cover blocks this attack.', 409);
    return cover;
  }
  requireGame(hasSpaceLineOfSight(map, actor, target, { reach: range }), 'Terrain blocks line of sight.', 409);
}

function spellTarget(state, session, actor, spell, targetId) {
  if (spell.custom) {
    if (spell.target === 'self') requireGame(!targetId || targetId === actor.id, 'This spell targets only the caster.');
    else requireGame(targetId, 'Choose a creature to target.');
  }
  return spell.target === 'self' || !targetId ? actor : targetFor(state, session, actor, targetId);
}

function targetedSpellCover(state, actor, target, spell) {
  if (actor.id === target.id) return {};
  const roll = spell.type === 'attack';
  const dexterity = spell.type === 'save' && spell.save === 'dex';
  const level = checkRange(state, actor, target, spell.range ?? 5, roll ? 'attack' : dexterity ? 'spell' : undefined);
  return roll ? { cover: level } : dexterity && !spell.ignoresPartialCover ? { saveCover: level } : {};
}

function knownCoverGeometry(state, map, actor, session, field) {
  if (session.role === 'dm') return { map, actors: state.actors.filter(candidate => candidate.mapId === map.id) };
  const objects = (map.objects ?? []).filter(object => !object.hidden && (!field || field.canSee(object)));
  const perceived = field ? projectVision(state, { ...map, objects }, actor, field) : { ...map, objects };
  const stealth = stealthScene(state, map);
  const actors = state.actors.filter(candidate => candidate.mapId === map.id && actorVisible(state, map, actor, candidate, field, stealth));
  return { map: perceived, actors };
}

function selectedSpellTargetIssue(actor, target, spell) {
  if (!canBeAffected(target)) return 'This creature is out of play.';
  if (spell.target === 'enemy' && actor.id === target.id) return 'Choose another creature.';
  if (spell.target === 'ally' && !isAlly(actor, target)) return 'Choose yourself or an ally.';
}

function selectedSpellRecipients(state, session, actor, spell, data) {
  const ids = data.targetIds;
  requireGame(data.targetId === undefined && data.point === undefined && data.targetOverrides === undefined
    && Array.isArray(ids) && ids.length > 0 && ids.length <= spell.targetCount
    && ids.every(id => typeof id === 'string') && new Set(ids).size === ids.length,
  `Choose up to ${spell.targetCount} distinct creatures.`);
  return ids.map(id => {
    const target = targetFor(state, session, actor, id);
    const issue = selectedSpellTargetIssue(actor, target, spell);
    requireGame(!issue, issue, 409);
    if (isOffensiveSpell(spell)) confirmAttack(session, actor, target, data);
    return {
      targetId: target.id, ...targetedSpellCover(state, actor, target, spell),
      privateTo: actor.hidden || target.hidden ? session.id : null,
    };
  });
}

export function previewSelectedSpell(state, session, data) {
  requireGame(pauseAllows(session, state.gamePaused === true, 'cast'), 'Gameplay is paused.', 409);
  requireGame(!session.previewActorId, 'Exit player preview before selecting targets.', 409);
  const actor = controlled(state, session, data.actorId);
  liveActor(actor);
  const spell = rules.spellFor(actor, data.spellId);
  const map = findMap(state, actor.mapId);
  const combat = encounterAt(state, map.id);
  const held = data.readyId && combat?.readyActions?.[actor.id];
  const ritual = spell && !data.readyId && ritualCast(state, actor, spell, data);
  requireGame(hasSelectedTargets(spell) && (data.readyId
    ? held?.id === data.readyId && held.spellId === spell.id && readyValid(combat, actor, held, incapacitated) && !combat.reaction && canReact(combat, actor)
    : (actor.spellIds?.includes(spell.id) || ritual && actor.knownSpellIds?.includes(spell.id))), 'Choose an available custom spell with individual targets.', 404);
  requireGame(map.travel?.startedAt == null, 'Pause the journey before casting.', 409);
  const field = session.role !== 'dm' && visionActive(state, map) ? visibleTo(state, map, actor) : null;
  const known = knownCoverGeometry(state, map, actor, session, field);
  const useCover = spell.type === 'attack' || spell.type === 'save' && spell.save === 'dex';
  const targets = known.actors.map(target => {
    const feet = distance(known.map, actor, target);
    let issue = selectedSpellTargetIssue(actor, target, spell);
    if (!issue && feet > spell.range) issue = 'Out of range';
    let cover;
    if (!issue && actor.id !== target.id) {
      if (useCover) {
        cover = attackCover(known.map, actor, target, known.actors, spell.range);
        if (cover === 'total') issue = 'Total cover';
      } else if (!hasSpaceLineOfSight(known.map, actor, target, { reach: spell.range })) issue = 'Line of sight blocked';
    }
    return { id: target.id, name: target.name, feet, issue, cover,
      warn: session.role === 'player' && isOffensiveSpell(spell) && needsAttackConfirmation(actor, target) };
  });
  return { revision: state.revision, targets };
}

export function previewAttackCover(state, session, data) {
  requireGame(!session.previewActorId, 'Exit player preview before checking cover.', 409);
  const actor = controlledCreature(state, session, data.actorId);
  liveActor(actor);
  const target = targetFor(state, session, actor, data.targetId);
  requireGame(actor.id !== target.id, 'Choose another creature.');
  const map = findMap(state, actor.mapId);
  requireGame(map.travel?.startedAt == null, 'Pause the journey before checking cover.', 409);
  const spell = data.spellId && rules.spellFor(actor, data.spellId);
  const dexterity = spell?.type === 'save' && spell.save === 'dex';
  requireGame(!data.spellId || ((spell?.type === 'attack' || dexterity) && (!spell.custom || spell.target !== 'self') && actor.spellIds?.includes(spell.id)),
    'Choose an available attack or Dexterity-save spell.');
  const profile = spell || rules.getAttackProfile(actor, { attackId: data.attackId });
  const range = profile.longRange ?? profile.range ?? 5;
  if (distance(map, actor, target) > range) return { range };
  // Resolve the full geometry only when the player commits the action.
  const field = session.role !== 'dm' && visionActive(state, map) ? visibleTo(state, map, actor) : null;
  const known = knownCoverGeometry(state, map, actor, session, field);
  const cover = attackCover(known.map, actor, target, known.actors, range);
  const ignored = Boolean(spell?.ignoresPartialCover && COVER_BONUSES[cover]);
  return dexterity ? { cover, dexterity, ignored } : { cover };
}

function animationLocation(kind, actor, target) {
  const position = creature => ({ ...actorPosition(creature), ...(gridWidth(creature) > 1 ? { size: creature.size } : {}) });
  return {
    kind, mapId: actor.mapId, actorId: actor.id, targetId: target.id,
    from: position(actor), to: position(target),
  };
}

function drinkAle(state, actor, message, privateTo) {
  actor.drunkUntil = Date.now() + DRUNK_DURATION;
  tell(state, message, 'system', privateTo, undefined, animationLocation('drink', actor, actor));
}

function eatFood(state, actor, message, privateTo, food) {
  tell(state, message, 'system', privateTo, undefined, {
    ...animationLocation('eat', actor, actor), food, startedAt: gameplayTime(),
  });
}

function useObjectAction(state, actor) {
  const combat = turnFor(state, actor);
  if (!combat) return;
  if (combat.objectInteraction) {
    requireGame(combat.action, 'You already interacted with an object and used your action this turn.', 409);
    spend(combat, 'action');
  }
  combat.objectInteraction = true;
}

function objectAt(map, id) {
  const object = (map.objects ?? []).find(entry => entry.id === id);
  requireGame(object, 'That object is unavailable.', 404);
  return object;
}

function visibleObject(state, map, session, id) {
  const object = objectAt(map, id);
  requireGame(session.role === 'dm' || (!object.hidden && playerCanSee(state, session, map, object)), 'That object is unavailable.', 404);
  return object;
}

function canReachObject(map, actor, object, reach = 5) {
  return propTiles(object).some(tile => distance(map, actor, tile) <= reach
    && hasSpaceLineOfSight(map, actor, tile, { reach, ignoreObjectId: object.id, fromSeat: Boolean(actor.seatedAt) }));
}

function adjacentTiles(map, state, actor, object) {
  const points = new Map();
  for (const tile of propTiles(object)) {
    for (let dy = -gridWidth(actor); dy <= 1; dy += 1) {
      for (let dx = -gridWidth(actor); dx <= 1; dx += 1) {
        const x = tile.x + dx;
        const y = tile.y + dy;
        const point = { x, y };
        const space = { ...point, size: actor.size };
        if (standsOn(space, object) || !groundSpaceOpen(state, map, space, actor.id)) continue;
        if (canReachObject(map, space, object)) points.set(`${x},${y}`, point);
      }
    }
  }
  return [...points.values()];
}

function canCloseDoor(state, map, object) {
  return propTiles(object).every(({ x, y }) => !occupied(state, map.id, x, y) && (map.spawn.x !== x || map.spawn.y !== y));
}

function toggleDoor(state, map, object, open) {
  requireGame(open || canCloseDoor(state, map, object), 'Clear the doorway and party spawn before closing it.', 409);
  object.open = open;
}

function setPlacedLight(object, lit) {
  if (object.light) {
    if (lit && remainingLightMs(object.light) <= 0) return false;
    setLightBurning(object.light, lit);
  }
  object.lit = lit;
  return true;
}

function revealDisguise(state,map,object){
  const config=object.mimic;
  if(!config||state.actors.length>=240||map.travel?.startedAt!=null)return false;
  const actor=makePlacement({monsterId:config.monsterId,name:config.name,mapId:map.id,x:object.x,y:object.y,kind:'enemy',hidden:false,color:'#c76d52'});
  const remaining={...map,objects:map.objects.filter(o=>o.id!==object.id)};
  if(!groundSpaceOpen(state,remaining,actor))return false;
  map.objects=remaining.objects;clearTargetLinks(map,object.id);state.actors.push(actor);
  const entry=tell(state,object.name+' reveals itself as '+actor.name+'.','combat',object.hidden?'__dm_only__':null);
  withVisual(entry, object.hidden ? 'emerge' : 'mimic', actor);
  if(object.hidden)entry.dmOnly=true;
  else entry.visual.disguise = object.type;
  return true;
}

function triggerEffect(state, map, { targetId, action }, { preview = false } = {}) {
  const fixture = (map.objects ?? []).find(entry => entry.id === targetId);
  const target = fixture ?? state.actors.find(actor => actor.id === targetId && actor.mapId === map.id && actor.kind !== 'player');
  if (!target) return false;
  if(action==='reveal-mimic')return Boolean(fixture&&revealDisguise(state,map,fixture));
  if (action === 'reveal' || action === 'hide') {
    if(fixture?.illusion){if(action==='hide'&&!canCloseDoor(state,map,fixture))return false;fixture.illusionRevealed=action==='reveal';fixture.open=fixture.illusionRevealed;return true;}
    const revealed = target.hidden && action === 'reveal';
    target.hidden = action === 'hide';
    if (fixture && revealed && !preview) objectVisual(state, map, fixture, fixture.type === 'portal' ? 'portal' : 'discovery');
    return true;
  }
  if (!fixture || fixture.illusion || fixture.destroyed) return false;
  if (action === 'release-hazard') return releaseEnvironmentalAttack(state, map, fixture, preview);
  const kind = propType(fixture.type)?.interaction;
  if (kind === 'door' || kind === 'loot') {
    if (action === 'unlock') fixture.locked = false;
    else {
      const open = action === 'toggle' ? !fixture.open : action === 'open';
      if (kind === 'door' && !open && !canCloseDoor(state, map, fixture)) return false;
      if (open) fixture.locked = false;
      fixture.open = open;
    }
  }
  if (kind === 'light') return setPlacedLight(fixture, action === 'toggle' ? !fixture.lit : action === 'ignite');
  if (kind === 'trap') fixture.armed = action !== 'disarm';
  if (action === 'reset') {
    if (fixture.mechanism) resetMechanism(state, map, fixture);
    fixture.triggerFired = false;
    fixture.spent = false;
    fixture.on = false;
  }
  return true;
}

function fireObjectTrigger(state, map, object, event, apply = triggerEffect) {
  const trigger = object.trigger;
  if ((object.destroyed && event !== 'destroy') || !triggerReady(state, map, object, event)
    || (propType(object.type)?.interaction === 'trap' && !object.armed)) return false;
  const activated = executeTrigger(state, map, object, trigger, apply);
  if (activated && trigger.reset !== 'auto') object.triggerFired = true;
  return activated;
}

function buildSwitchPuzzle(state, map, object, data) {
  const order = data?.order;
  requireGame(!object.durability, 'Disable durability before setting a switch puzzle.', 409);
  requireGame(object.trigger?.event === 'sequence', 'Choose the switch sequence event first.', 409);
  requireGame(Array.isArray(order) && order.length >= 2 && order.length <= 8 && new Set(order).size === order.length
    && order.every(id => map.objects.some(candidate => candidate.id === id && isPuzzleSwitch(candidate))),
  'Choose 2–8 distinct levers or dials.');
  requireGame(data.failureEffects == null || Array.isArray(data.failureEffects), 'Choose valid wrong-switch effects.');
  const failureEffects = data.failureEffects?.length
    ? configureTrigger(map, object, { event: 'use', reset: 'auto', effects: data.failureEffects }, state.actors).effects : [];
  requireGame(failureEffects.every(effect => !effect.delay), 'Failure effects must be immediate.');
  return { order: [...order], progress: 0, completed: false, failureEffects };
}

function resetMechanism(state, map, object) {
  object.mechanism.position = object.mechanism.start;
  object.triggerFired = false;
  clearSourceQueue(state, map, object);
}

function signalSwitch(state, map, switchId) {
  for (const anchor of map.objects ?? []) {
    const puzzle = anchor.switchPuzzle;
    if (!puzzle) continue;
    const result = advanceSequence(puzzle, switchId);
    if (result === 'success' && fireObjectTrigger(state, map, anchor, 'sequence')) puzzle.completed = true;
    if (result === 'failure') for (const effect of puzzle.failureEffects ?? []) triggerEffect(state, map, effect);
  }
}

function detachRope(map, anchor) {
  const end = map.objects?.find(object => object.id === anchor.ropeLink?.targetId);
  if (end?.ropeLink?.targetId === anchor.id) delete end.ropeLink;
  delete anchor.ropeLink;
}

function availableRope(map, from, to) {
  const span = ropeSpan(map, from, to);
  if (!span || from.type !== 'rope-anchor' || to.type !== 'rope-anchor'
    || ![from, to].every(point => isWalkable(map, point.x, point.y) && !swimmingAt(map, point))) return null;
  if (span.mode === 'cross' && !hasLineOfSight(map, from, to, { checkRoofs: true })) return null;
  if (span.mode === 'climb') {
    const [low, high] = [from, to].sort((left, right) => elevationAt(map, left.x, left.y) - elevationAt(map, right.x, right.y));
    if (describeAirspace(map).crossesRoof(low.x, low.y, elevationAt(map, low.x, low.y) + .1, elevationAt(map, high.x, high.y) + .5)) return null;
  }
  return span;
}

function planRopeTraversal(state, map, actor, combat, request) {
  const from = map.objects?.find(object => object.id === request.objectId);
  const end = map.objects?.find(object => object.id === from?.ropeLink?.targetId);
  const span = from && end && end.ropeLink?.targetId === from.id && availableRope(map, from, end);
  requireGame(span && end.id === request.targetId && end.x === request.x && end.y === request.y
    && (request.director || (!from.hidden && !end.hidden)), 'This rope route is unavailable.', 409);
  requireGame(!isAirborne(actor) && !actor.seatedAt && !actor.grapple && !heldCreature(state, actor)
    && !actor.conditions?.includes('prone') && gridWidth(actor) === 1 && actor.x === from.x && actor.y === from.y,
  'Stand on the anchor tile with your hands free. The rope fits creatures up to Medium size.', 409);
  const destination = { x: end.x, y: end.y };
  requireGame(groundSpaceOpen(state, map, destination, actor.id), 'The landing is blocked.', 409);
  const difficult = difficultSpellTiles(state, map, null, actor.altitude);
  const feet = span.feet * 2 + stepCost(map, end, end, groundTravelOptions(actor, difficult)) - 5;
  requireGame(currentSpeed(actor, combat) > 0 && (!combat || feet <= movementAt(map, actor, combat)),
    `Using this rope costs ${feet} ft of movement.`, 409);
  return { ...span, feet, destination, dc: request.override ? null : from.ropeLink.dc };
}

function finishRopeTraversal(state, map, actor, combat, request) {
  let route;
  try { route = planRopeTraversal(state, map, actor, combat, request); }
  catch (error) {
    if (!(error instanceof GameError)) throw error;
    const notice = tell(state, error.message, 'system', request.sessionId);
    notice.mapId = map.id;
    return true;
  }
  if (route.dc != null) {
    const roll = rules.abilityCheck(actor, { ability: 'str', skill: 'athletics', dc: route.dc });
    const passed = roll.total >= route.dc;
    const row = tell(state, `${actor.name} ${passed ? 'gets a grip on the rope' : 'loses their grip and stays at the anchor'}.`, 'dice',
      actor.hidden ? request.sessionId : null, diceEvent('Rope · Athletics', roll,
        { summary: passed ? 'Success' : 'Failed', outcome: passed ? 'success' : 'failure' }));
    row.sightActors = [actor.id];
    row.mapId = map.id;
    if (!passed) {
      if (combat) {
        const { spent, dashes } = movementUsed(actor, combat);
        combat.movementSpent = spent + route.feet;
        combat.movementDashes = dashes;
        combat.movement = movementAt(map, actor, combat);
      }
      return true;
    }
  }
  return walkPath(state, combat, map, actor, [route.destination], { rope: route, skipFirstOpportunity: true });
}

function clearSourceQueue(state, map, object) {
  if (state.triggerQueue) state.triggerQueue = state.triggerQueue.filter(row => row.mapId !== map.id || row.sourceId !== object.id);
}

function updateTriggerConfiguration(state, map, object, next, data) {
  if (data.trigger !== undefined) {
    const trigger = configureTrigger(map, next, data.trigger, state.actors) ?? undefined;
    if (JSON.stringify(trigger) !== JSON.stringify(object.trigger)) next.triggerFired = false;
    next.trigger = trigger;
    if (trigger) next.linkId = undefined;
    if (trigger?.event !== 'sequence') next.switchPuzzle = undefined;
    if (trigger?.event !== 'place') next.placementPuzzle = undefined;
  }
  if (data.sequence !== undefined) {
    const puzzle = data.sequence === null ? undefined : buildSwitchPuzzle(state, map, next, data.sequence);
    const definition = value => value && JSON.stringify([value.order, value.failureEffects ?? []]);
    if (definition(puzzle) !== definition(next.switchPuzzle)) {
      next.switchPuzzle = puzzle;
      next.triggerFired = false;
      return true;
    }
  }
  return false;
}

export function dryRunTrigger(state, session, data) {
  requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master outside player preview can test triggers.', 403);
  requireGame(data?.trigger !== undefined, 'Choose a trigger draft.');
  const draft = structuredClone(state);
  const map = findMap(draft, data.mapId);
  const source = objectAt(map, data.objectId);
  const next = { ...source };
  const sequenceChanged = updateTriggerConfiguration(draft, map, source, next, data);
  requireGame(!next.durability || canDamageProp(next), 'Disable destructibility before configuring a puzzle or trigger on this object.');
  Object.assign(source, next);
  if (sequenceChanged) clearSourceQueue(draft, map, source);
  cleanTriggerQueue(draft);
  const result = { steps: [], switches: [] };
  const trigger = source.trigger;
  if (source.destroyed && trigger?.event !== 'destroy') return { ...result, status: 'destroyed' };
  if (!trigger) return { ...result, status: 'disabled' };
  let step = 0;
  const apply = (copy, scene, effect) => {
    const accepted = Boolean(triggerEffect(copy, scene, effect, { preview: true }));
    result.steps.push({ step, targetId: effect.targetId, action: effect.action, accepted });
    return accepted;
  };
  if (trigger.event === 'sequence') {
    const puzzle = source.switchPuzzle;
    if (!puzzle) return { ...result, status: 'needs-sequence' };
    if (puzzle.completed) return { ...result, status: 'sequence-completed' };
    const remaining = puzzle.order.slice(puzzle.progress);
    const switchIds = data.wrongSwitch === true ? [puzzle.order.find(id => id !== remaining[0])] : remaining;
    for (const id of switchIds) {
      const lever = objectAt(map, id);
      if (lever.mechanism) lever.mechanism.position = lever.mechanism.activation;
      else lever.on = !lever.on;
      const status = advanceSequence(puzzle, id);
      result.switches.push({ id, status });
      if (status === 'failure') {
        for (const effect of puzzle.failureEffects ?? []) apply(draft, map, effect);
        return { ...result, status: 'wrong-switch' };
      }
    }
  }
  if (source.triggerFired) return { ...result, status: 'fired' };
  if (propType(source.type)?.interaction === 'trap' && !source.armed) return { ...result, status: 'disarmed' };
  if (draft.triggerQueue?.some(row => row.mapId === map.id && row.sourceId === source.id)) return { ...result, status: 'pending' };
  if (!conditionPasses(map, trigger)) return { ...result, status: 'condition-failed' };
  if (!triggerReady(draft, map, source, trigger.event)) return { ...result, status: 'queue-full' };
  // Keep this test focused on the draft. Live queued actions and mechanisms
  // on any levers used in the sequence are independent of the test.
  draft.triggerQueue = [];
  if (trigger.event === 'destroy') {
    source.destroyed = true;
    if (source.environmentAttack?.onBreak) releaseEnvironmentalAttack(draft, map, source, true, true);
  }
  const activated = fireObjectTrigger(draft, map, source, trigger.event, apply);
  for (step = 1; draft.triggerQueue.length && step <= 160; step++) advanceTriggers(draft, map, apply);
  return { ...result, status: activated ? 'activated' : 'no-effect', reset: trigger.reset };
}

function environmentalAttackAvailable(state, map, source, breaking = false) {
  return Boolean(source.environmentAttack && !source.environmentSpent && (!source.destroyed || breaking)
    && canConfigureEnvironmentalAttack(source) && map.travel?.startedAt == null && !encounterAt(state, map.id)?.reaction);
}

export function previewEnvironmentalAttack(state, session, data) {
  requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master can preview environmental attacks.', 403);
  const map = findMap(state, data.mapId);
  const source = objectAt(map, data.objectId);
  requireGame(source.environmentAttack && canConfigureEnvironmentalAttack(source), 'Configure an environmental attack first.', 409);
  const { cells, targets } = environmentalAttackPlan(state, map, source);
  return {
    revision: state.revision, attack: source.environmentAttack, cells,
    available: environmentalAttackAvailable(state, map, source) && cells.length > 0,
    targets: targets.map(({ actor, cover }) => ({ id: actor.id, name: actor.name, cover, hidden: Boolean(actor.hidden) })),
  };
}

function releaseEnvironmentalAttack(state, map, source, preview = false, breaking = false) {
  if (!environmentalAttackAvailable(state, map, source, breaking)) return false;
  const { origin, cells, targets } = environmentalAttackPlan(state, map, source);
  if (!cells.length) return false;
  source.environmentSpent = true;
  const attack = source.environmentAttack;
  // A barrel blast consumes the fixture. It affects creatures in the area.
  if (attack.style === 'blast') {
    source.destroyed = true;
    source.durability = { ...source.durability, hp: 0 };
    clearSourceQueue(state, map, source);
  }
  // Trigger dry-runs exercise availability on a copy with no random rolls.
  if (preview) return true;
  resetVisibilityCache(state);
  const limited = visionActive(state, map);
  const stealth = stealthScene(state, map);
  const viewers = state.actors.filter(actor => actor.kind === 'player' && actor.mapId === map.id)
    .map(other => ({ other, sight: limited ? visibleTo(state, map, other) : null }));
  const damageRoll = targets.length ? rules.rollDice(attack.dice, { label: 'Damage · ' + attack.type }) : undefined;
  const outcomes = targets.map(({ actor, cover }) => {
    const advantage = attack.save?.ability === 'dex' && actor.dodging && currentSpeed(actor, encounterAt(state, map.id)) > 0
      ? 'advantage' : undefined;
    const save = attack.save && rules.spellSavingThrow(actor, attack.save.ability, attack.save.dc, { cover, advantage });
    const passed = save ? save.total >= attack.save.dc : null;
    const raw = passed ? (attack.save.success === 'half' ? Math.floor(damageRoll.total / 2) : 0) : damageRoll.total;
    const damage = rules.applyDamageDefenses(actor, attack.type, raw);
    const seenBy = viewers.filter(({ other, sight }) => actorVisible(state, map, other, actor, sight, stealth)).map(({ other }) => other.id);
    return { actor, damage, passed, save, seenBy, cover };
  });
  const diceGroups = [...(damageRoll?.diceGroups ?? []), ...outcomes.flatMap(({ actor, save, cover }) =>
    (save?.diceGroups ?? []).map(group => ({ ...group, actorId: actor.id,
      label: `${actor.name} · ${group.label}${attack.save.ability === 'dex' ? coverCaption(cover, 'DEX save') : ''}` })))];
  const animation = {
    kind: 'environment', mapId: map.id, from: origin, to: origin, cells, damageType: attack.type,
    fixture: attack.style === 'blast' ? 'blast' : source.type === 'chandelier' ? 'chandelier' : 'debris',
    targets: outcomes.map(({ actor, damage }) => ({
      id: actor.id, ...actorPosition(actor), size: actor.size, hit: damage > 0, defeated: defeatedBy(actor, damage),
    })),
  };
  const entry = tell(state, `${attack.name} strikes the area.`, 'combat', null, diceEvent(attack.name, { diceGroups }), animation);
  entry.areaResults = outcomes.map(({ actor, damage, passed, seenBy }) => ({ id: actor.id, damage, passed, seenBy }));
  entry.audience = source.hidden ? [] : viewers.filter(({ sight }) => !sight || sight.canSee(origin)).map(({ other }) => other.id);
  for (const { actor, damage } of outcomes) {
    const previous = state.log.at(-1);
    hurt(state, actor, damage);
    for (const followup of state.log.slice(state.log.indexOf(previous) + 1)) {
      followup.mapId = map.id;
      followup.sightActors = [actor.id];
      if (actor.hidden) followup.dmOnly = true;
    }
  }
  return true;
}

function finishObjectDestruction(state, map, object) {
  clearSourceQueue(state, map, object);
  if (object.environmentAttack?.onBreak) releaseEnvironmentalAttack(state, map, object, false, true);
  fireObjectTrigger(state, map, object, 'destroy');
}

function damageObject(state, map, object, damage) {
  if (damage <= 0) return;
  object.durability.hp = Math.max(0, object.durability.hp - damage);
  if (object.durability.hp === 0) {
    object.destroyed = true;
    finishObjectDestruction(state, map, object);
  }
}

function storeLight(actor, next, now) {
  const previous = actor.light;
  if (previous && previous.itemId !== next.itemId && actor.inventory?.includes(previous.itemId)) {
    const saved = actor.lightReserves ??= {};
    saved[previous.itemId] = { ...previous, fuelMs: remainingLightMs(previous, now), lit: false, startedAt: null };
  }
  if (actor.lightReserves) delete actor.lightReserves[next.itemId];
  actor.light = next;
}

function fuelLantern(actor, light, now) {
  const index = (actor.inventory ?? []).indexOf('oil');
  requireGame(index >= 0, 'Carry a flask of oil to fuel this light.', 409);
  actor.inventory.splice(index, 1);
  light.fuelMs = itemLight(light.itemId).durationMs;
  light.startedAt = light.lit ? now : null;
}

function useUpOil(light) {
  if (!light.lit && !light.fuelMs) return false;
  light.fuelMs = 0;
  light.lit = false;
  light.startedAt = null;
  return true;
}

function lightWithFire(state, actor, source) {
  const map = findMap(state, actor.mapId);
  const flame = lightSourcesForScene(map, state.actors).some(entry => {
    const fixture = map.objects?.find(object => object.id === entry.objectId);
    return entry.actorId !== actor.id && fixture?.type !== 'magic-crystal' && (!source || fixture?.id !== source.id)
      && canReachObject(map, actor, { x: entry.x, y: entry.y, id: entry.objectId });
  });
  requireGame(flame || actor.inventory?.includes('tinderbox'), 'Use a Tinderbox or move beside an existing flame to light this.', 409);
  if (!flame) spend(turnFor(state, actor, 'bonus'), 'bonus');
}

function placedLightState(object, itemId, profile, now) {
  return object.light ??= newLight(itemId, {
    lit: object.lit, hooded: object.hooded, rotation: placedPropRotation(object),
    fuelMs: object.lit ? profile.durationMs : undefined, now,
  });
}

function setPropRotation(object, rotation) {
  if (object.type !== 'bullseye-lantern') {
    object.rotation = integer(rotation, 0, 3, 'Rotation');
    return;
  }
  requireGame(Number.isInteger(rotation * 2) && typeof rotation === 'number' && rotation >= 0 && rotation < 4,
    'Choose a lantern direction in 45-degree steps.');
  object.rotation = Math.floor(rotation);
  if (Number.isInteger(rotation)) delete object.lightDiagonal;
  else object.lightDiagonal = true;
  if (object.light) object.light = { ...object.light, rotation };
}

function extinguishAction(state, actor, profile) {
  if (profile?.oil) spend(turnFor(state, actor, 'action'), 'action');
  else useObjectAction(state, actor);
}

function useCarriedLight(state, actor, item, action, privateTo) {
  const now = Date.now();
  const current = actor.light;
  const profile = itemLight(item.id);
  const attached = current?.itemId === item.id;
  const next = attached ? current : actor.lightReserves?.[item.id] ?? newLight(item.id);
  const command = action ?? (attached && current.lit ? 'extinguish' : 'light');
  if (command === 'oil-used' && profile.oil) {
    if (!useUpOil(next)) return false;
    tell(state, `${actor.name} marks the oil in ${item.name} as used.`, 'system', privateTo);
    return;
  }
  if (command === 'drop') {
    const map = findMap(state, actor.mapId);
    requireGame((map.objects?.length ?? 0) < 300, 'This map already has 300 objects.', 409);
    const object = standardObject(randomUUID(), lightPropForItem(item.id), actor.x, actor.y, {
      name: item.name, lit: next.lit, light: next, rotation: Math.floor(next.rotation ?? 0),
    });
    if (profile.cone && (next.rotation ?? 0) % 1) object.lightDiagonal = true;
    validateObjectPosition(state, map, object);
    useObjectAction(state, actor);
    (map.objects ??= []).push(object);
    actor.inventory.splice(actor.inventory.indexOf(item.id), 1);
    if (attached) delete actor.light;
    if (actor.lightReserves) delete actor.lightReserves[item.id];
  } else {
    requireGame(attached || !current?.lit, 'Extinguish your held light before switching to another one.', 409);
    if (command === 'light') {
      if (next.lit) return false;
      lightWithFire(state, actor);
      if (profile.oil && remainingLightMs(next, now) === 0) fuelLantern(actor, next, now);
      requireGame(remainingLightMs(next, now) > 0, 'This light has burned out.', 409);
      setLightBurning(next, true, now);
    } else if (command === 'extinguish') {
      if (!next.lit) return false;
      extinguishAction(state, actor, profile);
      setLightBurning(next, false, now);
    } else if ((command === 'hood' || command === 'unhood') && profile.hood) {
      spend(turnFor(state, actor, 'bonus'), 'bonus');
      next.hooded = command === 'hood';
    } else if (command === 'turn' && profile.cone) {
      useObjectAction(state, actor);
      next.rotation = nextPropRotation('bullseye-lantern', next.rotation ?? 0);
    } else if (command === 'refuel' && profile.oil) {
      useObjectAction(state, actor);
      fuelLantern(actor, next, now);
    } else throw new GameError('This light does not support that action.', 409);
    storeLight(actor, next, now);
  }
  const verbs = { light: 'lights', extinguish: 'extinguishes', hood: 'lowers the hood on', unhood: 'raises the hood on', turn: 'turns', refuel: 'refuels', drop: 'sets down' };
  tell(state, `${actor.name} ${verbs[command]} ${item.name}.`, 'system', privateTo);
}

function triggerTraps(state, map, actor, previousPoint) {
  let interrupted = false;
  for (const object of map.objects ?? []) {
    const inside = standsOn(actor, object);
    const previouslyInside = previousPoint && standsOn({ ...previousPoint, size: actor.size }, object);
    if (inside === Boolean(previouslyInside)) continue;
    const event = inside ? 'enter' : 'leave';
    if (object.trigger) {
      if (fireObjectTrigger(state, map, object, event)) {
        interrupted = true;
        if (!object.hidden && !actor.hidden) tell(state, `${actor.name} triggers ${object.name}.`).sightActors = [actor.id];
      }
      continue;
    }
    if (!inside || propType(object.type)?.interaction !== 'trap' || !object.armed) continue;
    interrupted = true;
    object.hidden = false;
    object.armed = false;
    const save = rules.abilityCheck(actor, { ability: 'dex', save: true, dc: object.dc });
    const passed = save.total >= object.dc;
    const label = `${actor.name} · ${object.name}`;
    const roll = passed ? null : rules.rollDice(propType(object.type).damage, { label: 'Trap damage' });
    const damage = rules.applyDamageDefenses(actor, ({'pressure-plate':'bludgeoning','spike-trap':'piercing','bear-trap':'piercing'})[object.type] ?? 'untyped', roll?.total ?? 0);
    const entry = tell(state, `${actor.name} triggers ${object.name}: ${save.total} vs DC ${object.dc}. ${passed ? 'Avoids the trap.' : `${damage} damage.`}`,
      'combat', null, diceEvent(label, { ...save, diceGroups: [...save.diceGroups, ...(roll?.diceGroups ?? [])] }, {
        summary: passed ? `DC ${object.dc} · Trap avoided` : `DC ${object.dc} · ${damage} damage`,
        outcome: passed ? 'success' : 'failure',
      }));
    entry.sightActors = [actor.id];
    if (damage > 0) withVisual(entry, 'hazard', actor);
    hurt(state, actor, damage);
    if (actor.hp === 0) break;
  }
  return interrupted;
}

function validateObjectPosition(state, map, object) {
  const definition = propType(object.type);
  requireGame(definition, 'Choose an object from the library.', 404);
  for (const { x, y } of propTiles(object)) {
    requireGame(acceptsProp(map, x, y, definition.bridge), 'The object needs compatible ground across its footprint.', 409);
    requireGame(!(map.objects ?? []).some(existing =>
      existing.id !== object.id && propType(existing.type)?.layer === definition.layer && propCovers(existing, x, y)),
      'That layer already has an object on this tile.', 409);
    if (propBlocks(object)) {
      requireGame(!occupied(state, map.id, x, y) && (map.spawn.x !== x || map.spawn.y !== y),
        'Keep occupied squares and the party spawn clear.', 409);
    }
  }
}

function shortText(value, limit, label) {
  requireGame(typeof value === 'string', `Enter ${label} as text.`);
  return value.trim().slice(0, limit);
}

function paintTerrain(state, map, data, tiles, strict) {
  requireGame(TILE_TYPES.includes(data.tile), 'Unknown terrain type.');
  let changed = false;
  for (const point of tiles) {
    const { x, y } = coordinates(map, point?.x, point?.y);
    const previous = map.tiles[y][x];
    if (previous === data.tile) continue;
    map.tiles[y][x] = data.tile;
    const overlapping = (map.objects ?? []).filter(object => propCovers(object, x, y));
    const stillWalkable = isWalkable(map, x, y);
    const beforeWasObject = overlapping.some(propBlocks);
    const unavailable = overlapping.some(object => !acceptsProp(map, x, y, propType(object.type)?.bridge))
      || (!stillWalkable && !beforeWasObject && (occupied(state, map.id, x, y)
        || (map.spawn.x === x && map.spawn.y === y)));
    if (unavailable) {
      map.tiles[y][x] = previous;
      if (strict) throw new GameError('Move the object, creature, or party spawn before blocking this square.', 409);
    } else {
      changed = true;
    }
  }
  return changed;
}

function attackStyle(profile) {
  if (profile.mode === 'ranged' && /(?:^|-)ray(?:-|$)/i.test(profile.id)) return 'ray';
  if (profile.mode === 'ranged') return 'projectile';
  if (/(?:bite|beak|fang)/i.test(profile.id)) return 'bite';
  if (/(?:unarmed|fist|slam|claw|talon|kick|hoof|tentacle|pseudopod|ram)/i.test(profile.id)) return 'unarmed';
  const type = profile.damage[0]?.type;
  if (type === 'piercing') return 'thrust';
  return type === 'bludgeoning' ? 'bash' : 'slash';
}

function defeatedBy(target, damage) {
  return target.hp > 0 && (damage ?? 0) >= target.hp + (target.temporaryHp ?? 0);
}

function advantageValue(value) {
  if (value === 1 || value === 'advantage') return 1;
  if (value === -1 || value === 'disadvantage') return -1;
  return 0;
}

function attackAdvantage(state, actor, target, requested, melee, effects = {}) {
  const conditions = target.conditions ?? [];
  const attackerConditions = actor.conditions ?? [];
  const map = findMap(state, actor.mapId);
  const stealth = stealthScene(state, map);
  const close = distance(map, actor, target) <= 5;
  const obscured = spellAreasFor(state, map).some(area => area.obscurement || area.wall);
  const threatened = !melee && state.actors.some((other) => (
    !other.hidden && (!other.stealth || stealth.detects(actor, other))
      && other.hp > 0 && other.id !== actor.id && other.mapId === actor.mapId
      && isAlly(actor, other) === false && distance(map, actor, other) <= 5
      && (!obscured || creatureInSight(state, map, actor, other))
  ));
  const positive = advantageValue(requested) === 1 || effects.advantage
    || conditions.some((condition) => ['blinded', 'restrained', 'paralyzed', 'stunned', 'unconscious'].includes(condition))
    || (conditions.includes('prone') && close) || attackerConditions.includes('invisible')
    || (actor.stealth && !stealth.detects(target, actor))
    || (obscured && visibleTo(state, map, target).spellBlocks(actor));
  const negative = advantageValue(requested) === -1 || threatened || effects.disadvantage
    || (attackerConditions.includes('grappled') && actor.grapple?.sourceId !== target.id)
    || (conditions.includes('prone') && !close) || Boolean(target.dodging) || conditions.includes('invisible')
    || (target.stealth && !stealth.detects(actor, target))
    || (obscured && visibleTo(state, map, actor).spellBlocks(target))
    || attackerConditions.some((condition) => ['blinded', 'frightened', 'poisoned', 'prone', 'restrained'].includes(condition));
  return { advantage: Boolean(positive), disadvantage: Boolean(negative) };
}

function isAlly(actor, target) {
  return (actor.kind === 'enemy' && !actor.companionOwnerId) === (target.kind === 'enemy' && !target.companionOwnerId);
}

function confirmAttack(session, actor, target, data) {
  requireGame(session.role !== 'player' || !needsAttackConfirmation(actor, target) || data.confirmNonHostile === true,
    'Confirm before attacking a non-hostile creature.', 409);
}

function updateHp(state, actor, value) {
  const previous = actor.hp;
  actor.hp = Math.max(0, Math.min(actor.maxHp, value));
  if (actor.kind !== 'player') return;
  if (previous > 0 && actor.hp === 0) {
    delete actor.rage;
    actor.deathSaves = { successes: 0, failures: 0, stable: false, dead: false };
    tell(state, `${actor.name} falls unconscious.`, 'combat').sightActors = [actor.id];
  }
  if (actor.hp > 0) {
    delete actor.deathSaves;
    delete actor.ghostSpectator;
  }
  if (actor.rage && !rules.canRage(actor)) delete actor.rage;
}

function hurt(state, target, amount, critical = false, privateTo = null) {
  if (!amount) return;
  const absorbed = Math.min(target.temporaryHp ?? 0, amount);
  if (absorbed) target.temporaryHp -= absorbed;
  const net = amount - absorbed;
  const previous = target.hp;
  if (net) updateHp(state, target, previous - net);
  const saves = target.deathSaves;
  if (net && saves && previous === 0 && !saves.dead) {
    saves.stable = false;
    saves.failures += critical ? 2 : 1;
  }
  if (saves && !saves.dead && (saves.failures >= 3 || net - previous >= target.maxHp)) {
    saves.dead = true;
    tell(state, `${target.name} dies.`, 'combat').sightActors = [target.id];
  }
  if (target.concentration) {
    const dc = Math.min(30, Math.max(10, Math.floor(amount / 2)));
    const check = target.hp > 0 ? rules.abilityCheck(target, { ability: 'con', save: true, dc }) : null;
    const passed = check && check.total >= dc;
    const dice = check && diceEvent(`${target.name} · Concentration`, check, {
      summary: `DC ${dc} · ${passed ? 'Maintained' : 'Lost'}`,
    });
    if (passed) {
      tell(state, `${target.name} maintains concentration (${check.total} vs DC ${dc}).`, 'magic', privateTo, dice).sightActors = [target.id];
    } else {
      tell(state, `${target.name} loses concentration on ${target.concentration}.`, 'magic', privateTo, dice ?? undefined).sightActors = [target.id];
      endConcentration(state, target);
    }
  }
}

function heal(state, target, amount) {
  requireGame(!target.deathSaves?.dead, 'That creature has died. Ask the Dungeon Master to resolve resurrection.', 409);
  updateHp(state, target, target.hp + amount);
}

function currentSpeed(actor, combat, flying = isAirborne(actor), swimming = false) {
  const slowed = combat?.mastery?.slow.some(({ target }) => target === actor.id);
  if (actor.conditions?.some((condition) => ['grappled', 'restrained'].includes(condition))
    || (actor.kind === 'player' && rules.carryingLoad(actor).overloaded)) return 0;
  const speed = Math.max(0, (flying ? flightSpeed(actor) : swimming ? rules.swimmingSpeed(actor) : actor.speed) - (slowed ? 10 : 0));
  return actor.guardianSlow ? Math.floor(speed / 2) : speed;
}

function movementUsed(actor, combat) {
  const speed = currentSpeed(actor, combat);
  // Recover the available budget from a save made before the encounter tracked movement by mode.
  const dashes = combat.movementDashes ?? Number(speed > 0 && combat.movement > speed);
  const spent = combat.movementSpent ?? Math.max(0, speed * (1 + dashes) - combat.movement);
  return { spent, dashes };
}

function remainingMovement(actor, combat, flying = isAirborne(actor), swimming = false) {
  const { spent, dashes } = movementUsed(actor, combat);
  return Math.max(0, currentSpeed(actor, combat, flying, swimming) * (1 + dashes) - spent);
}

function nativeSwimAt(map, actor, point = actor) {
  return rules.swimmingSpeed(actor) > 0 && swimmingAt(map, { ...actor, ...point });
}

function movementAt(map, actor, combat, point = actor) {
  const flying = isAirborne(actor) || isAirborne(point);
  const swimming = !flying && nativeSwimAt(map, actor, point);
  return combat ? remainingMovement(actor, combat, flying, swimming) : currentSpeed(actor, null, flying, swimming);
}

function groundTravelOptions(actor, difficult) {
  return { size: actor.size, prone: actor.conditions?.includes('prone'), difficult, swim: true,
    nativeSwim: rules.swimmingSpeed(actor) > 0 };
}

function groundMovementBlocked(state, map, actor, x, y) {
  return groundObstructed(state, map, { x, y, size: actor.size }, actor.id);
}

function groundStep(state, map, actor, from, to, allowBlockedStart = false) {
  const blocked = (x, y) => groundMovementBlocked(state, map, actor, x, y);
  if (blocked(to.x, to.y)) return false;
  if (gridWidth(actor) > 1 && from.x !== to.x && from.y !== to.y && (blocked(to.x, from.y) || blocked(from.x, to.y))) return false;
  return canTraverse(map, from, to, { fromSeat: allowBlockedStart || Boolean(actor.seatedAt), size: actor.size, swim: true });
}

function flightOptions(state, map, actor) {
  return { size: actor.size, airspace: describeAirspace(map), occupied: point => sameLevelOccupied(state, map, point, actor.id) };
}

function routeMovement(map, actor, path, difficult) {
  const result = { cost: 0, difficult: 0, climbing: 0, elevation: 0, crawling: 0, swimming: 0 };
  if (isAirborne(actor)) {
    const extra = 5 * path.filter(tile => difficultFlightTile(map, tile, actor.size, difficult)).length;
    return { ...result, cost: path.length * flightMovementCost() + extra, difficult: extra };
  }
  const options = groundTravelOptions(actor, difficult);
  for (const [index, point] of path.entries()) {
    const step = stepMovement(map, path[index - 1] ?? actor, point, options);
    for (const key of Object.keys(result)) result[key] += step[key];
  }
  return result;
}

function planMove(state, map, actor, destination, {
  directStep = false, remaining = Infinity, now = gameplayTime(), combat = null, difficult = difficultSpellTiles(state, map, null, actor.altitude),
} = {}) {
  const flying = isAirborne(actor);
  let path = directStep ? [{ ...destination, ...(flying ? { altitude: actor.altitude } : {}) }]
    : flying ? findFlightPath(map, actor, destination, { ...flightOptions(state, map, actor), difficult })
      : findPath(map, actor, destination, (x, y) => groundMovementBlocked(state, map, actor, x, y), Boolean(actor.seatedAt), groundTravelOptions(actor, difficult));
  if (!directStep && !flying && combat && rules.swimmingSpeed(actor) > 0) {
    const options = groundTravelOptions(actor, difficult);
    const occupied = (x, y) => groundMovementBlocked(state, map, actor, x, y);
    const legal = findPath(map, actor, destination, occupied, Boolean(actor.seatedAt), {
      ...options, allowCost: (point, cost) => cost <= movementAt(map, actor, combat, point),
    });
    if (legal.length) path = legal;
  }
  const planned = routeMovement(map, actor, path, difficult);
  if (!path.length || directStep || flying || planned.cost > remaining) return { path, ...planned };
  const drift = staggerStep(actor, path[0], actor.drunkUntil, now);
  if (drift !== path[0] && groundStep(state, map, actor, actor, drift) && (!path[1] || groundStep(state, map, actor, drift, path[1]))) {
    const staggered = [drift, ...path.slice(1)];
    const movement = routeMovement(map, actor, staggered, difficult);
    if (movement.cost <= remaining) return { path: staggered, ...movement };
  }
  return { path, ...planned };
}

function knownMovement(state, map, actor, viewer = actor) {
  const field = visionActive(state, map) ? visibleTo(state, map, actor) : null;
  const ownerField = field && viewer !== actor ? visibleTo(state, map, viewer) : null;
  const known = field ? projectVision(state, map, actor, field) : { ...map };
  const seen = (x, y) => (!field || field.at(x, y) >= SIGHT.darkvision) && (!ownerField || ownerField.at(x, y) >= SIGHT.darkvision);
  if (field) known.tiles = map.tiles.map((row, y) => row.map((tile, x) => seen(x, y) ? tile : 'void'));
  known.objects = (map.objects ?? []).filter(object => !object.hidden && (!field || field.canSee(object)) && (!ownerField || ownerField.canSee(object)));
  const stealth = stealthScene(state, map);
  return {
    map: known,
    state: { actors: state.actors.filter(other => other.mapId === map.id && actorVisible(state, map, actor, other, field, stealth)
      && (viewer === actor || actorVisible(state, map, viewer, other, ownerField, stealth))) },
    difficult: difficultSpellTiles(state, map, field && (point => field.canSee(point)), actor.altitude),
    canSee: point => spaceTiles({ ...point, size: actor.size }).every(({ x, y }) => seen(x, y)),
  };
}

function movementTraversal(state, map, actor, difficult, allowCost) {
  const flying = isAirborne(actor);
  if (flying) {
    const air = flightOptions(state, map, actor);
    return {
      path: (from, to) => findFlightPath(map, from, to, { ...air, difficult }),
      reachable: budget => reachableFlight(map, actor, budget, { ...air, difficult }),
      allows: (from, to) => canFlyStep(map, from, to, air),
      extra: 0,
    };
  }

  const dragged = heldCreature(state, actor);
  const extra = dragged ? dragExtra(actor, dragged) : 0;
  const others = dragged ? { actors: state.actors.filter(other => other.id !== dragged.id) } : state;
  const companionScene = dragged ? { actors: others.actors.filter(other => other.id !== actor.id) } : undefined;
  const occupied = (x, y) => groundMovementBlocked(others, map, actor, x, y);
  const pairAllows = dragged ? (from, to) => {
    const moving = { ...actor, ...from };
    const companion = { ...dragged, x: dragged.x + from.x - actor.x, y: dragged.y + from.y - actor.y,
      seatedAt: from.x === actor.x && from.y === actor.y ? dragged.seatedAt : undefined };
    const next = dragPoint(map, moving, companion, to);
    // The mover must stay clear of the companion's current space, including
    // side steps for large diagonal moves.
    const overlaps = (x, y) => spacesOverlap({ x, y, size: actor.size }, companion);
    return next && !overlaps(to.x, to.y)
      && !(gridWidth(actor) > 1 && from.x !== to.x && from.y !== to.y && (overlaps(to.x, from.y) || overlaps(from.x, to.y)))
      && groundStep(companionScene, map, companion, companion, next);
  } : undefined;
  const options = { ...groundTravelOptions(actor, difficult), allowStep: pairAllows, extra, allowCost };
  return {
    path: (from, to, checkCost) => findPath(map, from, to, occupied, Boolean(from.seatedAt),
      checkCost ? { ...options, allowCost: checkCost } : options),
    reachable: budget => reachableGround(map, actor, budget, occupied, Boolean(actor.seatedAt), options),
    allows: (from, to) => groundStep(others, map, { ...actor, seatedAt: from.seatedAt }, from, to)
      && (!pairAllows || pairAllows(from, to)),
    extra,
  };
}

function orderedMovement(geometry, actor, points, combat = null) {
  const { map, state, difficult, canSee } = geometry;
  const traversal = movementTraversal(state, map, actor, difficult);
  const path = [];
  const segments = [];
  let from = actor;
  let cumulative = 0;
  for (const point of points) {
    if (!canSee(point)) return { status: 'unseen', path, segments, invalidSegment: segments.length + 1 };
    const preferred = !isAirborne(actor) && rules.swimmingSpeed(actor) > 0
      ? traversal.path(from, point, (at, cost) => cumulative + cost <= movementAt(map, actor, combat, at)) : [];
    const leg = preferred.length ? preferred : traversal.path(from, point);
    if (!leg.length) return { status: 'blocked', path, segments, invalidSegment: segments.length + 1 };
    const cost = routeMovement(map, from, leg, difficult).cost + leg.length * traversal.extra;
    cumulative += cost;
    path.push(...leg);
    segments.push({ ...point, cost, cumulative, step: path.length });
    from = { ...from, ...leg.at(-1), seatedAt: undefined };
  }
  const movement = routeMovement(map, actor, path, difficult);
  return { status: path.length ? 'ready' : 'here', path, segments, ...movement,
    dragging: path.length * traversal.extra, cost: cumulative };
}

function readWaypoints(map, points) {
  requireGame(Array.isArray(points) && points.length <= MAX_MOVEMENT_WAYPOINTS, `Choose up to ${MAX_MOVEMENT_WAYPOINTS} waypoints.`);
  return points.map(point => coordinates(map, point?.x, point?.y));
}

function movementPreviewBudget(actor, combat, map) {
  const ownTurn = combat.activeId === actor.id;
  const active = ownTurn ? combat : null;
  const speed = currentSpeed(actor, active, isAirborne(actor), nativeSwimAt(map, actor));
  const immobile = actor.hp <= 0 || Boolean(incapacitated(actor)) || speed === 0;
  return { ownTurn, immobile, remaining: immobile ? 0 : movementAt(map, actor, active) };
}

function routeBudget(map, actor, combat, path, difficult, extra = 0) {
  let cost = 0, previous = actor;
  const options = groundTravelOptions(actor, difficult);
  for (const point of path) {
    cost += (isAirborne(actor) ? flightMovementCost(difficultFlightTile(map, point, actor.size, difficult))
      : stepCost(map, previous, point, options)) + extra;
    if (cost > movementAt(map, actor, combat, point)) return false;
    previous = point;
  }
  return true;
}

function previewPlannedMovement(state, session, map, combat, actor, data) {
  requireGame(combat.order.some(turn => turn.id === actor.id), 'Join the encounter to plan movement.', 409);
  const points = readWaypoints(map, data.waypoints ?? []);
  if (data.x !== undefined || data.y !== undefined) points.push(coordinates(map, data.x, data.y));
  const { ownTurn, immobile, remaining } = movementPreviewBudget(actor, combat, map);
  const geometry = movementGeometry(state, session, map, actor);
  const result = orderedMovement(geometry, actor, points, ownTurn ? combat : null);
  const budgetCombat = ownTurn ? combat : null;
  const rate = result.path?.length ? movementAt(geometry.map, actor, budgetCombat, result.path.at(-1)) : remaining;
  const fitsBudget = !immobile && routeBudget(geometry.map, actor, budgetCombat, result.path ?? [], geometry.difficult,
    heldCreature(geometry.state, actor) ? dragExtra(actor, heldCreature(geometry.state, actor)) : 0);
  return { ...result, revision: state.revision, turnId: ownTurn ? combat.turnId ?? null : null, ownTurn, remaining: rate, fitsBudget, immobile,
    paused: Boolean(combat.reaction), flying: isAirborne(actor), staggering: !isAirborne(actor) && actor.drunkUntil > Date.now() };
}

function movementGeometry(state, session, map, actor) {
  return session.role === 'player' ? knownMovement(state, map, actor, movementViewer(state, session, actor))
    : { state, map, difficult: difficultSpellTiles(state, map, null, actor.altitude), canSee: () => true };
}

export function previewMovementRange(state, session, data) {
  requireGame(pauseAllows(session, state.gamePaused === true, 'previewMovement'), 'Gameplay is paused.', 409);
  requireGame(!session.previewActorId, 'Exit player preview to check movement range.', 409);
  const actor = controlledCreature(state, session, data.actorId);
  const map = findMap(state, actor.mapId);
  const combat = encounterAt(state, map.id);
  requireGame(combat?.order.some(turn => turn.id === actor.id) && map.travel?.startedAt == null, 'Join the encounter to check movement range.', 409);
  const geometry = movementGeometry(state, session, map, actor);
  const { ownTurn, remaining } = movementPreviewBudget(actor, combat, map);
  const budgetCombat = ownTurn ? combat : null;
  const swimBudget = !isAirborne(actor) && rules.swimmingSpeed(actor) > 0 && actor.hp > 0 && !incapacitated(actor)
    ? budgetCombat ? remainingMovement(actor, budgetCombat, false, true) : currentSpeed(actor, null, false, true) : 0;
  const walkBudget = !isAirborne(actor) && actor.hp > 0 && !incapacitated(actor)
    ? budgetCombat ? remainingMovement(actor, budgetCombat, false) : currentSpeed(actor, null, false) : remaining;
  const budget = Math.max(walkBudget, swimBudget);
  const tiles = budget > 0 ? movementTraversal(geometry.state, geometry.map, actor, geometry.difficult,
    (point, cost) => cost <= movementAt(geometry.map, actor, budgetCombat, point)).reachable(budget).filter(geometry.canSee) : [];
  return { revision: state.revision, ownTurn, remaining, tiles, flying: isAirborne(actor) };
}

function commitPlannedMovement(state, session, actor, map, combat, data) {
  requireGame(combat && map.travel?.startedAt == null, 'Plan movement during combat.', 409);
  requireGame(data.previewRevision === state.revision && data.turnId === (combat.turnId ?? null),
    'The turn or map changed. Review the movement plan again.', 409);
  const points = readWaypoints(map, data.waypoints);
  requireGame(points.length > 0, 'Choose a waypoint.');
  const geometry = movementGeometry(state, session, map, actor);
  const known = orderedMovement(geometry, actor, points, combat);
  const extra = heldCreature(state, actor) ? dragExtra(actor, heldCreature(state, actor)) : 0;
  requireGame(known.status === 'ready' && routeBudget(geometry.map, actor, combat, known.path, geometry.difficult, extra),
    'Choose a reachable route within your remaining movement.', 409);

  const difficult = difficultSpellTiles(state, map, null, actor.altitude);
  const actual = movementTraversal(state, map, actor, difficult);
  const valid = path => path.every((point, index) => actual.allows(path[index - 1] ?? actor, point))
    && routeBudget(map, actor, combat, path, difficult, actual.extra);
  requireGame(valid(known.path), 'That route is unavailable. Choose another path.', 409);

  let path = known.path;
  // Tipsy movement can sway on the first step while still passing through
  // every confirmed waypoint.
  if (!isAirborne(actor) && known.segments[0].step > 1) {
    const drift = staggerStep(actor, path[0], actor.drunkUntil, gameplayTime());
    const staggered = [drift, ...path.slice(1)];
    if (drift !== path[0] && valid(staggered)) path = staggered;
  }
  return walkPath(state, combat, map, actor, path, { reportBlockedDrag: true });
}

export function previewMovement(state, session, data, { now = Date.now() } = {}) {
  requireGame(pauseAllows(session,state.gamePaused===true,'previewMovement'),'Gameplay is paused.',409);
  requireGame(!session.previewActorId, 'Exit player preview to plan movement.', 409);
  const actor = controlledCreature(state, session, data.actorId);
  const map = findMap(state, actor.mapId);
  const combat = encounterAt(state, map.id);
  requireGame(combat && !map.travel?.startedAt, 'Movement previews are available during combat.', 409);
  if (data.plan === true) return previewPlannedMovement(state, session, map, combat, actor, data);
  const destination = coordinates(map, data.x, data.y);
  const ownTurn = combat.activeId === actor.id;
  const immobile = actor.hp <= 0 || Boolean(incapacitated(actor)) || currentSpeed(actor, ownTurn ? combat : null, isAirborne(actor), nativeSwimAt(map, actor)) === 0;
  const remaining = ownTurn ? immobile ? 0 : movementAt(map, actor, combat, destination) : null;
  const budget = remaining ?? Infinity;
  const common = {
    revision: state.revision, remaining, paused: Boolean(combat.reaction), immobile,
    flying: isAirborne(actor), staggering: !isAirborne(actor) && actor.drunkUntil > now,
  };
  if (actor.x === destination.x && actor.y === destination.y) return { ...common, status: 'here', cost: 0, path: [] };

  if (session.role === 'player') {
    const known = knownMovement(state, map, actor, movementViewer(state, session, actor));
    if (!known.canSee(destination)) return { ...common, status: 'unseen' };
    const perceived = planMove(known.state, known.map, actor, destination, { remaining: budget, now, combat: ownTurn ? combat : null, difficult: known.difficult });
    if (!perceived.path.length) return { ...common, status: 'blocked' };
    const actual = planMove(state, map, actor, destination, { remaining: budget, now, combat: ownTurn ? combat : null });
    // A difference can involve hidden actors or tiles. Keep the undisclosed route off the client.
    if (JSON.stringify(perceived) !== JSON.stringify(actual)) return { ...common, status: 'uncertain' };
    return { ...common, status: 'ready', ...actual,
      ...(ownTurn ? { fitsBudget: routeBudget(known.map, actor, combat, perceived.path, known.difficult) } : {}) };
  }

  const plan = planMove(state, map, actor, destination, { remaining: budget, now, combat: ownTurn ? combat : null });
  return plan.path.length ? { ...common, status: 'ready', ...plan,
    ...(ownTurn ? { fitsBudget: routeBudget(map, actor, combat, plan.path, difficultSpellTiles(state, map, null, actor.altitude)) } : {}) } : { ...common, status: 'blocked' };
}

function groundSpellCells(map, tiles) {
  return tiles.filter(tile => hasSpellSurface(map, tile.x, tile.y))
    .map(tile => ({ ...tile, elevation: elevationAt(map, tile.x, tile.y) }));
}

function ritualCast(state, actor, spell, data) {
  const ritual = actor.spellRitual;
  if (data.ritualId === undefined) {
    requireGame(!ritual, 'Finish or cancel your ritual before casting another spell.', 409);
    return false;
  }
  requireGame(spell.custom && spell.ritual && ritual?.id === data.ritualId && ritual.spellId === spell.id
    && ritual.mapId === actor.mapId && actor.concentrationId === ritual.id,
  'That ritual is unavailable. Start it again from the spellbook.', 409);
  requireGame(!encounterAt(state, actor.mapId) && ritual.readyAt <= gameplayTime(),
    'The ritual needs ten minutes of uninterrupted casting outside combat.', 409);
  return true;
}

function cleanSpellRituals(state) {
  const active = new Set(state.actors.map(actor => actor.id));
  const actors = [...state.actors, ...(state.outOfPlay ?? []),
    ...Object.values(state.playerAccounts ?? {}).flatMap(account => account.inactiveCharacters ?? [])];
  for (const actor of actors) {
    const ritual = actor.spellRitual;
    if (!ritual) continue;
    if (actor.concentrationId !== ritual.id) {
      delete actor.spellRitual;
      continue;
    }
    const map = state.maps.find(map => map.id === ritual.mapId);
    if (!active.has(actor.id) || actor.mapId !== ritual.mapId || !map || map.travel?.startedAt != null || encounterAt(state, ritual.mapId)
      || actor.hp <= 0 || incapacitated(actor) || rules.isRaging(actor) || actor.shortRest?.status === 'pending'
      || !(actor.knownSpellIds?.includes(ritual.spellId) || actor.spellIds?.includes(ritual.spellId))) endConcentration(state, actor);
  }
}

function commitCastCosts(state, actor, prepared) {
  rules.commitSpellCosts(actor, prepared);
  if (prepared.ritual) endConcentration(state, actor);
}

function prepareAreaCast(state, session, data) {
  const actor = controlled(state, session, data.actorId);
  liveActor(actor);
  let spell = rules.spellFor(actor, data.spellId);
  requireGame(isAreaSpell(spell), 'Choose a supported area spell.', 404);
  const map = findMap(state, actor.mapId);
  requireGame(data.mapId === undefined || data.mapId === map.id, 'Choose a point on the caster’s map.', 409);
  requireGame(map.travel?.startedAt == null, 'Pause the journey before casting a spell.', 409);
  if (spell.type === 'persistent-area') {
    requireGame(!map.travel, 'Persistent areas require a static scene.', 409);
    requireGame((state.spellAreas?.length ?? 0) < MAX_SPELL_AREAS, 'End an existing spell area before placing another.', 409);
  }
  const ritual = ritualCast(state, actor, spell, data);
  const resource = spell.castingTime?.toLowerCase().includes('bonus action') ? 'bonus' : 'action';
  const combat = turnFor(state, actor, resource);
  requireGame(resource === 'bonus' || !combat?.surgeAction, 'Action Surge cannot be used for the Magic action.', 409);
  requireGame(!combat || !combat.spellSlotSpent || spell.level === 0, 'You already expended a spell slot this turn.', 409);
  const field = session.role !== 'dm' && visionActive(state, map) ? visibleTo(state, map, actor) : null;
  let prepared;
  try {
    prepared = rules.prepareSpell(actor, actor, spell.id, { slotLevel: data.slotLevel, ritual });
  } catch (error) {
    throw new GameError(error.message, 409);
  }
  const radius = obscurementRadius(spell.id, prepared.slot);
  if (radius) spell = { ...spell, area: { ...spell.area, size: radius } };
  const point = spell.id === 'spirit-guardians' ? actorPosition(actor) : coordinates(map, data.point?.x, data.point?.y);
  const context = { actor, spell, map, combat, resource, prepared, field, point, radius };
  if (spell.id === 'wall-of-fire') {
    const wall = planFireWall(map, actor, point, data.wall, field && (tile => field.canSee(tile)));
    return { ...context, ...wall, shape: { origin: point, range: spell.range }, tiles: () => wall.cells ?? [] };
  }
  if (spell.id === 'spirit-guardians') {
    const ids = data.guardianExempt ?? [];
    const damageType = data.guardianDamage ?? 'radiant';
    requireGame(Array.isArray(ids) && ids.length <= 240 && new Set(ids).size === ids.length
      && ['radiant', 'necrotic'].includes(damageType), 'Choose a valid set of creatures and damage type.');
    const scene = knownCoverGeometry(state, map, actor, session, field);
    requireGame(ids.every(id => scene.actors.some(other => other.id === id && canBeAffected(other))), 'Select visible creatures to spare.', 409);
    return { ...context, guardians: { exempt: ids, damageType }, shape: { origin: point, range: 15 }, tiles: () => guardianCells(map, actor) };
  }
  if ((spell.custom || radius) && !spell.area.direction && field && !field.canSee(point)) {
    return { ...context, reason: 'Choose a tile the caster can see.' };
  }
  if (spell.type === 'dispel-area') return { ...context, ...planAreaDispel(state, context) };
  const webPlacement = { placement: data.webPlacement, height: data.webHeight };
  const plan = spell.id === 'web' ? planWeb(map, actor, spell, point, webPlacement) : planSpellArea(map, actor, spell, point);
  const outOfSight = !spell.area.direction && field && !field.canSee(point);
  const reason = outOfSight && plan.reason ? 'The spell cannot reach that point.' : plan.reason;
  return { ...plan, ...context, reason, outOfSight, webPlacement };
}

function planAreaDispel(state, { actor, spell, map, field, point }) {
  const airspace = describeAirspace(map);
  const origins = spaceTiles(actor).map(tile => ({ ...tile, altitude: actor.altitude }));
  const choices = spellAreasFor(state, map).flatMap(area => {
    const candidates = area.guardians ? guardianCells(map, state.actors.find(a => a.id === area.sourceId))
      : area.obscurement ? [obscurementSurfaceCell(map, area, point.x, point.y, airspace)] : area.cells;
    const cell = candidates.find(cell => {
      if (!cell || cell.x !== point.x || cell.y !== point.y) return false;
      const at = spellCellPosition(map, cell);
      return (!field || field.canSee(at) || (area.obscurement || area.wall) && field.canSeeVeil(at, area.id))
        && origins.some(from => distance(map, from, at) <= spell.range
          && hasLineOfSight(map, from, at, { fromSeat: true, airspace, checkRoofs: true }));
    });
    return cell ? [{ id: area.id, name: spellAreaName(area), level: cell.elevation, cell }] : [];
  });
  return { choices, reason: choices.length ? undefined : 'Choose a visible spell area within range.' };
}

export function previewAreaSpell(state, session, data) {
  requireGame(pauseAllows(session,state.gamePaused===true,'previewAreaSpell'),'Gameplay is paused.',409);
  requireGame(!session.previewActorId, 'Exit player preview before casting a spell.', 409);
  const plan = prepareAreaCast(state, session, data);
  const { actor, spell, map, field, point, reason, shape, outOfSight } = plan;
  if (spell.type === 'dispel-area') return {
    revision: state.revision, range: spell.range, reason, choices: plan.choices, tiles: plan.choices.map(choice => choice.cell), targets: [],
  };
  const common = { revision: state.revision, range: shape?.range ?? (spell.area.direction ? spell.area.size : spell.range),
    distance: outOfSight ? null : shape?.distance ?? null, ...(plan.radius ? { radius: plan.radius } : {}) };
  if (reason) return { ...common, reason, tiles: [], targets: [] };
  const known = knownCoverGeometry(state, map, actor, session, field);
  if (isDamagingArea(spell.id)) {
    const cells = plan.tiles().filter(cell => !field || field.canSee(spellCellPosition(map, cell)));
    const area = { wall: plan.wall, guardians: plan.guardians, cells };
    const targets = known.actors.filter(other => canBeAffected(other) && (plan.wall
      ? wallTouches(map, area, other) : guardianTouches(map, area, actor, other)))
      .map(other => ({ id: other.id, name: other.name, friendly: isAlly(actor, other) }));
    return { ...common, tiles: cells, targets, ...(plan.wall ? {
      hotTiles: wallHeatTiles(map, area, field && (tile => field.canSee(tile))),
    } : {}) };
  }
  const preview = known.map === map ? plan : spell.id === 'web' ? planWeb(known.map, actor, spell, point, plan.webPlacement)
    : planSpellArea(known.map, actor, spell, point);
  const targets = [], blocked = [];
  const groundZone = spell.custom && spell.type === 'persistent-area';
  const planned = preview.tiles?.() ?? [];
  const tiles = (groundZone ? groundSpellCells(known.map, planned) : planned)
    .filter(tile => !field || field.canSee(tile.elevation === undefined ? tile : spellCellPosition(map, tile)));
  if (groundZone && !tiles.length) return { ...common, reason: 'Choose an area with an open ground surface.', tiles, targets };
  if (plan.radius) return { ...common, tiles, targets, blocked };
  for (const other of known.actors) {
    if (spell.type === 'persistent-area') {
      if (canBeAffected(other) && (spell.id === 'web' || groundZone ? atSpellArea(map, other, { spellId: spell.id, cells: tiles })
        : !isAirborne(other) && spaceTiles(other).some(tile => tiles.some(cell => cell.x === tile.x && cell.y === tile.y)))) {
        targets.push({ id: other.id, name: other.name, friendly: isAlly(actor, other) });
      }
      continue;
    }
    const cover = preview.cover?.(other, known.actors);
    if (cover == null) continue;
    const candidate = { id: other.id, name: other.name, friendly: isAlly(actor, other) };
    if (cover === 'total') blocked.push(candidate);
    else targets.push(spell.type === 'area-save' && spell.save === 'dex' && COVER_BONUSES[cover] ? { ...candidate, cover } : candidate);
  }
  return { ...common, tiles, targets, blocked, collapse: preview.collapse };
}

function pushFromArea(state, map, actor, source, fallback, feet) {
  const dx = actor.x - source.x, dy = actor.y - source.y;
  const direction = dx || dy ? Math.atan2(dy, dx) : Math.atan2(fallback.y, fallback.x);
  const angle = Math.round(direction / (Math.PI / 4)) * (Math.PI / 4);
  const sx = Math.round(Math.cos(angle)), sy = Math.round(Math.sin(angle));
  const path = Array.from({ length: feet / 5 }, (_, index) => ({
    x: actor.x + sx * (index + 1), y: actor.y + sy * (index + 1),
    ...(isAirborne(actor) ? { altitude: actor.altitude } : {}),
  }));
  walkPath(state, null, map, actor, path, { forced: true });
}

function castAreaSpell(state, session, data, actor, spell) {
  if (data.targetOverrides !== undefined) requireGame(session.role === 'dm', 'Only the Dungeon Master can override an area’s targets.', 403);
  const persistent = spell.type === 'persistent-area';
  const dispel = spell.type === 'dispel-area';
  requireGame(!(persistent || dispel) || data.targetOverrides === undefined, 'Choose the spell area on the map.');
  const legacy = !spell.custom && !persistent && !dispel && !data.point && data.targetId && !spell.area.direction;
  const target = legacy ? targetFor(state, session, actor, data.targetId) : null;
  const plan = prepareAreaCast(state, session, target ? { ...data, point: target } : data);
  requireGame(!plan.reason, plan.reason, 409);
  const { map, combat, resource, prepared, field, shape, radius } = plan;
  const obscurement = radius ? { ...shape.origin, elevation: elevationAt(map, shape.origin.x, shape.origin.y), radius } : undefined;
  const choice = dispel ? plan.choices.find(option => option.id === data.areaId) : undefined;
  requireGame(!dispel || choice, 'Choose a spell area to dispel.', 409);
  const planned = dispel ? [choice.cell] : obscurement || plan.guardians ? [] : plan.tiles();
  const cells = persistent && spell.custom ? groundSpellCells(map, planned) : planned;
  requireGame(!persistent || obscurement || plan.guardians || cells.length > 0, 'Choose an area with an open ground surface.', 409);
  const forced = data.targetOverrides !== undefined;
  let candidates = state.actors;
  if (forced) {
    const ids = data.targetOverrides;
    requireGame(Array.isArray(ids) && ids.length <= state.actors.length && new Set(ids).size === ids.length, 'Choose distinct creatures to affect.');
    candidates = ids.map(id => {
      const other = state.actors.find(candidate => candidate.id === id && candidate.mapId === map.id && canBeAffected(candidate));
      requireGame(other, 'Choose only creatures in this scene.', 404);
      return other;
    });
  }
  const targets = persistent || dispel ? [] : candidates.flatMap(other => {
    const cover = plan.cover(other, state.actors, forced);
    return cover != null && (forced || cover !== 'total') ? [{ other, cover }] : [];
  });
  if (legacy) {
    const known = new Set(knownCoverGeometry(state, map, actor, session, field).actors.map(other => other.id));
    for (const { other } of targets) {
      if (known.has(other.id)) confirmAttack(session, actor, other, data);
    }
  } else requireGame(data.confirmArea === true, 'Preview and confirm the spell before casting.', 409);
  if (spell.custom || obscurement || isDamagingArea(spell.id) || data.previewRevision !== undefined) {
    requireGame(data.previewRevision === state.revision, 'The map changed. Review the updated spell area before casting.', 409);
  }

  commitCastCosts(state, actor, prepared);
  spend(combat, resource);
  if (combat && spell.level > 0) combat.spellSlotSpent = true;
  revealVerbalSpell(actor, spell);
  const strike = {
    mode: 'area', actorId: actor.id, targetId: actor.id, spellId: spell.id, prepared,
    shape: dispel ? { origin: spellCellPosition(map, choice.cell) } : { origin: shape.origin, direction: shape.direction }, cells, point: plan.point,
    areaId: choice?.id, collapse: plan.collapse, obscurement,
    ...(plan.wall ? { damageArea: { wall: plan.wall } } : plan.guardians ? { damageArea: { guardians: plan.guardians } } : {}),
    targetIds: targets.map(({ other }) => other.id),
    targetCovers: Object.fromEntries(targets.filter(({ cover }) => spell.save === 'dex' && COVER_BONUSES[cover])
      .map(({ other, cover }) => [other.id, cover])),
  };
  if(offerCounterspell(state,combat,spell,strike))return;
  finishAreaCast(state,combat,strike);
}

function spellAreaAudience(state, map, caster, point) {
  const limited = visionActive(state, map);
  const stealth = stealthScene(state, map);
  return state.actors.filter(viewer => {
    if (viewer.kind !== 'player' || viewer.mapId !== map.id) return false;
    const sight = limited ? visibleTo(state, map, viewer) : null;
    return actorVisible(state, map, viewer, caster, sight, stealth) && (!sight || sight.canSee(point));
  }).map(viewer => viewer.id);
}

function finishAreaCast(state,combat,strike){
  const actor=findActor(state,strike.actorId),map=findMap(state,actor.mapId),spell=rules.spellFor(actor,strike.spellId);
  const {prepared,shape}=strike;
  if (spell.type === 'dispel-area') {
    const area = spellAreasFor(state, map).find(area => area.id === strike.areaId);
    if (!area) return;
    const level = area.slot ?? catalogEntry('spells', area.spellId)?.level ?? 0;
    const dc = 10 + level;
    const check = level > prepared.slot ? rules.abilityCheck(actor, { ability: prepared.castAbility, dc }) : null;
    const passed = !check || check.total >= dc;
    if (passed) removeSpellArea(state, area);
    spellAreaMessage(state, map, actor, `${actor.name} ${passed ? 'dispels' : 'fails to dispel'} ${spellAreaName(area)}.`,
      check && diceEvent('Dispel Magic', check, { summary: `DC ${dc} · ${passed ? 'Dispelled' : 'Spell remains'}`, outcome: passed ? 'success' : 'failure' }));
    return;
  }
  const targets=strike.targetIds.map(id=>state.actors.find(a=>a.id===id&&a.mapId===map.id)).filter(Boolean);
  if (spell.type === 'persistent-area') {
    const audience = strike.obscurement || strike.damageArea ? spellAreaAudience(state, map, actor, shape.origin) : undefined;
    const area = addSpellArea(state, map, actor, spell, strike.cells, prepared, strike.collapse, strike.obscurement, strike.damageArea);
    if (strike.obscurement) {
      spellAreaMessage(state, map, actor, `${prepared.heading}. Sight is obscured in the area.`).audience = audience;
      return;
    }
    if (strike.damageArea) {
      spellAreaMessage(state, map, actor, `${prepared.heading}. The area persists while you concentrate.`).audience = audience;
      damagingSpellAreas(state, map, { created: area });
      return;
    }
    if (spell.custom) {
      const animation = {
        ...animationLocation('spell', actor, actor), targetId: undefined, to: shape.origin,
        bearing: shape.direction, cells: area.cells, spellId: spell.id, school: spell.school,
        customSpell: true, effectFamily: spell.animation, spellType: spell.type, area: spell.area, targets: [],
      };
      const entry = tell(state, `${prepared.heading}. The area remains active.`, 'magic', null, undefined, animation);
      entry.areaResults = [];
      entry.audience = spellAreaAudience(state, map, actor, shape.origin);
      for (const target of state.actors) if (target.mapId === map.id) customZoneSaves(state, map, target, { only: area });
      return;
    }
    spellAreaMessage(state, map, actor, `${prepared.heading}. ${spell.id === 'web'
      ? 'Sticky strands span the area.' : 'The ground becomes slick.'}`);
    if (spell.id === 'grease') for (const target of state.actors) {
      if (target.mapId === map.id) greaseSave(state, map, target, { only: area });
    }
    return;
  }
  const limited = visionActive(state, map);
  const stealth = stealthScene(state, map);
  const viewers = state.actors.filter(other => other.kind === 'player' && other.mapId === map.id)
    .map(other => ({ other, sight: limited ? visibleTo(state, map, other) : null }));
  const targetCovers = new Map(Object.entries(strike.targetCovers ?? {}));
  const result = rules.resolveSpell(actor, actor, spell.id, { prepared, targets, targetCovers });
  const damageType = spell.damageType ?? 'fire';
  if (damageType === 'fire' && !(spell.custom && !spell.diceCount) && strike.point && spellAreasFor(state, map).some(area => area.spellId === 'web')) {
    const footprint = spellFootprint(map, actor, spell, strike.point);
    const airspace = describeAirspace(map);
    if (footprint) igniteWeb(state, map, cell => footprint.contains(cell.x, cell.y, cell.elevation)
      && hasLineOfSight(map, shape.origin, spellCellPosition(map, cell), { fromSeat: true, airspace, checkRoofs: true }));
  }

  const outcomes = result.targetResults.map((outcome, index) => {
    const creature = targets[index];
    return { ...outcome, creature, id: creature.id,
      seenBy: viewers.filter(({ other, sight }) => actorVisible(state, map, other, creature, sight, stealth)).map(({ other }) => other.id) };
  });
  const animation = {
    ...animationLocation('spell', actor, actor),
    targetId: undefined,
    to: shape.origin,
    bearing: shape.direction, cells: strike.cells, spellId: spell.id, school: spell.school,
    ...(spell.custom ? { customSpell: true, effectFamily: spell.animation } : {}),
    spellType: spell.type, area: spell.area, mode: spell.area.direction ? 'melee' : 'ranged', damageType,
    targets: outcomes.map(({ creature, damage }) => ({
      id: creature.id, ...actorPosition(creature), size: creature.size, hit: damage > 0, defeated: defeatedBy(creature, damage),
    })),
  };
  const savingDice = outcomes.flatMap(({ id, creature, diceGroups, cover }) =>
    diceGroups.map(group => ({ ...group, label: `${creature.name} · ${group.label}${coverCaption(cover, 'DEX save')}`, actorId: id })));
  const dice = diceEvent(`${actor.name} · ${spell.name}`, { diceGroups: [...result.damageDiceGroups, ...savingDice] });
  const entry = tell(state, result.text, 'magic', null, dice, animation);
  if (spell.custom) {
    entry.audience = viewers.filter(({ other, sight }) => actorVisible(state, map, other, actor, sight, stealth)
      && (!sight || sight.canSee(shape.origin))).map(({ other }) => other.id);
  }
  entry.areaResults = outcomes.map(({ id, passed, damage, seenBy }) => ({ id, passed, damage, seenBy }));
  for (const { creature, damage, passed } of outcomes) {
    const previous = state.log.at(-1);
    hurt(state, creature, damage);
    if (spell.push && creature.id !== actor.id && !passed && canBeAffected(creature)) {
      pushFromArea(state, map, creature, shape.origin, shape.direction, spell.push);
    }
    for (const followup of state.log.slice(state.log.indexOf(previous) + 1)) {
      followup.mapId = map.id;
      followup.sightActors = [creature.id];
      if (creature.hidden) followup.dmOnly = true;
    }
  }
  finishSpellConditions(state, actor, spell, prepared, outcomes.map(row => ({ target: row.creature, result: { save: row } })));
  offerRebuke(state,combat,actor,outcomes);
}

function greaseSave(state, map, actor, { from, only } = {}) {
  if (actor.mapId !== map.id || !canBeAffected(actor) || actor.conditions?.includes('prone')
    || actor.conditionImmunities?.includes('prone')) return;
  const area = greaseAt(state, map, actor, { from, only });
  if (!area) return;
  const advantage = actor.dodging && currentSpeed(actor, encounterAt(state, map.id)) > 0 ? 'advantage' : undefined;
  const save = rules.spellSavingThrow(actor, 'dex', area.saveDc, { advantage });
  const passed = Boolean(save && save.total >= area.saveDc);
  if (!passed) {
    actor.conditions = [...(actor.conditions ?? []), 'prone'];
    clearSeat(actor);
  }
  const summary = passed ? 'Keeps footing' : 'Falls prone';
  spellAreaMessage(state, map, actor, `${actor.name} ${passed ? 'keeps their footing' : 'slips and falls prone'} in Grease.`,
    save && diceEvent(`${actor.name} · Grease saving throw`, save, { summary, outcome: passed ? 'success' : 'failure' }));
  return !passed;
}

function spellAreaMessage(state, map, actor, message, dice) {
  const entry = tell(state, message, 'magic', null, dice);
  entry.mapId = map.id;
  entry.sightActors = [actor.id];
  if (actor.hidden) entry.dmOnly = true;
  return entry;
}

function refreshGuardianSpeed(state, map) {
  const guardians = spellAreasFor(state, map).filter(area => area.guardians)
    .map(area => ({ area, source: state.actors.find(actor => actor.id === area.sourceId) }));
  for (const actor of state.actors.filter(actor => actor.mapId === map.id)) {
    if (guardians.some(({ area, source }) => guardianTouches(map, area, source, actor))) actor.guardianSlow = true;
    else delete actor.guardianSlow;
  }
}

function damagingSpellAreas(state, map, { created, actor, from, endTurn, checked = new Set() }) {
  const combat = encounterAt(state, map.id);
  const areas = created ? [created] : spellAreasFor(state, map).filter(area => area.wall || area.guardians);
  const scene = state.actors.filter(actor => actor.mapId === map.id);
  if (areas.some(area => area.guardians) || actor?.guardianSlow) refreshGuardianSpeed(state, map);
  for (const area of areas) {
    const source = scene.find(creature => creature.id === area.sourceId);
    const movingAura = area.guardians && from && actor.id === source?.id;
    const candidates = created || movingAura ? scene : [actor];
    for (const target of candidates) {
      if (!target || !canBeAffected(target) || !spellAreasFor(state, map).includes(area)) continue;
      const inside = area.wall ? wallTouches(map, area, target, endTurn === true) : guardianTouches(map, area, source, target);
      if (!inside) continue;
      if (from) {
        const wasInside = area.wall ? wallTouches(map, area, { ...target, ...from })
          : movingAura ? guardianTouches(map, area, { ...source, ...from }, target)
            : guardianTouches(map, area, source, { ...target, ...from });
        if (wasInside) continue;
      }
      if (area.guardians || !created && !endTurn) {
        if (combat) {
          if (area.damageTurnId !== combat.turnId) { area.damageTurnId = combat.turnId; area.damaged = []; }
          if (area.damaged.includes(target.id)) continue;
          area.damaged.push(target.id);
        } else {
          const key = `${area.id}:${target.id}`;
          if (checked.has(key)) continue;
          checked.add(key);
        }
      }
      const type = area.wall ? 'fire' : area.guardians.damageType;
      const saveAbility = area.guardians ? 'wis' : created ? 'dex' : null;
      const save = saveAbility && rules.spellSavingThrow(target, saveAbility, area.saveDc, {
        advantage: saveAbility === 'dex' && target.dodging && currentSpeed(target, combat) > 0 ? 'advantage' : undefined,
      });
      const passed = Boolean(save && save.total >= area.saveDc);
      const roll = rules.rollDice(`${area.slot + (area.wall ? 1 : 0)}d8`, { label: 'Damage', roller: source });
      const damage = rules.applyDamageDefenses(target, type, passed ? Math.floor(roll.total / 2) : roll.total, true);
      const name = spellAreaName(area);
      const summary = saveAbility ? `${passed ? 'Save passed' : 'Save failed'} · ${damage} damage` : `${damage} damage`;
      const entry = spellAreaMessage(state, map, target, `${target.name} takes ${damage} ${type} damage from ${name}.`,
        diceEvent(name, { ...roll, diceGroups: [...(save?.diceGroups ?? []), ...roll.diceGroups] },
          { summary, total: damage, outcome: saveAbility ? passed ? 'success' : 'failure' : undefined }));
      if (!target.hidden) {
        const limited = visionActive(state, map);
        entry.audience = scene.filter(viewer => viewer.kind === 'player' && (viewer.id === target.id
          || actorVisible(state, map, viewer, target, limited ? visibleTo(state, map, viewer) : null))).map(viewer => viewer.id);
      }
      hurt(state, target, damage);
    }
  }
}

function finishSpellConditions(state, source, spell, prepared, outcomes) {
  const condition = spell.ongoing?.condition;
  if (!condition) {
    if (spell.concentration && source.hp > 0 && !incapacitated(source)) beginConcentration(state, source, spell.name);
    return;
  }
  const affected = outcomes.filter(({ target, result }) => (result.save ? !result.save.passed : result.hit !== false)
    && canBeAffected(target) && !target.conditionImmunities?.includes(condition));
  if (!affected.length || !canTrackSpellCondition(state) || (spell.concentration && (source.hp <= 0 || incapacitated(source)))) return;
  if (spell.concentration) beginConcentration(state, source, spell.name);
  const map = findMap(state, source.mapId);
  for (const { target } of affected) {
    for (const prior of state.timedConditions ?? []) {
      if (prior.duration === 'spell' && prior.sourceId === source.id && prior.targetId === target.id
        && prior.spellEffect.id === spell.id) removeEffect(state, prior.id);
    }
    if (!canTrackSpellCondition(state)) break;
    const row = addEffect(state, {
      sourceId: source.id, targetId: target.id, condition, duration: 'spell', count: spell.ongoing.rounds, concentration: spell.concentration,
    }, { requireGame, conditions: CONDITIONS, encounterAt, spell: true });
    row.spellEffect = { id: spell.id, name: spell.name, slot: prepared.slot };
    if (condition === 'prone') clearSeat(target);
    spellAreaMessage(state, map, target, `${target.name} gains the ${condition} condition.`);
  }
}

function customZoneSaves(state, map, actor, { from, only, checked } = {}) {
  if (!canBeAffected(actor)) return;
  const encounter = encounterAt(state, map.id);
  const turnId = encounter && (encounter.turnId ?? `${encounter.round}:${encounter.activeId}`);
  for (const area of only ? [only] : spellAreasFor(state, map)) {
    const condition = area.custom?.condition;
    if (!condition || actor.conditionImmunities?.includes(condition) || !atSpellArea(map, actor, area)
      || (from && atSpellArea(map, { ...from, size: actor.size }, area))) continue;
    const key = `${area.id}:${actor.id}`;
    if (turnId) {
      if (area.turnId !== turnId) { area.turnId = turnId; area.checked = []; }
      if (area.checked.includes(actor.id)) continue;
      area.checked.push(actor.id);
    } else {
      if (checked?.has(key)) continue;
      checked?.add(key);
    }
    const prior = state.timedConditions?.find(row => row.targetId === actor.id && row.spellAreaId === area.id);
    const advantage = area.custom.save === 'dex' && actor.dodging && currentSpeed(actor, encounter) > 0 ? 'advantage' : undefined;
    const save = rules.spellSavingThrow(actor, area.custom.save, area.saveDc, { advantage });
    const passed = Boolean(save && save.total >= area.saveDc);
    if (passed && prior) removeEffect(state, prior.id);
    if (!passed && !prior && canTrackSpellCondition(state)) {
      const row = addEffect(state, { targetId: actor.id, condition, duration: 'manual' },
        { requireGame, conditions: CONDITIONS, encounterAt, spell: true });
      row.spellAreaId = area.id;
      row.spellEffect = { id: area.spellId, name: area.custom.name, slot: area.slot };
      if (condition === 'prone') clearSeat(actor);
    }
    const affected = !passed && state.timedConditions?.some(row => row.targetId === actor.id && row.spellAreaId === area.id);
    const status = passed ? 'Save passed' : affected ? condition : 'Save failed';
    const entry = spellAreaMessage(state, map, actor, `${actor.name} ${passed ? 'resists' : affected ? `gains ${condition} in` : 'fails the save against'} ${area.custom.name}.`,
      save && diceEvent(`${actor.name} · ${area.custom.name} saving throw`, save, { summary: status, outcome: passed ? 'success' : 'failure' }));
    entry.audience = spellAreaAudience(state, map, actor, actorPosition(actor));
  }
}

function webSave(state, map, actor, { from, checked } = {}) {
  if (actor.mapId !== map.id || !canBeAffected(actor) || actor.conditionImmunities?.includes('restrained')) return;
  const web = spellAreasFor(state, map).filter(area => area.spellId === 'web' && atSpellArea(map, actor, area))
    .sort((a, b) => b.saveDc - a.saveDc)[0];
  if (!web || (from && atSpellArea(map, { ...from, size: actor.size }, web))
    || state.timedConditions?.some(effect => effect.spellAreaId === web.id && effect.targetId === actor.id)) return;
  const combat = encounterAt(state, map.id);
  const turnId = combat && (combat.turnId ?? `${combat.round}:${combat.activeId}`);
  const key = `${web.id}:${actor.id}`;
  if (turnId) {
    if (web.turnId !== turnId) { web.turnId = turnId; web.checked = []; }
    if (web.checked.includes(actor.id)) return;
    web.checked.push(actor.id);
  } else {
    if (checked?.has(key)) return;
    checked?.add(key);
  }
  const advantage = actor.dodging && currentSpeed(actor, combat) > 0 ? 'advantage' : undefined;
  const save = rules.spellSavingThrow(actor, 'dex', web.saveDc, { advantage });
  const passed = Boolean(save && save.total >= web.saveDc);
  if (!passed) {
    addEffect(state, { targetId: actor.id, condition: 'restrained', duration: 'manual' },
      { requireGame, conditions: CONDITIONS, encounterAt }).spellAreaId = web.id;
  }
  spellAreaMessage(state, map, actor, `${actor.name} ${passed ? 'avoids the strands' : 'is restrained by Web'}.`,
    save && diceEvent(`${actor.name} · Web saving throw`, save, {
      summary: passed ? 'Save passed' : 'Restrained', outcome: passed ? 'success' : 'failure',
    }));
}

function burningWebDamage(state, map, actor) {
  if (!canBeAffected(actor)) return;
  const burning = spellAreasFor(state, map).some(area => area.spellId === 'web'
    && atSpellArea(map, actor, { ...area, cells: area.cells.filter(cell => cell.fire) }));
  if (!burning) return;
  const roll = rules.rollDice('2d4', { label: 'Web fire damage' });
  const damage = rules.applyDamageDefenses(actor, 'fire', roll.total);
  spellAreaMessage(state, map, actor, `${actor.name} takes ${damage} fire damage from burning Web.`,
    diceEvent('Burning Web', roll, { total: damage, summary: 'Fire damage' }));
  hurt(state, actor, damage);
}

function validateSizeChange(state, map, actor, size) {
  if (gridWidth(actor) === gridWidth({ size })) return;
  const next = { ...actor, size };
  const fits = isAirborne(next)
    ? describeAirspace(map).canHover(next) && !sameLevelOccupied(state, map, next, actor.id)
    : groundSpaceOpen(state, map, next);
  requireGame(fits, `There is no room for ${actor.name} to be ${size} here. Relocate them to clear space first.`, 409);
}

function prepareResize(state, map, session, actor, target, spell, data) {
  if (spell.type !== 'resize') return undefined;
  const mode = data.resizeMode ?? 'enlarge';
  requireGame(['enlarge', 'reduce'].includes(mode), 'Choose Enlarge or Reduce.');
  requireGame(data.resizeWillingness === undefined || ['auto', 'willing', 'unwilling'].includes(data.resizeWillingness),
    'Choose whether the creature is willing.');
  requireGame(canBeAffected(target), 'Choose a creature in play.', 409);
  requireGame(!target.sizeSpell && !target.pendingSpellSize, 'End the existing size effect before changing this creature’s size again.', 409);
  requireGame(canTrackSpellCondition(state), 'Too many tracked spell effects.', 409);
  if (mode === 'reduce') confirmAttack(session, actor, target, data);
  const current = sizeCategory(target.size) ?? rules.canonicalSize(target);
  const index = SIZE_CATEGORIES.indexOf(current) + (mode === 'enlarge' ? 1 : -1);
  const size = SIZE_CATEGORIES[Math.min(SIZE_CATEGORIES.length - 1, Math.max(0, index))];
  validateSizeChange(state, map, target, size);
  const unwilling = data.resizeWillingness === 'unwilling'
    || data.resizeWillingness !== 'willing' && !isAlly(actor, target);
  requireGame(session.role === 'dm' || isAlly(actor, target) || data.resizeWillingness !== 'willing',
    'Ask the DM to resolve a willing hostile target.', 409);
  return { mode, size, original: current, unwilling };
}

function finishResize(state, actor, target, spell, prepared, resize, result) {
  if (result.save?.passed) {
    endConcentration(state, actor);
    return;
  }
  if (actor.hp <= 0 || incapacitated(actor)) return;
  beginConcentration(state, actor, spell.name);
  const row = addEffect(state, {
    sourceId: actor.id, targetId: target.id, condition: resize.mode === 'enlarge' ? 'enlarged' : 'reduced',
    duration: 'spell', count: 10, concentration: true,
  }, { requireGame, conditions: CONDITIONS, encounterAt, spell: true, sizeChange: resize });
  row.spellEffect = { id: spell.id, name: spell.name, slot: prepared.slot };
  applySizeChange(target, resize.size);
}

function applySizeChange(actor, size) {
  if (actor.size === size) return;
  actor.size = size;
  delete actor.pendingSpellSize;
  delete actor.lastMove;
  if (gridWidth(actor) > 1) clearSeat(actor);
}

function requireClearAirspace(state, map, edited) {
  const flying = state.actors.filter(actor => actor.mapId === map.id && isAirborne(actor));
  if (!flying.length) return;
  const next = describeAirspace(edited);
  const blocked = flying.filter(actor => !next.canHover(actor));
  if (!blocked.length) return;
  const previous = describeAirspace(map);
  requireGame(!blocked.some(actor => previous.canHover(actor)), 'Move the airborne creature before blocking its space.', 409);
}

function requireSupportedFootprints(state, map, edited) {
  requireGame(!state.actors.some(actor => actor.mapId === map.id && !isAirborne(actor) && gridWidth(actor) > 1
    && isWalkableSpace(map, actor) && !isWalkableSpace(edited, actor)), 'Keep the terrain connected under the creature’s space.', 409);
}

function masteryEffects(combat) {
  if (!combat) return null;
  combat.mastery ??= { sap: [], slow: [], vex: [] };
  return combat.mastery;
}

function applyMastery(state, combat, profile, actor, target, result, privateTo) {
  if (!result.hit || target.hp <= 0 || !profile.mastery) return;
  const effects = masteryEffects(combat);
  const mark = { source: actor.id, target: target.id };
  let message;
  let dice;
  if (effects && profile.mastery === 'sap') {
    effects.sap.push(mark);
    message = `${target.name} has disadvantage on their next attack before ${actor.name}'s next turn.`;
  }
  if (effects && profile.mastery === 'slow' && result.damage > 0) {
    if (!effects.slow.some(({ source, target }) => source === mark.source && target === mark.target)) effects.slow.push(mark);
    message = `${target.name}'s Speed is reduced by 10 feet until ${actor.name}'s next turn.`;
  }
  if (effects && profile.mastery === 'vex' && result.damage > 0) {
    effects.vex = effects.vex.filter(({ source, target }) => source !== mark.source || target !== mark.target);
    effects.vex.push({ ...mark, futureTurn: true });
    message = `${actor.name} gains advantage on their next attack against ${target.name} before the end of their next turn.`;
  }
  if (profile.mastery === 'topple' && !target.conditionImmunities?.includes('prone')) {
    const dc = 8 + actor.proficiency + profile.ability;
    const save = rules.abilityCheck(target, { ability: 'con', save: true, dc });
    if (save.total < dc) target.conditions = [...new Set([...(target.conditions ?? []), 'prone'])];
    const fell = save.total < dc;
    message = `Topple · ${target.name} rolls ${save.total} against DC ${dc}${fell ? ' and falls prone' : ''}.`;
    dice = diceEvent(`${target.name} · Topple save`, save, { summary: `DC ${dc} · ${fell ? 'Prone' : 'Resisted'}` });
  }
  if (message) tell(state, message, 'combat', privateTo, dice);
}

function finishAttack(state, combat, strike) {
  const { profile, roll, privateTo } = strike;
  const actor = findActor(state, strike.actorId);
  const target = findActor(state, strike.targetId);
  const adjacentAlly = state.actors.some(other => other.id !== actor.id && other.id !== target.id && other.mapId === actor.mapId
    && !other.hidden && other.hp > 0 && !incapacitated(other) && !isAlly(other, target)
    && distance(findMap(state, actor.mapId), other, target) <= 5);
  const sneakDice = combat && actor.sneakAttackEnabled === true && profile.sneakWeapon
    && !combat.sneakAttackUsed?.includes(actor.id) && roll.inspirationMode >= 0
    && (roll.inspirationMode > 0 || adjacentAlly) ? sneakAttackDice(actor) : 0;
  const result = rules.resolveAttack(actor, defenseFor(target, combat, strike.cover), { profile, roll, sneakDice });
  if (result.sneakUsed) (combat.sneakAttackUsed ??= []).push(actor.id);
  const outcome = result.critical ? 'Critical hit' : result.hit ? 'Hit' : result.damage > 0 ? 'Graze' : 'Miss';
  const damage = result.hit || result.damage > 0 ? ` · ${result.damage} damage` : '';
  const dice = diceEvent(`${actor.name} · ${profile.name}`, result, {
    total: result.roll.total, summary: `${outcome} vs ${target.name}${damage}${coverCaption(strike.cover)}`,
  });
  if (dice) dice.attack = {
    hit: result.hit, checkTotal: result.roll.total, damage: result.damage,
    verdict: `${outcome} vs ${target.name}${!result.hit && result.damage ? ` · ${result.damage} damage` : ''}${coverCaption(strike.cover)}`,
  };
  const animation = {
    ...animationLocation('attack', actor, target),
    weaponId: profile.id, mode: profile.mode, style: attackStyle(profile), damageType: profile.damage[0]?.type,
    hit: result.hit, grazed: !result.hit && result.damage > 0,
    critical: result.critical, ...(result.sneakUsed ? { sneak: true } : {}), defeated: defeatedBy(target, result.damage),
  };
  tell(state, result.text + coverCaption(strike.cover), 'combat', privateTo, dice, animation);
  hurt(state, target, result.damage, result.critical, privateTo);
  applyMastery(state, combat, profile, actor, target, result, privateTo);
  offerRebuke(state,combat,actor,[{creature:target,damage:result.damage}]);
}

function dispelSpellConditions(state, actor, target, prepared) {
  const effects = (state.timedConditions ?? []).filter(row => row.targetId === target.id && row.duration === 'spell');
  if (!effects.length) return;
  const diceGroups = [];
  let ended = 0;
  for (const effect of effects) {
    const check = effect.spellEffect.slot > prepared.slot
      ? rules.abilityCheck(actor, { ability: prepared.castAbility, dc: 10 + effect.spellEffect.slot }) : null;
    const passed = !check || check.total >= 10 + effect.spellEffect.slot;
    if (passed) {
      removeEffect(state, effect.id);
      ended++;
    }
    diceGroups.push(...(check?.diceGroups ?? []).map(group => ({ ...group, label: 'Dispel check' })));
  }
  const summary = `${ended} ended · ${effects.length - ended} remain`;
  return { diceGroups, summary, text: `${prepared.heading} on ${target.name}. ${summary}.` };
}

function finishSpell(state, combat, strike, selectedCast = false) {
  const { prepared, privateTo, resize } = strike;
  const actor = findActor(state, strike.actorId);
  const target = findActor(state, strike.targetId);
  const spell = rules.spellFor(actor, strike.spellId);
  const targets = strike.targetIds?.map(id => findActor(state, id));
  const dispelled = strike.dispelTarget ? dispelSpellConditions(state, actor, target, prepared) : undefined;
  const result = dispelled ?? rules.resolveSpell(actor, defenseFor(target, combat, strike.cover), spell.id, {
      prepared, targets, saveCover: strike.saveCover, resizeMode: resize?.mode, unwilling: resize?.unwilling, absorbMissiles: combat?.shields?.includes(target.id),
    });
  const total = result.save?.total ?? result.damage ?? result.healing ?? result.temporaryHp;
  let summary = result.summary;
  if (result.targetResults) {
    const passed = result.targetResults.filter(save => save.save >= save.dc).length;
    summary = `${passed} passed · ${result.targetResults.length - passed} failed`;
  } else if (result.save) {
    summary = `${target.name} ${result.save.passed ? 'passed' : 'failed'} · DC ${result.save.dc}${result.damage === undefined ? '' : ` · ${result.damage} damage`}${coverCaption(result.save.cover, 'DEX save')}`;
  } else if (result.temporaryHp != null) {
    summary = 'Temporary HP';
  } else if (result.healing != null) {
    summary = `Healing for ${target.name}`;
  } else if (result.damage != null) {
    summary = `Damage to ${target.name}`;
  }
  const affected = result.targetResults?.map(({ targetId, damage }) => ({ creature: findActor(state, targetId), damage }));
  const animation = {
    ...animationLocation('spell', actor, target),
    spellId: spell.id, school: spell.school, spellType: spell.type, mode: spell.attackMode,
    ...(spell.custom ? { customSpell: true, effectFamily: spell.animation } : {}),
    damageType: spell.damageType ?? spell.damage?.[0]?.type
      ?? (spell.id === 'fireball' ? 'fire' : ['magic-missile', 'eldritch-blast'].includes(spell.id) ? 'force' : undefined),
    area: spell.area, projectiles: result.projectiles, strikes: result.strikes,
    hit: result.hit ?? (result.damage === undefined ? undefined : result.damage > 0),
    critical: result.critical, defeated: defeatedBy(target, result.damage),
    targets: affected?.map(({ creature, damage }) => ({
      id: creature.id, ...actorPosition(creature), size: creature.size, hit: damage > 0, defeated: defeatedBy(creature, damage),
    })),
  };
  const dice = diceEvent(`${actor.name} · ${spell.name}${selectedCast ? ` · ${target.name}` : ''}${result.save ? ' · Saving throw' : ''}`, result, {
    total, summary, outcome: result.save ? result.save.passed ? 'success' : 'failure' : undefined,
  });
  if (dice && spell.type === 'attack') {
    const checks = result.diceGroups.filter(group => group.label === 'Attack');
    const check = checks[0];
    dice.attack = {
      hit: result.hit, damage: result.damage,
      checkTotal: checks.length === 1 ? check.faces[check.kept ?? 0] + (check.modifier ?? 0) : undefined,
      verdict: (result.strikes?.length > 1 ? `${result.strikes.filter(Boolean).length}/${result.strikes.length} beams hit`
        : `${result.critical ? 'Critical hit' : result.hit ? 'Hit' : 'Miss'} vs ${target.name}`) + coverCaption(strike.cover),
    };
  }
  const detail = selectedCast && result.manual ? `${prepared.heading}. The DM resolves its effect on ${target.name}.` : result.text;
  const entry = tell(state, detail + coverCaption(strike.cover) + coverCaption(result.save?.cover, 'DEX save'), 'magic', privateTo, dice, animation);
  if (selectedCast) {
    const map = findMap(state, actor.mapId);
    const stealth = stealthScene(state, map);
    entry.audience = state.actors.filter(viewer => {
      if (viewer.kind !== 'player' || viewer.mapId !== map.id) return false;
      const sight = visionActive(state, map) ? visibleTo(state, map, viewer) : null;
      return actorVisible(state, map, viewer, actor, sight, stealth) && actorVisible(state, map, viewer, target, sight, stealth);
    }).map(viewer => viewer.id);
  }
  if (animation.damageType === 'fire' && animation.hit !== false && result.damage !== undefined && !(spell.custom && !spell.diceCount)) {
    const map = findMap(state, actor.mapId);
    igniteWeb(state, map, cell => spaceTiles(target).some(tile => tile.x === cell.x && tile.y === cell.y
      && actorLevel(map, { ...tile, altitude: target.altitude }) === cell.elevation));
  }
  if (affected) {
    for (const { creature, damage } of affected) hurt(state, creature, damage, false, privateTo);
  } else {
    hurt(state, target, result.damage, result.critical, privateTo);
  }
  if (result.healing) heal(state, target, result.healing);
  if (result.temporaryHp) target.temporaryHp = Math.max(target.temporaryHp ?? 0, result.temporaryHp);
  if (!selectedCast) {
    if (resize) finishResize(state, actor, target, spell, prepared, resize, result);
    else finishSpellConditions(state, actor, spell, prepared, [{ target, result }]);
    offerRebuke(state, combat, actor, affected ?? [{ creature: target, damage: result.damage }]);
  }
  return result;
}

function canReact(combat, actor) {
  return actor.hp > 0 && !incapacitated(actor) && !combat.reactionsUsed?.includes(actor.id)
    && combat.order.some(turn => turn.id === actor.id);
}

// Persisted reaction transactions. Candidates are rechecked at decision time.
function eligibleReactionSpell(state,combat,actor,source,kind) {
  if(!eligibleReactionResource(combat,actor,source,kind,canReact,rules.canCastSpell))return false;
  if(actor.id===source.id)return kind==='feather-fall';
  if(actor.conditions?.includes('blinded')||(source.hidden&&actor.kind==='player'))return false;
  const map=findMap(state,actor.mapId);
  return distance(map,actor,source)<=60&&hasSpaceLineOfSight(map,actor,source,{reach:60})
    && creatureInSight(state, map, actor, source)
    && (kind !== 'hellish-rebuke' || attackCover(map, actor, source, state.actors, 60) !== 'total');
}
function offerExtraReaction(state,combat,kind,strike,ids) {
  if(!combat)return false;
  const source=state.actors.find(a=>a.id===strike.actorId);
  const remaining=[...ids];
  while(remaining.length){
    const id=remaining.shift(),actor=state.actors.find(a=>a.id===id);
    if(!eligibleReactionSpell(state,combat,actor,source,kind))continue;
    combat.reaction={id:randomUUID(),kind,responderId:id,strike,remaining};
    return true;
  }
  return false;
}
function reactionOrder(combat){return combat?.order.map(t=>t.id)??[];}
function customReactionTarget(state, combat, actor, source, spell, trigger) {
  if (!actor || !source || !spell?.custom || spell.castingTime !== '1 Reaction' || spell.reactionTrigger !== trigger
    || actor.id === source.id || actor.mapId !== source.mapId || actor.conditions?.includes('blinded') || !canReact(combat, actor)
    || (spell.level > 0 && combat.activeId === actor.id && combat.spellSlotSpent) || !rules.canCastSpell(actor, spell.id)) return;
  const map = findMap(state, actor.mapId);
  const reach = spell.target === 'self' ? spell.triggerRange : spell.range;
  if (distance(map, actor, source) > reach || !hasSpaceLineOfSight(map, actor, source, { reach })
    || !creatureInSight(state, map, actor, source)) return;
  const target = spell.target === 'self' ? actor : source;
  if (selectedSpellTargetIssue(actor, target, spell) || target.deathSaves?.dead) return;
  try {
    const coverage = targetedSpellCover(state, actor, target, spell);
    return { target, ...coverage };
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
  }
}

function offerCustomReaction(state, combat, trigger, strike, ids, fallbackIds = ids) {
  const source = state.actors.find(actor => actor.id === strike.actorId);
  const remaining = [...ids];
  while (remaining.length) {
    const responderId = remaining.shift();
    const actor = state.actors.find(actor => actor.id === responderId);
    if (!actor) continue;
    const spellIds = (actor.spellIds ?? []).filter(id => isCustomSpellId(id)
      && customReactionTarget(state, combat, actor, source, rules.spellFor(actor, id), trigger));
    if (!spellIds.length) continue;
    combat.reaction = { id: randomUUID(), kind: 'custom-spell', responderId, strike, trigger, spellIds, remaining, fallbackIds };
    return true;
  }
  return false;
}

function offerCounterspell(state, combat, spell, strike) {
  if (!combat || !spell.components?.some(c => ['V', 'S', 'M'].includes(c))) return false;
  const ids = reactionOrder(combat);
  return offerCustomReaction(state, combat, 'spell-cast', strike, ids)
    || offerExtraReaction(state, combat, 'counterspell', strike, ids);
}

function offerRebuke(state, combat, source, affected) {
  if (!combat || combat.reaction) return;
  const damaged = new Set(affected.filter(x => x.damage > 0).map(x => x.creature.id));
  const ids = reactionOrder(combat).filter(id => damaged.has(id));
  const strike = { actorId: source.id, targetId: source.id };
  if (!offerCustomReaction(state, combat, 'damaged', strike, ids)) {
    offerExtraReaction(state, combat, 'hellish-rebuke', strike, ids);
  }
}

function resolveCustomReaction(state, combat, session, data, reaction, responder) {
  const { strike, trigger, spellIds, remaining, fallbackIds } = reaction;
  const source = findActor(state, strike.actorId);
  if (data.choice === 'use') {
    requireGame(spellIds.includes(data.spellId), 'Choose a spell from this reaction prompt.', 409);
    const spell = rules.spellFor(responder, data.spellId);
    const choice = customReactionTarget(state, combat, responder, source, spell, trigger);
    requireGame(choice, 'This reaction is unavailable. Choose Pass to continue.', 409);
    const { target, cover, saveCover } = choice;
    if (isOffensiveSpell(spell)) confirmAttack(session, responder, target, data);
    const map = findMap(state, responder.mapId);
    const prepared = rules.prepareSpell(responder, defenseFor(target, combat, cover), spell.id, {
      slotLevel: data.slotLevel, distance: distance(map, responder, target),
      context: attackAdvantage(state, responder, target, undefined, spell.attackMode !== 'ranged'),
    });
    rules.commitSpellCosts(responder, prepared);
    (combat.reactionsUsed ??= []).push(responder.id);
    if (spell.level > 0 && combat.activeId === responder.id) combat.spellSlotSpent = true;
    revealVerbalSpell(responder, spell);
    if (prepared.attackRolls?.length) endHiding(responder);
    const result = finishSpell(state, combat, {
      actorId: responder.id, targetId: target.id, spellId: spell.id, prepared, cover, saveCover,
      privateTo: responder.hidden || target.hidden ? session.id : null,
    }, true);
    finishSpellConditions(state, responder, spell, prepared, [{ target, result }]);
  }
  delete combat.reaction;
  if (offerCustomReaction(state, combat, trigger, strike, remaining, fallbackIds)) return;
  if (trigger === 'damaged') {
    offerExtraReaction(state, combat, 'hellish-rebuke', strike, fallbackIds);
  } else if (!offerExtraReaction(state, combat, 'counterspell', strike, fallbackIds)) {
    resumeCast(state, combat, strike);
  }
}
// Lock attack rolls before prompting for Shield. All target effects commit
// together after the reaction chain, and Counterspell applies to the entire cast.
function resumeSelectedSpell(state, combat, strike) {
  const actor = findActor(state, strike.actorId);
  const map = findMap(state, actor.mapId);
  const spell = rules.spellFor(actor, strike.spellId);
  const recipientActor = recipient => state.actors.find(target => target.id === recipient.targetId
    && target.mapId === map.id && canBeAffected(target));

  if (!strike.rolled) {
    for (const recipient of strike.recipients) {
      const target = recipientActor(recipient);
      if (!target) continue;
      recipient.prepared = rules.releaseHeldSpell(actor, defenseFor(target, combat, recipient.cover), spell.id, strike.prepared, {
        distance: distance(map, actor, target),
        context: attackAdvantage(state, actor, target, strike.advantage, spell.attackMode !== 'ranged'),
      });
      if (recipient.prepared.attackRolls?.length) endHiding(actor);
    }
    strike.rolled = true;
  }
  while (strike.nextShield < strike.recipients.length) {
    const recipient = strike.recipients[strike.nextShield++];
    const hit = recipient.prepared?.attackRolls?.find(roll => roll.hit);
    const target = hit && recipientActor(recipient);
    if (target && offerShield(combat, target, strike, hit.total)) return;
  }

  const affected = [];
  const outcomes = [];
  for (const recipient of strike.recipients) {
    const target = recipientActor(recipient);
    if (!target || !recipient.prepared) continue;
    const last = state.log.at(-1);
    const result = finishSpell(state, combat, { ...recipient, actorId: actor.id, spellId: spell.id }, true);
    affected.push({ creature: target, damage: result.damage });
    outcomes.push({ target, result });
    // Follow-up messages such as death and concentration loss belong to the
    // recipient, even when a different creature was named in the reaction.
    const rows = state.log.slice(state.log.indexOf(last) + 1);
    for (const row of rows.slice(1)) {
      row.sightActors = [target.id];
      if (target.hidden) row.dmOnly = true;
    }
  }
  finishSpellConditions(state, actor, spell, strike.prepared, outcomes);
  offerRebuke(state, combat, actor, affected);
}

function selectedSpellStrike(actor, spell, prepared, recipients, advantage) {
  return { mode: 'selected', actorId: actor.id, spellId: spell.id, prepared, recipients, advantage, nextShield: 0 };
}

function resumeCast(state,combat,strike){
  if(strike.mode==='ready')return;
  if(strike.mode==='area')return finishAreaCast(state,combat,strike);
  if(strike.mode==='selected')return resumeSelectedSpell(state,combat,strike);
  const actor=findActor(state,strike.actorId),target=findActor(state,strike.targetId),spell=rules.spellFor(actor,strike.spellId);
  strike.prepared=rules.releaseHeldSpell(actor,defenseFor(target,combat,strike.cover),spell.id,strike.prepared,{
    distance:distance(findMap(state,actor.mapId),actor,target),context:attackAdvantage(state,actor,target,strike.advantage,spell.attackMode!=='ranged')
  });
  if (strike.prepared.attackRolls?.length) endHiding(actor);
  const hit=strike.prepared.attackRolls?.findLast(x=>x.hit);
  if((hit||spell.id==='magic-missile'&&!combat?.shields?.includes(target.id))&&offerShield(combat,target,strike,hit?.total))return;
  finishSpell(state,combat,strike);
}
function revealVerbalSpell(actor, spell) {
  if (spell.components?.includes('V')) endHiding(actor);
}
function reactionLog(state,source,target,message,dice,cue){
  const entry=tell(state,message,'magic',null,dice);
  entry.mapId=source.mapId;entry.sightActors=[...new Set([source.id,target.id])];
  if(source.hidden||target.hidden)entry.dmOnly=true;
  if (cue) withVisual(entry, cue, source, target);
}
function finishHazard(state,actor,h,privateTo){
  const save=h.save?rules.abilityCheck(actor,{ability:h.save.ability,save:true,dc:h.save.dc}):null;
  const roll=rules.rollDice(h.dice,{label:h.name});const passed=save&&save.total>=h.save.dc;
  const raw=passed?(h.save.success==='half'?Math.floor(roll.total/2):0):roll.total;
  const damage=rules.applyDamageDefenses(actor,h.type,raw);
  const entry=tell(state,actor.name+' suffers '+damage+' '+h.type+' damage from '+h.name+'.','combat',privateTo,diceEvent(h.name,{...roll,diceGroups:[...(save?.diceGroups??[]),...roll.diceGroups]},{total:damage,summary:passed?'Save passed':'Environmental damage'}));
  entry.mapId=actor.mapId;entry.sightActors=[actor.id];if(actor.hidden)entry.dmOnly=true;
  if (damage > 0) withVisual(entry, ({ fire: 'hazard-fire', cold: 'hazard-cold', lightning: 'hazard-lightning' })[h.type]
    ?? (h.id === 'fall' ? 'hazard-fall' : 'hazard'), actor);
  hurt(state,actor,damage,false,privateTo);
}
function resolveExtraReaction(state,combat,session,data,reaction,responder){
  const {kind,strike,remaining=[]}=reaction;
  const source=findActor(state,strike.actorId);
  let stop=false;
  if(data.choice==='use'){
    requireGame(eligibleReactionSpell(state,combat,responder,source,kind),'Reaction no longer available. Choose Pass.',409);
    const prepared=rules.prepareSpell(responder,responder,kind,{slotLevel:data.slotLevel});
    rules.spendPreparedSlot(responder,prepared);
    revealVerbalSpell(responder, catalogEntry('spells', kind));
    (combat.reactionsUsed??=[]).push(responder.id);
    if(combat.activeId===responder.id)combat.spellSlotSpent=true;
    if(kind==='counterspell'){
      const check=rules.abilityCheck(source,{ability:'con',save:true,dc:prepared.saveDc});
      stop=check.total<prepared.saveDc;
      if(stop){
        refundInterruptedSpell(source,strike.prepared);
        if(combat.activeId===source.id&&strike.prepared.slot>0)combat.spellSlotSpent=false;
        if(strike.mode==='ready')clearReady(combat,source);
      }
      reactionLog(state,responder,source,responder.name+' casts Counterspell: '+(stop?'spell interrupted; original slot not spent.':'caster succeeds; spell continues.'),diceEvent('Counterspell · Constitution save',check,{summary:'DC '+prepared.saveDc+' · '+(stop?'Interrupted':'Resisted')}),stop?'counterspell':undefined);
    }else if(kind==='hellish-rebuke'){
      const map = findMap(state, responder.mapId);
      const cover = attackCover(map, responder, source, state.actors, 60);
      const check = rules.spellSavingThrow(source, 'dex', prepared.saveDc, { cover });
      const roll=rules.rollDice(rebukeDice(prepared.slot),{label:'Hellish Rebuke',roller:responder});
      const passed=check&&check.total>=prepared.saveDc;
      const damage=rules.applyDamageDefenses(source,'fire',rebukeRaw(roll.total,passed),true);
      const caption = check ? coverCaption(cover, 'DEX save') : '';
      const summary = (passed ? 'Save passed · half damage' : 'Save failed') + caption;
      reactionLog(state, responder, source, `${responder.name} casts Hellish Rebuke: ${damage} fire damage.${caption}`,
        diceEvent('Hellish Rebuke', { ...roll, diceGroups: [...(check?.diceGroups ?? []), ...roll.diceGroups] }, { total: damage, summary }), 'hellish-rebuke');
      hurt(state,source,damage,false,responder.hidden||source.hidden?session.id:null);
    }else{
      stop=true;reactionLog(state,responder,source,responder.name+' casts Feather Fall: '+source.name+' takes no damage from this fall.',undefined,'feather-fall');
    }
  }
  delete combat.reaction;
  if(stop)return;
  if(offerExtraReaction(state,combat,kind,strike,remaining))return;
  if(kind==='counterspell')resumeCast(state,combat,strike);
  if(kind==='feather-fall')finishHazard(state,source,strike.hazard,strike.privateTo);
}

function canUseShield(combat, actor) {
  return canReact(combat, actor) && !combat.shields?.includes(actor.id)
    && !(combat.activeId === actor.id && combat.spellSlotSpent) && rules.canCastSpell(actor, 'shield');
}

function defenseFor(actor, combat, cover) {
  const bonus = (combat?.shields?.includes(actor.id) ? 5 : 0) + (COVER_BONUSES[cover] ?? 0);
  return bonus ? { ...actor, ac: actor.ac + bonus } : actor;
}

function coverCaption(cover, defense = 'AC') {
  const bonus = COVER_BONUSES[cover];
  return bonus ? ` · ${COVER_LABELS[cover]} (+${bonus} ${defense})` : '';
}

function offerShield(combat, target, strike, checkTotal) {
  if (!combat || !canUseShield(combat, target)) return false;
  combat.reaction = { id: randomUUID(), kind: 'shield', responderId: target.id, strike, checkTotal };
  return true;
}

function beginAttack(state, combat, session, actor, target, profile, advantage, cover) {
  const effects = masteryEffects(combat);
  const mastery = {
    advantage: effects?.vex.some(({ source, target: marked }) => source === actor.id && marked === target.id),
    disadvantage: effects?.sap.some(({ target }) => target === actor.id),
  };
  if (rules.isRaging(actor) && combat?.activeId === actor.id && !isAlly(actor, target)) extendRage(actor);
  const roll = rules.rollAttackCheck(actor, defenseFor(target, combat, cover), profile, {
    distance: distance(findMap(state, actor.mapId), actor, target),
    context: attackAdvantage(state, actor, target, advantage, profile.mode !== 'ranged', mastery),
  });
  endHiding(actor);
  if (effects) {
    effects.vex = effects.vex.filter(({ source, target: marked }) => source !== actor.id || marked !== target.id);
    effects.sap = effects.sap.filter(({ target }) => target !== actor.id);
  }
  const strike = { actorId: actor.id, targetId: target.id, profile, roll, cover, privateTo: actor.hidden || target.hidden ? session.id : null };
  if (roll.hit && offerShield(combat, target, strike, roll.total)) return;
  finishAttack(state, combat, strike);
}

function opportunityProfile(actor) {
  const weapon = rules.getAttackProfile(actor);
  if (weapon.mode === 'melee') return weapon;
  return actor.attacks?.find(attack => attack.mode === 'melee') ?? rules.getAttackProfile(actor, { unarmedOnly: true });
}

function opportunityRequests(state, combat, map, mover, destination) {
  if (mover.disengaging) return [];
  return state.actors.flatMap(actor => {
    if (actor.mapId !== map.id || isAlly(actor, mover) || !canReact(combat, actor)
      || actor.conditions?.includes('blinded') || (mover.hidden && actor.kind === 'player')) return [];
    const profile = opportunityProfile(actor);
    const reach = profile.reach ?? profile.range ?? 5;
    if (distance(map, actor, mover) > reach || distance(map, actor, { ...destination, size: mover.size }) <= reach
      || attackCover(map, actor, mover, state.actors, reach) === 'total') return [];
    const visible = creatureInSight(state, map, actor, mover);
    return visible ? [{ responderId: actor.id, profile }] : [];
  });
}

function recentRunUp(actor) {
  const move = actor.lastMove;
  return move?.walkingAt != null && gameplayTime() - move.walkingAt <= 5000 ? move.walkingFeet ?? 0 : 0;
}

function jumpContext(state, session, actor, map, combat, data) {
  const to = coordinates(map, data.x, data.y);
  requireGame(!isAirborne(actor) && !actor.conditions?.includes('prone') && !heldCreature(state, actor)
    && currentSpeed(actor, combat, false) > 0, 'Stand on solid ground and release any grapple before jumping.', 409);
  requireGame(data.kind === undefined || ['long', 'high'].includes(data.kind), 'Choose a long or high jump.');
  requireGame(data.override !== true || session.role === 'dm', 'Only the DM can override jump distances.', 403);
  const walking = combat ? combat.jumpRunUp ?? 0 : recentRunUp(actor);
  const options = { running: walking >= 10, high: data.kind === 'high', override: data.override === true };
  if (session.role === 'player') {
    const known = knownMovement(state, map, actor, movementViewer(state, session, actor));
    requireGame(known.canSee(to), 'Choose a landing you can see.', 409);
    const visible = jumpPlan(known.map, actor, to, options);
    requireGame(!visible.reason, visible.reason, 409);
  }
  return { to, options };
}

function finishJump(state, combat, map, actor, to, options) {
  const jump = jumpPlan(map, actor, to, options);
  if (jump.reason || !groundSpaceOpen(state, map, { ...to, size: actor.size })
    || combat && jump.feet > remainingMovement(actor, combat, false)) return false;
  if (combat) combat.jumpRunUp = 0;
  if (actor.lastMove) delete actor.lastMove.walkingFeet;
  if (jump.obstacle) {
    const check = rules.abilityCheck(actor, { ability: 'str', skill: 'athletics', dc: 10 });
    const passed = check.total >= 10;
    const row = tell(state, `${actor.name} ${passed ? 'clears' : 'fails to clear'} the obstacle.`, 'combat', null,
      diceEvent('Jump · Athletics', check, { summary: passed ? 'Cleared' : 'Stopped', outcome: passed ? 'success' : 'failure' }));
    row.sightActors = [actor.id];
    if (!passed) {
      if (combat) {
        const { spent, dashes } = movementUsed(actor, combat);
        combat.movementSpent = spent + jump.feet;
        combat.movementDashes = dashes;
        combat.movement = remainingMovement(actor, combat, false);
      }
      return true;
    }
  }
  const moved = walkPath(state, combat, map, actor, [to], { skipFirstOpportunity: true, jump: { ...jump, high: options.high } });
  if (moved && jump.difficultLanding && actor.hp > 0) {
    const check = rules.abilityCheck(actor, { ability: 'dex', skill: 'acrobatics', dc: 10 });
    const passed = check.total >= 10;
    if (!passed) actor.conditions = [...new Set([...(actor.conditions ?? []), 'prone'])];
    const row = tell(state, `${actor.name} ${passed ? 'lands on their feet' : 'lands prone'}.`, 'combat', null,
      diceEvent('Landing · Acrobatics', check, { summary: passed ? 'Steady landing' : 'Prone', outcome: passed ? 'success' : 'failure' }));
    row.sightActors = [actor.id];
  }
  return moved;
}

function continueInterruptedMove(state, combat, map) {
  const move = combat.interruptedMove;
  if (!move) return;
  const actor = findActor(state, move.actorId);
  const flying = isAirborne(actor) || isAirborne(move.path[0]);
  if (actor.hp > 0 && !incapacitated(actor) && currentSpeed(actor, combat, flying, nativeSwimAt(map, actor)) > 0) {
    while (move.requests.length) {
      const request = move.requests.shift();
      if (!canReact(combat, findActor(state, request.responderId))) continue;
      combat.reaction = { ...request, id: randomUUID(), kind: 'opportunity' };
      return;
    }
    delete combat.interruptedMove;
    if (move.scenery) finishSceneryMove(state, combat, map, actor, move.scenery);
    else if (move.rope) finishRopeTraversal(state, map, actor, combat, move.rope);
    else if (move.jump) finishJump(state, combat, map, actor, move.path[0], move.jump);
    else walkPath(state, combat, map, actor, move.path, { skipFirstOpportunity: true });
  } else {
    delete combat.interruptedMove;
  }
}

function walkPath(state, combat, map, actor, path, { skipFirstOpportunity = false, forced = false, reportBlockedDrag = false, jump, rope, stopAtHazard, sceneryExtraCost = 0, allowBlockedStart = false } = {}) {
  const from = actorPosition(actor);
  const concealed = Boolean(actor.stealth);
  const flying = isAirborne(actor) || isAirborne(path[0]);
  const air = flying ? flightOptions(state, map, actor) : null;
  const difficult = difficultSpellTiles(state, map, null, actor.altitude);
  const checked = new Set();
  const walked = [];
  let dragTrack;
  let blockedDrag;
  let walkingFeet = combat ? 0 : recentRunUp(actor);
  for (const [index, point] of path.entries()) {
    const previousPoint = actorPosition(actor);
    if (!jump && !rope && (air ? !canFlyStep(map, previousPoint, point, air) : !groundStep(state, map, actor, previousPoint, point, allowBlockedStart && index === 0))) break;
    const dragged = !forced ? heldCreature(state, actor) : null;
    const dragTo = dragged && dragPoint(map, actor, dragged, point);
    // Validate the pair before charging movement. Exclude the moving source from
    // the target's collision test; their new footprints cannot overlap.
    if (dragged && (!dragTo || !groundStep({ ...state, actors: state.actors.filter(other => other.id !== actor.id) }, map, dragged, dragged, dragTo))) {
      blockedDrag = dragged;
      break;
    }
    if (combat) {
      const flightDifficult = point.altitude === actor.altitude ? difficult : difficultSpellTiles(state, map, null, point.altitude);
      const cost = rope?.feet ?? jump?.feet ?? sceneryExtraCost + (dragged ? dragExtra(actor, dragged) : 0) + (flying ? flightMovementCost(difficultFlightTile(map, point, actor.size, flightDifficult)) : stepCost(map, previousPoint, point,
        groundTravelOptions(actor, difficult)));
      if (cost > movementAt(map, actor, combat, point)) break;
      const requests = skipFirstOpportunity && index === 0 ? [] : opportunityRequests(state, combat, map, actor, point);
      if (requests.length) {
        combat.interruptedMove = { actorId: actor.id, path: path.slice(index), requests };
        continueInterruptedMove(state, combat, map);
        break;
      }
      const { spent, dashes } = movementUsed(actor, combat);
      combat.movementSpent = spent + cost;
      combat.movementDashes = dashes;
    }
    clearSeat(actor);
    Object.assign(actor, point);
    if (point.altitude === null) delete actor.altitude;
    walked.push(point);
    const walking = !jump && !rope && !forced && !flying && !actor.conditions?.includes('prone')
      && !swimmingAt(map, { ...actor, ...previousPoint }) && !swimmingAt(map, actor)
      && elevationLinkAt(map, previousPoint, point) !== 'ladder';
    walkingFeet = walking ? walkingFeet + 5 : 0;
    if (combat) combat.jumpRunUp = walking ? (combat.jumpRunUp ?? 0) + 5 : 0;
    if (dragged) {
      const previous = actorPosition(dragged);
      clearSeat(dragged);
      dragged.x = dragTo.x; dragged.y = dragTo.y;
      // Keep the same route length and cadence for both miniatures, including
      // the partial path committed before an interruption.
      dragTrack ??= { id: randomUUID(), from: previous, path: [], ...(dragged.stealth ? { concealed: true } : {}) };
      dragTrack.path.push(actorPosition(dragged));
      dragged.lastMove = dragTrack;
      triggerTraps(state, map, dragged, previous);
      greaseSave(state, map, dragged, { from: previous });
      releaseExitedSpellAreas(state, map, dragged);
      webSave(state, map, dragged, { from: previous, checked });
      customZoneSaves(state, map, dragged, { from: previous, checked });
      damagingSpellAreas(state, map, { actor: dragged, from: { ...previous, altitude: previous.altitude }, checked });
    }
    cleanGrapples(state, { distance, incapacitated });
    detectHidingCreatures(state, map);
    const hpBeforeHazards = actor.hp;
    const tempHpBeforeHazards = actor.temporaryHp ?? 0;
    const spellChecksBefore = checked.size;
    const trapped = (!isAirborne(actor) || !isAirborne(previousPoint))
      && triggerTraps(state, map, actor, isAirborne(previousPoint) ? null : previousPoint);
    greaseSave(state, map, actor, { from: previousPoint });
    releaseExitedSpellAreas(state, map, actor);
    webSave(state, map, actor, { from: previousPoint, checked });
    customZoneSaves(state, map, actor, { from: previousPoint, checked });
    damagingSpellAreas(state, map, { actor, from: { ...previousPoint, altitude: previousPoint.altitude }, checked });
    if (actor.guardianSlow && !spellAreasFor(state, map).some(area => area.guardians)) delete actor.guardianSlow;
    if (combat) combat.movement = movementAt(map, actor, combat);
    if (stopAtHazard && (trapped || actor.hp < hpBeforeHazards || (actor.temporaryHp ?? 0) < tempHpBeforeHazards
      || checked.size > spellChecksBefore || actor.conditions?.includes('prone'))) {
      delete actor.partyFollow;
      break;
    }
    if (actor.deathSaves?.dead || (!forced && (actor.hp === 0 || incapacitated(actor) || currentSpeed(actor, combat, isAirborne(actor), nativeSwimAt(map, actor)) === 0))) break;
  }
  if (walked.length) actor.lastMove = { id: randomUUID(), from, path: walked,
    ...(jump ? { jump: { arc: jump.arc, high: jump.high } } : {}),
    ...(rope ? { rope: rope.mode } : {}),
    ...(walkingFeet && !combat ? { walkingAt: gameplayTime(), walkingFeet } : {}),
    ...(concealed ? { concealed } : {}) };
  if (blockedDrag && walked.length) {
    tell(state, `${actor.name} cannot drag ${blockedDrag.name} farther.`, 'combat',
      actor.hidden || blockedDrag.hidden ? '__dm_only__' : null, undefined,
      { ...animationLocation('manoeuvre', actor, blockedDrag), verb: 'drag', outcome: 'blocked' });
  } else if (blockedDrag && reportBlockedDrag) {
    throw new GameError('There is no open path for the grappled pair.', 409);
  }
  return Boolean(walked.length || combat?.reaction);
}

function startTurn(state, combat, index, round) {
  const actor = findActor(state, combat.order[index].id);
  clearReady(combat,actor);
  openLegendaryWindow(state,combat,actor,round,index);
  delete actor.dodging;
  delete actor.disengaging;
  combat.reactionsUsed = (combat.reactionsUsed ?? []).filter(id => id !== actor.id);
  combat.shields = (combat.shields ?? []).filter(id => id !== actor.id);
  const effects = masteryEffects(combat);
  effects.sap = effects.sap.filter(({ source }) => source !== actor.id);
  effects.slow = effects.slow.filter(({ source }) => source !== actor.id);
  effects.vex = effects.vex.filter(({ source, futureTurn }) => source !== actor.id || futureTurn)
    .map((effect) => effect.source === actor.id ? { ...effect, futureTurn: false } : effect);
  combat.index = index;
  combat.turnId = randomUUID();
  combat.activeId = actor.id;
  combat.round = round;
  combat.movementSpent = 0;
  combat.jumpRunUp = 0;
  combat.movementDashes = 0;
  burningWebDamage(state, findMap(state, actor.mapId), actor);
  webSave(state, findMap(state, actor.mapId), actor);
  customZoneSaves(state, findMap(state, actor.mapId), actor);
  combat.movement = actor.hp > 0 ? movementAt(findMap(state, actor.mapId), actor, combat) : 0;
  combat.action = actor.hp > 0;
  combat.bonus = actor.hp > 0;
  combat.attacksRemaining = 0;
  combat.spellSlotSpent = false;
  combat.sneakAttackUsed = [];
  combat.surgeUsed = false;
  combat.surgeAction = false;
  combat.deathSaveRolled = false;
  combat.weaponEquipped = false;
  combat.objectInteraction = false;
  if (!actor.hidden) {
    const entry = tell(state, `Round ${round} · ${actor.name}'s turn.`, 'combat');
    entry.mapId = actor.mapId;
    entry.sightActors = [actor.id];
  }
}

function endCombat(state, mapId) {
  const ended=encounterAt(state,mapId);
  if(ended)for(const id of Object.keys(ended.readyActions??{}))clearReady(ended,state.actors.find(a=>a.id===id),id);
  expireEffects(state,{mapId,end:true});
  setEncounter(state, mapId, null);
  for (const actor of state.actors.filter(actor => actor.mapId === mapId)) {
    delete actor.dodging;
    delete actor.disengaging;
  }
  tell(state, 'The encounter ends. Free roam resumes.', 'combat').mapId = mapId;
}

function advanceTurn(state, combat, mapId, nextIndex = combat.index + 1) {
  const previous = state.actors.find(actor => actor.id === combat.activeId);
  if (previous) expireEffects(state,{mapId,actorId:previous.id});
  if (previous?.rage) finishRageTurn(previous);
  if (previous?.bardicInspiration && --previous.bardicInspiration.turnsLeft <= 0) delete previous.bardicInspiration;
  if (previous && combat.initiativeRecovery) combat.initiativeRecovery = combat.initiativeRecovery.filter(id => id !== previous.id);
  let round = combat.round;
  for (let checked = 0; checked < combat.order.length; checked += 1, nextIndex += 1) {
    if (nextIndex === combat.order.length) {
      nextIndex = 0;
      round += 1;
    }
    if (canTakeTurn(findActor(state, combat.order[nextIndex].id))) {
      expireEffects(state,{mapId,rounds:round-combat.round});
      const nextId = combat.order[nextIndex].id;
      advanceWebFire(state, findMap(state, mapId), fire => {
        if (fire.anchorId === nextId) return true;
        return round !== combat.round && !combat.order.some(turn => turn.id === fire.anchorId
          && canTakeTurn(findActor(state, turn.id)));
      });
      releaseExitedSpellAreas(state, findMap(state, mapId), findActor(state, nextId));
      const elapsed = effect => {
        if (effect.sourceId === nextId) return true;
        if (round === combat.round) return false;
        return !combat.order.some(turn => turn.id === effect.sourceId && canTakeTurn(findActor(state, turn.id)));
      };
      tickSpellAreas(state, mapId, elapsed);
      tickSpellConditions(state, mapId, elapsed);
      refreshGuardianSpeed(state, findMap(state, mapId));
      startTurn(state, combat, nextIndex, round);
      return;
    }
  }
  endCombat(state, mapId);
}

function canTakeTurn(actor) {
  return actor.hp > 0 || (actor.kind === 'player' && !actor.deathSaves?.dead && !actor.deathSaves?.stable);
}

function rollInitiative(actor) {
  const roll = rules.initiativeRoll(actor);
  return { actor, roll, turn: { id: actor.id, initiative: roll.total, dexterity: actor.abilities?.dex ?? 10 } };
}

function compareInitiative(left, right) {
  return right.initiative - left.initiative || right.dexterity - left.dexterity;
}

function removeFromEncounter(state, mapId, id) {
  const combat = encounterAt(state, mapId);
  if (!combat) return;
  clearReady(combat,state.actors.find(a=>a.id===id)??state.outOfPlay?.find(a=>a.id===id),id);
  const index = combat.order.findIndex(turn => turn.id === id);
  const active = combat.activeId === id;
  const strike = combat.reaction?.strike;
  if (active || combat.interruptedMove?.actorId === id || combat.reaction?.responderId === id
    || strike?.actorId === id || strike?.targetId === id) {
    delete combat.reaction;
    delete combat.interruptedMove;
  } else {
    if (combat.interruptedMove) {
      combat.interruptedMove.requests = combat.interruptedMove.requests.filter(request => request.responderId !== id);
    }
    if (strike?.targetIds) strike.targetIds = strike.targetIds.filter(targetId => targetId !== id);
  }
  if (index >= 0) {
    combat.order.splice(index, 1);
    if (combat.order.length < 2) return endCombat(state, mapId);
  }

  combat.reactionsUsed = (combat.reactionsUsed ?? []).filter(actorId => actorId !== id);
  combat.shields = (combat.shields ?? []).filter(actorId => actorId !== id);
  const effects = masteryEffects(combat);
  for (const key of ['sap', 'slow', 'vex']) {
    effects[key] = effects[key].filter(effect => effect.source !== id && effect.target !== id);
  }
  if (active) advanceTurn(state, combat, mapId, index);
  else if (index >= 0 && index < combat.index) combat.index -= 1;
}

function removeSummon(state, creature) {
  const map = findMap(state, creature.mapId);
  removeFromEncounter(state, map.id, creature.id);
  endConcentration(state, creature);
  clearTargetLinks(map, creature.id);
  state.actors = state.actors.filter(actor => actor !== creature);
  const entry = tell(state, `${creature.name} vanishes.`, 'magic');
  entry.mapId = map.id;
  if (creature.hidden) entry.dmOnly = true;
  else if (visionActive(state, map)) {
    entry.audience = state.actors.filter(viewer => viewer.kind === 'player' && viewer.mapId === map.id
      && actorVisible(state, map, viewer, creature, visibleTo(state, map, viewer))).map(viewer => viewer.id);
  }
}

export function expireCompanions(state, now = Date.now()) {
  if (state.gameplayRollReview) return false;
  const expired = state.actors.filter(actor => actor.kind !== 'player' && actor.companionExpiresAt <= now
    && !encounterAt(state, actor.mapId)?.reaction);
  for (const creature of expired) removeSummon(state, creature);
  if (expired.length) {
    cleanGrapples(state, { distance, incapacitated });
    cleanSpellAreas(state);
    cleanEffects(state, encounterAt);
    refreshExploration(state);
  }
  return expired.length > 0;
}

function followCompanions(state, owner) {
  const map = findMap(state, owner.mapId);
  if (owner.hp <= 0 || encounterAt(state, map.id) || map.travel?.startedAt != null || isAirborne(owner)) return;
  const field = visionActive(state, map) ? visibleTo(state, map, owner) : null;
  const ownerSpeed = Math.max(5, currentSpeed(owner, null, false, nativeSwimAt(map, owner)));
  const move = owner.lastMove;
  const feet = move.jump || move.rope ? 5 : routeMovement(map, { ...owner, ...move.from }, move.path,
    difficultSpellTiles(state, map, null, owner.altitude)).cost;
  const trail = [move.from, ...move.path.slice(0, -1)];
  const trailOrder = new Map(trail.map(({ x, y }, index) => [`${x},${y}`, trail.length - index]));
  for (const creature of state.actors) {
    if (!companionOf(owner, creature) || !creature.companionFollow || creature.seatedAt || isAirborne(creature)
      || creature.stealth || creature.grapple || heldCreature(state, creature) || incapacitated(creature)) continue;
    const speed = currentSpeed(creature, null, false, nativeSwimAt(map, creature));
    const gap = distance(map, creature, owner);
    if (!speed || gap <= 5 || !actorVisible(state, map, owner, creature, field)) continue;

    // Match the allowance to the whole owner route. A one-tile walk still
    // leaves up to one round of movement to catch up from farther behind.
    const budget = Math.max(speed, Math.floor(feet * speed / ownerSpeed));
    const known = knownMovement(state, map, creature, owner);
    const traversal = movementTraversal(known.state, known.map, creature, known.difficult);
    const choices = traversal.reachable(budget).filter(point => point.cost > 0 && known.canSee(point))
      .map(point => ({ point, gap: distance(map, { ...creature, ...point }, owner),
        trail: trailOrder.get(`${point.x},${point.y}`) ?? trail.length + 1 }))
      .filter(choice => choice.gap >= 5 && choice.gap < gap)
      .sort((a, b) => a.gap - b.gap || a.trail - b.trail || a.point.cost - b.point.cost);
    if (choices.length && walkPath(state, null, map, creature, traversal.path(creature, choices[0].point), { stopAtHazard: true })) {
      resetVisibilityCache(state);
    }
  }
}

function canLeadParty(actor) {
  return actor?.kind === 'player' && actor.hp > 0 && !actor.deathSaves?.dead;
}

function cleanPartyFollows(state) {
  const actors = new Map(state.actors.map(actor => [actor.id, actor]));
  for (const follower of state.actors) {
    if (!follower.partyFollow) continue;
    const leader = actors.get(follower.partyFollow.leaderId);
    if (!canLeadParty(follower) || !canLeadParty(leader) || leader.mapId !== follower.mapId
      || follower.partyFollow.mapId !== follower.mapId || encounterAt(state, follower.mapId)) delete follower.partyFollow;
  }
}

function followParty(state, leader) {
  const spacing = 5;
  const moved = [];
  const queue = [leader];
  const visited = new Set([leader.id]);
  for (const guide of queue) {
    const map = findMap(state, guide.mapId);
    if (!canLeadParty(guide) || incapacitated(guide) || map.travel?.startedAt != null || isAirborne(guide)) continue;
    const pathBehind = [guide.lastMove.from, ...guide.lastMove.path.slice(0, -1)];
    const trail = new Map(pathBehind.map(({ x, y }, index) => [`${x},${y}`, pathBehind.length - index]));
    for (const actor of state.actors) {
      const follow = actor.partyFollow;
      if (follow?.leaderId !== guide.id || visited.has(actor.id) || actor.mapId !== map.id) continue;
      const speed = currentSpeed(actor, null, false, nativeSwimAt(map, actor));
      const field = visionActive(state, map) ? visibleTo(state, map, actor) : null;
      if (!speed || actor.seatedAt || isAirborne(actor) || actor.stealth || incapacitated(actor)
        || actor.grapple || heldCreature(state, actor) || actor.conditions?.includes('prone')
        || hasPendingRollReview(state, actor.id) || !actorVisible(state, map, actor, guide, field)) {
        follow.status = 'waiting';
        continue;
      }
      const gap = distance(map, actor, guide);
      follow.status = 'following';
      if (gap <= spacing) continue;
      const knowledge = knownMovement(state, map, actor);
      const traversal = movementTraversal(knowledge.state, knowledge.map, actor, knowledge.difficult);
      const pace = Math.max(5, currentSpeed(guide, null, false, nativeSwimAt(map, guide)));
      const budget = Math.max(speed, Math.floor(guide.lastMove.path.length * 5 * speed / pace));
      const choices = traversal.reachable(budget).filter(point => point.cost > 0 && knowledge.canSee(point))
        .map(point => ({ point, gap: distance(map, { ...actor, ...point }, guide),
          trailOrder: trail.get(`${point.x},${point.y}`) ?? pathBehind.length + 1 }))
        .filter(choice => choice.gap >= spacing && choice.gap < gap)
        .sort((a, b) => a.gap - b.gap || a.trailOrder - b.trailOrder || a.point.cost - b.point.cost);
      const goal = choices[0]?.point;
      const path = goal && traversal.path(actor, goal);
      if (!path?.length || !walkPath(state, null, map, actor, path, { stopAtHazard: true })) {
        follow.status = 'blocked';
        continue;
      }
      // Use the authoritative route for interpolation. A longer catch-up
      // route may play slightly faster without skipping any waypoints.
      const length = actor.lastMove.path.length;
      const guideLength = guide.lastMove.path.length;
      if (length > guideLength) actor.lastMove.catchUpPace = Math.min(1.3, length / guideLength);
      if (actor.partyFollow && distance(map, actor, guide) > choices[0].gap) follow.status = 'blocked';
      resetVisibilityCache(state);
      visited.add(actor.id);
      moved.push(actor.id);
      if (actor.partyFollow) queue.push(actor);
    }
  }
  return moved;
}

function planSceneryMove(state, map, actor, combat, move) {
  requireGame(!map.travel && !isAirborne(actor) && !swimmingAt(map, actor) && !actor.seatedAt && !actor.conditions?.includes('prone')
    && !incapacitated(actor) && !actor.grapple && !heldCreature(state, actor) && currentSpeed(actor, combat) > 0,
  'Stand on solid ground and free your hands before moving scenery.', 409);
  const { mode, dx, dy, objectId, bodyId, origin, actorFrom } = move;
  const body = bodyId && state.actors.find(candidate => candidate.id === bodyId && candidate.mapId === map.id);
  const object = objectId && (map.objects ?? []).find(candidate => candidate.id === objectId);
  const subject = body || object;
  requireGame(subject && subject.x === origin.x && subject.y === origin.y && actor.x === actorFrom.x && actor.y === actorFrom.y,
    'The positions have changed. Choose the move again.', 409);
  if (body) {
    requireGame(body.bodyMovable === true && body.hp === 0 && !isAirborne(body) && mode === 'drag',
      'The DM must enable dragging for this downed creature.', 409);
    requireGame(distance(map, actor, body) <= 5 && hasSpaceLineOfSight(map, actor, body, { reach: 5 }),
      'Stand within 5 ft of the body with clear sight.', 409);
  } else {
    requireGame(object.movable === true && canMoveProp(object), 'The DM has not enabled moving this object.', 409);
    requireGame(canReachObject(map, actor, object), 'Move within 5 ft and line of sight first.', 409);
    requireGame(!state.actors.some(other => other.seatedAt === object.id), 'Clear the occupant first.', 409);
  }

  const actorTo = mode === 'drag' ? { ...actor, x: actor.x + dx, y: actor.y + dy } : actor;
  const subjectTo = { ...subject, x: subject.x + dx, y: subject.y + dy };
  const [width, height] = body ? [gridWidth(body), gridWidth(body)] : propSize(object);
  const center = gridWidth(actor) / 2;
  const direction = dx * (subject.x + width / 2 - actor.x - center) + dy * (subject.y + height / 2 - actor.y - center);
  requireGame(mode === 'shift' || (mode === 'push' ? direction >= 0 : direction < 0),
    mode === 'push' ? 'Push the target away from you.' : 'Drag the target toward you.', 409);
  const translated = tile => ({ x: tile.x + dx, y: tile.y + dy });
  const levelGround = tile => {
    const to = translated(tile);
    return to.x >= 0 && to.y >= 0 && to.x < map.width && to.y < map.height
      && elevationAt(map, to.x, to.y) === elevationAt(map, tile.x, tile.y) && !swimmingAt(map, to);
  };
  const carried = object ? [object, ...(map.objects ?? []).filter(detail => propSupport(detail, map.objects)?.id === object.id)] : [];
  const positions = carried.map(item => ({ ...item, ...translated(item) }));
  const footprint = body ? spaceTiles(body) : propTiles(object);
  requireGame(footprint.every(levelGround) && (mode !== 'drag' || spaceTiles(actor).every(levelGround)),
    'The move needs level, solid ground across both footprints.', 409);
  const geometry = object ? { ...map, objects: map.objects.filter(item => !carried.includes(item)).concat(positions) } : map;
  const placement = { ...state, actors: state.actors.map(other => other.id === actor.id ? actorTo : other) };
  if (body) {
    requireGame(!spacesOverlap(actorTo, subjectTo) && groundSpaceOpen(placement, geometry, subjectTo, body.id)
      && !state.actors.some(other => other.hp === 0 && other.id !== body.id && other.mapId === map.id && spacesOverlap(other, subjectTo)),
    'The body needs a clear destination.', 409);
  } else {
    requireGame(positions.every(item => !propTiles(item).some(tile => occupied(placement, map.id, tile.x, tile.y))),
      'The destination is occupied.', 409);
    for (const next of positions) validateObjectPosition(placement, geometry, next);
  }
  if (mode === 'drag') requireGame(groundStep(state, geometry, actor, actor, actorTo, true), 'There is no open space for you to step back.', 409);
  const load = rules.carryingLoad(actor);
  const weight = body ? (body.bodyWeight ?? bodyWeight(body)) + rules.carryingLoad(body).weight
    : carried.reduce((sum, item) => sum + propWeight(item) + rules.carryingLoad({ inventory: item.items, gold: item.coins }).weight, 0);
  requireGame(weight + load.weight <= load.capacity * 2, 'This is too heavy for your Strength and size.', 409);
  const extra = weight + load.weight > load.capacity ? 5 : 0;
  const base = mode === 'drag' ? stepCost(geometry, actor, actorTo,
    groundTravelOptions(actor, difficultSpellTiles(state, map, null, actor.altitude))) : 5;
  const cost = base + extra;
  requireGame(cost <= movementAt(map, actor, combat, actorTo), `This move needs ${cost} ft of movement.`, 409);
  return { subject, carried, positions, actorTo, subjectTo, extra, cost };
}

function commitSceneryMove(state, combat, map, actor, move, plan) {
  const { subject, carried, positions, actorTo, subjectTo, extra, cost } = plan;
  const bodyFrom = move.bodyId && actorPosition(subject);
  if (move.bodyId) {
    Object.assign(subject, { x: subjectTo.x, y: subjectTo.y });
    clearSeat(subject);
    subject.lastMove = { id: randomUUID(), from: bodyFrom, path: [actorPosition(subject)], draggedBody: true };
  } else {
    for (const [index, object] of carried.entries()) {
      const next = positions[index];
      Object.assign(object, { x: next.x, y: next.y, slideId: randomUUID() });
    }
  }
  if (move.mode === 'drag') walkPath(state, combat, map, actor, [{ x: actorTo.x, y: actorTo.y }],
    { skipFirstOpportunity: true, sceneryExtraCost: extra, allowBlockedStart: true });
  else if (combat) {
    const { spent, dashes } = movementUsed(actor, combat);
    combat.movementSpent = spent + cost;
    combat.movementDashes = dashes;
    combat.movement = movementAt(map, actor, combat);
  }
  if (bodyFrom) triggerTraps(state, map, subject, bodyFrom);
  const verb = ({ shift: 'shifts', push: 'pushes', drag: 'drags' })[move.mode];
  const row = tell(state, `${actor.name} ${verb} ${subject.name}.`, 'system', actor.hidden || subject.hidden ? move.seatId : null);
  row.sightActors = move.bodyId ? [actor.id, subject.id] : [actor.id];
  row.mapId = map.id;
  if (!row.privateTo && !move.bodyId && visionActive(state, map)) {
    resetVisibilityCache(state);
    row.audience = state.actors.filter(viewer => viewer.kind === 'player' && viewer.mapId === map.id).filter(viewer => {
      const field = visibleTo(state, map, viewer);
      return actorVisible(state, map, viewer, actor, field) && field.canSee(subject);
    }).map(viewer => viewer.id);
  }
}

function finishSceneryMove(state, combat, map, actor, move) {
  let plan;
  try {
    plan = planSceneryMove(state, map, actor, combat, move);
  } catch (error) {
    if (!(error instanceof GameError)) throw error;
    tell(state, 'The move was interrupted before the target could be dragged.', 'system', move.seatId);
    return;
  }
  commitSceneryMove(state, combat, map, actor, move, plan);
}

const manualTravelActions = new Set(['move', 'step', 'jump', 'fly', 'approachObject', 'approachPartyMember', 'shiftObject', 'traverseRope']);

function takeCharacterOutOfPlay(state, actor) {
  delete actor.ghostSpectator;
  delete actor.rage;
  delete actor.partyFollow;
  requireGame(actor.kind === 'player', 'Choose a player character.');
  state.actors.splice(state.actors.indexOf(actor), 1);
  delete actor.lastMove;
  clearSeat(actor);
  delete actor.altitude;
  delete actor.dodging;
  delete actor.disengaging;
  (state.outOfPlay ??= []).push(actor);
  clearCharacterPreviews(state, actor.id);
  removeFromEncounter(state, actor.mapId, actor.id);
  if (actor.stealth) endHiding(actor);
  else if (!actor.hidden) tell(state, `${actor.name} steps out of play.`).mapId = actor.mapId;
}

function bringCharacterBack(state, actor, map) {
  const spot = returnSquare(state, map, actor);
  state.outOfPlay.splice(state.outOfPlay.indexOf(actor), 1);
  Object.assign(actor, spot, { mapId: map.id });
  state.actors.push(actor);

  const combat = encounterAt(state, map.id);
  let roll;
  if (combat && canTakeTurn(actor)) {
    const initiative = rollInitiative(actor);
    roll = initiative.roll;
    combat.order.push(initiative.turn);
    combat.order.sort(compareInitiative);
    combat.index = combat.order.findIndex(turn => turn.id === combat.activeId);
  }
  if (!actor.hidden) {
    const dice = roll && diceEvent(`${actor.name} · Initiative`, roll);
    const entry = tell(state, `${actor.name} returns to play.`, 'system', null, dice);
    entry.mapId = map.id;
    entry.sightActors = [actor.id];
  }
}

function coordinates(map, x, y) {
  integer(x, 0, map.width - 1, 'X');
  integer(y, 0, map.height - 1, 'Y');
  return { x, y };
}

const PLAYER_COLORS = ['#c9a35c', '#729ccc', '#9bb675', '#c587a3', '#75b7b3', '#b39ce0'];
const CONDITIONS = new Set([
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
]);

const rollRequestActions = createRollRequestActions({ rules, requireGame, tell, diceEvent, bardicSpendVisual });
const shortRestActions = createShortRestActions({ rules, requireGame, encounterAt, tell, diceEvent });
const inspirationActions = createInspirationActions({ rules, requireGame, tell, diceEvent });

function validTavernPair(state,source,target){
  if(!source||!target||source.hidden||target.hidden||source.hp<=0||target.hp<=0||incapacitated(source)||incapacitated(target)||source.mapId!==target.mapId||isAirborne(source)||isAirborne(target))return false;
  const map=state.maps.find(m=>m.id===source.mapId);
  const sharedTable=map?.objects?.some(o=>['table','round-table','banquet-table'].includes(o.type)&&!o.hidden&&!o.destroyed
    &&propTiles(o).some(tile=>distance(map,source,tile)<=5)&&propTiles(o).some(tile=>distance(map,target,tile)<=5));
  if (!map || map.travel?.startedAt != null || encounterAt(state,map.id) || !source.seatedAt || !target.seatedAt
    || source.lyingDown || target.lyingDown || !sharedTable) return false;
  const limited = visionActive(state, map);
  return [source, target].every((observer, index) => observer.kind !== 'player'
    || actorVisible(state, map, observer, index ? source : target, limited ? visibleTo(state, map, observer) : null));
}
function canRoleplayDrink(state,actor){
  if(actor.inventory?.includes('ale'))return true;
  const map=state.maps.find(m=>m.id===actor.mapId);
  return Boolean(map?.objects?.some(o=>o.type==='mug'&&!o.hidden&&!o.spent&&canReachObject(map,actor,o)));
}
const regionalActions = overworldActions({ requireGame, transferCharacters, controlled, tell });

function logInterruptedShortRest(state, actor) {
  const owner = playerAccountForCharacter(state, actor.id);
  if (interruptShortRest(actor) && owner) {
    tell(state, actor.name + ' ends the short rest without further recovery.', 'system', owner.id);
  }
}

const sharedActions = {
  requestOverworldVisit: regionalActions.requestOverworldVisit,
  editOverworldMarker: regionalActions.editOverworldMarker,
  rest(state, session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(session.role === 'dm' || (actor.kind === 'player' && actor.id === session.characterId), 'You can only rest your own active character.', 403);
    requireGame(!encounterAt(state, actor.mapId), 'End combat before taking a long rest.', 409);
    requireGame(findMap(state,actor.mapId).travel?.startedAt == null, 'Pause travel before taking a long rest.',409);
    requireGame(actor.hp > 0, 'A creature must have at least 1 HP to start a long rest.', 409);
    logInterruptedShortRest(state, actor);
    clearInspirationRoll(state, actor.id);
    const hadInspiration = actor.heroicInspiration === true;
    expireEffects(state,{actorId:actor.id,rest:true});
    rules.longRest(actor);
    resetLegendary(actor);
    if (actor.kind === 'player' && actor.ancestryId === 'human' && hadInspiration) offerInspiration(state, actor);
    delete actor.temporaryHp;
    endConcentration(state, actor);
    delete actor.deathSaves;
    tell(state, `${actor.name} completes a long rest.`);
  },


  endConcentration(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(actor.concentration, 'This creature is not concentrating.', 409);
    const spell = actor.concentration;
    endConcentration(state, actor);
    spellAreaMessage(state, findMap(state, actor.mapId), actor, `${actor.name} ends concentration on ${spell}.`);
  },

  escapeWeb(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const area = spellAreasFor(state, map).find(area => area.id === data.areaId && area.spellId === 'web');
    const effect = state.timedConditions?.find(effect => area && effect.spellAreaId === area.id && effect.targetId === actor.id);
    requireGame(effect, 'This creature is not restrained by that Web.', 409);
    const combat = turnFor(state, actor, 'action');
    const check = rules.abilityCheck(actor, { skill: 'athletics', dc: area.saveDc });
    const passed = check.total >= area.saveDc;
    if (passed) removeEffect(state, effect.id);
    spend(combat, 'action');
    if (combat) combat.movement = remainingMovement(actor, combat);
    spellAreaMessage(state, map, actor, `${actor.name} ${passed ? 'breaks free of' : 'remains caught in'} Web.`,
      diceEvent(`${actor.name} · Escape Web`, check, { summary: passed ? 'Escaped' : 'Still restrained', outcome: passed ? 'success' : 'failure' }));
  },

  ...tavernActions({requireGame,controlled,targetFor,validPair:validTavernPair,canDrink:canRoleplayDrink,rules}),
  ...rollRequestActions.player,
  ...shortRestActions.player,
  ...inspirationActions.player,
  ...journalActions({ requireGame }),

  useClassFeature(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    requireGame(actor.kind === 'player', 'Choose a player character.');
    requireGame(findMap(state, actor.mapId).travel?.startedAt == null, 'Pause the journey before using a class ability.', 409);
    const feature = featureResources(actor).find(entry => entry.id === data.featureId);
    requireGame(feature && feature.remaining > 0, 'This class feature is unavailable or expended.', 409);
    requireGame(data.expectedRemaining === feature.remaining, 'The feature uses changed. Refresh before continuing.', 409);
    if (feature.id === 'persistent-rage') {
      const combat = turnFor(state, actor);
      requireGame(combat && combat.round === 1 && combat.initiativeRecovery?.includes(actor.id), 'Use Persistent Rage recovery when you first roll initiative.', 409);
      const rage = featureResources(actor).find(f => f.id === 'rage');
      setFeatureRemaining(actor, rage, rage.max);
      setFeatureRemaining(actor, feature, feature.remaining - 1);
      combat.initiativeRecovery = combat.initiativeRecovery.filter(id => id !== actor.id);
      tell(state, actor.name + ' recovers Rage uses with Persistent Rage.', 'combat', actor.hidden ? session.id : null);
      return;
    }
    if (feature.id === 'bardic-inspiration') {
      const combat = turnFor(state, actor, 'bonus');
      const target = targetFor(state, session, actor, data.targetId);
      requireGame(target.id !== actor.id && target.kind === 'player' && !target.deathSaves?.dead && !hasBardicInspiration(target), 'Choose another player character without Bardic Inspiration.', 409);
      const map = findMap(state, actor.mapId);
      requireGame(distance(map, actor, target) <= 60, 'Choose a creature within 60 feet.', 409);
      requireGame(!target.conditions?.includes('deafened') || (!target.conditions?.includes('blinded') && hasSpaceLineOfSight(map, target, actor, { reach: 60 })), 'The target must be able to see or hear you.', 409);
      setFeatureRemaining(actor, feature, feature.remaining - 1);
      spend(combat, 'bonus');
      target.bardicInspiration = { id: randomUUID(), sides: bardicDie(actor), turnsLeft: 600 };
      withVisual(tell(state, actor.name + ' grants ' + target.name + ' Bardic Inspiration (d' + target.bardicInspiration.sides + ').', 'combat', actor.hidden || target.hidden ? session.id : null), 'bardic-grant', actor, target);
      return;
    }
    if (feature.id === 'rage') {
      const combat = turnFor(state, actor, 'bonus');
      requireGame(!rules.isRaging(actor) && rules.canRage(actor), 'Rage is already active or unavailable (including Heavy armor).', 409);
      requireGame(actor.shortRest?.status !== 'pending', 'Complete or cancel the short rest before raging.', 409);
      setFeatureRemaining(actor, feature, feature.remaining - 1);
      spend(combat, 'bonus');
      startRage(actor);
      tell(state, actor.name + ' enters Rage.', 'combat', actor.hidden ? session.id : null);
      return;
    }
    if (feature.id === 'second-wind') {
      const combat = turnFor(state, actor, 'bonus');
      requireGame(actor.hp < actor.maxHp, 'Your Hit Points are already full.', 409);
      const roll = rules.rollDice('1d10+' + feature.level, { label: 'Second Wind', roller: actor });
      const amount = Math.min(actor.maxHp - actor.hp, Math.max(0, roll.total));
      setFeatureRemaining(actor, feature, feature.remaining - 1);
      spend(combat, 'bonus');
      heal(state, actor, amount);
      withVisual(tell(state, actor.name + ' uses Second Wind and regains ' + amount + ' HP.', 'dice', actor.hidden ? session.id : null,
        diceEvent(actor.name + ' · Second Wind', roll, { summary: '+' + amount + ' HP' })), 'second-wind', actor);
      return;
    }
    if (feature.id === 'action-surge') {
      const combat = turnFor(state, actor);
      requireGame(combat, 'Action Surge is available during an encounter.', 409);
      requireGame(!combat.surgeUsed && !combat.action && !combat.attacksRemaining, 'Finish your normal action first; Action Surge is limited to once per turn.', 409);
      setFeatureRemaining(actor, feature, feature.remaining - 1);
      combat.surgeUsed = true;
      combat.surgeAction = true;
      combat.action = true;
      withVisual(tell(state, actor.name + ' uses Action Surge for one additional non-Magic action.', 'combat', actor.hidden ? session.id : null), 'surge', actor);
    }
  },

  setSneakAttack(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(sneakAttackDice(actor) > 0 && typeof data.enabled === 'boolean', 'Choose a Rogue and an enabled state.');
    actor.sneakAttackEnabled = data.enabled;
  },

  recoverBardicUse(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const feature = featureResources(actor).find(f => f.id === 'bardic-inspiration');
    requireGame(feature?.level >= 5 && feature.remaining < feature.max, 'Font of Inspiration is unavailable.', 409);
    const level = integer(data.slotLevel, 1, 9, 'Spell slot level');
    requireGame(actor.slots?.[level] > 0, 'That spell slot is unavailable.', 409);
    turnFor(state, actor);
    requireGame(data.expectedRemaining === feature.remaining && data.expectedSlots === actor.slots[level], 'Resources changed. Refresh before continuing.', 409);
    actor.slots[level]--;
    setFeatureRemaining(actor, feature, feature.remaining + 1);
    withVisual(tell(state, actor.name + ' expends a spell slot to regain one Bardic Inspiration use.', 'system', actor.hidden ? session.id : null), 'bardic-recovery', actor);
  },

  spendManualBardic(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(hasBardicInspiration(actor) && data.grantId === actor.bardicInspiration.id && data.confirmFailed === true, 'Confirm a failed D20 Test with the DM.', 409);
    const die = rules.rollDice('1d' + actor.bardicInspiration.sides);
    delete actor.bardicInspiration;
    const account = playerAccountForCharacter(state, actor.id);
    withVisual(tell(state, actor.name + ' adds Bardic Inspiration: +' + die.total + ' (DM adjudicates the corrected result).',
      'dice', account?.id ?? session.id, diceEvent('Bardic Inspiration', die)), 'bardic-spend', actor).playerPrivateRoll = true;
  },

  maintainRage(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    requireGame(rules.isRaging(actor), 'Rage is not active.', 409);
    const combat = turnFor(state, actor, 'bonus');
    requireGame(combat, 'Outside combat, the DM adjudicates Rage duration.', 409);
    requireGame(featureResources(actor).find(f => f.id === 'rage')?.level < 15, 'Persistent Rage does not require extension.', 409);
    spend(combat, 'bonus');
    extendRage(actor);
    tell(state, actor.name + ' extends Rage.', 'combat', actor.hidden ? session.id : null);
  },

  endRage(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(actor.rage, 'Rage is not active.', 409);
    if (session.role !== 'dm') turnFor(state, actor);
    delete actor.rage;
    tell(state, actor.name + ' ends Rage.', 'combat', actor.hidden ? session.id : null);
  },

  setTravelWalking(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(actor.kind === 'player', 'Choose a player character.');
    requireGame(typeof data.enabled === 'boolean', 'Choose whether to walk during travel.');
    if ((actor.travelWalking !== false) === data.enabled) return false;
    actor.travelWalking = data.enabled;
  },

  playEmote(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    const emote = emoteById(data.emoteId);
    requireGame(emote, 'Choose an emote from the wheel.');
    requireGame(canEmote(actor), 'This character cannot emote right now.', 409);
    requireGame(canEmote(actor, emote), 'Stand on the ground to use that emote.', 409);
    requireGame(findMap(state, actor.mapId).travel?.startedAt == null, 'Pause the journey before using emotes.', 409);
    const startedAt = Date.now();
    requireGame(startedAt - (actor.emote?.startedAt ?? -Infinity) >= EMOTE_COOLDOWN_MS, 'Wait a moment before using another emote.', 409);
    actor.emote = { id: emote.id, startedAt, mapId: actor.mapId, ...actorPosition(actor), moveId: actor.lastMove?.id };
  },

  setWeaponSheathed(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    requireGame(typeof data.sheathed === 'boolean', 'Choose whether to sheathe or draw the weapon.');
    const visual = actor.kind === 'player' ? undefined : resolveCreatureVisual(actor, creatureTemplate(rules.catalog, actor.monsterId));
    requireGame(carryWeaponId(actor, visual), 'This character has no held weapon model.', 409);
    if ((actor.weaponSheathed === true) === data.sheathed) return false;
    if (data.sheathed) actor.weaponSheathed = true;
    else delete actor.weaponSheathed;
  },

  createCharacter(state, session, data) {
    requireGame(session.role === 'player', 'Join as a player to create a character.', 403);
    requireGame(state.mapId, 'Wait for the Dungeon Master to prepare the first map.', 409);
    const map = findMap(state);
    const definition = { ...data, name: text(data.name, 60, 'a character name') };
    const sheet = data.buildSheet ? createBuiltCharacter(definition) : rules.makeCharacter(definition);
    const spot = session.characterId ? map.spawn : openSquare(state, map, sheet, { origin: map.spawn });
    if (!data.buildSheet && data.miniature !== undefined) applyCharacterSheet(sheet, { miniature: data.miniature });
    const activeCount = state.actors.filter(({ kind }) => kind === 'player').length + (state.outOfPlay?.length ?? 0);
    const inactiveCount = Object.values(state.playerAccounts ?? {}).reduce((count, account) => count + account.inactiveCharacters.length, 0);
    const color = sheet.color ?? PLAYER_COLORS[(activeCount + inactiveCount) % PLAYER_COLORS.length];
    const actor = { ...sheet, ...spot, id: randomUUID(), kind: 'player', mapId: map.id, color, hidden: false };
    if (session.characterId) {
      session.inactiveCharacters.push(actor);
      return;
    }
    state.actors.push(actor);
    session.characterId = actor.id;
    tell(state, `${actor.name} joins the party.`).mapId = map.id;
  },

  deleteCharacter(state, session, data) {
    requireGame(session.role === 'player', 'Only players can delete characters from their own roster.', 403);
    requireGame(data.confirm === true, 'Confirm permanent character deletion.', 409);
    const id = data.characterId;
    requireGame(typeof id === 'string' && id.length > 0, 'Choose a character.');
    const current = session.characterId === id;
    const active = current && state.actors.find(actor => actor.id === id && actor.kind === 'player');
    const away = current && outOfPlayCharacter(state, id);
    const inactive = session.inactiveCharacters.findIndex(actor => actor.id === id);
    requireGame(active || away || inactive !== -1, 'That character is unavailable.', 404);

    if (active) {
      removeFromEncounter(state, active.mapId, id);
      endConcentration(state, active);
      state.actors = state.actors.filter(actor => actor.id !== id);
    }
    if (away) state.outOfPlay = state.outOfPlay.filter(actor => actor.id !== id);
    if (inactive !== -1) session.inactiveCharacters.splice(inactive, 1);
    if (current) session.characterId = null;
    clearCharacterPreviews(state, id);
    clearInspirationRoll(state, id);
    if (state.exploration) delete state.exploration[id];

    for (const actor of state.actors.filter(actor => actor.companionOwnerId === id)) {
      if (actor.companionExpiresAt) removeSummon(state, actor);
      else {
        delete actor.companionOwnerId;
        delete actor.companionFollow;
      }
    }
    for (const map of state.maps) clearTargetLinks(map, id);
    for (const request of state.rollRequests ?? []) {
      if (request.actorId !== id || request.status !== 'pending') continue;
      request.status = 'cancelled';
      delete request.review;
      request.completedAt = Date.now();
    }
  },

  selectCharacter(state, session, data) {
    requireGame(session.role === 'player', 'Only players can choose a character from their account.', 403);
    requireGame(typeof data.characterId === 'string', 'Choose a character.');
    requireGame(!outOfPlayCharacter(state, session.characterId), 'The Dungeon Master can bring your character back into play.', 409);
    if (session.characterId === data.characterId) return false;
    const index = session.inactiveCharacters.findIndex(actor => actor.id === data.characterId);
    requireGame(index >= 0, 'That character is unavailable.', 404);
    const next = session.inactiveCharacters[index];
    const currentIndex = state.actors.findIndex(actor => actor.id === session.characterId);
    const current = state.actors[currentIndex];
    const origin = current && findMap(state, current.mapId);
    const destination = findMap(state, next.mapId);
    requireGame(origin?.travel?.startedAt == null && destination.travel?.startedAt == null,
      'Pause the journey before switching characters.', 409);
    requireGame(!encounterAt(state, destination.id) && (!current
      || !encounterAt(state, origin.id)?.order?.some(turn => turn.id === current.id)),
      'Finish the encounter before switching characters.', 409);
    const spot = returnSquare(state, destination, next, current?.id);

    session.inactiveCharacters.splice(index, 1);
    if (current) {
      endHiding(current);
      delete current.ghostSpectator;
      delete current.lastMove;
      delete current.partyFollow;
      clearSeat(current);
      session.inactiveCharacters.push(current);
      state.actors.splice(currentIndex, 1, next);
      clearCharacterPreviews(state, current.id);
    } else {
      state.actors.push(next);
    }
    Object.assign(next, spot);
    session.characterId = next.id;
    tell(state, `${next.name} is now in play.`).mapId = destination.id;
  },

  levelUpCharacter(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(actor.kind === 'player' && actor.level < 20 && !encounterAt(state, actor.mapId)
      && findMap(state, actor.mapId).travel?.startedAt == null && actor.shortRest?.status !== 'pending',
      'Level up outside combat, travel and pending rests.', 409);
    requireGame(data.confirm === true && data.expectedRevision === state.revision,
      'The campaign changed. Reopen level-up to review the latest sheet.', 409);
    const gained = levelGain(actor, data.sheet?.classLevels);
    const definition = rules.catalog.classes.find(entry => entry.id === gained);
    requireGame(definition, 'Add exactly one level without replacing existing classes or subclasses.', 409);
    const sheet = { ...data.sheet };
    if (data.hpChoice !== undefined || (sheet.hp === undefined && sheet.maxHp === undefined)) {
      const choice = data.hpChoice === undefined ? { method: 'fixed' } : data.hpChoice;
      const roll = choice?.method === 'rolled' ? choice.roll : undefined;
      requireGame(choice?.method === 'fixed' || (choice?.method === 'rolled' && Number.isInteger(roll)),
        'Choose class average or roll the selected class Hit Die.', 409);
      const con = sheet.abilities?.con === undefined ? actor.abilities.con : sheet.abilities.con;
      const health = levelHp(actor, definition, con, roll);
      requireGame(health, `Enter valid Constitution and a Hit Die roll from 1 to ${definition.hitDie}.`, 409);
      sheet.maxHp = health.maxHp;
      sheet.hp = health.hp;
    }
    const { hp, deathSaves } = applyCharacterSheet(actor, sheet);
    updateHp(state, actor, hp);
    if (deathSaves) actor.deathSaves = deathSaves;
    withVisual(tell(state, `${actor.name} advances to level ${actor.level}.`, 'system', actor.hidden ? session.id : null), 'level-up', actor);
  },
  editCharacter(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    requireGame(actor.kind === 'player', 'Only a player character has a character sheet.', 409);
    if (data.sheet?.customSpellDefinitions !== undefined) {
      const definitions = normalizeCustomSpells(data.sheet.customSpellDefinitions);
      const combat = encounterAt(state, actor.mapId);
      const strike = combat?.reaction?.strike;
      const pending = [actor.spellRitual?.spellId, combat?.readyActions?.[actor.id]?.spellId, strike?.actorId === actor.id ? strike.spellId : undefined];
      for (const id of pending.filter(isCustomSpellId)) {
        const current = actor.customSpellDefinitions?.find(spell => spell.id === id);
        requireGame(JSON.stringify(definitions.find(spell => spell.id === id)) === JSON.stringify(current),
          'Finish or cancel the pending action before changing this custom spell.', 409);
      }
    }
    const { hp, deathSaves } = applyCharacterSheet(actor, data.sheet);
    updateHp(state, actor, hp);
    if (deathSaves) actor.deathSaves = deathSaves;
  },

  adjustSpellSlots(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    const delta = integer(data.delta, -1, 1, 'Slot adjustment');
    if (!delta) return false;
    const level = data.level === 'pact' ? data.level : integer(Number(data.level), 1, 9, 'Spell slot level');
    const pact = level === 'pact' ? actor.pactMagic : null;
    const maximum = pact?.max ?? actor.maxSlots?.[level];
    requireGame(maximum > 0, 'Choose a spell slot on this character.');
    const remaining = pact?.current ?? actor.slots?.[level] ?? 0;
    const next = Math.min(maximum, Math.max(0, remaining + delta));
    if (next === remaining) return false;
    if (pact) pact.current = next;
    else (actor.slots ??= {})[level] = next;
  },

  setCompanionFollow(state, session, data) {
    const creature = controlledCreature(state, session, data.actorId);
    requireGame(creature.companionOwnerId && typeof data.follow === 'boolean', 'Choose a companion and a follow setting.', 409);
    creature.companionFollow = data.follow;
  },

  dismissCompanion(state, session, data) {
    const creature = controlledCreature(state, session, data.actorId);
    requireGame(creature.companionOwnerId, 'Choose an assigned companion.', 409);
    const combat = encounterAt(state, creature.mapId);
    requireGame(!combat?.reaction, 'Resolve the pending reaction first.', 409);
    if (creature.companionExpiresAt) {
      requireGame(session.role === 'dm' || !combat || combat.activeId === creature.id, 'Dismiss a summon on its turn.', 409);
      removeSummon(state, creature);
    } else {
      delete creature.companionOwnerId;
      delete creature.companionFollow;
    }
  },

  moveCompanion(state, session, data) {
    requireGame(session.role === 'player', 'Use normal creature controls as DM.', 403);
    const owner = controlled(state, session, session.characterId);
    liveActor(owner);
    const creature = targetFor(state, session, owner, data.actorId);
    const map = findMap(state, owner.mapId);
    requireGame(creature.kind !== 'player' && creature.companionOwnerId === owner.id && !creature.hidden,
      'This creature is not assigned to you.', 403);
    requireGame(!map.travel && !encounterAt(state, map.id), 'Companion movement is available only on static scenes outside combat.', 409);
    liveActor(creature);
    requireGame(!isAirborne(creature) && !creature.stealth && !creature.grapple && !heldCreature(state, creature) && currentSpeed(creature, null) > 0,
      'The creature cannot use this movement control.', 409);
    const destination = coordinates(map, data.x, data.y);
    const field = visionActive(state, map) ? visibleTo(state, map, owner) : null;
    const seen = point => !field || spaceTiles({ ...point, size: creature.size }).every(tile => field.at(tile.x, tile.y) >= SIGHT.darkvision);
    requireGame(seen(destination), 'Choose a visible destination.', 409);
    const plan = planMove(state, map, creature, destination);
    requireGame(plan.path.length && plan.path.every(seen), 'Choose an open path that you can see.', 409);
    return walkPath(state, null, map, creature, plan.path);
  },

  setPartyFollow(state, session, data) {
    requireGame(session.role === 'player', 'Only players can opt their own characters in to follow.', 403);
    const actor = controlled(state, session, data.actorId);
    const leader = targetFor(state, session, actor, data.targetId);
    const map = findMap(state, actor.mapId);
    requireGame(canLeadParty(actor) && canLeadParty(leader) && actor.id !== leader.id,
      'Choose another living party member.', 409);
    requireGame(!encounterAt(state, map.id) && map.travel?.startedAt == null && !isAirborne(actor) && !isAirborne(leader),
      'Follow a party member on the ground outside combat and active journeys.', 409);
    const seen = new Set([actor.id]);
    for (let next = leader; next; next = state.actors.find(other => other.id === next.partyFollow?.leaderId)) {
      requireGame(!seen.has(next.id), 'This would create a circular follow route.', 409);
      seen.add(next.id);
    }
    actor.partyFollow = { leaderId: leader.id, mapId: map.id, status: 'following' };
  },

  approachPartyMember(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const leader = targetFor(state, session, actor, data.targetId);
    requireGame(actor.kind === 'player' && leader.kind === 'player' && actor.id !== leader.id && leader.hp > 0,
      'Choose another living party member.', 409);
    requireGame(!map.travel && !encounterAt(state, map.id) && !isAirborne(actor) && !isAirborne(leader)
      && !actor.grapple && !heldCreature(state, actor), 'Approach a party member on the ground outside combat.', 409);
    if (distance(map, actor, leader) <= 5) return false;
    const field = session.role === 'player' && visionActive(state, map) ? visibleTo(state, map, actor) : null;
    const visible = point => !field || spaceTiles({ ...point, size: actor.size }).every(tile => field.at(tile.x, tile.y) >= SIGHT.darkvision);
    const candidates = new Map();
    for (const tile of spaceTiles(leader)) for (let dy = -gridWidth(actor); dy <= 1; dy++) for (let dx = -gridWidth(actor); dx <= 1; dx++) {
      const point = { x: tile.x + dx, y: tile.y + dy };
      if (point.x < 0 || point.y < 0 || point.x >= map.width || point.y >= map.height || !visible(point)) continue;
      const space = { ...actor, ...point };
      if (distance(map, space, leader) > 5 || !groundSpaceOpen(state, map, space, actor.id)) continue;
      candidates.set(point.x + ':' + point.y, point);
    }
    const choices = [...candidates.values()].map(point => ({point, ...planMove(state, map, actor, point)}))
      .filter(choice => choice.path.length && choice.path.every(visible)).sort((a,b) => a.cost - b.cost);
    requireGame(choices.length, 'No visible open path beside that party member.', 409);
    return sharedActions.move(state, session, { actorId: actor.id, ...choices[0].point });
  },

  move(state, session, data, directStep = false) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const destination = data.waypoints === undefined ? coordinates(map, data.x, data.y) : null;
    if (destination && actor.x === destination.x && actor.y === destination.y) return false;
    const combat = turnFor(state, actor);
    const flying = isAirborne(actor);
    const overloaded = actor.kind === 'player' && rules.carryingLoad(actor).overloaded;
    const canMove = currentSpeed(actor, combat, flying, nativeSwimAt(map, actor)) > 0;
    requireGame(!overloaded && canMove,
      overloaded ? `${actor.name} is carrying more than their capacity.` : `${actor.name} cannot move under their current conditions.`, 409);
    if (!destination) return commitPlannedMovement(state, session, actor, map, combat, data);
    const remaining = combat ? movementAt(map, actor, combat, destination) : Infinity;
    const plan = planMove(state, map, actor, destination, { directStep, remaining, combat });
    const path = plan.path;
    if (session.role === 'player' && actor.id !== session.characterId) {
      const known = knownMovement(state, map, actor, movementViewer(state, session, actor));
      requireGame(path.every(known.canSee), 'Choose a route you can see.', 409);
    }
    const dragged = heldCreature(state, actor);
    const cost = plan.cost + (dragged ? path.length * dragExtra(actor, dragged) : 0);
    requireGame(path.length, 'There is no open path to that square.', 409);
    requireGame(!combat || routeBudget(map, actor, combat, path, difficultSpellTiles(state, map, null, actor.altitude),
      dragged ? dragExtra(actor, dragged) : 0), `That path uses ${cost} ft, and ${remaining} ft remains this turn.`, 409);
    return walkPath(state, combat, map, actor, path, { reportBlockedDrag: true });
  },

  jump(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const combat = turnFor(state, actor);
    const { to, options } = jumpContext(state, session, actor, map, combat, data);
    const plan = jumpPlan(map, actor, to, options);
    const hidden = session.role === 'player';
    requireGame(!plan.reason && groundSpaceOpen(state, map, { ...to, size: actor.size }),
      hidden ? 'That landing or jump path is blocked.' : plan.reason ?? 'The landing is occupied or unstable.', 409);
    requireGame(!combat || plan.feet <= remainingMovement(actor, combat, false), 'You do not have enough movement left to jump.', 409);
    const requests = combat ? opportunityRequests(state, combat, map, actor, to) : [];
    if (requests.length) {
      combat.interruptedMove = { actorId: actor.id, path: [to], requests, jump: options };
      continueInterruptedMove(state, combat, map);
      return;
    }
    return finishJump(state, combat, map, actor, to, options);
  },

  fly(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    requireGame(actor.kind !== 'player' && flightSpeed(actor) > 0, 'Choose a creature with a Fly Speed.', 409);
    const dz = data.dz;
    requireGame(dz === 1 || dz === -1, 'Choose to ascend or descend 5 ft.');
    requireGame(dz < 0 || !actor.conditions?.includes('prone'), 'Stand up before taking flight.', 409);
    const combat = turnFor(state, actor);
    requireGame(currentSpeed(actor, combat, true) >= flightMovementCost(), 'This creature cannot fly under its current conditions.', 409);
    const map = findMap(state, actor.mapId);
    requireGame(!heldCreature(state,actor), 'Release the grapple before changing altitude.',409);
    const to = flightDestination(map, actor, dz);
    requireGame(to && canFlyStep(map, actor, to, flightOptions(state, map, actor)), 'There is no room to fly or land there.', 409);
    const difficult = difficultSpellTiles(state, map, null, to.altitude);
    requireGame(!combat || remainingMovement(actor, combat, true) >= flightMovementCost(difficultFlightTile(map, to, actor.size, difficult)),
      'You do not have enough movement to change altitude.', 409);
    return walkPath(state, combat, map, actor, [to]);
  },
  step(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    const dx = integer(data.dx, -1, 1, 'Horizontal step');
    const dy = integer(data.dy, -1, 1, 'Vertical step');
    const map = findMap(state, actor.mapId);
    if (!dx && !dy) return false;
    let to = { x: actor.x + dx, y: actor.y + dy };
    if (isAirborne(actor)) {
      to.altitude = actor.altitude;
      if (!canFlyStep(map, actor, to, flightOptions(state, map, actor))) return false;
    } else {
      const drift = staggerStep(actor, to, actor.drunkUntil, gameplayTime());
      if (drift !== to && groundStep(state, map, actor, actor, drift)) to = drift;
      else if (!groundStep(state, map, actor, actor, to)) return false;
    }
    return sharedActions.move(state, session, { actorId: actor.id, ...to }, true);
  },

  unarmedControl(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const target = targetFor(state, session, actor, data.targetId);
    const map = findMap(state, actor.mapId);
    requireGame(['grapple','push','prone'].includes(data.option), 'Choose grapple, push, or knock prone.');
    requireGame(actor.id !== target.id && target.hp > 0, 'Choose another living creature.', 409);
    requireGame(canGrappleSize(actor,target), 'Target must be at most one size larger.', 409);
    requireGame(!isAirborne(actor) && !isAirborne(target), 'Airborne grappling and shoving require DM adjudication.', 409);
    checkRange(state, actor, target, 5);
    confirmAttack(session, actor, target, data);
    const combat = turnFor(state, actor);
    requireGame(!combat || combat.action || combat.attacksRemaining > 0, combatResources.action, 409);
    if (data.option === 'grapple') {
      requireGame(freeHand(actor) && !heldCreature(state,actor), 'Free a hand or release your current grapple first.', 409);
      requireGame(!target.conditions?.includes('grappled') && !target.conditionImmunities?.includes('grappled'), 'That target cannot be grappled.', 409);
      requireGame(!actor.grapple && !heldCreature(state,target), 'Linked grapples require DM adjudication.', 409);
    }
    if (data.option === 'prone') requireGame(!target.conditionImmunities?.includes('prone'), 'That target is immune to being prone.', 409);
    if (combat) {
      if (combat.action) combat.attacksRemaining = actor.attacksPerAction ?? 1;
      combat.action = false;
      combat.attacksRemaining--;
    }
    if (rules.isRaging(actor) && !isAlly(actor,target)) extendRage(actor);
    const dc = grappleDC(actor);
    const better = ['str','dex'].sort((a,b) => (target.saveBonuses?.[b] ?? rules.abilityModifier(target.abilities?.[b]) + (target.saveIds?.includes(b) ? target.proficiency ?? 2 : 0))
      - (target.saveBonuses?.[a] ?? rules.abilityModifier(target.abilities?.[a]) + (target.saveIds?.includes(a) ? target.proficiency ?? 2 : 0)))[0];
    const autoFail = target.conditions?.some(c => ['paralyzed','petrified','stunned','unconscious'].includes(c));
    const ability = autoFail ? better : gameplayDie(target, 'Choose a saving throw against an unarmed manoeuvre', ['grapple-save-choice',better], () => ({ ability: better })).ability;
    const roll = autoFail ? null : rules.abilityCheck(target, { ability, save: true, dc,
      advantage: ability === 'dex' && target.conditions?.includes('restrained') ? 'disadvantage' : ability === 'dex' && target.dodging ? 'advantage' : 'normal' });
    const failed = !roll || roll.total < dc;
    const animation = { ...animationLocation('manoeuvre', actor, target), verb: data.option, outcome: 'resisted' };
    let outcome = failed ? 'fails the save' : 'resists';
    if (failed && data.option === 'grapple') {
      applyGrapple(target, actor);
      clearSeat(target);
      outcome = 'is grappled';
      animation.outcome = 'grappled';
    }
    if (failed && data.option === 'prone') {
      target.conditions = [...new Set([...(target.conditions ?? []),'prone'])];
      clearSeat(target);
      outcome = 'falls prone';
      animation.outcome = 'prone';
    }
    if (failed && data.option === 'push') {
      const point = pushPoint(actor,target);
      if (walkPath(state,null,map,target,[point],{forced:true})) {
        outcome = 'is pushed 5 ft';
        Object.assign(animation, { outcome: 'pushed', destination: actorPosition(target), moveId: target.lastMove.id });
      } else {
        outcome = 'fails the save, but terrain blocks the push';
        animation.outcome = 'blocked';
      }
    }
    const entry = tell(state, actor.name + ' attempts ' + data.option + ': ' + target.name + ' ' + outcome + '.', 'combat',
      actor.hidden || target.hidden ? session.id : null,
      roll ? diceEvent('Unarmed manoeuvre · '+ability.toUpperCase()+' save',roll,{summary:'DC '+dc+' · '+outcome}) : undefined, animation);
    entry.sightActors = [actor.id,target.id];
  },

  escapeGrapple(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    requireGame(actor.grapple && actor.conditions?.includes('grappled'), 'There is no tracked grapple to escape.', 409);
    requireGame(['athletics','acrobatics'].includes(data.skill), 'Choose Athletics or Acrobatics.');
    const combat = turnFor(state,actor,'action');
    const holder = state.actors.find(other => other.id === actor.grapple.sourceId && other.mapId === actor.mapId);
    const dc = actor.grapple.dc;
    const roll = rules.abilityCheck(actor,{skill:data.skill,dc});
    spend(combat,'action');
    const passed = roll.total>=dc;
    if (passed) clearGrapple(actor);
    const account = playerAccountForCharacter(state,actor.id);
    const animation = holder && { ...animationLocation('manoeuvre', actor, holder), verb: 'escape', outcome: passed ? 'escaped' : 'held' };
    const entry = tell(state, actor.name + (passed?' escapes the grapple.':' fails to escape the grapple.'), 'combat', account?.id ?? session.id,
      diceEvent('Escape grapple',roll,{summary:passed?'Escaped':'Still grappled'}), animation);
    entry.playerPrivateRoll = true;
  },

  releaseGrapple(state,session,data) {
    const actor = controlledCreature(state,session,data.actorId);
    const target = heldCreature(state,actor);
    requireGame(target,'No tracked grapple to release.',409);
    requireGame(!encounterAt(state,actor.mapId)?.reaction,'Resolve the pending reaction first.',409);
    clearGrapple(target);
    const entry=tell(state,actor.name+' releases '+target.name+'.','combat',actor.hidden||target.hidden?session.id:null,
      undefined,{ ...animationLocation('manoeuvre',actor,target),verb:'release',outcome:'released' });
    entry.sightActors=[actor.id,target.id];
  },

  attackObject(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const object = visibleObject(state, map, session, data.objectId);
    requireGame(canDamageProp(object) && object.durability && !object.destroyed, 'The DM has not enabled attacks on this object.', 409);
    requireGame(!state.actors.some(other => other.seatedAt === object.id), 'Clear the occupant before damaging this object.', 409);
    const combat = turnFor(state, actor);
    const check = data.method === 'break';
    requireGame(data.method == null || ['attack', 'break'].includes(data.method), 'Choose a weapon attack or a Strength check.');
    const defense = { name: object.name, ...object.durability };
    let dice, damage, result, outcome, strike;
    if (check) {
      requireGame(defense.breakDc != null, 'The DM has not enabled a Strength check for this object.', 409);
      requireGame(!isAirborne(actor) && !actor.seatedAt && canReachObject(map, actor, object), 'Stand within 5 ft and line of sight.', 409);
      requireGame(!combat || combat.action, combatResources.action, 409);
      spend(combat, 'action');
      dice = rules.abilityCheck(actor, { ability: 'str', dc: defense.breakDc, advantage: data.advantage });
      const success = dice.total >= defense.breakDc;
      damage = success ? defense.hp : 0;
      result = `Strength check ${dice.total} vs DC ${defense.breakDc} · ${success ? 'Broken' : 'Failed'}`;
      outcome = success ? 'success' : 'failure';
    } else {
      requireGame(!combat || combat.action || combat.attacksRemaining > 0, combatResources.action, 409);
      const profile = rules.getAttackProfile(actor, { attackId: data.attackId, unarmedOnly: data.unarmed === true });
      requireGame(!heldCreature(state, actor) || !catalogEntry('weapons', profile.id)?.properties?.includes('two-handed'),
        'Release the grapple before using a two-handed weapon.', 409);
      const range = profile.longRange ?? profile.range ?? 5;
      const visibleTiles = propTiles(object).filter(tile => distance(map, actor, tile) <= range
        && hasSpaceLineOfSight(map, actor, tile, { reach: range, ignoreObjectId: object.id, fromSeat: Boolean(actor.seatedAt) }));
      requireGame(visibleTiles.length, `Get within ${range} ft and clear line of sight to attack.`, 409);
      if (combat) {
        if (combat.action) combat.attacksRemaining = actor.attacksPerAction ?? 1;
        combat.action = false;
        combat.attacksRemaining--;
      }
      const resolved = rules.resolveAttack(actor, defense, {
        profile, advantage: data.advantage, distance: Math.min(...visibleTiles.map(tile => distance(map, actor, tile))),
        context: { disadvantage: actor.conditions?.some(condition => ['blinded', 'prone', 'restrained', 'poisoned'].includes(condition)) },
      });
      dice = { ...resolved.roll, diceGroups: resolved.diceGroups };
      damage = resolved.damage;
      result = `${profile.name} · ${dice.total} vs AC ${defense.ac} · ${resolved.hit
        ? (resolved.critical ? 'Critical hit' : 'Hit') + ' · ' + damage + ' damage' : damage ? 'Graze · ' + damage + ' damage' : 'Miss'}`;
      outcome = resolved.hit ? 'hit' : 'miss';
      strike = { hit: resolved.hit, checkTotal: dice.total, damage,
        verdict: (resolved.critical ? 'Critical hit' : resolved.hit ? 'Hit' : damage ? 'Graze' : 'Miss') + ' vs ' + object.name };

    }
    damageObject(state, map, object, damage);
    if (object.destroyed && !check) result += ' · Destroyed';
    endHiding(actor);
    const event = diceEvent(`${actor.name} · ${object.name}`, dice, { summary: result, outcome });
    if (event && strike) event.attack = strike;
    const entry = tell(state, `${actor.name} targets ${object.name}. ${result}.`, 'combat',
      actor.hidden || object.hidden ? session.id : null, event);
    entry.sightActors = [actor.id];
    if (!entry.privateTo && visionActive(state, map)) {
      resetVisibilityCache(state);
      entry.audience = state.actors.filter(viewer => viewer.kind === 'player' && viewer.mapId === map.id
        && visibleTo(state, map, viewer).canSee(object)).map(viewer => viewer.id);
    }
  },

  attack(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const target = targetFor(state, session, actor, data.targetId);
    requireGame(target.id !== actor.id && (!target.deathSaves?.dead && (target.hp > 0 || target.kind === 'player')),
      'Choose a creature that can be attacked.', 409);
    confirmAttack(session, actor, target, data);
    const combat = turnFor(state, actor);
    requireGame(!combat || combat.action || combat.attacksRemaining > 0, combatResources.action, 409);
    const profile = rules.getAttackProfile(actor, { attackId: data.attackId, unarmedOnly: data.unarmed === true });
    requireGame(!heldCreature(state,actor) || !catalogEntry('weapons',profile.id)?.properties?.includes('two-handed'), 'Release the grapple before using a two-handed weapon.',409);
    const range = profile.longRange ?? profile.range ?? 5;
    const cover = checkRange(state, actor, target, range, 'attack');
    if (combat) {
      if (combat.action) combat.attacksRemaining = actor.attacksPerAction ?? 1;
      combat.action = false;
      combat.attacksRemaining -= 1;
    }
    beginAttack(state, combat, session, actor, target, profile, data.advantage, cover);
  },

  beginSpellRitual(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const spell = rules.spellFor(actor, data.spellId);
    requireGame(spell?.custom && spell.ritual, 'Choose a custom spell with the Ritual tag.', 404);
    requireGame(!actor.spellRitual, 'Finish or cancel your current ritual first.', 409);
    requireGame(!encounterAt(state, actor.mapId) && actor.shortRest?.status !== 'pending'
      && findMap(state, actor.mapId).travel?.startedAt == null, 'Start rituals outside combat, rests and active travel.', 409);
    rules.prepareSpell(actor, actor, spell.id, { ritual: true, holdOnly: true });
    const startedAt = gameplayTime();
    const id = beginConcentration(state, actor, `Ritual · ${spell.name}`);
    actor.spellRitual = { id, spellId: spell.id, mapId: actor.mapId, startedAt, readyAt: startedAt + customRitualDuration };
    revealVerbalSpell(actor, spell);
  },

  cast(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const spell = rules.spellFor(actor, data.spellId);
    requireGame(spell, 'Choose a spell available to this character.', 404);
    requireGame(!spell.custom || spell.castingTime !== '1 Reaction', 'Cast this spell from its reaction prompt during an encounter.', 409);
    const ritual = ritualCast(state, actor, spell, data);
    const bonusSpell = (spell.castingTime ?? '').toLowerCase().includes('bonus action');
    requireGame(bonusSpell || !encounterAt(state, actor.mapId)?.surgeAction, 'Action Surge cannot be used for the Magic action.', 409);
    requireGame(!rules.isRaging(actor), 'You cannot cast spells while raging.', 409);
    if (hasSelectedTargets(spell)) {
      const map = findMap(state, actor.mapId);
      requireGame(map.travel?.startedAt == null, 'Pause the journey before casting.', 409);
      requireGame(data.previewRevision === state.revision, 'Review the updated targets before casting.', 409);
      const combat = turnFor(state, actor, bonusSpell ? 'bonus' : 'action');
      requireGame(!combat || !combat.spellSlotSpent || spell.level === 0, 'You already expended a spell slot this turn.', 409);
      const recipients = selectedSpellRecipients(state, session, actor, spell, data);
      const prepared = rules.prepareSpell(actor, actor, spell.id, { slotLevel: data.slotLevel, holdOnly: true, ritual });
      commitCastCosts(state, actor, prepared);
      spend(combat, bonusSpell ? 'bonus' : 'action');
      if (combat && spell.level > 0) combat.spellSlotSpent = true;
      revealVerbalSpell(actor, spell);
      const strike = selectedSpellStrike(actor, spell, prepared, recipients, data.advantage);
      if (!offerCounterspell(state, combat, spell, strike)) resumeSelectedSpell(state, combat, strike);
      return;
    }
    requireGame(data.targetIds === undefined, 'Choose a single creature or a map area for this spell.');
    if (isAreaSpell(spell) && (spell.type !== 'dispel-area' || data.point !== undefined || data.areaId !== undefined)) {
      return castAreaSpell(state, session, data, actor, spell);
    }
    requireGame(data.point === undefined && data.targetOverrides === undefined, 'This spell targets a creature.');
    const target = spellTarget(state, session, actor, spell, data.targetId);
    requireGame(spell.target !== 'enemy' || actor.id !== target.id, 'Choose another creature to target.');
    if (isOffensiveSpell(spell)) confirmAttack(session, actor, target, data);
    requireGame(spell.target !== 'ally' || isAlly(actor, target), 'Choose yourself or an ally.');
    const { cover, saveCover } = targetedSpellCover(state, actor, target, spell);
    const resource = (spell.castingTime ?? '').toLowerCase().includes('bonus action') ? 'bonus' : 'action';
    const combat = turnFor(state, actor, resource);
    requireGame(!combat || !combat.spellSlotSpent || spell.level === 0, 'You already expended a spell slot this turn.', 409);
    if (spell.type === 'heal' || spell.type === 'healing') requireGame(!target.deathSaves?.dead, 'That creature has died.', 409);
    const map = findMap(state, actor.mapId);
    const resize = prepareResize(state, map, session, actor, target, spell, data);

    requireGame(!combat || !['shield','counterspell','hellish-rebuke','feather-fall'].includes(spell.id), 'Cast this spell from its reaction prompt during an encounter.', 409);
    const prepared = rules.prepareSpell(actor, defenseFor(target, combat), spell.id, {
      slotLevel: data.slotLevel, holdOnly: true, ritual, distance: distance(map, actor, target),
      context: attackAdvantage(state, actor, target, data.advantage, spell.attackMode !== 'ranged'),
    });
    commitCastCosts(state, actor, prepared);
    spend(combat, resource);
    if (combat && spell.level > 0) combat.spellSlotSpent = true;
    revealVerbalSpell(actor, spell);
    const strike = { actorId: actor.id, targetId: target.id, spellId: spell.id, prepared, cover, saveCover, resize, advantage:data.advantage,
      dispelTarget: spell.id === 'dispel-magic' && data.targetId !== undefined,
      privateTo: actor.hidden || target.hidden ? session.id : null };
    if(offerCounterspell(state,combat,spell,strike))return;
    resumeCast(state,combat,strike);
  },

  resolveReaction(state, session, data) {
    const map = findMap(state, session.role === 'dm' ? data.mapId : mapIdForSeat(state, session));
    const combat = encounterAt(state, map.id);
    const reaction = combat?.reaction;
    requireGame(reaction && data.reactionId === reaction.id, 'That reaction is no longer pending.', 409);
    if (session.role !== 'dm') controlledCreature(state, session, reaction.responderId);
    requireGame(data.choice === 'use' || data.choice === 'pass', 'Choose to use the reaction or pass.');
    const responder = findActor(state, reaction.responderId);
    if (reaction.kind === 'custom-spell') {
      resolveCustomReaction(state, combat, session, data, reaction, responder);
      if (!combat.reaction) continueInterruptedMove(state, combat, map);
      return;
    }
    if(['counterspell','hellish-rebuke','feather-fall'].includes(reaction.kind)){
      resolveExtraReaction(state,combat,session,data,reaction,responder);
      if(!combat.reaction)continueInterruptedMove(state,combat,map);
      return;
    }
    let opportunityCover;
    if (data.choice === 'use') {
      requireGame(canReact(combat, responder), 'This reaction is unavailable. Choose Pass to continue.', 409);
      if (reaction.kind === 'shield') {
        requireGame(canUseShield(combat, responder), 'Shield is unavailable. Choose Pass to continue.', 409);
        rules.spendPreparedSlot(responder, rules.prepareSpell(responder, responder, 'shield'));
        revealVerbalSpell(responder, catalogEntry('spells', 'shield'));
        (combat.shields ??= []).push(responder.id);
        if (combat.activeId === responder.id) combat.spellSlotSpent = true;
        const animation = { ...animationLocation('spell', responder, responder), spellId: 'shield', school: 'abjuration', spellType: 'manual' };
        tell(state, `${responder.name} casts Shield and gains +5 AC until their next turn.`, 'magic',
          responder.hidden ? session.id : null, undefined, animation);
      } else {
        const mover = findActor(state, combat.interruptedMove.actorId);
        const reach = reaction.profile.reach ?? reaction.profile.range ?? 5;
        requireGame(mover.hp > 0 && distance(map, responder, mover) <= reach,
          'The creature is out of reach. Choose Pass to continue.', 409);
        requireGame(creatureInSight(state, map, responder, mover), 'The creature is out of sight. Choose Pass to continue.', 409);
        opportunityCover = attackCover(map, responder, mover, state.actors, reach);
        requireGame(opportunityCover !== 'total', 'Total cover blocks this attack. Choose Pass to continue.', 409);
      }
      (combat.reactionsUsed ??= []).push(responder.id);
    }
    delete combat.reaction;
    if (reaction.kind === 'shield') {
      if (reaction.strike.mode === 'selected') resumeSelectedSpell(state, combat, reaction.strike);
      else if (reaction.strike.spellId) finishSpell(state, combat, reaction.strike);
      else finishAttack(state, combat, reaction.strike);
    } else if (data.choice === 'use') {
      const mover = findActor(state, combat.interruptedMove.actorId);
      beginAttack(state, combat, session, responder, mover, reaction.profile, undefined, opportunityCover);
    }
    if (!combat.reaction) continueInterruptedMove(state, combat, map);
  },

  endTurn(state, session, data) {
    const mapId = data.actorId && session.role === 'dm' ? findActor(state, data.actorId).mapId
      : session.role === 'dm' ? data.mapId ?? state.mapId : mapIdForSeat(state, session);
    const combat = encounterAt(state, mapId);
    requireGame(combat, 'There is no encounter in progress.', 409);
    const id = data.actorId ?? (session.role === 'dm' ? combat.activeId : session.characterId);
    const actor = controlledCreature(state, session, id);
    turnFor(state, actor);
    requireGame(combat.activeId === actor.id, 'Only the active creature can end its turn.', 409);
    const map = findMap(state, mapId);
    greaseSave(state, map, actor);
    damagingSpellAreas(state, map, { actor, endTurn: true });
    advanceTurn(state, combat, mapId);
  },

  readyAction(state,session,data){
    const actor=controlledCreature(state,session,data.actorId);liveActor(actor);
    const combat=turnFor(state,actor,'action');requireGame(combat,'Ready is an encounter action.',409);
    requireGame(['attack','spell','manual'].includes(data.kind),'Choose attack, spell or DM-adjudicated action.');
    const trigger=text(data.trigger,160,'a perceptible trigger');
    requireGame(typeof data.trigger==='string'&&data.trigger.trim().length<=160,'Keep the trigger within 160 characters.');
    const r={id:randomUUID(),mapId:actor.mapId,kind:data.kind,trigger,description:data.kind==='manual'?text(data.description,100,'an action or movement description'):data.kind==='attack'?'One attack':'Spell'};
    if(data.kind==='spell'){
      const spell=rules.spellFor(actor,data.spellId);
      requireGame(spell&&/^(?:1 )?action$/i.test((spell.castingTime??'').trim()),'Choose a spell with a casting time of one action.');
      requireGame(!combat.surgeAction,'Action Surge cannot be used to Ready a spell.',409);
      requireGame(!combat.spellSlotSpent||spell.level===0,'You already expended a spell slot this turn.',409);
      r.spellId=spell.id;r.description=spell.name;
      r.prepared=rules.prepareSpell(actor,actor,spell.id,{slotLevel:data.slotLevel,holdOnly:true});
      rules.commitSpellCosts(actor,r.prepared);if(spell.level>0)combat.spellSlotSpent=true;
      revealVerbalSpell(actor, spell);
      clearReady(combat, actor);
      r.concentrationId=beginConcentration(state,actor,'Readied '+spell.name);
    }
    if (data.kind !== 'spell') clearReady(combat, actor);
    (combat.readyActions??={})[actor.id]=r;spend(combat,'action');
    const e=tell(state,actor.name+' readies an action.','combat',actor.hidden?session.id:null);e.sightActors=[actor.id];if(actor.hidden)e.dmOnly=true;
    if(r.kind==='spell')offerCounterspell(state,combat,rules.spellFor(actor,r.spellId),{mode:'ready',actorId:actor.id,targetId:actor.id,spellId:r.spellId,prepared:r.prepared});
  },
  resolveReady(state,session,data){
    const actor=controlledCreature(state,session,data.actorId),combat=encounterAt(state,actor.mapId);
    const r=combat?.readyActions?.[actor.id];
    requireGame(r&&r.id===data.readyId&&readyValid(combat,actor,r,incapacitated),'The Ready action has expired.',409);
    requireGame(!combat.reaction,'Resolve the pending reaction first.',409);
    requireGame(['use','cancel'].includes(data.choice),'Choose resolve or cancel.');
    if (data.choice === 'cancel') {
      clearReady(combat, actor);
      withVisual(tell(state, '', 'visual'), 'ready-cancel', actor);
      return;
    }
    requireGame(data.confirmTrigger===true,'Confirm that the declared trigger occurred.',409);
    requireGame(canReact(combat,actor),'Reaction unavailable.',409);
    const release = () => {
      consumeReady(combat, actor, r, requireGame, canReact);
      withVisual(tell(state, '', 'visual'), 'ready-release', actor);
    };
    if(r.kind==='attack'){
      const target=targetFor(state,session,actor,data.targetId);
      requireGame(target.id!==actor.id&&!target.deathSaves?.dead&&(target.hp>0||target.kind==='player'),'Choose a valid target.');
      confirmAttack(session,actor,target,data);
      const profile=rules.getAttackProfile(actor,{attackId:data.attackId,unarmedOnly:data.unarmed===true});
      requireGame(!heldCreature(state,actor)||!catalogEntry('weapons',profile.id)?.properties?.includes('two-handed'),'Release the grapple first.',409);
      const cover = checkRange(state, actor, target, profile.longRange ?? profile.range ?? 5, 'attack');
      release();beginAttack(state,combat,session,actor,target,profile,undefined,cover);return;
    }
    if(r.kind==='spell'){
      const spell=rules.spellFor(actor,r.spellId);
      requireGame(spell&&!rules.isRaging(actor),'Held spell unavailable.',409);
      if (hasSelectedTargets(spell)) {
        requireGame(data.previewRevision === state.revision, 'Review the updated targets before releasing the spell.', 409);
        const recipients = selectedSpellRecipients(state, session, actor, spell, data);
        release();
        resumeSelectedSpell(state, combat, selectedSpellStrike(actor, spell, r.prepared, recipients));
        return;
      }
      if(!isAreaSpell(spell)){
        const target=spellTarget(state,session,actor,spell,data.targetId);
        requireGame(spell.target!=='enemy'||actor.id!==target.id,'Choose another target.');
        requireGame(spell.target!=='ally'||isAlly(actor,target),'Choose an ally.');
        if(isOffensiveSpell(spell))confirmAttack(session,actor,target,data);
        const { cover, saveCover } = targetedSpellCover(state, actor, target, spell);
        if(spell.type==='heal'||spell.type==='healing')requireGame(!target.deathSaves?.dead,'That creature has died.',409);
        const map=findMap(state,actor.mapId);
        const resize = prepareResize(state, map, session, actor, target, spell, data);
        const prepared=rules.releaseHeldSpell(actor,defenseFor(target,combat,cover),spell.id,r.prepared,{distance:distance(map,actor,target),context:attackAdvantage(state,actor,target,undefined,spell.attackMode!=='ranged')});
        if (prepared.attackRolls?.length) endHiding(actor);
        release();
        const strike={actorId:actor.id,targetId:target.id,spellId:spell.id,prepared,cover,saveCover,resize,privateTo:actor.hidden||target.hidden?session.id:null};
        const hit=prepared.attackRolls?.findLast(x=>x.hit);
        if((hit||spell.id==='magic-missile'&&!combat.shields?.includes(target.id))&&offerShield(combat,target,strike,hit?.total))return;
        finishSpell(state,combat,strike);return;
      }
      // AoE targeting requires its existing preview transaction; Ready records the release
      // and slot use but the DM adjudicates an area effect instead of silently auto-targeting.
      release();
      if(spell.concentration)beginConcentration(state,actor,spell.name);
      const e=tell(state,actor.name+' releases a readied area spell; the DM resolves its effect.','magic',actor.hidden?session.id:null);e.sightActors=[actor.id];if(actor.hidden)e.dmOnly=true;return;
    }
    release();
    const e=tell(state,actor.name+' resolves a readied action; the DM adjudicates its effect.','combat',actor.hidden?session.id:null);e.sightActors=[actor.id];if(actor.hidden)e.dmOnly=true;
  },
  combatAction(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const combat = turnFor(state, actor, 'action');
    requireGame(combat, 'This action is only used during an encounter.', 409);
    requireGame(['dash', 'disengage', 'dodge'].includes(data.action), 'Choose Dash, Disengage, or Dodge.');
    if (data.action === 'dash' && !actor.conditions?.some((condition) => ['grappled', 'restrained'].includes(condition))) {
      const { spent, dashes } = movementUsed(actor, combat);
      combat.movementSpent = spent;
      combat.movementDashes = dashes + 1;
      combat.movement = remainingMovement(actor, combat);
    }
    if (data.action === 'dodge') actor.dodging = true;
    if (data.action === 'disengage') actor.disengaging = true;
    spend(combat, 'action');
    tell(state, `${actor.name} takes the ${data.action} action.`, 'combat', actor.hidden ? session.id : null);
  },

  hide(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    requireGame(!actor.stealth, 'That creature is already hiding.', 409);
    requireGame(!data.override || session.role === 'dm', 'Only the DM can rule that a creature can attempt to hide.', 403);
    const map = findMap(state, actor.mapId);
    const combat = turnFor(state, actor, 'action');
    const stealth = stealthScene(state, map);
    requireGame(data.override === true || stealth.canHide(actor),
      'Hide requires heavy obscurement or strong cover and a position outside enemy sight.', 409);
    const roll = rules.abilityCheck(actor, { skill: 'stealth', dc: HIDE_DC });
    const success = roll.total >= HIDE_DC;
    spend(combat, 'action');
    if (success) {
      actor.stealth = { mapId: map.id, dc: roll.total };
      delete actor.emote;
    }
    const summary = success ? `Hiding · Search DC ${roll.total}` : 'Hide failed · DC 15';
    stealthMessage(state, actor, `${actor.name} ${success ? 'is hiding' : 'fails to hide'}.`,
      diceEvent(`${actor.name} · Hide`, roll, { summary, outcome: success ? 'success' : 'failure' }));
  },

  revealStealth(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    if (!endHiding(actor)) return false;
    stealthMessage(state, actor, `${actor.name} is no longer hiding.`);
  },

  stand(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    requireGame(actor.conditions?.includes('prone'), 'That creature is already standing.', 409);
    requireGame(!actor.conditions.some((condition) => ['grappled', 'restrained'].includes(condition)),
      'You cannot stand while your Speed is 0.', 409);
    const combat = turnFor(state, actor);
    const cost = Math.floor(currentSpeed(actor, combat, isAirborne(actor), nativeSwimAt(findMap(state, actor.mapId), actor)) / 2);
    requireGame(!combat || remainingMovement(actor, combat) >= cost, 'You do not have enough movement to stand.', 409);
    if (combat) {
      const { spent, dashes } = movementUsed(actor, combat);
      combat.movementSpent = spent + cost;
      combat.movementDashes = dashes;
      combat.movement = remainingMovement(actor, combat);
    }
    actor.conditions = actor.conditions.filter((condition) => condition !== 'prone');
    tell(state, `${actor.name} stands up.`, 'combat', actor.hidden ? session.id : null);
  },

  deathSave(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    const combat = turnFor(state, actor);
    const saves = actor.deathSaves;
    requireGame(combat && actor.hp === 0 && saves && !saves.stable && !saves.dead,
      'Death saves are rolled on your turn while dying.', 409);
    requireGame(!combat.deathSaveRolled, 'You already rolled a death save this turn.', 409);
    combat.deathSaveRolled = true;
    const roll = rules.deathSaveRoll(actor);
    const { natural, total } = roll;
    const label = `${actor.name} · Death save`;
    if (natural === 20) {
      heal(state, actor, 1);
      tell(state, `${actor.name} rolls a natural 20 and regains 1 HP.`, 'dice', null,
        diceEvent(label, roll, { summary: 'Regains 1 HP' }));
      combat.action = true;
      combat.bonus = true;
      combat.movement = movementAt(findMap(state, actor.mapId), actor, combat);
      return;
    }
    if (total >= 10) saves.successes += 1;
    else saves.failures += natural === 1 ? 2 : 1;
    saves.stable = saves.successes >= 3;
    saves.dead = saves.failures >= 3;
    const status = saves.dead ? ' · dies' : saves.stable ? ' · stabilizes' : '';
    tell(state, `${actor.name} rolls ${total} on a death save (${saves.successes} successes, ${saves.failures} failures)${status}.`, 'dice', null,
      diceEvent(label, roll, { summary: saves.dead ? 'Dies' : saves.stable ? 'Stabilizes' : total >= 10 ? 'Success' : 'Failure', outcome: total >= 10 ? 'success' : 'failure' }));
  },

  roll(state, session, data) {
    const notation = text(data.notation, 32, 'a dice expression');
    let result = rules.rollDice(notation);
    if (/^1?d20$/i.test(notation) && ['advantage','disadvantage'].includes(data.advantage)) {
      const second=rules.rollDice(notation).total;
      const rolls=[result.total,second];
      const natural=data.advantage==='advantage'?Math.max(...rolls):Math.min(...rolls);
      result={...result,rolls,total:natural,natural,inspirationMode:data.advantage==='advantage'?1:-1,diceGroups:[{sides:20,faces:rolls,kept:rolls.indexOf(natural)}]};
    }
    const label = data.label ? text(data.label, 60, 'a roll label') : null;
    const entry = tell(state, `${session.name} rolls ${notation}${label ? ` · ${label}` : ''}: ${result.total} [${result.rolls.join(', ')}]`, 'dice',
      (session.role === 'dm' && data.secret === true) || (session.role === 'player' && data.privateRoll === true) ? session.id : null,
      diceEvent(`${session.name} · ${label ?? notation}`, result, { summary: label ? notation : undefined }));
    markSecretRoll(entry, session, data.secret);
    if (session.role === 'player' && data.privateRoll === true) entry.playerPrivateRoll = true;
    if (session.role === 'player') {
      const actor = state.actors.find(candidate => candidate.id === session.characterId && candidate.kind === 'player');
      if (actor) rememberInspirationRoll(state, actor, session, result,
        { label: label ?? notation, privateRoll: data.privateRoll === true });
    }
  },

  check(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    const dc = data.dc == null ? null : integer(data.dc, 1, 40, 'Difficulty Class');
    const result = rules.abilityCheck(actor, { ...data, dc: session.role === 'player' ? dc : undefined });
    const name = data.skill ? catalogEntry('skills', data.skill)?.name : catalogEntry('abilities', data.ability)?.name;
    const label = `${name ?? 'Ability'} ${data.save ? 'save' : 'check'}`;
    const passed = result.total >= dc;
    const outcome = dc == null ? '' : ` vs DC ${dc} · ${passed ? 'success' : 'failure'}`;
    const summary = dc == null ? undefined : `DC ${dc} · ${passed ? 'Success' : 'Failure'}`;
    const entry = tell(state, `${actor.name} rolls a ${label}: ${result.total}${outcome} [${result.rolls.join(', ')}]`, 'dice',
      actor.hidden || (session.role === 'dm' && data.secret === true) || (session.role === 'player' && data.privateRoll === true) ? session.id : null,
      diceEvent(`${actor.name} · ${label}`, result, { summary, outcome: dc == null ? undefined : passed ? 'success' : 'failure' }));
    markSecretRoll(entry, session, data.secret);
    if (session.role === 'player' && data.privateRoll === true) entry.playerPrivateRoll = true;
    if (session.role === 'player' && !result.diceGroups.some(group => group.label === 'Bardic Inspiration')) rememberInspirationRoll(state, actor, session, result,
      { label, dc, privateRoll: data.privateRoll === true || actor.hidden, mapId: data.privateRoll === true ? undefined : actor.mapId });
  },

  shiftObject(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const combat = turnFor(state, actor, 'action');
    const mode = data.mode ?? 'shift';
    requireGame(['shift', 'push', 'drag'].includes(mode) && (data.objectId ? !data.bodyId : data.bodyId),
      'Choose an object to push or a target to drag.');
    requireGame(mode !== 'shift' || !combat, 'Choose Push or Drag during an encounter.', 409);
    const subject = data.bodyId ? targetFor(state, session, actor, data.bodyId) : visibleObject(state, map, session, data.objectId);
    requireGame(data.from == null || data.from.x === subject.x && data.from.y === subject.y,
      'The target has moved. Select it again.', 409);
    let dx, dy;
    if (data.direction != null) {
      requireGame(Object.hasOwn(SCENERY_DIRECTIONS, data.direction), 'Choose a cardinal direction.');
      [dx, dy] = SCENERY_DIRECTIONS[data.direction];
    } else {
      const target = coordinates(map, data.x, data.y);
      dx = target.x - subject.x;
      dy = target.y - subject.y;
      requireGame(Math.abs(dx) + Math.abs(dy) === 1, 'Choose an adjacent destination in a cardinal direction.', 409);
    }
    const move = { mode, dx, dy, objectId: data.objectId, bodyId: data.bodyId,
      origin: { x: subject.x, y: subject.y }, actorFrom: { x: actor.x, y: actor.y }, seatId: session.id };
    const plan = planSceneryMove(state, map, actor, combat, move);
    if (session.role === 'player' && visionActive(state, map)) {
      const field = visibleTo(state, map, movementViewer(state, session, actor));
      const destinationTiles = data.bodyId ? spaceTiles(plan.subjectTo) : plan.positions.flatMap(propTiles);
      requireGame(destinationTiles.every(tile => field.at(tile.x, tile.y) >= SIGHT.darkvision)
        && (mode !== 'drag' || spaceTiles(plan.actorTo).every(tile => field.at(tile.x, tile.y) >= SIGHT.darkvision)),
      'Choose a move with a visible destination.', 409);
    }
    spend(combat, 'action');
    if (combat && mode === 'drag') {
      const point = { x: plan.actorTo.x, y: plan.actorTo.y };
      const requests = opportunityRequests(state, combat, map, actor, point);
      if (requests.length) {
        combat.interruptedMove = { actorId: actor.id, path: [point], requests, scenery: move };
        continueInterruptedMove(state, combat, map);
        return;
      }
    }
    commitSceneryMove(state, combat, map, actor, move, plan);
  },

  approachObject(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const object = visibleObject(state, map, session, data.objectId);
    if (canReachObject(map, actor, object)) return false;
    requireGame(!isAirborne(actor), 'Fly closer or land before approaching this object.', 409);
    const difficult = difficultSpellTiles(state, map);
    const choices = adjacentTiles(map, state, actor, object).map(point => {
      const path = findPath(map, actor, point, (x, y) => groundMovementBlocked(state, map, actor, x, y), Boolean(actor.seatedAt),
        { prone: actor.conditions?.includes('prone'), difficult });
      return { point, path, cost: routeMovement(map, actor, path, difficult).cost };
    }).filter(choice => choice.path.length).sort((a, b) => a.cost - b.cost);
    requireGame(choices.length, 'There is no open path to that object.', 409);
    return sharedActions.move(state, session, { ...choices[0].point, actorId: actor.id });
  },

  standFromSeat(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    requireGame(actor.seatedAt, 'This creature is already standing.', 409);
    const map = findMap(state, actor.mapId);
    const object = objectAt(map, actor.seatedAt);
    const point = isWalkable(map, actor.x, actor.y) ? { x: actor.x, y: actor.y } : adjacentTiles(map, state, actor, object)[0];
    requireGame(point, 'Clear a square beside the seat first.', 409);
    turnFor(state, actor);
    const wasLying = actor.lyingDown;
    const from = actorPosition(actor);
    clearSeat(actor);
    if (point.x !== actor.x || point.y !== actor.y) {
      actor.lastMove = { id: randomUUID(), from: { x: actor.x, y: actor.y }, path: [point] };
    } else delete actor.lastMove;
    Object.assign(actor, point);
    const entry = tell(state, `${actor.name} ${wasLying ? 'gets' : 'stands'} up.`, 'system', actor.hidden ? session.id : null);
    if (wasLying) entry.sightActors = [actor.id];
    greaseSave(state, map, actor, { from });
    releaseExitedSpellAreas(state, map, actor);
    webSave(state, map, actor, { from });
  },

  searchObjects(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const combat = turnFor(state, actor, 'action');
    spend(combat, 'action');
    const stealth = stealthScene(state, map);
    // Low-light dice depend only on the search area, not the presence of a hidden creature.
    let nearDim = false;
    const extent = gridWidth(actor) + 1;
    const level = actorLevel(map, actor);
    const airspace = describeAirspace(map);
    for (let y = Math.max(0, actor.y - 2); y <= Math.min(map.height - 1, actor.y + extent) && !nearDim; y++) {
      for (let x = Math.max(0, actor.x - 2); x <= Math.min(map.width - 1, actor.x + extent) && !nearDim; x++) {
        const tile = { x, y };
        nearDim = distance(map, actor, tile) <= 10 && stealth.observe(actor, tile) === SIGHT.dim;
        for (let altitude = Math.max(level - 2, elevationAt(map, x, y) + 1); altitude <= level + 2 && !nearDim; altitude++) {
          const point = { ...tile, altitude };
          nearDim = airspace.canHover(point) && stealth.observe(actor, point) === SIGHT.dim;
        }
      }
    }
    const roll = rules.abilityCheck(actor, { skill: 'perception', advantage: nearDim ? 'disadvantage' : 'normal' });
    const normal = roll.rolls[0] + roll.modifier;
    const discovered = (map.objects ?? []).filter(object => ((object.hidden && object.discoverable)||(object.illusion&&!object.illusionRevealed))
      && canReachObject(map, actor, object, 10) && propTiles(object).some(tile => playerCanSee(state, session, map, tile)
        && (stealth.observe(actor, tile) === SIGHT.dim ? roll.total : normal) >= object.dc));
    for (const object of discovered) {
      object.hidden = false;
      if (object.illusion) {
        object.illusionRevealed = true;
        object.open = true;
        object.locked = false;
      }
      objectVisual(state, map, object, object.illusion ? 'illusion' : 'discovery');
    }
    const summary = discovered.length ? `Found ${discovered.map(object => object.name).join(', ')}.` : 'Found nothing concealed nearby.';
    const creatures = state.actors.filter(other => other.mapId === map.id && other.id !== actor.id && !other.hidden && other.stealth
      && distance(map, actor, other) <= 10 && !stealth.detects(actor, other) && stealth.find(actor, other, normal, roll.total));
    for (const creature of creatures) if (!creature.stealth) {
      stealthMessage(state, creature, `${creature.name} was spotted and is no longer hiding.`);
    }
    const result = [discovered.length && summary, creatures.length && `Found ${creatures.map(other => other.name).join(', ')}.`]
      .filter(Boolean).join(' ') || summary;
    const lightNote = nearDim ? ` · Clear ${normal}, low light ${roll.total}` : '';
    stealthMessage(state, actor, `${actor.name} searches nearby. ${result}`,
      diceEvent(`${actor.name} · Search`, roll, { summary: result + lightNote }));
  },

  traverseRope(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const anchor = visibleObject(state, map, session, data.objectId);
    const end = map.objects?.find(object => object.id === anchor.ropeLink?.targetId && object.id !== anchor.id);
    requireGame(end, 'This rope route is unavailable.', 409);
    requireGame(!data.override || session.role === 'dm', 'Only the Dungeon Master can waive the rope check.', 403);
    const combat = turnFor(state, actor);
    const request = { objectId: anchor.id, targetId: end.id, x: end.x, y: end.y,
      director: session.role === 'dm', sessionId: session.id, override: data.override === true };
    const route = planRopeTraversal(state, map, actor, combat, request);
    if (combat) {
      const requests = opportunityRequests(state, combat, map, actor, route.destination);
      if (requests.length) {
        combat.interruptedMove = { actorId: actor.id, path: [route.destination], requests, rope: request };
        continueInterruptedMove(state, combat, map);
        return true;
      }
    }
    return finishRopeTraversal(state, map, actor, combat, request);
  },

  rotateMechanism(state, session, data) {
    const actor = controlledCreature(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const object = visibleObject(state, map, session, data.objectId);
    requireGame(object.mechanism && !object.destroyed && canReachObject(map, actor, object),
      'Stand within 5 ft and clear sight of an enabled mechanism.', 409);
    requireGame(data.direction === 'left' || data.direction === 'right', 'Choose a direction.');
    useObjectAction(state, actor);
    const { steps, position, activation } = object.mechanism;
    const turn = data.direction === 'left' ? -1 : 1;
    object.mechanism.position = (position + turn + steps) % steps;
    if (object.mechanism.position === activation) {
      fireObjectTrigger(state, map, object, 'rotate');
      signalSwitch(state, map, object.id);
    }
    const row = tell(state, `${actor.name} turns ${object.name} to position ${object.mechanism.position + 1}.`, 'system',
      actor.hidden || object.hidden ? session.id : null);
    if (!row.privateTo && visionActive(state, map)) {
      resetVisibilityCache(state);
      row.audience = state.actors.filter(viewer => viewer.kind === 'player' && viewer.mapId === map.id).filter(viewer => {
        const sight = visibleTo(state, map, viewer);
        return sight.canSee(object) && actorVisible(state, map, viewer, actor, sight);
      }).map(viewer => viewer.id);
    }
    row.sightActors = [actor.id];
    row.mapId = map.id;
  },

  interactObject(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const map = findMap(state, actor.mapId);
    const object = visibleObject(state, map, session, data.objectId);
    const definition = propType(object.type);
    const type = definition?.interaction;
    const action = data.action ?? 'use';
    const takingLoot = type === 'loot' && ['take', 'take-coins', 'take-all'].includes(action);
    requireGame(!object.destroyed || takingLoot, 'This object is destroyed.', 409);
    requireGame(type || object.trigger?.event === 'use'||object.placementPuzzle, 'This object is scenery.', 409);
    requireGame(!isAirborne(actor) || !['seat', 'travel'].includes(type), 'Land before using this object.', 409);
    requireGame(canReachObject(map, actor, object), 'Move within 5 ft and line of sight to interact.', 409);
    requireGame(!object.illusion||object.illusionRevealed,'This appears to be a solid wall.',409);
    const privateTo = object.hidden || actor.hidden ? session.id : null;
    const fireTrigger = () => fireObjectTrigger(state, map, object, 'use');
    if(object.mimic?.event==='use'){
      useObjectAction(state,actor);requireGame(revealDisguise(state,map,object),'The creature cannot emerge here. Ask the DM to clear its space.',409);return;
    }
    if(action==='place-item'){
      const puzzle=object.placementPuzzle;
      requireGame(puzzle&&!puzzle.completed,'This placement puzzle is unavailable.',409);
      const index=actor.inventory?.indexOf(data.itemId)??-1;
      requireGame(index>=0,'You do not carry that item.',409);
      requireGame(!puzzle.consume||data.itemId!==puzzle.itemId||![actor.weaponId,actor.armorId,actor.shieldId,actor.light?.itemId].includes(data.itemId),'Unequip the item before placing it.',409);
      useObjectAction(state,actor);
      if(data.itemId!==puzzle.itemId||!fireObjectTrigger(state,map,object,'place')){tell(state,actor.name+' tries an item. Nothing happens.','system',session.id);return;}
      if(puzzle.consume)actor.inventory.splice(index,1);
      puzzle.completed=true;tell(state,actor.name+' activates '+object.name+'.','system',privateTo);return;
    }

    if (type === 'read' && action === 'use') {
      if (!privateTo) tell(state, `${actor.name} inspects ${object.name}.`);
      const entry = tell(state, object.text ? `${actor.name} reads ${object.name}: ${object.text}` : `${actor.name} examines ${object.name}.`, 'system', session.id);
      if (object.type === 'magical-mirror') {
        withVisual(entry, 'mirror', actor);
        entry.visual.propId = object.id;
      }
      entry.readerId = session.id;
      const reading = {
        title: object.name, body: object.text || propType(object.type)?.description || 'There is no writing on this object.',
      };
      entry.reading = reading;
      entry.journalEntryId = captureJournalReading(state, session, map, object, reading).id;
      fireTrigger();
      return;
    }

    if (type === 'light') {
      const itemId = lightItemForProp(object.type);
      const profile = itemLight(itemId);
      const now = Date.now();
      if (action === 'oil-used' && profile?.oil) {
        if (!useUpOil(placedLightState(object, itemId, profile, now))) return false;
        object.lit = false;
        tell(state, `${actor.name} marks the oil in ${object.name} as used.`, 'system', privateTo);
        return;
      }
      if (action === 'take-light' && itemId) {
        requireGame(!actor.light?.lit, 'Extinguish your held light before taking this one.', 409);
        requireGame(!object.light || profile.oil || remainingLightMs(object.light, now) > 0, 'This light has burned out.', 409);
        const inventory = actor.inventory ??= [];
        requireGame(inventory.length < 100, 'Your inventory is full.', 409);
        useObjectAction(state, actor);
        inventory.push(itemId);
        storeLight(actor, { ...placedLightState(object, itemId, profile, now), rotation: placedPropRotation(object) }, now);
        map.objects = map.objects.filter(candidate => candidate.id !== object.id);
        clearTargetLinks(map, object.id);
        tell(state, `${actor.name} takes ${object.name}.`, 'system', privateTo);
        return;
      }
      if (action === 'use') {
        if (itemId) {
          const light = placedLightState(object, itemId, profile, now);
          if (object.lit) extinguishAction(state, actor, profile);
          else {
            lightWithFire(state, actor, object);
            if (profile.oil && remainingLightMs(light, now) === 0) fuelLantern(actor, light, now);
          }
        } else useObjectAction(state, actor);
        requireGame(setPlacedLight(object, !object.lit), 'This light has burned out.', 409);
        tell(state, `${actor.name} ${object.lit ? 'lights' : 'extinguishes'} ${object.name}.`, 'system', privateTo);
        fireTrigger();
        return;
      }
      if (['hood', 'unhood'].includes(action) && profile?.hood) {
        spend(turnFor(state, actor, 'bonus'), 'bonus');
        placedLightState(object, itemId, profile, now).hooded = action === 'hood';
        return;
      }
      if (action === 'refuel' && profile?.oil) {
        useObjectAction(state, actor);
        fuelLantern(actor, placedLightState(object, itemId, profile, now), now);
        return;
      }
      if (action === 'rotate-light' && profile?.cone) {
        useObjectAction(state, actor);
        setPropRotation(object, nextPropRotation(object.type, placedPropRotation(object)));
        return;
      }
    }

    const lieDown = action === 'lie-down';
    if (lieDown) requireGame(definition?.sleepSurface, 'Choose a bed or bedroll to lie down.', 409);
    if (type === 'seat' && (action === 'use' || lieDown)) {
      requireGame(gridWidth(actor) === 1, 'This creature is too large for that seat.', 409);
      if (lieDown && actor.seatedAt === object.id) {
        if (actor.lyingDown) return false;
      } else {
        requireGame(!actor.seatedAt, 'Get up before choosing another seat.', 409);
        requireGame(!state.actors.some(creature => creature.seatedAt === object.id)
          && !occupied(state, map.id, object.x, object.y, actor.id), 'That seat is occupied.', 409);
      }
      useObjectAction(state, actor);
      const point = { x: object.x, y: object.y };
      if (point.x !== actor.x || point.y !== actor.y) {
        actor.lastMove = { id: randomUUID(), from: { x: actor.x, y: actor.y }, path: [point] };
      } else if (actor.seatedAt !== object.id) delete actor.lastMove;
      actor.seatedAt = object.id;
      const from = actorPosition(actor);
      Object.assign(actor, point);
      if (greaseSave(state, map, actor, { from })) return;
      releaseExitedSpellAreas(state, map, actor);
      webSave(state, map, actor, { from });
      if (lieDown) {
        actor.lyingDown = true;
        delete actor.emote;
        const entry = tell(state, `${actor.name} lies down on ${object.name}.`, 'system', privateTo);
        entry.sightActors = [actor.id];
      } else {
        tell(state, `${actor.name} sits on ${object.name}.`, 'system', privateTo);
      }
      fireTrigger();
      return;
    }

    useObjectAction(state, actor);
    if (['door','loot'].includes(type)&&['use-key','combination'].includes(action)) {
      const success=trySpecialLock(actor,object,action,data.code,requireGame);
      if(success)object.locked=false;
      const entry=tell(state,success?actor.name+' unlocks '+object.name+'.':actor.name+' cannot unlock '+object.name+'.','system',privateTo);entry.sightActors=[actor.id];
      return;
    }
    if (['door', 'loot'].includes(type) && action === 'unlock') {
      requireGame(!object.specialLock||object.specialLock.pickAllowed,'This lock requires its key or combination.',409);
      requireGame(object.locked, 'This object is already unlocked.', 409);
      const roll = rules.abilityCheck(actor, { skill: 'sleight-of-hand', dc: object.dc });
      const success = roll.total >= object.dc;
      if (success) object.locked = false;
      tell(state, `${actor.name} ${success ? 'unlocks' : 'fails to unlock'} ${object.name}.`, 'dice', privateTo,
        diceEvent(`${actor.name} · Lock check`, roll, { summary: `DC ${object.dc} · ${success ? 'Unlocked' : 'Still locked'}`, outcome: success ? 'success' : 'failure' }));
      return;
    }
    if (['door', 'loot'].includes(type) && action === 'use') {
      requireGame(!object.illusion,'The illusion has dissipated.',409);
      requireGame(!object.locked || object.open, 'It is locked. Try to unlock it first.', 409);
      const open = !object.open;
      if (type === 'door') toggleDoor(state, map, object, open);
      else object.open = open;
      tell(state, `${actor.name} ${open ? 'opens' : 'closes'} ${object.name}.`, 'system', privateTo);
      fireTrigger();
      return;
    }
    if (takingLoot) {
      requireGame(object.open || object.destroyed, 'Open the container to take its contents.', 409);
      const items = object.items ??= [];
      const index = items.indexOf(data.itemId);
      if (action === 'take') requireGame(index >= 0, 'That item has already been taken.', 409);
      if (action === 'take-coins') requireGame(object.coins > 0, 'There are no coins left.', 409);
      const transfer = action === 'take-all' ? [...items] : action === 'take' ? [items[index]] : [];
      const coins = action === 'take' ? 0 : object.coins ?? 0;
      requireGame(transfer.length || coins, 'The container is empty.', 409);
      actor.inventory ??= [];
      requireGame(actor.inventory.length + transfer.length <= 100, 'Your inventory is full.', 409);
      actor.inventory.push(...transfer);
      actor.gold = (actor.gold ?? 0) + coins;
      if (action === 'take-all') object.items = [];
      else if (action === 'take') items.splice(index, 1);
      if (coins) object.coins = 0;
      const names = transfer.map(id => catalogEntry('items', id)?.name ?? id);
      if (coins) names.push(`${coins} gp`);
      tell(state, `${actor.name} takes ${names.join(', ')} from ${object.name}.`, 'system', privateTo);
      return;
    }
    if (type === 'consume' && action === 'use') {
      requireGame(!object.spent, 'This object has already been used.', 409);
      object.spent = true;
      const message = `${actor.name} ${propType(object.type).consumes ?? 'uses'} ${object.name}.`;
      if (object.type === 'mug') drinkAle(state, actor, message, privateTo);
      else if (object.type === 'feast') eatFood(state, actor, message, privateTo, 'platter');
      else tell(state, message, 'system', privateTo);
      fireTrigger();
      return;
    }
    if (type === 'lever' && action === 'use') {
      const fixture = !object.trigger && (map.objects ?? []).find(entry => entry.id === object.linkId && entry.id !== object.id);
      if (fixture) {
        const linkedType = propType(fixture.type)?.interaction;
        if (linkedType === 'door') {
          if (!fixture.open) fixture.locked = false;
          toggleDoor(state, map, fixture, !fixture.open);
        }
        if (linkedType === 'light') setPlacedLight(fixture, !fixture.lit);
        if (linkedType === 'trap') fixture.armed = !fixture.armed;
      }
      const fired = fireTrigger();
      object.on = !object.on;
      signalSwitch(state, map, object.id);
      tell(state, `${actor.name} pulls ${object.name}.${fixture || fired ? ' The mechanism clicks.' : ''}`, 'system', privateTo);
      return;
    }
    if (type === 'trap' && (action === 'use' || action === 'disarm')) {
      if (action === 'use' && object.trigger?.event === 'use') {
        requireGame(fireTrigger(), 'This mechanism needs to be reset.', 409);
        tell(state, `${actor.name} triggers ${object.name}.`, 'system', privateTo);
        return;
      }
      requireGame(object.armed, 'The trap is already disarmed.', 409);
      const roll = rules.abilityCheck(actor, { skill: 'sleight-of-hand', dc: object.dc });
      const success = roll.total >= object.dc;
      if (success) object.armed = false;
      tell(state, `${actor.name} ${success ? 'disarms' : 'fails to disarm'} ${object.name}.`, 'dice', privateTo,
        diceEvent(`${actor.name} · Disarm trap`, roll, { summary: `DC ${object.dc} · ${success ? 'Disarmed' : 'Still armed'}`, outcome: success ? 'success' : 'failure' }));
      return;
    }
    if (type === 'travel' && action === 'use') {
      requireGame(actor.kind === 'player' || session.role === 'dm', 'A party member must lead the way.', 403);
      requireGame(object.targetMapId, 'This passage has no destination yet.', 409);
      const destination = findMap(state, object.targetMapId);
      const characters = object.travelScope === 'actor' ? [actor]
        : state.actors.filter(candidate => candidate.kind === 'player' && candidate.mapId === map.id);
      const moved = transferCharacters(state, characters, destination, stairArrival(destination, object));
      fireTrigger();
      if (moved) {
        if (object.travelScope !== 'actor' && map.id === state.mapId
          && state.actors.every(candidate => candidate.kind !== 'player' || candidate.mapId === destination.id)) {
          if (state.combat) setEncounter(state, state.mapId, state.combat);
          state.mapId = destination.id;
        }
        const label = object.travelScope === 'actor' ? `${actor.name} arrives` : 'The group arrives';
        tell(state, `${label} at ${destination.name}.`).mapId = destination.id;
      }
      return moved;
    }
    if (type === 'drink' && action === 'use') {
      requireGame(!object.spent, 'The fountain’s magic is spent.', 409);
      const roll = rules.rollDice('1d8+2', { label: 'Healing', roller: actor });
      const restored = Math.min(actor.maxHp - actor.hp, roll.total);
      requireGame(restored > 0, 'You are already at full health.', 409);
      heal(state, actor, restored);
      object.spent = true;
      tell(state, `${actor.name} drinks from ${object.name} and regains ${restored} HP.`, 'magic', privateTo,
        diceEvent(`${actor.name} · Healing fountain`, roll, { summary: `${restored} HP restored` }));
      fireTrigger();
      return;
    }
    if (action === 'use' && object.trigger?.event === 'use') {
      requireGame(fireTrigger(), 'This mechanism needs to be reset.', 409);
      tell(state, `${actor.name} triggers ${object.name}.`, 'system', privateTo);
      return;
    }
    throw new GameError('That interaction is unavailable.', 409);
  },

  chat(state, session, data) {
    const actor = data.actorId ? controlled(state, session, data.actorId)
      : session.characterId && findActor(state, session.characterId);
    const speaker = actor ? actor.name : session.role === 'dm' ? `DM ${session.name}` : session.name;
    tell(state, `${speaker}: ${text(data.text, 500, 'a message')}`, 'chat',
      actor?.hidden ? session.id : null);
  },

  equip(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const item = catalogEntry('items', data.itemId);
    const armor = catalogEntry('armor', data.itemId);
    const combat = turnFor(state, actor);
    requireGame(!combat || !armor || armor.group === 'shield', 'Change armor outside combat.', 409);
    if (combat && armor?.group === 'shield') spend(turnFor(state, actor, 'action'), 'action');
    else requireGame(!combat || !combat.weaponEquipped, 'You already changed weapons this turn.', 409);
    const gear = rules.equip(actor, data.itemId, data.remove === true);
    if (combat && !armor) combat.weaponEquipped = true;
    tell(state, `${actor.name} ${data.remove === true ? 'unequips' : 'equips'} ${item?.name ?? gear.name}.`, 'system', actor.hidden ? session.id : null);
  },

  useItem(state, session, data) {
    const actor = controlled(state, session, data.actorId);
    liveActor(actor);
    const item = catalogEntry('items', data.itemId);
    const index = actor.inventory?.indexOf(data.itemId) ?? -1;
    requireGame(item && index >= 0, 'That item is not in your inventory.', 409);
    const privateTo = actor.hidden ? session.id : null;
    if (itemLight(item.id)) return useCarriedLight(state, actor, item, data.lightAction, privateTo);
    if (item.id === 'explorers-pack') {
      const contents = ['backpack', 'bedroll', 'oil', 'oil', 'tinderbox', 'waterskin',
        ...Array(10).fill('rations'), ...Array(10).fill('torch')];
      requireGame(actor.inventory.length - 1 + contents.length <= 100, 'Make more room in your inventory before unpacking.', 409);
      useObjectAction(state, actor);
      actor.inventory.splice(index, 1, ...contents);
      tell(state, `${actor.name} unpacks ${item.name}.`, 'system', privateTo);
      return;
    }
    if (item.id === 'healers-kit') {
      const target = data.targetId ? targetFor(state, session, actor, data.targetId) : state.actors.find(candidate =>
        candidate.mapId === actor.mapId && candidate.kind === 'player' && candidate.hp === 0 && candidate.deathSaves
        && !candidate.deathSaves.dead && !candidate.deathSaves.stable && !candidate.hidden
        && distance(findMap(state, actor.mapId), actor, candidate) <= 5);
      requireGame(target?.hp === 0 && target.deathSaves && !target.deathSaves.dead && !target.deathSaves.stable, 'Move within 5 ft of a dying creature to stabilize it.', 409);
      checkRange(state, actor, target, 5);
      spend(turnFor(state, actor, 'action'), 'action');
      const used = actor.itemUses ??= {};
      used[item.id] = (used[item.id] ?? 0) + 1;
      if (used[item.id] === 10) {
        actor.inventory.splice(index, 1);
        delete used[item.id];
      }
      target.deathSaves = { successes: 0, failures: 0, stable: true, dead: false };
      tell(state, `${actor.name} stabilizes ${target.name} with a healer’s kit.`, 'system', privateTo);
      return;
    }
    if (item.id === 'waterskin') {
      tell(state, '', 'system', privateTo, undefined, {
        ...animationLocation('drink', actor, actor), vessel: 'waterskin', startedAt: gameplayTime(),
      });
      return;
    }
    if (item.id === 'ale') {
      useObjectAction(state, actor);
      actor.inventory.splice(index, 1);
      drinkAle(state, actor, `${actor.name} drinks a mug of ale.`, privateTo);
      return;
    }
    if (item.id === 'rations') {
      useObjectAction(state, actor);
      actor.inventory.splice(index, 1);
      eatFood(state, actor, `${actor.name} eats a day’s rations.`, privateTo, 'rations');
      return;
    }
    if (item.id === 'bell') {
      useObjectAction(state, actor);
      const entry = tell(state, `${actor.name} rings a bell.`, 'system', privateTo);
      const map = findMap(state, actor.mapId);
      const center = gridWidth(actor) / 2;
      entry.sightActors = [actor.id];
      entry.audioCue = { kind: 'bell', mapId: map.id, startedAt: Date.now(), x: actor.x + center,
        y: actorLevel(map, actor) + .6, z: actor.y + center };
      return;
    }
    const healingPotions = {
      'potion-of-healing': '2d4+2', 'potion-of-greater-healing': '4d4+4',
      'potion-of-superior-healing': '8d4+8', 'potion-of-supreme-healing': '10d4+20',
      'potion-of-healing-greater': '4d4+4', 'potion-of-healing-superior': '8d4+8',
      'potion-of-healing-supreme': '10d4+20',
    };
    const expression = item.healing ?? healingPotions[item.id];
    requireGame(typeof expression === 'string', 'This item has no automated action.', 409);
    const target = data.targetId ? targetFor(state, session, actor, data.targetId) : actor;
    checkRange(state, actor, target, 5);
    const combat = turnFor(state, actor, 'bonus');
    const roll = rules.rollDice(expression, { label: 'Healing', roller: actor });
    const amount = roll.total;
    heal(state, target, amount);
    actor.inventory.splice(index, 1);
    spend(combat, 'bonus');
    tell(state, `${actor.name} uses ${item.name}. ${target.name} receives ${amount} HP of healing.`, 'magic',
      actor.hidden || target.hidden ? session.id : null,
      diceEvent(`${actor.name} · ${item.name}`, roll, { summary: `Healing for ${target.name}` }));
  },
};

function resolveLegendary(state,session,data){
  const actor=findActor(state,data.actorId),combat=encounterAt(state,actor.mapId);
  requireGame(!combat?.reaction&&!state.gameplayRollReview,'Resolve pending reactions and rolls first.',409);
  const description=spendLegendary(actor,combat,data,requireGame,incapacitated);
  const entry=tell(state,actor.name+' '+description,'combat',actor.hidden?session.id:null);
  const cue = { legendaryAction: 'legendary-action', legendaryResistance: 'legendary-resistance', lairAction: 'lair-action' }[data.type];
  withVisual(entry, cue, actor);
  entry.playerText = actor.name + ({ legendaryAction: ' declares a legendary action.', legendaryResistance: ' uses Legendary Resistance.', lairAction: ' declares a lair action.' })[data.type];
}

function planGroupRelocation(state, data) {
  const map = findMap(state, data.mapId);
  requireGame(!map.travel && !encounterAt(state, map.id), 'Group relocation is available only on static maps outside combat.', 409);
  requireGame(Array.isArray(data.actorIds) && data.actorIds.length >= 2 && data.actorIds.length <= 50
    && new Set(data.actorIds).size === data.actorIds.length, 'Select 2–50 distinct creatures.');
  const ids = new Set(data.actorIds);
  const actors = data.actorIds.map(id => findActor(state, id));
  requireGame(actors.every(actor => actor.mapId === map.id && actor.kind !== 'player' && actor.hp > 0
    && !isAirborne(actor)), 'Select living, grounded non-player creatures on this scene.', 409);
  const anchor = actors[0];
  const target = data.target == null ? null : coordinates(map, data.target.x, data.target.y);
  const dx = target ? target.x - anchor.x : integer(data.dx, -map.width, map.width, 'Horizontal offset');
  const dy = target ? target.y - anchor.y : integer(data.dy, -map.height, map.height, 'Vertical offset');
  requireGame(dx !== 0 || dy !== 0, 'Choose a destination away from the current formation.');
  const remaining = { ...state, actors: state.actors.filter(actor => !ids.has(actor.id)) };
  const reserved = [];
  const members = actors.map(actor => {
    const from = { x: actor.x, y: actor.y, size: actor.size };
    const to = { x: actor.x + dx, y: actor.y + dy, size: actor.size };
    const blocked = !groundSpaceOpen(remaining, map, to, actor.id, reserved);
    reserved.push(to);
    return { id: actor.id, name: actor.name, from, to, blocked, canMove: !blocked };
  });
  // A creature left behind still occupies its starting footprint. A newly
  // blocked member can prevent others from moving, so propagate until stable.
  const staying = members.filter(member => member.blocked);
  for (const stationary of staying) {
    for (const member of members) {
      if (!member.canMove || !spacesOverlap(member.to, stationary.from)) continue;
      member.canMove = false;
      staying.push(member);
    }
  }
  const key = createHash('sha256').update(JSON.stringify([map.id, members])).digest('hex');
  return { actors, preview: { dx, dy, members, key } };
}

export function previewGroupRelocation(state, session, data) {
  requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master outside player preview can place a formation.', 403);
  return planGroupRelocation(state, data).preview;
}

const dmActions = {
  editOverworld: regionalActions.editOverworld,
  manageOverworldJourney: regionalActions.manageOverworldJourney,
  setGhostSpectator(state, _session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(isDeadCharacter(actor), 'Ghost spectators must be dead player characters.', 409);
    if (data.witnessId === null) {
      delete actor.ghostSpectator;
      return;
    }
    const witness = state.actors.find(candidate => candidate.id === data.witnessId);
    requireGame(eligibleWitness(actor, witness), 'Choose a conscious player character in the same scene.', 409);
    actor.ghostSpectator = { witnessId: witness.id, mapId: actor.mapId };
  },
  resolveOverworldVisit: regionalActions.resolveOverworldVisit,
  resolveSpellArea(state, _session, data) {
    const area = state.spellAreas?.find(area => area.id === data.areaId && area.mapId === data.mapId);
    requireGame(area, 'That spell area is no longer active on this scene.', 404);
    requireGame(['advance', 'end'].includes(data.choice), 'Choose whether to advance or end the effect.');
    requireGame(data.choice === 'end' || !encounterAt(state, area.mapId), 'Combat rounds already advance the spell area.', 409);
    if (data.choice === 'end') removeSpellArea(state, area);
    else {
      const rounds = area.obscurement ? integer(data.rounds ?? 1, 1, 600, 'Rounds to advance') : 1;
      advanceWebFire(state, findMap(state, area.mapId), () => true, area.id);
      tickSpellAreas(state, area.mapId, other => other === area, rounds);
    }
  },

  advanceSpellCondition(state, _session, data) {
    const effect = state.timedConditions?.find(row => row.id === data.effectId && row.duration === 'spell');
    requireGame(effect && !encounterAt(state, effect.mapId), 'Choose a free-roam spell condition to advance.', 409);
    tickSpellConditions(state, effect.mapId, row => row === effect);
  },

  igniteWebCell(state, _session, data) {
    const map = findMap(state, data.mapId);
    const at = coordinates(map, data.cell?.x, data.cell?.y);
    const level = integer(data.cell?.elevation, -20, 100, 'Web elevation');
    requireGame(igniteWeb(state, map, (cell, area) => area.id === data.areaId && cell.x === at.x && cell.y === at.y
      && cell.elevation === level), 'Choose an active Web cell that is not already burning.', 409);
  },

  assignCompanion(state, _session, data) {
    const creature = findActor(state, data.actorId);
    requireGame(creature.kind !== 'player' && !encounterAt(state, creature.mapId), 'Assign a non-player creature outside combat.', 409);
    if (!data.ownerId) { delete creature.companionOwnerId; delete creature.companionFollow; return; }
    const owner = findActor(state, data.ownerId);
    requireGame(owner.kind === 'player' && owner.mapId === creature.mapId && owner.hp > 0 && creature.hp > 0 && !creature.hidden && findMap(state, owner.mapId).travel?.startedAt == null,
      'Choose a player and visible creature on the same static scene.', 409);
    if (creature.companionOwnerId !== owner.id) delete creature.companionFollow;
    creature.companionOwnerId = owner.id;
  },

  summonCompanion(state, _session, data) {
    const owner = findActor(state, data.ownerId);
    const map = findMap(state, owner.mapId);
    const combat = encounterAt(state, map.id);
    requireGame(owner.kind === 'player' && owner.hp > 0 && map.travel?.startedAt == null && !combat?.reaction,
      'Choose a living owner in a scene with no pending reaction or travel.', 409);
    requireGame(state.actors.length < 240, 'The campaign has too many creatures.', 409);
    const minutes = integer(data.minutes, 1, 1440, 'Summon duration in minutes');
    const creature = makePlacement({ mapId: map.id, ...actorPosition(owner), kind: 'npc',
      monsterId: data.monsterId, name: data.name, color: creatureTokenColor('npc') });
    const point = data.x === undefined && data.y === undefined ? nearestGroundSpace(state, map, creature)
      : coordinates(map, data.x, data.y);
    requireGame(point && !isAirborne(point) && groundSpaceOpen(state, map, { ...creature, ...point }),
      'Choose an open space for the summon.', 409);
    Object.assign(creature, point, { companionOwnerId: owner.id, companionExpiresAt: gameplayTime() + minutes * 60000 });
    delete creature.altitude;
    state.actors.push(creature);
    if (combat) {
      const { turn } = rollInitiative(creature);
      // Keep the committed turn in place, even when the new creature rolled higher.
      const active = combat.activeId;
      combat.order.push(turn);
      combat.order.sort(compareInitiative);
      combat.index = combat.order.findIndex(entry => entry.id === active);
    }
    const entry = tell(state, `${creature.name} appears beside ${owner.name}.`, 'magic');
    entry.mapId = map.id;
    entry.sightActors = [owner.id, creature.id];
  },

  relocateGroup(state, _session, data) {
    requireGame(data.partial === undefined || typeof data.partial === 'boolean', 'Choose a valid relocation mode.');
    const { actors, preview } = planGroupRelocation(state, data);
    if (data.partial || data.target || data.previewKey !== undefined) {
      requireGame(data.previewKey === preview.key, 'The formation or its destinations changed. Review the new preview before moving.', 409);
    }
    const blocked = preview.members.filter(member => member.blocked);
    requireGame(data.partial || !blocked.length, 'Group not moved. Blocked destinations: ' + blocked.map(member => member.name).join(', '), 409);
    const destinations = new Map(preview.members.filter(member => member.canMove).map(member => [member.id, member.to]));
    requireGame(destinations.size > 0, 'No creature can move to its destination.', 409);
    for (const actor of actors) {
      const point = destinations.get(actor.id);
      if (!point) continue;
      actor.x = point.x;
      actor.y = point.y;
      delete actor.lastMove;
      clearSeat(actor);
      delete actor.altitude;
    }
  },
  configureLegendary(state,_session,data){const actor=findActor(state,data.actorId);requireGame(!encounterAt(state,actor.mapId),'End the encounter before changing legendary configuration.',409);configureLegendary(actor,data,requireGame);},
  legendaryAction(state,session,data){return resolveLegendary(state,session,data);},
  legendaryResistance(state,session,data){return resolveLegendary(state,session,data);},
  lairAction(state,session,data){return resolveLegendary(state,session,data);},
  configureMimic(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);if(data.enabled===false){delete object.mimic;return;}requireGame(propType(object.type)?.interaction==='loot' && !object.durability && !object.movable && !object.environmentAttack,'Choose an ordinary loot prop without additional interactions enabled.');requireGame(!(object.items?.length||object.coins),'Empty the disguise container first; configure loot separately.',409);requireGame(catalogEntry('monsters',data.monsterId),'Choose a creature from the catalog.');requireGame(['use','manual'].includes(data.event),'Choose use or linked/manual reveal.');const name=data.name?text(data.name,48,'creature name'):undefined;object.mimic={monsterId:data.monsterId,event:data.event,...(name?{name}:{})};},
  revealMimic(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);requireGame(revealDisguise(state,map,object),'No configured disguise or insufficient room.',409);},
  advanceTriggers(state, _session, data) {
    const map = findMap(state, data.mapId);
    const releases = (state.triggerQueue ?? []).some(row => row.mapId === map.id
      && row.remaining <= 1 && row.effects.some(effect => effect.action === 'release-hazard'));
    requireGame(!releases || !encounterAt(state, map.id)?.reaction, 'Resolve the pending reaction before releasing the environmental attack.', 409);
    advanceTriggers(state, map, triggerEffect);
  },
  configurePlacementPuzzle(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);if(data.enabled===false){delete object.placementPuzzle;return;}requireGame(catalogEntry('items',data.itemId),'Choose a catalog item.');requireGame(object.trigger?.event==='place','Configure a placement trigger first.',409);requireGame(!object.durability,'Disable durability before setting a placement puzzle.',409);requireGame(typeof data.consume==='boolean','Choose whether the item is consumed.');object.placementPuzzle={itemId:data.itemId,consume:data.consume,completed:false};object.triggerFired=false;},
  configureSwitchPuzzle(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    if (data.enabled === false) {
      if (!object.switchPuzzle) return false;
      delete object.switchPuzzle;
    } else object.switchPuzzle = buildSwitchPuzzle(state, map, object, data);
    object.triggerFired = false;
    clearSourceQueue(state, map, object);
  },
  resetPuzzle(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);requireGame(object.placementPuzzle||object.switchPuzzle,'Choose a puzzle.');if(object.placementPuzzle)object.placementPuzzle.completed=false;if(object.switchPuzzle){object.switchPuzzle.completed=false;object.switchPuzzle.progress=0;}object.triggerFired=false;state.triggerQueue=(state.triggerQueue??[]).filter(q=>q.mapId!==map.id||q.sourceId!==object.id);},
  configureSpecialLock(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);requireGame(['door','loot'].includes(propType(object.type)?.interaction)&&!object.illusion,'Choose a door or container.');requireGame(data.mode==='none'||!object.open||propType(object.type)?.interaction!=='door'||canCloseDoor(state,map,object),'Clear the doorway first.',409);configureLock(object,data,requireGame);},
  grantLockKey(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId),actor=findActor(state,data.actorId);return grantKey(actor,object,requireGame);},
  configureCompartment(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);requireGame(propType(object.type)?.interaction==='loot','Choose a container.');requireGame(typeof data.enabled==='boolean','Choose conceal or reveal.');object.hidden=data.enabled;object.discoverable=data.enabled;object.dc=integer(data.dc,1,40,'Discovery DC');if(data.enabled)object.open=false;},
  configureIllusion(state,_session,data){const map=findMap(state,data.mapId),object=objectAt(map,data.objectId);requireGame(object.type==='secret-door'||object.type==='stone-door','Choose a stone or secret door.');requireGame(['conceal','reveal','remove'].includes(data.mode),'Choose an illusion mode.');if(data.mode==='remove'){delete object.illusion;delete object.illusionRevealed;return;}requireGame(!object.durability, 'Disable durability before making an illusory wall.', 409);requireGame(data.mode==='reveal'||canCloseDoor(state,map,object),'Clear the wall footprint first.',409);object.illusion=true;object.illusionRevealed=data.mode==='reveal';object.hidden=false;object.open=object.illusionRevealed;object.locked=false;delete object.specialLock;object.dc=integer(data.dc,1,40,'Discovery DC');},
  addTimedCondition(state,_session,data){addEffect(state,data,{requireGame,conditions:CONDITIONS,encounterAt});},
  editTimedCondition(state,_session,data){const row=state.timedConditions?.find(e=>e.id===data.effectId);requireGame(row&&['turn','round'].includes(row.duration),'Choose a timed condition.',404);row.remaining=integer(data.count,1,100,'Remaining duration');},
  removeTimedCondition(state,_session,data){requireGame(removeEffect(state,data.effectId),'Condition effect not found.',404);},
  saveHazard(state,_session,data){
    const hazard=validateHazard(data,requireGame);const list=state.hazards??=[];
    const old=list.find(h=>h.id===data.hazardId);
    requireGame(data.hazardId==null||old,'Hazard not found.',404);
    requireGame(old||list.length<30,'Maximum 30 saved hazards.',409);
    if(old)Object.assign(old,hazard);else list.push({...hazard,id:randomUUID()});
  },
  deleteHazard(state,_session,data){requireGame(state.hazards?.some(h=>h.id===data.hazardId),'Hazard not found.',404);state.hazards=state.hazards.filter(h=>h.id!==data.hazardId);},
  applyHazard(state,session,data){
    const actor=findActor(state,data.actorId);const map=findMap(state,actor.mapId);
    requireGame(!map.travel?.startedAt&&!encounterAt(state,map.id)?.reaction,'Stop travel and resolve reactions first.',409);
    requireGame(data.confirm===true,'Confirm damage.',409);
    const saved=[...hazardDefaults,...(state.hazards??[])].find(h=>h.id===data.hazardId);
    const h=saved??validateHazard(data,requireGame);
    const combat=encounterAt(state,map.id),privateTo=actor.hidden?session.id:null;
    if(h.id==='fall'&&offerExtraReaction(state,combat,'feather-fall',{actorId:actor.id,targetId:actor.id,hazard:h,privateTo},reactionOrder(combat)))return;
    finishHazard(state,actor,h,privateTo);
  },
  duplicateScene(state,_session,data) {
    const copy = duplicateScene(state,data.mapId,data.name,requireGame);
    tell(state, 'Scene duplicated (' + copy.count + ' map(s)).', 'system', _session.id).dmOnly = true;
  },
  clearGrapple(state,_session,data) {
    const actor=findActor(state,data.actorId);
    requireGame(clearGrapple(actor),'No tracked grapple to clear.',409);
  },
  ...rollRequestActions.dm,
  ...shortRestActions.dm,
  expireBardicInspiration(state, _session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(hasBardicInspiration(actor), 'No Bardic Inspiration is active.', 409);
    delete actor.bardicInspiration;
  },
  setClassFeatureRemaining(state, _session, data) {
    const actor = findActor(state, data.actorId);
    const feature = featureResources(actor).find(entry => entry.id === data.featureId);
    requireGame(feature, 'That character does not have this class feature.', 409);
    const remaining = integer(data.remaining, 0, feature.max, 'Remaining uses');
    setFeatureRemaining(actor, feature, remaining);
  },
  ...inspirationActions.dm,
  ...createSecretRollActions({ requireGame, tell }),
  ...soundscapeActions({ requireGame, findMap, integer }),
  ...soundEmitterActions({ requireGame, findMap, integer }),

  createPlayerAccount(state, _session, data) {
    const name = playerName(data.name);
    const existing = playerAccountNamed(state, name);
    requireGame(!existing, existing?.removed ? 'Restore the removed account to reuse this name.' : 'A player account already uses that name.', 409);
    newSeat(state, 'player', name);
    const pending = pendingPlayerRequestNamed(state, name);
    if (pending) state.playerAccountRequests = state.playerAccountRequests.filter(request => request.id !== pending.id);
  },

  approvePlayerRequest(state, _session, data) {
    const request = (state.playerAccountRequests ?? []).find(row => row.id === data.requestId);
    requireGame(request, 'That request is no longer pending.', 404);
    requireGame(!playerAccountNamed(state, request.name), 'An account already uses that name.', 409);
    newSeat(state, 'player', request.name);
    state.playerAccountRequests = state.playerAccountRequests.filter(row => row.id !== request.id);
  },

  rejectPlayerRequest(state, _session, data) {
    requireGame((state.playerAccountRequests ?? []).some(row => row.id === data.requestId), 'That request is no longer pending.', 404);
    state.playerAccountRequests = state.playerAccountRequests.filter(row => row.id !== data.requestId);
  },

  deletePlayerAccount(state, _session, data) {
    const account = findPlayerAccount(state, data.accountId);
    requireGame(account.removed, 'Remove this account before permanently deleting it.', 409);
    requireGame(data.confirm === true, 'Explicitly confirm permanent account deletion.', 409);
    const ids = new Set([account.characterId, ...(account.inactiveCharacters ?? []).map(actor => actor.id)].filter(Boolean));
    requireGame(!state.actors.some(actor => ids.has(actor.id)), 'Take the player out of play before deleting the account.', 409);
    revokePlayerBrowsers(state, account.id);
    state.outOfPlay = (state.outOfPlay ?? []).filter(actor => !ids.has(actor.id));
    for (const actor of state.actors) if (ids.has(actor.companionOwnerId)) {
      delete actor.companionOwnerId;
      delete actor.companionFollow;
    }
    delete state.playerAccounts[account.id];
  },

  removePlayerAccount(state, _session, data) {
    const account = findPlayerAccount(state, data.accountId);
    if (account.removed) return false;
    account.removed = true;
    revokePlayerBrowsers(state, account.id);
    const actor = state.actors.find(({ id }) => id === account.characterId);
    if (actor) takeCharacterOutOfPlay(state, actor);
  },

  restorePlayerAccount(state, _session, data) {
    const account = findPlayerAccount(state, data.accountId);
    if (!account.removed) return false;
    requireAccountSpace(state);
    delete account.removed;
  },

  ...presetActions({ requireGame, text, integer, findMap, coordinates, validateObjectPosition, makePlacement, tell }),
  ...storeyActions({ requireGame, findMap, coordinates, integer, text, validateObjectPosition }),
  ...mapEditActions({ requireGame, findMap, integer }),

  createTravelMap(state, _session, data) {
    requireGame(!state.setupPending, 'Finish campaign setup before creating a map.', 409);
    createTravelMap(state, data);
    state.mapId ??= state.maps.at(-1).id;
  },

  setTravelMotion(state, _session, data) {
    return setTravelMotion(state, data, { tell });
  },

  setTravelPace(state, _session, data) {
    return setTravelPace(state, data);
  },

  carveDungeon(state, _session, data) {
    const map = findMap(state, data.mapId);
    const from = coordinates(map, data.from?.x, data.from?.y);
    const to = coordinates(map, data.to?.x, data.to?.y);
    const options = data.layout === 'corridor' ? {
      roomAt: describeRooms(map).roomAt,
      actors: state.actors.filter(actor => actor.mapId === map.id),
    } : undefined;
    const plans = planDungeon(map, from, to, data.layout, data.floor, data.width, options);
    requireGame(plans.length, 'Choose a valid dungeon shape with space to paint.');
    const edited = { ...map, tiles: map.tiles.map(row => [...row]) };
    let changed = false;
    for (const point of plans) changed = paintTerrain(state, edited, point, [point], true) || changed;
    if (!changed) return false;
    requireClearAirspace(state, map, edited);
    requireSupportedFootprints(state, map, edited);
    map.tiles = edited.tiles;
    return true;
  },

  paintElevation(state, _session, data) {
    const map = findMap(state, data.mapId);
    requireGame(Array.isArray(data.tiles) && data.tiles.length > 0 && data.tiles.length <= 600, 'Paint up to 600 tiles at a time.');
    const tiles = data.tiles.map(point => coordinates(map, point?.x, point?.y));
    const edited = { ...map, elevations: { ...map.elevations } };
    if (!paintElevation(edited, tiles, data.height)) return false;
    requireClearAirspace(state, map, edited);
    requireSupportedFootprints(state, map, edited);
    map.elevations = edited.elevations;
    return true;
  },

  setElevationLink(state, _session, data) {
    const map = findMap(state, data.mapId);
    const from = coordinates(map, data.from?.x, data.from?.y);
    const to = coordinates(map, data.to?.x, data.to?.y);
    const edited = { ...map, elevations: { ...map.elevations }, elevationLinks: { ...map.elevationLinks } };
    let changed = false;
    if (data.connection == null || data.connection === 'remove') {
      changed = setElevationLink(edited, from, to, data.connection);
    } else {
      const plan = planElevationRoute(map, from, to, data.connection, mapOccupants(state, map.id));
      requireGame(!plan.error, plan.error, 409);
      for (const tile of plan.changes) changed = paintElevation(edited, [tile], tile.height) || changed;
      for (const link of plan.links) changed = setElevationLink(edited, link.from, link.to, data.connection) || changed;
    }
    if (!changed) return false;
    requireClearAirspace(state, map, edited);
    requireSupportedFootprints(state, map, edited);
    map.elevations = edited.elevations;
    map.elevationLinks = edited.elevationLinks;
    return true;
  },

  setSceneVision(state, _session, data) {
    const map = findMap(state, data.mapId);
    const previous = sceneVision(map);
    const { enabled = previous.enabled, remember = previous.remember, ambient = previous.ambient } = data;
    requireGame(typeof enabled === 'boolean' && typeof remember === 'boolean' && LIGHT_LEVELS.includes(ambient),
      'Choose valid vision and light settings.');
    if (map.vision && previous.enabled === enabled && previous.remember === remember && previous.ambient === ambient) return false;
    map.vision = { enabled, remember, ambient };
  },

  setPlayerRoofs(state, _session, data) {
    requireGame(typeof data.visible === 'boolean', 'Choose whether players see roofs.');
    if ((state.playerRoofs !== false) === data.visible) return false;
    state.playerRoofs = data.visible;
  },

  setVisionPreview(state, session, data) {
    const actor = state.actors.find(actor => actor.id === data.actorId && actor.kind === 'player');
    requireGame(data.actorId === null || actor, 'Choose a player character to preview.', 404);
    if ((session.previewActorId ?? null) === data.actorId) return false;
    session.previewActorId = data.actorId;
  },

  setupCampaign(state, _session, data) {
    requireGame(state.setupPending === true, 'Campaign setup is already complete.', 409);
    requireGame(typeof data.includeStarter === 'boolean', 'Choose whether to include the starter scenes.');
    const name = text(data.name, 50, 'a campaign name');
    if (data.includeStarter) {
      const starter = createStarterCampaign();
      state.maps = starter.maps;
      state.mapId = starter.mapId;
      state.actors = starter.placements.map(makePlacement);
    }
    state.name = name;
    delete state.setupPending;
  },

  setCampaignName(state, _session, data) {
    state.name = text(data.name, 64, 'a campaign name');
  },

  createMap(state, _session, data) {
    requireGame(!state.setupPending, 'Finish campaign setup before creating a map.', 409);
    requireGame(state.maps.length < 24, 'This campaign already has 24 maps.', 409);
    const width = integer(data.width, 6, 48, 'Width');
    const height = integer(data.height, 6, 48, 'Height');
    const name = text(data.name, 64, 'a map name');
    requireGame(!MAP_PRESETS.includes(data.theme) || (width >= 12 && height >= 10),
      'Furnished maps need at least 12 by 10 tiles.');
    const map = createMap({ id: randomUUID(), name, width, height, theme: data.theme });
    state.maps.push(map);
    state.mapId ??= map.id;
  },

  renameMap(state, _session, data) {
    findMap(state, data.mapId).name = text(data.name, 64, 'a map name');
  },

  deleteMap(state, _session, data) {
    const trip = state.overworld?.journey;
    requireGame(!trip || ![trip.mapId, trip.from, trip.to].includes(data.mapId), 'Finish the overworld journey before deleting its scene.', 409);
    return deleteMap(state, data, { requireGame, openSquare });
  },

  activateMap(state, _session, data) {
    const map = findMap(state, data.mapId);
    const moved = transferCharacters(state, state.actors.filter(({ kind }) => kind === 'player'), map);
    if (state.mapId === map.id && !moved) return false;
    if (state.combat) setEncounter(state, state.mapId, state.combat);
    state.mapId = map.id;
    tell(state, `The party arrives at ${map.name}.`).mapId = map.id;
  },

  sendCharacters(state, _session, data) {
    const map = findMap(state, data.mapId);
    requireGame(Array.isArray(data.actorIds) && data.actorIds.length, 'Select at least one character to send.');
    const characters = [...new Set(data.actorIds)].map(id => findActor(state, id));
    requireGame(characters.every(actor => actor.kind === 'player'), 'Choose player characters to send.');
    if (!transferCharacters(state, characters, map)) return false;
    tell(state, `${characters.map(actor => actor.name).join(', ')} ${characters.length === 1 ? 'arrives' : 'arrive'} at ${map.name}.`).mapId = map.id;
  },

  setTile(state, _session, data) {
    return paintTerrain(state, findMap(state, data.mapId), data, [data], true);
  },

  setSceneLighting(state, _session, data) {
    requireGame(['day', 'dusk', 'night'].includes(data.lighting), 'Choose daylight, dusk, or night.');
    const map = findMap(state, data.mapId);
    if ((map.lighting ?? 'day') === data.lighting) return false;
    map.lighting = data.lighting;
  },

  setSceneWeather(state, _session, data) {
    const map = findMap(state, data.mapId);
    const previous = normalizeWeather(map.weather);
    const { weather=previous.type, intensity=previous.intensity } = data;
    requireGame(isWeatherType(weather) && isWeatherIntensity(intensity), 'Choose a weather type and intensity.');
    if (previous.type === weather && previous.intensity === intensity) return false;
    map.weather = { type: weather, intensity };
  },

  paintRoof(state, _session, data) {
    requireGame(['cover', 'open', 'auto'].includes(data.roof), 'Choose a roof brush.');
    requireGame(Array.isArray(data.tiles) && data.tiles.length > 0 && data.tiles.length <= 600, 'Paint up to 600 tiles at a time.');
    const map = findMap(state, data.mapId);
    const overrides = { ...map.roofOverrides };
    let changed = false;
    for (const point of data.tiles) {
      const { x, y } = coordinates(map, point?.x, point?.y);
      const key = `${x},${y}`;
      if (data.roof === 'auto') {
        if (Object.hasOwn(overrides, key)) {
          delete overrides[key];
          changed = true;
        }
      } else if (overrides[key] !== data.roof) {
        overrides[key] = data.roof;
        changed = true;
      }
    }
    if (!changed) return false;
    requireClearAirspace(state, map, { ...map, roofOverrides: overrides });
    map.roofOverrides = overrides;
    return true;
  },

  paintTiles(state, _session, data) {
    requireGame(Array.isArray(data.tiles) && data.tiles.length > 0 && data.tiles.length <= 600, 'Paint up to 600 tiles at a time.');
    return paintTerrain(state, findMap(state, data.mapId), data, data.tiles, false);
  },

  placeObject(state, _session, data) {
    const map = findMap(state, data.mapId);
    const objects = map.objects ??= [];
    requireGame(objects.length < 300, 'This map already has 300 objects.', 409);
    const source = data.copyId ? objectAt(map, data.copyId) : null;
    const type = source?.type ?? data.objectType;
    requireGame(propType(type), 'Choose an object from the library.', 404);
    const { x, y } = coordinates(map, data.x, data.y);
    const id = randomUUID();
    const object = source ? { ...structuredClone(source), id, x, y } : standardObject(id, type, x, y);
    setPropRotation(object, data.rotation ?? placedPropRotation(object));
    if (source) {delete object.ropeLink;renewLock(object);delete object.switchPuzzle;delete object.placementPuzzle;if(['place','sequence'].includes(object.trigger?.event))delete object.trigger;}
    if (object.targetStairId) {
      delete object.targetMapId;
      delete object.targetPoint;
      delete object.targetStairId;
    }
    validateObjectPosition(state, map, object);
    objects.push(object);
  },

  releaseEnvironmentalAttack(state, session, data) {
    const preview = previewEnvironmentalAttack(state, session, data);
    requireGame(data.confirm === true && data.previewRevision === preview.revision,
      'Review the current impact area before releasing the attack.', 409);
    const map = findMap(state, data.mapId);
    requireGame(preview.available && releaseEnvironmentalAttack(state, map, objectAt(map, data.objectId)),
      'The attack is spent or unavailable. Check the object, travel, and any pending reactions.', 409);
  },

  rearmEnvironmentalAttack(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    requireGame(object.environmentAttack && object.environmentSpent && !object.destroyed, 'Choose a spent environmental attack.', 409);
    object.environmentSpent = false;
  },

  configureRope(state, _session, data) {
    const map = findMap(state, data.mapId);
    const anchor = objectAt(map, data.objectId);
    requireGame(anchor.type === 'rope-anchor', 'Choose a rope anchor.');
    if (data.targetId == null) {
      detachRope(map, anchor);
      return;
    }
    const end = objectAt(map, data.targetId);
    requireGame(end.id !== anchor.id && availableRope(map, anchor, end),
      'Use two clear anchors within 30 ft. Climbing anchors must be adjacent and level crossings must be straight.', 409);
    requireGame(!end.ropeLink || end.ropeLink.targetId === anchor.id, 'Unlink the other anchor before joining it to this one.', 409);
    requireGame(validRopeCheck(data.dc), 'Choose an Athletics DC of 1–40, or leave it blank.');
    detachRope(map, anchor);
    const dc = data.dc ?? null;
    anchor.ropeLink = { targetId: end.id, dc };
    end.ropeLink = { targetId: anchor.id, dc };
  },

  resetMechanism(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    requireGame(object.mechanism && !object.destroyed, 'Choose an intact rotating mechanism.', 409);
    resetMechanism(state, map, object);
  },

  updateObject(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    const definition = propType(object.type);
    const next = { ...object };
    const changesPosition = data.x !== undefined || data.y !== undefined || data.rotation !== undefined;
    if (changesPosition) {
      next.slideId = undefined;
      requireGame(!state.actors.some(actor => actor.seatedAt === object.id), 'Ask the occupant to stand before moving the seat.', 409);
      Object.assign(next, coordinates(map, data.x ?? object.x, data.y ?? object.y));
      if (data.rotation !== undefined) setPropRotation(next, data.rotation);
    }
    if (data.durability !== undefined) {
      next.durability = data.durability === null ? undefined : durabilityConfig(data.durability);
      next.destroyed = next.durability?.hp === 0;
      requireGame(!next.destroyed || !state.actors.some(actor => actor.seatedAt === object.id), 'Clear the occupant before destroying the object.', 409);
    }
    if (data.moveWeight !== undefined) {
      requireGame(data.moveWeight === null || validMoveWeight(data.moveWeight), 'Use a weight of 1–100,000 lb.');
      next.moveWeight = data.moveWeight ?? undefined;
    }
    if (data.movable !== undefined) {
      requireGame(typeof data.movable === 'boolean' && (!data.movable || canMoveProp({ ...next, destroyed: false })),
        'Only eligible furniture and storage can be made moveable.');
      next.movable = data.movable;
    }
    if (data.name !== undefined) next.name = text(data.name, 60, 'an object name');
    if (data.text !== undefined) next.text = shortText(data.text, 1200, 'description');
    if (data.dc !== undefined) next.dc = integer(data.dc, 1, 40, 'Difficulty Class');
    for (const flag of ['hidden', 'discoverable', 'open', 'locked', 'lit', 'armed', 'spent']) {
      if (typeof data[flag] === 'boolean') next[flag] = data[flag];
    }
    if (data.items !== undefined && definition.interaction === 'loot') {
      requireGame(Array.isArray(data.items) && data.items.length <= 30 && data.items.every(id => catalogEntry('items', id)),
        'Choose up to 30 items from the equipment catalog.');
      next.items = [...data.items];
    }
    if (data.coins !== undefined && definition.interaction === 'loot') next.coins = integer(data.coins, 0, 100000, 'Gold pieces');
    if (data.linkId !== undefined && definition.interaction === 'lever') {
      const fixture = data.linkId ? objectAt(map, data.linkId) : null;
      requireGame(!fixture || ['door', 'light', 'trap'].includes(propType(fixture.type)?.interaction),
        'Link a door, light, or trap.');
      next.linkId = fixture?.id;
    }
    let mechanismChanged = false;
    if (data.mechanism !== undefined) {
      const config = data.mechanism;
      if (config === null) {
        requireGame(!(map.objects ?? []).some(item => item.switchPuzzle?.order.includes(object.id)),
          'Remove this dial from switch sequences before disabling it.', 409);
        mechanismChanged = Boolean(object.mechanism);
        next.mechanism = undefined;
        if (next.trigger?.event === 'rotate' && data.trigger === undefined) next.trigger = undefined;
      } else {
        const { steps, start, activation } = config;
        requireGame(canRotateMechanism(next) && validMechanism({ steps, start, activation, position: start }),
          'Choose 2–8 positions and a valid starting and activation position.');
        mechanismChanged = !object.mechanism || ['steps', 'start', 'activation'].some(key => object.mechanism[key] !== config[key]);
        if (mechanismChanged) next.mechanism = { steps, start, activation, position: start };
      }
      if (mechanismChanged) next.triggerFired = false;
    }
    const sequenceChanged = updateTriggerConfiguration(state, map, object, next, data);
    requireGame(next.trigger?.event !== 'rotate' || next.mechanism, 'Enable rotation before setting a rotate trigger.');
    if (data.environmentAttack !== undefined) {
      next.environmentAttack = data.environmentAttack === null ? undefined : configureEnvironmentalAttack(data.environmentAttack, requireGame, next);
      if (!next.environmentAttack) next.environmentSpent = undefined;
    }
    requireGame(next.environmentAttack?.style !== 'blast' || next.durability, 'Disable the barrel blast before removing durability.');
    requireGame(!next.environmentAttack || canConfigureEnvironmentalAttack(next), 'Choose ordinary scenery for an environmental attack.');
    if (data.targetMapId !== undefined && definition.interaction === 'travel') {
      const destination = data.targetMapId ? findMap(state, data.targetMapId) : null;
      requireGame(!destination || destination.id !== map.id, 'Choose a different destination map.');
      next.targetMapId = destination?.id;
    }
    if (data.travelScope !== undefined && definition.interaction === 'travel') {
      requireGame(['party', 'actor'].includes(data.travelScope), 'Choose who can travel through this passage.');
      next.travelScope = data.travelScope;
    }
    requireGame(!next.durability || canDamageProp(next), 'Disable durability before configuring this object as a special prop.');
    if (next.locked) next.open = false;
    if (next.light && (changesPosition || next.lit !== object.lit)) {
      next.light = { ...next.light, rotation: placedPropRotation(next) };
      requireGame(setPlacedLight(next, next.lit), 'This light needs fresh fuel before lighting it.', 409);
    }
    if (changesPosition || propBlocks(next) !== propBlocks(object)) validateObjectPosition(state, map, next);
    if (changesPosition && next.ropeLink) {
      const end = map.objects.find(item => item.id === next.ropeLink.targetId);
      requireGame(end && availableRope(map, next, end), 'Unlink the rope before moving its anchor there.', 409);
    }
    if (next.targetMapId !== object.targetMapId) {
      clearStairLink(state, object);
      next.targetPoint = undefined;
      next.targetStairId = undefined;
    }
    const newlyDestroyed = !object.destroyed && next.destroyed;
    Object.assign(object, next);
    if (sequenceChanged || mechanismChanged) clearSourceQueue(state, map, object);
    if (newlyDestroyed) finishObjectDestruction(state, map, object);
  },

  deleteObject(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    requireGame(!state.actors.some(actor => actor.seatedAt === object.id), 'Ask the occupant to stand before removing the seat.', 409);
    if (propType(object.type)?.bridge) {
      requireGame(propTiles(object).every(({ x, y }) => acceptsProp(map, x, y)
        || (!occupied(state, map.id, x, y) && (map.spawn.x !== x || map.spawn.y !== y))),
        'Clear the bridge and the party spawn before removing it.', 409);
    }
    clearStairLink(state, object);
    if (object.ropeLink) detachRope(map, object);
    map.objects = map.objects.filter(candidate => candidate.id !== object.id);
    clearTargetLinks(map, object.id);
  },

  resetObjectTrigger(state, _session, data) {
    const map = findMap(state, data.mapId);
    const object = objectAt(map, data.objectId);
    requireGame(object.trigger?.reset === 'manual', 'Only a manual trigger needs to be reset.', 409);
    object.triggerFired = false;
    if (object.mechanism) resetMechanism(state, map, object);
    state.triggerQueue=(state.triggerQueue??[]).filter(q=>q.mapId!==map.id||q.sourceId!==object.id);
    object.on = false;
    if (propType(object.type)?.interaction === 'trap') object.armed = true;
  },

  setSpawn(state, _session, data) {
    const map = findMap(state, data.mapId);
    const spot = coordinates(map, data.x, data.y);
    requireGame(isWalkable(map, spot.x, spot.y), 'Choose a walkable party spawn.');
    map.spawn = spot;
  },

  spawnActor(state, _session, data) {
    requireGame(state.actors.length < 240, 'This campaign already has 240 creatures.', 409);
    const map = findMap(state, data.mapId);
    const { x, y } = coordinates(map, data.x, data.y);
    requireGame(data.kind === 'npc' || data.kind === 'enemy', 'Choose NPC or enemy.');
    const monsterId = data.monsterId ?? (data.kind === 'enemy' ? 'wolf' : 'commoner');
    const name = data.name?.trim() ? text(data.name, 48, 'a creature name') : undefined;
    const color = /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : creatureTokenColor(data.kind);
    const creatureAppearance = data.creatureAppearance === undefined ? undefined : readCreatureAppearance(data.creatureAppearance);
    requireGame(data.notes === undefined || (typeof data.notes === 'string' && data.notes.length <= 1500), 'Keep creature notes to 1,500 characters.');
    const placement = { mapId: map.id, x, y, kind: data.kind, hidden: Boolean(data.hidden), color,
      ...(data.notes === undefined ? {} : { notes: data.notes.trim() }),
      ...(creatureAppearance ? { creatureAppearance } : {}) };
    const actor = data.statBlock === undefined ? makePlacement({ ...placement, monsterId, name })
      : { ...makeCustomCreature(data.statBlock, { templateId: data.monsterId, name }), ...placement, id: randomUUID() };
    requireGame(groundSpaceOpen(state, map, actor), `Choose open terrain for the whole ${actor.size} creature.`, 409);
    state.actors.push(actor);
  },

  editCreature(state, _session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(actor.kind !== 'player', 'Edit player characters through their character sheet.');
    const identity = {};
    if (data.name !== undefined) identity.name = text(data.name, 48, 'a creature name');
    if (data.kind !== undefined) {
      requireGame(['npc', 'enemy'].includes(data.kind), 'Choose NPC or enemy.');
      identity.kind = data.kind;
    }
    if (data.hidden !== undefined) {
      requireGame(typeof data.hidden === 'boolean', 'Choose whether the creature is hidden.');
      identity.hidden = data.hidden;
    }
    const { hp, size, ...stats } = editCreatureSheet(actor, data.statBlock, data);
    if (size !== undefined) validateSizeChange(state, findMap(state, actor.mapId), actor, size);
    Object.assign(actor, stats, identity);
    if (size !== undefined) applySizeChange(actor, size);
    if (hp !== undefined) updateHp(state, actor, hp);
  },

  updateActor(state, _session, data) {
    const actor = findActor(state, data.actorId);
    const previousMapId = actor.mapId;
    const next = { ...actor };
    if (data.name !== undefined) next.name = text(data.name, actor.kind === 'player' ? 60 : 48, 'a creature name');
    if (data.notes !== undefined) {
      requireGame(typeof data.notes === 'string', 'Enter notes as text.');
      next.notes = data.notes.trim().slice(0, 1500);
    }
    if (data.hidden !== undefined && actor.kind !== 'player') next.hidden = Boolean(data.hidden);
    if (data.maxHp !== undefined) next.maxHp = integer(data.maxHp, 1, 2000, 'Maximum HP');
    if (data.ac !== undefined) {
      next.ac = integer(data.ac, 0, actor.kind === 'player' ? 60 : 40, 'Armor Class');
      if (actor.kind === 'player' && next.ac !== actor.ac) next.sheetOverrides = { ...actor.sheetOverrides, ac: next.ac };
    }
    if (data.conditions !== undefined) {
      requireGame(Array.isArray(data.conditions) && data.conditions.every((condition) => CONDITIONS.has(condition)), 'Choose known conditions.');
      next.conditions = [...new Set(data.conditions)];
    }
    const nextSize = data.size === undefined ? actor.size : sizeCategory(data.size);
    requireGame(data.size === undefined || nextSize, 'Choose one of the six creature sizes.');
    if (data.x !== undefined || data.y !== undefined || data.mapId !== undefined) {
      const map = findMap(state, data.mapId ?? actor.mapId);
      if (map.id !== actor.mapId) {
        requireGame(!encounterAt(state, actor.mapId)?.order?.some(({ id }) => id === actor.id)
          && (actor.kind !== 'player' || !encounterAt(state, map.id)),
          'End combat before moving a participant to another map.', 409);
      }
      const { x, y } = coordinates(map, data.x ?? actor.x, data.y ?? actor.y);
      requireGame(groundSpaceOpen(state, map, { x, y, size: nextSize }, actor.id), 'Choose open terrain for the entire creature.', 409);
      Object.assign(next, { x, y, mapId: map.id });
    }
    if (data.bodyMovable !== undefined) {
      requireGame(typeof data.bodyMovable === 'boolean', 'Choose whether this body may be dragged.');
      next.bodyMovable = data.bodyMovable || undefined;
    }
    if (data.bodyWeight !== undefined) {
      requireGame(data.bodyWeight === null || validMoveWeight(data.bodyWeight), 'Use a body weight of 1–100,000 lb.');
      next.bodyWeight = data.bodyWeight ?? undefined;
    }
    if (data.coverOverride !== undefined) {
      requireGame(data.coverOverride === 'auto' || COVER_LEVELS.includes(data.coverOverride), 'Choose a valid cover override.');
      next.coverOverride = data.coverOverride === 'auto' ? undefined : data.coverOverride;
    }
    const relocated = next.x !== actor.x || next.y !== actor.y || next.mapId !== actor.mapId;
    if (!relocated && data.size !== undefined) validateSizeChange(state, findMap(state, actor.mapId), actor, nextSize);
    const hp = data.hp === undefined ? Math.min(next.hp, next.maxHp) : integer(data.hp, 0, next.maxHp, 'Current HP');
    Object.assign(actor, next);
    if (data.size !== undefined) applySizeChange(actor, nextSize);
    if (relocated) {
      delete actor.lastMove;
      clearSeat(actor);
      delete actor.altitude;
      if (actor.mapId !== previousMapId) clearTargetLinks(findMap(state, previousMapId), actor.id);
    }
    updateHp(state, actor, hp);
  },

  deleteActor(state, _session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(actor.kind !== 'player', 'Use Take out of play for a player character.');
    requireGame(!encounterAt(state, actor.mapId)?.order?.some(({ id }) => id === actor.id), 'Remove encounter participants after combat.', 409);
    state.actors = state.actors.filter(({ id }) => id !== actor.id);
    clearTargetLinks(findMap(state, actor.mapId), actor.id);
  },

  setCharacterPresence(state, _session, data) {
    requireGame(typeof data.present === 'boolean', 'Choose whether the character is in play.');
    const away = outOfPlayCharacter(state, data.actorId);
    if (away) {
      if (!data.present) return false;
      bringCharacterBack(state, away, findMap(state, data.mapId ?? away.mapId));
      return;
    }
    const actor = findActor(state, data.actorId);
    if (data.present) return false;
    takeCharacterOutOfPlay(state, actor);
  },

  advanceSpellRitual(state, session, data) {
    const actor = findActor(state, data.actorId);
    const ritual = actor.spellRitual;
    requireGame(ritual && data.ritualId === ritual.id, 'That ritual is no longer pending.', 409);
    ritual.readyAt = Math.min(ritual.readyAt, gameplayTime());
  },

  startCombat(state, session, data) {
    const map = findMap(state, data.mapId);
    requireGame(!encounterAt(state, map.id), 'An encounter is already in progress on this map.', 409);
    if (data.actorIds !== undefined) requireGame(Array.isArray(data.actorIds), 'Select encounter participants.');
    const participants = state.actors.filter((actor) => {
      if (actor.mapId !== map.id || actor.hp <= 0) return false;
      return data.actorIds ? data.actorIds.includes(actor.id) : !actor.hidden && (actor.kind !== 'npc'
        || companionOf(state.actors.find(owner => owner.id === actor.companionOwnerId), actor));
    });
    requireGame(participants.length >= 2, 'Place or reveal at least two participants on this map.', 409);
    const rolls = participants.map(rollInitiative);
    const order = rolls.map(({ turn }) => turn).sort(compareInitiative);
    const combat = { order, index: 0, initiativeRecovery: participants.filter(actor => classLevel(actor,'barbarian') >= 15).map(actor => actor.id) };
    for (const actor of participants) {
      const feature = featureResources(actor).find(f => f.id === 'bardic-inspiration');
      if (feature?.level >= 18 && feature.remaining < Math.min(2, feature.max)) setFeatureRemaining(actor, feature, Math.min(2, feature.max));
    }
    setEncounter(state, map.id, combat);
    for (const actor of state.actors.filter(actor => actor.mapId === map.id)) {
      logInterruptedShortRest(state, actor);
      clearInspirationRoll(state, actor.id);
    }
    const publicRolls = rolls.filter(({ actor }) => !actor.hidden);
    const hiddenRolls = rolls.filter(({ actor }) => actor.hidden);
    const makeDice = (label, entries) => diceEvent(label, {
      diceGroups: entries.flatMap(({ actor, roll }) => roll.diceGroups.map((group) => ({ ...group, label: actor.name, actorId: actor.id }))),
    });
    tell(state, 'Initiative is rolled. Turn-based play begins.', 'combat', null, makeDice('Initiative', publicRolls)).mapId = map.id;
    if (hiddenRolls.length) {
      tell(state, 'Initiative is rolled for hidden creatures.', 'combat', session.id, makeDice('Hidden initiative', hiddenRolls)).mapId = map.id;
    }
    startTurn(state, combat, 0, 1);
  },

  endCombat(state, _session, data) {
    const map = findMap(state, data.mapId);
    const combat = encounterAt(state, map.id);
    requireGame(combat, 'There is no encounter in progress.', 409);
    requireGame(!combat.reaction, 'Resolve the pending reaction before ending this encounter.', 409);
    endCombat(state, map.id);
  },

  awardXp(state, _session, data) {
    const actor = findActor(state, data.actorId);
    requireGame(actor.kind === 'player', 'Award experience to a player character.');
    const amount = integer(data.amount, 1, 355000, 'Experience');
    const previous = actor.level;
    rules.awardXp(actor, amount);
    const extra = actor.level > previous ? ` and reaches level ${actor.level}` : '';
    tell(state, `${actor.name} earns ${amount} XP${extra}.`);
  },


  giveItem(state, _session, data) {
    const actor = findActor(state, data.actorId);
    const item = catalogEntry('items', data.itemId);
    requireGame(item, 'Choose an item from the catalog.');
    requireGame((actor.inventory?.length ?? 0) < 100, 'That inventory is full.', 409);
    actor.inventory ??= [];
    actor.inventory.push(item.id);
    if (!actor.hidden) tell(state, `${actor.name} receives ${item.name}.`);
  },
};

export function perform(state, session, data) {
  if (session.role === 'player' && ghostWitness(state, characterForSeat(state, session))) {
    requireGame(['chat', 'selectCharacter', 'createCharacter', 'deleteCharacter'].includes(data?.type), 'Ghost spectators can only watch the scene.', 403);
  }
  if (data?.type === 'cancelPartyFollow') {
    requireGame(session.role === 'player', 'Only players can cancel their own follow setting.', 403);
    const actor = controlled(state, session, data.actorId);
    if (!actor.partyFollow) return false;
    // A move awaiting review replays its original follow plan to resolve the
    // recorded dice. Cancel on the live sheet immediately and retain the
    // cancellation when that already-started action finishes.
    if (state.gameplayRollReview) {
      (state.gameplayRollReview.cancelledFollows ??= []).push({ actorId: actor.id, follow: actor.partyFollow });
    }
    delete actor.partyFollow;
    return true;
  }
  requireGame(pauseAllows(session,state.gamePaused===true,data?.type), 'The DM has paused gameplay. Chat remains available.', 409);
  if (['createCheckpoint','deleteCheckpoint','restoreCheckpoint','undoCombatAction'].includes(data?.type)) {
    const changed=checkpointAction(state,session,data,requireGame);
    if (['restoreCheckpoint', 'undoCombatAction'].includes(data.type)) state.visualReset = randomUUID();
    resetVisibilityCache(state);
    return changed;
  }
  if (data?.type === 'setGamePause') {
    requireGame(session.role === 'dm' && !session.previewActorId, 'Only the Dungeon Master outside player preview can pause or resume.', 403);
    requireGame(typeof data.paused === 'boolean', 'Choose pause or resume.');
    if (Boolean(state.gamePaused) === data.paused) return false;
    state.gamePaused = data.paused;
    delete state.combatUndo;
    tell(state,data.paused?'The DM pauses gameplay.':'The DM resumes gameplay.','system');
    return true;
  }
  const before=beforeCombatUndo(state,session,data);
  const lastLogId = state.log.at(-1)?.id;
  const changed = performWithGameplayReview(state, session, data, { execute: performAction, requireGame, rollDice: rules.rollDice, tell, bardicSpendVisual });
  if (changed !== false) {
    // Gameplay review replays drafts at the original roll time. Stamp visual
    // events only once the resulting log is committed to the live campaign.
    for (let index = state.log.length - 1; index >= 0 && state.log[index].id !== lastLogId; index--) {
      const { animation, visual } = state.log[index];
      if (visual) visual.startedAt ??= Date.now();
      if (animation?.kind === 'manoeuvre') animation.startedAt ??= Date.now();
    }
    afterCombatUndo(state,before);
    resetVisibilityCache(state);
  }
  return changed;
}

function performAction(state, session, data) {
  requireGame(data && typeof data === 'object' && typeof data.type === 'string', 'Choose an action.');
  const dm = Object.hasOwn(dmActions, data.type);
  if (dm) requireGame(session.role === 'dm', 'Only the Dungeon Master can do that.', 403);
  else requireGame(Object.hasOwn(sharedActions, data.type), 'Unknown action.', 404);
  requireGame(!travelActionBlocked(state, session, data), 'Pause the journey before using the map.', 409);
  requireGame(!session.previewActorId || data.type === 'setVisionPreview', 'Exit the player preview before making changes.', 409);
  if (session.role === 'player' && hasPendingRollReview(state, session.characterId)) {
    requireGame(['decideRequestedRoll', 'decideShortRestDie', 'redirectInspiration', 'chat'].includes(data.type),
      'Keep or reroll your pending die before continuing.', 409);
  }
  resetVisibilityCache(state);
  const reactionMapId = data.type === 'resolveReaction' ? session.role === 'dm' ? data.mapId ?? state.mapId : mapIdForSeat(state, session) : undefined;
  const encounter = reactionMapId == null ? null : encounterAt(state, reactionMapId);
  const reaction = encounter?.reaction;
  const actorId = reaction?.strike?.actorId ?? reaction?.responderId ?? data.actorId ?? session.characterId;
  const targetId = reaction?.strike?.targetId ?? encounter?.interruptedMove?.actorId ?? data.targetId;
  const moverId = encounter?.interruptedMove?.actorId ?? actorId;
  const previousMove = state.actors.find(actor => actor.id === moverId)?.lastMove?.id;
  const previouslyHiding = new Set(state.actors.filter(actor => actor.stealth).map(actor => actor.id));
  const lastEvent = state.log.at(-1);
  const beforeEdit = captureMapEdit(state, data, session);
  const priorCharacterId = session.characterId;
  const previousInspiredRoll = state.inspirationRolls?.[priorCharacterId]?.id;
  // Only a committed gameplay command closes the current timing window.
  const timingMap = state.actors.find(actor => actor.id === actorId)?.mapId ?? data.mapId ?? mapIdForSeat(state, session);
  const timingCombat = encounterAt(state, timingMap);
  const previousWindow = timingCombat?.legendaryWindow;
  const changed = (dm ? dmActions : sharedActions)[data.type](state, session, data);
  if (changed !== false && previousWindow && timingCombat.legendaryWindow === previousWindow
    && !['legendaryAction', 'legendaryResistance', 'lairAction', 'chat', 'setVisionPreview', 'activateMap', 'roll',
      'setWeaponSheathed', 'editCreature', 'updateActor'].includes(data.type)) delete timingCombat.legendaryWindow;
  cleanGrapples(state,{distance,incapacitated});
  cleanTavernGames(state,validTavernPair);
  cleanReady(state,incapacitated);
  cleanEffects(state,encounterAt);
  cleanSpellAreas(state);
  if (state.spellAreas?.some(area => area.guardians) || state.actors.some(actor => actor.guardianSlow)) {
    for (const map of state.maps) refreshGuardianSpeed(state, map);
  }
  cleanSpellRituals(state);
  cleanTriggerQueue(state);
  cleanOverworld(state);
  for (const actor of state.actors) {
    if (actor.ghostSpectator && !ghostWitness(state, actor)) delete actor.ghostSpectator;
  }
  // Clear invalidated Rage after condition, equipment or class changes, so it cannot reappear later.
  for (const actor of state.actors) if (actor.rage && !rules.isRaging(actor)) delete actor.rage;
  if (session.role === 'player' && changed !== false && previousInspiredRoll
    && state.inspirationRolls?.[priorCharacterId]?.id === previousInspiredRoll
    && !['redirectInspiration', 'setWeaponSheathed', 'chat'].includes(data.type)) clearInspirationRoll(state, priorCharacterId);
  if (changed === false) return false;
  const leader = state.actors.find(actor => actor.id === moverId);
  const movedPlayers = [];
  if (leader?.kind === 'player' && leader.lastMove?.id && leader.lastMove.id !== previousMove) {
    if (session.role === 'player' && session.characterId === leader.id && manualTravelActions.has(data.type)) delete leader.partyFollow;
    movedPlayers.push(leader.id);
  }
  cleanPartyFollows(state);
  if (movedPlayers.length) {
    movedPlayers.push(...followParty(state, leader));
    for (const ownerId of movedPlayers) {
      const owner = state.actors.find(actor => actor.id === ownerId);
      if (owner) followCompanions(state, owner);
    }
    cleanPartyFollows(state);
  }
  recordMapEdit(state, data, beforeEdit);
  // A preview or out-of-character message does not advance what a creature notices.
  if (data.type !== 'setVisionPreview' && data.type !== 'chat') {
    for (const map of state.maps) detectHidingCreatures(state, map);
  }
  const actor = state.actors.find(actor => actor.id === actorId);
  refreshExploration(state, movedPlayers);
  for (const entry of state.log.slice(state.log.indexOf(lastEvent) + 1)) {
    const concernsStealth = actor?.stealth || previouslyHiding.has(actorId) || previouslyHiding.has(targetId);
    const participants = entry.sightActors ?? (entry.animation ? [entry.animation.actorId, entry.animation.targetId]
      : actor && (concernsStealth || ['combat', 'magic'].includes(entry.kind)) ? [actor.id, targetId].filter(Boolean) : []);
    delete entry.sightActors;
    if (entry.kind !== 'chat' && !entry.playerPrivateRoll && !['roll', 'answerRollRequest', 'revealSecretRoll', 'revealRequestedRoll', 'rerollInspiration', 'decideRequestedRoll'].includes(data.type)) {
      entry.mapId ??= entry.animation?.mapId ?? reactionMapId ?? actor?.mapId ?? data.mapId;
    }
    if (!participants.length || entry.audience) continue;
    const subjects = state.actors.filter(actor => participants.includes(actor.id));
    const map = state.maps.find(map => map.id === (entry.animation?.mapId ?? subjects[0]?.mapId));
    if (!map) continue;
    const limited = visionActive(state, map);
    if (!limited && !subjects.some(subject => subject.stealth)) continue;
    const stealth = stealthScene(state, map);
    entry.audience = state.actors.filter(viewer => viewer.kind === 'player' && viewer.mapId === map.id
      && (entry.animation?.targetId === viewer.id || subjects.every(subject =>
        actorVisible(state, map, viewer, subject, limited ? visibleTo(state, map, viewer) : null, stealth))))
      .map(viewer => viewer.id);
  }
  return changed;
}
