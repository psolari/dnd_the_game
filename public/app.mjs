import { buildingSight, roomPropVisible } from './building-sight.mjs';
import { isEvoker, sculptSpells } from './class-features.mjs';
import { helpIcon, installContextHelp } from './context-help.mjs';
import { projectedVisualChanges } from './table-visuals.mjs';
import { createOverworldPanel } from './overworld.mjs';
import { bodyWeight, OBJECT_DAMAGE_TYPES, SCENERY_DIRECTIONS } from './object-interactions.mjs';
import { isDifficultTerrain } from './map-geometry.mjs';
import { swimmingAt } from './swimming.mjs';
import { createSelectedSpellTargeting } from './selected-spell-targeting.mjs';
import { customReactionTriggers, customSpellFor, hasSelectedTargets, spellMaterialLabel } from './custom-spells.mjs';
import { itemWeight, customItemWeight, parseCustomItem } from './inventory-weight.mjs';
import { createTriggerEditor } from './trigger-editor.mjs';
import { createDiceTray } from './dice.mjs';
import { createRollRequestPanel } from './roll-requests.mjs';
import { createSecretRollPanel } from './secret-rolls.mjs';
import { createShortRestPanel } from './short-rests.mjs';
import { createInspirationPanel } from './heroic-inspiration.mjs';
import { createGameplayReviewPanel } from './gameplay-roll-review.mjs';
import { createEncounterCalculator } from './encounter-calculator-panel.mjs';
import { createDmScreen } from './dm-screen.mjs';
import { createClassFeaturePanel } from './class-feature-panel.mjs';
import { createReadyPanel } from './ready-panel.mjs';
import { createGrapplePanel } from './grapple-panel.mjs';
import { createPreparationPanel, createTurnNotification } from './dm-preparation-panel.mjs';
import { createTavernPanel } from './tavern-panel.mjs';
import { carryWeaponId } from './weapon-carry.mjs';
import { createCoverPreview } from './cover-preview.mjs';
import { COVER_LABELS, COVER_LEVELS } from './cover.mjs';
import { catalogField, equipmentCategory } from './catalog-picker.mjs';
import { cancelConfirmation, confirmAction } from './action-confirmation.mjs';
import { gridWidth, SIZE_CATEGORIES, sizeLabel, spaceGap } from './creature-size.mjs';
import { requestCampaign, storedToken, storeToken } from './campaign-api.mjs';
import { createSoundPanel } from './sound-panel.mjs';
import { characterWorkbench } from './character-workbench.mjs';
import { propSize, propType } from './prop-catalog.mjs';
import { describeRooms, SCENE_LIGHTS } from './world-lighting.mjs';
import { createPresetPanel } from './preset-panel.mjs';
import { renderTravelPanel, travelWalkButton } from './travel-panel.mjs';
import { createCreatureEditor, renderCreatureDetails } from './creature-editor.mjs';
import { BUILDING_CATEGORIES, buildingType } from './building-catalog.mjs';
import { buildingFootprint, mapResizeProposal, renderBuildings, renderEditorMapPicker, renderFloors, renderMapHistory, renderMapTools } from './map-editor.mjs';
import { storeyLabel, storeyOf } from './storeys.mjs';
import { isOffensiveSpell, needsAttackConfirmation } from './targeting.mjs';
import { flightHeight, flightSpeed, isAirborne, MAX_FLIGHT_LEVEL } from './flight.mjs';
import { DRUNK_DURATION, DRUNK_TEXT_DURATION } from './drunkenness.mjs';
import { createDrunkText } from './drunk-text.mjs';
import { createJournalPanel } from './journal-panel.mjs';
import { WEATHER_INTENSITIES, WEATHER_OPTIONS, normalizeWeather } from './weather.mjs';
import { createWeather } from './world-weather.mjs';
import { movementPreviewEnabled } from './movement-preview.mjs';
import { createCombatMovement, movementPreviewQuery } from './combat-movement.mjs';
import { createAreaTargeting } from './area-targeting.mjs';
import { isAreaSpell } from './spell-area.mjs';
import { createMapPingDialog } from './map-pings.mjs';
import { createGroupRelocation } from './group-relocation.mjs';
import { createEmoteWheel } from './emote-wheel.mjs';
import { fuelTimeLabel, itemLight, remainingLightMs, nextPropRotation, placedPropRotation } from './light-sources.mjs';
import {
  itemUseLabel, objectUseLabel, propDistance, renderNearbyObjects, renderPropEditor, renderPropFocus, renderPropLibrary,
} from './object-panel.mjs';

const $ = (selector, root = document) => root.querySelector(selector);
const detail = $('#detail-panel');
const dialog = $('#session-dialog');
const diceTray = createDiceTray($('#dice-tray'), { readout: $('#dice-readout'), onAttackReveal: revealAttack, onRollReveal: () => queueMicrotask(renderChronicle) });
const pendingAttacks = new Map();
const pendingChronicleFollowUps = new Map();
const catalog = {};
const rollRequestPanel = createRollRequestPanel($('#roll-request-panel'), { catalog, run, confirmAction });
const secretRollPanel = createSecretRollPanel($('#secret-roll-controls'), { run, confirmAction });
const shortRestPanel = createShortRestPanel($('#short-rest-panel'), { run, confirmAction });
const inspirationPanel = createInspirationPanel($('#inspiration-panel'), { run, confirmAction });
const gameplayReviewPanel = createGameplayReviewPanel($('#gameplay-review-panel'), { run, confirmAction });
const encounterCalculator = createEncounterCalculator($('#encounter-calculator'), { catalog });
const classFeaturePanel = createClassFeaturePanel($('#class-feature-panel'), { run });
const grapplePanel = createGrapplePanel($('#grapple-panel'), { run, confirmAction });
const readyPanel = createReadyPanel($('#ready-panel'), { run, confirmAction, catalog, targetSpell: openReadySpellTargets });
const parking = $('#control-parking');
const controlNodes = Object.fromEntries([...parking.children].map(node => [node.id,node]));
const prepOptions = {run,confirmAction,transfer:transferCampaign};
installContextHelp(document);

const preparationPanel = createPreparationPanel(controlNodes['dm-preparation-panel'], {...prepOptions, heading:'Campaign management',tabs:[['checkpoints','Checkpoints / undo'],['portable','Campaign import / export']]});
const damagePanel = createPreparationPanel(controlNodes['damage-preparation'], {...prepOptions,heading:'Apply damage',tabs:[['hazards','Apply damage']]});
const legendaryPanel = createPreparationPanel(controlNodes['legendary-actions'], {...prepOptions,heading:'Legendary actions',tabs:[['legendary-actions','Legendary actions']]});
const npcPreparation = createPreparationPanel(controlNodes['npc-preparation'], {...prepOptions,heading:'NPC generator',tabs:[['npc','NPC generator']]});
const objectPreparation = createPreparationPanel(controlNodes['object-preparation'], {...prepOptions,heading:'Locks, discoveries and puzzles',tabs:[['locks','Keys and combinations'],['discoveries','Hidden discoveries'],['puzzles','Puzzle logic']],getObjectId:()=>selectedObjectId});
const legendaryConfiguration = createPreparationPanel(controlNodes['legendary-configuration'], {...prepOptions,heading:'Legendary configuration',tabs:[['legendary','Legendary configuration']],getActorId:()=>selectedActor()?.id});
const groupRelocation = createGroupRelocation(controlNodes['group-relocation'], {
  request({ mapId, actorIds, target, dx, dy }, signal) {
    const query = new URLSearchParams({ mapId, ...(target ?? { dx, dy }) });
    for (const id of actorIds) query.append('actorId', id);
    return request(`/api/group-relocation-preview?${query}`, { signal });
  },
  run, activate: () => setTool('group-relocate'), cancel: () => setTool('select'),
  redraw: () => renderMapControls(), notice,
});
function mountContextControls() {
  const prompts = $('#context-prompts');
  const mount = (id,target) => {
    const node = controlNodes[id], destination = target || parking;
    if (node.parentNode !== destination) destination.append(node);
  };
  const fullDM = isDM() && !isVisionPreview();
  const player = view?.role === 'player' && !isVisionPreview();
  const actions = detail.querySelector('[data-sheet-actions]');
  const rest = detail.querySelector('[data-sheet-rest]');
  for (const id of ['grapple-panel','ready-panel','class-feature-panel']) mount(id,actions);
  const restActions = detail.querySelector('[data-rest-actions]');
  const pendingRest = player && view.shortRests?.some(row => row.rest?.status === 'pending');
  mount('short-rest-panel', restActions || (pendingRest ? prompts : null));
  shortRestPanel.update(view, Boolean(restActions));
  mount('inspiration-panel',player && view.inspiration?.some(row=>row.roll||row.awardId) ? prompts : rest);
  mount('turn-notifications',player ? prompts : null);
  mount('tavern-panel',view && !isVisionPreview() ? prompts : null);
  if (!fullDM) mount('roll-request-panel',player ? prompts : null);
  mount('object-preparation',fullDM && inMapEditor() && panel==='objects' && selectedObject() ? detail.querySelector('.detail-content') : null);
  mount('npc-preparation',fullDM && !inMapEditor() && panel==='actors' && !selectedActor() ? detail.querySelector('.detail-content') : null);
  mount('group-relocation', fullDM ? detail.querySelector('[data-group-relocation]') : null);
  mount('legendary-configuration',fullDM && !inMapEditor() && panel==='actors' && selectedActor()?.kind && selectedActor().kind!=='player' ? detail.querySelector('.detail-content') : null);
}
const quickRollMode = () => $('#quick-roll-mode').value;
const turnNotification = createTurnNotification($('#turn-notifications'));
const coverPreview = createCoverPreview($('#attack-cover'), (path, init) => requestCampaign(path, token, init));
const tavernPanel = createTavernPanel($('#tavern-panel'), {run,confirmAction});
$('#game-pause').addEventListener('click',()=>run('setGamePause',{paused:!view?.gamePaused}));
const dmScreen = createDmScreen($('#dm-screen'), $('#open-dm-screen'), { run, openJournalEntry: id => journalPanel.showEntry(id), panels: controlNodes, openPanel: (key)=>({combat:damagePanel,campaign:preparationPanel,legendary:legendaryPanel}[key]?.open()) });
const playerPrivateRoll = () => view?.role === 'player' && !$('#player-roll-controls').hidden && $('#player-roll-mode').checked;
const workbenchDialog = $('#character-workbench');
const workbench = characterWorkbench(workbenchDialog, { catalog, onSave: saveCharacter });
const showDrunkText = createDrunkText(document.body);
const terrains = {
  grass: '#697b49', stone: '#8b8780', wood: '#93714b', wall: '#74736a', water: '#426d77', tree: '#3e5c3c', road: '#8f7655', sand: '#b39965',
  rubble: '#777063', 'shallow-water': '#55928e', ice: '#a0c8ca', pit: '#333140', lava: '#dc6733', grate: '#666e75', void: '#22252b',
};
const dungeonTools = new Set(['room', 'corridor', 'cavern']);
const brushTools = new Set(['paint', 'roof', 'elevation']);
const abilityNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const conditionIds = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
const icons = {
  die: '<path d="M12 1.5 22 7v10l-10 5.5L2 17V7zM12 1.5 5 16h14zM5 16l7 6.5 7-6.5M2 7l3 9m17-9-3 9M12 1.5v7"/>',
  roof: '<path d="m3 12 9-8 9 8M6 11v9h12v-9M10 20v-5h4v5"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 5a3 3 0 0 1 0 6m2 2a4 4 0 0 1 3 4v2"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6z"/>',
  swords: '<path d="m3 3 6 2 9 11-2 2L5 9zm12 2 6-2-2 6-4.5 3.7M6 14l-2 2 4 4 2-2m4 0 4-4m-2 2 4 4m-14-2-3 3"/>',
  'rotate-left': '<path d="M4 10a8 8 0 1 1 1 7m-1-7V4m0 6h6"/>',
  'rotate-right': '<path d="M20 10a8 8 0 1 0-1 7m1-7V4m0 6h-6"/>',
  eye: '<path d="M2 12s3-5 10-5 10 5 10 5-3 5-10 5-10-5-10-5z"/><circle cx="12" cy="12" r="2"/>',
  book: '<path d="M12 20V6m-9-1c4-1 7 0 9 1 2-1 5-2 9-1v14c-4-1-7 0-9 1-2-1-5-2-9-1z"/>',
  send: '<path d="m3 4 18 8-18 8 3-8zm3 8h15"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  wand: '<path d="M4 20 15 9m-2 2 2 2m5-10v5m-2.5-2.5h5M6 4v5M3.5 6.5h5m10 6v4m-2-2h4"/>',
  bag: '<path d="M7 8h10l3 4v7H4v-7zm3 0V5h4v3M4 14h16m-10 0v2h4v-2"/>',
  shield: '<path d="m12 3 7 3v6c0 4-4 7-7 9-3-2-7-5-7-9V6z"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  route: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6"/>',
};

let token = storedToken();
let view = null;
let stream = null;
let world = null;
let weatherLayer = null;
let readingId;
let roleChoice = 'player';
let panel = 'scene';
let pendingMapCrop;
let mapEditing = false;
let buildingCategory = BUILDING_CATEGORIES[0];
let buildingId;
let buildingRotation = 0;
let storeyTargetId = '';
let sheetTab = 'sheet';
let selectedId = null;
let selectedBodyId;
let sceneryMove;
let environmentPreview;
let sceneryBusy = false;
let pilotId = null;
let automaticPilot = false;
let lastPilotTurn;
let companionPilotId = null;
let playerCamera = 'follow';
let showMovementPreview = movementPreviewEnabled();
let tool = 'select';
let tileType = 'grass';
let brushSize = 1;
let roofBrush = 'cover';
let mapAnchor = null;
let elevation = 0;
let elevationLink = 'stairs';
let dungeonFloor = 'stone';
let corridorWidth = 1;
let previousCamera = 'follow';
let dmRoofs = false;
let unreadChat = 0;
let propCategory = 'Furniture';
let propQuery = '';
let propBrush = 'chair';
let propRotation = 0;
let propMoveId = null;
let propCopyId = null;
let selectedObjectId = null;
let mapBusy = false;
let objectSnapshot = '';
let readySpellTargets;
let preparedSpell = null;
let preparedRitualId;
let ritualClock;
let areaCasterId = null;
let activeMapId = null;
let editorMapId = null;
let detailSnapshot = '';
let logSnapshot = '';
let rosterSnapshot = '';
let actionsSnapshot = '';
let dmControlsSnapshot = '';
let accountSnapshot;
let noticeTimer;
let moving = false;
let jumpActorId;
let joining = false;
let lastRevision = -1;
let viewReceivedAt = 0;
let drunkStatusTimer;
let selectedSpellSlot = '';
let resizeMode = 'enlarge';
let resizeWillingness = 'auto';
let spellQuery = '';
const roomLayouts = new WeakMap();

const escape = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const safeColor = (value) => /^#[0-9a-f]{3,8}$/i.test(value || '') ? value : '#ba9a64';
const icon = (name) => `<span data-icon="${name}" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${icons[name] || ''}</svg></span>`;
const isDM = () => view?.role === 'dm';
const mapCoordinatesKey = 'tablebound.map-coordinates.dm';
let dmCoordinates = false;
try { dmCoordinates = localStorage.getItem(mapCoordinatesKey) === 'on'; } catch {}
const isVisionPreview = () => Boolean(view?.previewActorId);
const inMapEditor = () => mapEditing && isDM() && !isVisionPreview();
const list = (key) => Array.isArray(catalog[key]) ? catalog[key] : [];
const data = (key, id) => list(key).find((entry) => entry.id === id);
const lookupName = (key, id) => data(key, id)?.name || id;
const actorBy = (id) => view?.actors?.find((actor) => actor.id === id);
const currentMap = () => view?.maps?.find((map) => map.id === view.mapId);
const viewedMap = () => isDM() && !isVisionPreview() && view.maps.find((map) => map.id === editorMapId) || currentMap();
const viewedCombat = () => isDM() && !isVisionPreview() ? view.encounters?.[viewedMap()?.id] ?? null : view?.combat;
const selectedActor = () => actorBy(selectedId);
const objectBy = id => viewedMap()?.objects?.find(object => object.id === id);
const selectedObject = () => objectBy(selectedObjectId);
const currentActor = () => view?.spectator ? undefined : actorBy(view?.previewActorId ?? (isDM() ? pilotId : companionPilotId ?? view?.characterId));
const displayActor = () => heldHealth(isDM() ? selectedActor() || currentActor() : currentActor());
const preserveBoardSelection = () => isDM() && !inMapEditor() && Boolean(currentActor());
const spellForActor = (actor, id) => data('spells', id) ?? customSpellFor(actor, id);
const targetingSpell = () => spellForActor(actorBy(areaCasterId) ?? currentActor(), preparedSpell);
const signed = (value) => value >= 0 ? `+${value}` : `${value}`;
const mod = (score) => Math.floor((Number(score) - 10) / 2);
const title = (value) => String(value || '').replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const nameInitials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
const action = (label, name, options = {}) => `<button type="button" class="button ${options.variant || 'ghost'} compact${options.active ? ' active' : ''}" data-action="${name}"${options.value !== undefined ? ` data-value="${escape(options.value)}"` : ''}${options.disabled ? ' disabled' : ''}>${options.icon ? icon(options.icon) : ''}${escape(label)}</button>`;
const field = (label, input) => `<label class="field"><span>${escape(label)}</span>${input}</label>`;
const feedback = () => '<p class="form-feedback" data-form-feedback role="status"></p>';
const option = (value, label, chosen) => `<option value="${escape(value)}"${value === chosen ? ' selected' : ''}>${escape(label)}</option>`;
const optionsFor = (key, chosen) => list(key).map((entry) => option(entry.id, entry.name, chosen)).join('');
const panelHeader = (label, glyph) => `<div class="section-heading">${icon(glyph)}<h2>${escape(label)}</h2></div>`;
const actorIcon = (actor, size = '') => `<span class="actor-icon ${size}" style="--actor-color: ${safeColor(actor?.color)}" aria-hidden="true">${escape(nameInitials(actor?.name))}</span>`;

function visibleInRoom(object, map = viewedMap(), actor = currentActor()) {
  if (isDM() || !map || map.visibility || map.travel?.startedAt != null) return true;
  if (!roomLayouts.has(map)) roomLayouts.set(map, { rooms: describeRooms(map), trace: buildingSight(map) });
  const { rooms, trace } = roomLayouts.get(map);
  return roomPropVisible(rooms.roomAt, trace, actor && { x: actor.x + .5, z: actor.y + .5, size: actor.size, floor: actor.altitude }, object);
}

const objectUI = { escape, action, field, feedback, option, icon, panelHeader, lookupName };
const presetPanel = createPresetPanel({ getView: () => view, getMap: viewedMap, getCreatureSize: id => data('monsters', id)?.size,
  render, run, activate: next => tool === next ? render() : setTool(next), notice });
const creatureEditor = createCreatureEditor({ catalog, ui: objectUI, onReady: () => tool === 'place' ? render() : setTool('place'),
  onSave: (payload, form) => run('editCreature', payload, form) });
const overworldPanel = createOverworldPanel($('#overworld-dialog'), $('#open-overworld'), { escape, run, confirmAction, reviewMap,
  openJournalEntry: id => journalPanel.showEntry(id) });
const journalPanel = createJournalPanel($('#journal-dialog'), { run, onLocate: locateJournalEntry, ui: objectUI });
const soundPanel = createSoundPanel($('#sound-dialog'), $('#open-sound'), { run, uploadMusic, getToken: () => token, ui: objectUI, onEffectsPreference: () => renderMapControls() });
const mapPingDialog = createMapPingDialog($('#map-ping-dialog'), {
  send: (payload, form) => run('pingMap', payload, form),
  escape, onClose: () => $('[data-action="ping-map"]')?.focus(),
});
const triggerEditor = createTriggerEditor($('#trigger-editor'), $('#trigger-pick-prompt'), {
  getContext: () => {
    const map = viewedMap();
    return isDM() && !isVisionPreview() && inMapEditor() && map && map.travel?.startedAt == null
      ? { map, actors: view.actors } : null;
  },
  activatePick: () => {
    preparedSpell = null;
    jumpActorId = undefined;
    setTool('select');
  },
  simulate: payload => request('/api/trigger-dry-run', { method: 'POST', body: JSON.stringify(payload) }),
  run, notice, escape,
});
const editorTabs = [['maps', 'Maps'], ['terrain', 'Terrain'], ['objects', 'Objects'], ['buildings', 'Buildings'], ['floors', 'Floors'], ['presets', 'Templates'], ['routes', 'Routes']];
const tableTabs = [['scene', 'Scene'], ['actors', 'Characters &amp; Creatures'], ['sheet', 'Sheet'], ['groups', 'Groups']];

function heldHealth(actor) {
  if (!actor) return actor;
  for (const check of pendingAttacks.values()) {
    if (check.actor?.id === actor.id) {
      return { ...actor, hp: check.actor.hp, deathSaves: check.actor.deathSaves, conditions: check.actor.conditions };
    }
  }
  return actor;
}

function revealAttack(id) {
  world?.revealCombat(id);
  if (!pendingAttacks.delete(id)) return;
  renderRoster();
  renderFollowCompanions(map, combat);
  renderDetail();
  renderMapControls();
  renderChronicle();
}

for (const placeholder of document.querySelectorAll('[data-icon]')) {
  placeholder.innerHTML = `<svg viewBox="0 0 24 24" focusable="false">${icons[placeholder.dataset.icon] || ''}</svg>`;
}

function connection(label, status = '') {
  $('#connection-label').textContent = label;
  $('#connection-light').className = `connection-light ${status}`;
}

function notice(message, error = false) {
  const node = $('#action-notice');
  clearTimeout(noticeTimer);
  node.textContent = message || '';
  node.hidden = !message;
  node.classList.toggle('error', error);
  if (message) noticeTimer = setTimeout(() => notice(''), error ? 5700 : 3200);
}

function request(path, init) {
  return requestCampaign(path, token, init);
}

function saveToken(nextToken) {
  token = nextToken || '';
  storeToken(token);
}

function acceptView(next) {
  if (!next || (next.revision !== undefined && next.revision < lastRevision)) return;
  if (next.revision === lastRevision && next.mapId === view?.mapId) {
    if (next.serverTime < view.serverTime) return;
    const incoming = next.maps.find(map => map.id === next.mapId)?.travel;
    const current = currentMap()?.travel;
    if (incoming?.startedAt != null && incoming.startedAt === current?.startedAt && incoming.sampledAt < current.sampledAt) return;
  }
  const wasPreview = isVisionPreview();
  const previousEditorMap = editorMapId && view?.maps.find(map => map.id === editorMapId);
  const previousPilotMapId = actorBy(pilotId)?.mapId;
  const needsFirstCharacter = (!view || !view.mapId) && next.role === 'player' && next.mapId && !next.characterId;
  const changedCharacter = view?.role === 'player'
    && (view.characterId !== next.characterId || view.characterOutOfPlay !== next.characterOutOfPlay);
  const changedPlayerScene = view && !isDM() && (changedCharacter || next.mapId !== view.mapId);
  const changedGhost = next.spectator?.witnessId !== view?.spectator?.witnessId;
  const changedPerspective = changedPlayerScene || changedGhost || next.previewActorId !== view?.previewActorId
    || next.visualReset !== view?.visualReset;
  if (changedGhost) {
    selectedId = null;
    selectedObjectId = null;
    selectedBodyId = null;
    preparedSpell = null;
    preparedRitualId = null;
    readySpellTargets = undefined;
    sceneryMove = undefined;
    if (workbenchDialog.open) workbenchDialog.close();
    if ($('#reading-dialog').open) $('#reading-dialog').close();
  }
  if (changedPerspective) {
    cancelConfirmation();
    pendingAttacks.clear();
    pendingChronicleFollowUps.clear();
    diceTray.reset();
    world?.clearCombatAnimations();
  }
  if (changedCharacter) {
    selectedId = null;
    selectedObjectId = null;
    preparedSpell = null;
    selectedSpellSlot = '';
    sheetTab = 'sheet';
    playerCamera = 'follow';
  }
  const previousEntries = new Set((view?.log ?? []).map(({ id }) => id));
  const fresh = view && !changedPerspective
    ? (next.log ?? []).filter(({ id }) => !previousEntries.has(id)) : [];
  const reading = fresh.findLast(entry => entry.reading);
  if (!$('#chronicle').open) unreadChat += fresh.filter(entry => entry.kind === 'chat').length;
  const combatAnimations = fresh.filter(({ animation }) => animation).map(({ id, animation, dice }) => {
    const waitForRoll = Boolean(dice?.attack);
    if (waitForRoll) {
      const actor = actorBy(animation.targetId);
      const followed = fresh.slice(fresh.findIndex(entry => entry.id === id) + 1).filter(entry =>
        !entry.animation && ['combat', 'magic'].includes(entry.kind)).map(entry => entry.id);
      pendingAttacks.set(id, { actor, label: dice.label, followed });
      pendingChronicleFollowUps.set(id, followed);
    }
    return { ...animation, id, waitForRoll };
  });
  if (view && !changedPerspective && next.revision === view.revision + 1) {
    const mapId = isDM() && editorMapId ? editorMapId : next.mapId;
    const previousIds = new Set((view.visualEvents ?? []).map(event => event.id));
    combatAnimations.push(...(next.visualEvents ?? []).filter(event => !previousIds.has(event.id)),
      ...projectedVisualChanges(view, next, mapId));
  }
  lastRevision = next.revision ?? lastRevision;
  view = next;
  viewReceivedAt = performance.now();
  if (editorMapId && isDM() && !isVisionPreview() && !next.maps.some(map => map.id === editorMapId)) {
    const rootId = previousEditorMap && storeyOf(previousEditorMap).rootId;
    editorMapId = inMapEditor() && rootId !== next.mapId && next.maps.some(map => map.id === rootId) ? rootId : null;
  }
  const selectedMap = viewedMap();
  if (mapAnchor && selectedMap && (mapAnchor.x >= selectedMap.width || mapAnchor.y >= selectedMap.height)) mapAnchor = null;
  if (storeyTargetId && isDM() && !isVisionPreview() && !next.maps.some(map => map.id === storeyTargetId)) {
    storeyTargetId = '';
    if (tool === 'storey-stairs') tool = 'select';
  }
  const pilotMapId = actorBy(pilotId)?.mapId;
  if (isDM() && !inMapEditor() && !isVisionPreview() && previousPilotMapId && pilotMapId && pilotMapId !== previousPilotMapId) {
    editorMapId = pilotMapId === view.mapId ? null : pilotMapId;
    selectedObjectId = null;
    preparedSpell = null;
  }
  if (isVisionPreview() !== wasPreview) {
    if (isVisionPreview()) {
      creatureEditor.close();
      previousCamera = playerCamera;
      playerCamera = 'follow';
    } else playerCamera = previousCamera;
    preparedSpell = null;
  }
  if (activeMapId !== view.mapId) {
    activeMapId = view.mapId;
    if (tool === 'ping') tool = 'select';
    if (actorBy(selectedId)?.mapId !== viewedMap()?.id) selectedId = null;
    if (actorBy(pilotId)?.mapId !== viewedMap()?.id) pilotId = null;
    preparedSpell = null;
  }
  if (pilotId && !actorBy(pilotId)) pilotId = null;
  if (companionPilotId && (!view?.companionIds?.includes(companionPilotId) || view.characterOutOfPlay)) {
    companionPilotId = null;
    preparedSpell = null;
    readySpellTargets = undefined;
    selectedAttack = '';
  }
  if (selectedId && !actorBy(selectedId)) selectedId = null;
  if (selectedObjectId && (!selectedObject() || !visibleInRoom(selectedObject()))) selectedObjectId = null;
  render(combatAnimations);
  if (reading) openReading(reading.reading, reading.journalEntryId);
  if (needsFirstCharacter) {
    if (next.characters?.length) openSession();
    else workbench.show();
  }
}

