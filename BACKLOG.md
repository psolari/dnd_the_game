# Tablebound — approved development backlog

This is the source of truth for the next development work, approved scope, ownership and acceptance criteria. It reflects Paolo's decisions of 14 December 2026. Baseline: main at a4841582d2ffe0c2b8428f71c46a55b9f822b694. All tickets start unchecked; verify the current code before implementing because the repository may have changed.

## 1. Instructions for both development agents

When Paolo says **"implement the next steps"**, read this backlog from the latest remote main. Codex owns E–J; ChatGPT owns A–D. Follow your own ordered queue below; never take the other agent's work unless Paolo explicitly reassigns it. No additional feature briefing should be needed.

### Mandatory workflow: branch → test → owner merge → next ticket

1. Fetch the latest main; inspect existing branches, open PRs, the current implementation and tests. Preserve any uncommitted local changes. Never reset or overwrite the owner's work.
2. **Only one backlog implementation may be in progress across both agents.** If a backlog branch or PR is awaiting Paolo's testing or merge, stop and report its status. If Paolo requests corrections, make them on that same branch. Do not stack PRs or begin another ticket.
3. Select the earliest unchecked ticket in your queue whose explicit prerequisites are merged. If the next item is blocked by the other agent, report that dependency and select the next independently ready item from your own queue only. If a ticket already exists, verify against the acceptance criteria and complete only missing work; use a documentation-only PR if no implementation is necessary.
4. Create a new branch from the latest remote main, e.g. `feature/codex-e01-area-targeting` or `feature/chatgpt-b04-roll-requests`. Include the ticket ID in the name. **All implementation, tests, migrations, fixes, and associated documentation MUST be committed to that branch. Never commit or push implementation changes directly to main.** The initial creation of this backlog on main is the sole exception authorised by Paolo.
5. Implement only the selected ticket. Reuse the existing architecture. Add regression tests, preserve old saves, update documentation and ensure proper server-side permissions and multiplayer synchronisation. Do not introduce unrelated features or dependencies.
6. Run `npm test` and relevant targeted tests. For visual work, smoke-test in a browser when possible, with separate DM and player sessions; use two players for visibility, ownership or synchronisation tests. Test with disposable campaign data, not the owner's live save. Explicitly report any test that could not be run. Never claim unrun tests passed.
7. On the feature branch, tick only the completed ticket in this backlog. A checked item on an unmerged branch is provisional; it is complete only when it appears on main after Paolo merges. Leave incomplete work unchecked and describe limitations.
8. Push the feature branch and open a PR to main. Provide the PR link, branch name, summary, exact test results, known limitations and step-by-step manual acceptance tests. Include how to check out and run the branch locally. For example:
   - `git fetch origin`
   - `git switch --track origin/<branch>` (or switch to the existing local branch)
   - macOS/Linux: `SAVE_FILE=data/backlog-test.json npm start`
   - PowerShell: `$env:SAVE_FILE='data/backlog-test.json'; npm start`
   Use a fresh test save or a separate copy of an existing campaign. Do not commit save files or secrets.
9. **STOP. Paolo must personally test and merge the PR. Only Paolo may merge.** Do not merge, auto-merge, push to main, or proceed to another ticket even if automated tests pass or approval is given. If fixes are requested, repeat steps 5–9 on the same branch.
10. On a subsequent instruction to continue, verify the previous PR is actually merged into main and there are no outstanding backlog branches awaiting testing, then begin the next ready ticket from updated main.

If permissions or execution facilities are unavailable, report the blocker and provide precise remaining verification steps. Do not bypass the workflow. A dependency being marked complete on an unmerged branch is not sufficient.

### Product principles and boundaries

