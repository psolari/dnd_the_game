import { sizeCategory, sizeModelScale } from './creature-size.mjs';

const choices = entries => entries.map(([id, name]) => ({ id, name }));

export const CREATURE_MODELS = choices([
  ['auto', 'Automatic'], ['humanoid', 'Humanoid'], ['bandit', 'Bandit'], ['guard', 'Guard'], ['caster', 'Spellcaster'],
  ['pirate', 'Pirate'], ['goblin', 'Goblin'], ['kobold', 'Kobold'], ['giant', 'Giant'], ['centaur', 'Centaur'],
  ['skeleton', 'Skeleton'], ['undead', 'Undead humanoid'], ['specter', 'Specter'], ['construct', 'Construct'],
  ['fiend', 'Fiend'], ['angel', 'Winged humanoid'], ['dragon', 'Dragon'], ['wyvern', 'Wyvern'], ['dragon-turtle', 'Dragon turtle'],
  ['canine', 'Canine'], ['feline', 'Feline'], ['bear', 'Bear'], ['hoofed', 'Hoofed animal'], ['ape', 'Ape'],
  ['bird', 'Bird'], ['bat', 'Bat'], ['winged-beast', 'Winged beast'], ['reptile', 'Reptile'], ['dinosaur', 'Dinosaur'],
  ['serpent', 'Serpent'], ['spider', 'Spider'], ['insect', 'Insect'], ['crustacean', 'Crustacean'], ['aquatic', 'Aquatic animal'],
  ['tentacled', 'Tentacled creature'], ['ooze', 'Ooze'], ['air-elemental', 'Air elemental'], ['earth-elemental', 'Earth elemental'],
  ['fire-elemental', 'Fire elemental'], ['water-elemental', 'Water elemental'], ['plant', 'Plant creature'], ['fungus', 'Fungus'],
  ['swarm', 'Swarm'], ['animated-object', 'Animated object'], ['orb', 'Floating orb'], ['mimic', 'Mimic'], ['cloaker', 'Cloaker'], ['echo-weaver', 'Echo Weaver'],
]);

export const CREATURE_SCALES = choices([['small', 'Smaller'], ['standard', 'Standard'], ['large', 'Larger']]);

export const DEFAULT_CREATURE_APPEARANCE = Object.freeze({
  model: 'auto', bodyColor: '', accentColor: '', scale: 'standard', details: true,
});

const modelIds = new Set(CREATURE_MODELS.map(({ id }) => id));
const scaleIds = new Set(CREATURE_SCALES.map(({ id }) => id));
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const slug = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function validCreatureAppearanceField(key, value) {
  if (key === 'model') return modelIds.has(value);
  if (key === 'scale') return scaleIds.has(value);
  if (key === 'bodyColor' || key === 'accentColor') return value === '' || hex(value);
  return key === 'details' && typeof value === 'boolean';
}

export function normalizeCreatureAppearance(input) {
  if (!input || typeof input !== 'object') return DEFAULT_CREATURE_APPEARANCE;
  return Object.fromEntries(Object.entries(DEFAULT_CREATURE_APPEARANCE).map(([key, fallback]) => [key,
    Object.hasOwn(input, key) && validCreatureAppearanceField(key, input[key]) ? input[key] : fallback,
  ]));
}