function openReading(reading, entryId) {
  const reader = $('#reading-dialog');
  readingId = entryId;
  $('[data-form-feedback]', reader).textContent = '';
  $('#reading-title').textContent = reading.title;
  $('#reading-body').textContent = reading.body;
  updateReadingActions();
  if (!reader.open) reader.showModal();
}

function updateReadingActions() {
  const entry = readingId && view?.journal?.find(candidate => candidate.id === readingId);
  $('#reading-actions').hidden = !entry;
  $('#share-reading').hidden = !entry?.canShare;
}

function connectEvents() {
  stream?.close();
  connection('Connecting', 'pending');
  const source = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
  stream = source;
  source.onopen = () => connection('Connected', 'live');
  source.onmessage = (event) => {
    if (stream !== source) return;
    try { acceptView(JSON.parse(event.data)); } catch (error) { console.error(error); }
  };
  source.onerror = async () => {
    if (stream !== source) return;
    connection('Reconnecting', 'pending');
    if (source.readyState === EventSource.CLOSED) {
      try {
        acceptView(await request('/api/state'));
        if (stream === source) connectEvents();
      } catch (error) {
        if (error.status === 401 || error.status === 403) leave();
      }
    }
  };
}

let transferringCampaign=false;
async function transferCampaign(mode,file,expectedRevision){
  if(transferringCampaign||!token||!isDM()||isVisionPreview())return;
  const currentToken=token;transferringCampaign=true;
  try{
    if(mode==='export'){
      const archive=await request('/api/admin/campaign');
      if(token!==currentToken||!isDM()||isVisionPreview())return;
      const url=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='tablebound-campaign-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Portable campaign exported.');
    }else{
      if(!file||file.size>56*1024*1024)throw new Error('Choose a portable JSON file under 56 MiB.');
      const json=await file.text();
      if(token!==currentToken||!isDM()||isVisionPreview())return;
      const archive=JSON.parse(json),result=await request('/api/admin/campaign',{method:'POST',body:JSON.stringify({confirm:true,expectedRevision,archive})});
      if(token===currentToken){acceptView(result.view);notice('Campaign imported. Other browsers must sign in again.');}
    }
  }catch(error){if(token===currentToken)notice(error.message,true);}finally{transferringCampaign=false;}
}

async function run(type, payload = {}, form) {
  if (!token || (isVisionPreview() && type !== 'setVisionPreview')) return false;
  if (view?.spectator && !['chat', 'selectCharacter', 'createCharacter', 'deleteCharacter'].includes(type)) return false;
  if (view?.role==='player' && view.gamePaused && !['chat', 'cancelPartyFollow'].includes(type)) { notice('Gameplay is paused. Chat remains available.',true); return false; }
  const feedbackNode = form && $('[data-form-feedback]', form);
  if (feedbackNode) feedbackNode.textContent = '';
  const submit = form && $('button[type="submit"]', form);
  if (submit) submit.disabled = true;
  const currentToken = token;
  try {
    const next = await request('/api/action', { method: 'POST', body: JSON.stringify({ type, ...payload }) });
    if (token === currentToken) acceptView(next?.view || next);
    return true;
  } catch (error) {
    if (feedbackNode?.isConnected) feedbackNode.textContent = error.message;
    else notice(error.message, true);
    return false;
  } finally {
    if (submit) submit.disabled = false;
  }
}

async function saveCharacter(actor, sheet, form, options={}) {
  if (actor) return run(options.levelUp?'levelUpCharacter':'editCharacter', { actorId: actor.id, sheet,...(options.levelUp?{expectedRevision:options.revision,confirm:true,hpChoice:options.hpChoice}:{}) }, form);
  const alreadyPlaying = Boolean(view?.characterId);
  const saved = await run('createCharacter', { ...sheet, buildSheet: true }, form);
  if (saved && alreadyPlaying && workbenchDialog.open) {
    workbenchDialog.addEventListener('close', () => {
      if (view?.role === 'player') openSession();
    }, { once: true });
  }
  return saved;
}

async function uploadMusic(file) {
  const currentToken = token;
  const parameters = new URLSearchParams({ filename: file.name });
  const result = await request(`/api/music?${parameters}`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
  });
  if (token === currentToken) acceptView(result.view);
}

function renderJoin() {
  const dm = roleChoice === 'dm';
  return `<div class="detail-content">
    <div class="detail-hero"><h2>Join the table</h2><p data-join-hint>${dm ? 'Enter the configured DM code.' : 'Use the same player name to return to your characters.'}</p></div>
    <div class="role-options" role="group" aria-label="Role">
      <button type="button" data-action="join-role" data-value="player" class="${roleChoice === 'player' ? 'active' : ''}" aria-pressed="${roleChoice === 'player'}">Adventurer</button>
      <button type="button" data-action="join-role" data-value="dm" class="${roleChoice === 'dm' ? 'active' : ''}" aria-pressed="${roleChoice === 'dm'}">Dungeon Master</button>
    </div>
    <form data-form="join" class="form-stack">
      <label class="field" data-join-name${dm ? ' hidden' : ''}><span>Player name</span><input name="name"${dm ? ' disabled' : ' required'} maxlength="40" autocomplete="username" placeholder="Your name"></label>
      <label class="field"><span data-join-code-label>${dm ? 'DM code' : 'Player invite code'}</span><input name="code" type="password" required maxlength="200" autocomplete="current-password" placeholder="Table code"></label>
      <button type="submit" class="button">${icon('arrow')} Enter campaign</button>
      ${feedback()}
    </form>
  </div>`;
}

function abilityEntries() {
  return list('abilities').length ? list('abilities') : Object.entries(abilityNames).map(([id, name]) => ({ id, name }));
}

function renderCharacterCreation() {
  return `<div class="detail-content">
    <div class="detail-hero"><h2>Your adventurer</h2><p>Choose an origin, train your skills, and select the gear and magic you’ll bring to the table.</p></div>
    ${action('Create character', 'open-character', { icon: 'plus', variant: 'primary', disabled: !list('classes').length })}
  </div>`;
}

function partyCard(actor, member = false) {
  if (actor.outOfSight) return `<div class="party-card" data-party-member="${escape(actor.id)}">${actorIcon(actor)}
    <span class="party-content"><span class="party-name">${escape(actor.name)}</span><span class="party-health">Out of sight</span></span></div>`;
  const max = Number(actor.maxHp);
  const ratio = max > 0 ? Math.max(0, Math.min(100, (Number(actor.hp) / max) * 100)) : null;
  const current = actor.id === selectedId || member && actor.id === view?.characterId;
  return `<button class="party-card${current ? ' selected' : ''}" type="button" data-action="select-actor" data-value="${escape(actor.id)}" aria-pressed="${current}">${actorIcon(actor)}
    <span class="party-content"><span class="party-name">${escape(actor.name)}</span>
    ${member && ratio !== null ? `<span class="party-health"><span class="health-track"><i style="width: ${ratio}%"></i></span><span>${isDM() || actor.id === view.characterId ? `${escape(actor.hp)}/${escape(actor.maxHp)} HP` : actor.deathSaves?.dead ? 'Dead' : ['Down', 'Critical', 'Hurt', 'Wounded', 'Healthy'][Number(actor.hp)] || 'HP'}</span></span>` : `<span class="party-health">${actor.hidden ? 'Hidden · ' : ''}${escape(title(actor.kind))}${pilotId === actor.id ? ' · Controlled' : ''}</span>`}
    ${actor.exhaustion ? `<small class="condition-text">Exhaustion ${escape(actor.exhaustion)}</small>` : ''}${actor.load?.overloaded ? '<small class="condition-text">Overloaded</small>' : ''}
    </span></button>`;
}

function renderRoster() {
  const visible = view?.actors?.filter(actor => actor.kind === 'player') ?? [];
  const party = (view?.partyMembers?.map(member => actorBy(member.id) ?? { ...member, outOfSight: true }) ?? visible).map(heldHealth);
  const companions = !isDM() && !isVisionPreview() ? (view?.companionIds ?? []).map(actorBy).filter(Boolean) : [];
  const combat = viewedCombat();
  const groups = isDM() && !isVisionPreview() ? view.maps.flatMap(map => {
    const members = party.filter(actor => actor.mapId === map.id);
    return members.length ? [{ name: map.name, members }] : [];
  }) : [];
  const initiativeActors = combat?.order.map((entry) => {
    const actor = actorBy(entry.id);
    return [entry.id, entry.initiative, actor?.name, actor?.color];
  });
  const snapshot = JSON.stringify([party.map(({ id, name, mapId, color, hp, maxHp, exhaustion, load, deathSaves, outOfSight }) => [id, name, mapId, color, hp, maxHp, exhaustion, load?.overloaded, deathSaves?.dead, outOfSight]),
    groups.map(group => group.name), companions.map(({ id, name }) => [id, name]), companionPilotId, selectedId, view?.characterId, view?.role, combat?.round, combat?.activeId, initiativeActors]);
  if (snapshot === rosterSnapshot) return;
  rosterSnapshot = snapshot;
  $('#party-count').textContent = party.length ? String(party.length) : '';
  $('#party-list').innerHTML = groups.length > 1 ? groups.map(group => `<div class="party-group"><h3>${escape(group.name)}</h3>
    ${group.members.map(actor => partyCard(actor, true)).join('')}</div>`).join('')
    : party.length ? party.map(actor => partyCard(actor, true)).join('') : '<p class="empty">Adventurers will appear here when they join.</p>';
  if (companions.length) $('#party-list').insertAdjacentHTML('beforeend', `<div class="party-group"><h3>Companions</h3>
    ${companions.map(actor => action(actor.name, 'control-companion', { value: actor.id, active: companionPilotId === actor.id })).join('')}
  </div>`);
  $('#round-label').textContent = combat ? `Round ${combat.round}` : '';
  $('#initiative-list').innerHTML = combat ? `<ol class="turn-list">${combat.order.map((entry) => {
    const actor = actorBy(entry.id);
    if (!actor) return '';
    return `<li class="turn-item${combat.activeId === entry.id ? ' current' : ''}"${combat.activeId === entry.id ? ' aria-current="true"' : ''}>${actorIcon(actor)} <strong>${escape(actor.name)}</strong><span class="turn-score">${escape(entry.initiative)}</span></li>`;
  }).join('')}</ol>` : '<p class="empty">Turn order appears when the Dungeon Master starts an encounter.</p>';
}

function renderFollowCompanions(map, combat) {
  const section = $('#follow-companions');
  const actor = view?.role === 'player' && !view.spectator && actorBy(view.characterId);
  section.hidden = !actor || actor.hp <= 0 || Boolean(combat) || map?.travel?.startedAt != null;
  if (section.hidden) return;
  const party = view.actors.filter(entry => entry.kind === 'player' && entry.id !== actor.id && entry.hp > 0);
  const companions = map?.travel ? [] : view.actors.filter(entry => view.companionIds?.includes(entry.id));
  const partyForm = section.querySelector('[data-form="approach-party-member"]');
  const companionForm = section.querySelector('[data-form="move-companion"]');
  partyForm.hidden = !party.length;
  companionForm.hidden = !companions.length;
  partyForm.querySelector('[value="approach"]').hidden = Boolean(map?.travel);
  section.querySelector('[data-follow-empty]').hidden = Boolean(party.length || companions.length);

  const context = JSON.stringify([actor.id, map?.id]);
  if (section.dataset.context !== context) {
    section.dataset.context = context;
    for (const form of [partyForm, companionForm]) {
      form.reset();
      form.querySelector('[data-form-feedback]').textContent = '';
    }
  }
  updateFollowOptions(partyForm.elements.targetId, party, actor.partyFollow?.leaderId);
  updateFollowOptions(companionForm.elements.actorId, companions);
}

function updateFollowOptions(select, actors, leaderId) {
  const options = JSON.stringify(actors.map(({ id, name }) => [id, name]));
  const leader = leaderId ?? '';
  if (select.dataset.options === options && select.dataset.leader === leader) return;
  const selected = leader && select.dataset.leader !== leader ? leader : select.value;
  select.innerHTML = actors.map(actor => option(actor.id, actor.name, selected)).join('');
  select.dataset.options = options;
  select.dataset.leader = leader;
}

function renderChronicle() {
  const log = view?.log || [];
  const unread = $('#chat-unread');
  unread.hidden = unreadChat === 0 || !view;
  unread.textContent = unreadChat ? String(unreadChat) : '';
  if (view) diceTray.observe(log);
  for (const id of pendingChronicleFollowUps.keys()) {
    if (!diceTray.isPending(id)) pendingChronicleFollowUps.delete(id);
  }
  const followUps = new Set([...pendingChronicleFollowUps.values()].flat());
  const visibleLog = log.filter(({ id, text }) => text && !diceTray.isPending(id) && !followUps.has(id));
  const snapshot = JSON.stringify(visibleLog);
  if (snapshot === logSnapshot) return;
  logSnapshot = snapshot;
  const node = $('#log');
  const atBottom = node.scrollTop + node.clientHeight + 20 >= node.scrollHeight;
  node.innerHTML = visibleLog.length ? visibleLog.map((entry) => `<p class="log-entry ${escape(entry.kind)}">${entry.secretRoll ? '<strong>Secret · </strong>' : entry.playerPrivateRoll ? '<strong>Private · </strong>' : ''}${escape(entry.text)}</p>`).join('') : '<p class="empty">Session actions and chat appear here.</p>';
  if (atBottom) node.scrollTop = node.scrollHeight;
}

function tabBar(entries, value, command) {
  return `<div class="panel-tabs" role="group" aria-label="Panel">${entries.map(([id, label]) => `<button type="button" data-action="${command}" data-value="${id}" class="${value === id ? 'active' : ''}" aria-pressed="${value === id}">${label}</button>`).join('')}</div>`;
}

function renderScene() {
  const map = viewedMap();
  const candidates = view.actors.filter(entry => entry.mapId === map?.id && entry.hp > 0);
  const missing = view.actors.filter(actor => actor.kind === 'player' && actor.mapId !== map?.id);
  const weather = normalizeWeather(map?.weather);
  return `<div class="detail-content">
    ${panelHeader('Scene tools', 'map')}
    <form data-form="activate-map" class="form-stack">
      ${field('Scene to view', `<select name="mapId">${view.maps.map(entry => {
        const count = view.actors.filter(actor => actor.kind === 'player' && actor.mapId === entry.id).length;
        return option(entry.id, count ? `${entry.name} · ${count} ${count === 1 ? 'player' : 'players'}` : entry.name, map?.id);
      }).join('')}</select>`)}
      <button class="button ghost compact" type="submit" ${map?.id === view.mapId && !missing.length ? 'disabled' : ''}>Bring party here</button>
      ${feedback()}
    </form>
    ${map && missing.length ? `<details><summary>Split the party</summary><form class="form-stack" data-form="send-characters">
      <div class="participant-list">${missing.map(actor => `<label class="field check-field"><input type="checkbox" name="actorIds" value="${escape(actor.id)}">
        ${escape(actor.name)} · ${escape(view.maps.find(scene => scene.id === actor.mapId)?.name)}</label>`).join('')}</div>
      <button class="button ghost compact" type="submit">Send selected characters here</button>${feedback()}
    </form></details>` : ''}
    ${map ? `<details><summary>Weather</summary><form class="form-stack" data-form="scene-weather">
      ${field('Weather effect', `<select name="weather">${WEATHER_OPTIONS.map(([id, label]) => option(id, label, weather.type)).join('')}</select>`)}
      ${field('Intensity', `<select name="intensity">${WEATHER_INTENSITIES.map(([id, label]) => option(id, label, weather.intensity)).join('')}</select>`)}
      ${feedback()}
    </form></details>` : ''}
    ${renderVision(map)}
    ${selectedObject() ? `<div class="sheet-item"><div><strong>${escape(selectedObject().name)}</strong><small>${escape(propType(selectedObject().type)?.name)}</small></div>${action('Edit object', 'open-map-editor', { value: 'objects' })}</div>` : ''}
    ${map?.objects?.some(object => object.environmentAttack) ? `<details open><summary>Environmental attacks</summary>
      <div class="form-stack">${map.objects.filter(object => object.environmentAttack).map(object => `<div class="sheet-item">
        <div><strong>${escape(object.environmentAttack.name)}</strong><small>${escape(object.name)}${object.environmentSpent ? ' · Spent' : ''}</small></div>
        ${action('Preview impact', 'environment-preview', { value: object.id })}
        ${object.environmentSpent ? action('Rearm attack', 'environment-rearm', { value: object.id, disabled: object.destroyed }) : ''}</div>`).join('')}</div></details>` : ''}
    ${!viewedCombat() && map?.travel?.startedAt == null && candidates.length > 1 ? `<details><summary>Choose encounter participants</summary><form data-form="start-encounter" class="form-stack">
      <div class="participant-list">${candidates.map((entry) => `<label class="field check-field"><input type="checkbox" name="actorIds" value="${escape(entry.id)}"${(entry.kind !== 'npc' || entry.companionOwnerId) && !entry.hidden ? ' checked' : ''}> ${escape(entry.name)}${entry.hidden ? ' (hidden)' : ''}</label>`).join('')}</div>
      <button class="button ghost compact" type="submit">Start encounter</button>
      ${feedback()}
    </form></details>` : ''}
    ${map?.travel ? `<details><summary>Journey controls</summary>${renderTravelPanel({ view, map, mode: 'play' }, objectUI)}</details>` : ''}
  </div>`;
}

function renderVision(map) {
  const settings = map?.vision ?? {};
  const ambient = settings.ambient ?? ({ dusk: 'dim', night: 'darkness' }[map?.lighting] ?? 'bright');
  const characters = view.actors.filter(actor => actor.kind === 'player' && actor.mapId === map?.id);
  return `<details><summary>Player vision</summary>
    <form class="form-stack" data-form="scene-vision">
      ${field('Default light level', `<select name="ambient">${[['bright', 'Bright light'], ['dim', 'Dim light'], ['darkness', 'Darkness']].map(([id, label]) => option(id, label, ambient)).join('')}</select>`)}
      <label class="field check-field"><input type="checkbox" name="enabled"${settings.enabled ? ' checked' : ''}> Limit vision to the character’s sight</label>
      <label class="field check-field"><input type="checkbox" name="remember"${settings.remember !== false ? ' checked' : ''}> Remember explored terrain</label>
      ${feedback()}
    </form>
    <form class="form-stack" data-form="party-roofs">
      <label class="field check-field"><input type="checkbox" name="visible"${view.playerRoofs !== false ? ' checked' : ''}> Show roofs for all players</label>
      ${feedback()}
    </form>
    ${characters.length ? `<form class="form-stack" data-form="vision-preview">
      ${field('View through a character’s eyes', `<select name="actorId">${characters.map(actor => option(actor.id, actor.name)).join('')}</select>`)}
      <button type="submit" class="button ghost compact">Preview as player</button>${feedback()}
    </form>` : ''}
  </details>`;
}

function terrainGroups(entries) {
  const special = new Set(['wall', 'tree', 'water', 'pit', 'lava', 'void']);
  const groups = [
    ['Normal terrain', tile => !special.has(tile) && !isDifficultTerrain(tile)],
    ['Difficult terrain', isDifficultTerrain],
    ['Obstacles and special terrain', tile => special.has(tile)],
  ];
  return groups.map(([label, includes]) => [label, entries.filter(([tile]) => includes(tile))]);
}

function renderTerrain() {
  const map = viewedMap();
  const brush = brushTools.has(tool);
  const dungeon = dungeonTools.has(tool);
  return `<div class="detail-content">
    ${panelHeader('Terrain brush', 'map')}
    ${field('Scene light', `<select id="scene-light">${Object.entries(SCENE_LIGHTS).map(([id, name]) => option(id, name, map?.lighting ?? 'day')).join('')}</select>`)}
    <div class="prop-toolbar" aria-label="Terrain tools">${[['paint', 'Paint'], ['roof', 'Roof'], ['elevation', 'Elevation'], ['elevation-link', 'Connect heights'], ['spawn', 'Set spawn']].map(([id, label]) => action(label, 'map-tool', { value: id, active: tool === id })).join('')}</div>
    <div class="prop-toolbar" aria-label="Dungeon tools">${[['room', 'Room'], ['corridor', 'Corridor'], ['cavern', 'Cavern']].map(([id, label]) => action(label, 'map-tool', { value: id, active: tool === id })).join('')}</div>
    ${brush ? `<div class="terrain-brush-options" role="group" aria-label="Brush size">${[1, 3, 5, 7].map(size => action(`${size} × ${size}`, 'brush-size', { value: size, active: brushSize === size })).join('')}</div>` : ''}
    ${tool === 'roof' ? `<div class="prop-toolbar" role="group" aria-label="Roof brush">${[['cover', 'Cover'], ['open', 'Open'], ['auto', 'Auto']].map(([id, title]) => action(title, 'roof-brush', { value: id, active: roofBrush === id })).join('')}</div><p class="empty">Enclosed rooms are roofed automatically. Paint to cover, uncover, or restore automatic roofing on selected tiles.</p>` : ''}
    ${tool === 'paint' ? terrainGroups(Object.entries(terrains)).map(([label, entries]) => `<section class="sheet-section">
      <h3>${label}</h3><div class="terrain-picker studio-terrain" role="group" aria-label="${label}">${entries.map(([name, color]) =>
        `<button type="button" class="terrain${tileType === name ? ' active' : ''}" data-action="terrain" data-value="${name}" aria-pressed="${tileType === name}"><i style="--terrain-color:${color}"></i>${name === 'void' ? 'Open air' : title(name)}</button>`).join('')}</div></section>`).join('') : ''}
    ${tool === 'elevation' ? field('Height above scene base', `<select id="map-elevation">${Array.from({ length: 12 }, (_, index) => index - 3).map(level => option(level, `${level > 0 ? '+' : ''}${level * 5} ft`, elevation)).join('')}</select>`) : ''}
    ${tool === 'elevation-link' ? field('Connection type', `<select id="elevation-link">${[['stairs', 'Stairs'], ['ladder', 'Ladder'], ['slope', 'Slope'], ['remove', 'Remove connection']].map(([id, label]) => option(id, label, elevationLink)).join('')}</select>`) : ''}
    ${dungeon ? field('Dungeon floor', `<select id="dungeon-floor">${terrainGroups(['stone', 'wood', 'sand', 'rubble', 'shallow-water', 'ice', 'grate'].map(id => [id]))
      .filter(([, entries]) => entries.length).map(([label, entries]) => `<optgroup label="${label}">${entries.map(([id]) => option(id, title(id), dungeonFloor)).join('')}</optgroup>`).join('')}</select>`) : ''}
    ${tool === 'corridor' ? field('Corridor width', `<select id="corridor-width">${[1, 3, 5].map(width => option(width, `${width * 5} ft`, corridorWidth)).join('')}</select>`) : ''}
    ${tool === 'elevation-link' ? `<p class="empty">${elevationLink === 'remove'
      ? 'Choose two adjacent tiles to remove their connection.'
      : 'Choose endpoints on the same row or column. Hover to preview the route and click to connect the height changes.'}</p>` : ''}
    ${dungeon || tool === 'elevation-link' ? `<p class="empty">${mapAnchor ? `First tile selected at ${mapAnchor.x + 1}, ${mapAnchor.y + 1}. Choose the second tile.` : 'Click two tiles to set the bounds or endpoints.'}</p>${mapAnchor ? action('Clear first tile', 'clear-map-anchor') : ''}` : '<p class="empty">Click or drag across the map. Right-drag pans and the wheel zooms.</p>'}
  </div>`;
}

function renderObjectTools() {
  const map = viewedMap();
  if (!map) return '';
  const object = selectedObject();
  if (object && tool === 'select') {
    return renderPropEditor(object, map, view.maps, list('items'), objectUI);
  }
  return renderPropLibrary({
    map, category: propCategory, query: propQuery, selectedType: propBrush, tool,
    rotation: propRotation, moving: objectBy(propMoveId), copied: objectBy(propCopyId),
  }, objectUI);
}

function renderOutOfPlayCharacters() {
  if (!view.outOfPlay?.length) return '';
  return `<section aria-labelledby="out-of-play-title">
    <div class="section-heading">${icon('users')}<h2 id="out-of-play-title">Out of play</h2></div>
    <ul class="account-roster out-of-play-roster">${view.outOfPlay.map(character => {
      const lastScene = view.maps.find(map => map.id === character.mapId)?.name;
      const location = [character.playerName, lastScene].filter(Boolean).join(' · ');
      return `<li>${actorIcon(character)}
        <div><strong>${escape(character.name)}</strong>${location ? `<small>${escape(location)}</small>` : ''}</div>
        <button type="button" class="button ghost compact" data-action="bring-back-character" data-value="${escape(character.id)}"
          aria-label="Bring ${escape(character.name)} back here">Bring back here</button>
      </li>`;
    }).join('')}</ul>
  </section>`;
}

