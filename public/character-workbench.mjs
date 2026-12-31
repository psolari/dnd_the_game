import { helpIcon } from './context-help.mjs';
import { customReactionTriggers } from './custom-spells.mjs';
import { classLevelFeatures, classProgressionFeatures, featureResources, sculptSpells } from './class-features.mjs';
import { randomDie, rollAbilityScores, manualAbilityScoreRange, startingAbilityScore, assignedAbilityScores, completeAbilityAssignment } from './ability-rolls.mjs';
import { spellcastingPreview, spellStatsLabel, spellOverrideKeys, spellDetailsMarkup } from './spellbook-info.mjs';
import {
  customSpellAnimations, customSpellAreaIsDirectional, customSpellAreaShapes, customSpellAreaSizeLabel,
  customSpellConditions, customSpellDamageTypes, customSpellDice, customSpellDurationLimit, customSpellEffects, customSpellFor, customSpellLimit,
  customSpellSchools, customSpellTargetLimit, customSpellTargets, isCustomSpellId, normalizeCustomSpell,
} from './custom-spells.mjs';
import { parseCustomItem, formatCustomItem, customItemKey, validItemWeight, itemWeight, customItemWeight } from './inventory-weight.mjs';
import { levelGain, levelHp } from './level-up.mjs';
import { startingHitDice, startingHp } from './starting-hp.mjs';
import { DEFAULT_MINIATURE, formatMiniatureHeight, MINIATURE_HEIGHT, MINIATURE_OPTIONS, MINIATURE_PALETTES, normalizeMiniature } from './miniature.mjs';
import { createMiniaturePreview, createMiniatureThumbnails } from './miniature-preview.mjs';
import { armorHasHelmet } from './world-equipment.mjs';
import { catalogField, equipmentCategory } from './catalog-picker.mjs';
import { speciesSizes } from './creature-size.mjs';