// Match recognizable creature families before falling back to the broad rules type.
// This also supports saves and previews which predate the visual projection or have only a name.
const families = [
  ['animated-object', 'sword', /animated-flying-sword/], ['animated-object', 'rug', /animated-rug/],
  ['animated-object', 'claw', /^troll-limb$/], ['cloaker', 'cloak', /cloaker/], ['echo-weaver', 'echo', /echo-weaver/], ['animated-object', 'manta', /darkmantle/],
  ['orb', 'wisp', /will-o-wisp|vampire-mist/], ['orb', 'many-eyed', /aberrant-eye|beholder/],
  ['mimic', 'chest', /mimic/],
  ['swarm', 'bats', /^swarm-of-bats$/], ['swarm', 'birds', /^swarm-of-ravens$/],
  ['swarm', 'snakes', /^swarm-of-venomous-snakes$/], ['swarm', 'fish', /^swarm-of-piranhas$/],
  ['swarm', 'rodents', /^swarm-of-rats$/], ['swarm', 'claws', /^swarm-of-crawling-claws$/], ['swarm', 'insects', /^swarm-of/],
  ['air-elemental', 'stalker', /invisible-stalker/], ['air-elemental', 'storm', /air-elemental/], ['air-elemental', 'djinn', /^djinni$/],
  ['earth-elemental', 'crystal', /^xorn$/], ['earth-elemental', 'stone', /earth-elemental/],
  ['fire-elemental', 'ember', /^magmin$/], ['fire-elemental', 'efreet', /^efreeti$/], ['fire-elemental', 'flame', /fire-elemental/],
  ['water-elemental', 'wave', /water-elemental/],
  ['dragon-turtle', 'dragon', /dragon-turtle/], ['wyvern', 'stinger', /wyvern/], ['dragon', 'pseudodragon', /pseudodragon/],
  ['kobold', 'dragonkin', /^half-dragon$/], ['kobold', 'kobold', /kobold/], ['dragon', 'chromatic', /(?:^|-)dragon(?:-|$)/],
  ['centaur', 'centaur', /centaur/], ['centaur', 'lion', /^lamia$/],
  ['spider', 'drider', /^drider$/], ['spider', 'phase', /phase-spider/], ['spider', 'spider', /spider|ettercap/],
  ['crustacean', 'scorpion', /scorpion/], ['crustacean', 'crab', /crab|chuul/],
  ['insect', 'wasp', /wasp|stirge/], ['insect', 'centipede', /centipede|remorhaz/], ['insect', 'mantis', /ankheg/],
  ['insect', 'beetle', /beetle|rust-monster/],
  ['tentacled', 'kraken', /^kraken$/], ['tentacled', 'aboleth', /^aboleth$/], ['tentacled', 'octopus', /octopus/],
  ['tentacled', 'stalk', /^roper$/], ['tentacled', 'mouther', /gibbering-mouther|otyugh/],
  ['aquatic', 'seer', /merfolk|merrow/], ['aquatic', 'seahorse', /seahorse/], ['aquatic', 'shark', /shark/],
  ['aquatic', 'whale', /killer-whale/], ['aquatic', 'plesiosaur', /plesiosaurus/],
  ['serpent', 'worm', /purple-worm|grick/], ['serpent', 'serpentine', /salamander|marilith|naga/],
  ['serpent', 'winged', /flying-snake|couatl/], ['serpent', 'snake', /snake/],
  ['bird', 'flightless', /axe-beak|cockatrice/], ['bird', 'owl', /(?:^|-)owl$/], ['bird', 'vulture', /vulture/],
  ['bird', 'raven', /^raven$/], ['bird', 'raptor', /eagle|hawk|^roc$/], ['bat', 'bat', /(?:^|-)bat$/],
  ['winged-beast', 'gryphon', /griffon|hippogriff/], ['winged-beast', 'horse', /^pegasus$/],
  ['winged-beast', 'sphinx', /sphinx/], ['winged-beast', 'chimera', /^chimera$/], ['winged-beast', 'manticore', /manticore/],
  ['wyvern', 'pterosaur', /pteranodon/],
  ['dragon-turtle', 'turtle', /archelon/], ['reptile', 'crocodile', /crocodile/], ['reptile', 'frog', /frog|toad/],
  ['reptile', 'lizard', /lizard|basilisk|behir/], ['reptile', 'hydra', /^hydra$/],
  ['dinosaur', 'biped', /allosaurus|tyrannosaurus/], ['dinosaur', 'horned', /triceratops/],
  ['dinosaur', 'armored', /ankylosaurus|tarrasque|bulette/],
  ['canine', 'wolf', /wolf|worg/], ['canine', 'dog', /dog|hound|jackal|mastiff|hyena/],
  ['canine', 'rodent', /(?:^|-)(?:rat|weasel|badger)$/], ['canine', 'two-headed', /death-dog/],
  ['feline', 'lion', /^lion$/], ['feline', 'tiger', /(?:^|-)tiger$/], ['feline', 'cat', /\b(?:panther|cat)$/],
  ['bear', 'polar', /polar-bear/], ['bear', 'bear', /(?:^|-)bear$/],
  ['ape', 'baboon', /baboon/], ['ape', 'ape', /(?:^|-)ape$/],
  ['hoofed', 'donkey', /^donkey$/], ['hoofed', 'horse', /horse|mule|pony|nightmare/], ['hoofed', 'unicorn', /unicorn/], ['hoofed', 'camel', /camel/],
  ['hoofed', 'boar', /boar/], ['hoofed', 'antlers', /deer|elk/], ['hoofed', 'goat', /goat/],
  ['hoofed', 'rhino', /rhinoceros|gorgon/], ['hoofed', 'hippo', /hippopotamus/], ['hoofed', 'elephant', /elephant|mammoth/],
  ['plant', 'tree', /awakened-tree|treant/], ['plant', 'dryad', /dryad/],
  ['plant', 'shrub', /awakened-shrub/], ['plant', 'mound', /shambling-mound/], ['fungus', 'stalks', /fungus/],
  ['ooze', 'cube', /gelatinous-cube/], ['ooze', 'jelly', /ochre-jelly/],
  ['specter', 'wraith', /wraith|shadow/], ['specter', 'ghost', /ghost|specter/],
  ['skeleton', 'horned', /minotaur-skeleton/], ['skeleton', 'bones', /skeleton/],
  ['undead', 'mummy', /mummy/], ['undead', 'vampire', /vampire-vampire|vampire-spawn/], ['undead', 'lich', /^lich$/],
  ['undead', 'zombie', /zombie/], ['undead', 'ghoul', /ghoul|ghast|wight/],
  ['construct', 'armor', /animated-armor/], ['construct', 'guardian', /shield-guardian/],
  ['construct', 'clay', /clay-golem/], ['construct', 'stone', /stone-golem/], ['construct', 'steel', /iron-golem/],
  ['construct', 'stitched', /flesh-golem/],
  ['goblin', 'bugbear', /bugbear/], ['goblin', 'hobgoblin', /hobgoblin/], ['goblin', 'boss', /goblin-boss/], ['goblin', 'goblin', /goblin/],
  ['giant', 'ettin', /^ettin$/], ['giant', 'troll', /^troll$/], ['giant', 'ogre', /^ogre$/], ['giant', 'giant', /-giant$/],
  ['angel', 'harpy', /harpy/], ['angel', 'fey', /^sprite$/], ['angel', 'celestial', /deva|planetar|^solar$/],
  ['fiend', 'winged', /balor|erinyes|gargoyle|mephit|horned-devil|nalfeshnee|pit-fiend|succubus|incubus|vrock|homunculus|^imp$/],
  ['fiend', 'horned', /minotaur|^oni$|^satyr$/], ['fiend', 'canine', /gnoll|werewolf-hybrid|wererat-hybrid/],
  ['fiend', 'beastfolk', /weretiger-hybrid|werebear-hybrid|wereboar-hybrid|rakshasa/], ['fiend', 'claws', /glabrezu|ice-devil/],
  ['fiend', 'gills', /sahuagin/], ['fiend', 'hag', /hag/], ['fiend', 'pale', /grimlock|doppelganger/],
  ['bandit', 'captain', /bandit-captain|tough-boss/], ['bandit', 'scout', /scout|spy|assassin/],
  ['bandit', 'brute', /berserker|tough/], ['bandit', 'bandit', /bandit/],
  ['pirate', 'captain', /pirate-captain/], ['pirate', 'sailor', /pirate/],
  ['guard', 'knight', /knight|warrior-veteran/], ['guard', 'captain', /guard-captain|gladiator/],
  ['guard', 'guard', /guard|infantry/], ['guard', 'azer', /azer/],
  ['caster', 'wizard', /mage/], ['caster', 'druid', /druid/], ['caster', 'cultist', /cultist/], ['caster', 'priest', /priest/],
  ['humanoid', 'noble', /noble/], ['humanoid', 'commoner', /commoner|familiar|were\w+-human/],
];