const stopControllingCreatureLabel = 'Stop controlling creature';
const cancelPingLabel = 'Cancel ping';

function pinnedMapControl(button, longestLabel, iconName) {
  return `<div class="dm-map-control-slot">${button}<span class="button compact dm-map-control-size" aria-hidden="true">${icon(iconName)}${escape(longestLabel)}</span></div>`;
}

function creatureControlButton(actor) {
  if (actor?.kind === 'player') return '';
  const controlling = actor && pilotId === actor.id;
  return action(controlling ? stopControllingCreatureLabel : 'Control creature', 'pilot-actor', {
    value: actor?.id, icon: 'eye', variant: controlling || !actor ? 'ghost' : 'primary', disabled: !actor,
  });
}

function renderActors() {
  const map = viewedMap();
  const actors = view.actors.filter((actor) => actor.mapId === map?.id);
  const actor = selectedActor();
  const selected = actor && actor.mapId === map?.id;
  const fullItems = ['weapons', 'armor', 'items'].flatMap((key) => list(key));
  const items = [...new Map(fullItems.map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="detail-content">
    ${panelHeader(selected ? actor.name : 'Characters & Creatures', 'users')}
    ${selected ? `<div class="button-row">${action('Back to characters & creatures', 'actor-list-back')}${creatureControlButton(actor)}</div>` : `
    <div class="button-row">
      ${action('Create creature', 'creature-new', { icon: 'plus', disabled: !catalog.monsters || map?.travel?.startedAt != null })}
      ${tool === 'place' ? action('Stop placing', 'map-tool', { value: 'place' })
        : creatureEditor.snapshot() ? action('Place again', 'map-tool', { value: 'place', disabled: map?.travel?.startedAt != null }) : ''}
    </div>
    ${tool === 'place' ? creatureEditor.renderPlacement() : ''}
    ${actors.some(actor => actor.kind === 'player' && actor.hp > 0) && !map.travel?.startedAt ? `<details><summary>Summon companion</summary>
      <form data-form="summon-companion" class="form-stack">
        ${field('Owner', `<select name="ownerId">${actors.filter(actor => actor.kind === 'player' && actor.hp > 0).map(actor => option(actor.id, actor.name)).join('')}</select>`)}
        ${catalogField('Creature', 'monsterId', list('monsters'), { value: 'owl', category: entry => title(entry.creatureType) })}
        ${field('Duration (minutes)', '<input name="minutes" type="number" min="1" max="1440" value="60" required>')}
        <button type="submit" class="button compact">Summon beside owner</button>${feedback()}
      </form></details>` : ''}
    <div data-group-relocation></div>
    <div class="actor-list">${actors.length ? actors.map((entry) => partyCard(entry, false)).join('') : '<p class="empty">No creatures on this map yet.</p>'}</div>
    ${renderOutOfPlayCharacters()}`}
    ${selected ? `${actor.playerName ? `<p class="empty">Player account · ${escape(actor.playerName)}</p>` : ''}
    ${actor.kind !== 'player' ? `<form data-form="assign-companion" class="form-stack" data-actor-id="${escape(actor.id)}">
      ${field('Companion owner', `<select name="ownerId">${option('', 'Not assigned', actor.companionOwnerId || '')}${actors.filter(entry=>entry.kind==='player').map(entry=>option(entry.id,entry.name,actor.companionOwnerId)).join('')}</select>`)}
      ${feedback()}</form>` : ''}
    ${actorLoad(actor)}${actor.kind === 'player' ? `<div class="button-row">
      ${action('Take out of play', 'take-character-out-of-play', { value: actor.id })}
      ${action('Adjust exhaustion', 'edit-health', { value: actor.id })}
    </div>
    ${actor.hp === 0 && actor.deathSaves?.dead ? renderGhostPermission(actor, actors) : ''}` : `<div class="button-row">${action('Edit creature sheet', 'edit-creature-sheet', { value: actor.id, icon: 'book' })}</div>`}<form data-form="update-actor" class="form-stack">
      ${field('Name', `<input name="name" maxlength="${actor.kind === 'player' ? 60 : 48}" required value="${escape(actor.name)}">`)}
      <div class="form-grid">${field('Current HP', `<input name="hp" type="number" min="0" max="2000" value="${escape(actor.hp)}">`)}${field('Maximum HP', `<input name="maxHp" type="number" min="1" max="2000" value="${escape(actor.maxHp)}">`)}
      ${field('Armor class', `<input name="ac" type="number" min="0" max="${actor.kind === 'player' ? 60 : 40}" value="${escape(actor.ac)}">`)}
      ${field('Size', `<select name="size">${SIZE_CATEGORIES.map(size => option(size, sizeLabel(size), actor.size ?? 'Medium')).join('')}</select>`)}</div>
      ${field('Cover override', `<select name="coverOverride" aria-label="Cover override">${option('auto', 'Automatic', actor.coverOverride ?? 'auto')}
        ${COVER_LEVELS.map(level => option(level, COVER_LABELS[level], actor.coverOverride)).join('')}</select>`)}
      ${actor.kind !== 'player' ? `<label class="field check-field"><input name="hidden" type="checkbox"${actor.hidden ? ' checked' : ''}> Hidden from players</label>` : ''}
      <details class="conditions-drawer"><summary>Conditions${actor.conditions?.length ? ` (${actor.conditions.length})` : ''}</summary>
        <div class="form-grid condition-list">${conditionIds.map((id) => `<label class="field check-field"><input type="checkbox" name="conditions" value="${id}"${actor.conditions?.includes(id) ? ' checked' : ''}> ${title(id)}</label>`).join('')}</div>
      </details>
      <details class="dm-notes-drawer"><summary>DM notes</summary>${field('Private notes', `<textarea name="notes" maxlength="500">${escape(actor.notes)}</textarea>`)}</details>
      ${feedback()}
    </form>
    <details${actor.bodyMovable ? ' open' : ''}><summary>Drag when downed</summary>
      <form data-form="body-settings" data-actor-id="${escape(actor.id)}" class="form-stack">
        <label class="field check-field"><input type="checkbox" name="body-movable"${actor.bodyMovable ? ' checked' : ''}> Allow players to drag this body at 0 HP</label>
        ${field('Body weight (lb)', `<input type="number" name="body-weight" min="1" max="100000" placeholder="${bodyWeight(actor)}" value="${actor.bodyWeight ?? ''}">`)}
        <button type="submit" class="button compact">Save body settings</button>${feedback()}
      </form>
    </details>
    <div class="button-row">
      ${action('Relocate', 'map-tool', { value: 'relocate', active: tool === 'relocate', icon: 'compass' })}
      ${actor.stealth ? action('End hiding', 'reveal-stealth', { value: actor.id, icon: 'eye' })
        : actor.hp > 0 ? action('Allow Hide attempt', 'allow-hide', { value: actor.id, icon: 'eye' }) : ''}
      ${actor.kind !== 'player' ? action('Remove', 'delete-actor', { value: actor.id, variant: 'danger' }) : ''}
    </div>
    ${actor.stealth ? `<p class="empty">Hiding · Search DC ${escape(actor.stealth.dc)}</p>` : ''}
    ${actor.kind === 'player' ? `<form data-form="award-xp" class="form-stack">${field('Award XP', '<input name="amount" type="number" min="1" max="100000" required value="100">')}<button class="button ghost compact" type="submit">Award experience</button>${feedback()}</form>` : ''}
    <form data-form="give-item" class="form-stack">${catalogField('Give item', 'itemId', items, { blank: 'Choose item', category: equipmentCategory })}<button class="button ghost compact" type="submit">Add to inventory</button>${feedback()}</form>` : ''}
  </div>`;
}

function renderGhostPermission(actor, actors) {
  const witnesses = actors.filter(candidate => candidate.kind === 'player' && candidate.hp > 0
    && !candidate.hidden && !candidate.conditions?.includes('unconscious'));
  return `<form data-form="ghost-spectator" class="form-stack">
    ${field('Ghost spectator', `<select name="witnessId">${option('', 'Off', actor.ghostSpectator?.witnessId ?? '')}
      ${witnesses.map(candidate => option(candidate.id, candidate.name, actor.ghostSpectator?.witnessId)).join('')}</select>`)}

    <button class="button compact" type="submit">Save spectator access</button>${helpIcon('ghost spectator', 'The player can orbit and zoom using this character’s line of sight.')}${feedback()}
  </form>`;
}

function renderChecks(actor) {
  const scores = abilityEntries();
  return `<section class="sheet-section">
    <h3>Ability scores</h3>
    <div class="ability-grid">${scores.map((ability) => {
      const score = actor.abilities?.[ability.id] ?? 10;
      return `<button type="button" class="ability-score" data-action="ability-roll" data-value="${escape(ability.id)}" aria-label="Roll ${escape(ability.name)} check"><span>${escape(ability.id)}</span><strong>${escape(score)}</strong><small>${signed(mod(score))}</small></button>`;
    }).join('')}</div>
  </section>
  <form data-form="check" class="form-stack sheet-section">
    ${field('Check or save', `<select name="check"><optgroup label="Ability checks">${scores.map((ability) => option(`ability:${ability.id}`, ability.name)).join('')}</optgroup><optgroup label="Skills">${optionsFor('skills')}</optgroup><optgroup label="Saving throws">${scores.map((ability) => option(`save:${ability.id}`, ability.name)).join('')}</optgroup></select>`)}
    <div class="form-grid">
      ${field('DC (optional)', '<input name="dc" type="number" min="1" max="40" placeholder="—">')}
    </div>
    <div class="button-row"><button type="submit" class="button ghost compact">${icon('die')} Roll check</button>${helpIcon('sheet rolls', isDM() ? 'Secret rolls also applies to checks made from the sheet.' : 'Roll visibility in the Dice panel also applies to sheet checks.')}</div>
    ${feedback()}
  </form>`;
}

function renderInventory(actor) {
  const inventory = Array.isArray(actor.inventory) ? actor.inventory : [];
  const counts = new Map();
  for (const item of inventory) counts.set(item, (counts.get(item) || 0) + 1);
  const renderItem = ([id, count]) => {
    const equipment = data('weapons', id) || data('armor', id);
    const item = equipment || data('items', id);
    const equipped = actor.weaponId === id || actor.armorId === id || actor.shieldId === id;
    const usable = itemUseLabel(item);
    const profile = itemLight(id);
    const held = profile && (actor.light?.itemId === id ? actor.light : actor.lightReserves?.[id]);
    const fuel = remainingLightMs(held);
    const lit = Boolean(held?.lit && remainingLightMs(held) > 0);
    const lightButton = (label, command) => action(label, 'inventory-light', { value: `${command}:${id}` });
    const lightButtons = profile && [
      lightButton(lit ? 'Extinguish' : 'Light', lit ? 'extinguish' : 'light'),
      ...(held && profile.hood ? [lightButton(held.hooded ? 'Raise hood' : 'Lower hood', held.hooded ? 'unhood' : 'hood')] : []),
      ...(held && profile.cone ? [lightButton('Turn 45°', 'turn')] : []),
      ...(profile.oil && inventory.includes('oil') ? [lightButton('Refuel', 'refuel')] : []),
      ...(profile.oil && fuel > 0 ? [lightButton('Mark oil used', 'oil-used')] : []),
      lightButton('Set down', 'drop'),
    ].join('');
    const lightInfo = profile ? (held?.hooded ? 'Hooded · 5 ft dim' : `${profile.bright} ft bright · ${profile.dim} ft total${profile.cone ? ' · cone' : ''}`) : '';
    return `<div class="sheet-item">
      <div><strong>${escape(item?.name || title(id))}${count > 1 ? ` ×${count}` : ''}</strong><small>${profile ? `${lit ? 'Lit · ' : ''}${lightInfo}` : equipped ? 'Equipped' : equipment ? 'Equipment' : 'Item'}</small>
      <small>${escape(itemWeight(actor, id, equipment?.weight ?? item?.weight ?? 0))} lb each · ${escape(itemWeight(actor, id, equipment?.weight ?? item?.weight ?? 0)*count)} lb total</small>
      ${profile?.oil ? `<small>Oil · <span data-fuel-until="${lit ? held.startedAt + held.fuelMs : ''}">${fuelTimeLabel(fuel)}</span></small>` : ''}</div>
      ${equipment ? action(equipped ? 'Unequip' : 'Equip', equipped ? 'unequip' : 'equip', { value: id }) : usable && !profile ? action(usable, 'use-item', { value: id }) : ''}
      ${lightButtons ? `<div class="item-light-actions">${lightButtons}</div>` : ''}
    </div>`;
  };
  const coins = { ...actor.currencies, gp: actor.gold ?? 0 };
  return `<section class="sheet-section"><h3>Inventory</h3>
    <p class="empty">Coin purse · ${['cp', 'sp', 'ep', 'gp', 'pp'].filter(unit => unit === 'gp' || coins[unit]).map(unit => `${escape(coins[unit])} ${unit}`).join(' · ')}</p>
    ${counts.size ? [...counts].map(renderItem).join('') : actor.customItems?.length ? '' : '<p class="empty">Your inventory is empty.</p>'}
    ${actor.customItems?.length ? actor.customItems.map(value => { const {name, quantity}=parseCustomItem(value); const weight=customItemWeight(actor,name); return `<div class="sheet-item"><div><strong>${escape(name)} ×${quantity}</strong><small>Custom item · ${escape(weight)} lb each · ${escape(weight*quantity)} lb total</small></div></div>`; }).join('') : ''}
    ${actor.attunements?.length ? `<p class="empty">Attuned · ${escape(actor.attunements.map(id => lookupName('items', id)).join(', '))}</p>` : ''}</section>`;
}

function ritualSeconds(ritual) {
  return Math.max(0, Math.ceil((ritual.readyAt - view.serverTime - (performance.now() - viewReceivedAt)) / 1000));
}

function renderRitualClock() {
  clearTimeout(ritualClock);
  const clock = $('[data-ritual-clock]', detail);
  const ritual = displayActor()?.spellRitual;
  if (!clock || !ritual || clock.dataset.ritualClock !== ritual.id) return;
  const seconds = ritualSeconds(ritual);
  clock.textContent = seconds ? `Casting · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} left` : 'Ready to finish';
  if (seconds) ritualClock = setTimeout(renderRitualClock, 250);
  else {
    const finish = $('[data-action="finish-spell-ritual"]', detail);
    if (finish) finish.disabled = false;
  }
}

function renderSpells(actor) {
  const spellIds = actor.spellIds || [];
  const creatureCasting = actor.kind !== 'player' && spellIds.length && actor.spellAbility;
  const spellAttack = creatureCasting ? actor.sheetOverrides?.spellAttack
    ?? actor.proficiency + Math.floor(((actor.abilities?.[actor.spellAbility] ?? 10) - 10) / 2) : actor.spellAttack;
  const spellSaveDc = creatureCasting ? actor.sheetOverrides?.spellSaveDc ?? 8 + spellAttack : actor.spellSaveDc;
  const slots = Object.entries(actor.maxSlots || {}).filter(([, value]) => value > 0);
  const selectedSpell = preparedSpell && spellForActor(actor, preparedSpell);
  const ritual = actor.spellRitual;
  const canRitual = !viewedCombat() && !viewedMap()?.travel?.startedAt && !ritual && actor.hp > 0;
  const ritualButtons = spell => spell?.custom && spell.ritual && canRitual
    ? action('Begin ritual', 'begin-spell-ritual', { value: spell.id, icon: 'book' }) : '';
  const pact = actor.pactMagic;
  const unprepared = (actor.knownSpellIds ?? []).filter(id => !spellIds.includes(id));
  const slotOptions = slots.filter(([level]) => Number(level) >= Number(selectedSpell?.level)).map(([level, max]) => {
    const remaining = actor.slots?.[level] ?? 0;
    return `<option value="${escape(level)}"${level === selectedSpellSlot ? ' selected' : ''}${remaining ? '' : ' disabled'}>Level ${escape(level)} (${remaining}/${max})</option>`;
  }).join('');
  const slotCounter = (id, label, remaining, max) => `<div class="sheet-item slot-counter"><div><strong>${label}</strong><small>${remaining} of ${max} remaining</small></div><div class="button-row">
    ${action('Spend', 'adjust-spell-slot', { value: `${id}:-1`, disabled: remaining <= 0 })}${action('Restore', 'adjust-spell-slot', { value: `${id}:1`, disabled: remaining >= max })}
  </div></div>`;
  const dispelTargets = selectedSpell?.id === 'dispel-magic' ? view.actors.filter(target => target.mapId === actor.mapId) : [];
  return `<section class="sheet-section">
    <h3>Spell slots ${slots.length || pact ? helpIcon('spell slots', 'Casting spends slots automatically. Adjust the counts here for spells resolved at the table.') : ''}</h3>
    ${slots.length || pact ? `${slots.map(([level, max]) => slotCounter(level, `Level ${escape(level)}`, actor.slots?.[level] ?? 0, max)).join('')}
      ${pact ? slotCounter('pact', `Pact Magic · Level ${escape(pact.level)}`, pact.current, pact.max) : ''}` : '<p class="empty">No spell slots available.</p>'}
    ${spellAttack != null || spellSaveDc != null ? `<p class="empty">${spellAttack != null ? `Spell attack ${signed(spellAttack)}` : ''}${spellSaveDc != null ? ` · Save DC ${escape(spellSaveDc)}` : ''}</p>` : ''}
  </section>
  ${ritual ? `<section class="sheet-section"><h3>${escape(spellForActor(actor, ritual.spellId)?.name ?? 'Custom ritual')}</h3>
    <p class="empty" data-ritual-clock="${escape(ritual.id)}"></p>
    <div class="button-row">
      ${action('Finish ritual', 'finish-spell-ritual', { value: ritual.spellId, disabled: ritualSeconds(ritual) > 0, icon: 'wand' })}
      ${action('Cancel ritual', 'end-concentration', { value: actor.id })}
    </div></section>` : ''}
  ${selectedSpell ? `<section class="sheet-section">
    <h3>${escape(selectedSpell.name)}</h3>
    <p class="empty">${escape([selectedSpell.castingTime, selectedSpell.rangeLabel, selectedSpell.concentration ? 'Concentration' : ''].filter(Boolean).join(' · '))}</p>
    ${selectedSpell.type === 'manual' ? '<p class="empty">The Dungeon Master resolves this spell’s effects.</p>' : ''}
    ${selectedSpell.type === 'resize' ? `<div class="form-grid">
      ${field('Size effect', `<select id="resize-mode">${option('enlarge', 'Enlarge', resizeMode)}${option('reduce', 'Reduce', resizeMode)}</select>`)}
      ${field('Willingness', `<select id="resize-willingness">${option('auto', 'Use creature allegiance', resizeWillingness)}${isDM() ? option('willing', 'Willing', resizeWillingness) : ''}${option('unwilling', 'Unwilling (Constitution save)', resizeWillingness)}</select>`)}
    </div>` : ''}
    ${selectedSpell.custom && selectedSpell.description ? `<p class="empty">${escape(selectedSpell.description)}</p>` : ''}
    ${selectedSpell.custom && selectedSpell.components.length ? `<p class="empty">${escape(selectedSpell.components.join(', '))}${selectedSpell.material ? ` · ${escape(selectedSpell.material)}` : ''}</p>` : ''}
    ${selectedSpell.materialRequirement ? `<p class="empty">${escape(spellMaterialLabel(selectedSpell.materialRequirement))}</p>` : ''}
    ${preparedRitualId ? '<p class="empty">Ritual · Base level · No spell slot</p>' : ''}
    ${selectedSpell.note ? `<p class="empty">${escape(selectedSpell.note)}</p>` : ''}
    ${hasSelectedTargets(selectedSpell) ? '<p class="empty">Select creatures in the map panel, then confirm the cast.</p>' : isAreaSpell(selectedSpell) ? '<p class="empty">Choose a tile on the map, then confirm the preview.</p>' : selectedSpell.target !== 'self' ? '<p class="empty">Select a creature on the map to cast.</p>' : ''}
    ${!preparedRitualId && Number(selectedSpell.level) > 0 ? field('Spell slot', `<select id="spell-slot" aria-label="Spell slot">${option('', 'Default', selectedSpellSlot)}${slotOptions}${pact?.level >= selectedSpell.level ? option('pact', `Pact Magic ${pact.level} (${pact.current}/${pact.max})`, selectedSpellSlot) : ''}</select>`) : ''}
    ${dispelTargets.length ? field('Dispel on creature', `<select id="dispel-creature-target"><option value="">Choose a creature</option>
      ${dispelTargets.map(target => option(target.id, target.name)).join('')}</select>`) : ''}
    <div class="button-row">${selectedSpell.target !== 'enemy' && !isAreaSpell(selectedSpell) && !hasSelectedTargets(selectedSpell) ? action(selectedSpell.target === 'self' ? 'Cast spell' : 'Cast on self', 'cast-self', { icon: 'wand' }) : ''}
      ${selectedSpell.type === 'dispel-area' ? action('Dispel tracked spells', 'dispel-creature') + action('Resolve another target with DM', 'dispel-manual') : ''}${action('Cancel', 'cancel-spell')}</div>
  </section>` : ''}
  <section class="sheet-section">
    <h3>Prepared spells and cantrips</h3>
    ${!isVisionPreview() && actor.kind === 'player' && (isDM() || actor.id === view?.characterId)
      ? `<div class="button-row">${action('Manage custom spells', 'edit-magic', { value: actor.id, icon: 'book' })}</div>` : ''}
    ${spellIds.length ? `${field('Search spells', `<input type="search" id="spell-search" value="${escape(spellQuery)}" placeholder="Name, school, or level" autocomplete="off">`)}
    <div class="spell-list">${spellIds.map((id) => {
      const spell = spellForActor(actor, id);
      const level = spell?.level ?? 0;
      const label = spell?.name || title(id);
      const reactionSpell = ['shield', 'counterspell', 'hellish-rebuke', 'feather-fall'].includes(id);
      const prompted = spell?.custom && spell.reactionTrigger || (actor.kind === 'player' ? id === 'shield' && viewedCombat() : reactionSpell);
      const trigger = customReactionTriggers.find(([value]) => value === spell?.reactionTrigger)?.[1];
      const rule = [level ? `Level ${level}` : 'Cantrip', spell?.school, spell?.custom ? 'Custom' : '',
        prompted ? trigger ?? 'Cast from the reaction prompt' : spell?.type === 'manual' ? 'DM adjudicates' : spell?.rangeLabel].filter(Boolean);
      const keywords = `${label} ${rule.join(' ')}`.toLowerCase();
      return `<div class="sheet-item" data-spell-search="${escape(keywords)}"${keywords.includes(spellQuery.trim().toLowerCase()) ? '' : ' hidden'}><div><strong>${escape(label)}</strong><small>${escape(rule.join(' · '))}</small></div><div class="button-row">${prompted || ritual ? '' : action(preparedSpell === id ? 'Selected' : 'Cast', 'prepare-spell', { value: id, icon: 'wand' })}${ritualButtons(spell)}</div></div>`;
    }).join('')}</div>` : '<p class="empty">This character has no available spells.</p>'}
    ${unprepared.length ? `<details><summary>Other known spells (${unprepared.length})</summary>
      ${unprepared.map(id => { const spell = spellForActor(actor, id);
        return `<div class="sheet-item"><strong>${escape(spell?.name ?? title(id))}</strong>${ritualButtons(spell)}</div>`;
      }).join('')}</details>` : ''}
    ${actor.customSpells?.length ? `<details><summary>Legacy manual spell notes</summary>${actor.customSpells.map(spell => `<div class="sheet-item"><div><strong>${escape(spell)}</strong><small>Custom spell · DM adjudicates</small></div></div>`).join('')}</details>` : ''}
  </section>`;
}

function sheetFacts(rows) {
  return `<dl class="sheet-facts">${rows.filter(([, values]) => Array.isArray(values) ? values.length : values).map(([label, values]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(Array.isArray(values) ? values.join(', ') : values)}</dd></div>`).join('')}</dl>`;
}

function actorLoad(actor) {
  if (!actor.load && !actor.exhaustion) return '';
  const weight = number => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(number);
  return `<div class="actor-load">
    ${actor.load ? `<p class="${actor.load.overloaded ? 'condition-text' : 'empty'}">Carrying ${weight(actor.load.weight)} / ${weight(actor.load.capacity)} lb${actor.load.overloaded ? ' · Overloaded · Speed 0' : ''}</p>` : ''}
    ${actor.exhaustion ? `<p class="condition-text">Exhaustion ${escape(actor.exhaustion)} · −${actor.exhaustion * 2} to d20 tests · −${actor.exhaustion * 5} ft Speed</p>` : ''}
  </div>`;
}

function renderProficiencies(actor) {
  const training = actor.trainingIds ?? data('classes', actor.classId)?.proficiencies ?? [];
  const tools = actor.toolProficiencies ?? (data('backgrounds', actor.backgroundId)?.tools ?? []).map(id => lookupName('items', id));
  return `<section class="sheet-section"><h3>Proficiencies</h3>${sheetFacts([
    ['Skills', (actor.skillIds ?? []).map(id => lookupName('skills', id))],
    ['Expertise', (actor.expertiseIds ?? []).map(id => lookupName('skills', id))],
    ['Saving throws', (actor.saveIds ?? []).map(id => lookupName('abilities', id))],
    ['Weapons and armor', training.map(id => data('weapons', id)?.name ?? title(id))],
    ['Weapon masteries', (actor.masteredWeaponIds ?? []).map(id => lookupName('weapons', id))],
    ['Tools', tools], ['Languages', actor.languages], ['Other', actor.otherProficiencies],
  ])}</section>`;
}

function renderSheetVitals(actor) {
  return `<form class="sheet-vitals" data-form="sheet-vitals" data-actor-id="${escape(actor.id)}">
    <dl class="sheet-summary">
      <div>
        <dt><label for="sheet-current-hp">Hit points</label></dt>
        <dd><input id="sheet-current-hp" name="hp" type="number" min="0" max="${actor.maxHp}" step="1" required value="${actor.hp}" aria-describedby="sheet-hp-maximum"><span id="sheet-hp-maximum">/${actor.maxHp}</span></dd>
      </div>
      <div>
        <dt><label for="sheet-exhaustion">Exhaustion</label></dt>
        <dd><input id="sheet-exhaustion" name="exhaustion" type="number" min="0" max="6" step="1" required value="${actor.exhaustion ?? 0}"></dd>
      </div>
    </dl>
    ${feedback()}
  </form>`;
}

function renderSheet(actor) {
  const player = actor.kind === 'player';
  const editablePlayerSheet = player && sheetTab === 'sheet' && (isDM() || actor.id === view.characterId);
  const levelList = actor.classLevels ?? [{ classId: actor.classId, level: actor.level, subclassName: actor.subclassName }];
  const klass = actor.className || (levelList.length > 1
    ? levelList.map(entry => `${lookupName('classes', entry.classId)} ${entry.level}`).join(' / ')
    : lookupName('classes', actor.classId));
  const species = actor.speciesName || lookupName('ancestries', actor.ancestryId);
  const background = actor.backgroundName || lookupName('backgrounds', actor.backgroundId);
  const description = [actor.level ? `Level ${actor.level}` : '', species, klass || title(actor.kind), player && actor.size].filter(Boolean).join(' · ');
  const unlockedSculptSpells = player && levelList.some(row => isEvoker(row) && row.level >= sculptSpells.level);
  const features = [...(actor.featureOverrides ?? actor.featureNames ?? []), ...(actor.customFeatures ?? [])];
  if (unlockedSculptSpells && !actor.featureOverrides && !features.includes(sculptSpells.name)) features.push(sculptSpells.name);
  const originFeat = actor.originFeatName && (actor.originFeatSpellList
    ? `${actor.originFeatName} (${lookupName('classes', actor.originFeatSpellList)})` : actor.originFeatName);
  const feats = [...new Set([originFeat, ...(actor.featIds ?? []).map(id => lookupName('feats', id)), ...(actor.customFeats ?? [])].filter(Boolean))];
  const journal = [
    ['Appearance', actor.appearance], ['Personality', actor.personality], ['Ideals', actor.ideals], ['Bonds', actor.bonds],
    ['Flaws', actor.flaws], ['Backstory', actor.backstory], ['Notes', actor.characterNotes],
  ];
  return `<div class="detail-content">
    <div class="sheet-header">
      ${actorIcon(actor, 'large')}
      <div class="sheet-identity">
        <div class="sheet-name">
          <h2>${escape(actor.name)}</h2>
          ${editablePlayerSheet ? `
            <span class="sheet-inspiration-control">
              <button type="button" class="icon-button sheet-inspiration-star" data-action="set-inspiration" data-value="${escape(actor.id)}"
                aria-label="Heroic inspiration" aria-pressed="${Boolean(actor.heroicInspiration)}">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4Z"/></svg>
              </button>
              <span class="sheet-inspiration-tooltip" aria-hidden="true">Heroic inspiration</span>
            </span>` : ''}
        </div>
        <p>${escape(description)}</p>
      </div>
    </div>
    ${player ? `<div class="button-row sheet-editor-actions">
      ${action('Edit sheet', 'edit-sheet', { value: actor.id, icon: 'book' })}
      ${actor.level < 20 ? action('Level up', 'level-up', { value: actor.id, disabled: Boolean(viewedCombat()), icon: 'plus' }) : ''}
      ${action('Adjust HP', 'edit-health', { value: actor.id })}
      ${action('Customize miniature', 'edit-appearance', { value: actor.id, icon: 'eye' })}
    </div>`
      : isDM() ? action('Edit creature sheet', 'edit-creature-sheet', { value: actor.id, icon: 'book' }) : ''}
    ${!isDM() && player && actor.id === view.characterId && sheetTab === 'sheet' ? '<div data-rest-actions></div>' : ''}
    ${editablePlayerSheet ? renderSheetVitals(actor) : ''}
    <dl class="sheet-summary">${editablePlayerSheet ? ''
      : `<div><dt>Hit points</dt><dd>${escape(actor.hp)}/${escape(actor.maxHp)}</dd></div>`}<div><dt>Armor class</dt><dd>${escape(actor.ac)}</dd></div><div><dt>Speed</dt><dd>${escape(actor.load?.overloaded ? 0 : actor.speed)} ft</dd></div>${player ? `<div><dt>Proficiency bonus</dt><dd>${signed(actor.proficiency ?? 2)}</dd></div>` : ''} </dl>
    ${(view?.spellConditions ?? []).filter(effect => effect.targetId === actor.id).map(effect => `<p class="condition-text">${escape(title(effect.condition))} · ${effect.remaining == null
      ? 'While in spell area' : `${effect.remaining} round${effect.remaining === 1 ? '' : 's'} remaining`}</p>`).join('')}
    ${viewedCombat()?.shieldedIds?.includes(actor.id) ? '<p class="condition-text">Shield · +5 AC until your next turn</p>' : ''}
    ${actorLoad(actor)}
    ${actor.keys?.length ? `<p class="empty">Keys · ${escape(actor.keys.map(k=>k.label).join(', '))}</p>` : ''}
    ${actor.temporaryHp > 0 ? `<p class="empty">${escape(actor.temporaryHp)} temporary HP</p>` : ''}
    ${actor.companionOwnerId && isDM() || view?.companionIds?.includes(actor.id) ? `<div class="button-row">
      ${action(actor.companionFollow ? 'Stop following' : 'Follow owner', 'companion-follow', { value: actor.id, active: actor.companionFollow })}
      ${action('Dismiss companion', 'dismiss-companion', { value: actor.id })}
      ${actor.companionExpiresAt ? `<small>Expires at ${escape(new Date(actor.companionExpiresAt).toLocaleTimeString())}</small>` : ''}
    </div>` : ''}
    ${actor.guardianSlow ? '<p class="condition-text">Spirit Guardians · Speed halved</p>' : ''}
    ${actor.concentration ? `<p class="empty">Concentrating · ${escape(actor.concentration)}</p>` : ''}
    ${actor.concentration && (isDM() || actor.id === view.characterId) ? action('End concentration', 'end-concentration', { value: actor.id }) : ''}
    ${(view.webRestraints ?? []).filter(row => row.actorId === actor.id).map(row =>
      action('Escape Web · Athletics', 'escape-web', { value: `${actor.id}:${row.areaId}`, disabled: Boolean(viewedCombat() &&
        (viewedCombat().activeId !== actor.id || !viewedCombat().action || viewedCombat().reaction)) })).join('')}
    ${actor.hp === 0 && actor.deathSaves ? `<p class="empty">${actor.deathSaves.dead ? 'Dead' : actor.deathSaves.stable ? 'Stable' : `Death saves · ${actor.deathSaves.successes || 0} successes · ${actor.deathSaves.failures || 0} failures`}</p>` : ''}
    ${sheetTab === 'actions' ? '<div data-sheet-actions></div>' : sheetTab === 'sheet' ? `<div class="sheet-section">
      ${actor.level ? `<p class="empty">${background ? `${escape(background)} · ` : ''}${escape(actor.xp ?? 0)} XP${actor.nextLevelXp ? ` / ${escape(actor.nextLevelXp)}` : ''}</p>` : ''}
      ${actor.weaponId ? `<p class="empty">Weapon · ${escape(lookupName('weapons', actor.weaponId))}</p>` : ''}
      ${player && (isDM() || actor.id === view.characterId) ? `<details class="conditions-drawer"><summary>Conditions${actor.conditions?.length ? ' ('+actor.conditions.length+') · '+escape(actor.conditions.map(title).join(', ')) : ' · None'}</summary><div class="sheet-condition-pills">${conditionIds.map(id=>`<button type="button" class="button compact ghost" data-action="toggle-sheet-condition" data-value="${escape(actor.id+':'+id)}" aria-pressed="${Boolean(actor.conditions?.includes(id))}">${escape(title(id))}</button>`).join('')}</div></details>` : actor.conditions?.length ? `<p class="empty">Conditions · ${escape(actor.conditions.map(title).join(', '))}</p>` : ''}
      ${player ? sheetFacts([['Subclass', levelList.map(entry => entry.subclassName).filter(Boolean)],
        ['Lineage', data('ancestries', actor.ancestryId)?.subspecies?.find(entry => entry.id === actor.lineageId)?.name],
        ['Senses', actor.senses], ['Movement', actor.movement]]) : renderCreatureDetails(actor, objectUI)}
    </div>${renderChecks(actor)}${player ? renderProficiencies(actor) : ''}
    ${features.length || feats.length ? `<details><summary>Features and feats</summary>${sheetFacts([['Features', features], ['Feats', feats]])}${unlockedSculptSpells && features.includes(sculptSpells.name) ? `<p class="multiline">${escape(sculptSpells.guidance)}</p>` : ''}</details>` : ''}
    ${actor.resources?.length ? `<section class="sheet-section"><h3>Resources</h3>${sheetFacts(actor.resources.map(resource => [resource.name, `${resource.current}/${resource.max}`]))}</section>` : ''}
    ${journal.some(([, value]) => value) ? `<details><summary>Journal</summary>${sheetFacts(journal)}</details>` : ''}
    ${actor.specialActions?.length ? `<details><summary>Monster actions for the DM</summary><p class="empty">${escape(actor.specialActions.join(' · '))}</p></details>` : ''}${!isDM() && player ? '<div data-sheet-rest></div>' : ''}` : sheetTab === 'inventory' ? renderInventory(actor) : renderSpells(actor)}
  </div>`;
}

function renderDMDetail(map, actor, encounter) {
  if (view.setupPending) return `<div class="detail-content">
    ${panelHeader('Set up your campaign', 'map')}
    <form data-form="setup-campaign" class="form-stack">
      ${field('Campaign name', '<input name="name" maxlength="50" required autocomplete="off">')}
      ${field('Starting maps', '<select name="starter"><option value="starter">Hollowwatch Crossing and The Lantern Vault</option><option value="blank">Start without maps</option></select>')}
      <button class="button" type="submit">Start campaign</button>${feedback()}
    </form>
  </div>`;
  if (!map && !inMapEditor()) return `<div class="detail-content">
    ${panelHeader('No maps yet', 'map')}
    ${action('Create first map', 'open-map-editor', { value: 'maps', variant: 'primary' })}
  </div>`;
  if (inMapEditor()) {
    const tools = {
      maps: () => renderMapTools({ map, maps: view.maps, encounter }, objectUI),
      terrain: renderTerrain,
      objects: renderObjectTools,
      buildings: () => renderBuildings({ map, category: buildingCategory, buildingId, rotation: buildingRotation, tool }, objectUI),
      floors: () => renderFloors({ maps: view.maps, map, targetId: storeyTargetId, tool }, objectUI),
      presets: () => presetPanel.render(objectUI, list('monsters'), tool, 'templates'),
      routes: () => renderTravelPanel({ view, map, mode: 'create' }, objectUI),
    };
    return `${map ? renderEditorMapPicker(view.maps, map, objectUI) + renderMapHistory(view.mapEditHistory?.[map.id], objectUI) : ''}
      ${tabBar(editorTabs, panel, 'dm-tab')}${(tools[panel] ?? tools.maps)()}`;
  }
  const tools = {
    scene: renderScene,
    actors: renderActors,
    groups: () => presetPanel.render(objectUI, list('monsters'), tool, 'groups'),
    travel: () => renderTravelPanel({ view, map, mode: 'play' }, objectUI),
    sheet: () => actor ? `${tabBar([['sheet', 'Sheet'], ['actions', 'Actions'], ['inventory', 'Items'], ['spells', 'Spells']], sheetTab, 'sheet-tab')}${renderSheet(actor)}`
      : '<div class="detail-content"><p class="empty">Select an actor to view their sheet.</p></div>',
  };
  return `${tabBar(tableTabs, panel, 'dm-tab')}${(tools[panel] ?? tools.scene)()}`;
}

function renderDetail() {
  const actor = displayActor();
  const actorDetails = actor && { ...actor, x: undefined, y: undefined, lastMove: undefined };
  const mapList = (view?.maps || []).map(({ id, name, storey }) => ({ id, name, storey }));
  const sceneActors = isDM() && panel !== 'sheet' ? view.actors.filter((entry) => entry.mapId === viewedMap()?.id).map(({ id, name, color, kind, hidden, hp, load, exhaustion }) => ({ id, name, color, kind, hidden, alive: hp > 0, overloaded: load?.overloaded, exhaustion })) : null;
  const objectDetail = (['objects', 'scene'].includes(panel) && isDM() || sheetTab === 'objects' && !isDM())
    ? [viewedMap()?.objects, viewedMap()?.roofOverrides, currentActor()?.x, currentActor()?.y, selectedObjectId, propCategory, propQuery, propBrush, propRotation, propMoveId, propCopyId] : null;
  const map = viewedMap();
  const journey = map?.travel && [map.travel.startedAt, map.travel.distance, map.travel.pace];
  const partyAssignments = isDM() && view.actors.filter(actor => actor.kind === 'player')
    .map(({ id, name, mapId, travelWalking }) => [id, name, mapId, travelWalking]);
  const encounter = viewedCombat();
  const webs = view?.webRestraints?.filter(row => row.actorId === actor?.id) ?? [];
  const spellConditions = view?.spellConditions?.filter(row => row.targetId === actor?.id);
  const key = JSON.stringify([view?.role, view?.previewActorId, view?.characterId, view?.characterOutOfPlay, view?.spectator?.witnessId, view?.setupPending, view?.mapId, Boolean(encounter), encounter?.shieldedIds,
    webs, spellConditions, webs.length ? [encounter?.activeId, encounter?.action, Boolean(encounter?.reaction)] : null,
    inMapEditor(), editorMapId, view?.campaignName, mapList, actorDetails, sceneActors, partyAssignments, selectedId, pilotId, tool, tileType, panel, sheetTab, preparedSpell, preparedRitualId,
    brushSize, roofBrush, view?.playerRoofs, map?.lighting, map?.vision, map?.weather, journey, mapAnchor, elevation, elevationLink, dungeonFloor, corridorWidth,
    map?.width, map?.height, view?.companionIds,
    isDM() && panel === 'actors' ? view.actors.filter(entry=>entry.mapId===map?.id).map(entry=>[entry.id,entry.x,entry.y,entry.altitude,entry.companionOwnerId,entry.conditions?.includes('unconscious')]) : null,
    !isDM() ? view?.actors?.map(entry=>[entry.id,entry.name,entry.kind,entry.hp > 0]) : null,
    inMapEditor() ? view?.mapEditHistory?.[map?.id] : null,
    ['presets', 'groups'].includes(panel) ? presetPanel.snapshot() : null,
    panel === 'actors' ? [view?.outOfPlay, creatureEditor.snapshot()] : null,
    buildingCategory, buildingId, buildingRotation, storeyTargetId, objectDetail, Object.keys(catalog)]);
  if (detailSnapshot === key) return;
  detailSnapshot = key;
  queueMicrotask(renderRitualClock);

  // Preserve open drawers and drafts when the shared scene changes.
  const prior = new Map();
  const open = new Set();
  if (detail.dataset.role === (view?.role || 'guest')) {
    for (const form of detail.querySelectorAll('form')) {
      const formKey = form.dataset.form || form.id;
      if (!formKey) continue;
      if (form.dataset.mapId && form.dataset.mapId !== map?.id) continue;
      const fields = Array.from(form.elements);
      const entries = fields.flatMap((entry, index) => entry.name && entry.dataset.dirty === 'true' ? [{
        name: entry.name, value: entry.value, checked: entry.checked, type: entry.type,
        ordinal: fields.slice(0, index).filter(field => field.name === entry.name && field.type === entry.type).length,
      }] : []);
      const draftKey = formKey === 'sheet-vitals' ? `sheet-vitals:${form.dataset.actorId}` : formKey;
      if (entries.length && (!['update-actor', 'body-settings'].includes(formKey) || detail.dataset.actor === selectedId)
        && (!['object-settings', 'environmental-attack', 'rope-link', 'rotating-mechanism'].includes(formKey) || detail.dataset.object === selectedObjectId)
        && (formKey !== 'assign-companion' || detail.dataset.actor === selectedId)) prior.set(draftKey, entries);
      if (form.closest('details')?.open) open.add(formKey);
    }
  }
  const oldFocus = document.activeElement;
  const conditionsOpen = detail.dataset.actor === (selectedId || '') && $('.conditions-drawer', detail)?.open;
  const notesOpen = detail.dataset.actor === (selectedId || '') && $('.dm-notes-drawer', detail)?.open;
  const oldSpellListScroll = $('.spell-list', detail)?.scrollTop;
  const oldLibraryScroll = $('.prop-library-grid', detail)?.scrollTop;
  const placedOpen = $('.placed-props', detail)?.open;
  const focusedForm = oldFocus?.form?.dataset.form || oldFocus?.form?.id;
  const focusedName = oldFocus?.dataset.catalogTrigger || oldFocus?.name;
  const focusedSummary = oldFocus?.matches('summary') ? oldFocus.parentElement?.querySelector('form')?.dataset.form : undefined;
  const focusSelection = oldFocus?.selectionStart;
  detail.dataset.role = view?.role || 'guest';
  detail.dataset.actor = selectedId || '';
  detail.dataset.object = selectedObjectId || '';
  if (!view) detail.innerHTML = renderJoin();
  else if (isVisionPreview()) detail.innerHTML = `<div class="detail-content">${panelHeader('Player preview', 'eye')}<p class="empty">Viewing the scene as ${escape(currentActor()?.name ?? 'the selected character')}.</p>${action('Exit player preview', 'exit-player-preview', { variant: 'primary' })}</div>`;
  else if (isDM()) detail.innerHTML = renderDMDetail(map, actor, encounter);
  else if (view.spectator) detail.innerHTML = `<div class="detail-content">${panelHeader('Ghost spectator', 'eye')}
    <p>Watching through ${escape(actorBy(view.spectator.witnessId)?.name)}. Drag to orbit and scroll to zoom.</p>
    ${action('Player account', 'open-player-account')}</div>`;
  else if (view.characterOutOfPlay) {
    const name = view.characters.find(character => character.id === view.characterId)?.name;
    detail.innerHTML = `<div class="detail-content">${panelHeader('Character out of play', 'users')}
      <p class="empty">Ask the Dungeon Master to bring ${escape(name ?? 'your character')} back when you’re ready to rejoin.</p></div>`;
  } else if (!map) detail.innerHTML = `<div class="detail-content">${panelHeader('Waiting for the first map', 'map')}<p class="empty">The Dungeon Master is preparing the campaign.</p></div>`;
  else if (!actor) detail.innerHTML = renderCharacterCreation();
  else detail.innerHTML = `${tabBar([['sheet', 'Sheet'], ['actions', 'Actions'], ['inventory', 'Items'], ['spells', 'Spells'], ['objects', 'Nearby']], sheetTab, 'sheet-tab')}
    ${sheetTab === 'objects' ? renderNearbyObjects(map?.objects?.filter(object => visibleInRoom(object)), currentActor(), selectedObjectId, objectUI, map) : renderSheet(actor)}`;
  for (const form of detail.querySelectorAll('form')) {
    const formKey = form.dataset.form || form.id;
    if (open.has(formKey)) form.closest('details').open = true;
    const draftKey = formKey === 'sheet-vitals' ? `sheet-vitals:${form.dataset.actorId}` : formKey;
    const entries = prior.get(draftKey) || [];
    for (const entry of entries) {
      const candidates = [...form.elements].filter(candidate => candidate.name === entry.name && candidate.type === entry.type);
      const input = entry.type === 'checkbox' ? candidates.find(candidate => candidate.value === entry.value) : candidates[entry.ordinal];
      if (!input) continue;
      input.value = entry.value;
      if (input.type === 'checkbox') input.checked = entry.checked;
      input.dataset.dirty = 'true';
    }
    const input = focusedName && [...form.elements].find((candidate) => candidate.name === focusedName && (candidate.type !== 'checkbox' || candidate.value === oldFocus.value));
    if (focusedForm === formKey && input) {
      (input.closest('catalog-picker') ?? input).focus({ preventScroll: true });
      if (typeof focusSelection === 'number' && typeof input.setSelectionRange === 'function') input.setSelectionRange(focusSelection, focusSelection);
    } else if (focusedSummary === formKey) form.closest('details')?.querySelector('summary')?.focus({ preventScroll: true });
  }
  mountContextControls();
  const newConditions = $('.conditions-drawer', detail);
  if (newConditions && conditionsOpen) newConditions.open = true;
  const newNotes = $('.dm-notes-drawer', detail); if(newNotes&&notesOpen)newNotes.open=true;
  const library = $('.prop-library-grid', detail);
  if (library && oldLibraryScroll) library.scrollTop = oldLibraryScroll;
  const placed = $('.placed-props', detail);
  if (placed && placedOpen) placed.open = true;
  if (oldFocus?.id === 'object-search') {
    const search = $('#object-search');
    search?.focus({ preventScroll: true });
    if (search && typeof focusSelection === 'number') search.setSelectionRange?.(focusSelection, focusSelection);
  }
  const newSpellList = $('.spell-list', detail);
  if (newSpellList && oldSpellListScroll) newSpellList.scrollTop = oldSpellListScroll;
  if (oldFocus?.id === 'spell-search') {
    const search = $('#spell-search');
    search?.focus({ preventScroll: true });
    search?.setSelectionRange(focusSelection, focusSelection);
  }
}

function renderReactionPrompt(reaction) {
  const box = $('#reaction-prompt');
  box.hidden = !reaction;
  if (!reaction) return;
  const extraNames={'counterspell':'Counterspell','hellish-rebuke':'Hellish Rebuke','feather-fall':'Feather Fall'};
  const extra=extraNames[reaction.kind];
  const custom = reaction.kind === 'custom-spell';
  const heading = extra ? 'Cast '+extra+'?' : reaction.kind === 'shield' ? 'Cast Shield?' : reaction.kind === 'opportunity' ? 'Opportunity attack' : custom ? 'Cast a reaction spell?' : 'Reaction pending';
  let description;
  if (!reaction.canChoose) {
    description = reaction.responderName ? `Waiting for ${reaction.responderName} to choose.` : 'Waiting for a reaction to resolve.';
  } else if (reaction.kind === 'shield') {
    const trigger = reaction.spellId === 'magic-missile' ? 'Magic Missile is incoming.' : `An attack hits${reaction.checkTotal == null ? '' : ` with a roll of ${reaction.checkTotal}`}.`;
    description = `${trigger} Shield costs one spell slot and grants +5 AC until the start of the caster’s next turn.`;
  } else if (custom) {
    const target = reaction.targetName ?? 'A creature';
    description = reaction.trigger === 'damaged' ? `${target} just dealt damage to the caster.` : `${target} is casting a spell.`;
  } else if(extra) {
    const target=reaction.targetName??'A creature';
    description=reaction.kind==='counterspell'?target+' is casting a spell. Use a slot to try to interrupt it.':reaction.kind==='hellish-rebuke'?target+' just dealt damage to you. Retaliate with fire damage.':target+' is falling. Use a slot to prevent damage from this fall.';
  } else {
    description = `${reaction.targetName ?? 'A creature'} is about to leave reach. Make an attack with ${reaction.weaponName ?? 'a melee strike'} or let it move.`;
  }
  const responder = custom && reaction.canChoose ? actorBy(reaction.responderId) : undefined;
  const customChoices = reaction.options?.map(spell => {
    const slots = Object.entries(responder?.slots ?? {}).filter(([level, uses]) => uses > 0 && Number(level) >= spell.level);
    const pact = responder?.pactMagic;
    const choices = slots.map(([level, uses]) => option(level, `Level ${level} (${uses} left)`)).join('')
      + (pact?.current > 0 && pact.level >= spell.level ? option('pact', `Pact Magic · Level ${pact.level} (${pact.current} left)`) : '');
    return `<div class="button-row" data-reaction-cast>
      ${action(`Cast ${spell.name}`, 'custom-reaction-use', { value: spell.id, variant: 'primary', icon: 'wand' })}
      ${spell.level > 0 && choices ? `<select aria-label="${escape(`Spell slot for ${spell.name}`)}" data-reaction-slot>${option('', 'Default slot')}${choices}</select>` : ''}
    </div>`;
  }).join('');
  const markup = `<div class="reaction-copy" role="status"><h2>${heading}${reaction.canChoose && isDM() ? ` · ${escape(reaction.responderName)}` : ''}</h2><p>${escape(description)}</p></div>
    ${reaction.canChoose ? `<div class="button-row">
      ${custom ? `<div class="reaction-spell-choices">${customChoices}</div>`
        : action(extra ? 'Cast '+extra : reaction.kind === 'shield' ? 'Cast Shield' : 'Take attack', 'reaction-use',
          { value: reaction.id, variant: 'primary', icon: reaction.kind === 'shield' ? 'shield' : 'swords' })}
      ${action(isDM() ? 'Pass for creature' : 'Pass', 'reaction-pass', { value: reaction.id })}
    </div>` : ''}`;
  if (box.dataset.prompt !== markup) {
    box.dataset.prompt = markup;
    box.innerHTML = markup;
  }
}

function drunkEnd() {
  const until = currentActor()?.drunkUntil;
  return !inMapEditor() && Number.isFinite(until) ? viewReceivedAt + until - view.serverTime : 0;
}

function renderDrunkStatus(endsAt = drunkEnd()) {
  clearTimeout(drunkStatusTimer);
  const remaining = endsAt - performance.now();
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  const badge = $('#drunk-status');
  badge.hidden = !seconds;
  $('[data-drunk-countdown]', badge).textContent = seconds ? `· ${seconds}s` : '';
  $('#world').toggleAttribute('data-drunk', seconds > 0);
  showDrunkText(remaining > DRUNK_DURATION - DRUNK_TEXT_DURATION);
  if (seconds) {
    drunkStatusTimer = setTimeout(renderDrunkStatus, remaining - (seconds - 1) * 1000);
  }
}

const combatMovement = createCombatMovement({
  panel: $('#combat-movement-panel'),
  planButton: $('#plan-movement'),
  rangeButton: $('#movement-range-toggle'),
  rangeStatus: $('#movement-range-status'),
  request: (path, signal) => request(path, { signal }),
  move: payload => run('move', payload),
  redraw: () => renderMapControls(),
});

const selectedSpellPanel = createSelectedSpellTargeting($('#selected-spell-targeting'), {
  request: (query, signal) => request(`/api/spell-target-preview?${new URLSearchParams(query)}`, { signal }),
  cast: async (payload, { readyId, friends, key, spellName }) => {
    if (readyId || friends.length) {
      const label = readyId ? 'Release spell' : 'Cast spell';
      const warning = friends.length ? ` This can harm ${friends.join(', ')}.` : '';
      const trigger = readyId ? 'Confirm the declared trigger occurred and spend your reaction.' : 'Confirm the selected creatures.';
      if (!await confirmAction(`${label}: ${spellName}?`, label, trigger + warning)) return;
    }
    if (!selectedSpellPanel.current(key, payload.previewRevision)) {
      notice('The scene changed. Review the targets again.', true);
      return;
    }
    payload.confirmNonHostile = Boolean(friends.length);
    if (readyId) {
      if (await run('resolveReady', { ...payload, readyId, choice: 'use', confirmTrigger: true })) cancelPreparedSpell();
    } else {
      Object.assign(payload, { slotLevel: selectedSpellSlot || undefined, advantage: quickRollMode() });
      if (await run('cast', payload)) cancelPreparedSpell();
    }
  },
  cancel: cancelPreparedSpell, redraw: renderMapControls, escape,
});

function openReadySpellTargets(actor, ready, spell) {
  areaCasterId = null;
  preparedSpell = null;
  readySpellTargets = { actorId: actor.id, readyId: ready.id, spellId: spell.id };
  tool = 'select';
  render();
}

const spellAreaPanel = createAreaTargeting($('#area-targeting'), {
  request: (query, signal) => request(`/api/area-spell-preview?${new URLSearchParams(query)}`, { signal }),
  cast: async payload => {
    if (await run('cast', payload)) cancelPreparedSpell();
  },
  cancel: cancelPreparedSpell, redraw: renderMapControls, escape,
});
const emoteWheel = createEmoteWheel($('#emote-dialog'), $('#open-emotes'), run);

function cancelPreparedSpell() {
  readySpellTargets = undefined;
  areaCasterId = null;
  preparedSpell = null;
  preparedRitualId = undefined;
  selectedSpellSlot = '';
  render();
}

function syncMapCrop(map = viewedMap()) {
  const form = inMapEditor() && !isVisionPreview() && panel === 'maps' ? $('[data-form="resize-map"]', detail) : undefined;
  const proposal = mapResizeProposal(form, view?.maps ?? [], map);
  const key = proposal?.removed ? JSON.stringify(proposal) : undefined;
  if (pendingMapCrop !== key) pendingMapCrop = undefined;
  if (form) {
    const status = $('[data-crop-preview]', form);
    const prompt = $('[data-crop-confirm]', form);
    status.hidden = !key;
    prompt.hidden = !key || pendingMapCrop !== key;
    if (key) {
      const { removed, floors } = proposal;
      const message = `${removed} ${removed === 1 ? 'tile' : 'tiles'} to remove across ${floors.length} ${floors.length === 1 ? 'floor' : 'floors'}.`;
      if (status.textContent !== message) status.textContent = message;
    }
  }
  return key && proposal.floors.some(floor => floor.id === map.id)
    ? { width: proposal.width, height: proposal.height } : undefined;
}

function renderMapControls(combatAnimations = []) {
  const map = viewedMap();
  const actor = currentActor();
  const spectator = view?.spectator;
  const combat = viewedCombat();
  const active = actorBy(combat?.activeId);
  const ownTurn = Boolean(actor && combat?.activeId === actor.id && !combat.reaction);
  const sceneryDestinations = renderSceneryControls(actor, map, combat);
  const environmentCells = renderEnvironmentalPreview(map);
  const preview = isVisionPreview();
  const travelling = Boolean(map?.travel?.startedAt);
  const canPing = Boolean(isDM() && map && !preview && !travelling && !inMapEditor());
  mapPingDialog.clearUnless(canPing ? map.id : undefined);
  if (tool === 'ping' && !canPing) tool = 'select';
  const spell = targetingSpell();
  const areaCaster = actorBy(areaCasterId);
  const spellAreas = (view?.spellAreas ?? []).filter(area => area.mapId === map?.id);
  const areaTargeting = spellAreaPanel.update(isAreaSpell(spell) && areaCaster && map && areaCaster.mapId === map.id && !preview && !travelling && !inMapEditor()
    ? { spell, actor: areaCaster, map, revision: view.revision, slotLevel: selectedSpellSlot, ritualId: preparedRitualId, director: isDM(), spellAreas,
      actors: view.actors.filter(candidate => candidate.mapId === map.id &&
        (candidate.hp > 0 || (candidate.kind === 'player' && !candidate.deathSaves?.dead))) } : undefined);
  const readyActor = actorBy(readySpellTargets?.actorId);
  const held = combat?.readyActions?.[readyActor?.id];
  if (!held?.available || held.id !== readySpellTargets?.readyId || readyActor?.mapId !== map?.id) readySpellTargets = undefined;
  const selectingActor = readySpellTargets ? readyActor : actor;
  const selectingSpell = readySpellTargets ? spellForActor(readyActor, readySpellTargets.spellId) : spell;
  const selectedTargeting = selectedSpellPanel.update(hasSelectedTargets(selectingSpell) && selectingActor?.mapId === map?.id
    && !preview && !travelling && !inMapEditor() && tool === 'select'
    && !combat?.reaction && !view?.gameplayReview?.waiting && !(view?.gamePaused && !isDM())
    && (readySpellTargets || !combat || ownTurn)
    ? { spell: selectingSpell, actorId: selectingActor.id, mapId: map.id, revision: view.revision, readyId: readySpellTargets?.readyId, ritualId: readySpellTargets ? undefined : preparedRitualId }
    : undefined);
  const canPlan = Boolean(combat?.order.some(turn => turn.id === actor?.id) && actor.mapId === map?.id) && !preview && !travelling && !inMapEditor() && tool === 'select'
    && !preparedSpell && !readySpellTargets && !view?.gameplayReview?.waiting && !(view?.gamePaused && !isDM());
  const canJump = Boolean(actor?.hp > 0 && tool === 'select' && !inMapEditor() && !preview && !travelling
    && !preparedSpell && !readySpellTargets && !combatMovement.active && (!combat || ownTurn)
    && !actor.conditions?.includes('prone') && !isAirborne(actor) && !swimmingAt(map, actor));
  if (!canJump || jumpActorId !== actor?.id) jumpActorId = undefined;
  const jumpPanel = $('#jump-panel');
  jumpPanel.hidden = !jumpActorId;
  if (jumpActorId) {
    $('[data-jump-dm]', jumpPanel).hidden = !isDM();
    jumpPanel.querySelector('[name="column"]').max = map.width;
    jumpPanel.querySelector('[name="row"]').max = map.height;
  }
  combatMovement.update(canPlan ? {
    actorId: actor.id, mapId: map.id, canMove: ownTurn, turnId: ownTurn ? combat.turnId : null, revision: view.revision, width: map.width, height: map.height,
    origin: `${actor.x},${actor.y},${actor.altitude ?? ''}`,
  } : null);
  const help = $('#map-help');
  const areaNames = [...new Set([...spellAreas.map(area => area.name ?? lookupName('spells', area.spellId)),
    ...(map?.obscuredBy ? [lookupName('spells', map.obscuredBy)] : [])])];
  const areaStatus = $('#spell-area-status');
  const areaLabel = areaNames.length ? `${areaNames.join(' and ')}${spellAreas.length && spellAreas.every(area => area.difficult !== false) && !map?.obscuredBy ? ' · Difficult terrain' : ''}` : '';
  if (areaStatus.textContent !== areaLabel) areaStatus.textContent = areaLabel;
  areaStatus.hidden = !areaNames.length;
  if (jumpActorId) help.textContent = 'Choose a landing tile · Esc cancels';
  else if (!view || !map) help.textContent = '';
  else if (view.characterOutOfPlay) help.textContent = '';
  else if (spectator) help.textContent = 'Ghost spectator · Drag to orbit · Scroll to zoom';
  else if (view.characterDead) help.textContent = 'Dead · Ask the DM about revival or spectator access';
  else if (preview) help.textContent = 'Player vision preview · Drag to orbit';
  else if (travelling) help.textContent = 'Travelling · Pause to explore this part of the route';
  else if (tool === 'group-relocate') help.textContent = 'Click the formation anchor’s destination · Esc cancels';
  else if (tool === 'ping') help.textContent = 'Click a tile to ping · Esc cancels';
  else if (combatMovement.active) help.textContent = 'Pin tiles in order · Esc cancels';
  else if (selectedTargeting) help.textContent = 'Select creatures · Esc cancels';
  else if (areaTargeting) help.textContent = 'Click the map to preview the spell · Esc cancels';
  else if (preparedSpell) help.textContent = spell?.target === 'self' ? 'Confirm your spell in the character panel. Esc cancels.' : 'Click a creature to cast the selected spell. Esc cancels.';
  else if (isDM() && presetPanel.ownsTool(tool)) help.textContent = presetPanel.help(tool);
  else if (isDM() && tool !== 'select') help.textContent = ({
    paint: `Paint ${title(tileType)} · ${brushSize} × ${brushSize} · Click or drag`,
    roof: `Roof · ${title(roofBrush)} · ${brushSize} × ${brushSize} · Click or drag`, spawn: 'Click a tile to set the party spawn.',
    place: 'Click a tile to place an actor.', relocate: 'Click a tile to move the selected actor.',
    prop: `${propMoveId ? 'Move' : propCopyId ? 'Duplicate' : 'Place'} ${propType(propBrush)?.name ?? 'object'} · R to rotate`,
    building: `Place ${buildingType(buildingId)?.name ?? 'building'} · R to rotate`,
    'storey-stairs': 'Click a shared floor tile to place linked stairs.',
    'erase-prop': 'Click an object to remove it.',
    elevation: `Elevation · ${elevation * 5} ft · Click or drag`,
    'elevation-link': mapAnchor ? 'Choose the adjacent tile to connect.' : 'Choose the first tile of the connection.',
    room: mapAnchor ? 'Choose the opposite corner of the room.' : 'Choose the first corner of the room.',
    cavern: mapAnchor ? 'Choose the opposite corner of the cavern.' : 'Choose the first corner of the cavern.',
    corridor: mapAnchor ? 'Choose the end of the corridor.' : 'Choose the start of the corridor.',
  })[tool] ?? '';
  else if (isDM() && (!actor || playerCamera !== 'follow' || inMapEditor())) help.innerHTML = 'Drag to orbit · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to pan · Scroll to zoom';
  else if (actor) help.innerHTML = playerCamera === 'follow' ? '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or click to move · Drag to orbit' : 'Click to move · Right drag to pan';
  else help.textContent = 'Create a character to move through the map.';

  const hud = $('#active-actor');
  if (spectator) hud.innerHTML = `${icon('eye')}<span>Watching ${escape(actorBy(spectator.witnessId)?.name)}</span>`;
  else if (view?.characterDead) hud.innerHTML = `${icon('shield')}<span>Dead</span>`;
  else if (preview) hud.innerHTML = `${icon('eye')}<span>Viewing as <strong>${escape(actor?.name)}</strong></span>`;
  else if (view?.characterOutOfPlay) hud.innerHTML = `${icon('users')}<span>Out of play</span>`;
  else if (travelling) hud.innerHTML = `${icon('compass')}<span>Travelling</span>`;
  else if (combat?.reaction) hud.innerHTML = `${icon('shield')}<span><strong>Reaction pending</strong></span>`;
  else if (combat && ownTurn) hud.innerHTML = `${actorIcon(actor)}<span><strong>Your turn</strong> · ${escape(combat.movement ?? 0)} ft · ${combat.action ? 'Action ready' : combat.attacksRemaining > 0 ? `${combat.attacksRemaining} attacks left` : 'Action used'}</span>`;
  else if (combat && active) hud.innerHTML = `${actorIcon(active)}<span><strong>${escape(active.name)}</strong> · Turn ${escape(combat.round === undefined ? 'in progress' : `in round ${combat.round}`)}</span>`;
  else if (combat) hud.innerHTML = `${icon('swords')}<span><strong>Encounter</strong> · Waiting for your turn</span>`;
  else if (actor) hud.innerHTML = `${actorIcon(actor)}<span><strong>${escape(actor.name)}</strong> · ${isDM() ? 'Controlling creature' : 'Free roam'}</span>`;
  else hud.innerHTML = `${icon('compass')}<span>${isDM() ? 'Dungeon Master' : 'Campaign table'}</span>`;
  if (actor && !preview && !travelling && swimmingAt(map, actor)) {
    hud.insertAdjacentHTML('beforeend', '<span class="stealth-status">Swimming</span>');
  }
  if (!isDM() && actor?.heroicInspiration && !preview) hud.insertAdjacentHTML('beforeend','<span class="inspiration-status" title="Heroic Inspiration available">★ Inspiration</span>');
  if (actor?.stealth && !preview && !travelling) {
    hud.insertAdjacentHTML('beforeend', `<span class="stealth-status">Hiding · DC ${escape(actor.stealth.dc)}</span>`);
  }

  const buttons = [];
  if (canJump) buttons.push(action('Jump', 'plan-jump', { active: Boolean(jumpActorId), icon: 'arrow' }));
  const dmControls = $('#dm-map-controls');
  dmControls.hidden = !canPing;
  if (canPing) {
    const selected = selectedActor();
    const creature = selected?.kind !== 'player' && selected?.mapId === map.id ? selected : actor;
    const pingButton = action(tool === 'ping' ? cancelPingLabel : 'Ping map', 'ping-map', { icon: 'compass' });
    const pinnedControls = pinnedMapControl(creatureControlButton(creature), stopControllingCreatureLabel, 'eye')
      + pinnedMapControl(pingButton, cancelPingLabel, 'compass');
    if (pinnedControls !== dmControlsSnapshot) {
      dmControlsSnapshot = pinnedControls;
      dmControls.innerHTML = pinnedControls;
    }
    if (actor && actor.id !== creature?.id) buttons.push(creatureControlButton(actor));
    if (tool === 'ping') buttons.push(action('Enter coordinates', 'ping-coordinates'));
  }
  if (ownTurn && actor.hp > 0) for (const combatAction of ['dash', 'disengage', 'dodge']) buttons.push(action(title(combatAction), 'combat-action', { value: combatAction, disabled: !combat.action }));
  if (actor?.hp > 0 && actor.mapId === map?.id && !inMapEditor()) {
    const disabled = Boolean(combat && (!ownTurn || !combat.action || combat.reaction));
    buttons.push(actor.stealth ? action('Reveal yourself', 'reveal-stealth', { value: actor.id, icon: 'eye' })
      : action('Hide', 'hide', { icon: 'eye', disabled }));
    buttons.push(action('Search', 'object-survey', { icon: 'eye', disabled }));
  }
  if (actor?.conditions?.includes('prone') && (!combat || ownTurn) && actor.hp > 0) buttons.push(action('Stand', 'stand'));
  if (ownTurn && actor.hp === 0 && !actor.deathSaves?.dead && !actor.deathSaves?.stable) buttons.push(action('Death save', 'death-save', { icon: 'die' }));
  if (isDM() && actor?.attacks?.length > 1) buttons.push(`<select id="attack-choice" aria-label="Attack">${actor.attacks.map((attack) => option(attack.id, attack.name, selectedAttack || actor.attacks[0].id)).join('')}</select>`);
  if ((isDM() || companionPilotId) && actor?.kind !== 'player' && flightSpeed(actor) && !inMapEditor()) {
    const blocked = actor.hp <= 0 || Boolean(combat && (!ownTurn || combat.flightMovement < 5));
    buttons.push(`<div class="flight-controls" role="group" aria-label="Flight controls">
      <span>${isAirborne(actor) ? `${flightHeight(map, actor)} ft up` : 'Grounded'}</span>
      ${action('Ascend 5 ft', 'fly', { value: '1', disabled: blocked || actor.altitude >= MAX_FLIGHT_LEVEL || actor.conditions?.includes('prone') })}
      ${action('Descend 5 ft', 'fly', { value: '-1', disabled: blocked || !isAirborne(actor) })}
    </div>`);
  }
  if (actor?.hp > 0 && actor.mapId === map?.id && !inMapEditor() && carryWeaponId(actor)) {
    buttons.push(action(actor.weaponSheathed ? 'Draw weapon' : 'Sheathe weapon', 'weapon-carry', {
      icon: 'swords', value: actor.weaponSheathed ? 'draw' : 'sheathe',
    }));
  }
  if (actor?.seatedAt) buttons.push(action(actor.lyingDown ? 'Get up' : 'Stand up', 'object-stand', { icon: 'arrow' }));
  if (actor && !preview && !inMapEditor() && !combat) { if (tavernPanel.canOffer()) buttons.push(action('Offer a contest','offer-contest')); }
  if (actor && !preview && !inMapEditor()) buttons.push(action('Actions','open-actions'));
  if (actor) buttons.push(action('Nearby', 'show-nearby', { icon: 'compass' }));
  if (actor?.spellIds?.length) buttons.push(action('Spells', 'open-spells', { icon: 'wand' }));
  if (combat && !combat.reaction && (ownTurn || isDM())) buttons.push(action('End turn', 'end-turn', { value: combat.activeId, icon: 'arrow', variant: 'primary' }));
  if (companionPilotId && !isDM()) buttons.push(action('Return to character', 'control-companion', { value: '' }));
  const walkingControl = actor?.kind === 'player' && map?.travel && !isDM() ? travelWalkButton(actor, escape) : '';
  if (walkingControl && !combat) buttons.push(walkingControl);
  const markup = preview ? action('Exit preview', 'exit-player-preview') : spectator ? '' : travelling
    ? (isDM() ? action('Pause journey', 'travel-toggle', { value: 'pause', variant: 'primary' }) : walkingControl)
    : buttons.join('');
  if (markup !== actionsSnapshot) {
    actionsSnapshot = markup;
    $('#action-buttons').innerHTML = markup;
  }

  coverPreview.update(actor?.hp > 0 && actor.mapId === map?.id && !selectedTargeting && !preview && !travelling && !inMapEditor()
    && (!preparedSpell || spell?.target !== 'self' && (spell?.type === 'attack' || (spell?.type === 'save' && spell.save === 'dex'))) ? {
      actorId: actor.id, spellId: preparedSpell, revision: view.revision,
      attackId: actor.attacks?.some(attack => attack.id === selectedAttack) ? selectedAttack : undefined,
      targets: view.actors.filter(target => target.id !== actor.id && target.mapId === map.id
        && (target.hp > 0 || (target.kind === 'player' && !target.deathSaves?.dead)))
        .map(({ id, name }) => ({ id, name })),
    } : undefined);
  renderObjectFocus(preview || travelling || inMapEditor() || combatMovement.active || selectedTargeting ? null : actor);
  renderReactionPrompt(preview ? null : combat?.reaction);
  weatherLayer?.update(map?.weather);
  $('#roof-switch').hidden = !isDM() || preview || travelling;
  $('#roof-switch').setAttribute('aria-pressed', String(dmRoofs));
  const editing = inMapEditor();
  const director = isDM() && !preview;
  emoteWheel.update(!preview && !editing && !travelling && !preparedSpell && actor?.mapId === map?.id ? actor : undefined);
  const canPreviewMovement = Boolean(combat && actor && !editing && !travelling && !preview && (!director || tool === 'select'));
  const previewToggle = $('#movement-preview-toggle');
  previewToggle.hidden = !canPreviewMovement;
  previewToggle.setAttribute('aria-pressed', String(showMovementPreview));
  const drunkEndsAt = drunkEnd();
  renderDrunkStatus(drunkEndsAt);
  const coordinates = $('#map-coordinates-toggle');
  const canShowCoordinates = director && Boolean(map) && !travelling;
  coordinates.hidden = !canShowCoordinates;
  const showCoordinates = canShowCoordinates && dmCoordinates;
  coordinates.setAttribute('aria-pressed', String(showCoordinates));
  const canSeeInside = director && !dmRoofs && (editing || !actor || playerCamera !== 'follow' || tool !== 'select');
  const preset = tool === 'building' ? buildingFootprint(buildingId, buildingRotation)
    : ['presets', 'groups'].includes(panel) ? presetPanel.editor(tool) : null;
  const cropBounds = syncMapCrop(map);
  world?.update({
    map, showPartySpawn: director && editing && !travelling, showCoordinates, showInteriors: canSeeInside, director, spectator: Boolean(spectator), criticalEffects: soundPanel.criticalEffects(), tableVisualEffects: soundPanel.tableVisualEffects(),
    drunkEndsAt, hideRoofs: director ? !dmRoofs : view?.playerRoofs === false,
    serverClockOffset: view ? view.serverTime - viewReceivedAt : 0,
    actors: (view?.actors || []).filter((entry) => entry.mapId === map?.id).map(heldHealth),
    controlledId: editing || tool === 'group-relocate' ? undefined : spectator?.witnessId ?? actor?.id,
    selectedId,
    mode: spectator ? 'follow' : actor && !editing ? playerCamera : 'overhead',
    combat, selectedObjectId, environmentCells, sceneryDestinations, sceneryTargeting: Boolean(sceneryMove), areaTargeting, selectedTargeting, spellAreas, allowSelfTarget: Boolean(selectedTargeting || preparedSpell && !areaTargeting),
    groupRelocation: groupRelocation.overlay(),
    partyMembers: view?.partyMembers,
    movementPreview: !jumpActorId && canPreviewMovement && (showMovementPreview || combatMovement.active) && !preparedSpell && !readySpellTargets
      ? { mapId: map.id, actorId: actor.id, revision: view.revision, plan: combatMovement.active,
        waypoints: combatMovement.active ? combatMovement.waypoints : undefined } : null,
    movementPlan: combatMovement.active ? combatMovement.plan : null,
    movementRange: combatMovement.range,
    planningMovement: combatMovement.active || Boolean(jumpActorId),
    editor: director && !travelling ? { tool: triggerEditor.picking ? 'select' : tool, brushSize, objectType: propBrush, rotation: propRotation, movingId: propMoveId,
      anchor: mapAnchor, floor: dungeonFloor, corridorWidth, preset, cropBounds, elevationLink,
      creatureSize: tool === 'place' ? creatureEditor.snapshot()?.statBlock.size : selectedActor()?.size,
      movingActorId: tool === 'relocate' ? selectedId : undefined } : null,
    combatAnimations: combatAnimations.filter(({ mapId }) => mapId === map?.id),
    mapPings: view?.mapPings,
    tavernGames: editing || view?.gamePaused ? [] : view?.tavernGames,
    serverTime: view?.serverTime,
  });
}


function setCreatureControl(id, automatic = false) {
  pilotId = id;
  automaticPilot = automatic;
  if (id) selectedId = id;
  playerCamera = id ? 'follow' : 'overhead';
  selectedAttack = '';
  tool = 'select';
  jumpActorId = undefined;
  preparedSpell = null;
  preparedRitualId = undefined;
  readySpellTargets = undefined;
  areaCasterId = null;
  selectedSpellSlot = '';
}

function followEncounterTurn() {
  if (!isDM() || inMapEditor() || isVisionPreview() || view.gamePaused) return;
  const map = viewedMap();
  const combat = viewedCombat();
  const turn = combat && JSON.stringify([map?.id, combat.turnId ?? combat.round, combat.activeId]);
  if (turn === lastPilotTurn) return;
  lastPilotTurn = turn;
  const active = actorBy(combat?.activeId);
  if (active?.hp > 0 && active.mapId === map?.id && active.kind !== 'player' && !active.companionOwnerId) {
    if (pilotId !== active.id) setCreatureControl(active.id, true);
  } else if (automaticPilot) {
    if (pilotId) setCreatureControl(null);
    else automaticPilot = false;
  }
}

function render(combatAnimations = []) {
  followEncounterTurn();
  overworldPanel.update(view);
  if (preparedRitualId && (!preparedSpell || (actorBy(areaCasterId) ?? currentActor())?.spellRitual?.id !== preparedRitualId)) {
    preparedRitualId = undefined;
    preparedSpell = null;
    areaCasterId = null;
  }
  const combat = viewedCombat();
  const map = viewedMap();
  const preview = isVisionPreview();
  const editing = inMapEditor();
  const travelling = Boolean(map?.travel?.startedAt);
  const groupScene = Boolean(isDM() && !preview && !editing && panel === 'actors' && !selectedActor() && map);
  const groupUnavailable = combat || map?.travel ? 'Group relocation is available on static maps outside combat.'
    : view?.gameplayReview?.waiting ? 'Resolve the pending roll before relocating creatures.' : '';
  if (tool === 'group-relocate' && (!groupScene || groupUnavailable)) tool = 'select';
  groupRelocation.update(groupScene ? {
    map, actors: view.actors.filter(actor => actor.mapId === map.id), active: tool === 'group-relocate',
    unavailable: groupUnavailable, revision: view.revision,
  } : null);
  const preparing = Boolean(isDM() && !combat && map?.id !== view.mapId && !view.actors.some(actor => actor.kind === 'player' && actor.mapId === map?.id));
  const campaignName = view?.campaignName || 'TABLETOP ADVENTURE';
  $('#campaign-name').textContent = campaignName;
  $('#scene-title').textContent = map?.name || (view ? 'No active map' : 'Campaign map');
  $('#empty-scene').hidden = !view || Boolean(map);
  $('#world').hidden = Boolean(view && !map);
  $('#map-label').closest('.map-top').hidden = Boolean(view && !map);
  $('#mode-tag').hidden = Boolean(view && !map);
  $('#map-label').textContent = map?.storey ? `${map.name} · ${storeyLabel(map.storey.level)}` : map?.name || 'CAMPAIGN MAP';
  $('.application').dataset.workspace = editing ? 'map-editor' : 'table';
  $('.detail-rail').setAttribute('aria-label', editing ? 'Map editing tools' : 'Table controls');
  $('#map-editor-switch').hidden = !isDM() || preview || Boolean(view?.setupPending);
  $('#map-editor-switch').innerHTML = `${icon(editing ? 'arrow' : 'map')}<span>${editing ? 'Back to table' : 'Map editor'}</span>`;
  $('#mode-tag').classList.toggle('combat', Boolean(combat) && !preparing);
  $('#mode-tag').innerHTML = `${icon(preview ? 'eye' : editing || preparing ? 'map' : combat ? 'swords' : 'compass')}<span>${preview ? 'Player preview' : editing ? 'Map editor'
    : travelling ? 'Travelling' : preparing ? 'DM preparation' : view?.gameplayReview?.waiting ? 'Dice decision pending' : combat?.reaction ? 'Reaction pending' : combat ? 'Turn based' : 'Free roam'}</span>`;
  $('#game-pause').hidden = true;
  $('#game-pause').textContent = view?.gamePaused ? 'Resume game' : 'Pause game';
  $('#game-paused-banner').hidden = !view?.gamePaused;
  turnNotification.update(view,notice);
  for (const prep of [preparationPanel,damagePanel,legendaryPanel,npcPreparation,objectPreparation,legendaryConfiguration]) prep.update(view,map);
  tavernPanel.update(view,map,currentActor(),combat);
  $('#mode-switch').hidden = !isDM() || !map || preview || travelling || editing;
  $('#mode-switch').disabled = Boolean(combat?.reaction);
  $('#mode-switch').innerHTML = `${icon(combat ? 'compass' : 'swords')}<span>${combat ? 'End encounter' : 'Start encounter'}</span>`;
  $('#session-label').textContent = view ? (isDM() ? 'Dungeon Master' : view.name || 'Adventurer') : 'Join table';
  $('#session-control').title = view?.role === 'player' ? 'Player account and characters' : 'Table session';
  if (dialog.open && view) renderSession();
  $('#open-journal').hidden = !view;
  $('#open-accounts').hidden = !isDM() || preview;
  const pendingAccounts = isDM() && !preview ? view.pendingAccountRequests ?? 0 : 0;
  const accountBadge = $('#pending-account-count');
  accountBadge.hidden = !pendingAccounts;
  accountBadge.textContent = pendingAccounts ? String(pendingAccounts) : '';
  $('#open-accounts').setAttribute('aria-label', pendingAccounts ? 'Accounts, '+pendingAccounts+' pending requests' : 'Accounts');
  $('#open-campaign-settings').hidden = !isDM() || preview;
  if ((!isDM() || preview) && $('#campaign-settings-dialog').open) $('#campaign-settings-dialog').close();
  triggerEditor.update();
  const follow = view?.role === 'player' && actorBy(view.characterId)?.partyFollow;
  const followBadge = $('#party-follow-status');
  followBadge.hidden = !follow;
  if (follow) {
    const leader = actorBy(follow.leaderId)?.name;
    const status = !leader || travelling || view.gamePaused ? 'Waiting to follow'
      : follow.status === 'blocked' ? 'Follow path blocked' : follow.status === 'waiting' ? 'Waiting to follow' : 'Following ' + leader;
    const badgeLabel = followBadge.querySelector('span');
    if (badgeLabel.textContent !== status) badgeLabel.textContent = status;
  }
  journalPanel.update(view, map);
  const playerConditions = view?.role === 'player' ? actorBy(view.characterId)?.conditions ?? [] : [];
  const activeConditions = view?.role === 'player' ? playerConditions : currentActor()?.conditions ?? [];
  const conditionStatus = $('#condition-status');
  const conditionText = activeConditions.length ? `Conditions · ${activeConditions.map(title).join(', ')}` : '';
  if (conditionStatus.textContent !== conditionText) conditionStatus.textContent = conditionText;
  $('#world').toggleAttribute('data-blinded', playerConditions.includes('blinded'));
  soundPanel.update(view, map, { deafened: playerConditions.includes('deafened') });
  if ($('#reading-dialog').open) updateReadingActions();
  $('#chat-form').hidden = !view || preview;
  $('#chronicle').hidden = !view;
  $('#dice-panel').hidden = !view || preview || Boolean(view.spectator);
  rollRequestPanel.update(view);
  secretRollPanel.update(view);
  inspirationPanel.update(view);
  gameplayReviewPanel.update(view);
  encounterCalculator.update(view, map);
  dmScreen.update(view, map);
  classFeaturePanel.update(view, map, displayActor());
  grapplePanel.update(view, map, displayActor(), combat);
  readyPanel.update(view, map, displayActor(), combat);
  $('#player-roll-controls').hidden = view?.role !== 'player';
  if ($('#player-roll-controls').hidden) $('#player-roll-mode').checked = false;
  $('#camera-tools').hidden = Boolean(view && !map);
  $('#camera-switch').hidden = !currentActor() || editing || Boolean(view?.spectator);
  renderRoster();
  renderFollowCompanions(map, combat);
  renderDetail();
  mountContextControls();
  renderMapControls(combatAnimations);
  renderChronicle();
}

function renderObjectFocus(actor) {
  const element = $('#object-focus');
  const object = selectedObject();
  element.hidden = !object || !actor || Boolean(isDM() && !pilotId) || tool !== 'select' || Boolean(preparedSpell || sceneryMove || selectedBodyId);
  if (element.hidden) return;
  const map = viewedMap();
  const combat = viewedCombat();
  const key = JSON.stringify([object, combat?.activeId, combat?.action, combat?.attacksRemaining, combat?.reaction?.id, propDistance(actor, object, map), actor.hp, actor.seatedAt, actor.lyingDown, actor.light, actor.inventory?.includes('oil')]);
  if (objectSnapshot === key) return;
  objectSnapshot = key;
  element.innerHTML = renderPropFocus(object, actor, { ...objectUI, director: isDM() }, map, combat);
}

let autosaveQueue = Promise.resolve();
const automaticForms = new Set(['scene-weather','scene-vision','party-roofs','assign-companion','update-actor','rename-map','campaign-name','set-travel-pace','object-settings']);
function autosaveField(event) {
  const input=event.target, form=input.form, key=form?.dataset.form, name=input.name;
  if(!view || !isDM() || isVisionPreview() || !name || !automaticForms.has(key))return;
  if(!input.checkValidity() || (input.type==='number'&&input.value==='')) {input.reportValidity();notice('Enter a valid value before saving.',true);return;}
  const value=input.type==='checkbox'?input.checked:input.type==='number'?Number(input.value):input.value;
  const mapId=form.dataset.mapId||viewedMap()?.id, actorId=form.dataset.actorId||selectedId, objectId=selectedObjectId, sessionToken=token;
  const contextMatches=()=>token===sessionToken && isDM()&&!isVisionPreview()
    && (key==='campaign-name'||key==='party-roofs'||viewedMap()?.id===mapId)
    && (!['update-actor','assign-companion','body-settings'].includes(key)||selectedId===actorId)
    && (key!=='object-settings'||selectedObjectId===objectId);
  let type, build;
  if(key==='campaign-name'&&name==='name'){type='setCampaignName';build=()=>({name:value});}
  if(key==='rename-map'&&name==='name'){type='renameMap';build=()=>({mapId,name:value});}
  if(key==='scene-weather'&&['weather','intensity'].includes(name)){type='setSceneWeather';build=()=>({mapId,[name]:value});}
  if(key==='scene-vision'&&['enabled','remember','ambient'].includes(name)){type='setSceneVision';build=()=>({mapId,[name]:value});}
  if(key==='party-roofs'&&name==='visible'){type='setPlayerRoofs';build=()=>({visible:value});}
  if(key==='assign-companion'&&name==='ownerId'){type='assignCompanion';build=()=>({actorId,ownerId:value});}
  if(key==='set-travel-pace'&&name==='pace'){type='setTravelPace';build=()=>({mapId,pace:value});}
  if(key==='update-actor'&&['name','hp','maxHp','ac','size','notes','coverOverride','hidden','conditions'].includes(name)){
    type='updateActor';
    const condition=input.value;
    build=()=>({actorId,...(name==='conditions'?{conditions:[...new Set([...(actorBy(actorId)?.conditions??[]).filter(c=>c!==condition),...(value?[condition]:[])])]}:{[name]:value})});
  }
  if(key==='object-settings'&&['name','text','dc','coins','linkId','targetMapId','travelScope','hidden','discoverable','open','locked','lit','armed','spent'].includes(name)){
    type='updateObject';build=()=>({mapId,objectId,[name]:value});
  }
  if(!type)return;
  const locate=()=>contextMatches()?(key==='campaign-name'?$('#campaign-settings-dialog form[data-form="campaign-name"]'):detail.querySelector('form[data-form="'+key+'"]')):null;
  const status=(message,retry)=>{
    const feedbackNode=locate()?.querySelector('[data-form-feedback]');
    if(!feedbackNode)return;
    feedbackNode.textContent=message;
    if(retry){const button=document.createElement('button');button.type='button';button.className='button ghost compact';button.textContent='Retry';button.addEventListener('click',retry,{once:true});feedbackNode.append(' ',button);}
  };
  const send=()=>{autosaveQueue=autosaveQueue.catch(()=>{}).then(async()=>{
    if(token!==sessionToken||!isDM()||isVisionPreview())return;
    status('');
    const ok=await run(type,build());
    if(!contextMatches())return;
    if(ok){
      const current=locate();
      for(const candidate of current?.elements??[]){
        if(candidate.name!==name || (name==='conditions'&&candidate.value!==input.value))continue;
        const actual=candidate.type==='checkbox'?candidate.checked:candidate.type==='number'?Number(candidate.value):candidate.value;
        if(actual===value)delete candidate.dataset.dirty;
      }
    }else status('Not saved. Check the value and try again.',send);
  });};
  send();
}
document.addEventListener('change',autosaveField);
function autosaveSheetVital(input) {
  const { form, name, value, valueAsNumber } = input;
  const actorId = form.dataset.actorId;
  const sessionToken = token;
  const canEdit = () => token === sessionToken && !isVisionPreview() && actorBy(actorId)?.kind === 'player'
    && (isDM() || view?.characterId === actorId);
  if (!canEdit()) return;
  const feedbackNode = $('[data-form-feedback]', form);
  feedbackNode.textContent = input.validationMessage;
  if (!input.validity.valid) return;

  autosaveQueue = autosaveQueue.catch(() => {}).then(async () => {
    if (!canEdit()) return;
    const currentForm = detail.querySelector('form[data-form="sheet-vitals"]');
    const activeForm = currentForm?.dataset.actorId === actorId ? currentForm : undefined;
    const saved = (actorBy(actorId)[name] ?? 0) === valueAsNumber
      || await run('editCharacter', { actorId, sheet: { [name]: valueAsNumber } }, activeForm);
    if (!saved || token !== sessionToken) return;

    const latest = detail.querySelector('form[data-form="sheet-vitals"]');
    if (latest?.dataset.actorId === actorId) {
      const edited = latest.elements.namedItem(name);
      if (edited.value === value) delete edited.dataset.dirty;
    }
  });
}

function setDirty(event) {
  if (event.target.form && event.target.name) event.target.dataset.dirty = 'true';
}

function setJoinRole(role) {
  roleChoice = role;
  for (const button of document.querySelectorAll('[data-action="join-role"]')) {
    const chosen = button.dataset.value === role;
    button.classList.toggle('active', chosen);
    button.setAttribute('aria-pressed', String(chosen));
  }
  const dm = role === 'dm';
  for (const field of document.querySelectorAll('[data-join-name]')) {
    field.hidden = dm;
    const input = $('input', field);
    input.disabled = dm;
    input.required = !dm;
  }
  for (const label of document.querySelectorAll('[data-join-code-label]')) label.textContent = dm ? 'DM code' : 'Player invite code';
  for (const hint of document.querySelectorAll('[data-join-hint]')) {
    hint.textContent = dm ? 'Enter the configured DM code.' : 'Use the same player name to return to your characters.';
  }
}

function renderAccountCharacters() {
  const current = view.characterOutOfPlay ? '<span class="account-away">Out of play</span>' : '<span class="account-playing">Playing</span>';
  const entries = (view.characters ?? []).map(character => {
    const control = character.id === view.characterId ? current
      : `<button type="button" class="button ghost compact" data-action="select-character" data-value="${escape(character.id)}"
          aria-label="Play ${escape(character.name)}"${view.characterOutOfPlay ? ' disabled' : ''}>Play</button>`;
    return `<li>${actorIcon(character)}
      <div><strong>${escape(character.name)}</strong><small>Level ${escape(character.level)} · ${escape(lookupName('classes', character.classId))}</small></div>
      <div class="account-character-actions">${control}
        <button type="button" class="button ghost compact" data-action="delete-character"
          data-value="${escape(character.id)}" aria-label="Delete ${escape(character.name)}">Delete</button>
      </div></li>`;
  }).join('');
  return `<section class="account-characters" aria-labelledby="account-characters-title">
    <h3 id="account-characters-title">Your characters</h3>
    ${entries ? `<ul class="account-roster">${entries}</ul>` : '<p>Create a character to join the table.</p>'}
    ${action('Create character', 'open-character', { icon: 'plus', disabled: !view.mapId || !list('classes').length })}
    ${feedback()}
  </section>`;
}

function renderSession() {
  const key = view && JSON.stringify([view.role, view.name, view.characterId, view.characterOutOfPlay, view.characters, list('classes').length]);
  if (key && accountSnapshot === key) return;
  accountSnapshot = key;
  const body = $('#session-dialog-body');
  $('#dialog-title').textContent = !view ? 'Join the table' : isDM() ? 'Table session' : 'Player account';
  body.innerHTML = view ? `<div class="session-detail">
    <p>Signed in as <strong>${escape(view.name)}</strong></p>
    ${isDM() ? '' : renderAccountCharacters()}
    ${field('Campaign address', `<input id="invite-url" readonly value="${escape(location.origin + location.pathname)}">`)}
    <div class="button-row">${action('Copy address', 'copy-invite')}${action('Sign out', 'leave', { variant: 'danger' })}</div>
    <p class="form-feedback" id="copy-feedback" role="status"></p>
  </div>` : renderJoin();
}

function openSession() {
  renderSession();
  if (!dialog.open) dialog.showModal();
}

function leave() {
  stream?.close();
  stream = null;
  diceTray.reset();
  pendingAttacks.clear();
  pendingChronicleFollowUps.clear();
  cancelConfirmation();
  world?.clearCombatAnimations();
  unreadChat = 0;
  $('#chronicle').open = true;
  if ($('#reading-dialog').open) $('#reading-dialog').close();
  readingId = undefined;
  journalPanel.close();
  soundPanel.close();
  creatureEditor.reset();
  if (workbenchDialog.open) workbenchDialog.close();
  selectedObjectId = null;
  propMoveId = null;
  propCopyId = null;
  dmRoofs = false;
  saveToken('');
  view = null;
  accountSnapshot = undefined;
  activeMapId = null;
  editorMapId = null;
  lastRevision = -1;
  selectedId = null;
  pilotId = null;
  automaticPilot = false;
  lastPilotTurn = undefined;
  roleChoice = 'player';
  panel = 'scene';
  mapEditing = false;
  storeyTargetId = '';
  sheetTab = 'sheet';
  tool = 'select';
  mapAnchor = null;
  presetPanel.reset();
  encounterCalculator.reset();
  dmScreen.reset();
  classFeaturePanel.update(null);
  grapplePanel.update(null);
  readyPanel.update(null);
  for (const prep of [preparationPanel,damagePanel,legendaryPanel,npcPreparation,objectPreparation,legendaryConfiguration]) prep.reset();
  $('#quick-roll-mode').value = 'normal';
  turnNotification.reset();
  tavernPanel.update(null);
  playerCamera = 'follow';
  preparedSpell = null;
  readySpellTargets = undefined;
  spellQuery = '';
  dialog.close();
  connection('Ready to join');
  render();
}

async function join(form, fields) {
  if (joining) return;
  joining = true;
  const submit = $('button[type="submit"]', form);
  const message = $('[data-form-feedback]', form);
  submit.disabled = true;
  message.textContent = '';
  try {
    const credentials = { role: roleChoice, code: fields.get('code'), ...(roleChoice === 'player' ? { name: fields.get('name') } : {}) };
    const send = extra => request('/api/join', { method: 'POST', body: JSON.stringify({ ...credentials, ...extra }) });
    let result = await send({});
    if (result.status === 'account-required') {
      if (!await confirmAction('Create a new account?', 'Request account', 'This account does not exist. Send a request to the Dungeon Master? You can sign in once the DM approves it.')) return;
      result = await send({ requestAccount: true });
    }
    if (result.status === 'pending') {
      message.textContent = 'Your account request is awaiting Dungeon Master approval. Try signing in again once approved.';
      return;
    }
    if (!result.token || !result.view) throw new Error('Unable to sign in. Please try again.');
    saveToken(result.token);
    dialog.close();
    lastRevision = -1;
    acceptView(result.view);
    connectEvents();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submit.disabled = false;
    joining = false;
  }
}

function reviewMap(mapId) {
  selectedObjectId = null;
  propMoveId = null;
  propCopyId = null;
  editorMapId = mapId === view.mapId ? null : mapId;
  if (actorBy(selectedId)?.mapId !== mapId) selectedId = null;
  if (actorBy(pilotId)?.mapId !== mapId) pilotId = null;
  tool = inMapEditor() && panel === 'terrain' ? 'paint' : 'select';
  mapAnchor = null;
  storeyTargetId = '';
  preparedSpell = null;
  render();
}

function locateJournalEntry(location) {
  const map = view?.maps.find(candidate => candidate.id === location.mapId);
  if (!map) return false;
  if (map.id !== viewedMap()?.id) {
    if (!isDM() || isVisionPreview()) return false;
    reviewMap(map.id);
  }
  if (Number.isInteger(location.x) && Number.isInteger(location.y)
    && map.travel?.startedAt == null && map.travel?.distance === location.travelDistance && world) {
    playerCamera = 'overhead';
    renderMapControls();
    world.focusTile(location.x, location.y);
  }
  return true;
}

function controlCompanion(id) {
  if (id && !view?.companionIds?.includes(id)) return;
  companionPilotId = id || null;
  selectedId = null;
  selectedAttack = '';
  sheetTab = 'sheet';
  cancelPreparedSpell();
}

function chooseActor(id) {
  if (!isDM() && (id === view?.characterId || view?.companionIds?.includes(id))) {
    controlCompanion(id === view.characterId ? null : id);
    return;
  }
  if (isDM() && preparedSpell && areaCasterId && id !== areaCasterId) {
    preparedSpell = null;
    areaCasterId = null;
    selectedSpellSlot = '';
  }
  const actor = actorBy(id);
  if (isDM() && actor && actor.mapId !== viewedMap()?.id) reviewMap(actor.mapId);
  selectedId = id;
  selectedObjectId = null;
  if (isDM() && !inMapEditor()) panel = 'actors';
  render();
}

async function castAt(targetId) {
  const spell = targetingSpell();
  if (hasSelectedTargets(spell)) return selectedSpellPanel.pick(targetId);
  if (!spell || isAreaSpell(spell)) return;
  const payload = { actorId: currentActor()?.id, spellId: preparedSpell, targetId, advantage: quickRollMode(),
    ...(preparedRitualId ? { ritualId: preparedRitualId } : {}) };
  const target = actorBy(targetId);
  if (spell.type === 'resize') Object.assign(payload, { resizeMode, resizeWillingness });
  if (selectedSpellSlot) payload.slotLevel = selectedSpellSlot === 'pact' ? 'pact' : Number(selectedSpellSlot);
  if (!isDM() && (isOffensiveSpell(spell) || spell.type === 'resize' && resizeMode === 'reduce') && needsAttackConfirmation(currentActor(), target)) {
    if (!await confirmAction(`Cast ${spell.name} at ${target.name}?`, 'Cast spell', 'This target is friendly or neutral.')) return;
    payload.confirmNonHostile = true;
  }
  if (await run('cast', payload)) {
    cancelPreparedSpell();
  }
}

function switchMapEditor(open, target = 'maps') {
  if (!isDM() || isVisionPreview()) return;
  const object = target === 'objects' ? selectedObjectId : null;
  mapEditing = open;
  preparedSpell = null;
  tool = 'select';
  selectedObjectId = object;
  changePanel(open ? target : 'scene');
}

function changePanel(next) {
  panel = next;
  mapAnchor = null;
  if (next === 'terrain') tool = 'paint';
  else tool = 'select';
  if (next === 'terrain') playerCamera = 'overhead';
  if (next !== 'objects') {
    selectedObjectId = null;
    propMoveId = null;
    propCopyId = null;
  }
  render();
}

function setTool(next) {
  if (next === 'relocate' && !selectedActor()) {
    notice('Select an actor before relocating.', true);
    return;
  }
  tool = tool === next && next !== 'select' ? 'select' : next;
  mapAnchor = null;
  if (tool === 'roof') dmRoofs = true;
  if (tool !== 'select' && tool !== 'ping') playerCamera = 'overhead';
  if (tool !== 'select') preparedSpell = null;
  if (tool !== 'prop') {
    propMoveId = null;
    propCopyId = null;
  }
  if (tool === 'erase-prop') selectedObjectId = null;
  render();
}

function selectObject(id, { fromBoard = false } = {}) {
  const object = objectBy(id);
  if (!object || !visibleInRoom(object)) return;
  selectedObjectId = id;
  selectedBodyId = undefined;
  sceneryMove = undefined;
  if (!fromBoard || !preserveBoardSelection()) {
    selectedId = null;
    if (isDM()) {
      panel = inMapEditor() ? 'objects' : 'scene';
      tool = 'select';
    }
  }
  render();
}

function chooseProp(type) {
  if (!propType(type)) return;
  selectedObjectId = null;
  propMoveId = null;
  propCopyId = null;
  propBrush = type;
  propRotation = 0;
  tool = 'prop';
  playerCamera = 'overhead';
  render();
}

async function previewEnvironmentalImpact(objectId) {
  const map = viewedMap();
  if (!map || !isDM() || isVisionPreview()) return;
  const draft = { objectId, mapId: map.id };
  environmentPreview = draft;
  renderMapControls();
  try {
    const query = new URLSearchParams({ mapId: map.id, objectId });
    draft.result = await request('/api/environmental-attack-preview?' + query);
  } catch (error) {
    draft.error = error.message;
  }
  if (environmentPreview === draft) {
    renderMapControls();
    const panel = $('#environmental-preview');
    panel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    panel.querySelector('button')?.focus({ preventScroll: true });
  }
}

function renderEnvironmentalPreview(map) {
  const panel = $('#environmental-preview');
  const draft = environmentPreview;
  if (!draft || draft.mapId !== map?.id || !isDM() || isVisionPreview()) {
    environmentPreview = undefined;
    panel.hidden = true;
    return [];
  }
  const preview = draft.result;
  const stale = preview && preview.revision !== view.revision;
  const fingerprint = JSON.stringify([draft, stale]);
  panel.hidden = false;
  if (panel.dataset.snapshot !== fingerprint) {
    panel.dataset.snapshot = fingerprint;
    panel.innerHTML = `<div class="area-target-heading"><strong>${escape(preview?.attack.name ?? 'Environmental attack')}</strong>
      ${action('Close', 'environment-close')}</div>
      ${draft.error ? `<p class="area-target-status error" role="status">${escape(draft.error)}</p>` : ''}
      ${!preview && !draft.error ? '<p class="empty" role="status">Calculating impact area…</p>' : ''}
      ${stale ? '<p class="empty">The scene changed. Refresh the preview before releasing.</p>' : ''}
      ${preview && !stale ? `<p class="empty">${escape(preview.attack.dice)} ${escape(preview.attack.type)} damage
        ${preview.attack.save ? ` · ${escape(preview.attack.save.ability.toUpperCase())} DC ${preview.attack.save.dc}
          · ${preview.attack.save.success === 'half' ? 'Half on success' : 'None on success'}` : ''}</p>
        <p class="empty">${preview.cells.length} impact ${preview.cells.length === 1 ? 'tile' : 'tiles'} · ${preview.targets.length} affected ${preview.targets.length === 1 ? 'creature' : 'creatures'}</p>
        ${preview.targets.length ? `<ul class="area-target-list">${preview.targets.map(target =>
          `<li>${escape(target.name)}${target.hidden ? ' · Hidden' : ''}${target.cover === 'none' ? '' : ' · ' + escape(COVER_LABELS[target.cover])}</li>`).join('')}</ul>` : ''}
        ${preview.available ? '' : '<p class="empty">The attack is currently unavailable.</p>'}` : ''}
      <div class="button-row">
        ${action('Refresh preview', 'environment-preview', { value: draft.objectId })}
        ${action('Release attack', 'environment-release', { variant: 'danger', disabled: !preview?.available || Boolean(stale) })}
      </div>`;
  }
  return !stale && preview ? preview.cells : [];
}

function renderSceneryControls(actor, map, combat) {
  const prompt = $('#scenery-targeting');
  const bodyFocus = $('#body-focus');
  const body = actorBy(selectedBodyId);
  const ready = Boolean(actor?.hp > 0 && map && !map.travel && !inMapEditor() && !isVisionPreview() && !view.gamePaused);
  const canAct = ready && (!combat || combat.activeId === actor.id && combat.action && !combat.reaction);
  if (!ready || body?.hp !== 0 || !body?.bodyMovable || body.mapId !== map.id || actor.id === body.id) selectedBodyId = undefined;
  const object = selectedObject();
  const target = sceneryMove?.bodyId ? body : object;
  if (sceneryMove && (!canAct || target?.id !== (sceneryMove.bodyId ?? sceneryMove.objectId)
    || target?.x !== sceneryMove.x || target?.y !== sceneryMove.y || actor.id !== sceneryMove.actorId
    || map.id !== sceneryMove.mapId || (sceneryMove.objectId && !object?.movable))) sceneryMove = undefined;
  bodyFocus.hidden = !selectedBodyId || Boolean(sceneryMove);
  if (!bodyFocus.hidden) {
    const nearby = Math.max(...spaceGap(actor, body)) <= 1;
    const key = JSON.stringify([body.id, body.name, nearby, canAct]);
    if (bodyFocus.dataset.snapshot !== key) {
      bodyFocus.dataset.snapshot = key;
      bodyFocus.innerHTML = `<div class="area-target-heading"><strong>${escape(body.name)}</strong>${action('Close', 'close-body-focus')}</div>
        ${action('Drag body', 'body-drag', { disabled: !nearby || !canAct })}${nearby ? '' : '<p class="empty">Move within 5 ft to drag the body.</p>'}`;
    }
  }
  prompt.hidden = !sceneryMove;
  if (!sceneryMove) return [];
  const { mode } = sceneryMove;
  const [width, height] = sceneryMove.bodyId ? [gridWidth(body), gridWidth(body)] : propSize(object);
  const origin = gridWidth(actor) / 2;
  const destinations = Object.entries(SCENERY_DIRECTIONS).flatMap(([direction, [dx, dy]]) => {
    const x = target.x + dx;
    const y = target.y + dy;
    const dot = dx * (target.x + width / 2 - actor.x - origin) + dy * (target.y + height / 2 - actor.y - origin);
    if ((mode === 'push' ? dot < 0 : dot >= 0) || x < 0 || y < 0 || x + width > map.width || y + height > map.height) return [];
    return [{ x, y, direction }];
  });
  const key = JSON.stringify([mode, target.name, destinations, Boolean(combat)]);
  if (prompt.dataset.snapshot !== key) {
    prompt.dataset.snapshot = key;
    prompt.innerHTML = `<div class="area-target-heading"><strong>${title(mode)} ${escape(target.name)}</strong>${action('Cancel', 'cancel-scenery-move')}</div>
      <p class="empty">${mode === 'push' ? 'Move it away from you.' : 'Step back to pull it toward you.'}
      Choose a highlighted tile or a direction. ${combat ? 'Costs an action and at least 5 ft of movement.' : ''}</p>
      <div class="button-row">${destinations.map(tile => action(title(tile.direction), 'scenery-direction', { value: tile.direction })).join('')}</div>`;
  }
  return destinations;
}

function startSceneryMove(mode, objectId, bodyId) {
  const actor = currentActor();
  const map = viewedMap();
  const target = bodyId ? actorBy(bodyId) : objectBy(objectId);
  if (!actor || !target || !map) return;
  sceneryMove = { mode, objectId, bodyId, actorId: actor.id, mapId: map.id, x: target.x, y: target.y };
  renderMapControls();
  renderObjectFocus(actor);
  $('#scenery-targeting button')?.focus();
}

async function chooseSceneryDestination(destination) {
  if (!sceneryMove || sceneryBusy) return;
  const active = sceneryMove;
  const payload = { actorId: active.actorId, objectId: active.objectId, bodyId: active.bodyId, mode: active.mode,
    from: { x: active.x, y: active.y }, ...destination };
  sceneryBusy = true;
  try {
    if (await run('shiftObject', payload) && sceneryMove === active) sceneryMove = undefined;
    renderMapControls();
    renderObjectFocus(currentActor());
  } finally { sceneryBusy = false; }
}

async function propUse(command, itemId) {
  const actor = currentActor();
  const object = selectedObject();
  if (!actor || !object || actor.hp <= 0) return;
  if (command === 'stand') {
    await run('standFromSeat', { actorId: actor.id });
  } else if (propDistance(actor, object, viewedMap()) > 5) {
    await run('approachObject', { actorId: actor.id, objectId: object.id });
  } else {
    const code=command==='combination'?$('#lock-combination')?.value:undefined;
    if(command==='place-item')itemId=$('#puzzle-item')?.value;
    await run('interactObject', { actorId: actor.id, objectId: object.id, action: command, itemId, code });
  }
}

async function paintTiles(centers) {
  const map = viewedMap();
  if (!isDM() || isVisionPreview() || map?.travel?.startedAt || !map || !centers.length || mapBusy || !brushTools.has(tool)) return;
  const radius = Math.floor(brushSize / 2);
  const tile = tileType;
  const roof = roofBrush;
  const type = tool === 'roof' ? 'paintRoof' : tool === 'elevation' ? 'paintElevation' : 'paintTiles';
  const height = elevation;
  const points = new Map();
  for (const center of centers) {
    for (let y = center.y - radius; y <= center.y + radius; y++) {
      for (let x = center.x - radius; x <= center.x + radius; x++) {
        if (x >= 0 && y >= 0 && x < map.width && y < map.height) points.set(`${x},${y}`, { x, y });
      }
    }
  }
  mapBusy = true;
  try {
    const editId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const tiles = [...points.values()];
    for (let i = 0; i < tiles.length; i += 350) {
      const payload = { mapId: map.id, editId, tiles: tiles.slice(i, i + 350) };
      if (!await run(type, { ...payload, tile, roof, height })) break;
    }
  } finally { mapBusy = false; }
}

async function clickObject(id) {
  if (triggerEditor.picking) return triggerEditor.endPick(id);
  if (!view || isVisionPreview() || viewedMap()?.travel?.startedAt || preparedSpell || readySpellTargets || !objectBy(id)) return;
  if (isDM() && tool === 'erase-prop') {
    await run('deleteObject', { mapId: viewedMap()?.id, objectId: id });
    return;
  }
  if (isDM() && tool !== 'select') {
    const object = objectBy(id);
    return clickTile(object.x, object.y);
  }
  selectObject(id, { fromBoard: true });
}

function pingMap(point) {
  const map = viewedMap();
  if (!isDM() || isVisionPreview() || inMapEditor() || !map || map.travel?.startedAt != null || tool !== 'ping') return;
  setTool('select');
  if (point) return run('pingMap', { mapId: map.id, ...point });
  mapPingDialog.open(map, view.actors.filter(actor => actor.kind === 'player' && actor.mapId === map.id && actor.playerName));
}

async function jumpAt(x, y) {
  if (!jumpActorId || moving) return;
  const form = $('#jump-panel form');
  moving = true;
  try {
    if (await run('jump', { actorId: jumpActorId, x, y, kind: form.elements.kind.value,
      override: isDM() && form.elements.override.checked })) {
      jumpActorId = undefined;
      render();
    }
  } finally { moving = false; }
}

async function clickTile(x, y) {
  if (tool === 'ping') return pingMap({ x, y });
  if (sceneryMove) return chooseSceneryDestination({ x, y });
  if (triggerEditor.picking) return notice('Click an eligible target on the board.', true);
  if (!view || isVisionPreview() || viewedMap()?.travel?.startedAt || joining || moving) return;
  if (jumpActorId) return jumpAt(x, y);
  if (readySpellTargets) return;
  if (combatMovement.active) return combatMovement.add({ x, y });
  if (tool === 'group-relocate') return groupRelocation.pick({ x, y });
  if (preparedSpell) {
    if (isAreaSpell(targetingSpell())) return spellAreaPanel.pick({ x, y });
    notice('Click a creature to target this spell.');
    return;
  }
  if (isDM() && tool !== 'select') {
    const point = { mapId: viewedMap()?.id, x, y };
    if (presetPanel.ownsTool(tool)) return presetPanel.pickTile(tool, x, y);
    if (tool === 'building' || tool === 'storey-stairs') {
      if (mapBusy) return;
      mapBusy = true;
      try {
        if (tool === 'building') {
          if (await run('placeBuilding', { ...point, buildingId, rotation: buildingRotation })) {
            notice(`${buildingType(buildingId).name} placed.`);
          }
        } else if (await run('linkStoreys', { ...point, targetMapId: storeyTargetId })) {
          notice('Stairs linked across floors.');
        }
      } finally { mapBusy = false; }
      return;
    }
    if (brushTools.has(tool)) return paintTiles([point]);
    if (dungeonTools.has(tool) || tool === 'elevation-link') {
      const to = { x, y };
      if (!mapAnchor) {
        mapAnchor = to;
        render();
        return;
      }
      if (mapBusy) return;
      const from = mapAnchor;
      const payload = { mapId: point.mapId, from, to };
      mapBusy = true;
      try {
        const success = tool === 'elevation-link'
          ? await run('setElevationLink', { ...payload, connection: elevationLink === 'remove' ? null : elevationLink })
          : await run('carveDungeon', { ...payload, layout: tool, floor: dungeonFloor, width: corridorWidth });
        if (success && mapAnchor === from) {
          mapAnchor = null;
          render();
        }
      } finally { mapBusy = false; }
      return;
    }
    if (tool === 'prop') {
      if (mapBusy) return;
      mapBusy = true;
      try {
        if (propMoveId) {
          const id = propMoveId;
          if (await run('updateObject', { ...point, objectId: id, rotation: propRotation })) {
            propMoveId = null;
            selectObject(id);
          }
        } else {
          const prior = new Set(viewedMap()?.objects?.map(entry => entry.id));
          if (await run('placeObject', { ...point, objectType: propBrush, copyId: propCopyId || undefined, rotation: propRotation }) && propCopyId) {
            propCopyId = null;
            const created = viewedMap()?.objects?.findLast(object => !prior.has(object.id));
            if (created) selectObject(created.id);
          }
        }
      } finally { mapBusy = false; }
    }
    if (tool === 'spawn' && await run('setSpawn', point)) {
      tool = 'select';
      notice('Party spawn set.');
      render();
    }
    if (tool === 'relocate' && selectedId && await run('updateActor', { ...point, actorId: selectedId })) {
      tool = 'select';
      render();
    }
    if (tool === 'place' && !mapBusy) {
      const placement = creatureEditor.placement();
      if (!placement) return;
      mapBusy = true;
      try { await run('spawnActor', { ...point, ...placement }); }
      finally { mapBusy = false; }
    }
    return;
  }
  const actor = currentActor();
  if (!actor || inMapEditor() || viewedCombat()?.reaction) return;
  moving = true;
  try { await run('move', { actorId: actor.id, x, y }); }
  finally { moving = false; }
}

async function clickActor(id) {
  if (triggerEditor.picking) return triggerEditor.endPick(id);
  if (!view || isVisionPreview() || viewedMap()?.travel?.startedAt) return;
  const target = actorBy(id);
  if (!target) return;
  const actor = currentActor();
  if (readySpellTargets) return selectedSpellPanel.pick(id);
  if (isDM() && tool !== 'select') {
    clickTile(target.x, target.y);
    return;
  }
  if (preparedSpell) {
    if (isAreaSpell(targetingSpell())) return spellAreaPanel.pick({ x: target.x, y: target.y });
    castAt(id);
    return;
  }
  if (!isDM() && (id === view.characterId || view.companionIds?.includes(id))) {
    chooseActor(id);
    return;
  }
  const combat = viewedCombat();
  if (!inMapEditor() && actor && target.hp === 0) {
    if (target.bodyMovable) {
      selectedBodyId = id;
      selectedObjectId = null;
      sceneryMove = undefined;
      renderMapControls();
      renderObjectFocus(actor);
      return;
    }
    if (target.kind !== 'player') {
      if (isDM() && !preserveBoardSelection()) chooseActor(id);
      return;
    }
  }
  if (!inMapEditor() && !combat?.reaction && actor && actor.id !== id) {
    const confirmNonHostile = !isDM() && needsAttackConfirmation(actor, target);
    if (confirmNonHostile && !await confirmAction(`Attack ${target.name}?`, 'Attack', 'This target is friendly or neutral.')) return;
    if (!preserveBoardSelection()) selectedId = id;
    renderMapControls();
    const attackId = actor.attacks?.some(attack => attack.id === selectedAttack) ? selectedAttack : undefined;
    run('attack', { actorId: actor.id, targetId: id, attackId, confirmNonHostile, advantage: quickRollMode() });
    return;
  }
  if (!preserveBoardSelection()) chooseActor(id);
}

async function step(dx, dy) {
  const actor = currentActor();
  const combat = viewedCombat();
  if (!actor || moving || sceneryMove || jumpActorId || combatMovement.active || readySpellTargets || hasSelectedTargets(targetingSpell()) || isAreaSpell(targetingSpell()) || isVisionPreview() || inMapEditor() || viewedMap()?.travel?.startedAt || isDM() && tool !== 'select'
    || combat && (combat.reaction || combat.activeId !== actor.id)) return;
  moving = true;
  try { await run('step', { actorId: actor.id, dx, dy }); }
  finally { moving = false; }
}

async function changeAltitude(dz) {
  const actor = currentActor();
  const combat = viewedCombat();
  if ((!isDM() && !companionPilotId) || !actor || !flightSpeed(actor) || moving || isVisionPreview() || inMapEditor() || tool !== 'select'
    || viewedMap()?.travel?.startedAt != null || combat && (combat.reaction || combat.activeId !== actor.id)) return;
  moving = true;
  try { await run('fly', { actorId: actor.id, dz }); }
  finally { moving = false; }
}

$('#session-control').addEventListener('click', openSession);
$('#map-editor-switch').addEventListener('click', () => switchMapEditor(!inMapEditor()));
$('#open-journal').addEventListener('click', () => journalPanel.show());
$('#open-campaign-settings').addEventListener('click', () => {
  if (!isDM() || isVisionPreview()) return;
  const modal = $('#campaign-settings-dialog');
  $('input[name="name"]', modal).value = view.campaignName;
  $('[data-form-feedback]', modal).textContent = '';
  modal.showModal();
});
$('#close-session').addEventListener('click', () => dialog.close());
$('#close-reading').addEventListener('click', () => $('#reading-dialog').close());
$('#reading-journal').addEventListener('click', () => {
  $('#reading-dialog').close();
  journalPanel.showEntry(readingId);
});
$('#share-reading').addEventListener('click', async event => {
  event.target.disabled = true;
  try {
    const reader = $('#reading-dialog');
    if (await journalPanel.shareReading(readingId, reader)) $('[data-form-feedback]', reader).textContent = 'Shared with the party.';
  } finally {
    event.target.disabled = false;
  }
});
$('#roof-switch').addEventListener('click', () => {
  dmRoofs = !dmRoofs;
  renderMapControls();
});
$('#movement-preview-toggle').addEventListener('click', () => {
  showMovementPreview = movementPreviewEnabled(!showMovementPreview);
  renderMapControls();
});
$('#chronicle').addEventListener('toggle', () => {
  if (!$('#chronicle').open) return;
  unreadChat = 0;
  renderChronicle();
  $('#log').scrollTop = $('#log').scrollHeight;
});
const diceQuantity = () => Math.max(1, Math.min(100, Math.trunc(Number($('#dice-quantity').value)) || 1));
$('#dice-quantity').addEventListener('input', () => {
  const count = diceQuantity();
  for (const button of document.querySelectorAll('[data-roll]')) {
    button.textContent = count === 1 ? button.dataset.roll : `${count}${button.dataset.roll}`;
  }
});
$('#rotate-left').addEventListener('click', () => world?.rotate?.(-Math.PI / 4));
$('#rotate-right').addEventListener('click', () => world?.rotate?.(Math.PI / 4));
$('#map-coordinates-toggle').addEventListener('click', event => {
  if (event.currentTarget.hidden) return;
  dmCoordinates = !dmCoordinates;
  try { localStorage.setItem(mapCoordinatesKey, dmCoordinates ? 'on' : 'off'); } catch {}
  renderMapControls();
});
$('#camera-switch').addEventListener('click', () => {
  playerCamera = playerCamera === 'follow' ? 'overhead' : 'follow';
  renderMapControls();
});
$('#mode-switch').addEventListener('click', () => run(viewedCombat() ? 'endCombat' : 'startCombat', { mapId: viewedMap()?.id }));
$('#chat-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = $('#chat-message');
  const message = input.value.trim();
  if (message && await run('chat', { text: message, actorId: isDM() ? pilotId : undefined }) && input.value.trim() === message) input.value = '';
});
document.addEventListener('keydown', (event) => {
  if (document.querySelector('dialog[open]') || event.altKey) return;
  if (event.key === 'Escape' && environmentPreview) { event.preventDefault(); environmentPreview = undefined; renderMapControls(); return; }
  if (event.key === 'Escape' && sceneryMove) { event.preventDefault(); sceneryMove = undefined; renderMapControls(); renderObjectFocus(currentActor()); return; }
  if (event.key === 'Escape' && triggerEditor.picking) { event.preventDefault(); triggerEditor.endPick(); return; }
  if (event.key === 'Escape' && jumpActorId) { jumpActorId = undefined; render(); return; }
  if (event.key === 'Escape' && combatMovement.active) {
    event.preventDefault();
    combatMovement.close(true);
    return;
  }
  if (event.key === 'Escape' && tool === 'group-relocate') {
    setTool('select');
    groupRelocation.focus();
    return;
  }
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (event.metaKey || event.ctrlKey) {
    const key = event.key.toLowerCase();
    if (inMapEditor() && ['z', 'y'].includes(key)) {
      event.preventDefault();
      if (!event.repeat) stepMapHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
    return;
  }
  if (isVisionPreview()) {
    if (event.key === 'Escape') run('setVisionPreview', { actorId: null });
    return;
  }
  if (isDM() && !inMapEditor() && flightSpeed(currentActor()) && ['PageUp', 'PageDown'].includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) changeAltitude(event.key === 'PageUp' ? 1 : -1);
    return;
  }
  if (event.key.toLowerCase() === 't' && view && !inMapEditor()) {
    event.preventDefault();
    $('#chronicle').open = true;
    $('#chat-message').focus();
  }
  if (event.key.toLowerCase() === 'r' && isDM() && tool === 'prop') {
    propRotation = nextPropRotation(propBrush, propRotation);
    render();
  }
  if (event.key.toLowerCase() === 'r' && inMapEditor() && tool === 'building') {
    buildingRotation = (buildingRotation + 1) % 4;
    render();
  }
  if (event.key === 'Escape' && inMapEditor() && tool !== 'select') setTool('select');
  if (event.key === 'Escape' && tool === 'ping') {
    setTool('select');
    $('[data-action="ping-map"]')?.focus();
    return;
  }
  if (event.key.toLowerCase() === 'e' && selectedObject() && currentActor() && tool === 'select') {
    event.preventDefault();
    if (!event.repeat) {
      const [, command] = objectUseLabel(selectedObject(), currentActor());
      if (command || propDistance(currentActor(), selectedObject(), viewedMap()) > 5) propUse(command || 'use');
    }
  }
  if (event.key === 'Escape' && selectedObjectId && !preparedSpell) {
    selectedObjectId = null;
    render();
  }
  if (event.key === 'Escape' && (preparedSpell || readySpellTargets)) cancelPreparedSpell();
});
detail.addEventListener('toggle', (event) => {
  if (event.target.matches?.('details') && $('[data-form="resize-map"]', event.target)) renderMapControls();
}, true);
detail.addEventListener('input', (event) => {
  setDirty(event);
  if (event.target.form?.dataset.form === 'resize-map') {
    $('[data-form-feedback]', event.target.form).textContent = '';
    renderMapControls();
  }
  if (event.target.id === 'object-search') {
    propQuery = event.target.value;
    renderDetail();
    return;
  }
  if (event.target.id !== 'spell-search') return;
  spellQuery = event.target.value;
  for (const row of detail.querySelectorAll('[data-spell-search]')) row.hidden = !row.dataset.spellSearch.includes(spellQuery.trim().toLowerCase());
});
detail.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.target.form?.dataset.form !== 'sheet-vitals') return;
  event.preventDefault();
  event.target.blur();
});
detail.addEventListener('change', (event) => {
  setDirty(event);
  if (event.target.form?.dataset.form === 'sheet-vitals') return autosaveSheetVital(event.target);
  if (event.target.id === 'resize-mode') resizeMode = event.target.value;
  if (event.target.id === 'resize-willingness') resizeWillingness = event.target.value;
  if (event.target.id === 'spell-slot') {
    selectedSpellSlot = event.target.value;
    if (isAreaSpell(targetingSpell())) renderMapControls();
  }
  if (event.target.name === 'mapId' && isDM()) reviewMap(event.target.value);
  if (event.target.id === 'editor-map' && inMapEditor()) reviewMap(event.target.value);
  if (event.target.id === 'scene-light' && isDM()) {
    run('setSceneLighting', { mapId: viewedMap()?.id, lighting: event.target.value });
  }
  const { id, value } = event.target;
  if (id === 'map-elevation') elevation = Number(value);
  if (id === 'elevation-link') elevationLink = value;
  if (id === 'dungeon-floor') dungeonFloor = value;
  if (id === 'corridor-width') corridorWidth = Number(value);
  if (id === 'building-category') {
    buildingCategory = value;
    buildingId = undefined;
    if (tool === 'building') tool = 'select';
    render();
  }
  if (id === 'storey-target') {
    storeyTargetId = value;
    if (!value && tool === 'storey-stairs') tool = 'select';
    render();
  }
  if (['map-elevation', 'elevation-link', 'dungeon-floor', 'corridor-width'].includes(id)) renderMapControls();
  if (event.target.id === 'object-category') {
    propCategory = event.target.value;
    propQuery = '';
    renderDetail();
  }
});
$('#action-bar').addEventListener('change', (event) => {
  if (event.target.id === 'attack-choice') selectedAttack = event.target.value;
});

