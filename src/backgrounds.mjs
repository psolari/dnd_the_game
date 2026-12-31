// Player's Handbook (2024), Character Origins. Store equipment and
// proficiency facts only. Each package has a separate 50 gp alternative.
const copies = (id, count) => Array(count).fill(id);
const travelersClothes = 'clothes-travelers';
const gamingSets = 'gaming-sets';

export const phbBackgrounds = [
  {
    id: 'acolyte', name: 'Acolyte', abilityOptions: ['int', 'wis', 'cha'], featId: 'magic-initiate', spellList: 'cleric',
    skills: ['insight', 'religion'], tools: ['calligraphers-supplies'], gold: 8, holySymbol: true,
    gear: ['calligraphers-supplies', 'book-prayers', ...copies('parchment', 10), 'robe'],
  },
  {
    id: 'artisan', name: 'Artisan', abilityOptions: ['str', 'dex', 'int'], featId: 'crafter',
    skills: ['investigation', 'persuasion'], tools: [], toolChoice: 'artisans-tools', gold: 32,
    gear: ['pouch', 'pouch', travelersClothes],
  },
  {
    id: 'charlatan', name: 'Charlatan', abilityOptions: ['dex', 'con', 'cha'], featId: 'skilled',
    skills: ['deception', 'sleight-of-hand'], tools: ['forgery-kit'], gold: 15,
    gear: ['forgery-kit', 'costume', 'clothes-fine'],
  },
  {
    id: 'criminal', name: 'Criminal', abilityOptions: ['dex', 'con', 'int'], featId: 'alert',
    skills: ['sleight-of-hand', 'stealth'], tools: ['thieves-tools'], gold: 16,
    gear: ['dagger', 'dagger', 'thieves-tools', 'crowbar', 'pouch', 'pouch', travelersClothes],
  },
  {
    id: 'entertainer', name: 'Entertainer', abilityOptions: ['str', 'dex', 'cha'], featId: 'musician',
    skills: ['acrobatics', 'performance'], tools: [], toolChoice: 'musical-instruments', gold: 11,
    gear: ['costume', 'costume', 'mirror', 'perfume', travelersClothes],
  },
  {
    id: 'farmer', name: 'Farmer', abilityOptions: ['str', 'con', 'wis'], featId: 'tough',
    skills: ['animal-handling', 'nature'], tools: ['carpenters-tools'], gold: 30,
    gear: ['sickle', 'carpenters-tools', 'healers-kit', 'pot-iron', 'shovel', travelersClothes],
  },
  {
    id: 'guard', name: 'Guard', abilityOptions: ['str', 'int', 'wis'], featId: 'alert',
    skills: ['athletics', 'perception'], tools: [], toolChoice: gamingSets, gold: 12,
    gear: ['spear', 'light-crossbow', 'bolts', 'lantern-hooded', 'manacles', 'quiver', travelersClothes],
  },
  {
    id: 'guide', name: 'Guide', abilityOptions: ['dex', 'con', 'wis'], featId: 'magic-initiate', spellList: 'druid',
    skills: ['stealth', 'survival'], tools: ['cartographer-tools'], gold: 3,
    gear: ['shortbow', 'arrows', 'cartographer-tools', 'bedroll', 'quiver', 'tent', travelersClothes],
  },
  {
    id: 'hermit', name: 'Hermit', abilityOptions: ['con', 'wis', 'cha'], featId: 'healer',
    skills: ['medicine', 'religion'], tools: ['herbalism-kit'], gold: 16,
    gear: ['quarterstaff', 'herbalism-kit', 'bedroll', 'book-philosophy', 'lamp', ...copies('oil', 3), travelersClothes],
  },
  {
    id: 'merchant', name: 'Merchant', abilityOptions: ['con', 'int', 'cha'], featId: 'lucky',
    skills: ['animal-handling', 'persuasion'], tools: ['navigators-tools'], gold: 22,
    gear: ['navigators-tools', 'pouch', 'pouch', travelersClothes],
  },
  {
    id: 'noble', name: 'Noble', abilityOptions: ['str', 'int', 'cha'], featId: 'skilled',
    skills: ['history', 'persuasion'], tools: [], toolChoice: gamingSets, gold: 29,
    gear: ['clothes-fine', 'perfume'],
  },
  {
    id: 'sage', name: 'Sage', abilityOptions: ['con', 'int', 'wis'], featId: 'magic-initiate', spellList: 'wizard',
    skills: ['arcana', 'history'], tools: ['calligraphers-supplies'], gold: 8,
    gear: ['quarterstaff', 'calligraphers-supplies', 'book-history', ...copies('parchment', 8), 'robe'],
  },
  {
    id: 'sailor', name: 'Sailor', abilityOptions: ['str', 'dex', 'wis'], featId: 'tavern-brawler',
    skills: ['acrobatics', 'perception'], tools: ['navigators-tools'], gold: 20,
    gear: ['dagger', 'navigators-tools', 'rope', travelersClothes],
  },
  {
    id: 'scribe', name: 'Scribe', abilityOptions: ['dex', 'int', 'wis'], featId: 'skilled',
    skills: ['investigation', 'perception'], tools: ['calligraphers-supplies'], gold: 23,
    gear: ['calligraphers-supplies', 'clothes-fine', 'lamp', ...copies('oil', 3), ...copies('parchment', 12)],
  },
  {
    id: 'soldier', name: 'Soldier', abilityOptions: ['str', 'dex', 'con'], featId: 'savage-attacker',
    skills: ['athletics', 'intimidation'], tools: [], toolChoice: gamingSets, gold: 14,
    gear: ['spear', 'shortbow', 'arrows', 'healers-kit', 'quiver', travelersClothes],
  },
  {
    id: 'wayfarer', name: 'Wayfarer', abilityOptions: ['dex', 'wis', 'cha'], featId: 'lucky',
    skills: ['insight', 'stealth'], tools: ['thieves-tools'], gearChoice: gamingSets, gold: 16,
    gear: ['dagger', 'dagger', 'thieves-tools', 'bedroll', 'pouch', 'pouch', travelersClothes],
  },
];
