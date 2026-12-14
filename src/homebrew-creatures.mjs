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
}];