document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action], button[data-roll]');
  if (!button || button.disabled) return;
  if (button.dataset.roll) {
    const count = diceQuantity();
    run('roll', { notation: count === 1 ? button.dataset.roll : `${count}${button.dataset.roll}`, advantage: count === 1 && button.dataset.roll==='d20' ? quickRollMode() : 'normal', secret: isDM() && secretRollPanel.enabled(), privateRoll: playerPrivateRoll() });
    return;
  }
  const command = button.dataset.action;
  const value = button.dataset.value;
  if (command === 'join-role') setJoinRole(value);
  if (command === 'leave') {
    const signingOut = token;
    button.disabled = true;
    try {
      await request('/api/logout', { method: 'POST' });
      if (token === signingOut) leave();
    } catch (error) {
      if (token === signingOut) {
        if (error.status === 401) leave();
        else notice(error.message, true);
      }
    } finally { button.disabled = false; }
    return;
  }
  if (command === 'copy-invite') {
    const input = $('#invite-url');
    input.select();
    try {
      await navigator.clipboard.writeText(input.value);
      $('#copy-feedback').textContent = 'Campaign address copied.';
    } catch {
      input.select();
      $('#copy-feedback').textContent = 'Copy the selected campaign address.';
    }
  }
  if (!view) return;
  if (command === 'exit-player-preview') return run('setVisionPreview', { actorId: null });
  if (isVisionPreview()) return;
  if (command === 'custom-reaction-use') {
    const reaction = viewedCombat()?.reaction;
    const spell = reaction?.options?.find(spell => spell.id === value);
    if (!spell) return;
    const slotLevel = $('[data-reaction-slot]', button.closest('[data-reaction-cast]'))?.value;
    button.disabled = true;
    try {
      if (spell.warn && !await confirmAction(`Cast ${spell.name} at ${spell.targetName}?`, 'Cast reaction', 'This target is friendly or neutral.')) return;
      return await run('resolveReaction', { mapId: viewedMap()?.id, reactionId: reaction.id,
        choice: 'use', spellId: value, slotLevel: slotLevel || undefined, confirmNonHostile: spell.warn });
    } finally {
      button.disabled = false;
    }
  }
  if (command === 'reaction-use' || command === 'reaction-pass') {
    button.disabled = true;
    try {
      return await run('resolveReaction', { mapId: viewedMap()?.id, reactionId: value, choice: command === 'reaction-use' ? 'use' : 'pass' });
    } finally {
      button.disabled = false;
    }
  }
  if (command.startsWith('preset-') && isDM()) return presetPanel.action(command, value, button);
  if (command === 'undo-map-edit' || command === 'redo-map-edit') return stepMapHistory(command.startsWith('undo') ? 'undo' : 'redo', value);
  if (command === 'open-map-editor' && isDM()) return switchMapEditor(true, value);
  if (command === 'select-floor' && inMapEditor()) return reviewMap(value);
  if (command === 'select-building' && inMapEditor() && buildingType(value)) {
    buildingId = value;
    buildingRotation = 0;
    render();
  }
  if (command === 'rotate-building' && inMapEditor()) {
    buildingRotation = (buildingRotation + 1) % 4;
    render();
  }
  if (command === 'cancel-map-crop' && inMapEditor()) {
    const form = button.form;
    pendingMapCrop = undefined;
    clearDraft('resize-map');
    form.reset();
    $('[data-form-feedback]', form).textContent = '';
    renderMapControls();
    $('button[type="submit"]', form).focus();
    return;
  }
  if (command === 'delete-map' && inMapEditor()) {
    const map = viewedMap();
    if (!map || !await confirmAction(`Delete ${map.name}?`, 'Delete map',
      'This removes the terrain, objects, and creatures on this map. Player characters and journal entries stay in the campaign.')) return;
    const fallback = map.storey?.rootId === map.id ? undefined : map.storey?.rootId;
    button.disabled = true;
    try {
      if (await run('deleteMap', { mapId: map.id })) reviewMap(view.maps.some(entry => entry.id === fallback) ? fallback : view.mapId);
    } finally { button.disabled = false; }
    return;
  }
  if (command === 'creature-new' && isDM()) return creatureEditor.show({ fresh: true });
  if (command === 'creature-edit' && isDM()) return creatureEditor.show();
  if (command === 'edit-creature-sheet' && isDM() && catalog.monsters) {
    const actor = actorBy(value);
    if (actor && actor.kind !== 'player') return creatureEditor.show({ actor });
  }
  if (command === 'travel-toggle' && isDM()) return run('setTravelMotion', { mapId: viewedMap()?.id, moving: value === 'resume' });
  if (command === 'fly') return changeAltitude(Number(value));
  if (command === 'travel-walking' && actorBy(value)?.kind === 'player') {
    button.disabled = true;
    try {
      return await run('setTravelWalking', { actorId: value, enabled: button.getAttribute('aria-pressed') !== 'true' });
    } finally {
      button.disabled = false;
    }
  }
  if (command === 'clear-map-anchor') { mapAnchor = null; render(); }
  if (command === 'open-character' && !isDM() && view.mapId) {
    if (dialog.open) dialog.close();
    workbench.show();
  }
  if (command === 'select-character' && !isDM()) {
    button.disabled = true;
    try {
      if (await run('selectCharacter', { characterId: value }, $('#session-dialog-body'))) dialog.close();
    } finally {
      button.disabled = false;
    }
  }
  if (command === 'delete-character' && !isDM()) {
    const character = view.characters?.find(entry => entry.id === value);
    if (!character) return;
    button.disabled = true;
    try {
      const confirmed = await confirmAction(`Delete ${character.name}?`, 'Delete character',
        'This permanently removes the character from your roster and the campaign board.');
      if (!confirmed) return;
      if (await run('deleteCharacter', { characterId: value, confirm: true }, $('#session-dialog-body'))) {
        openSession();
        $('.account-characters button', dialog)?.focus();
      }
    } finally {
      button.disabled = false;
    }
    return;
  }
  if(command==='level-up'){
    const actor=actorBy(value);if(actor?.kind==='player'&&actor.level<20&&!viewedCombat()&&(isDM()||actor.id===view.characterId))workbench.show(actor,'origins',{levelUp:true,revision:view.revision});
  }
  if (['edit-sheet', 'edit-health', 'edit-appearance', 'edit-magic'].includes(command)) {
    const actor = actorBy(value);
    const step = { 'edit-sheet': 'origins', 'edit-health': 'abilities', 'edit-appearance': 'appearance', 'edit-magic': 'magic' }[command];
    if (actor?.kind === 'player' && (isDM() || actor.id === view.characterId)) workbench.show(actor, step);
  }
  if (command === 'map-tool') setTool(value);
  if (command === 'ping-map' && isDM() && !isVisionPreview() && !inMapEditor()) {
    setTool('ping');
    $('[data-action="ping-map"]')?.focus();
  }
  if (command === 'ping-coordinates') pingMap();
  if (command === 'terrain') {
    tileType = value;
    tool = 'paint';
    render();
  }
  if (command === 'brush-size') { brushSize = Number(value); render(); }
  if (command === 'roof-brush') { roofBrush = value; render(); }
  if (command === 'prop-brush') chooseProp(value);
  if (command === 'prop-rotate-brush') { propRotation = nextPropRotation(propBrush, propRotation); render(); }
  if (command === 'object-select') selectObject(value);
  if (command === 'object-clear') { selectedObjectId = null; render(); }
  if (command === 'object-delete') {
    const object = selectedObject();
    const mapId = viewedMap()?.id;
    if (object && await confirmAction(`Remove ${object.name}?`, 'Remove object')) {
      await run('deleteObject', { mapId, objectId: object.id });
    }
  }
  if (command === 'object-rotate' && selectedObject()) {
    await run('updateObject', { mapId: viewedMap()?.id, objectId: selectedObjectId, rotation: nextPropRotation(selectedObject().type, placedPropRotation(selectedObject())) });
  }
  if (['object-move', 'object-copy'].includes(command) && selectedObject()) {
    const object = selectedObject();
    propBrush = object.type;
    propRotation = placedPropRotation(object);
    propMoveId = command === 'object-move' ? object.id : null;
    propCopyId = command === 'object-copy' ? object.id : null;
    tool = 'prop';
    playerCamera = 'overhead';
    render();
  }
  if (command === 'object-add-loot' || command === 'object-remove-loot') {
    const object = selectedObject();
    if (!object) return;
    const items = [...(object.items ?? [])];
    if (command === 'object-add-loot') {
      const item = $('[name="addItem"]', detail)?.value;
      if (!item) return;
      items.push(item);
    } else {
      items.splice(Number(value), 1);
    }
    await run('updateObject', { mapId: viewedMap()?.id, objectId: object.id, items });
  }
  if (command === 'object-shift') startSceneryMove(value, selectedObjectId);
  if (command === 'body-drag') startSceneryMove('drag', undefined, selectedBodyId);
  if (command === 'scenery-direction') return chooseSceneryDestination({ direction: value });
  if (command === 'cancel-scenery-move' || command === 'close-body-focus') {
    if (command === 'close-body-focus') selectedBodyId = undefined;
    sceneryMove = undefined;
    renderMapControls();
    renderObjectFocus(currentActor());
  }
  if (command === 'environment-preview') return previewEnvironmentalImpact(value);
  if (command === 'environment-close') { environmentPreview = undefined; renderMapControls(); return; }
  if (command === 'environment-rearm' && isDM()) {
    return run('rearmEnvironmentalAttack', { mapId: viewedMap()?.id, objectId: value });
  }
  if (command === 'environment-release' && isDM() && environmentPreview?.result?.available) {
    const draft = environmentPreview;
    button.disabled = true;
    const ok = await run('releaseEnvironmentalAttack', {
      mapId: draft.mapId, objectId: draft.objectId, previewRevision: draft.result.revision, confirm: true,
    });
    if (ok && environmentPreview === draft) { environmentPreview = undefined; renderMapControls(); }
    if (button.isConnected) button.disabled = false;
    return;
  }
  if (command === 'mechanism-reset' && isDM()) {
    return run('resetMechanism', { mapId: viewedMap()?.id, objectId: value });
  }
  if (['rope-stand', 'rope-traverse', 'mechanism-turn'].includes(command)) {
    const actor = currentActor(), object = selectedObject();
    if (!actor || !object) return;
    if (command === 'rope-stand') return run('move', { actorId: actor.id, x: object.x, y: object.y });
    if (command === 'rope-traverse') return run('traverseRope', {
      actorId: actor.id, objectId: object.id, override: value === 'override',
    });
    return run('rotateMechanism', { actorId: actor.id, objectId: object.id, direction: value });
  }
  if (command === 'object-attack') {
    const actor = currentActor();
    const object = selectedObject();
    if (actor && object) await run('attackObject', { actorId: actor.id, objectId: object.id, method: value,
      attackId: selectedAttack || undefined, advantage: quickRollMode() });
  }
  if (command === 'object-use') propUse(value);
  if (command === 'object-trigger-edit' && isDM() && !isVisionPreview() && inMapEditor() && selectedObject()) triggerEditor.open(viewedMap(), selectedObject());
  if (command === 'stop-party-follow') run('cancelPartyFollow', { actorId: view?.characterId });
  if (command === 'object-approach') propUse('use');
  if (command === 'object-take-one') propUse('take', value);
  if (command === 'object-survey') run('searchObjects', { actorId: currentActor()?.id });
  if (command === 'hide' || command === 'allow-hide') run('hide', { actorId: value || currentActor()?.id, override: command === 'allow-hide' });
  if (command === 'reveal-stealth') run('revealStealth', { actorId: value });
  if (command === 'object-stand') run('standFromSeat', { actorId: currentActor()?.id });
  if (command === 'offer-contest') return tavernPanel.open();
  if (command === 'open-player-account') return openSession();
  if (command === 'open-actions') { if (isDM()) { selectedId = currentActor()?.id; panel='sheet'; } sheetTab='actions'; render(); return; }
  if (command === 'toggle-sheet-condition') {
    const split=value.lastIndexOf(':');
    const actor=actorBy(value.slice(0,split)), condition=value.slice(split+1);
    if (!actor || actor.kind!=='player' || !(isDM()||actor.id===view.characterId) || !conditionIds.includes(condition)) return;
    const conditions=new Set(actor.conditions??[]);
    if (conditions.has(condition)) conditions.delete(condition); else conditions.add(condition);
    return run('editCharacter',{actorId:actor.id,sheet:{conditions:[...conditions]}});
  }
  if (command === 'set-inspiration') {
    const actor = actorBy(value);
    if (actor?.kind !== 'player' || (!isDM() && actor.id !== view.characterId)) return;
    const focused = document.activeElement === button;
    button.disabled = true;
    try {
      await run('setHeroicInspiration', { actorId: actor.id, available: !actor.heroicInspiration });
    } finally {
      button.disabled = false;
      if (focused && !button.isConnected && document.activeElement === document.body) {
        detail.querySelector(`[data-action="set-inspiration"][data-value="${CSS.escape(actor.id)}"]`)?.focus({ preventScroll: true });
      }
    }
    return;
  }
  if (command === 'show-nearby') {
    if (isDM()) notice('Click an object on the map while piloting.');
    else {
      sheetTab = 'objects';
      renderDetail();
      if (matchMedia('(max-width: 760px)').matches) detail.scrollIntoView({ block: 'nearest' });
    }
  }
  if (command === 'plan-jump' || command === 'cancel-jump') {
    jumpActorId = command === 'plan-jump' && !jumpActorId ? currentActor()?.id : undefined;
    if (jumpActorId) $('#jump-panel form').reset();
    render();
    if (jumpActorId && event.detail === 0) $('#jump-panel select').focus();
    return;
  }
  if (command === 'control-companion' && !isDM()) return controlCompanion(value);
  if (command === 'companion-follow') return run('setCompanionFollow', { actorId: value, follow: !actorBy(value)?.companionFollow });
  if (command === 'dismiss-companion') {
    if (await confirmAction(`Dismiss ${actorBy(value)?.name ?? 'this companion'}?`, 'Dismiss companion')) {
      await run('dismissCompanion', { actorId: value });
    }
    return;
  }
  if (command === 'select-actor') {
    if (preparedSpell) castAt(value);
    else chooseActor(value);
  }
  if (command === 'actor-list-back' && isDM()) { selectedId = null; tool = 'select'; render(); return; }
  if (command === 'dm-tab') { if (value === 'actors' && panel !== 'actors') selectedId = null; changePanel(value); }
  if (command === 'sheet-tab') { sheetTab = value; renderDetail(); }
  if (command === 'pilot-actor' && isDM() && !isVisionPreview() && !inMapEditor()) {
    const creature = actorBy(value);
    if (!creature || creature.kind === 'player' || creature.mapId !== viewedMap()?.id || viewedMap()?.travel?.startedAt != null) return;
    setCreatureControl(pilotId === value ? null : value);
    render();
  }
  if (command === 'delete-actor' && await confirmAction(`Remove ${actorBy(value)?.name || 'this actor'} from the campaign?`, 'Remove creature')) {
    run('deleteActor', { actorId: value });
  }
  if (isDM() && (command === 'take-character-out-of-play' || command === 'bring-back-character')) {
    const present = command === 'bring-back-character';
    button.disabled = true;
    try {
      if (await run('setCharacterPresence', { actorId: value, present, mapId: viewedMap()?.id }) && present) chooseActor(value);
    } finally {
      button.disabled = false;
    }
  }
  if (command === 'end-turn') run('endTurn', { actorId: value, mapId: viewedMap()?.id });
  if (command === 'end-concentration') return run('endConcentration', { actorId: value });
  if (command === 'escape-web') {
    const [actorId, areaId] = value.split(':');
    return run('escapeWeb', { actorId, areaId });
  }
  if (command === 'stand') run('stand', { actorId: currentActor()?.id });
  if (command === 'death-save') run('deathSave', { actorId: currentActor()?.id });
  if (command === 'combat-action') run('combatAction', { actorId: currentActor()?.id, action: value });
  if (command === 'ability-roll') run('check', { actorId: displayActor()?.id, ability: value, advantage: quickRollMode(), secret: isDM() && secretRollPanel.enabled(), privateRoll: playerPrivateRoll() });
  if (command === 'weapon-carry') run('setWeaponSheathed', { actorId: currentActor()?.id, sheathed: value === 'sheathe' });
  if (command === 'equip' || command === 'unequip') run('equip', { actorId: displayActor()?.id, itemId: value, remove: command === 'unequip' });
  if (command === 'adjust-spell-slot') {
    const [level, delta] = value.split(':');
    run('adjustSpellSlots', { actorId: displayActor()?.id, level, delta: Number(delta) });
  }
  if (command === 'use-item') run('useItem', { actorId: displayActor()?.id, itemId: value });
  if (command === 'inventory-light') {
    const [lightAction, itemId] = value.split(':');
    run('useItem', { actorId: displayActor()?.id, itemId, lightAction });
  }
  if (command === 'open-spells') {
    if (isDM()) {
      panel = 'sheet';
      selectedId = pilotId;
    }
    sheetTab = 'spells';
    render();
    if (matchMedia('(max-width: 760px)').matches) detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  if (command === 'begin-spell-ritual') {
    const actor = displayActor();
    if (await run('beginSpellRitual', { actorId: actor?.id, spellId: value })) cancelPreparedSpell();
    return;
  }
  if (command === 'prepare-spell' || command === 'finish-spell-ritual') {
    const spell = spellForActor(displayActor(), value);
    if (!spell) return;
    if (isDM() && displayActor()?.id !== pilotId && (displayActor()?.kind !== 'player' || !isAreaSpell(spell))) {
      notice('Pilot this actor before casting a spell.', true);
      return;
    }
    readySpellTargets = undefined;
    areaCasterId = isAreaSpell(spell) ? displayActor()?.id : null;
    if (areaCasterId) tool = 'select';
    preparedSpell = value;
    resizeMode = 'enlarge';
    resizeWillingness = 'auto';
    preparedRitualId = command === 'finish-spell-ritual' ? displayActor()?.spellRitual?.id : undefined;
    selectedSpellSlot = '';
    if (spell.target === 'self' && !spell.level && !spell.custom) castAt(currentActor()?.id);
    else {
      render();
      if (isAreaSpell(spell)) notice('');
      else if (spell.target === 'self') notice(spell.level && !preparedRitualId ? 'Choose a spell slot and cast on yourself.' : 'Confirm the spell to cast on yourself.');
      else if (!hasSelectedTargets(spell)) notice('Choose a target for the spell.');
    }
  }
  if (command === 'cast-self') castAt(currentActor()?.id);
  if (command === 'dispel-creature' && preparedSpell === 'dispel-magic' && areaCasterId) {
    const targetId = $('#dispel-creature-target')?.value;
    if (!targetId) { notice('Choose a creature to dispel.', true); return; }
    if (await run('cast', { actorId: areaCasterId, spellId: preparedSpell, slotLevel: selectedSpellSlot || undefined, targetId })) cancelPreparedSpell();
  }
  if (command === 'dispel-manual' && preparedSpell === 'dispel-magic' && areaCasterId) {
    if (!await confirmAction('Cast Dispel Magic?', 'Spend spell slot', 'The DM resolves the spell on the creature or object you choose.')) return;
    if (await run('cast', { actorId: areaCasterId, spellId: preparedSpell, slotLevel: selectedSpellSlot || undefined })) cancelPreparedSpell();
  }
  if (command === 'cancel-spell') cancelPreparedSpell();
});