- Tablebound supports human-led tabletop D&D. The DM controls the world, story, encounters, loot and rulings; players control their roleplaying.
- Apply the licensed 2024 fifth-edition SRD where relevant. Preserve attribution; no unlicensed official adventures, artwork, monsters or other protected content. Label optional/house-rule effects. Give DMs overrides where appropriate.
- Preserve the Node.js, native JavaScript, custom WebGL and server-authoritative multiplayer design. Avoid unnecessary dependencies. Keep private DM data and hidden actors/objects off unauthorised clients; do not rely on hiding them in the UI.
- Existing saved campaigns must remain usable; new fields need safe defaults and migration tests. Respect split parties, separate scenes/floors, creature sizes, flight, vision and accessibility settings.
- No autonomous RPG systems. NPC routines, world triggers and ambient wildlife are explicitly configured/enabled by the DM; no default autonomous creature behaviours. The DM can pause, stop or override routines.
- No voice chat, first-person camera, automatic clock/calendar, automatic day/night cycle, hunger/survival system, fishing or resource gathering.
- Crafting/professions are purely visual/audio animations. No recipes, ingredients, item production, XP, stat changes or other mechanical effect. Backpacks are appearance choices only and independent of inventory.
- No interactive merchants, player trading/shared inventory, automated corpse looting, dialogue trees or automated language translation/obfuscation. Roleplaying remains manual. Tavern minigames are approved as optional recreational flavour, not progression/economy systems; no automatic rewards or wagers.
- No random encounter or random loot generators. NPC generator is approved only as an editable DM preparation tool; nothing is spawned without approval.
- Deferred/out of scope: procedural town/dungeon generation, bastions/property, naval adventures and ship combat, community adventure library/marketplace, optional enemy combat AI. Small boats and basic transport are in scope, not naval warfare.
- Campaign time remains DM-controlled; use combat rounds, explicit DM decisions and existing duration controls where appropriate. No new global clock.

## 2. Execution queues (one ticket per PR)

These queues prioritise practical features, minimise overlap and provide dependency ordering. The owner may explicitly reprioritise. A–D belong to ChatGPT; E–J belong to Codex. Dependencies are additional gates, not permission to implement another agent's ticket.

**ChatGPT order:** B04 → B05 → B06 → A01 → A03 → B01 → B03 → A02 → A04 → A05 → A06 → A08 → A07 → A09 → A10 → D01 → D02 → D03 → D04 → B02 → B07 → B08 → B09 → B10 → B11 → B12 → B13 → C01 → C09 → C02 → C03 → C04 → C05 → C06 → C07 → C08.

**Codex order:** G01 → G02 → G03 → E01 → F01 → F02 → F03 → F04 → F05 → F06 → F07 → F08 → F09 → F10 → F11 → F12 → G04 → G05 → G06 → G07 → E08 → E09 → E10 → E04 → E03 → E02 → E05 → E06 → E07 → J02 → J03 → J04 → J01 → I01 → I02 → I03 → I04 → I05 → I06 → I07 → I08 → H01 → H02 → H03 → H04 → H05 → H06 → J05 → J06 → J07 → J08 → J09.

The starting tickets are B04 (ChatGPT: DM-requested rolls) and G01 (Codex: positional audio). Whichever agent Paolo instructs first takes its own next ready ticket; the other waits until merge.

## 3. ChatGPT-owned tickets (36)

### A — D&D mechanics (10)

- [ ] **A01 — Short rests.** DM grants individual/group short rests; players select eligible Hit Dice (including multiclass dice), recover HP and appropriate short-rest resources/Pact Magic; validate availability and combat restrictions. No automatic time progression. Verify depleted dice/slots, HP cap and persistence.
- [ ] **A02 — Class abilities.** Implement licensed class-feature resources and selectable actions, starting with Rage, Sneak Attack, Action Surge, Second Wind and Bardic Inspiration; apply eligibility, action/bonus-action costs, duration, scaling and rest recovery. Use data-driven support for other applicable SRD features; document any manual-only features and test each automated ability. Keep DM overrides. Depends on A01; coordinate with A08 for general durations.
- [ ] **A03 — Heroic Inspiration.** DM award, eligible transfer and explicit spend to reroll an eligible die; prevent duplicate expenditure and enforce 2024 rules. Test persistence and human rest interaction.
- [ ] **A04 — Grappling and shoving.** Implement 2024 unarmed strike options, correct saves/DC and size/reach limits, grapple condition, escape, release, push/prone and movement implications. Respect flight and creature footprints. DM override; test movement and resource use.
- [ ] **A05 — Ready action.** Record action and player-defined trigger; DM/player resolves when the trigger occurs; enforce reaction expenditure and relevant spell/concentration handling. No autonomous natural-language trigger interpretation.
- [ ] **A06 — Additional reactions.** Extend existing Shield/opportunity reaction pipeline for eligible licensed reactions including Counterspell, Hellish Rebuke and Feather Fall. Implement appropriate triggers, range, resources, pass/DM resolution and prevent repeated reactions; handle reloads and split parties.
- [ ] **A07 — Legendary creatures.** DM-configured legendary actions/resistances and lair actions; support appropriate timing, resource budgets and resets. DM chooses when they occur; no AI.
- [ ] **A08 — Condition duration tracker.** Track source, expiration by turn/round or explicit removal, including concentration linkage as applicable. DM can edit/remove effects; old manually applied conditions remain manual. Test rest, combat end and save/reload.
- [ ] **A09 — Level-up wizard.** Guide players through HP, class/subclass, multiclass, spell/feat and resource choices; preview changes and require confirmation; preserve custom sheet values and DM overrides. Use licensed choices or user-authored manual entries. Coordinate with A02.
- [ ] **A10 — Environmental damage.** DM-configurable hazards and manual fall/drowning/lava damage controls; validate saves, damage and relevant resistances. No automatic survival system; coordinate with Codex traversal and environmental triggers.

