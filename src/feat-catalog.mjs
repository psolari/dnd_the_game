// Name and eligibility metadata only, no non-SRD rules text or claimed automation.
// Core 2024 PHB reference; consult the book for mechanics.
// https://www.dndbeyond.com/posts/1745-whats-new-in-the-2024-players-handbook
// https://dnd2024.wikidot.com/feat:all
// https://theroleplayersguild.com/articles/dnd-5.5/feats-guides/dnd-2024-general-feats
const id = name => name.toLowerCase().replaceAll(' ', '-');
const general = [
  [
    "Actor",
    "CHA",
    "CHA 13+"
  ],
  [
    "Athlete",
    "STR/DEX",
    "STR or DEX 13+"
  ],
  [
    "Charger",
    "STR/DEX",
    "STR or DEX 13+"
  ],
  [
    "Chef",
    "CON/WIS"
  ],
  [
    "Crossbow Expert",
    "DEX",
    "DEX 13+"
  ],
  [
    "Crusher",
    "STR/CON"
  ],
  [
    "Defensive Duelist",
    "DEX",
    "DEX 13+"
  ],
  [
    "Dual Wielder",
    "STR/DEX",
    "STR or DEX 13+"
  ],
  [
    "Durable",
    "CON"
  ],
  [
    "Elemental Adept",
    "INT/WIS/CHA",
    "Spellcasting or Pact Magic"
  ],
  [
    "Fey Touched",
    "INT/WIS/CHA"
  ],
  [
    "Great Weapon Master",
    "STR",
    "STR 13+"
  ],
  [
    "Heavily Armored",
    "CON/STR",
    "Medium armor training"
  ],
  [
    "Heavy Armor Master",
    "CON/STR",
    "Heavy armor training"
  ],
  [
    "Inspiring Leader",
    "WIS/CHA",
    "WIS or CHA 13+"
  ],
  [
    "Keen Mind",
    "INT",
    "INT 13+"
  ],
  [
    "Lightly Armored",
    "STR/DEX"
  ],
  [
    "Mage Slayer",
    "STR/DEX"
  ],
  [
    "Martial Weapon Training",
    "STR/DEX"
  ],
  [
    "Medium Armor Master",
    "STR/DEX",
    "Medium armor training"
  ],
  [
    "Moderately Armored",
    "STR/DEX",
    "Light armor training"
  ],
  [
    "Mounted Combatant",
    "STR/DEX/WIS"
  ],
  [
    "Observant",
    "INT/WIS",
    "INT or WIS 13+"
  ],
  [
    "Piercer",
    "STR/DEX"
  ],
  [
    "Poisoner",
    "DEX/INT"
  ],
  [
    "Polearm Master",
    "STR/DEX",
    "STR or DEX 13+"
  ],
  [
    "Resilient",
    "Any (untrained save)"
  ],
  [
    "Ritual Caster",
    "INT/WIS/CHA",
    "INT, WIS or CHA 13+"
  ],
  [
    "Sentinel",
    "STR/DEX",
    "STR or DEX 13+"
  ],
  [
    "Shadow Touched",
    "INT/WIS/CHA"
  ],
  [
    "Sharpshooter",
    "DEX",
    "DEX 13+"
  ],
  [
    "Shield Master",
    "STR",
    "Shield training"
  ],
  [
    "Skill Expert",
    "Any"
  ],
  [
    "Skulker",
    "DEX",
    "DEX 13+"
  ],
  [
    "Slasher",
    "STR/DEX"
  ],
  [
    "Speedy",
    "DEX/CON",
    "DEX or CON 13+"
  ],
  [
    "Spell Sniper",
    "INT/WIS/CHA",
    "Spellcasting or Pact Magic"
  ],
  [
    "Telekinetic",
    "INT/WIS/CHA"
  ],
  [
    "Telepathic",
    "INT/WIS/CHA"
  ],
  [
    "War Caster",
    "INT/WIS/CHA",
    "Spellcasting or Pact Magic"
  ],
  [
    "Weapon Master",
    "STR/DEX"
  ]
];
const extra = [
  ...["Crafter","Healer","Lucky","Musician","Tavern Brawler","Tough"].map(name => ({ name, type:'origin', prerequisite:'None' })),
  ...general.map(([name, ability, requirement]) => ({ name, type:'general', ability:ability+' +1', prerequisite:'Level 4'+(requirement?'; '+requirement:'') })),
  ...["Blind Fighting","Dueling","Interception","Protection","Thrown Weapon Fighting","Unarmed Fighting"].map(name => ({ name, type:'fighting-style', prerequisite:'Fighting Style feature' })),
  ...["Boon of Energy Resistance","Boon of Fortitude","Boon of Recovery","Boon of Skill","Boon of Speed"].map(name => ({ name, type:'epic-boon', ability:'Any +1', prerequisite:'Level 19' })),
].map(feat => ({...feat,id:id(feat.name),source:'PHB 2024',support:'Manual'}));

export function featCatalog(srdFeats) {
  const support = { alert:'Partial', defense:'Automated', archery:'Automated' };
  return [...srdFeats.map(feat => ({...feat,source:'SRD 5.2.1',support:support[feat.id]??'Manual'})),
    ...extra.filter(feat => !srdFeats.some(row => row.id === feat.id))];
}
