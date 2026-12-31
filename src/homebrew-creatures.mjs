// Tablebound originals, kept separate from the bundled SRD data.
export const homebrewCreatures = [{
  id: 'beholder', name: 'Beholder', homebrew: true, creatureType: 'aberration', size: 'Large',
  challenge: 10, xp: 5900, proficiency: 4, hp: 136, hitDice: '16d10 + 48', ac: 17,
  speed: 5, speeds: { fly: 25 }, senses: 'Darkvision 90 ft.', attacksPerAction: 2,
  abilities: { str: 12, dex: 15, con: 17, int: 18, wis: 16, cha: 13 },
  saveBonuses: { int: 8, wis: 7 }, skillBonuses: { perception: 11 },
  traits: ['Prismatic sight. The creature can watch in all directions and aims each ray independently.'],
  attacks: [
    { id: 'prism-ray', name: 'Prism Ray', mode: 'ranged', bonus: 8, range: 90, damage: [{ dice: '4d8', type: 'radiant' }] },
    { id: 'gravity-ray', name: 'Gravity Ray', mode: 'ranged', bonus: 8, range: 60, damage: [{ dice: '3d10', type: 'force' }] },
    { id: 'nightmare-ray', name: 'Nightmare Ray', mode: 'ranged', bonus: 8, range: 75, damage: [{ dice: '3d8 + 4', type: 'psychic' }] },
    { id: 'bite', name: 'Bite', mode: 'melee', bonus: 5, range: 5, damage: [{ dice: '2d8 + 1', type: 'piercing' }] },
  ],
}, {
  id: 'donkey', name: 'Donkey', homebrew: true, creatureType: 'beast', size: 'Medium',
  challenge: 0, xp: 10, proficiency: 2, hp: 9, hitDice: '2d8', ac: 10, speed: 35,
  speeds: { walk: 35 }, abilities: { str: 13, dex: 10, con: 11, int: 2, wis: 12, cha: 5 },
  attacks: [{ id: 'kick', name: 'Kick', mode: 'melee', bonus: 3, range: 5, damage: [{ dice: '1d4 + 1', type: 'bludgeoning' }] }],
}, {
  id: 'echo-weaver', name: 'Echo Weaver', homebrew: true, note: 'Original Mind Flayer alternative',
  creatureType: 'aberration', size: 'Medium', challenge: 6, xp: 2300, proficiency: 3,
  hp: 84, hitDice: '13d8 + 26', ac: 15, speed: 30, speeds: { walk: 30 },
  abilities: { str: 9, dex: 14, con: 14, int: 17, wis: 15, cha: 11 },
  saveBonuses: { int: 6, wis: 5 }, skillBonuses: { perception: 5, stealth: 5 },
  senses: 'Darkvision 60 ft.',
  traits: ['Echo collector. It repeats overheard phrases in the original speaker’s voice.'],
  attacks: [
    { id: 'echo-lance', name: 'Echo Lance', mode: 'ranged', bonus: 6, range: 75, damage: [{ dice: '4d8 + 3', type: 'psychic' }] },
    { id: 'resonant-hand', name: 'Resonant Hand', mode: 'melee', bonus: 6, range: 5, damage: [{ dice: '3d6 + 3', type: 'thunder' }] },
  ],
}];