### B — DM tools (13)

- [ ] **B01 — Encounter difficulty calculator.** Use 2024 encounter XP budgets for selected party levels and chosen enemy groups; clearly label estimates and manual adjustments. No random generation.
- [ ] **B02 — NPC generator.** Generate editable suggested names, appearances, occupations, personalities and characteristics from original/licensed data; preview before DM saves/places anything. No automatic NPC placement or behaviour.
- [ ] **B03 — DM screen.** Dedicated quick-reference panel for licensed rules, campaign notes, DCs, conditions and frequent controls; accessible during play without disclosing DM-only information.
- [ ] **B04 — Request a roll.** DM selects player(s), ability/skill/save/custom dice, advantage/disadvantage and optional private DC; player receives actionable prompt, server resolves dice and reports result to intended recipients. Prevent duplicate submissions, handle reconnects and permit cancellation. Foundation for B05/B06.
- [ ] **B05 — Secret dice rolls.** DM can roll privately and optionally reveal later; enforce server-side visibility across logs, event streams and reloads. Also support private requested rolls. Depends on B04.
- [ ] **B06 — Group checks.** Request the same roll from selected party members, track individual results and optionally show group outcome under 2024 rules; DM can adjudicate. Depends on B04/B05.
- [ ] **B07 — Session checkpoints.** Named snapshots with creation time, restore confirmation and safety backup; preserve campaign, actors, journal, scenes, relevant assets and permissions. DM only. Test restore/reload and avoid exposing secrets.
- [ ] **B08 — Combat undo.** Undo recent combat action(s) with authoritative state restoration of HP, movement, slots, resources, conditions, initiative and related log/events; block unsafe undo across conflicting changes. DM only; depends on B07 or compatible transaction infrastructure.
- [ ] **B09 — Scene duplication.** Clone scene terrain, objects and settings with fresh IDs; correctly remap internal links and handle external links/floors explicitly. Do not duplicate active player characters or combat by default.
- [ ] **B10 — Campaign import/export.** Versioned portable export and validated import with asset handling, safe limits, migration, backup and DM confirmation; exclude active authentication tokens and secrets. Never overwrite live data without explicit confirmation. Coordinate with B07.
- [ ] **B11 — Pause game.** DM pause/resume prevents player movement and interactions at server level while retaining appropriate DM controls and communication. Specify scope for split parties and restore cleanly on reconnect.
- [ ] **B12 — Turn notifications.** Current/upcoming turn indicators and optional visual/audio notification; respect user volume/preferences and separate encounters. Avoid repeated notifications on refresh.
- [ ] **B13 — Session recap.** Generate an editable, preferably deterministic draft from selected session history and journal entries; DM reviews before sharing. No external AI service required, no invention of events, no disclosure of private notes.

### C — Environment / trigger logic (9)

- [ ] **C01 — Keys and locks.** DM associates keys with specific doors/chests; validate possession, locks and unlock permissions; retain existing lock-check interactions and DM overrides.
- [ ] **C02 — Combination locks.** DM defines code/password; players enter it, success unlocks or triggers a configured effect. Never send the secret solution to players. Depends on C01.
- [ ] **C03 — Item placement puzzles.** Configure required item and target; player chooses placement, DM controls whether item is consumed/returned and resulting trigger. No crafting economy. Depends on C09.
- [ ] **C04 — Switch sequence puzzles.** Define ordered switches, reset behaviour, and success/failure actions; persist progress and test concurrent interactions. Depends on C09.
- [ ] **C05 — Hidden compartments.** DM configures concealed compartment, discovery check and contents using existing loot/visibility systems. No random loot; prevent premature disclosure.
- [ ] **C06 — Illusory walls.** DM marks a wall as illusory and specifies reveal behaviour, visibility and traversal. Server enforces discovery; coordinate rendering/vision as needed, but keep scope to the agreed wall interaction.
- [ ] **C07 — Magical mirrors.** DM-authored clues and/or linked portal activation; use existing handout and scene-transfer permissions. Depends on C09.
- [ ] **C08 — Disguised mimics.** DM chooses a licensed/original creature and disguised prop; on configured trigger reveal/replace prop with creature at valid position. DM defines combat initiation and loot. No autonomous attacks. Depends on C09.
- [ ] **C09 — Advanced trigger logic.** Extend existing trigger schema with explicit events, conditions, ordered actions, safe delays, reset rules and state persistence; support DM-defined sequences. Validate target IDs, guard recursion/loops, enforce visibility, provide migration and tests. No arbitrary executable scripts or random outcomes. Provide a usable basic editor/schema and document interface for Codex I08.

