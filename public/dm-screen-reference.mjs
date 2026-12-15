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
  ['Rage (Barbarian)', 'Automated: bonus action, physical damage resistance, advantage on Strength checks/saves, +2/+3/+4 Strength attack damage at Barbarian levels 1/9/16. No Heavy armor, casting or concentration. Extend by attacking an enemy or using a bonus action; combat duration tracked per turn, maximum 100 turns. Outside combat the DM adjudicates elapsed time; end Rage in Class abilities. Persistent Rage at 15 lasts without extension and offers one long-rest recovery at initiative. Other Barbarian features are manual unless already supported.'],
  ['Sneak Attack (Rogue)', 'Automated when opted in: once per combat turn, including reactions, add ceil(Rogue level/2)d6 on a qualifying hit with a Finesse or Ranged weapon. Advantage or another non-incapacitated enemy of the target within 5 ft; no disadvantage. Extra dice double on critical hits. Free-roam attacks and Cunning Strike remain manual.'],
  ['Bardic Inspiration (Bard)', 'Automated: bonus action to grant another player within 60 ft a d6/d8/d10/d12 at Bard levels 1/5/10/15. Charisma modifier uses (minimum one). Add on a failed D20 Test before resolution, or manually with DM-confirmed failure for unknown/private DCs. No stacking. Level 5 Font restores uses on short rests and can trade spell slots; level 18 recovers up to two on initiative. DM expires the die after an hour of story time; combat tracks personal turns.'],
  ['Class features — manual adjudication', 'Use Class abilities for automated Fighter, Barbarian, Rogue and Bard controls. Other subclass, conditional and choice-based features remain DM-adjudicated unless explicitly automated. Existing sheet counters, checks, spells and DM overrides remain available.'],
  ['Grappling and shoving', 'Unarmed manoeuvres replace one attack. Target chooses Strength or Dexterity save against 8 + attacker Strength modifier + proficiency. Reach 5 ft; target at most one size larger. Grapple requires a free hand; failed save imposes Grappled, or shove pushes 5 ft / knocks prone. Escape uses an action and Athletics or Acrobatics against the original DC. Release requires no action. Automatic ground dragging adds 1 ft per foot unless target is Tiny or at least two sizes smaller. Aerial, unusual anatomy and carrying across elevation remain DM-adjudicated.'],
  ['NPC generator and scene preparation', 'Generate and edit original NPC concepts; save a private journal note or explicitly place a Commoner with chosen colours. Duplicate static scenes and linked floors; internal links remap, external destinations and actors are not copied.'],
  ['Pause gameplay', 'DM pause freezes player action submissions across all scenes; chat and DM tools remain available, including pending decision resolution. Resume explicitly. This does not pause existing wall-clock audio, light or travel effects.'],
  ['Turn notifications', 'Current and next visible turn indicators follow the permitted initiative order. Optional messages are local and do not repeat on reconnect. Hidden initiative positions are not exposed.'],
  ['Session recap', 'Select retained unrestricted Chronicle events and shared journal entries, then edit the deterministic draft. Save privately to the journal and review before sharing. Private rolls, notes and audience-limited events are excluded.'],
  ['Tavern activities', 'Optional consensual two-creature recreation outside combat. Dice: three rounds of 2d6, higher wins. Cards: three private cards each, choose simultaneously, compare ranks after both play. Arm wrestling: DM rules or Strength checks. Drinking: requires ale or a tankard, DM roleplay ruling only. No wagers, rewards, item consumption or mechanical penalties. Activities cancel if participants leave reach, visibility or free roam. DM controls NPCs; players accept their own invitations.'],
  ['Checkpoints and combat undo', 'DM-only named snapshots and immediate undo of eligible committed combat actions. Restore requires confirmation and creates a safety snapshot. Pending reactions/reviews, active travel, changed account roster or missing music assets block restoration. Credentials are not restored. Undo is invalidated by subsequent changes.'],
  ['Condition durations', 'DM tracks named conditions by completed source/target turns, round boundaries, target long rest or manual removal. Optional concentration linkage ends when the spell is lost or replaced. Tracked effects coexist with prior manual conditions. Grapples use the dedicated tracker.'],
  ['Environmental damage', 'DM chooses hazard dice, damage type and optional save (half or no damage on success). Falling guideline 1d6 bludgeoning per 10 feet up to 20d6; drowning/suffocation is DM-adjudicated, not automatic HP loss. Use custom lava severity and normal damage defenses. No automatic survival system.'],
  ['Keys and combination locks', 'Configure a door or container in DM preparation. A named key is granted to a character and matches only its configured lock; it is not consumed. Combinations are server-only, case-sensitive and entered in the object panel. DM can allow a normal lock check or override.'],
  ['Hidden discoveries', 'Conceal a loot container and set a discovery DC, or disguise a stone/secret door as an illusion. Nearby Perception search reveals hidden contents or opens the illusory passage; movement and line of sight use the actual open door. Configure contents in the object editor.'],
  ['Advanced triggers and puzzles', 'Configure ordered linked effects with an optional boolean object condition and explicit 0–20 DM-step delays. No scripts, recursion or automatic world clock. For item placement and switch sequence events, configure the linked trigger first, then use Puzzle logic to set the required item or ordered levers. Wrong sequences reset and may fire a configured immediate effect. Only the DM sees puzzle solutions and pending effects.'],
  ['Magical mirrors and disguised creatures', 'Place a magical mirror, edit its clue text and optionally link its use trigger to a hidden portal or mechanism. The normal handout and travel rules apply. Empty loot props can disguise catalog creatures until used or revealed by a DM/linked trigger; replacement requires a clear creature footprint. No automatic combat or loot.'],
  ['Level-up wizard', 'Open Level up on a player character sheet outside combat. Add exactly one class level, choose subclasses and advancement choices, use fixed or DM-approved rolled HP, review spell/feat/resource changes and confirm. Existing sheet overrides remain unless edited. Milestones and multiclass prerequisites are DM-adjudicated; existing XP awards retain their original behaviour.'],
  ['Portable campaign import/export', 'DM preparation → Campaign import / export: versioned JSON contains scenes, characters, game secrets and music, not browser credentials or history snapshots. Keep it private. End combat, stop travel and finish pending reviews. Import validates structure and projections, requires explicit revision-bound confirmation, creates a host safety backup and signs other browsers out. Limits 8 MiB state and 32 MiB music. Trusted exports only.'],
  ['Ready action', 'On your turn spend the action to declare an attack, an action or movement description, or a spell with a one-action casting time. Choose a perceptible trigger; no automatic trigger interpretation. Resolve before your next turn using your reaction, or cancel. Spell slots are paid when held and holding replaces concentration; losing concentration or starting your next turn loses the spell without refund. Single-target spells and one attack use existing resolution; area spells and other actions/movement are DM-adjudicated. The Ready panel appears for the selected controlled encounter participant.'],
  ['Legendary creatures', 'DM preparation → Legendary creatures: configure action options and costs, resistance uses and a named lair action outside combat. Use one legendary action after another creature’s completed turn, before the next gameplay command; actions refresh on the creature’s turn. Lair window is initiative 20, losing ties. Resistance uses refresh on long rest; confirm a failed save and adjudicate success manually. The engine records resource expenditure, not the action effects or retroactive save changes. No automatic creature behaviour.'],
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
  ['Grappled','Speed 0; disadvantage on attacks against targets other than the grappler. Use Unarmed manoeuvres to escape a tracked grapple or release one you hold. Ground dragging uses extra movement unless Tiny or at least two sizes smaller. Ends when grappler is incapacitated or target leaves reach; DM can clear tracked grapple.'],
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