const byType = {
  aberration: ['tentacled', 'mouther'], beast: ['canine', 'dog'], celestial: ['angel', 'celestial'],
  construct: ['construct', 'guardian'], dragon: ['dragon', 'chromatic'], elemental: ['earth-elemental', 'stone'],
  fey: ['humanoid', 'fey'], fiend: ['fiend', 'horned'], giant: ['giant', 'giant'], humanoid: ['humanoid', 'commoner'],
  monstrosity: ['reptile', 'lizard'], ooze: ['ooze', 'blob'], plant: ['plant', 'mound'], undead: ['undead', 'zombie'],
};

const customScale = { small: .78, standard: 1, large: 1.26 };
const nameCache = new Map();
function namedFamily(id) {
  if (nameCache.has(id)) return nameCache.get(id);
  let family;
  if (id === 'death-dog') family = ['canine', 'two-headed'];
  else if (id === 'warhorse-skeleton') family = ['hoofed', 'bones'];
  else if (/-hybrid$/.test(id) && /^were/.test(id)) family = families.find(([model, , match]) => model === 'fiend' && match.test(id));
  else family = families.find(([, , match]) => match.test(id));
  if (nameCache.size < 512) nameCache.set(id, family);
  return family;
}

const dragonColors = {
  black: ['#394439', '#93a477'], blue: ['#37597d', '#abd1dc'], brass: ['#ae8644', '#d8ba74'], bronze: ['#777b4c', '#c5a56a'],
  copper: ['#ad6543', '#e5ba80'], gold: ['#be944b', '#e9cb8a'], green: ['#547048', '#aabd62'], red: ['#993e32', '#dc8a58'],
  silver: ['#818f9f', '#d6e4ea'], white: ['#adb8c0', '#7589a2'],
};