### D — Recreational flavour (4)

- [ ] **D01 — Tavern dice games.** Optional player-initiated recreational dice activity, server-resolved and visible to participants; no automatic rewards, wager transfers or character-stat changes.
- [ ] **D02 — Tavern card games.** Optional simple shared card activity with fair server-side shuffle, private hands and participant permissions; no automatic rewards or wagers.
- [ ] **D03 — Arm wrestling.** Optional consenting player/NPC contest, with DM choosing whether to use checks and declaring outcome if desired; no automatic injury, progression or reward.
- [ ] **D04 — Drinking contests.** Extend existing ale interaction with optional consensual contest; reuse existing reduced-motion settings, no new progression, stat penalties or automatic rewards.

## 4. Codex-owned tickets (52)

### E — Combat and magical effects (10)

- [ ] **E01 — Area spell targeting.** Add point-on-ground targeting and sphere/cone/line/cube preview on the 5-ft grid; show eligible affected creatures (including allies where relevant), range and legal placement, then confirm. Server calculates actual targets including size, altitude, barriers and spell-specific rules; no leaking unseen actors. Preserve creature-targeted spells, correct slots, damage and DM overrides. Test Fireball, directional spells and invalid placement.
- [ ] **E02 — Persistent spell effects.** Render and persist spell areas such as Web, Grease, Darkness, Fog Cloud, Wall of Fire and Spirit Guardians; integrate vision, movement, saves and damage only as appropriate for the licensed spell. Use source/duration/concentration and DM removal; moving effects follow the caster where required. Test split scenes, expiration, dispel/ending concentration and reconnect. Depends on E01 and A08.
- [ ] **E03 — Stealth and hiding.** Integrate 2024 Hide action, applicable checks and individual detection into server vision; preserve DM ability to reveal/override and prevent hidden coordinates or identities leaking. Test different observers, light and cover, attack/reveal and reconnect. Depends on E04.
- [ ] **E04 — Cover.** Calculate half, three-quarters and total cover from relevant geometry/creatures using existing line-of-sight, size and elevation systems; apply only to qualifying attacks/saves. Show applicable preview and DM override. Test doorway, obstacle, flight and creature footprints.
- [ ] **E05 — Summoning/companions.** DM-approved assignment of familiars, companions and summoned creatures to player control; own movement/actions/permissions as applicable. Add dismissal and expiry, prevent acting as unauthorised actors, support multiple controlled creatures without breaking character selection.
- [ ] **E06 — Jumping.** Select jump destination, validate distance, path, height and movement budget under applicable rules; animate and synchronise landing. DM override and handle blocked landing safely.
- [ ] **E07 — Swimming.** Water traversal, swim animation and applicable swim movement costs; preserve ordinary obstacles and flying. No automatic drowning system; DM hazard controls from A10 where relevant.
- [ ] **E08 — Critical hit effects.** Optional short visual/sound feedback for server-confirmed criticals; do not delay combat resolution or alter damage. Respect reduced motion and audio settings.
- [ ] **E09 — Death animations.** Appropriate collapse/defeat poses; distinguish unconscious/downed PCs from dead actors, restore on healing/revival and preserve visibility/footprints. No automatic corpse looting.
- [ ] **E10 — Ghost spectator mode.** Optional DM-enabled spectator camera for dead characters only; restrict to DM-authorised visibility and scene, no movement/interaction or hidden data leak. Can disable immediately. Depends on E09.

### F — Character animations and customisation (12)