document.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if(automaticForms.has(form.dataset.form)&&form.dataset.form!=='object-settings') { if(event.submitter==null && document.activeElement?.form===form) document.activeElement.blur(); return; }
  const fields = new FormData(form);
  const get = (name) => fields.get(name);
  const number = (name) => get(name) !== null && get(name) !== '' ? Number(get(name)) : undefined;
  const formName = form.dataset.form;
  if (formName === 'join') return join(form, fields);
  if (!view || isVisionPreview()) return;
  if (formName.startsWith('preset-') && isDM()) return presetPanel.submit(form, fields);
  if (formName === 'jump') return jumpAt(number('column') - 1, number('row') - 1);
  if (formName === 'summon-companion' && isDM()) {
    await run('summonCompanion', { ownerId: get('ownerId'), monsterId: get('monsterId'), minutes: number('minutes') }, form);
    return;
  }
  if (formName === 'assign-companion' && isDM()) {
    if (selectedActor()?.kind !== 'player' && selectedActor() && form.dataset.actorId === selectedId) {
      if (await run('assignCompanion', { actorId: selectedId, ownerId: get('ownerId') }, form)) clearDraft(formName);
    }
    return;
  }
  if (formName === 'approach-party-member' && !isDM()) {
    const type = event.submitter?.value === 'approach' ? 'approachPartyMember' : 'setPartyFollow';
    await run(type, { actorId: view.characterId, targetId: get('targetId') }, form);
    return;
  }
  if (formName === 'move-companion' && !isDM()) {
    await run('moveCompanion', { actorId: get('actorId'), x: number('x') - 1, y: number('y') - 1 }, form);
    return;
  }
  if (formName === 'scene-vision' && isDM()) {
    if (await run('setSceneVision', { mapId: viewedMap()?.id, enabled: fields.has('enabled'), remember: fields.has('remember'), ambient: get('ambient') }, form)) clearDraft(formName);
    return;
  }
  if (formName === 'party-roofs' && isDM()) {
    if (await run('setPlayerRoofs', { visible: fields.has('visible') }, form)) clearDraft(formName);
    return;
  }
  if (formName === 'duplicate-map' && inMapEditor()) {
    const map = viewedMap();
    if (!map || map.id !== form.dataset.mapId || map.travel) return;
    const name = get('name').trim();
    if (!name) {
      form.querySelector('[data-form-feedback]').textContent = 'Enter a name for the copied map.';
      form.elements.name.focus();
      return;
    }
    if (!await confirmAction(`Duplicate ${map.name}?`, 'Duplicate map', 'Copy this map’s terrain, objects and linked floors.')) return;
    if (!inMapEditor() || viewedMap()?.id !== map.id) return;
    if (await run('duplicateScene', { mapId: map.id, name }, form)) {
      if (viewedMap()?.id === map.id) {
        clearDraft(formName);
        detail.querySelector('[data-form="duplicate-map"]')?.reset();
      }
      notice(`${name} created.`);
    }
    return;
  }
  if (formName === 'resize-map' && inMapEditor()) {
    const proposal = mapResizeProposal(form, view.maps, viewedMap());
    if (!proposal) return;
    const { mapId, width, height, fill, floors, removed } = proposal;
    const key = JSON.stringify(proposal);
    const confirmCrop = event.submitter?.value === 'confirm-crop' && pendingMapCrop === key;
    if (removed && !confirmCrop) {
      pendingMapCrop = key;
      syncMapCrop();
      $('[value="confirm-crop"]', form).focus();
      return;
    }
    const confirm = $('[value="confirm-crop"]', form);
    confirm.disabled = true;
    try {
      if (await run('resizeMap', { mapId, width, height, fill, confirmCrop,
        ...(confirmCrop ? { expectedCropFloors: floors } : {}) }, form)) {
        pendingMapCrop = undefined;
        if (viewedMap()?.id === mapId) {
          clearDraft(formName);
          detailSnapshot = '';
          renderDetail();
          renderMapControls();
        }
      }
    } finally {
      confirm.disabled = false;
    }
    return;
  }
  if (formName === 'scene-weather' && isDM()) {
    if (await run('setSceneWeather', { mapId: viewedMap()?.id, weather: get('weather'), intensity: get('intensity') }, form)) clearDraft(formName);
    return;
  }
  if (formName === 'vision-preview' && isDM()) return run('setVisionPreview', { actorId: get('actorId') }, form);
  if (formName === 'set-travel-pace' && isDM()) {
    const mapId = form.dataset.mapId;
    if (await run('setTravelPace', { mapId, pace: number('pace') }, form) && viewedMap()?.id === mapId) {
      clearDraft(formName);
      const pace = $('[data-form="set-travel-pace"] [name="pace"]', detail);
      if (pace) pace.value = viewedMap().travel.pace;
    }
    return;
  }
  if (formName === 'add-storey' && inMapEditor()) {
    const existing = new Set(view.maps.map(map => map.id));
    if (await run('addStorey', { mapId: form.dataset.mapId, direction: number('direction'), name: get('name') }, form)) {
      clearDraft(formName);
      const created = view.maps.find(map => !existing.has(map.id));
      if (created) reviewMap(created.id);
    }
    return;
  }
  if (formName === 'create-travel-map' && isDM()) {
    const existing = new Set(view.maps.map(map => map.id));
    if (await run('createTravelMap', { name: get('name'), blueprint: get('blueprint'), sourceMapId: get('sourceMapId') || undefined, pace: number('pace') }, form)) {
      clearDraft(formName);
      const created = view.maps.find(map => !existing.has(map.id));
      if (created) reviewMap(created.id);
    }
    return;
  }
  if (formName === 'setup-campaign' && isDM()) {
    await run('setupCampaign', { name: get('name'), includeStarter: get('starter') === 'starter' }, form);
    return;
  }
  if (formName === 'create-map') {
    const existing = new Set(view.maps.map((map) => map.id));
    if (await run('createMap', { name: get('name'), width: number('width'), height: number('height'), theme: get('theme') }, form)) {
      const created = view.maps.findLast((map) => !existing.has(map.id) && map.name === get('name').trim());
      if (created) {
        clearDraft(formName);
        reviewMap(created.id);
      }
    }
  }
  if (formName === 'activate-map' && await run('activateMap', { mapId: get('mapId') }, form)) reviewMap(get('mapId'));
  if (formName === 'send-characters') {
    if (await run('sendCharacters', { mapId: viewedMap()?.id, actorIds: fields.getAll('actorIds') }, form)) clearDraft(formName);
  }
  if (formName === 'rename-map' && await run('renameMap', { mapId: form.dataset.mapId, name: get('name') }, form)) clearDraft(formName);

  if (formName === 'start-encounter') {
    const actorIds = fields.getAll('actorIds');
    if (actorIds.length < 2) $('[data-form-feedback]', form).textContent = 'Select at least two participants.';
    else run('startCombat', { mapId: viewedMap()?.id, actorIds }, form);
  }
  if (formName === 'update-actor') {
    const conditions = fields.getAll('conditions');
    const payload = { actorId: selectedId, name: get('name'), hp: number('hp'), maxHp: number('maxHp'), ac: number('ac'), size: get('size'), notes: get('notes'), coverOverride: get('coverOverride'), conditions };
    if (selectedActor()?.kind !== 'player') payload.hidden = fields.has('hidden');
    if (await run('updateActor', payload, form)) clearDraft(formName);
  }
  if (formName === 'ghost-spectator' && isDM()) {
    await run('setGhostSpectator', { actorId: selectedId, witnessId: fields.get('witnessId') || null }, form);
    return;
  }
  if (formName === 'body-settings' && isDM()) {
    if (await run('updateActor', { actorId: form.dataset.actorId, bodyMovable: fields.has('body-movable'),
      bodyWeight: number('body-weight') ?? null }, form)) clearDraft(formName);
  }
  if (formName === 'rope-link' && isDM() && selectedObject()) {
    if (await run('configureRope', { mapId: viewedMap()?.id, objectId: selectedObjectId,
      targetId: get('rope-target') || null, dc: number('rope-dc') ?? null }, form)) clearDraft(formName);
  }
  if (formName === 'rotating-mechanism' && isDM() && selectedObject()) {
    const mechanism = fields.has('mechanism-enabled') ? { steps: number('mechanism-steps'),
      start: number('mechanism-start') - 1, activation: number('mechanism-activation') - 1 } : null;
    if (await run('updateObject', { mapId: viewedMap()?.id, objectId: selectedObjectId, mechanism }, form)) clearDraft(formName);
  }
  if (formName === 'environmental-attack' && isDM() && selectedObject()) {
    const ability = get('environment-save');
    const environmentAttack = fields.has('environment-enabled') ? {
      name: get('environment-name'), radius: number('environment-radius'), dice: get('environment-dice'),
      damageType: get('environment-type'),
      ...(get('environment-style') === 'blast' ? { style: 'blast', onBreak: get('environment-on-break') === 'break' } : {}),
      save: ability ? { ability, dc: number('environment-dc'), success: get('environment-success') } : null,
    } : null;
    if (await run('updateObject', { mapId: viewedMap()?.id, objectId: selectedObjectId, environmentAttack }, form)) clearDraft(formName);
  }
  if (formName === 'object-settings' && selectedObject()) {
    const payload = { mapId: viewedMap()?.id, objectId: selectedObjectId };
    if (form.elements.namedItem('destructible')) {
      payload.durability = fields.has('destructible')
        ? { maxHp: number('object-max-hp'), hp: number('object-hp'), ac: number('object-ac'), breakDc: number('object-break-dc'),
          ...Object.fromEntries(['immunities', 'resistances', 'vulnerabilities'].map(key =>
            [key, OBJECT_DAMAGE_TYPES.filter(type => get('defense-' + type) === key)])) } : null;
    }
    if (form.elements.namedItem('movable')) {
      payload.movable = fields.has('movable');
      payload.moveWeight = number('move-weight') ?? null;
    }
    await autosaveQueue.catch(() => {});
    if (await run('updateObject', payload, form)) clearDraft(formName);
  }
  if (formName === 'award-xp') run('awardXp', { actorId: selectedId, amount: number('amount') }, form);
  if (formName === 'give-item') run('giveItem', { actorId: selectedId, itemId: get('itemId') }, form);
  if (formName === 'check') {
    const choice = String(get('check'));
    const [kind, ability] = choice.split(':');
    run('check', {
      actorId: displayActor()?.id,
      ability,
      skill: ability ? undefined : kind,
      save: kind === 'save',
      advantage: quickRollMode(),
      dc: number('dc'),
      secret: isDM() && secretRollPanel.enabled(), privateRoll: playerPrivateRoll(),
    }, form);
  }
});