const palettes = {
  humanoid: ['#bd906e', '#847856'], bandit: ['#b18769', '#9e6658'], guard: ['#ba8b66', '#667c89'], caster: ['#b68d73', '#716086'],
  pirate: ['#bd8865', '#577582'], goblin: ['#73804e', '#896d43'], kobold: ['#a96d48', '#d4b16e'], giant: ['#aa8266', '#807261'],
  centaur: ['#95694f', '#c3a56b'], skeleton: ['#c8b995', '#756c58'], undead: ['#89926e', '#686653'], specter: ['#78a398', '#c9e2ce'],
  construct: ['#737e82', '#c2a76d'], fiend: ['#976052', '#d9ae75'], angel: ['#bba197', '#e6d5ac'], dragon: dragonColors.red,
  wyvern: ['#65744f', '#b09e71'], 'dragon-turtle': ['#657a5f', '#afb67b'], canine: ['#777063', '#c4aa85'], feline: ['#b5824b', '#4b3b34'],
  bear: ['#74553e', '#b2926e'], hoofed: ['#947154', '#c3a67d'], ape: ['#6f6052', '#aa9382'], bird: ['#7e6552', '#d4a962'],
  bat: ['#574451', '#957482'], 'winged-beast': ['#98724b', '#d9b87a'], reptile: ['#677950', '#acb979'], dinosaur: ['#758064', '#bd925a'],
  serpent: ['#638260', '#d2ba79'], spider: ['#594e49', '#a87968'], insect: ['#756343', '#d5a95d'], crustacean: ['#995f4c', '#c89a72'],
  aquatic: ['#588184', '#b6c5b7'], tentacled: ['#6b8580', '#b8a87e'], ooze: ['#738e53', '#c3d582'], 'air-elemental': ['#98babd', '#e2ece3'],
  'earth-elemental': ['#797667', '#b8a07e'], 'fire-elemental': ['#d26736', '#f8c56b'], 'water-elemental': ['#537d90', '#abd5cf'],
  plant: ['#656e43', '#97aa64'], fungus: ['#aa806a', '#c7a9b4'], swarm: ['#6d6a54', '#aa9775'], 'animated-object': ['#907958', '#bdac82'],
  orb: ['#98bbb8', '#e5e7b5'], mimic: ['#816245', '#d1a66c'],
  cloaker: ['#3e414d', '#987565'], 'echo-weaver': ['#66707d', '#b596c7'],
};

const variantColors = {
  'orb:many-eyed': ['#465c5e', '#c8ad68'],
  'air-elemental:stalker': ['#8b9eaa', '#c0d4dc'], 'air-elemental:djinn': ['#6398b1', '#cde3dd'],
  'construct:clay': ['#a47556', '#cba78c'], 'construct:stitched': ['#94866e', '#ae8f70'], 'construct:stone': ['#7e7f77', '#a7a58e'],
  'bird:owl': ['#8c7c67', '#ede0bf'], 'bird:raven': ['#3e4551', '#73808a'], 'feline:tiger': ['#ba814b', '#453636'],
  'hoofed:donkey': ['#756e65', '#c2b8a7'], 'bear:polar': ['#c8c5ae', '#e3dec8'], 'hoofed:bones': palettes.skeleton, 'hoofed:unicorn': ['#d1c9b5', '#e2d8b6'],
  'angel:fey': ['#ad8d75', '#bed495'], 'angel:harpy': ['#a78468', '#a58264'], 'aquatic:shark': ['#6b8490', '#bbcbd0'],
  'ooze:cube': ['#78ab86', '#c0ddab'], 'ooze:jelly': ['#b19450', '#decc6b'], 'undead:lich': ['#bdaf92', '#866589'],
  'undead:mummy': ['#b1a183', '#d4c5a0'], 'undead:vampire': ['#b7a2a0', '#824e59'], 'fiend:pale': ['#9c9785', '#716a62'],
  'spider:phase': ['#756b92', '#b9add2'], 'goblin:hobgoblin': ['#9b674e', '#a08969'], 'mimic:chest': ['#866548', '#b7995f'],
};