All interactions in this section are cosmetic except existing underlying actions. Reuse procedural models, miniature preview, avatar style, prop and motion systems. Sync visible animations to authorised observers; allow interruption; handle creature/model compatibility and reduced motion.

- [ ] **F01 — Emote wheel.** Player-selectable wave, bow, dance, kneel, laugh, point, cheer and salute; visible to others who can see the actor.
- [ ] **F02 — Sleeping animation.** Lie down/get up on beds or bedrolls; no automatic rests, recovery or time skip.
- [ ] **F03 — Eating animation.** Visibly eat at suitable props; no nutrition or hunger mechanic; preserve existing DM/item handling.
- [ ] **F04 — Sheathe/draw weapons.** Visual weapon visibility toggle and animation; preserve actual equipment/stats and applicable existing action rules.
- [ ] **F05 — Cosmetic backpacks.** Optional backpack styles in miniature customisation and preview; saved independently of actual inventory, capacity or equipment.
- [ ] **F06 — Magical weapon appearances.** DM/player-configurable cosmetic glow, particles and elemental appearance; never change damage or grant enchantments.
- [ ] **F07 — Facial expressions.** Optional selectable happy/angry/scared/confused expressions for supported models; neutral/reset and safe fallback.
- [ ] **F08 — Smithing animation.** Use anvil/forge with hammering animation and optional sound; no materials, produced items, skill checks or bonuses.
- [ ] **F09 — Alchemy animation.** Visually use alchemy equipment; no recipes, ingredients or potions produced.
- [ ] **F10 — Cooking animation.** Visually stir/use a pot or cooking station; no food produced or mechanical effects.
- [ ] **F11 — Workbench animation.** Visually work at a bench; no crafting or item production.
- [ ] **F12 — Playable instruments.** Select lute/flute/drum or other supported instrument and perform animation with original/licensed sounds; stop on demand, positional sound where available; no automatic Bardic Inspiration or bonuses. Depends on G01.

### G — Audio and environmental immersion (7)

- [ ] **G01 — Positional audio.** Extend existing Web Audio scene audio with listener position/orientation and distance attenuation/panning for game sounds and music/ambience sources. Preserve existing non-positional layers and user sound controls. Test two players at different distances, scene switching and mute. No microphone, voice chat or voice capture.
- [ ] **G02 — Object sound emitters.** DM can attach/enable a sound at a prop or location, choose volume/range and start/stop; support fireplaces, rivers, waterfalls, portals and bells using licensed/original sounds. Persist scene settings and do not expose hidden source metadata. Depends on G01.
- [ ] **G03 — Audio occlusion.** Muffle positional sources through walls, closed doors and floors, with smooth transitions; respect map/floor boundaries and update when doors open. Depends on G01/G02.
- [ ] **G04 — Footsteps.** Different appropriate sounds on grass, wood, stone, snow and water; tie to visible movement and avoid duplicate events or leaking hidden creature position. Depends on G01.
- [ ] **G05 — Rain interactions.** Cosmetic puddles, splashes and ripples during DM-selected rain; no default difficult terrain or stats changes. Respect performance/reduced motion.
- [ ] **G06 — Snow footprints.** Temporary cosmetic footprints in snow; DM-enabled if they could affect hidden information, do not reveal hidden actors or track them to unauthorised clients.
- [ ] **G07 — Ambient wildlife.** DM-placed/enabled decorative birds, butterflies, fireflies, rats or bats; cosmetic only, no independent creature AI or mechanical behaviour. Off by default unless explicitly enabled in a scene.

### H — Camping and transport (6)

- [ ] **H01 — Camping.** DM-authorised placement of tents, bedrolls and campfires; use existing props/lights and sleeping/cooking animations. No automatic overnight encounters, survival, rests or time advancement. Depends on F02/F10 for their animations.
- [ ] **H02 — Mounts.** Mount/dismount appropriate DM-selected creatures; handle rider association, occupancy, movement/turns, camera, visibility and synchronisation; DM can override. No mount autonomy.
- [ ] **H03 — Wagons.** Place wagon, board/leave passenger positions, designated DM/player driver and movement; persist riders, valid paths and collision. Depends on H02 where sharing transport architecture.
- [ ] **H04 — Carriages.** Extend wagon framework with carriage models, seats, boarding and authorised driver. Depends on H03.
- [ ] **H05 — Small boats.** Basic board/disembark, passenger seats and controlled movement on water; validate terrain and landing. No naval combat or sailing simulation. Reuse H03 transport framework.
- [ ] **H06 — Group travel.** Integrate mounts, wagons, carriages and boats where appropriate with existing scrolling travel: passengers stay correctly positioned, walking animation toggles and stops work; DM controls route/pace. Depends on H02–H05.

