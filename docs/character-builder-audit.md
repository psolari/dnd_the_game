# Phase 1 character builder audit

## 03.01g · Subclass catalog and advancement

Compared the 12 supported classes and their subclass milestones against the class tables in the [2024 rules SRD 5.2.1](https://www.dndbeyond.com/srd), Classes, pp. 29–83. The picker offers four core names per class and a custom name from class level 3. It includes all 12 SRD subclasses listed below. Additional names are reference choices for table adjudication. The SRD establishes the feature progression for the listed subclass in each row.

| Class | SRD subclass in picker | Class levels with subclass features |
| --- | --- | --- |
| Barbarian | Path of the Berserker | 3, 6, 10, 14 |
| Bard | College of Lore | 3, 6, 14 |
| Cleric | Life Domain | 3, 6, 17 |
| Druid | Circle of the Land | 3, 6, 10, 14 |
| Fighter | Champion | 3, 7, 10, 15, 18 |
| Monk | Warrior of the Open Hand | 3, 6, 11, 17 |
| Paladin | Oath of Devotion | 3, 7, 15, 20 |
| Ranger | Hunter | 3, 7, 11, 15 |
| Rogue | Thief | 3, 9, 13, 17 |
| Sorcerer | Draconic Sorcery | 3, 6, 14, 18 |
| Warlock | Fiend Patron | 3, 6, 10, 14 |
| Wizard | Evoker | 3, 6, 10, 14 |

The class tables and picker use class level. The builder and sheet show generic subclass milestones, while the chosen subclass name persists on its class row through creation and guided level-up. Named subclass features are missing from the automatic features list. Level-up preserves a selected name, including a custom subclass. An empty subclass slot is allowed for campaigns that defer the choice.

**Evoker fixture.** Wizard 5 retains Evoker when advancing to Wizard 6. The level-5 base feature list includes Memorize Spell and the third-level slot maximum goes from two to three. At level 6 the SRD unlock is Sculpt Spells. The app currently presents a generic Wizard Subclass milestone. Evocation Savant and Potent Cantrip are level-3 SRD features and are also missing as named entries. Use **Additional features** to record table-adjudicated subclass features. Phase 1 task **04.04b** covers the Evoker correction. **SC01** covers the broader catalog and display gaps.

## 03.01h · Subclass mechanics coverage

Class-level features such as Rage, Second Wind, Action Surge and Bardic Inspiration have engine-managed counters, action costs and rest recovery. Those counters derive from class level and track spent uses. Rage damage, Sneak Attack dice and Bardic Inspiration die size also scale with class level. The subclass name does not currently wire new rules into those systems.

| SRD subclass | Working base system or manual aid | Subclass behavior to implement separately |
| --- | --- | --- |
| Berserker | Rage resource, damage and duration | Frenzy trigger and damage, Mindless Rage condition handling, Retaliation reaction, Intimidating Presence |
| Lore | Bardic Inspiration bonus action, die scaling and level-5 short-rest recovery | Bonus skill choices, Cutting Words reaction and cost, Magical Discoveries and Peerless Skill |
| Life Domain | Normal healing caps, spell consumption and custom counters | Disciple of Life and Blessed Healer modifiers, Preserve Life budget, Supreme Healing, always-prepared spells |
| Circle of the Land | Spell slots, prepared list and named resource counters | Land type spell choices, Land’s Aid and associated cost, Natural Recovery choices and recovery, Nature’s Ward and Sanctuary |
| Champion | Natural-20 critical feedback, fighting styles and manual Heroic Inspiration | Expanded critical range, Remarkable Athlete, additional style budget, Heroic Warrior trigger and Survivor |
| Open Hand | Unarmed and movement actions, manual healing and sheet effects | Flurry follow-through choices, Wholeness of Body cost and healing, Fleet Step, Quivering Palm |
| Devotion | Normal attacks, spells, and manual scene checks | Sacred Weapon cost, attack and light effects, Aura of Devotion, Smite of Protection, Holy Nimbus and oath spells |
| Hunter | Hunter’s Mark and spell handling where supported, manual defenses | Hunter’s Lore disclosure, prey choices, Defensive Tactics triggers and Superior Hunter rules |
| Thief | Normal object interaction, Sneak Attack scaling, stealth and magic items | Fast Hands bonus action, Second-Story Work climbing and jumping, Supreme Sneak, Use Magic Device and double first-round turn |
| Draconic Sorcery | Normal sorcerer slots and editable AC, HP and resistance | Draconic Resilience HP/AC, Dragon Spells, Elemental Affinity, Dragon Wings and Dragon Companion |
| Fiend | Pact slots and short-rest recovery, editable temporary HP | Dark One’s Blessing trigger, Fiend Spells, Dark One’s Own Luck, Fiendish Resilience and Hurl Through Hell |
| Evoker | Normal spell slots, spell attack and save resolution, area preview | Evocation Savant free spell choices, Potent Cantrip miss/save behavior, Sculpt Spells target exceptions, Empowered Evocation bonus and Overchannel damage/cost |

Ordinary attacks or spells still resolve when a subclass name is selected. Features in the right column require table adjudication today. Follow-up **SC02** covers triggered and resource-based features. **SC03** covers subclass spell progression and casting effects. **SC04** covers passive statistics and movement.

## 03.01i · Starting HP

Reviewed the progression and multiclassing rules in SRD 5.2.1, pp. 23–25, and each class’s starting Hit Die. The builder and creation endpoint use the same calculation. The first character level uses the full class Hit Die. Later levels, including the first level of a secondary class, use that level’s class average or rolled die. The result adds the final Constitution modifier at every level, floors each gain at one, and adds the Dwarf bonus at each level. Optional Current HP and Maximum HP fields are available for campaign rulings.

| Fixture | Expected |
| --- | --- |
| Fighter 1 with CON 14 | 12 HP in both modes, with d10 shown at maximum |
| Fighter 2 / Wizard 2 with CON 14 and fixed values | 32 HP from 12 + 8 + 6 + 6 |
| Same classes with later rolls of 3, 2 and 6 | 29 HP from 12 + 5 + 4 + 8 |
| Same rolled fixture with CON 6 and rolls of 1, 1 and 6 | 14 HP from 8 + 1 + 1 + 4 |
| Fixed Fighter 2 / Wizard 2 with CON 14 and Dwarf species | 36 HP |
| Evoker 5 / CON 14 to Evoker 6 using the existing fixed level-up | 32 HP to 38 HP |

Changing Constitution updates the derived total while keeping the same faces. Changing classes or levels requires a new matching set. Only the selected method is submitted. The server checks the number and range of faces, calculates maximum HP, and saves the selected result. The roll is a local draft aid, like ability generation. Saved characters retain their existing maximum and current HP when edited or reconnected. For creation, the currently supported automatic ancestry bonus is Dwarf Toughness. Draconic Resilience and the Tough feat require a manual HP override, recorded under **SC04**. Per-level choices in the existing level-up flow are tracked separately by **04.04a**.

## 03.01f · Background data sources

The builder uses the sixteen Player’s Handbook (2024) backgrounds from Chapter 4, Character Origins. The records use gameplay facts, including ability options, proficiencies, feats, item quantities, each package’s coin amount and the alternative 50 gp. The four free-rule entries were checked on D&D Beyond. The remaining entries were checked against the 2024 reference tables and the separately encoded XPHB data. [D&D Beyond Free Rules](https://www.dndbeyond.com/sources/dnd/free-rules/character-origins) · [2024 background reference](https://dnd2024.wikidot.com/background:all) · [XPHB background data](https://github.com/5etools-mirror-3/5etools-src/blob/main/data/backgrounds.json)

Equipment that comes in a bundle uses the existing bundle item, such as 20 arrows. Parchment and oil appear in the inventory in their respective sheet and flask counts. Magic Initiate records its background-specific spell list. Players choose their own spells and can change or remove the feat and its defaults. The three backgrounds with Magic Initiate use Cleric for Acolyte, Druid for Guide, and Wizard for Sage.
