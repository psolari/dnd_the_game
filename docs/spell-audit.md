# Phase 1 spell audit

Baseline is the 339 built-in spells in the active catalog after 07.03a. Compared the shipped reference descriptions and spell metadata with the cast, Ready, reaction, targeting, and cleanup paths. The rules source is the [2024 System Reference Document 5.2.1](https://www.dndbeyond.com/srd), including its general spellcasting rules and individual spell entries. Custom spells are player data. Their supported settings were checked through the builder and existing test fixtures.

Every built-in entry has a shipped reference description. The catalog routes 305 spells to the DM for effect resolution and gives 34 spells a dedicated effect route. Four of the manual entries also have encounter reaction hooks. A manual entry can still spend a slot, and some dedicated routes implement only part of the spell. The table identifies which code path to test for each entry. It does not certify that every clause in the reference text has been automated.

| Effect route | Entries |
| --- | --- |
| DM resolves the effect | 305. Target metadata groups them as 42 self, 27 ally, 56 enemy, and 180 any. These groups describe the current UI, not full rules eligibility. |
| Spell attack | Chill Touch, Eldritch Blast, Fire Bolt, Poison Spray, Ray of Frost, Ray of Sickness, Shocking Grasp, Starry Wisp |
| Single-target save or damage | Befuddlement, Blight, Dissonant Whispers, Harm, Inflict Wounds, Sacred Flame, Vicious Mockery, Magic Missile |
| Healing, temporary HP, or size | Cure Wounds, Healing Word, False Life, Enlarge/Reduce |
| Instantaneous area | Acid Splash, Burning Hands, Cone of Cold, Fireball, Lightning Bolt, Shatter, Thunderwave |
| Persistent area or dispel | Darkness, Dispel Magic, Fog Cloud, Grease, Spirit Guardians, Wall of Fire, Web |

To print the same checks per entry, including all manual spells, run this from the repo root.

```bash
node --input-type=module <<'JS'
import { catalog } from './src/rules.mjs';
for (const spell of catalog.spells) {
  const { id, type, target, targetCount, rangeLabel, range, area, castingTime,
    ritual, concentration, components, duration, reference, save, attackMode } = spell;
  console.log([id, type, target, targetCount ?? 'route default', rangeLabel ?? range,
    area?.type ?? '—', castingTime, ritual ? 'ritual' : '—', concentration ? 'concentration' : '—',
    components.join('/'), duration ?? '—', save ?? attackMode ?? '—',
    reference?.description ? 'reference available' : 'missing reference'].join('\t'));
}
JS
```

## 07.03b · Targeting

Use a level 11 Wizard, a friendly Commoner, a hostile Bandit, two more hostiles, and a chest on a clear map. Put one hostile at 30 feet, one behind a solid wall, and one outside the tested spell’s limit. Enable line of sight and open a second player seat to check visibility. Use a Cleric for the healing fixtures.

| Check | Reproduction and expected follow-up |
| --- | --- |
| Self and creature eligibility | False Life targets its caster. Enlarge/Reduce now accepts a visible creature regardless of allegiance. Cure Wounds and Healing Word still reject a hostile at legal range. The 2024 rules do not bar a hostile from receiving either spell. Queue 18.04. |
| Objects | Fire Bolt, Starry Wisp, and Eldritch Blast all name objects as legal targets. Select a visible unattended chest within 30 feet. The creature cast route never hands the chest to the spell engine. Identify and the object option of Enlarge/Reduce also require table adjudication. Queue 18.05. |
| Sight, range, cover | Compare Sacred Flame on a partially covered creature, then behind solid terrain. Partial cover does not modify its save. For Vicious Mockery, confirm that a creature detectable by hearing alone is rejected by the current line-of-sight path despite the spell's sight-or-hearing rule. Repeat a normal ranged spell at its limit, then one tile past it. Queue 18.06. |
| Multiple targets | At level 11, try to split Eldritch Blast beams or Magic Missile darts between enemies. The bundled spell makes all rolls against the clicked creature. Bless is DM-resolved even though its target count scales with slot level. Custom spells have a separate individual creature picker capped at their configured count. Queue 18.07. |
| Area selection | Preview Acid Splash on a point, Burning Hands from the caster, and Lightning Bolt down a corridor. Compare a creature straddling the boundary and a hidden occupant from a second seat. Use the area preview for placement and blocker handling. Wall of Fire and object-bound Darkness have existing follow-ups in 19.03 and 19.04. |

## 07.03c · Casting and costs

| Check | Reproduction and expected follow-up |
| --- | --- |
| Action and bonus action | In combat, cast an action cantrip and Healing Word. Observe separate resources. Try a second leveled cast on the same turn after one using a slot, including Pact Magic. Ready spends the slot on declaration and uses the reaction on release. |
| Reaction windows | Run Shield against a hit or Magic Missile, Counterspell against a visible caster, Hellish Rebuke after damage, and Feather Fall during a falling event. Use the reaction paths and record any mismatch separately. Other named triggers still lack a general enforcement path. Set up Divine Smite on a fresh turn without a prior melee hit and attempt a cast. Its bundled trigger text alone does not enforce the hit. Queue 18.08. |
| Casting time and rituals | Prepare Identify and Detect Magic. Identify’s one-minute cast goes through the generic action path in combat. Detect Magic has the Ritual tag in the reference, but the slot-free ritual session is limited to custom definitions. Compare a known custom ritual, which takes ten extra minutes and uses no slot. Queue 18.09. |
| Components | Compare Revivify with and without the required diamond inventory. The built-in reference mentions the component, but the generic cast has no item requirement for it. Custom spells can enforce and consume a configured material. Also try verbal casting while silenced and somatic casting with occupied hands. General enforcement is partial. Queue 18.10. |
| Slots, scaling, and interruption | Upcast Cure Wounds with a legal higher slot and compare the dice. Test Pact Magic separately and cancel a pending cast before spending. Current default slot selection has an existing change in 18.01. Existing Counterspell tests cover slot interruption. Changing concentration replacement is an explicit pending table rule in 18.03. |

## 07.03d · Resolution and lifecycle

| Check | Reproduction and expected follow-up |
| --- | --- |
| Attack and save effects | Force a Fire Bolt hit, a Sacred Flame save, and an Enlarge/Reduce save in the automated fixtures. Then hit an uninjured enemy with Ray of Frost, Shocking Grasp, or Chill Touch and compare speed, opportunity attacks, and incoming healing before and after the next turn. Those secondary effects are missing. Queue 19.05. |
| Damage, healing, and conditions | Compare Magic Missile to Shield, Cure Wounds to missing HP, and False Life to existing temporary HP. Verify different defenses for a fire and poison hit. Compare a failed Blight save for a Plant creature, a Ray of Sickness hit, and Harm’s maximum HP reduction. These are missing or DM-adjudicated. Beneficial and hostile spell effects should preserve each spell's conditions and expiry rules. Queue 19.05. |
| Duration, dismissal, and cleanup | Test Web and Fog Cloud through enemy movement, failed concentration and voluntary dismissal. For a creature effect use Enlarge/Reduce, then Dispel Magic or ten rounds. Manual concentration spells may show the caster's concentration without tracking the associated targets, rounds or effects. For example, cast Bless on an ally and inspect both seats after moving scenes. Queue 19.06. |
| Visibility and reconnect | In two sessions, cast an area spell on a partially visible scene. Reconnect the observer and check visible cells and effects against their current sight. Confirm a private target or a hidden area is not exposed in a player projection, and concentration dismissal clears the visible area. Existing fixtures cover hidden areas and selected custom spells. Standardize the remaining manual and single-target Chronicle paths under 19.06. |
| Explicit table decisions | Confirming a harmful cast on a friendly is a Tablebound interaction rule. Enlarge/Reduce rejects blocked enlargement before spending; when Reduction ends, it uses the nearest available space if needed. The DM advances untracked free-roam combat time explicitly. The approved changes to Spirit Guardians’ speed and turn timing are queued separately in 19.04b and 19.04c. |

Related regression tests can be run together with `node --test test/enlarge-reduce.test.mjs test/custom-spell*.test.mjs test/damaging-spell-areas.test.mjs test/spell-obscurement.test.mjs`.