const namedColors = {
  'black-bear': ['#4d453a', '#a38974'], panther: ['#4b453f', '#847267'], 'black-pudding': ['#42403e', '#756d62'],
  'gray-ooze': ['#80817b', '#b2b2a5'], 'hell-hound': ['#514036', '#e3884c'], nightmare: ['#4b4140', '#e09657'],
  'winter-wolf': ['#abb7b1', '#d4d4b7'], 'frost-giant': ['#869eae', '#ded3b4'], 'fire-giant': ['#8c5b4c', '#bd8860'],
  'storm-giant': ['#818ca7', '#c4ac92'], 'violet-fungus': ['#9779a7', '#ccb3ce'],
  'ice-mephit': ['#81adc1', '#cfebee'], 'dust-mephit': ['#9b8d77', '#d2bda0'], 'magma-mephit': ['#994c3c', '#e1a15f'],
  'steam-mephit': ['#a7aaa7', '#e1d1bd'], 'red-dragon': dragonColors.red,
};

const knownWeapon = /(?:^|-)(?:dagger|sword|longsword|shortsword|greatsword|rapier|scimitar|sickle|blade|bow|shortbow|longbow|crossbow|staff|quarterstaff|spear|javelin|trident|glaive|halberd|pike|blowgun|dart|lance|axe|handaxe|battleaxe|greataxe|hammer|warhammer|maul|mace|morningstar|club|greatclub|pick|flail|whip|sling|net|pistol|musket)$/;
export const isVisualWeapon = id => typeof id === 'string' && knownWeapon.test(id);

function inferredSize(name, model, variant) {
  if (/ancient|tarrasque|kraken|^roc$/.test(name)) return 'gargantuan';
  if (/^adult-|^giant-ape$|^hydra$/.test(name)) return 'huge';
  if (/^young-|^giant-|elemental$/.test(name) || ['wyvern', 'dragon-turtle', 'giant'].includes(model)) return 'large';
  if (model === 'kobold' && variant !== 'dragonkin' || model === 'goblin' && !['bugbear', 'hobgoblin'].includes(variant)) return 'small';
  if (variant === 'pseudodragon' || /^bat$|^sprite$|will-o-wisp/.test(name)) return 'tiny';
  return 'medium';
}

export function resolveCreatureVisual(actor, template) {
  if (actor.creatureVisual) return actor.creatureVisual;
  const appearance = normalizeCreatureAppearance(actor.creatureAppearance);
  const id = slug(template?.id ?? actor.monsterId ?? actor.templateId ?? actor.name);
  const type = slug(actor.creatureType ?? template?.creatureType);
  const [naturalModel, naturalVariant] = namedFamily(id)
    ?? (type.startsWith('swarm-') ? ['swarm', 'insects'] : byType[type]) ?? ['humanoid', 'commoner'];
  const model = appearance.model === 'auto' ? naturalModel : appearance.model;
  const matches = model === naturalModel;
  let variant = matches ? naturalVariant : 'default';
  const dragonKind = model === 'dragon' && matches && id.match(/(?:^|-)\b(black|blue|brass|bronze|copper|gold|green|red|silver|white)-dragon/);
  if (dragonKind) variant = dragonKind[1];
  const [body, accent] = (matches && namedColors[id]) || (dragonKind && dragonColors[variant])
    || variantColors[`${model}:${variant}`] || palettes[model];
  const size = sizeCategory(actor.size ?? template?.size) ?? sizeCategory(inferredSize(id, model, variant));
  const scale = sizeModelScale(size) * customScale[appearance.scale];
  const attack = actor.attackId ?? actor.attacks?.[0]?.id ?? template?.attacks?.[0]?.id;
  const weaponId = [actor.weaponId, attack].find(isVisualWeapon);
  return {
    model, variant, scale, bodyColor: appearance.bodyColor || body,
    accentColor: appearance.accentColor || (['humanoid', 'bandit', 'caster', 'pirate'].includes(model) && hex(actor.color) ? actor.color : accent),
    details: appearance.details, ...(weaponId ? { weaponId } : {}),
  };
}