### I — Advanced environment interactions (8)

- [ ] **I01 — Destructible objects.** DM opts in per object, configures HP/defences/checks or manual destruction; show damage/destruction and update collision/vision. Preserve links and save state. No default universal destruction.
- [ ] **I02 — Moveable objects.** DM-enabled push/drag interactions for furniture, barrels and bodies; validate size, destination, movement/action costs where relevant, occupied tiles and links; sync and persist.
- [ ] **I03 — Environmental attacks.** DM-defined interactions such as dropping chandeliers; preview affected area and animate; resolve configured saves/damage through existing rules. Depends on C09 and E01 where applicable.
- [ ] **I04 — Explosive barrels.** DM-configured game prop trigger, area/damage/save and explosion effect; no default behaviour or real-world simulation. Depends on C09/I01.
- [ ] **I05 — Fire propagation.** DM-opt-in controlled spreading fire with bounded configured spread and visual effects; default disabled; DM stop/extinguish/override. No uncontrolled simulation or automatic campaign time. Depends on C09/I01.
- [ ] **I06 — Rope interactions.** DM-defined rope anchors and climbing/descending/crossing interactions; enforce traversal and permissions, animate and support manual DM rulings. Integrate E06 where relevant.
- [ ] **I07 — Rotating mechanisms.** Player rotates enabled statues/dials/objects; show state and animation, integrate configured puzzle trigger and reset. Depends on C09/C04.
- [ ] **I08 — Visual trigger editor.** Graphical event/condition/action editor with sequence/delay/reset controls, target picking, validation and test/preview mode. Use C09 schema, not a competing engine; never expose DM secrets or allow arbitrary code. Depends on C09.

### J — DM tools and world building (9)

- [ ] **J01 — DM-defined NPC routines.** DM chooses route/waypoints, activity, repeat/stop and pace; default off, explicit activation, pause and manual piloting override. Respect collision, floors and active combat; no autonomous AI, schedules or default behaviour.
- [ ] **J02 — Map ping.** DM can ping a tile/location for all or selected players; visual highlight expires, works with split scenes and never reveals undiscovered hidden content without DM authorisation.
- [ ] **J03 — Follow party leader.** Player opts in to follow a chosen eligible party character, can cancel at any time; safe pathfinding, spacing, blocked-path handling, combat stop and no involuntary scene transfers.
- [ ] **J04 — Mass creature controls.** DM multi-selects creatures, moves/relocates groups with valid footprints and preserved formation where possible; report blocked members; do not bypass combat or permissions.
- [ ] **J05 — Overworld map editor.** DM creates editable regional map with towns, roads, forests, mountains, dungeons and original/imported authorised map art where supported. Persist positions and links. No procedural world generator.
- [ ] **J06 — Linked world locations.** Link a regional location to existing playable 3D scenes; allow DM-approved navigation and view location information. Depends on J05.
- [ ] **J07 — Location discovery.** DM hides/reveals world locations; player view contains only permitted locations/links. Depends on J05/J06.
- [ ] **J08 — World map markers.** DM and authorised players add annotations and quest/point-of-interest markers with appropriate privacy, optionally link journal entries. Depends on J05/J07.
- [ ] **J09 — Overworld travel.** Link routes between locations to existing scrolling travel system, DM controls start/stop and arrival; optional descriptive route distances only. No automatic journey clock, random encounters or mandatory travel mechanics. Depends on J06–J08; integrate H06 if available.

## 5. Shared verification and progress

Each PR must include:
- Ticket ID and scope, branch name, PR link and dependencies verified on main.
- Automated test command(s), results, and limitations.
- Specific manual test steps with expected results; include DM/player separation, save/reload and existing functionality where relevant.
- Migration/compatibility notes, security/privacy checks and accessibility/performance considerations.
- The completed checkbox in this file, provisional until owner merge.

**Progress is measured from merged main only.** There are 88 tracked tickets: 36 ChatGPT and 52 Codex. Ticket counts are not effort estimates. If a ticket is too broad for one safe PR, split it into numbered subtickets in a branch/PR (without implementing unrelated features); preserve parent scope and only tick the parent once all subtickets are merged.

The backlog is a development plan, not a live deployment, and no feature in it may be considered approved for merging until Paolo has personally tested it.
