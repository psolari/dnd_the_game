// Original concise reference summaries adapted from SRD 5.2.1, CC BY 4.0.
// See README for Wizards of the Coast attribution. These are tabletop rules,
// not a claim that every rule is automated by Tablebound.
export const DC_TABLE = [
  [5, 'Very easy'], [10, 'Easy'], [15, 'Medium'], [20, 'Hard'],
  [25, 'Very hard'], [30, 'Nearly impossible'],
];
export const RULES = [
  ['D20 tests', 'Roll d20 + relevant ability modifier; add proficiency when applicable. Meet or exceed the DC or AC. The DM decides when a check is needed.'],
  ['Advantage and disadvantage', 'Roll two d20s; keep the higher or lower respectively. Multiple sources do not stack. If both apply, roll one d20.'],
  ['Group ability checks', 'Everyone makes the check. The group succeeds if at least half succeed individually.'],
  ['Proficiency', 'Levels 1–4: +2; 5–8: +3; 9–12: +4; 13–16: +5; 17–20: +6. Expertise doubles applicable proficiency, not the ability modifier.'],
  ['Turn economy', 'On your turn, move up to your Speed and take one action. A bonus action needs a rule granting it. One reaction is available until the start of your next turn.'],
  ['Actions', 'Attack, Dash, Disengage, Dodge, Help, Hide, Influence, Magic, Ready, Search, Study, Utilize. The DM adjudicates actions the game does not automate.'],
  ['Initiative', 'Make a Dexterity check to determine combat order; higher totals go first. A round represents about six seconds in the tabletop rules.'],
  ['Critical hits', 'A natural 20 on an attack hits and rolls the attack’s damage dice twice. Add fixed modifiers once. A natural 1 on an attack misses.'],
  ['Cover', 'Half cover: +2 AC and Dexterity saves. Three-quarters cover: +5. Total cover prevents direct targeting. Apply the greatest applicable cover, not a sum.'],
  ['Movement', 'Difficult terrain costs one additional foot of movement per foot travelled. Standing from prone costs half your Speed.'],
  ['Opportunity attacks', 'Usually a reaction to a visible creature leaving your reach using its own movement, action, bonus action or reaction. Resolve just before it leaves; Disengage normally prevents it.'],
  ['Spellcasting', 'Spell save DC = 8 + proficiency + spellcasting ability modifier. Spell attack modifier = proficiency + spellcasting ability modifier.'],
  ['Concentration', 'After damage, make a Constitution save at DC 10 or half the damage rounded down, whichever is higher (maximum 30). Incapacitation, death or another concentration effect ends concentration.'],
  ['Death saving throws', 'At the start of your turn at 0 HP, roll d20: 10+ succeeds. Three successes stabilize; three failures kill. Natural 1 counts twice as a failure; natural 20 restores 1 HP. Damage at 0 HP causes failures.'],
  ['Short rest', 'At least one hour of downtime, starting with at least 1 HP. Spend Hit Dice individually, add Constitution modifier (minimum 1 HP per die); eligible features and Pact Magic recover. DM decides when the rest occurs.'],
  ['Long rest', 'At least eight hours, including at least six hours of sleep, with at least 1 HP at the start. Regain HP and spent Hit Dice; recover eligible resources and reduce exhaustion by one. No automatic game clock.'],
  ['Heroic Inspiration', 'Hold one use. Replace one die you just rolled and use the new result. If you already have Inspiration when awarded more, you can give the new award to another eligible player character.'],
  ['Second Wind (Fighter)', 'Automated: bonus action, heal 1d10 + Fighter level; two uses at level 1, three at 4, four at 10. Recover one on a short rest, all on a long rest. Tactical Mind and Tactical Shift remain manual.'],
  ['Action Surge (Fighter)', 'Automated in encounters: from Fighter level 2, one extra non-Magic action after finishing your normal action. One use per rest, two from level 17, at most once per turn. The DM can adjust remaining uses in Class abilities.'],
  ['Encounter difficulty', 'Sum each character’s level-based 2024 XP budget and compare the enemy XP total. No monster-count multiplier. Use the encounter calculator and consider terrain and resources.'],
];
export const TABLE_GUIDE = [
  ['Sheathe and draw weapons', 'Tablebound cosmetic control. Choose Sheathe weapon or Draw weapon below the map. As DM, pilot a creature with a held weapon model to use it. The equipped weapon and turn resources stay the same. Attacks still show the weapon in hand.'],
];
export const CONDITIONS = [
  ['Blinded','Cannot see; automatically fail sight-dependent checks. Own attacks have disadvantage; attacks against you have advantage.'],
  ['Charmed','Cannot attack the charmer or target them with harmful abilities or magical effects. Charmer has advantage on social ability checks involving you.'],
  ['Deafened','Cannot hear; automatically fail hearing-dependent checks.'],
  ['Exhaustion','Each level reduces D20 Tests by 2 and Speed by 5 ft. Six levels cause death; finishing a long rest removes one level.'],
  ['Frightened','Disadvantage on ability checks and attacks while the fear source is in sight. Cannot willingly move closer to it.'],
  ['Grappled','Speed 0; disadvantage on attacks against targets other than the grappler. Grappler can drag/carry you subject to movement rules.'],
  ['Incapacitated','Cannot take actions, bonus actions or reactions; concentration ends; cannot speak. Disadvantage on initiative.'],
  ['Invisible','Advantage on initiative; cannot be affected by effects requiring the target to be seen unless the source can see you. Attacks against you have disadvantage and your attacks have advantage unless the creature can see you.'],
  ['Paralyzed','Incapacitated; Speed 0; automatically fail Strength and Dexterity saves. Attacks against you have advantage; a hit from within 5 ft is a critical hit.'],
  ['Petrified','Turned into solid matter; incapacitated, Speed 0, unaware. Fail Strength/Dexterity saves; attacks against you have advantage. Resistance to all damage; immunity to Poisoned.'],
  ['Poisoned','Disadvantage on attacks and ability checks.'],
  ['Prone','Crawl or stand; your attacks have disadvantage. Attacks against you from within 5 ft have advantage, otherwise disadvantage.'],
  ['Restrained','Speed 0; own attacks and Dexterity saves have disadvantage; attacks against you have advantage.'],
  ['Stunned','Incapacitated; automatically fail Strength and Dexterity saves; attacks against you have advantage.'],
  ['Unconscious','Incapacitated and prone; Speed 0; drop held items; unaware. Fail Strength/Dexterity saves; attacks against you have advantage and hits from within 5 ft are critical.'],
];
export function searchReference(rows, query) {
  const words = String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter(row => words.every(word => row.join(' ').toLowerCase().includes(word)));
}
export function privateNotes(view) {
  if (view?.role !== 'dm' || view.previewActorId) return [];
  return (view.journal ?? []).filter(entry => entry.kind === 'entry' && entry.shared === false && entry.canEdit === true);
}