const abilityKeys = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const standard = [15, 14, 13, 12, 10, 8];
const pointCosts = [0, 1, 2, 3, 4, 5, 7, 9];
const recommendedBuy = [15, 15, 13, 12, 8, 8];
// Core PHB 2024 subclass names only; non-SRD subclass mechanics require table adjudication.
const coreSubclasses = {
  "barbarian": [
    "Path of the Berserker",
    "Path of the Wild Heart",
    "Path of the World Tree",
    "Path of the Zealot"
  ],
  "bard": [
    "College of Dance",
    "College of Glamour",
    "College of Lore",
    "College of Valor"
  ],
  "cleric": [
    "Life Domain",
    "Light Domain",
    "Trickery Domain",
    "War Domain"
  ],
  "druid": [
    "Circle of the Land",
    "Circle of the Moon",
    "Circle of the Sea",
    "Circle of the Stars"
  ],
  "fighter": [
    "Battle Master",
    "Champion",
    "Eldritch Knight",
    "Psi Warrior"
  ],
  "monk": [
    "Warrior of Mercy",
    "Warrior of Shadow",
    "Warrior of the Four Elements",
    "Warrior of the Open Hand"
  ],
  "paladin": [
    "Oath of Devotion",
    "Oath of Glory",
    "Oath of the Ancients",
    "Oath of Vengeance"
  ],
  "ranger": [
    "Beast Master",
    "Fey Wanderer",
    "Gloom Stalker",
    "Hunter"
  ],
  "rogue": [
    "Arcane Trickster",
    "Assassin",
    "Soulknife",
    "Thief"
  ],
  "sorcerer": [
    "Aberrant Sorcery",
    "Clockwork Sorcery",
    "Draconic Sorcery",
    "Wild Magic Sorcery"
  ],
  "warlock": [
    "Archfey Patron",
    "Celestial Patron",
    "Fiend Patron",
    "Great Old One Patron"
  ],
  "wizard": [
    "Abjurer",
    "Diviner",
    "Evoker",
    "Illusionist"
  ]
};
const stages = [
  ['origins', 'Origins'], ['appearance', 'Appearance'], ['abilities', 'Abilities'], ['training', 'Skills and proficiencies'], ['features', 'Traits and Class Features'],
  ['equipment', 'Equipment'], ['magic', 'Magic'], ['record', 'Journal'], ['review', 'Review'],
];
const appearanceTabs = [['body', 'Body'], ['clothing', 'Clothing'], ['hair', 'Hair'], ['face', 'Face']];
const appearanceViews = [['equipped', 'Equipped'], ['outfit', 'Outfit'], ['face', 'Face']];
const dragonbornOptionNames = {
  hairStyle: {
    bald: 'Smooth scales', short: 'Low crest', crop: 'Short spikes', mohawk: 'Tall ridge', swept: 'Backswept ridges',
    bun: 'Crown horns', long: 'Long frill', tied: 'Backward horn', braided: 'Paired crests',
  },
  facialHair: {
    none: 'Plain scales', stubble: 'Chin scales', mustache: 'Jaw fins', goatee: 'Chin spur',
    beard: 'Throat frill', 'braided-beard': 'Throat spurs',
  },
};
const backgroundChoices = {
  'artisans-tools': 'Artisan’s Tools',
  'musical-instruments': 'Musical Instrument',
  'gaming-sets': 'Gaming Set',
};
const holySymbols = ['emblem', 'amulet', 'reliquary'];
const languages = ['Common', 'Common Sign Language', 'Draconic', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc', 'Abyssal', 'Celestial', 'Deep Speech', 'Druidic', 'Infernal', 'Primordial', 'Sylvan', 'Thieves’ Cant', 'Undercommon'];
const damages = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
const armorTraining = ['light-armor', 'medium-armor', 'heavy-armor', 'all-armor', 'shields'];
const lineageDamageTypes = {
  black: 'acid', blue: 'lightning', brass: 'fire', bronze: 'lightning', copper: 'acid', gold: 'fire',
  green: 'poison', red: 'fire', silver: 'cold', white: 'cold', abyssal: 'poison', chthonic: 'necrotic', infernal: 'fire',
};
const toolCategories = new Set(['artisans-tools', 'musical-instruments', 'gaming-sets', 'other-tools']);
const alignments = ['Lawful Good', 'Neutral Good', 'Chaotic Good', 'Lawful Neutral', 'Neutral', 'Chaotic Neutral', 'Lawful Evil', 'Neutral Evil', 'Chaotic Evil', 'Unaligned'];
const recommendedSpells = {
  bard: ['vicious-mockery', 'minor-illusion', 'healing-word', 'heroism', 'charm-person', 'dissonant-whispers'],
  cleric: ['sacred-flame', 'guidance', 'thaumaturgy', 'bless', 'cure-wounds', 'healing-word', 'guiding-bolt'],
  druid: ['produce-flame', 'druidcraft', 'entangle', 'cure-wounds', 'goodberry', 'thunderwave'],
  paladin: ['bless', 'cure-wounds'],
  ranger: ['hunters-mark', 'cure-wounds'],
  sorcerer: ['fire-bolt', 'ray-of-frost', 'mage-hand', 'minor-illusion', 'magic-missile', 'shield'],
  warlock: ['eldritch-blast', 'minor-illusion', 'hex', 'detect-magic'],
  wizard: ['fire-bolt', 'mage-hand', 'ray-of-frost', 'magic-missile', 'mage-armor', 'shield', 'burning-hands', 'detect-magic', 'sleep'],
};
const sheetFields = [
  'name', 'pronouns', 'ancestryId', 'lineageId', 'backgroundId', 'alignment', 'age', 'color', 'size', 'miniature',
  'classLevels', 'xp', 'speciesName', 'backgroundName', 'className', 'abilityMethod', 'abilities', 'abilityBonuses',
  'hp', 'maxHp', 'temporaryHp', 'hitDiceUsed', 'exhaustion', 'heroicInspiration', 'deathSaves', 'overrides',
  'conditions', 'resistances', 'immunities', 'vulnerabilities', 'conditionImmunities', 'skillIds', 'expertiseIds',
  'skillBonuses', 'saveIds', 'saveBonuses', 'trainingIds', 'masteredWeaponIds', 'toolProficiencies',
  'otherProficiencies', 'languages', 'originFeatId', 'originFeatSpellList', 'featIds', 'customFeats', 'inventory', 'customItems', 'itemWeightOverrides', 'customItemWeights',
  'weaponId', 'armorId', 'shieldId', 'attunements', 'currencies', 'knownSpellIds', 'spellIds', 'customSpells', 'customSpellDefinitions',
  'autoSlots', 'slots', 'maxSlots', 'personality', 'ideals', 'bonds', 'flaws', 'appearance', 'backstory',
  'featureOverrides', 'customFeatures', 'senses', 'movement', 'characterNotes', 'resources',
];
const mergeFields = new Set(['abilities', 'overrides', 'currencies', 'slots', 'miniature']);
const trainingLabel = id => id.replaceAll('-', ' ').replace(/^./, letter => letter.toUpperCase());
const escape = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const signed = value => value >= 0 ? `+${value}` : String(value).replace('-', '−');
const modifier = score => Math.floor((Number(score) - 10) / 2);
const copy = value => structuredClone(value);
const lines = value => String(value ?? '').split('\n').map(entry => entry.trim()).filter(Boolean);
const select = (choices, current, blank) => (blank === undefined ? '' : row('', blank, current || ''))
  + choices.map(({ id, name }) => row(id, name, current)).join('');
const row = (value, label, current) => `<option value="${escape(value)}"${String(current) === String(value) ? ' selected' : ''}>${escape(label)}</option>`;
const field = (label, html, hint = '') => `<label class="wb-field"><span>${escape(label)}</span>${html}${hint ? `<small>${escape(hint)}</small>` : ''}</label>`;
const text = (key, value, max = 100, id = '', placeholder = '') => `<input data-bind="${key}" ${id ? `id="${id}" name="name"` : ''} value="${escape(value)}" maxlength="${max}" placeholder="${escape(placeholder)}">`;
const number = (key, value, minimum, maximum, placeholder = '', label = '') => `<input type="number" data-bind="${key}"${label ? ` aria-label="${escape(label)}"` : ''} value="${escape(value)}" min="${minimum}" max="${maximum}" placeholder="${escape(placeholder)}" inputmode="numeric">`;
const area = (key, value, max = 4000, placeholder = '') => `<textarea data-bind="${key}" maxlength="${max}" placeholder="${escape(placeholder)}">${escape(value)}</textarea>`;
const choice = (key, data, value, blank) => `<select data-bind="${key}">${select(data, value, blank)}</select>`;
const button = (label, command, value = '', extra = '') => `<button type="button" class="button ghost compact ${extra}" data-wb="${command}" data-id="${escape(value)}">${escape(label)}</button>`;
const toggle = (key, value, label) => `<label class="wb-toggle"><input type="checkbox" data-bind="${key}" ${value ? 'checked' : ''}><span>${escape(label)}</span></label>`;
const pill = (key, id, label, values) => `<label class="wb-pill"><input type="checkbox" data-list="${key}" value="${escape(id)}"${values?.includes(id) ? ' checked' : ''}><span>${escape(label)}</span></label>`;
const group = (heading, contents, description = '') => `<section class="wb-group"><h3>${escape(heading)} ${description ? helpIcon(heading, description) : ''}</h3>${contents}</section>`;
const grid = (html, className = '') => `<div class="wb-grid${className ? ` ${className}` : ''}">${html}</div>`;

export function characterWorkbench(dialog, { catalog, onSave }) {
  const content = dialog.querySelector('#workbench-content');
  const steps = dialog.querySelector('#workbench-steps');
  const warning = dialog.querySelector('[data-form-feedback]');
  const form = dialog.querySelector('form');
  let original;
  let startingHpDraft;
  let backgroundGrant;
  let classToolGrants;
  let levelUpMode=false, levelUpRevision=null;
  let customSubclassRows = new Set();
  let levelHpRoll;
  let initial;
  let draft;
  let step;
  let preview;
  let paintThumbnails;
  let appearanceTab = 'body';
  let appearanceView = 'equipped';
  let spellQuery = '';
  let customSpellDraft;
  let abilityRolls = [], rollAssignments = {};
  let spellGroup = 'class';
  let spellLevel = '';
  let busy = false;

  const deck = key => catalog[key] ?? [];
  const entry = (key, id) => deck(key).find(item => item.id === id);
  const mainClass = () => entry('classes', draft.classLevels[0].classId);
  const species = () => entry('ancestries', draft.ancestryId);
  const background = () => entry('backgrounds', draft.backgroundId);
  const backgroundToolCategory = () => background()?.toolChoice ?? background()?.gearChoice;
  const backgroundToolChoices = () => {
    const category = backgroundToolCategory();
    return category ? deck('items').filter(item => item.category === category) : [];
  };
  const level = () => draft.classLevels.reduce((sum, category) => sum + (Number(category.level) || 0), 0);
  const optionAt = category => entry('classes', category.classId)?.levels?.[(Number(category.level) || 1) - 1];
  const nameOf = (key, id) => entry(key, id)?.name ?? trainingLabel(id || '');
  const isEdit = () => Boolean(original);
  const abilityRange = () => isEdit() || draft.abilityMethod === 'manual' ? manualAbilityScoreRange
    : draft.abilityMethod === 'point-buy' ? [8, 15] : [3, 18];
  const fightingStyleClasses = classes => (classes ?? []).filter(c => (c.classId === 'fighter' && c.level >= 1) || (['paladin','ranger'].includes(c.classId) && c.level >= 2));
  const toolChoices = () => deck('items').filter(entry => toolCategories.has(entry.category)).map(item => item.name);
  const classTraining = entry => (entry?.proficiencies ?? []).map(id => deck('weapons').find(item => `${item.id}s` === id)?.id ?? id)
    .filter(id => armorTraining.includes(id) || ['simple-weapons', 'martial-weapons'].includes(id) || entry?.proficiencies.includes(`${id}s`) || Boolean(deck('weapons').find(item => item.id === id)));
  const classTools = entry => (entry?.proficiencies ?? []).filter(id => id === 'herbalism-kit' || id.startsWith('tool-')).map(id => nameOf('items', id.replace(/^tool-/, '')));
  const featureList = () => classProgressionFeatures(draft.classLevels, id => entry('classes', id));
  const featureSummary = () => (draft.overrideFeatures ? draft.featureOverrides : featureList()).join(' · ')
    || (draft.overrideFeatures ? 'No class features listed.' : 'Class features come from your selected levels.');

  function buildSpecs(actor) {
    const empty = {
      name: '', ancestryId: 'human', lineageId: '', backgroundId: 'soldier', classLevels: [{ classId: 'fighter', level: 1, subclassName: '' }],
      color: '#c9a35c', miniature: { ...DEFAULT_MINIATURE }, abilityMethod: 'standard', abilities: {}, abilityBonuses: {}, skillIds: [], saveIds: [],
      expertiseIds: [], languages: ['Common'], toolProficiencies: [], otherProficiencies: [], trainingIds: [],
      featIds: [], originFeatId: '', originFeatSpellList: '', masteredWeaponIds: [], customItems: [], itemWeightOverrides: {}, customItemWeights: {}, customSpells: [], customSpellDefinitions: [], customFeats: [],
      customFeatures: [], featureOverrides: [], overrideFeatures: false, overrides: {}, skillBonuses: {}, saveBonuses: {},
      inventory: [], knownSpellIds: [], spellIds: [], maxSlots: {}, slots: {}, autoSlots: true,
      currencies: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, attunements: [], conditions: [], resistances: [], immunities: [],
      vulnerabilities: [], conditionImmunities: [], heroicInspiration: false, exhaustion: 0, hitDiceUsed: 0,
      xp: 0, temporaryHp: 0, hp: null, maxHp: null, startingHpMethod: 'fixed', backgroundEquipment: 'gear', deathSaves: { successes: 0, failures: 0, stable: false, dead: false },
      customPact: false, autoSpellcasting: true, resources: [],
    };
    if (!actor) return empty;
    return {
      ...empty, ...copy(actor), color: actor.color ?? empty.color, miniature: { ...normalizeMiniature(actor.miniature, actor) },
      abilityMethod: 'manual', abilityBonuses: {},
      classLevels: copy(actor.classLevels ?? [{ classId: actor.classId, level: actor.level, subclassName: actor.subclassName ?? '' }]),
      knownSpellIds: [...(actor.knownSpellIds ?? actor.spellIds ?? [])], spellIds: [...(actor.spellIds ?? [])],
      overrides: copy(actor.sheetOverrides ?? {}), autoSlots: !actor.slotMaximums,
      autoSpellcasting: !spellOverrideKeys.some(key => actor.sheetOverrides?.[key] != null),
      trainingIds: [...(actor.trainingIds ?? classTraining(entry('classes', actor.classId)))],
      toolProficiencies: [...(actor.toolProficiencies ?? [...new Set([...(entry('backgrounds', actor.backgroundId)?.tools ?? []).map(id => nameOf('items', id)), ...classTools(entry('classes', actor.classId))])])],
      currencies: { ...empty.currencies, ...actor.currencies, gp: actor.gold ?? 0 },
      overrideFeatures: Boolean(actor.featureOverrides), featureOverrides: [...(actor.featureOverrides ?? actor.featureNames ?? [])],
      customPact: Boolean(actor.pactOverride),
    };
  }

  function starterSpells() {
    const known = new Set(draft.knownSpellIds.filter(isCustomSpellId));
    const prepared = new Set(draft.spellIds.filter(isCustomSpellId));
    for (const category of draft.classLevels) {
      const options = optionAt(category);
      const max = Math.max(0, ...Object.keys(options?.slots ?? {}).map(Number));
      const classOptions = deck('spells').filter(spell => spell.classes.includes(category.classId) && spell.level <= max);
      const order = recommendedSpells[category.classId] ?? [];
      const priority = [...classOptions].sort((a, b) => (order.includes(a.id) ? order.indexOf(a.id) : 1000) - (order.includes(b.id) ? order.indexOf(b.id) : 1000)
        || a.level - b.level || a.name.localeCompare(b.name));
      const cantrips = priority.filter(spell => !spell.level).slice(0, options?.cantripsKnown ?? 0);
      const spells = priority.filter(spell => spell.level > 0);
      const prepareCount = options?.preparedSpells ?? 0;
      const book = category.classId === 'wizard' ? 6 + Math.max(0, category.level - 1) * 2 : prepareCount;
      for (const spell of [...cantrips, ...spells.slice(0, Math.max(book, prepareCount))]) known.add(spell.id);
      for (const spell of [...cantrips, ...spells.slice(0, prepareCount)]) prepared.add(spell.id);
    }
    draft.knownSpellIds = [...new Set([...known, ...draft.knownSpellIds.filter(isCustomSpellId)])];
    draft.spellIds = [...new Set([...prepared, ...draft.spellIds.filter(isCustomSpellId)])];
  }

  function assignClassScores(scores = standard) {
    draft.abilities = Object.fromEntries((mainClass()?.recommended?.abilities ?? abilityKeys).map((id, index) => [id, scores[index]]));
  }

  function assignBackgroundBonuses() {
    const options = background()?.abilityOptions ?? [];
    const picked = (mainClass()?.recommended?.abilities ?? abilityKeys).filter(id => options.includes(id));
    draft.abilityBonuses = picked.length ? { [picked[0]]: 2, [picked[1]]: 1 } : {};
  }

  function applyTraining() {
    const klass = mainClass();
    const recommended = klass?.recommended;
    draft.saveIds = [...(klass?.savingThrows ?? [])];
    draft.trainingIds = classTraining(klass);
    classToolGrants = replaceDefaults('toolProficiencies', classToolGrants, classTools(klass));
    const qualified = deck('weapons').filter(item => item.mastery &&
      (draft.trainingIds.includes(`${item.group}-weapons`) || draft.trainingIds.includes(item.id)));
    const ordered = [...new Set([recommended?.weaponId, 'dagger', 'quarterstaff', 'shortbow', ...qualified.map(item => item.id)])];
    draft.masteredWeaponIds = ordered.filter(id => qualified.some(item => item.id === id)).slice(0, optionAt(draft.classLevels[0])?.masteriesKnown ?? 0);
  }

  function applyKit() {
    const kit = mainClass()?.recommended ?? {};
    draft.inventory = [...(kit.inventory ?? []), ...backgroundGrant.gear];
    draft.weaponId = kit.weaponId ?? 'unarmed-strike';
    draft.armorId = kit.armorId ?? 'unarmored';
    draft.shieldId = kit.shieldId ?? null;
  }

  function loadDefaults() {
    if (draft.abilityMethod === 'standard') assignClassScores();
    applyTraining();
    applyKit();
  }

  function replaceDefaults(field, previous, defaults) {
    const values = draft[field].filter(value => !previous.includes(value));
    const additions = [...new Set(defaults)].filter(value => !values.includes(value));
    draft[field] = [...values, ...additions];
    return additions;
  }

  function applyBackgroundTools() {
    const ids = [...(background()?.tools ?? [])];
    if (background()?.toolChoice && draft.backgroundTool) ids.push(draft.backgroundTool);
    backgroundGrant.tools = replaceDefaults('toolProficiencies', backgroundGrant.tools, ids.map(id => nameOf('items', id)));
  }

  function removeInventoryItem(id) {
    const index = draft.inventory.lastIndexOf(id);
    if (index !== -1) draft.inventory.splice(index, 1);
  }

  function applyBackgroundEquipment() {
    for (const id of backgroundGrant.gear) removeInventoryItem(id);
    const gold = Math.max(0, (draft.currencies.gp ?? 0) - backgroundGrant.gold);
    const origin = background();
    const gear = origin?.gear && draft.backgroundEquipment === 'gear'
      ? [...origin.gear, draft.backgroundTool, origin.holySymbol ? draft.backgroundHolySymbol : null].filter(Boolean) : [];
    backgroundGrant.gear = gear;
    backgroundGrant.gold = origin?.gear ? draft.backgroundEquipment === 'coins' ? 50 : origin.gold : 0;
    draft.inventory.push(...gear);
    draft.currencies.gp = gold + backgroundGrant.gold;
    if (!draft.inventory.includes(draft.weaponId)) draft.weaponId = 'unarmed-strike';
    if (!draft.inventory.includes(draft.armorId)) draft.armorId = 'unarmored';
    if (!draft.inventory.includes(draft.shieldId)) draft.shieldId = null;
    draft.attunements = draft.attunements.filter(id => draft.inventory.includes(id));
  }

  function applyBackground() {
    backgroundGrant.configured = true;
    draft.backgroundEquipment = 'gear';
    draft.backgroundTool = backgroundToolChoices()[0]?.id;
    draft.backgroundHolySymbol = 'emblem';
    if (!isEdit()) assignBackgroundBonuses();
    backgroundGrant.skills = replaceDefaults('skillIds', backgroundGrant.skills, background()?.skills ?? []);
    draft.expertiseIds = draft.expertiseIds.filter(id => draft.skillIds.includes(id));
    applyBackgroundTools();
    draft.originFeatId = background()?.featId ?? '';
    draft.originFeatSpellList = background()?.spellList ?? '';
    applyBackgroundEquipment();
  }

  function replaceBackgroundItem(previous, next) {
    const index = backgroundGrant.gear.indexOf(previous);
    if (index === -1) return;
    removeInventoryItem(previous);
    backgroundGrant.gear[index] = next;
    draft.inventory.push(next);
  }

  function show(actor, section = 'origins', options = {}) {
    if (!deck('classes').length) return;
    original = actor ?? null;
    draft = buildSpecs(original);
    backgroundGrant = { configured: false, gear: [], gold: 0, skills: [], tools: [] };
    classToolGrants = [];
    customSubclassRows = new Set();
    levelHpRoll = undefined;
    abilityRolls = []; rollAssignments = {};
    startingHpDraft = undefined;
    if (!actor) {
      loadDefaults();
      applyBackground();
    }
    initial = original ? payload() : null;
    levelUpMode=Boolean(actor&&options.levelUp);levelUpRevision=options.revision??null;
    if (levelUpMode) {
      draft.classLevels[0].level++;
      draft.levelHpMethod = 'fixed';
      updateLevelHealth();
    }
    step = levelUpMode ? 'review' : section;
    appearanceTab = 'body';
    appearanceView = 'equipped';
    spellQuery = '';
    customSpellDraft = null;
    spellGroup = actor && !levelUpMode ? 'known' : 'class';
    spellLevel = '';
    busy = false;
    preview?.resetView();
    render();
    if (!dialog.open) dialog.showModal();
    (section === 'abilities' ? dialog.querySelector('[data-bind="hp"]')
      : section === 'appearance' ? content : dialog.querySelector('#wb-name'))?.focus();
  }

  function subclassField(category, index) {
    if (category.level < 3 && !category.subclassName) return '<span></span>';
    const definition = entry('classes',category.classId);
    const names = [...new Set([...(coreSubclasses[category.classId] ?? []), ...(definition?.subclasses ?? [])])].sort();
    const custom = customSubclassRows.has(index) || Boolean(category.subclassName && !names.includes(category.subclassName));
    return '<div class="wb-subclass-choice">'+field('Subclass', '<select data-subclass-row="'+index+'">'+select([...names.map(name=>({id:name,name:name+' · manual rules'})),{id:'__custom__',name:'Custom subclass'}],custom?'__custom__':category.subclassName,'Choose a subclass')+'</select>')
      + (custom ? field('Custom subclass name',text('classLevels.'+index+'.subclassName',category.subclassName,100)) : '')+'</div>';
  }

  function origins() {
    const lineages = species()?.subspecies ?? [];
    const sizes = speciesSizes(species()?.size);
    const selectedSize = sizes.includes(draft.size) ? draft.size : sizes.at(-1);
    const classes = draft.classLevels.map((category, index) => {
      const definition = entry('classes', category.classId);
      const disabled = draft.classLevels.filter((_, row) => index !== row).map(item => item.classId);
      const candidates = deck('classes').filter(item => !disabled.includes(item.id));
      return `<div class="wb-class-row">
        ${field(index ? 'Additional class' : 'Class', choice(`classLevels.${index}.classId`, candidates, category.classId))}
        ${field('Level', number(`classLevels.${index}.level`, category.level, 1, 20))}
        ${subclassField(category,index)}
        ${index ? button('Remove', 'remove-class', index) : '<span></span>'}
      </div>`;
    }).join('');
    return [
      group('Identity', grid([
        field('Character name', text('name', draft.name, 60, 'wb-name', 'Enter a name')),
        field('Pronouns', text('pronouns', draft.pronouns, 40)),
        field('Species', choice('ancestryId', deck('ancestries'), draft.ancestryId)),
        lineages.length ? field('Lineage or ancestry', choice('lineageId', lineages, draft.lineageId, 'Choose a lineage')) : '',
        field('Background', choice('backgroundId', background() ? deck('backgrounds')
          : [...deck('backgrounds'), { id: draft.backgroundId, name: draft.backgroundName || trainingLabel(draft.backgroundId) }], draft.backgroundId)),
        backgroundGrant.configured && background()?.gear ? field('Background equipment', choice('backgroundEquipment', [
          { id: 'gear', name: `Equipment package and ${background().gold} gp` },
          { id: 'coins', name: 'Take 50 gp instead' },
        ], draft.backgroundEquipment), 'Edit or remove the starting items and coins in Equipment.') : '',
        backgroundGrant.configured && backgroundToolCategory() && (background()?.toolChoice || draft.backgroundEquipment === 'gear')
          ? field(backgroundChoices[backgroundToolCategory()], choice('backgroundTool', backgroundToolChoices(), draft.backgroundTool)) : '',
        backgroundGrant.configured && background()?.holySymbol && draft.backgroundEquipment === 'gear'
          ? field('Holy Symbol', choice('backgroundHolySymbol', holySymbols.map(id => entry('items', id)), draft.backgroundHolySymbol)) : '',
        field('Alignment', choice('alignment', alignments.map(id => ({ id, name: id })), draft.alignment, 'Unspecified')),
        field('Age', text('age', draft.age, 60)),
        field('Size', !isEdit() && sizes.length > 1 ? choice('size', sizes.map(size => ({ id: size, name: size })), selectedSize)
          : `<output>${escape(isEdit() ? draft.size ?? selectedSize : selectedSize)}</output>`),
      ].join('')), [draft.backgroundId === 'custom' ? 'Choose the background bonuses, training, origin feat and equipment for your table.' : '', ...(species()?.traits ?? [])].filter(Boolean).join(' · ')),
      group('Class and progression', `${levelUpMode?'<p class="wb-note">Choose exactly one additional level, either in an existing class or a new multiclass entry. Keep existing subclasses; choose a new subclass when eligible. Ask your DM about prerequisites and milestone approval.</p>':''}${classes}${button('Add another class', 'add-class')}${grid(field('Experience points', number('xp', draft.xp, 0, 1000000000)) + field('Total level', `<output data-wb-total-level>${level()}</output>`))}`,
        'Class features and spell slots follow your level choices. Subclass rules use table adjudication.'),
      group('Custom names', grid(
        field('Species name on sheet', text('speciesName', draft.speciesName, 60)) +
        field('Background name on sheet', text('backgroundName', draft.backgroundName, 60)) +
        field('Class name on sheet', text('className', draft.className, 60)))),
    ].join('');
  }

  function miniatureChoices(label, key) {
    const names = draft.ancestryId === 'dragonborn' ? dragonbornOptionNames[key] : undefined;
    return `<fieldset class="wb-miniature-options" data-style-picker="${key}">
      <legend>${label}</legend>
      <div class="wb-miniature-tiles">${MINIATURE_OPTIONS[key].map(({ id, name }) => `<label class="wb-miniature-tile">
        <input class="wb-miniature-radio" type="radio" name="wb-style-${key}" data-bind="miniature.${key}" value="${id}"${draft.miniature[key] === id ? ' checked' : ''}>
        <canvas data-miniature-option="${key}" data-value="${id}" aria-hidden="true"></canvas>
        <span>${names?.[id] ?? name}</span>
      </label>`).join('')}</div>
    </fieldset>`;
  }

  function miniaturePalette(label, key, palette = key) {
    const binding = key === 'color' ? key : `miniature.${key}`;
    const value = (key === 'color' ? draft.color : draft.miniature[key]).toLowerCase();
    return `<fieldset class="wb-miniature-options">
      <legend>${label}</legend>
      <div class="wb-miniature-palette">
        ${MINIATURE_PALETTES[palette].map(({ id, name }) => `<label class="wb-miniature-swatch" style="--swatch: ${id}" title="${name}">
          <input class="wb-miniature-radio" type="radio" name="wb-palette-${key}" data-bind="${binding}" data-wb-swatch="${key}" value="${id}" aria-label="${name}"${value === id ? ' checked' : ''}>
        </label>`).join('')}
        <label class="wb-miniature-custom-color">
          <input type="color" data-bind="${binding}" data-wb-custom-color="${key}" value="${escape(value)}" aria-label="Custom ${label.toLowerCase()}">
          <span>Custom</span>
        </label>
      </div>
    </fieldset>`;
  }

  function appearance() {
    const { miniature, ancestryId } = draft;
    const dragonborn = ancestryId === 'dragonborn';
    const panels = {
      body: `<div class="wb-miniature-stature">
        <label for="wb-miniature-height">Height</label><output for="wb-miniature-height" class="wb-miniature-height"></output>
        <input type="range" id="wb-miniature-height" data-bind="miniature.height" min="${MINIATURE_HEIGHT.min}" max="${MINIATURE_HEIGHT.max}" value="${miniature.height}">
      </div>
      ${miniatureChoices('Frame size', 'frame')}
      ${miniatureChoices('Body type', 'build')}
      ${miniaturePalette(dragonborn ? 'Scale color' : 'Skin tone', 'skinTone', dragonborn ? 'scales' : 'skinTone')}`,
      clothing: miniatureChoices('Clothing style', 'outfit') + miniaturePalette('Clothing color', 'color')
        + toggle('miniature.showHelmet', miniature.showHelmet, 'Show equipped helmet'),
      hair: miniatureChoices(dragonborn ? 'Crest style' : 'Hairstyle', 'hairStyle')
        + miniaturePalette(dragonborn ? 'Crest color' : 'Hair color', 'hairColor'),
      face: miniatureChoices(dragonborn ? 'Jaw details' : 'Facial hair', 'facialHair') + miniatureChoices('Face details', 'headDetail')
        + miniaturePalette('Eye color', 'eyeColor'),
    };
    return `<div class="wb-miniature-layout">
      <div class="wb-miniature-view">
        <div class="wb-miniature-view-header">
          <strong>${escape(species()?.name ?? 'Human')}</strong>
          <div class="wb-miniature-modes" role="group" aria-label="Preview view">${appearanceViews.map(([id, name]) =>
            `<button type="button" data-wb="miniature-view" data-id="${id}" aria-pressed="${id === appearanceView}">${name}</button>`).join('')}</div>
        </div>
        <div class="wb-miniature-surface"></div>
        <div class="wb-miniature-rotation" role="group" aria-label="Preview rotation">
          ${button('Turn left', 'turn-miniature', -1)}
          ${button('Turn right', 'turn-miniature', 1)}
        </div>
        <p class="wb-miniature-helmet-note" data-wb-helmet-note hidden>Helmet hidden for this view.</p>
      </div>
      <div class="wb-miniature-fields">
        <div class="wb-miniature-tabs" role="tablist" aria-label="Miniature details">${appearanceTabs.map(([id, name]) =>
          `<button type="button" role="tab" id="wb-miniature-tab-${id}" aria-controls="wb-miniature-panel-${id}" aria-selected="${id === appearanceTab}"
            tabindex="${id === appearanceTab ? 0 : -1}" data-wb="miniature-tab" data-id="${id}">${id === 'hair' && dragonborn ? 'Crest' : name}</button>`).join('')}</div>
        ${appearanceTabs.map(([id]) => `<div class="wb-miniature-panel" id="wb-miniature-panel-${id}" role="tabpanel"
          aria-labelledby="wb-miniature-tab-${id}"${id === appearanceTab ? '' : ' hidden'}>${panels[id]}</div>`).join('')}
        ${button('Restore defaults', 'reset-miniature')}
      </div>
    </div>`;
  }

  function refreshMiniature() {
    const surface = content.querySelector('.wb-miniature-surface');
    if (!surface) return;
    const { name, color, miniature, armorId, weaponId, shieldId, ancestryId, lineageId } = draft;
    preview ??= createMiniaturePreview();
    if (preview.canvas.parentElement !== surface) surface.append(preview.canvas);
    const height = formatMiniatureHeight(miniature.height);
    content.querySelector('.wb-miniature-height').textContent = height;
    content.querySelector('#wb-miniature-height').setAttribute('aria-valuetext', height);
    content.querySelector('[data-wb-helmet-note]').hidden = appearanceView !== 'face' || !miniature.showHelmet || !armorHasHelmet(armorId);
    const twoHanded = entry('weapons', weaponId)?.properties?.includes('two-handed');
    const actor = { kind: 'player', name, color, miniature, armorId, weaponId, ancestryId, lineageId, shieldId: twoHanded ? null : shieldId };
    preview.setView(appearanceView);
    preview.update(actor);

    const panel = content.querySelector(`#wb-miniature-panel-${appearanceTab}`);
    for (const swatch of panel.querySelectorAll('[data-wb-swatch]')) {
      const key = swatch.dataset.wbSwatch;
      swatch.checked = (key === 'color' ? color : miniature[key]).toLowerCase() === swatch.value;
    }
    for (const custom of panel.querySelectorAll('[data-wb-custom-color]')) {
      const key = custom.dataset.wbCustomColor;
      const value = (key === 'color' ? color : miniature[key]).toLowerCase();
      if (custom.value !== value) custom.value = value;
    }
    paintThumbnails ??= createMiniatureThumbnails();
    const tiles = [...panel.querySelectorAll('[data-miniature-option]')].map(canvas =>
      ({ canvas, field: canvas.dataset.miniatureOption, value: canvas.dataset.value }));
    paintThumbnails(actor, tiles);
  }

  function setMiniatureView(view) {
    appearanceView = view;
    for (const mode of content.querySelectorAll('[data-wb="miniature-view"]')) {
      mode.setAttribute('aria-pressed', String(mode.dataset.id === appearanceView));
    }
    refreshMiniature();
  }

  function setMiniatureTab(tab) {
    appearanceTab = tab;
    for (const [id] of appearanceTabs) {
      const active = id === tab;
      const button = content.querySelector(`#wb-miniature-tab-${id}`);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      content.querySelector(`#wb-miniature-panel-${id}`).hidden = !active;
    }
    content.scrollTop = 0;
    setMiniatureView({ body: 'equipped', clothing: 'outfit', hair: 'face', face: 'face' }[tab]);
  }

  function rolledScoresActive() { return !isEdit() && draft.abilityMethod === 'rolled'; }

  function rollPool() {
    const assigned = Object.values(rollAssignments).length;
    if (!abilityRolls.length) return helpIcon('rolling ability scores', 'Roll six sets of four six-sided dice. The lowest die in each set is discarded. Assign each result once.');
    return '<div class="wb-roll-pool">'+abilityRolls.map((roll,index)=>{
      const ability = abilityKeys.find(id=>rollAssignments[id]===index);
      return '<div class="wb-roll-card"><div class="wb-roll-heading"><span>Roll '+(index+1)+'</span><strong>'+roll.total+'</strong></div><div class="wb-roll-dice">'+roll.dice.map((die,i)=>'<span class="wb-roll-die'+(i===roll.dropped?' dropped':'')+'" aria-label="'+die+(i===roll.dropped?' discarded':' kept')+'">'+die+'</span>').join('')+'</div><small>'+(ability?escape(nameOf('abilities',ability)):'Unassigned')+'</small></div>';
    }).join('')+'</div><p class="wb-note">'+assigned+' / 6 rolls assigned. Crossed-out dice are discarded. Each roll can be used once, including identical totals.</p>';
  }

  function rolledAbilityField(id, name) {
    const selected = rollAssignments[id];
    return field(name, '<select data-roll-ability="'+escape(id)+'" aria-label="Assign roll to '+escape(name)+'"'+(!abilityRolls.length?' disabled':'')+'><option value="">Choose a roll</option>'+abilityRolls.map((roll,index)=>{
      const used = abilityKeys.some(other=>other!==id&&rollAssignments[other]===index);
      return '<option value="'+index+'"'+(index===selected?' selected':'')+(used?' disabled':'')+'>Roll '+(index+1)+' · '+roll.total+(used?' (assigned)':'')+'</option>';
    }).join('')+'</select>');
  }

  function startingHpKey() {
    return JSON.stringify(draft.classLevels.map(({ classId, level }) => [classId, level]));
  }

  function draftHitDice() {
    return startingHitDice(draft.classLevels, id => entry('classes', id));
  }

  function validStartingRolls() {
    return startingHpDraft?.key === startingHpKey() ? startingHpDraft.rolls : undefined;
  }

  function startingHealth() {
    const rolled = draft.startingHpMethod === 'rolled';
    const dice = draftHitDice();
    const rolls = rolled ? (dice.length === 1 ? [] : validStartingRolls()) : undefined;
    if (rolled && !rolls) return null;
    return startingHp(dice, Number.isInteger(draft.abilities.con) ? finalScore('con') : null,
      draft.ancestryId === 'dwarf', rolls);
  }

  function hpChoice() {
    const dice = draftHitDice();
    const rolls = draft.startingHpMethod === 'rolled' ? validStartingRolls() : undefined;
    return field('Starting HP', choice('startingHpMethod', [
      { id: 'fixed', name: 'Class average' }, { id: 'rolled', name: 'Roll Hit Dice' },
    ], draft.startingHpMethod)) + (draft.startingHpMethod === 'rolled'
      ? (dice.length > 1 ? button(rolls ? 'Reroll starting HP' : 'Roll starting HP', 'roll-starting-hp') : '')
      : '') + '<div data-starting-health></div>';
  }

  function startingHealthSummary() {
    const dice = draftHitDice();
    if (!dice.length) return '<p class="wb-note">Choose valid class levels to calculate HP.</p>';
    const rolled = draft.startingHpMethod === 'rolled';
    const result = startingHealth();
    if (!result) return '<p class="wb-note">Assign Constitution and roll any remaining Hit Dice to calculate starting HP.</p>';
    return `<p class="wb-note"><strong>${result.total} maximum HP</strong> · CON ${signed(result.modifier)} per level${result.ancestryBonus ? ' · Dwarf +1 per level' : ''}</p>
      <div class="wb-roll-pool wb-hp-roll-pool">${dice.map((sides, index) => `<div class="wb-roll-card"><div class="wb-roll-heading"><span>Level ${index + 1}</span>
      <small>${index === 0 ? 'Maximum' : rolled ? 'Rolled' : 'Fixed'}</small></div><div class="wb-roll-dice"><span class="wb-roll-die"
      aria-label="d${sides} result ${result.faces[index]}">${result.faces[index]}</span><small>d${sides} · +${result.gains[index]} HP</small></div></div>`).join('')}</div>`;
  }

  function scores() {
    const focus = isEdit() ? '' : `<div class="wb-tools">
      ${field('Score method', choice('abilityMethod', [['standard', 'Standard array'], ['point-buy', '27-point buy'], ['rolled', 'Rolled'], ['manual', 'Manual']].map(([id, name]) => ({ id, name })), draft.abilityMethod))}
      ${button(draft.abilityMethod === 'rolled' ? (abilityRolls.length ? 'Reroll all six' : 'Roll six scores (4d6)') : draft.abilityMethod === 'point-buy' ? 'Recommended 27 points' : 'Recommended array', 'ability-default')}
      <span id="wb-budget" class="wb-note"></span></div>`;
    const range = abilityRange();
    const abilities = deck('abilities').map(({ id, name }) => `<div class="wb-ability">
      ${rolledScoresActive() ? rolledAbilityField(id,name) : field(name, number(`abilities.${id}`, draft.abilities[id], ...range))}
      <small data-wb-ability="${id}"></small>
    </div>`).join('');
    const bonuses = !isEdit() ? group('Background ability bonuses', grid((background()?.abilityOptions ?? []).map(id =>
      field(nameOf('abilities', id), choice(`abilityBonuses.${id}`, [0, 1, 2].map(value => ({ id: value, name: signed(value) })), draft.abilityBonuses[id] ?? 0))).join('')),
    'Assign +2 and +1 to two scores or +1 to three scores.') : '';

    return group('Ability scores', focus + (rolledScoresActive() ? rollPool() : '') + `<div class="wb-ability-grid">${abilities}</div>`,
      !isEdit() && draft.abilityMethod === 'manual' ? 'Enter scores from 0 to 30. Background bonuses can raise a score up to 30.' : '') + bonuses
      + group('Health and resources', (!isEdit() ? hpChoice() : '') + (levelUpMode?button('Suggest fixed HP for selected class','level-hp')+'<p class="wb-note">Use the suggested fixed increase or enter your DM-approved rolled result. Review spell choices, feats, resources and custom overrides before saving.</p>':'')+grid(
        field('Current HP', number('hp', draft.hp, 0, 2000, isEdit() ? '' : 'Full')) +
        field('Maximum HP', number('maxHp', draft.maxHp, 1, 2000, isEdit() ? '' : 'Calculated HP')) +
        field('Temporary HP', number('temporaryHp', draft.temporaryHp, 0, 1000)) +
        field('Hit dice spent', number('hitDiceUsed', draft.hitDiceUsed, 0, 20)) +
        field('Exhaustion', number('exhaustion', draft.exhaustion, 0, 6)) +
        (isEdit() ? toggle('heroicInspiration', draft.heroicInspiration, 'Heroic inspiration') : ''), 'wb-health-grid') +
        grid(field('Death save successes', number('deathSaves.successes', draft.deathSaves.successes, 0, 3)) +
          field('Death save failures', number('deathSaves.failures', draft.deathSaves.failures, 0, 3)) +
          toggle('deathSaves.stable', draft.deathSaves.stable, 'Stable at 0 HP') +
          toggle('deathSaves.dead', draft.deathSaves.dead, 'Dead'), 'wb-health-grid'))
      + group('Combat overrides', grid([
        ['ac', 'Armor Class', 0, 60], ['speed', 'Walking speed (ft)', 0, 200], ['swimSpeed', 'Swimming speed (ft)', 0, 200], ['proficiency', 'Proficiency bonus', 0, 20],
        ['initiative', 'Initiative modifier', -40, 60], ['attacksPerAction', 'Attacks per action', 1, 12],
      ].map(([id, name, min, max]) => field(name, number(`overrides.${id}`, draft.overrides[id], min, max, id === 'proficiency' ? String(2+Math.floor((level()-1)/4))+' (auto)' : 'Automatic'))).join('')),
      'Leave a field blank to use the value from your class, abilities, and equipment.')
      + group('Conditions and damage defenses', `<div class="wb-pills">${deck('conditions').filter(item => item.id !== 'exhaustion').map(item => pill('conditions', item.id, item.name, draft.conditions)).join('')}</div>`
        + [['resistances', 'Damage resistances'], ['immunities', 'Damage immunities'], ['vulnerabilities', 'Damage vulnerabilities']].map(([id, label]) =>
          `<details class="wb-drawer"><summary>${label}</summary><div class="wb-pills">${damages.map(type => pill(id, type, trainingLabel(type), draft[id])).join('')}</div></details>`).join('')
        + `<details class="wb-drawer"><summary>Condition immunities</summary><div class="wb-pills">${deck('conditions').map(item => pill('conditionImmunities', item.id, item.name, draft.conditionImmunities)).join('')}</div></details>`);
  }

  function training() {
    const klass = mainClass();
    const backgroundSkills = (background()?.skills ?? []).map(id => nameOf('skills', id));
    const speciesNote = draft.ancestryId === 'human' ? ' Human: choose one additional skill.' : draft.ancestryId === 'elf' ? ' Elf: choose Insight, Perception or Survival.' : '';
    const suggestion = !isEdit() && klass?.skillOptions ? `${klass.name} chooses ${klass.recommended.skills.length} from ${klass.skillOptions.length === deck('skills').length
      ? 'any skills' : klass.skillOptions.map(id => nameOf('skills', id)).join(', ')}. Background skills: ${backgroundSkills.join(', ') || 'choose according to your background' }.${speciesNote} Select your proficiencies yourself.` : '';
    const skillRows = deck('skills').map(skill => `<div class="wb-training-row">
      <span>${escape(skill.name)} <small>${skill.ability.toUpperCase()}</small></span>
      ${pill('skillIds', skill.id, 'Proficient', draft.skillIds)}
      ${pill('expertiseIds', skill.id, 'Expertise', draft.expertiseIds)}
      ${field(`${skill.name} override`, number(`skillBonuses.${skill.id}`, draft.skillBonuses[skill.id], -30, 60, 'Auto'))}
    </div>`).join('');
    return group('Skills', `<div class="wb-training-table">${skillRows}</div>`, suggestion)
      + group('Saving throws', `<table class="wb-save-table">
        <thead><tr><th scope="col">Ability</th><th scope="col">Proficient</th><th scope="col">Override</th></tr></thead>
        <tbody>${deck('abilities').map(({ id, name }) => `<tr>
          <th scope="row">${escape(name)}</th>
          <td><input type="checkbox" data-list="saveIds" value="${id}" aria-label="${escape(name)} save proficiency"${draft.saveIds.includes(id) ? ' checked' : ''}></td>
          <td>${number(`saveBonuses.${id}`, draft.saveBonuses[id], -30, 60, 'Auto', `${name} save modifier override`)}</td>
        </tr>`).join('')}</tbody></table>`)
      + group('Armor and weapon training', `<div class="wb-pills">${[...armorTraining, 'simple-weapons', 'martial-weapons'].map(id =>
        pill('trainingIds', id, trainingLabel(id), draft.trainingIds)).join('')}</div>
        <details class="wb-drawer"><summary>Individual weapons</summary><div class="wb-pills">${deck('weapons').filter(weapon => weapon.id !== 'unarmed-strike').map(item => pill('trainingIds', item.id, item.name, draft.trainingIds)).join('')}</div></details>
        <details class="wb-drawer"><summary>Weapon masteries</summary><div class="wb-pills">${deck('weapons').filter(item => item.mastery).map(item =>
          pill('masteredWeaponIds', item.id, `${item.name} · ${nameOf('masteries', item.mastery)}`, draft.masteredWeaponIds)).join('')}</div></details>`)
      + group('Tools and languages', `<details class="wb-drawer"><summary>Tool proficiencies</summary><div class="wb-pills">${toolChoices().map(name => pill('toolProficiencies', name, name, draft.toolProficiencies)).join('')}</div></details>`
        + grid(field('Custom tools', area('customTools', draft.toolProficiencies.filter(name => !toolChoices().includes(name)).join('\n'), 2500, 'One per line'))
          + field('Other proficiencies', area('otherProficiencies', draft.otherProficiencies.join('\n'), 2500, 'One per line')))
        + `<div class="wb-pills">${languages.map(id => pill('languages', id, id, draft.languages)).join('')}</div>`
        + field('Additional languages', area('extraLanguages', draft.languages.filter(id => !languages.includes(id)).join('\n'), 1500, 'One per line')));

  }

  function equippedOptions(key, choices, fallback) {
    const carried = new Set(draft.inventory);
    return field({ weaponId: 'Equipped weapon', armorId: 'Worn armor', shieldId: 'Shield' }[key],
      choice(key, choices.filter(item => carried.has(item.id)), draft[key], fallback));
  }

  function customEntryRows(key) {
    return draft[key].map((value, index) => '<div class="wb-item"><span>' + escape(value) + '</span>' + button('Remove', 'custom-remove', key + ':' + index) + '</div>').join('');
  }

  function customItemForm() {
    return grid(field('Item name', '<input id="wb-custom-name" maxlength="85" placeholder="Item name">')
      + field('Quantity', '<input id="wb-custom-quantity" type="number" min="1" max="999" value="1">')
      + field('Weight per item (lb)', '<input id="wb-custom-weight" type="number" min="0" max="100000" step="any" value="0">'))
      + button('Add custom item', 'custom-add', 'customItems');
  }

  function catalogWeight(id) {
    return entry('weapons', id)?.weight ?? entry('armor', id)?.weight ?? entry('items', id)?.weight ?? 0;
  }

  function weightField(kind, key, name, weight) {
    return '<label class="wb-item-weight"><span class="wb-item-weight-unit">lb each</span><input type="number" min="0" max="100000" step="any" data-weight-kind="' + kind + '" data-weight-key="' + escape(key) + '" aria-label="' + escape(name + ' weight per item in pounds') + '" value="' + escape(weight) + '"></label>';
  }

  function inventoryRow(name, count, weight, kind, key, actionId) {
    return '<div class="wb-item wb-inventory-item"><span>' + escape(name) + (kind === 'custom' ? ' <small>Custom</small>' : '') + '</span>' + weightField(kind, key, name, weight) + '<small class="wb-item-quantity">×' + count + '</small>' + button('Add one', kind === 'custom' ? 'custom-item-add-one' : 'item-add', actionId) + button('Remove one', kind === 'custom' ? 'custom-item-remove-one' : 'item-remove', actionId) + '</div>';
  }

  function inventoryRows() {
    const counts = new Map();
    for (const id of draft.inventory) counts.set(id, (counts.get(id) ?? 0) + 1);
    const normal = [...counts.entries()].map(([id, count]) => inventoryRow(nameOf('items', id), count, itemWeight(draft, id, catalogWeight(id)), 'catalog', id, id));
    const custom = draft.customItems.map((value, index) => {
      const { name, quantity } = parseCustomItem(value);
      return inventoryRow(name, quantity, customItemWeight(draft, name), 'custom', customItemKey(name), index);
    });
    return [...normal, ...custom].join('') || '<p class="wb-note">No equipment yet.</p>';
  }

  function equipment() {
    const equipment = deck('items').map(item => ({ ...item, note: item.cost ? `${item.cost.quantity} ${item.cost.unit}` : item.rarity }));
    return group('Equipment and inventory',
      `<div class="wb-tools">${button('Load class kit', 'kit')}${button('Clear inventory', 'kit-clear')}</div>`
      + `${helpIcon('item weight', 'Edit the weight per item in pounds. Clear a weight to restore its default. Custom items default to 0 lb.')}<div id="wb-inventory" class="wb-list">${inventoryRows()}</div>`
      + `${catalogField('Find equipment', 'equipmentItem', equipment, { blank: 'Choose item', category: equipmentCategory, fieldClass: 'wb-field' })}
        <div class="wb-tools">${button('Add equipment', 'item-add-selected')}</div>`
      + customItemForm())
      + group('Equipped items', `<div id="wb-equipped" class="wb-grid">${equipmentFields()}</div>
        <details class="wb-drawer"><summary>Attunement</summary><div id="wb-attunements" class="wb-pills">${attunementFields()}</div></details>`)
      + group('Coin purse', grid(['cp', 'sp', 'ep', 'gp', 'pp'].map(id => field(id.toUpperCase(), number(`currencies.${id}`, draft.currencies[id], 0, 100000000))).join('')));
  }

  function equipmentFields() {
    return equippedOptions('weaponId', deck('weapons').filter(item => item.id !== 'unarmed-strike'), 'Unarmed')
      + equippedOptions('armorId', deck('armor').filter(item => item.group !== 'shield' && item.id !== 'unarmored'), 'Unarmored')
      + equippedOptions('shieldId', deck('armor').filter(item => item.group === 'shield'), 'No shield');
  }

  function attunementFields() {
    return [...new Set(draft.inventory)].map(id => pill('attunements', id, nameOf('items', id), draft.attunements)).join('');
  }

  function allowedSpell(spell) {
    return draft.classLevels.some(category => {
      const cap = Math.max(0, ...Object.keys(optionAt(category)?.slots ?? {}).map(Number));
      return spell.classes.includes(category.classId) && spell.level <= cap;
    });
  }

  function spellOptions() {
    const query = spellQuery.toLowerCase().trim();
    const spells = [...deck('spells'), ...draft.customSpellDefinitions].filter(spell => {
      if (spellLevel !== '' && spell.level !== Number(spellLevel)) return false;
      if (spellGroup === 'known' && !draft.knownSpellIds.includes(spell.id)) return false;
      if (spellGroup === 'class' && !isCustomSpellId(spell.id) && !allowedSpell(spell)) return false;
      return !query || `${spell.name} ${spell.school}`.toLowerCase().includes(query);
    }).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
    const levels = new Map();
    for (const spell of spells) {
      if (!levels.has(spell.level)) levels.set(spell.level, []);
      levels.get(spell.level).push(`<div class="wb-spell-entry"><div class="wb-spell"><span>${escape(spell.name)}<small>${escape(trainingLabel(spell.school))}${isCustomSpellId(spell.id) ? ' · Custom' : ''}${spell.ritual ? ' · Ritual' : ''}${spell.concentration ? ' · Concentration' : ''}</small></span>
        ${pill('knownSpellIds', spell.id, 'Known', draft.knownSpellIds)}${pill('spellIds', spell.id, 'Prepared', draft.spellIds)}</div>${spellDetailsMarkup(customSpellFor(draft, spell.id) ?? spell)}</div>`);
    }
    return [...levels].map(([level, rows], index) => `<details class="wb-drawer spell-level-drawer"${query || spellGroup !== 'all' || spellLevel !== '' || index === 0 ? ' open' : ''}>
      <summary>${level ? `Level ${level}` : 'Cantrips'}</summary>${rows.join('')}</details>`).join('')
      || '<p class="wb-note">No spells in this view. You can change the class or level filter.</p>';
  }

  function autoMaximums() {
    const ordinary = draft.classLevels.filter(category => category.classId !== 'warlock' && entry('classes', category.classId)?.spellAbility);
    if (ordinary.length === 1) return optionAt(ordinary[0])?.slots ?? {};
    const combined = ordinary.reduce((sum, category) => sum + (['paladin', 'ranger'].includes(category.classId) ? Math.ceil(category.level / 2) : category.level), 0);
    return entry('classes', 'wizard')?.levels?.[combined - 1]?.slots ?? {};
  }

  function autoPact() {
    const warlock = draft.classLevels.find(entry => entry.classId === 'warlock');
    const [level, max] = Object.entries(warlock ? optionAt(warlock)?.slots ?? {} : {})[0] ?? [1, 0];
    return max ? { level: Number(level), max, current: max } : null;
  }

  function customSpellEditor() {
    const spell = customSpellDraft;
    if (!spell) {
      return draft.customSpellDefinitions.length < customSpellLimit ? button('New custom spell', 'custom-spell-new')
        : `<p class="wb-note">This character has ${customSpellLimit} custom spells. Remove one to create another.</p>`;
    }
    const options = values => values.map(value => ({ id: value, name: trainingLabel(String(value)) }));
    const pairs = values => values.map(([id, name]) => ({ id, name }));
    const picker = (key, label, values, value = spell[key]) => field(label, `<select data-custom-spell="${key}">${select(values, value)}</select>`);
    const input = (key, label, max, value = spell[key]) => field(label, `<input data-custom-spell="${key}" maxlength="${max}" value="${escape(value)}">`);
    const numberField = (key, label, minimum, maximum, hint = '', value = spell[key], step = 1) => field(label,
      `<input type="number" data-custom-spell="${key}" min="${minimum}" max="${maximum}" step="${step}" value="${escape(value)}" placeholder="${escape(hint)}">`);
    const check = (key, label, checked) => `<label class="wb-toggle"><input type="checkbox" data-custom-spell="${key}"${checked ? ' checked' : ''}><span>${escape(label)}</span></label>`;
    const { type, ongoing } = spell;
    const area = spell.target === 'area' ? spell.area : undefined;
    const directional = customSpellAreaIsDirectional(area?.type);
    const zone = ongoing.kind === 'zone';
    const timed = ongoing.kind === 'condition';
    const reaction = spell.castingTime === '1 Reaction';
    const material = spell.materialRequirement;
    const zeroDamage = timed && type === 'save';
    const ongoingChoices = [['', 'Instantaneous'], ['condition', 'Timed condition'], ...(area ? [['zone', 'Persistent area']] : [])];
    return grid(input('name', 'Spell name', 60)
      + picker('level', 'Level', pairs(Array.from({ length: 10 }, (_, level) => [level, level ? `Level ${level}` : 'Cantrip'])))
      + picker('school', 'School', options(customSpellSchools))
      + picker('castingTime', 'Casting time', pairs([['1 Action', '1 Action'], ['1 Bonus Action', '1 Bonus Action'],
        ...(!area ? [['1 Reaction', '1 Reaction']] : [])]))
      + (reaction ? picker('reactionTrigger', 'Reaction trigger', pairs(customReactionTriggers))
        + (spell.target === 'self' ? numberField('triggerRange', 'Trigger range (ft)', 5, 300) : '') : '')
      + (spell.level && !reaction ? check('ritual', 'Can cast as a ritual (+10 minutes)', spell.ritual) : '')
      + picker('target', 'Target', pairs(customSpellTargets.filter(([id]) => !reaction || id !== 'area')))
      + (area ? picker('area.type', 'Shape', pairs(customSpellAreaShapes), area.type)
        + numberField('area.size', `${customSpellAreaSizeLabel(area.type)} (ft)`, 5, 60, '', area.size, 5)
        + (area.type === 'line' ? numberField('area.width', 'Line width (ft)', 5, 30, '', area.width, 5) : '') : '')
      + (spell.target === 'self' || directional ? '' : numberField('range', 'Range (ft)', 5, 300))
      + (spell.target === 'self' || area || reaction ? '' : numberField('targetCount', 'Maximum targets', 1, customSpellTargetLimit))
      + picker('type', 'Effect', pairs(area ? customSpellEffects.filter(([id]) => id === 'save') : customSpellEffects))
      + (type === 'manual' ? '' : picker('ongoing.kind', 'Ongoing effect', pairs(ongoingChoices), ongoing.kind))
      + (zone || timed ? numberField('ongoing.rounds', 'Duration (rounds)', 1, customSpellDurationLimit, '', ongoing.rounds)
        + picker('ongoing.condition', zone ? 'Condition while inside' : 'Condition',
          [...(zone ? [{ id: '', name: 'None' }] : [{ id: '', name: 'Choose a condition' }]), ...options(customSpellConditions)], ongoing.condition) : '')
      + (zone ? check('ongoing.difficult', 'Difficult terrain', ongoing.difficult) : '')
      + (type === 'attack' ? picker('attackMode', 'Attack mode', options(['melee', 'ranged'])) : '')
      + (type === 'save' && (!zone || ongoing.condition) ? picker('save', 'Saving throw ability', deck('abilities'))
        + numberField('fixedDc', 'Fixed save DC', 1, 40, 'Use caster’s DC')
        + (!zone ? picker('saveSuccess', 'On a successful save', pairs([['none', 'No damage'], ['half', 'Half damage']])) : '') : '')
      + (type === 'manual' || zone ? '' : numberField('diceCount', zeroDamage ? 'Dice count (0 for condition only)' : 'Dice count', zeroDamage ? 0 : 1, 12)
        + picker('die', 'Die size', pairs(customSpellDice.map(die => [die, `d${die}`])))
          + numberField('modifier', 'Flat modifier', -20, 40)
          + (spell.level ? numberField('upcastDice', 'Extra dice per slot level', 0, 4) : '')
          + (type === 'heal' ? check('addModifier', 'Add spellcasting ability modifier', spell.addModifier)
            : picker('damageType', 'Damage type', options(customSpellDamageTypes))))
      + picker('animation', 'Animation', pairs(customSpellAnimations.map(value => [value, value === 'auto' ? 'Automatic' : trainingLabel(value)]))))
      + `<div class="wb-tools">${[['V', 'Verbal'], ['S', 'Somatic'], ['M', 'Material']].map(([key, label]) => check(key, label, spell.components.includes(key))).join('')}
        ${check('concentration', 'Requires concentration', spell.concentration)}</div>`
      + (spell.components.includes('M') ? input('material', 'Material notes', 180)
        + check('enforceMaterials', 'Check materials in inventory', spell.enforceMaterials)
        + (spell.enforceMaterials ? grid(input('materialRequirement.name', 'Exact inventory name (optional for ordinary materials)', 100, material.name)
          + numberField('materialRequirement.quantity', 'Quantity', 1, 100, '', material.quantity)
          + numberField('materialRequirement.costGp', 'Value per component (gp)', 0, 1000000, '', material.costGp)
          + check('materialRequirement.consumed', 'Consume on casting', material.consumed)) : '') : '')
      + field('Description', `<textarea data-custom-spell="description" maxlength="1600">${escape(spell.description)}</textarea>`)
      + `<div class="wb-tools">${button('Apply spell', 'custom-spell-apply')}${button('Cancel spell edit', 'custom-spell-cancel')}</div>`;
  }

  function customSpellbook() {
    const rows = draft.customSpellDefinitions.map(spell => `<div class="wb-item"><span>${escape(spell.name)} <small>${escape(spell.level ? `Level ${spell.level}` : 'Cantrip')}</small></span>
      ${customSpellDraft ? '' : button('Edit spell', 'custom-spell-edit', spell.id) + button('Remove spell', 'custom-spell-remove', spell.id)}</div>`).join('');
    const legacy = draft.customSpells.length ? `<details class="wb-drawer"><summary>Legacy manual spell notes</summary>
      <div class="wb-list">${customEntryRows('customSpells')}</div></details>` : '';
    return group('Custom spells', `<div class="wb-list">${rows}</div>${customSpellEditor()}${legacy}`,
      'New spells start known and prepared. Use the spellbook below to change preparation, then save the sheet. Check the definition with your DM.');
  }

  function editCustomSpell(command, id) {
    if (command === 'custom-spell-new' || command === 'custom-spell-edit') {
      const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
      const definition = draft.customSpellDefinitions.find(spell => spell.id === id);
      customSpellDraft = { id: 'custom-spell-' + hex, name: '', level: 0, type: 'attack', school: 'evocation', castingTime: '1 Action',
        target: 'enemy', targetCount: 1, range: 60, components: ['V', 'S'], concentration: false, animation: 'auto', description: '', material: '',
        diceCount: 1, die: 6, modifier: 0, upcastDice: 0, addModifier: false, damageType: 'force', attackMode: 'ranged',
        save: 'dex', saveSuccess: 'half', fixedDc: null, ...copy(definition) };
      customSpellDraft.reactionTrigger ??= 'damaged';
      customSpellDraft.triggerRange ??= 60;
      customSpellDraft.enforceMaterials = !definition || Boolean(definition.materialRequirement);
      customSpellDraft.materialRequirement = { name: '', quantity: 1, costGp: 0, consumed: false, ...definition?.materialRequirement };
      customSpellDraft.area = { type: 'sphere', size: 15, width: 5, ...customSpellDraft.area };
      customSpellDraft.ongoing = { kind: '', rounds: 10, difficult: true, condition: '', ...customSpellDraft.ongoing };
      if (!customSpellDraft.range) customSpellDraft.range = 60;
    } else if (command === 'custom-spell-cancel') customSpellDraft = null;
    else if (command === 'custom-spell-remove') {
      draft.customSpellDefinitions = draft.customSpellDefinitions.filter(spell => spell.id !== id);
      for (const key of ['knownSpellIds', 'spellIds']) draft[key] = draft[key].filter(spellId => spellId !== id);
      if (customSpellDraft?.id === id) customSpellDraft = null;
    } else if (command === 'custom-spell-apply' && customSpellDraft) {
      let spell;
      try {
        const { target, ongoing } = customSpellDraft;
        const { castingTime, components, enforceMaterials, materialRequirement, ritual, level } = customSpellDraft;
        const reaction = castingTime === '1 Reaction';
        spell = normalizeCustomSpell({ ...customSpellDraft, ongoing: ongoing.kind ? ongoing : undefined,
          ritual: Boolean(ritual && level && !reaction),
          materialRequirement: components.includes('M') && enforceMaterials ? materialRequirement : undefined,
          ...(['self', 'area'].includes(target) || reaction ? { targetCount: 1 } : {}) });
      }
      catch (error) { warning.textContent = error.message; return; }
      const index = draft.customSpellDefinitions.findIndex(entry => entry.id === spell.id);
      if (index >= 0) draft.customSpellDefinitions[index] = spell;
      else {
        draft.customSpellDefinitions.push(spell);
        draft.knownSpellIds.push(spell.id);
        draft.spellIds.push(spell.id);
      }
      customSpellDraft = null;
    }
    render(true);
    if (['custom-spell-new', 'custom-spell-edit'].includes(command)) content.querySelector('[data-custom-spell="name"]')?.focus();
  }

  function castingStats(automatic = draft.autoSpellcasting) {
    return spellcastingPreview({ classes: draft.classLevels, catalog: deck('classes'),
      scores: Object.fromEntries(abilityKeys.map(id => [id, finalScore(id)])),
      overrides: draft.overrides, automatic });
  }

  function castingFields() {
    const stats = castingStats();
    const labels = spellStatsLabel(stats);
    const automatic = draft.autoSpellcasting;
    return grid(
      field('Casting ability', automatic ? '<output>'+escape(labels.ability)+'</output>' : choice('overrides.spellAbility', deck('abilities'), stats.ability, 'None / automatic')) +
      field('Spell attack', automatic ? '<output>'+escape(labels.attack)+'</output>' : number('overrides.spellAttack', stats.attack, -30, 60)) +
      field('Spell save DC', automatic ? '<output>'+escape(labels.dc)+'</output>' : number('overrides.spellSaveDc', stats.dc, 0, 60)));
  }

  function magic() {
    const counters = draft.classLevels.map(category => {
      const options = optionAt(category);
      return options?.preparedSpells ? `${nameOf('classes', category.classId)} level ${category.level} · ${options.cantripsKnown ?? 0} cantrips · ${options.preparedSpells} prepared` : '';
    }).filter(Boolean);
    const slots = draft.autoSlots ? autoMaximums() : draft.maxSlots;
    const automaticPact = autoPact();
    const pact = draft.customPact ? draft.pactMagic : automaticPact && { ...automaticPact, current: draft.pactMagic?.current ?? automaticPact.current };
    return customSpellbook() + group('Spellbook and preparation', `<div class="wb-tools">${button('Suggested spells', 'spell-default')}<span id="wb-magic-count" class="wb-note"></span></div>
      ${counters.length ? `<p class="wb-note">${escape(counters.join(' · '))}</p>` : ''}
      ${grid(field('List', `<select id="wb-spell-filter">${select([{ id: 'class', name: 'Class and level' }, { id: 'known', name: 'Known' }, { id: 'all', name: 'All spells' }], spellGroup)}</select>`)
      + field('Spell level', `<select id="wb-level-filter">${select(Array.from({ length: 10 }, (_, index) => ({ id: index, name: index ? `Level ${index}` : 'Cantrip' })), spellLevel, 'All levels')}</select>`))}
      ${field('Find a spell', `<input id="wb-spell-query" type="search" value="${escape(spellQuery)}" placeholder="Healing Word, Fire Bolt…">`)}
      <div id="wb-spell-results" class="wb-list wb-search">${spellOptions()}</div>`)
      + group('Spellcasting statistics', toggle('autoSpellcasting', draft.autoSpellcasting, 'Calculate spellcasting statistics automatically') + castingFields())
      + group('Spell slots', `${toggle('autoSlots', draft.autoSlots, 'Calculate slot maximums from classes')}
        <div class="wb-slot-grid">${Array.from({ length: 9 }, (_, index) => index + 1).map(slot =>
          `<div><strong>Level ${slot}</strong>
          ${field('Remaining', number(`slots.${slot}`, draft.slots[slot] ?? slots[slot] ?? 0, 0, 30))}
          ${draft.autoSlots ? `<small>Maximum ${slots[slot] ?? 0}</small>` : field('Maximum', number(`maxSlots.${slot}`, slots[slot] ?? 0, 0, 30))}</div>`).join('')}</div>
        ${toggle('customPact', draft.customPact, 'Override Pact Magic slots')}
        ${pact && (draft.customPact || pact.max) ? grid(
          field('Pact slot level', draft.customPact ? number('pactMagic.level', pact.level, 1, 9) : `<output>${pact.level}</output>`) +
          field('Pact slots maximum', draft.customPact ? number('pactMagic.max', pact.max, 0, 30) : `<output>${pact.max}</output>`) +
          field('Pact slots remaining', number('pactMagic.current', pact.current, 0, 30))) : ''}`);
  }

  function featTable(items, mode) {
    const abilities = { 'ability-score-improvement': 'Any +2 or two +1', grappler: 'STR or DEX +1',
      'boon-of-irresistible-offense': 'STR or DEX +1', 'boon-of-spell-recall': 'INT, WIS or CHA +1' };
    const prerequisites = { grappler: 'Level 4; STR or DEX 13+', 'boon-of-spell-recall': 'Level 19; Spellcasting' };
    const rows = items.slice().sort((a,b) => a.name.localeCompare(b.name)).map(feat => {
      const requirement = feat.prerequisite ?? prerequisites[feat.id] ?? ({ origin: 'None', general: 'Level 4', 'epic-boon': 'Level 19', 'fighting-style': 'Fighting Style feature' }[feat.type] ?? 'See rules');
      const ability = feat.ability ?? abilities[feat.id] ?? (feat.type === 'epic-boon' ? 'Any +1' : '—');
      return '<tr><td><input type="checkbox" data-list="featIds" value="' + escape(feat.id) + '" aria-label="Select ' + escape(feat.name) + '"' + (draft.featIds.includes(feat.id) ? ' checked' : '') + (mode === 'origin' && draft.originFeatId === feat.id ? ' disabled checked' : '') + '></td><td>' + escape(feat.name) + (mode === 'origin' && draft.originFeatId === feat.id ? ' (background)' : '') + '</td><td>' + escape(ability) + '</td><td>' + escape(requirement) + '</td><td>' + escape(feat.support ?? 'Manual') + '</td><td>' + escape(feat.source ?? 'SRD 5.2.1') + '</td></tr>';
    }).join('');
    return '<div class="wb-feat-scroll"><table class="wb-feat-table"><thead><tr><th scope="col">Select</th><th scope="col">Name</th><th scope="col">Ability</th><th scope="col">Prerequisite</th><th scope="col">Effect support</th><th scope="col">Source</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function features() {
    const resources = draft.resources.map((resource, index) => `<div class="wb-class-row">
      ${field('Resource', text(`resources.${index}.name`, resource.name, 80, '', 'Rage, Focus Points, charges…'))}
      ${field('Remaining', number(`resources.${index}.current`, resource.current, 0, 1000))}
      ${field('Rest recovery', choice(`resources.${index}.shortRestRecovery`, [{ id: 'manual', name: 'Manual' }, { id: 'one', name: 'Recover one per short rest' }, { id: 'all', name: 'Refill on short rest' }], resource.shortRestRecovery ?? 'manual'))}
      ${field('Maximum', number(`resources.${index}.max`, resource.max, 0, 1000))}
      ${button('Remove', 'remove-resource', index)}
    </div>`).join('');
    const styles = deck('feats').filter(feat => feat.type === 'fighting-style');
    const eligible = fightingStyleClasses(draft.classLevels);
    const originFeats = deck('feats').filter(feat => feat.type === 'origin');
    return (eligible.length ? group('Fighting style', '<p class="wb-note">' + escape(eligible.map(c => nameOf('classes', c.classId)).join(', ')) + ' · Select your class fighting style here.</p>' + featTable(styles, 'style')) : '')
      + group('Origin feats', field('Background origin feat', choice('originFeatId', originFeats, draft.originFeatId, 'None')) + (draft.originFeatId === 'magic-initiate'
        ? field('Magic Initiate spell list', choice('originFeatSpellList', ['cleric', 'druid', 'wizard'].map(id => entry('classes', id)),
          draft.originFeatSpellList, 'Choose a class'), 'Choose the feat’s spells in Magic.') : '') + featTable(originFeats, 'origin'), 'Background origin feat is recorded separately. Select additional origin feats in the table (for example, the Human bonus feat).')
      + group('Feats', featTable(deck('feats').filter(feat => feat.type === 'general'), 'general') + field('Custom feats', area('customFeats', draft.customFeats.join('\n'), 2500, 'One per line')), 'Prerequisites are displayed for table review; the builder permits house-rule choices.')
      + group('Epic boons', featTable(deck('feats').filter(feat => feat.type === 'epic-boon'), 'general'))
      + group('Class features and other traits', `<p class="wb-note" data-wb-feature-summary>${escape(featureSummary())}</p>
        ${toggle('overrideFeatures', draft.overrideFeatures, 'Edit the class feature list')}
        ${draft.overrideFeatures ? field('Class features', area('featureOverrides', draft.featureOverrides.join('\n'), 4000, 'One feature per line')) : ''}
        ${field('Additional features', area('customFeatures', draft.customFeatures.join('\n'), 4000, 'One feature or house rule per line'))}
        ${grid(field('Senses', text('senses', draft.senses, 250)) + field('Other movement speeds', text('movement', draft.movement, 250)))}`)
      + group('Resource counters', resources + button('Add resource', 'add-resource'), 'Track feature uses, item charges, or resources specific to your campaign. Counters are manual unless you choose a short-rest recovery rule; configured counters refill on a long rest.');
  }

  function record() {
    return group('Biography', grid(
      field('Personality', area('personality', draft.personality, 1200)) +
      field('Ideals', area('ideals', draft.ideals, 1200)) +
      field('Bonds', area('bonds', draft.bonds, 1200)) +
      field('Flaws', area('flaws', draft.flaws, 1200)) +
      field('Appearance notes', area('appearance', draft.appearance, 1500))) +
      field('Backstory', area('backstory', draft.backstory, 6000)))
      + group('Notes', field('Character notes', area('characterNotes', draft.characterNotes, 5000)));
  }

  function levelHealth() {
    if (draft.levelHpMethod === 'manual' || (draft.levelHpMethod === 'rolled' && levelHpRoll === undefined)) return null;
    const definition = entry('classes', levelGain(original, draft.classLevels));
    return levelHp(original, definition, draft.abilities.con, draft.levelHpMethod === 'rolled' ? levelHpRoll : undefined);
  }

  function updateLevelHealth() {
    if (draft.levelHpMethod === 'manual') return;
    const health = levelHealth();
    draft.maxHp = health?.maxHp ?? null;
    draft.hp = health?.hp ?? null;
  }

  function levelHealthFields(definition) {
    const method = draft.levelHpMethod;
    const health = levelHealth();
    const options = [
      { id: 'fixed', name: 'Class average' }, { id: 'rolled', name: 'Roll Hit Die' }, { id: 'manual', name: 'Manual override' },
    ];
    const manual = grid(field('Maximum HP', number('maxHp', draft.maxHp, 1, 2000))
      + field('Current HP', number('hp', draft.hp, 0, 2000)));
    const rollButton = method === 'rolled' ? button(levelHpRoll === undefined ? `Roll d${definition.hitDie}` : `Reroll d${definition.hitDie}`, 'roll-level-hp') : '';
    const breakdown = health ? `<div class="wb-level-hp-result">
      <span class="wb-roll-die" aria-label="d${health.sides} result ${health.face}">${health.face}</span>
      <div class="wb-level-hp-details">
        <strong>+${health.gain} HP this level</strong>
        <p class="wb-note">${method === 'rolled' ? 'd' + health.sides + ' roll' : 'd' + health.sides + ' average'} · ${signed(health.modifier)} CON${health.ancestryBonus ? ' · +1 Dwarf' : ''}</p>
      </div>
      ${rollButton}
    </div>
    ${health.previousAdjustment ? `<p class="wb-note">${signed(health.previousAdjustment)} HP from the Constitution change across previous levels.</p>` : ''}`
      : rollButton + '<p class="wb-note">Roll the selected class Hit Die to calculate your new HP.</p>';
    return field('HP method', choice('levelHpMethod', options, method)) + (method === 'manual' ? manual : breakdown);
  }

  function levelUpPage() {
    const before = original.classLevels ?? [{classId:original.classId,level:original.level,subclassName:original.subclassName??''}];
    const gained = levelGain(original,draft.classLevels);
    const index = draft.classLevels.findIndex(row=>row.classId===gained);
    const current = draft.classLevels[index];
    const definition = entry('classes',gained);
    const old = before.find(row=>row.classId===gained);
    const previousLevel = old?.level ?? 0;
    const previous = definition?.levels?.[previousLevel-1] ?? {};
    const next = definition?.levels?.[(current?.level??1)-1] ?? {};
    const grants = current ? classLevelFeatures(current, definition) : [];
    const proficiency = draft.overrides.proficiency ?? 2+Math.floor((level()-1)/4);
    const attacks = draft.overrides.attacksPerAction ?? 1+Math.max(0,...draft.classLevels.map(c=>c.classId==='fighter'&&c.level>=11 ? (c.level>=20?3:2) : Number(['barbarian','fighter','monk','paladin','ranger'].includes(c.classId)&&c.level>=5)));
    const attacksRow = attacks !== (original.attacksPerAction??1);
    const choices = [...before.map(row=>({id:row.classId,name:nameOf('classes',row.classId)+' '+row.level+' → '+(row.level+1)})),
      ...deck('classes').filter(c=>!before.some(row=>row.classId===c.id)).map(c=>({id:c.id,name:'Multiclass: '+c.name+' 1'}))];
    const summary = (name,from,to) => '<div><span>'+escape(name)+'</span><strong data-level-stat="'+escape(name)+'">'+escape(from)+' → '+escape(to)+'</strong></div>';
    const slots = draft.autoSlots ? autoMaximums() : draft.maxSlots;
    const pact = draft.customPact ? draft.pactMagic : autoPact();
    const slotRows = Array.from({length:9},(_,i)=>i+1).filter(i=>(original.maxSlots?.[i]??0)!==(slots?.[i]??0)).map(i=>summary('Level '+i+' spell slots',original.maxSlots?.[i]??0,slots?.[i]??0)).join('');
    const pactRow = (pact?.max??0)!==(original.pactMagic?.max??0)||(pact?.level??0)!==(original.pactMagic?.level??0) ? summary('Pact slots',(original.pactMagic?.max??0)+' at level '+(original.pactMagic?.level??0),(pact?.max??0)+' at level '+(pact?.level??0)) : '';
    const oldResources = new Map(featureResources(original).map(row=>[row.id,row]));
    const resourceRows = featureResources({...original,classLevels:draft.classLevels,abilities:draft.abilities}).filter(row=>row.max!==(oldResources.get(row.id)?.max??0)).map(row=>summary(row.name+' maximum uses',oldResources.get(row.id)?.max??0,row.max)).join('');
    const featOpportunity = grants.some(name=>/ability score improvement|epic boon/i.test(name));
    const caster = Boolean(definition?.spellAbility);
    const featuresText = grants.length ? grants.map(name=>'<li>'+escape(name)+'</li>').join('') : '<li>No additional named class features in the catalogue.</li>';
    return group('Advancement',field('Class to advance','<select data-level-class>'+select(choices,gained)+'</select>','Changing the class to advance resets the unsaved advancement choices.')+
      '<div class="wb-review">'+summary('Character level',original.level,level())+summary('Class level',previousLevel,current?.level??1)+summary('Proficiency bonus',signed(original.proficiency??2),signed(proficiency))+summary('Maximum HP',original.maxHp,draft.maxHp??'—')+summary('Current HP',original.hp,draft.hp??'—')+(attacksRow?summary('Attacks per action',original.attacksPerAction??1,attacks):'')+slotRows+pactRow+resourceRows+'</div>')+
      group('Hit points', levelHealthFields(definition), 'Use the selected class Hit Die, even when adding a new class. Choose Manual override for DM-adjudicated bonuses.')+
      group('New class features','<ul class="wb-level-features">'+featuresText+'</ul>'
        + (grants.includes(sculptSpells.name) ? `<p class="wb-note">${escape(sculptSpells.guidance)}</p>` : ''),'Listed features follow the class progression. Some require manual adjudication.')+
      (current && current.level>=3 && !old?.subclassName ? group('Choose subclass',subclassField(current,index)) : '')+
      (featOpportunity ? group('Feat or ability score improvement',featTable(deck('feats').filter(f=>f.type===(current.level>=19?'epic-boon':'general')||(current.level>=19&&f.type==='general')),'general')+grid(abilityKeys.map(id=>field(nameOf('abilities',id),number('abilities.'+id,draft.abilities[id],...manualAbilityScoreRange))).join('')),'Choose your eligible feat or adjust the ability scores according to the chosen feat. Rules and choice budgets remain DM-reviewed.') : '')+
      (grants.some(name=>/Fighting Style/i.test(name)) ? group('Fighting style',featTable(deck('feats').filter(f=>f.type==='fighting-style'),'style')) : '')+
      ((next.masteriesKnown??0)>(previous.masteriesKnown??0) ? group('Weapon masteries','<div class="wb-pills">'+deck('weapons').filter(w=>w.mastery).map(w=>pill('masteredWeaponIds',w.id,w.name,draft.masteredWeaponIds)).join('')+'</div>','Choose '+next.masteriesKnown+' masteries in total.') : '')+
      (grants.some(name=>/Expertise|Scholar|Deft Explorer/i.test(name)) ? group('Expertise choices','<div class="wb-pills">'+deck('skills').filter(sk=>draft.skillIds.includes(sk.id)).map(sk=>pill('expertiseIds',sk.id,sk.name,draft.expertiseIds)).join('')+'</div>','Select any new eligible expertise with your DM.') : '')+
      (caster ? group('Spell choices','<p class="wb-note">'+escape((next.cantripsKnown??0)+' class cantrips · '+(next.preparedSpells??0)+' prepared spells'+(gained==='wizard'?' · add two Wizard spellbook spells per gained Wizard level':''))+'</p>'+
        field('Find a spell','<input id="wb-spell-query" type="search" value="'+escape(spellQuery)+'" placeholder="Find a spell">')+
        grid(field('List','<select id="wb-spell-filter">'+select([{id:'class',name:'Class and level'},{id:'known',name:'Known'},{id:'all',name:'All spells'}],spellGroup)+'</select>')+field('Spell level','<select id="wb-level-filter">'+select(Array.from({length:10},(_,i)=>({id:i,name:i?'Level '+i:'Cantrip'})),spellLevel,'All levels')+'</select>'))+
        '<div id="wb-spell-results" class="wb-list wb-search">'+spellOptions()+'</div><p id="wb-magic-count" class="wb-note"></p>','Existing spells are retained. Select additional spells yourself; the game does not automatically learn them.') : '')+
      group('Review', '<p class="wb-note">Choose <strong>Confirm level up</strong> in the footer to save these changes.</p>', 'Equipment, biography, miniature and unrelated sheet settings remain unchanged.');
  }

  function review() {
    const origin = [draft.speciesName || species()?.name, draft.backgroundName || background()?.name].filter(Boolean).join(' · ');
    const classSummary = draft.classLevels.map(category =>
      `${nameOf('classes', category.classId)} ${category.level}${category.subclassName ? ` (${category.subclassName})` : ''}`).join(' / ');
    const maximum = draft.maxHp ?? startingHealth()?.total;
    const outfit = MINIATURE_OPTIONS.outfit.find(option => option.id === draft.miniature.outfit)?.name;
    return group(draft.name || 'Unnamed character', `<div class="wb-review">
      <div><span>Classes</span><strong>${escape(classSummary)}</strong></div>
      ${levelUpMode?`<div><span>Level</span><strong>${original.level} → ${level()}</strong></div><div><span>Maximum HP</span><strong>${original.maxHp} → ${draft.maxHp}</strong></div><div><span>Current HP</span><strong>${original.hp} → ${draft.hp}</strong></div><div><span>Feats</span><strong>${escape(draft.featIds.map(id=>nameOf('feats',id)).join(', ')||'None')}</strong></div><div><span>Resource counters</span><strong>${escape(draft.resources.map(r=>r.name+' '+r.current+'/'+r.max).join(', ')||'None')}</strong></div>`:''}
      <div><span>Origin</span><strong>${escape(origin)}</strong></div>
      ${!isEdit() ? `<div><span>Starting HP</span><strong>${maximum ?? 'Complete HP choices'}${maximum ? ` · ${draft.maxHp != null ? 'Manual maximum' : draft.startingHpMethod === 'rolled' ? 'Rolled' : 'Class average'}` : ''}</strong></div>` : ''}
      <div><span>Miniature</span><strong>${escape(`${formatMiniatureHeight(draft.miniature.height)} · ${outfit}`)}</strong></div>
      <div><span>Proficiency bonus</span><strong>${signed(draft.overrides.proficiency ?? 2+Math.floor((level()-1)/4))}</strong></div>
      <div><span>Ability scores</span><strong>${abilityKeys.map(id => `${id.toUpperCase()} ${finalScore(id)}`).join(' · ')}</strong></div>
      <div><span>Skills and proficiencies</span><strong>${escape(draft.skillIds.map(id => nameOf('skills', id)).join(', ') || 'None')}</strong></div>
      <div><span>Feats and fighting styles</span><strong>${escape([...new Set([draft.originFeatId, ...draft.featIds].filter(Boolean))].map(id => nameOf('feats', id)).join(', ') || 'None')}</strong></div>
      <div><span>Equipment</span><strong>${draft.inventory.length} ${draft.inventory.length === 1 ? 'item' : 'items'} · ${draft.currencies.gp || 0} gp</strong></div>
      <div><span>Magic</span><strong>${draft.knownSpellIds.length} known · ${draft.spellIds.length} prepared</strong></div>
    </div>${!isEdit() && draft.maxHp == null && draft.startingHpMethod === 'rolled' ? startingHealthSummary() : ''}`);
  }

  const panels = { origins, appearance, abilities: scores, training, features, equipment, magic, record, review };

  function render(restoreFocus = false) {
    // Don't carry a new fighting style selection into an ineligible class.
    // Preserve previously saved house-rule styles when editing an unchanged class.
    const originalClasses = original?.classLevels ?? (original ? [{ classId: original.classId, level: original.level }] : []);
    if (!fightingStyleClasses(draft.classLevels).length && (!original || fightingStyleClasses(originalClasses).length)) {
      draft.featIds = draft.featIds.filter(id => entry('feats', id)?.type !== 'fighting-style');
    }
    const index = stages.findIndex(([id]) => id === step);
    const current = document.activeElement?.dataset.bind;
    dialog.querySelector('#workbench-title').textContent = levelUpMode ? 'Level up · '+draft.name : isEdit() ? draft.name || 'Character sheet' : 'Create character';
    dialog.dataset.stage = step;
    dialog.toggleAttribute('data-level-up', levelUpMode);
    steps.hidden = levelUpMode;
    steps.innerHTML = stages.map(([id, label], i) =>
      `<button type="button" data-wb="step" data-id="${id}" ${i === index ? 'aria-current="step"' : ''}>${label}</button>`).join('');
    content.innerHTML = levelUpMode ? levelUpPage() : panels[step]();
    if (step === 'appearance') refreshMiniature();
    if (!restoreFocus) content.scrollTop = 0;
    const back = dialog.querySelector('[data-wb="previous"]');
    const next = dialog.querySelector('[data-wb="next"]');
    back.hidden = levelUpMode;
    back.disabled = index === 0;
    next.hidden = levelUpMode || index === stages.length - 1;
    const save = dialog.querySelector('[type="submit"]');
    save.hidden = !levelUpMode && !isEdit() && step !== 'review';
    save.textContent = levelUpMode?'Confirm level up':isEdit() ? 'Save character sheet' : 'Create character';
    save.disabled = busy;
    warning.textContent = '';
    if (restoreFocus && current) [...content.querySelectorAll('[data-bind]')].find(input => input.dataset.bind === current)?.focus({ preventScroll: true });
    guidance();
  }

  function finalScore(id) {
    const score = draft.abilities[id] ?? 0;
    return isEdit() ? score : startingAbilityScore(score, draft.abilityBonuses[id] ?? 0, draft.abilityMethod);
  }

  function guidance() {
    const classFeatures = content.querySelector('[data-wb-feature-summary]');
    if (classFeatures) classFeatures.textContent = featureSummary();
    const totalLevel = content.querySelector('[data-wb-total-level]');
    if (totalLevel) totalLevel.textContent = level();
    for (const element of content.querySelectorAll('[data-wb-ability]')) {
      const id = element.dataset.wbAbility;
      const score = finalScore(id);
      element.textContent = rolledScoresActive() && !Number.isInteger(draft.abilities[id]) ? 'Assign a roll' : `${score}${isEdit() ? '' : ' after bonuses'} · ${signed(modifier(score))}`;
    }
    const health = content.querySelector('[data-starting-health]');
    if (health) {
      health.innerHTML = startingHealthSummary();
      const maximum = draft.maxHp ?? startingHealth()?.total;
      const maximumInput = content.querySelector('[data-bind="maxHp"]');
      maximumInput.placeholder = startingHealth()?.total ?? 'Calculated HP';
      content.querySelector('[data-bind="hp"]').placeholder = maximum == null ? 'Full' : `Full (${maximum})`;
    }
    const budget = content.querySelector('#wb-budget');
    if (budget && draft.abilityMethod === 'point-buy') {
      const spent = abilityKeys.reduce((sum, key) => sum + (pointCosts[Number(draft.abilities[key]) - 8] ?? 0), 0);
      budget.textContent = `${spent} / 27 points`;
      budget.classList.toggle('error', spent > 27);
    }
    if (levelUpMode) {
      for (const [label,key] of [['Maximum HP','maxHp'],['Current HP','hp']]) {
        const stat = content.querySelector('[data-level-stat="'+label+'"]');
        if (stat) stat.textContent = original[key]+' → '+(draft[key]??'—');
      }
    }
    const count = content.querySelector('#wb-magic-count');
    if (count) count.textContent = `${draft.knownSpellIds.length} known · ${draft.spellIds.length} prepared`;
  }

  function inventoryChanged() {
    const statuses = new Set(draft.inventory);
    for (const key of ['weaponId', 'armorId', 'shieldId']) {
      if (draft[key] && !statuses.has(draft[key])) draft[key] = '';
    }
    draft.attunements = draft.attunements.filter(id => statuses.has(id));
    content.querySelector('#wb-inventory').innerHTML = inventoryRows();
    content.querySelector('#wb-equipped').innerHTML = equipmentFields();
    content.querySelector('#wb-attunements').innerHTML = attunementFields();
  }

  function setBinding(key, value) {
    const listFields = ['customItems', 'customSpells', 'customFeatures', 'customFeats', 'otherProficiencies', 'toolProficiencies', 'featureOverrides'];
    if (listFields.includes(key)) draft[key] = lines(value);
    else if (key === 'customTools') draft.toolProficiencies = [...draft.toolProficiencies.filter(name => toolChoices().includes(name)), ...lines(value)];
    else if (key === 'extraLanguages') draft.languages = [...draft.languages.filter(id => languages.includes(id)), ...lines(value)];
    else {
      if (key === 'pactMagic.current' && !draft.pactMagic) draft.pactMagic = autoPact();
      const parts = key.split('.');
      const name = parts.pop();
      let container = draft;
      for (const part of parts) container = container[part] ??= {};
      container[name] = value;
    }
  }

  form.addEventListener('input', event => {
    if (!draft) return;
    const control = event.target;
    const spellKey = control.dataset.customSpell;
    if (spellKey && customSpellDraft) {
      if (['V', 'S', 'M'].includes(spellKey)) {
        customSpellDraft.components = customSpellDraft.components.filter(component => component !== spellKey);
        if (control.checked) customSpellDraft.components.push(spellKey);
      } else if (spellKey.startsWith('area.') || spellKey.startsWith('ongoing.') || spellKey.startsWith('materialRequirement.')) {
        const [group, key] = spellKey.split('.');
        customSpellDraft[group][key] = control.type === 'checkbox' ? control.checked
          : control.type === 'number' ? control.valueAsNumber : control.value;
      } else if (control.type === 'checkbox') customSpellDraft[spellKey] = control.checked;
      else if (['level', 'die'].includes(spellKey)) customSpellDraft[spellKey] = Number(control.value);
      else if (control.type === 'number') customSpellDraft[spellKey] = control.value === '' ? null : Number(control.value);
      else customSpellDraft[spellKey] = control.value;
      if (spellKey === 'target') {
        if (control.value === 'area') customSpellDraft.type = 'save';
        else if (customSpellDraft.ongoing.kind === 'zone') customSpellDraft.ongoing.kind = '';
      }
      if (customSpellDraft.type === 'manual') customSpellDraft.ongoing.kind = '';
      if (customSpellDraft.diceCount === 0 && (customSpellDraft.type !== 'save' || customSpellDraft.ongoing.kind !== 'condition')) {
        customSpellDraft.diceCount = 1;
      }
      if (['type', 'target', 'level', 'castingTime', 'area.type', 'ongoing.kind', 'ongoing.condition', 'M', 'enforceMaterials'].includes(spellKey)) {
        render(true);
        content.querySelector(`[data-custom-spell="${spellKey}"]`)?.focus({ preventScroll: true });
      }
      return;
    }
    if (control.dataset.weightKind) {
      const field = control.dataset.weightKind === 'catalog' ? 'itemWeightOverrides' : 'customItemWeights';
      const key = control.dataset.weightKey;
      if (control.value === '' && !control.validity.badInput) {
        draft[field] = Object.fromEntries(Object.entries(draft[field] ?? {}).filter(([id]) => id !== key));
      } else {
        draft[field] = { ...draft[field], [key]: control.valueAsNumber };
      }
      return;
    }
    const key = control.dataset.bind;
    if (!key) {
      if (control.id === 'wb-spell-query') {
        spellQuery = control.value;
        content.querySelector('#wb-spell-results').innerHTML = spellOptions();
      }
      return;
    }
    if (control.matches('select,[type="checkbox"],[type="radio"]')) return;
    const numeric = ['number', 'range'].includes(control.type);
    setBinding(key, numeric ? control.value === '' ? null : Number(control.value) : control.value);
    if (key === 'currencies.gp') backgroundGrant.gold = Math.min(backgroundGrant.gold, Math.max(0, draft.currencies.gp ?? 0));
    if (key.startsWith('miniature.') || key === 'color') refreshMiniature();
    guidance();
  });

  form.addEventListener('change', event => {
    if (!draft) return;
    const control = event.target;

    if (control.dataset.weightKind) {
      const key = control.dataset.weightKey;
      const weight = control.dataset.weightKind === 'catalog' ? itemWeight(draft, key, catalogWeight(key)) : customItemWeight(draft, key);
      if (control.value === '' && !control.validity.badInput) control.value = weight;
      return;
    }
    const key = control.dataset.bind;
    if (control.hasAttribute('data-level-class') && levelUpMode) {
      const before = copy(original.classLevels ?? [{classId:original.classId,level:original.level,subclassName:original.subclassName??''}]);
      const row = before.find(c=>c.classId===control.value);
      if (row) row.level++; else before.push({classId:control.value,level:1,subclassName:''});
      const originalDraft = buildSpecs(original);
      for (const field of ['abilities','featIds','masteredWeaponIds','expertiseIds','skillIds','knownSpellIds','spellIds']) draft[field] = copy(originalDraft[field]);
      draft.classLevels = before;
      customSubclassRows.clear();
      levelHpRoll = undefined;
      draft.levelHpMethod = 'fixed';
      updateLevelHealth();
      render(true);
      content.querySelector('[data-level-class]').focus({ preventScroll: true });
      return;
    }
    if (control.hasAttribute('data-subclass-row')) {
      const index = Number(control.dataset.subclassRow);
      if (!draft.classLevels[index]) return;
      if (control.value==='__custom__') { customSubclassRows.add(index); draft.classLevels[index].subclassName=''; }
      else { customSubclassRows.delete(index); draft.classLevels[index].subclassName=control.value; }
      render(true); return;
    }
    if (control.dataset.rollAbility) {
      const id = control.dataset.rollAbility;
      if (!rolledScoresActive() || !abilityKeys.includes(id)) return;
      if (control.value === '') delete rollAssignments[id];
      else {
        const index = Number(control.value);
        if (!Number.isInteger(index) || index < 0 || index >= abilityRolls.length || abilityKeys.some(other=>other!==id&&rollAssignments[other]===index)) return;
        rollAssignments[id] = index;
      }
      draft.abilities = assignedAbilityScores(abilityRolls,rollAssignments);
      render(true);
      content.querySelector('[data-roll-ability="'+id+'"]')?.focus({preventScroll:true});
      return;
    }
    if (control.dataset.list) {
      const id = control.dataset.list;
      const update = (key, include) => {
        draft[key] = include ? [...new Set([...draft[key], control.value])] : draft[key].filter(value => value !== control.value);
        for (const checkbox of content.querySelectorAll(`[data-list="${key}"]`)) {
          if (checkbox.value === control.value) checkbox.checked = include;
        }
      };
      update(id, control.checked);
      if (id === 'skillIds' && !control.checked) update('expertiseIds', false);
      if (id === 'expertiseIds' && control.checked) update('skillIds', true);
      if (id === 'knownSpellIds' && !control.checked) update('spellIds', false);
      if (id === 'spellIds' && control.checked) update('knownSpellIds', true);
      guidance();
      return;
    }
    if (control.id === 'wb-spell-filter' || control.id === 'wb-level-filter') {
      if (control.id === 'wb-spell-filter') spellGroup = control.value;
      else spellLevel = control.value;
      content.querySelector('#wb-spell-results').innerHTML = spellOptions();
      return;
    }
    if (!key) return;
    if (levelUpMode && key === 'levelHpMethod') {
      draft.levelHpMethod = control.value;
      if (control.value === 'manual') {
        draft.maxHp ??= original.maxHp;
        draft.hp ??= original.hp;
      }
      updateLevelHealth();
      render(true);
      return;
    }
    if (key === 'autoSpellcasting') {
      if (control.checked) {
        for (const field of spellOverrideKeys) draft.overrides[field] = null;
      } else {
        const stats = castingStats(true);
        Object.assign(draft.overrides, { spellAbility: stats.ability, spellAttack: stats.attack, spellSaveDc: stats.dc });
      }
      draft.autoSpellcasting = control.checked;
      render(true);
      return;
    }
    if (key === 'autoSlots') {
      if (!control.checked) draft.maxSlots = { ...autoMaximums() };
      setBinding(key, control.checked);
      render(true);
      return;
    }
    if (key === 'customPact' && control.checked) draft.pactMagic ??= autoPact() ?? { level: 1, max: 1, current: 1 };
    const previousDefaults = ['ancestryId', 'lineageId'].includes(key) ? normalizeMiniature(undefined, draft) : null;
    const priorBackgroundItem = ['backgroundTool', 'backgroundHolySymbol'].includes(key) ? draft[key] : undefined;
    const numeric = ['number', 'range'].includes(control.type) || key.startsWith('abilityBonuses.');
    setBinding(key, control.type === 'checkbox' ? control.checked : numeric ? control.value === '' ? null : Number(control.value) : control.value);
    if (levelUpMode && key.startsWith('abilities.') && Number.isInteger(draft.abilities[key.split('.')[1]])) {
      if (key === 'abilities.con') updateLevelHealth();
      render(true); return;
    }
    if (key === 'ancestryId') draft.lineageId = '';
    if (previousDefaults) {
      const defaults = normalizeMiniature(undefined, draft);
      for (const field of ['height', 'skinTone']) {
        if (draft.miniature[field] === previousDefaults[field]) draft.miniature[field] = defaults[field];
      }
    }
    if (key === 'miniature.showHelmet') setMiniatureView('equipped');
    else if (key.startsWith('miniature.') || key === 'color') refreshMiniature();
    if (key.startsWith('classLevels.') && key.endsWith('.classId')) {
      customSubclassRows.delete(Number(key.split('.')[1]));
      draft.classLevels[Number(key.split('.')[1])].subclassName = '';
      if (!isEdit()) {
        if (key === 'classLevels.0.classId') loadDefaults();
      }
      render(true);
    } else if (key === 'originFeatId') {
      if (draft.originFeatId !== 'magic-initiate') draft.originFeatSpellList = '';
      render(true);
    } else if (key === 'startingHpMethod') {
      render(true);
    } else if (key === 'backgroundId') {
      applyBackground();
      render(true);
    } else if (key === 'backgroundEquipment') {
      applyBackgroundEquipment();
      render(true);
    } else if (key === 'backgroundTool' || key === 'backgroundHolySymbol') {
      if (key === 'backgroundTool') applyBackgroundTools();
      replaceBackgroundItem(priorBackgroundItem, draft[key]);
      render(true);
    } else if (key === 'ancestryId') {
      if (!isEdit()) draft.resistances = draft.ancestryId === 'dwarf' ? ['poison'] : [];
      render(true);
    } else if (key === 'lineageId' && !isEdit()) {
      const resistance = lineageDamageTypes[draft.lineageId.split('-').at(-1)];
      draft.resistances = resistance ? [resistance] : [];
    } else if (key.startsWith('classLevels.') && key.endsWith('.level')) {
      const row = draft.classLevels[Number(key.split('.')[1])];
      if (row.level < 3 && !isEdit()) { row.subclassName = ''; customSubclassRows.delete(Number(key.split('.')[1])); }
      render(true);
    } else if (key === 'abilityMethod') {
      if (control.value === 'standard') assignClassScores();
      if (control.value === 'point-buy') draft.abilities = Object.fromEntries(abilityKeys.map(key => [key, 8]));
      if (control.value === 'rolled') draft.abilities = assignedAbilityScores(abilityRolls,rollAssignments);
      if (control.value === 'manual' && abilityKeys.some(id=>!Number.isInteger(draft.abilities[id]))) assignClassScores();
      render(true);
    } else if (['overrideFeatures', 'customPact'].includes(key)) {
      if (key === 'overrideFeatures' && control.checked && !draft.featureOverrides.length) draft.featureOverrides = featureList();
      render(true);
    } else guidance();
  });

  function navigate(destination) {
    step = destination;
    render();
    content.focus({ preventScroll: true });
  }

  dialog.addEventListener('keydown', event => {
    if (event.target.dataset.wb !== 'miniature-tab') return;
    const current = appearanceTabs.findIndex(([id]) => id === appearanceTab);
    const last = appearanceTabs.length - 1;
    const destinations = { ArrowLeft: (current + last) % appearanceTabs.length, ArrowRight: (current + 1) % appearanceTabs.length, Home: 0, End: last };
    const destination = destinations[event.key];
    if (destination === undefined) return;
    event.preventDefault();
    const [id] = appearanceTabs[destination];
    setMiniatureTab(id);
    content.querySelector(`#wb-miniature-tab-${id}`).focus({ preventScroll: true });
  });

  dialog.addEventListener('click', event => {
    const target = event.target.closest('[data-wb]');
    if (!target || !draft) return;
    const { wb, id } = target.dataset;
    if (wb.startsWith('custom-spell-')) return editCustomSpell(wb, id);
    const index = stages.findIndex(([id]) => id === step);
    if (wb === 'roll-level-hp' && levelUpMode && draft.levelHpMethod === 'rolled') {
      const definition = entry('classes', levelGain(original, draft.classLevels));
      if (!definition) return;
      levelHpRoll = randomDie(definition.hitDie);
      updateLevelHealth();
      render(true);
      content.querySelector('[data-wb="roll-level-hp"]').focus({ preventScroll: true });
      return;
    }
    if (wb === 'close') dialog.close();
    if (wb === 'step') navigate(id);
    if (wb === 'next' && index < stages.length - 1) navigate(stages[index + 1][0]);
    if (wb === 'previous' && index > 0) navigate(stages[index - 1][0]);
    if (wb === 'miniature-tab') setMiniatureTab(id);
    if (wb === 'miniature-view') setMiniatureView(id);
    if (wb === 'turn-miniature') preview?.turn(Number(id) * Math.PI / 6);
    if (wb === 'reset-miniature') {
      draft.miniature = { ...normalizeMiniature(undefined, draft) };
      draft.color = initial?.color ?? '#c9a35c';
      render(true);
      content.querySelector('[data-wb="reset-miniature"]')?.focus({ preventScroll: true });
    }
    if (wb === 'ability-default') {
      if (draft.abilityMethod === 'rolled') {
        abilityRolls = rollAbilityScores();
        rollAssignments = {};
        draft.abilities = assignedAbilityScores(abilityRolls,rollAssignments);
      } else assignClassScores(draft.abilityMethod === 'point-buy' ? recommendedBuy : standard);
      render();
    }
    if (wb === 'spell-default') {
      starterSpells();
      if (!isEdit()) spellGroup = 'class';
      content.querySelector('#wb-spell-results').innerHTML = spellOptions();
      guidance();
    }
    if (wb === 'custom-add' && id === 'customItems') {
      const name = content.querySelector('#wb-custom-name').value.trim();
      const quantity = Number(content.querySelector('#wb-custom-quantity')?.value ?? 1);
      if (!name || name.length > 85 || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
        warning.textContent = 'Enter a name and a valid quantity.'; return;
      }
      const weight = Number(content.querySelector('#wb-custom-weight').value);
      if (!validItemWeight(weight)) { warning.textContent = 'Enter a weight from 0 to 100000 lb.'; return; }
      const key = customItemKey(name);
      const index = draft.customItems.findIndex(value => customItemKey(parseCustomItem(value).name) === key);
      if (index >= 0) {
        const existing = parseCustomItem(draft.customItems[index]);
        if (existing.quantity + quantity > 999) { warning.textContent = 'Maximum 999 of each custom item.'; return; }
        draft.customItems[index] = formatCustomItem(existing.name, existing.quantity + quantity);
      } else {
        if (draft.customItems.length >= 60) { warning.textContent = 'Maximum 60 custom items.'; return; }
        draft.customItems.push(formatCustomItem(name, quantity));
      }
      draft.customItemWeights = { ...draft.customItemWeights, [key]: weight };
      render(true);
    }
    if (wb === 'custom-item-add-one' || wb === 'custom-item-remove-one') {
      const index = Number(id);
      if (!Number.isInteger(index) || index < 0 || index >= draft.customItems.length) return;
      const { name, quantity } = parseCustomItem(draft.customItems[index]);
      if (wb === 'custom-item-add-one' && quantity >= 999) { warning.textContent = 'Maximum 999 of each custom item.'; return; }
      const next = quantity + (wb === 'custom-item-add-one' ? 1 : -1);
      if (next > 0) draft.customItems[index] = formatCustomItem(name, next);
      else {
        draft.customItems.splice(index, 1);
        const key = customItemKey(name);
        if (!draft.customItems.some(value => customItemKey(parseCustomItem(value).name) === key)) {
          draft.customItemWeights = Object.fromEntries(Object.entries(draft.customItemWeights ?? {}).filter(([id]) => id !== key));
        }
      }
      inventoryChanged();
    }
    if (wb === 'custom-remove') {
      const [key, index] = id.split(':');
      if (key === 'customSpells') { draft[key].splice(Number(index), 1); render(true); }
    }
    if (wb === 'kit') { applyKit(); inventoryChanged(); }
    if (wb === 'kit-clear') { backgroundGrant.gear = []; draft.inventory = []; draft.customItems = []; draft.customItemWeights = {}; inventoryChanged(); }
    if (wb === 'item-add-selected') {
      const selected = content.querySelector('[name="equipmentItem"]').value;
      if (selected && draft.inventory.length < 100) { draft.inventory.push(selected); inventoryChanged(); }
    }
    if (wb === 'item-add' && draft.inventory.length < 100) { draft.inventory.push(id); inventoryChanged(); }
    if (wb === 'item-remove') {
      const position = draft.inventory.indexOf(id);
      if (position !== -1) {
        const grants = backgroundGrant.gear.filter(item => item === id).length;
        if (grants && draft.inventory.filter(item => item === id).length === grants) {
          backgroundGrant.gear.splice(backgroundGrant.gear.indexOf(id), 1);
        }
        draft.inventory.splice(position, 1);
      }
      inventoryChanged();
    }
    if (wb === 'roll-starting-hp') {
      const dice = draftHitDice();
      if (dice.length) {
        startingHpDraft = { key: startingHpKey(), rolls: dice.slice(1).map(sides => randomDie(sides)) };
        target.textContent = 'Reroll starting HP';
        guidance();
      }
    }
    if (wb === 'add-class') {
      const unused = deck('classes').find(item => !draft.classLevels.some(category => category.classId === item.id));
      if (unused && level() < 20) {
        draft.classLevels.push({ classId: unused.id, level: 1, subclassName: '' });
        render();
      } else warning.textContent = 'Total character level cannot exceed 20.';
    }
    if (wb === 'remove-class') {
      customSubclassRows = new Set([...customSubclassRows].filter(index=>index!==Number(id)).map(index=>index>Number(id)?index-1:index));
      draft.classLevels.splice(Number(id), 1);
      render();
    }
    if (wb === 'add-resource' && draft.resources.length < 20) {
      const index = draft.resources.push({ name: '', max: 1, current: 1 }) - 1;
      render(true);
      content.querySelector(`[data-bind="resources.${index}.name"]`)?.focus();
    }
    if (wb === 'remove-resource') {
      draft.resources.splice(Number(id), 1);
      render(true);
    }
  });

  function payload() {
    const output = copy(Object.fromEntries(sheetFields.filter(key => draft[key] !== undefined).map(key => [key, draft[key]])));
    for (const key of ['hp', 'maxHp']) if (output[key] === null) delete output[key];
    for (const key of ['spellAbility', 'ac', 'speed', 'initiative', 'proficiency', 'attacksPerAction', 'spellAttack', 'spellSaveDc']) {
      if (output.overrides[key] === '') output.overrides[key] = null;
    }
    output.pactMagic = draft.customPact ? draft.pactMagic : null;
    if (!draft.customPact && autoPact() && draft.pactMagic?.current != null) {
      output.pactCurrent = draft.pactMagic.current;
    }
    output.shieldId ||= null;
    output.weaponId ||= 'unarmed-strike';
    output.armorId ||= 'unarmored';
    if (!draft.overrideFeatures) output.featureOverrides = null;
    for (const key of ['slots', 'maxSlots', 'currencies']) {
      for (const [unit, amount] of Object.entries(output[key])) if (amount === null) output[key][unit] = 0;
    }
    if (isEdit()) {
      delete output.abilityBonuses;
      delete output.abilityMethod;
    } else if (Object.keys(draft.slots).length) {
      output.slots = { ...(draft.autoSlots ? autoMaximums() : output.maxSlots), ...output.slots };
    } else delete output.slots;
    if (!isEdit()) {
      const dice = draftHitDice();
      if (draft.maxHp === null && draft.startingHpMethod === 'rolled') output.startingHpRolls = dice.length === 1 ? [] : validStartingRolls();
    }
    if (draft.autoSpellcasting) for (const field of spellOverrideKeys) output.overrides[field] = null;
    if (output.autoSlots) delete output.maxSlots;
    return output;
  }

  function changes() {
    const output = payload();
    if (!initial) return output;
    const differs = (old, value) => JSON.stringify(old) !== JSON.stringify(value);
    return Object.fromEntries(Object.entries(output).filter(([key, value]) => differs(initial[key], value)).map(([key, value]) => {
      if (!mergeFields.has(key)) return [key, value];
      return [key, Object.fromEntries(Object.entries(value).filter(([field, next]) => differs(initial[key]?.[field], next)))];
    }));
  }

  const binding = key => `[data-bind="${key}"]`;

  function validate() {
    if (levelUpMode && !levelGain(original, draft.classLevels)) {
      return ['review', '[data-level-class]', 'Add exactly one level and keep existing classes and subclasses.'];
    }
    if (levelUpMode && draft.levelHpMethod === 'rolled' && levelHpRoll === undefined) {
      return ['review', '[data-wb="roll-level-hp"]', 'Roll the selected class Hit Die or choose Class average.'];
    }
    if (levelUpMode && draft.levelHpMethod === 'manual') {
      if (!Number.isInteger(draft.maxHp) || draft.maxHp < 1 || draft.maxHp > 2000) {
        return ['review', binding('maxHp'), 'Enter maximum hit points from 1 to 2000.'];
      }
      if (!Number.isInteger(draft.hp) || draft.hp < 0 || draft.hp > draft.maxHp) {
        return ['review', binding('hp'), 'Enter current hit points from 0 to your maximum.'];
      }
    }
    if (!draft.name.trim()) return ['origins', '#wb-name', 'Enter your character’s name.'];
    const invalidClass = draft.classLevels.findIndex(entry => !Number.isInteger(entry.level) || entry.level < 1 || entry.level > 20);
    if (invalidClass !== -1 || level() > 20) {
      return ['origins', binding(`classLevels.${invalidClass === -1 ? draft.classLevels.length - 1 : invalidClass}.level`),
        'Choose class levels totaling 1 to 20.'];
    }
    if (!Number.isInteger(draft.xp) || draft.xp < 0 || draft.xp > 1000000000) {
      return ['origins', binding('xp'), 'Enter a whole number from 0 to 1,000,000,000.'];
    }
    if (rolledScoresActive() && !completeAbilityAssignment(abilityRolls, rollAssignments)) {
      const id = abilityKeys.find(id => rollAssignments[id] == null) ?? abilityKeys[0];
      return ['abilities', abilityRolls.length ? `[data-roll-ability="${id}"]` : '[data-wb="ability-default"]',
        'Roll six scores and assign each result to exactly one ability.'];
    }
    const [min, max] = abilityRange();
    const invalidScore = abilityKeys.find(id => !Number.isInteger(draft.abilities[id]) || draft.abilities[id] < min || draft.abilities[id] > max);
    if (invalidScore) return ['abilities', binding(`abilities.${invalidScore}`), `Enter a whole-number score from ${min} to ${max}.`];
    if (!isEdit()) {
      const used = abilityKeys.map(id => draft.abilities[id]);
      const invalidArrayScore = used.findIndex((value, index) => !standard.includes(value) || used.indexOf(value) !== index);
      if (draft.abilityMethod === 'standard' && invalidArrayScore !== -1) {
        return ['abilities', binding(`abilities.${abilityKeys[invalidArrayScore]}`), 'Use each standard array score once.'];
      }
      if (draft.abilityMethod === 'point-buy') {
        let points = 0;
        const overBudget = abilityKeys.find(id => (points += pointCosts[draft.abilities[id] - 8]) > 27);
        if (overBudget) return ['abilities', binding(`abilities.${overBudget}`), 'Reduce one or more scores to spend at most 27 points.'];
      }
      const bonuses = Object.values(draft.abilityBonuses).filter(Boolean).sort().join(',');
      if (bonuses !== '1,2' && bonuses !== '1,1,1') {
        const choices = background()?.abilityOptions ?? [];
        const id = choices.find(id => !draft.abilityBonuses[id]) ?? choices[0];
        return ['abilities', binding(`abilityBonuses.${id}`), 'Choose +2 and +1, or three +1 bonuses.'];
      }
    }
    if (!isEdit() && draft.startingHpMethod === 'rolled' && draft.maxHp === null && !startingHealth()) {
      return ['abilities', '[data-wb="roll-starting-hp"]', 'Roll Hit Dice for the selected class levels, or choose class average.'];
    }
    if (draft.inventory.length > 100) {
      return ['equipment', '#wb-inventory', 'Remove equipment to stay within the 100-item inventory limit.'];
    }
    const maximum = draft.maxHp ?? (!isEdit() ? startingHealth()?.total : undefined);
    if (draft.hp !== null && maximum != null && draft.hp > maximum && (!initial || initial.hp !== draft.hp)) {
      return ['abilities', binding('hp'), 'Current hit points exceed maximum hit points.'];
    }
    for (const [index, resource] of draft.resources.entries()) {
      if (!resource.name.trim()) return ['features', binding(`resources.${index}.name`), 'Enter a name for this resource.'];
      if (!Number.isInteger(resource.max) || resource.max < 0 || resource.max > 1000) {
        return ['features', binding(`resources.${index}.max`), 'Enter a whole-number maximum from 0 to 1000.'];
      }
      if (!Number.isInteger(resource.current) || resource.current < 0 || resource.current > resource.max) {
        return ['features', binding(`resources.${index}.current`), 'Enter remaining uses from zero to the maximum.'];
      }
    }
    for (const [kind, weights] of [['catalog', draft.itemWeightOverrides], ['custom', draft.customItemWeights]]) {
      const invalid = Object.entries(weights ?? {}).find(([, weight]) => !validItemWeight(weight));
      if (invalid) return ['equipment', `[data-weight-kind="${kind}"][data-weight-key="${CSS.escape(invalid[0])}"]`,
        'Enter a weight from 0 to 100000 lb.'];
    }
    if (customSpellDraft) {
      return ['magic', '[data-custom-spell="name"]', 'Apply or cancel the open spell edit before saving the character.'];
    }
    // Creation and sheet editing mount only one stage at a time. Check
    // the same input bounds on other stages before saving either draft.
    if (!levelUpMode) {
      const template = document.createElement('template');
      for (const stage of ['origins', 'abilities', 'training', 'features', 'equipment', 'magic', 'record']) {
        template.innerHTML = panels[stage]();
        const invalid = [...template.content.querySelectorAll('input[type="number"][data-bind]')]
          .find(input => !input.validity.valid);
        if (invalid) return [stage, binding(invalid.dataset.bind), invalid.validationMessage];
      }
    }
    return null;
  }

  function showFieldError([stage, selector, message]) {
    navigate(levelUpMode ? 'review' : stage);
    const control = content.querySelector(selector);
    if (!control) {
      warning.textContent = message;
      return;
    }
    const error = document.createElement('p');
    error.id = 'wb-field-error';
    error.className = 'wb-field-error';
    error.textContent = message;
    (control.closest('label') ?? control).after(error);
    const descriptions = control.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
    control.setAttribute('aria-describedby', [...descriptions, error.id].join(' '));
    control.setAttribute('aria-invalid', 'true');
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: 'center', inline: 'nearest' });
    control.addEventListener('input', () => {
      control.removeAttribute('aria-invalid');
      if (descriptions.length) control.setAttribute('aria-describedby', descriptions.join(' '));
      else control.removeAttribute('aria-describedby');
      error.remove();
    }, { once: true });
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!draft || busy) return;
    if (!isEdit() && step !== 'review') return;
    const error = validate();
    if (error) {
      showFieldError(error);
      return;
    }
    busy = true;
    try {
      const sheet = changes();
      let options = {};
      if (levelUpMode) {
        options = { levelUp: true, revision: levelUpRevision };
        if (draft.levelHpMethod === 'manual') {
          sheet.maxHp = draft.maxHp;
          sheet.hp = draft.hp;
        } else {
          options.hpChoice = { method: draft.levelHpMethod };
          if (draft.levelHpMethod === 'rolled') options.hpChoice.roll = levelHpRoll;
          delete sheet.maxHp;
          delete sheet.hp;
        }
      }
      if (original && !Object.keys(sheet).length || await onSave(original, sheet, form, options)) dialog.close();
    } finally { busy = false; }
  });
  return { show };
}