let selectedAttack = '';

setInterval(() => {
  const now = Date.now();
  for (const clock of document.querySelectorAll('[data-fuel-until]')) {
    if (clock.dataset.fuelUntil) clock.textContent = fuelTimeLabel(Number(clock.dataset.fuelUntil) - now);
  }
}, 1000);

async function stepMapHistory(direction, historyId) {
  const map = viewedMap();
  const edit = view?.mapEditHistory?.[map?.id]?.[direction];
  if (!inMapEditor() || mapBusy || !edit || map.travel?.startedAt != null) return;
  mapBusy = true;
  try {
    if (await run(direction === 'undo' ? 'undoMapEdit' : 'redoMapEdit', { mapId: map.id, historyId: historyId ?? edit.id })) {
      if (map.id === viewedMap()?.id) {
        mapAnchor = null;
        render();
      }
      notice(`${direction === 'undo' ? 'Undid' : 'Redid'} ${edit.label.toLowerCase()}.`);
    }
  } finally { mapBusy = false; }
}

function clearDraft(formName) {
  for (const field of detail.querySelectorAll(`[data-form="${formName}"] [data-dirty]`)) field.removeAttribute('data-dirty');
}

async function start() {
  render();
  const renderer = import('./world.mjs').then(({ createWorld }) => {
    const element = $('#world');
    world = createWorld(element, {
      onTile: clickTile, onActor: clickActor, onObject: clickObject, onPaint: paintTiles, onStep: step,
      mapPingStatus: $('#map-ping-status'),
      onError: message => notice(message, true),
      onAudioListener: soundPanel.listen,
      onCritical: soundPanel.critical,
      onMovementPreview: (point, signal) => request(`/api/movement-preview?${movementPreviewQuery(point)}`, { signal }),
      onWaypoint: tile => combatMovement.add(tile),
    });
    weatherLayer = createWeather($('#viewport'), element);
    renderMapControls();
  }).catch((error) => notice(`The 3D map could not start. ${error.message}`, true));
  const catalogRequest = request('/api/catalog').then((data) => {
    Object.assign(catalog, data);
    render();
    if (view?.role === 'player' && view.mapId && !view.characterId && !view.characters?.length && !dialog.open) workbench.show();
    if (!token) connection('Ready to join', 'live');
  }).catch((error) => { if (!token) { connection('Server unavailable'); notice(error.message, true); } });
  if (token) {
    connection('Connecting', 'pending');
    try {
      acceptView(await request('/api/state'));
      connectEvents();
    } catch (error) {
      if (error.status === 401 || error.status === 403) leave();
      else {
        connection('Server unavailable');
        notice(error.message, true);
      }
    }
  }
  await Promise.allSettled([renderer, catalogRequest]);
}

start();
