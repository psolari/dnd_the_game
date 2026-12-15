# Tablebound — approved development backlog

This is the source of truth for the next development work, approved scope, ownership and acceptance criteria. It reflects Paolo's decisions of 14 December 2026. Baseline: main at a4841582d2ffe0c2b8428f71c46a55b9f822b694. All tickets start unchecked; verify the current code before implementing because the repository may have changed.

## 1. Instructions for both development agents

When Paolo says **"implement the next steps"**, read this backlog from the latest remote main. Codex owns E–J; ChatGPT owns A–D. Follow your own ordered queue below; never take the other agent's work unless Paolo explicitly reassigns it. No additional feature briefing should be needed.

### Mandatory workflow: parallel rounds → separate branches → owner tests and merges → next round

**Two agents may work simultaneously, one ticket and one feature branch per agent per round.** Only Paolo may test-approve and merge into main. No implementation commits directly to main.

1. Fetch the latest remote main; read this file, inspect current branches, open PRs, existing implementation and tests. Preserve local uncommitted work. Use a separate checkout/worktree if needed; never reset or overwrite the owner's work.
2. Determine the current round from the table in section 2. The current round is the earliest round with any unchecked assigned ticket on merged main. Each agent may implement only its own unchecked ticket in that round. If a ticket is split into numbered subtickets, implement its earliest unchecked leaf subticket (including nested numbered subtickets) in a separate PR; after that merges, continue the next subticket within the same round on Paolo's next instruction. The other agent must not advance beyond this round until the parent ticket is checked on main. If your ticket is already checked on main, wait for the other agent; do not start a later round. If both are checked, advance to the next round on Paolo's subsequent instruction. In Codex-only rounds, ChatGPT has no assigned work.
3. Check for an existing branch or PR for your ticket before creating anything. If it is awaiting Paolo's test/merge, stop and report it. Make requested corrections on the same branch. A branch or PR for the other agent's current-round ticket is allowed. Never stack PRs or start multiple tickets per agent.
4. Verify explicit dependencies are merged on main, and compare the other agent's current ticket and any available diff against your proposed changes. Identify shared files, functions, schemas, permissions, event protocols and save migrations. Parallel development is allowed when changes are independent or safely separable. Shared files alone are not a blocker, but overlapping logic, incompatible contracts, significant merge risk or dependencies require sequential work: stop and explain the conflict, and let the prerequisite/first agent merge before starting the other ticket. Do not silently skip ahead or reassign work. If uncertain, ask Paolo to choose the order. If an assigned ticket already exists, verify against acceptance criteria and complete only missing work; use a documentation-only PR if fully implemented.
5. Create your own feature branch from the latest remote main, e.g. `feature/codex-g01-positional-audio` or `feature/chatgpt-b04-roll-requests`. Include the agent and ticket ID. **All implementation, tests, migrations, fixes and associated documentation MUST be committed to that branch. Never commit or push implementation changes directly to main.** The owner-authorised creation and administrative revision of this backlog on main are documentation-only exceptions, not permission to bypass the branch workflow for feature work.
6. Implement only your assigned ticket. Reuse the existing architecture; minimise changes to shared modules. Add regression tests, preserve old saves, update documentation, and ensure server-side permissions and multiplayer synchronisation. Do not add unrelated features or dependencies.
7. Run `npm test` and targeted tests. For visual work, smoke-test in a browser when possible, with separate DM/player sessions; use two players for visibility, ownership or synchronisation tests. Use disposable campaign data, not the owner's live save. Report exact results and anything that could not be run; never claim unrun tests passed.
8. In your feature branch, tick **only your own completed ticket** in BACKLOG.md. A checked box on an unmerged branch is provisional; only the checkbox on merged main counts. Preserve all other tickets, checkboxes, ownership, queue order and instructions. Leave incomplete work unchecked; describe limitations. Paolo does not need to edit the backlog himself.
9. Push your branch and open a PR to main. Include the ticket ID, round, branch, summary, exact automated test results, limitations, overlap/dependency review and step-by-step manual acceptance tests. Include local checkout/run instructions, for example:
   - `git fetch origin`
   - `git switch --track origin/<branch>` (or switch to the existing local branch)
   - macOS/Linux: `SAVE_FILE=data/backlog-test.json npm start`
   - PowerShell: `$env:SAVE_FILE='data/backlog-test.json'; npm start`
   Use a fresh test save or a separate copy of an existing campaign; do not commit saves or secrets. Then STOP and wait for Paolo. Only Paolo may merge, even if automated tests pass or he approves the implementation.
10. Paolo tests and merges the two PRs **one at a time**, in either order when independent. After the first merge, the remaining agent must refresh its existing feature branch from the updated main (merge main into the feature branch, or use a safe rebase only if appropriate and authorised). Resolve conflicts without discarding either implementation; for BACKLOG.md retain both completed checkboxes and all unrelated content. Re-run the full test suite and applicable integration/manual tests, update the PR and report any changed testing steps. Paolo tests the updated second branch before merging it. If the branch cannot be refreshed or tests cannot be run, disclose the blocker and stop rather than merging unverified work. Never merge main into the wrong checkout or push to main.
11. **Round completion gate:** both assigned tickets must be checked on remote main (and their implementation PRs merged) before either agent starts the next round. Codex-only rounds require just the Codex ticket. On Paolo's next "implement the next steps" instruction, both agents independently fetch remote main and derive the current round from the checkboxes; no chat memory or manual progress tracking is required. If a prior task is unmerged, report the remaining work and wait. An agent may never advance merely because its own task is done.
12. After a merge, the corresponding feature branch is no longer needed; Paolo may delete it. An already-merged stale branch does not block progress. An abandoned/unmerged branch should be explicitly resolved or superseded with Paolo's approval, not silently ignored or deleted. Never delete a branch with unmerged work without explicit authorisation.

If permissions or execution facilities are unavailable, report the blocker and precise verification steps. Do not bypass the workflow. A dependency marked complete only on an unmerged branch is not sufficient.

### Owner-approved independent development mode (15 December 2026)

Paolo explicitly authorises ChatGPT to continue all independent A–D work while Codex credits are unavailable, and to queue the corresponding specialist visual work for Codex. This section supersedes the synchronised round gate and one-ticket-only restrictions in steps 2–4, 6, 8–11 and section 2 while independent mode is active. Both agents still own their original tickets. The round table remains historical reference, not a mutual waiting gate; the later gameplay-first priority section governs Codex. Independent-mode follow-ups F14–F20 appear in the Codex queue and ticket list, rather than being inserted into that historical table.

- Select the earliest eligible own work, or group genuinely independent tickets into a clearly documented testing batch where this makes progress safer/faster. Record the reason for any reordered ticket; never skip actual dependencies. A missing Codex prerequisite or incompatible in-progress implementation blocks only affected tickets, not unrelated work. Check code and live PRs, not just checkbox names.
- One active feature branch/PR per agent (a batch may contain multiple scoped tickets, preferably separate commits). Each batch starts from current merged main, with explicit prerequisite checks; related prerequisites within the same batch must be implemented and tested in order. Do not start further dependent branches on unmerged changes. Owner can approve independent additional batches after testing/merging the current one. No direct implementation on main and no agent merges.
- Mark only actually completed tickets provisionally on the feature branch; leave incomplete work unchecked. Report what remains, exact tests, limitations and any unresolved dependencies. Keep the DM screen current. Update BACKLOG.md and README in the same PR.
- For each added mechanic needing specialist visual work, add a distinct or explicitly grouped Codex follow-up with mechanical prerequisites, event/state contract, animation acceptance criteria, privacy, reduced-motion and multiplayer tests. Codex follows the owner-approved gameplay-first queue; specialist visual follow-ups remain deferred behind gameplay and functional tools, with actual dependencies preserved. Keep both queues and counts consistent; never mark visual work complete merely because mechanics are complete.
- Continue this mode on subsequent owner instructions until Paolo requests the synchronised gate again. No unattended/background execution is implied. Each active implementation batch remains subject to owner testing and merge.

### Owner-approved Codex gameplay-first priority (15 December 2026)

Paolo has 49% of his weekly Codex allowance remaining with approximately 5.5 days until renewal and explicitly requests gameplay before cosmetic work. This priority policy persists until Paolo changes it; the owner-approved F15 exception below takes precedence; the budget figures are context, not a prediction or an automatic reset. It overrides the old F13 priority round, any requirement to complete F05 before F13, specialist-animation scheduling gates and historical paired-round ordering. The Codex queue and priority tiers in section 2 are the active execution order, including if the historical paired-round plan is later consulted. Existing ticket IDs, ownership, scopes and completion status are unchanged.

- Owner priority override (15 December 2026): finish the in-progress J02 (Map ping) and obtain owner test/merge approval, then implement F15 (player-led tavern contests and all tavern activity animations) as the very next Codex ticket, ahead of J04 and all other remaining work. F15 is explicitly promoted out of P4 for the beta one-shot; D01–D04 must be merged first. Owner scope change: Codex also owns the narrowly scoped D01–D04 player-versus-player gameplay revision within F15, so consent, opposed roll resolution and animations ship together in one PR; this explicitly overrides the usual A–D ownership split for this follow-up only. Do not interrupt J02 or skip F15 for other gameplay work once eligible. After F15 is tested and merged, resume the existing gameplay-first order. No other P4 ticket is promoted.
- Work on the earliest eligible unchecked Codex ticket in the active queue. Core rules, tactical options, functional player/DM tools, environmental mechanics and campaign travel/world tools come first. Necessary visual information, readable state indicators, previews, accessibility and synchronisation that make a mechanic usable are still part of its implementation; do not omit these or its tests. Additional polish, custom poses, particles, cosmetic models and audio-only enhancements belong in deferred visual tickets.
- Treat actual mechanical dependencies as hard gates: check the latest merged main and existing PRs. If a prerequisite is pending owner testing/merge (including PR #21), report it and continue with the next genuinely independent eligible gameplay ticket rather than falling back to cosmetics. Revisit skipped higher-priority tickets as soon as their prerequisites merge. No implementation may assume a provisional checkbox is merged. One active feature PR per agent and owner-only approval/merge remain required.
- Defer all P4 work until P1–P3 are complete or Paolo explicitly requests it. If all remaining higher-priority work is blocked, report the blockers and stop rather than spending the constrained allowance on polish. F13–F20 remain required specialist follow-ups, not deleted; their mechanical dependencies still apply. The previous F13/F05 scheduling link was only a priority rule, not a technical dependency. E09 remains a prerequisite for E10, and F10 remains a prerequisite for H01; both pairs are deferred together.
- Prefer well-scoped implementation batches only where they reduce duplicated effort without increasing merge risk. For a large ticket, split into independently testable numbered subtickets and deliver the playable core first, keeping the parent unchecked until all acceptance criteria are met. Use existing architecture and test coverage; retain mandatory DM screen updates. Do not start broad cosmetic refactors, optional asset generation or unrelated enhancements.

### Mandatory DM screen maintenance (both agents)

For every implementation ticket and subticket, review the DM screen (`public/dm-screen.mjs`, `public/dm-screen-reference.mjs` and related files) as part of acceptance. Add or update concise licensed rules and condition summaries whenever applicable rules change; add discoverable guidance for new features, DM controls and useful shortcuts (including player-only or cosmetic features where the DM needs to know how they work). Distinguish automated, manual and optional/house-rule behaviour. Keep the reference searchable, accurate, and free of duplicate or obsolete entries. Preserve DM-only permissions and clear private content during player preview and sign-out. Include necessary screen updates and regression/visibility checks in the same feature PR, not a future maintenance ticket. Every PR must state what was updated in the DM screen, or explicitly justify why no update is needed. Both agents must reconcile each other's screen entries when refreshing a branch after the first merge.

### Mandatory combat animation and visual feedback (both agents)

Every new combat mechanic must include appropriate visible feedback, including distinctive success/failure, ongoing state, movement, and ending animations where relevant. Mechanics remain server-authoritative; render only committed outcomes or explicitly authorised visible anticipation, never a guessed outcome or a cancelled/pending action as a success. Reuse the existing procedural character, motion, effects and sound systems. Respect actor visibility, split scenes, creature sizes/models, flight, reduced motion and interruption; provide a readable fallback for unsupported models. Animations must not change action costs, positions, dice, damage or other gameplay outcomes, block gameplay resolution, or introduce autonomous behaviours. ChatGPT implements the gameplay contracts and minimal feedback; Codex owns specialised animation/rendering work. If specialist work cannot be included safely in the mechanic's PR, add an explicit Codex visual follow-up ticket in the deferred visual tier, unless Paolo explicitly changes its priority. Its mechanical dependency must be merged before implementation. Each PR must identify its visual feedback, any outstanding animation dependency, and appropriate regression and multiplayer/browser acceptance checks. Preserve existing DM screen maintenance requirements.

### Codex model guidance

Paolo selects the model and reasoning effort in Codex; these are recommendations, not required model switches or assumptions about account access. As of 14 December 2026, OpenAI recommends GPT-6.2 Sol as the starting point for most Codex tasks ([model selection guidance](https://developers.openai.com/api/docs/guides/model-selection)).

- **Default:** GPT-6.2 Sol, High reasoning, Standard speed. Use Medium reasoning for smaller, well-scoped UI, cosmetic and animation tickets.
- **Complex:** GPT-6.3 Astra, High reasoning (if available in the model picker), for difficult multi-system changes: E01–E07, H02–H06, I08 and J05–J09. Use the strongest available Astra model or Sol High if the recommended model is unavailable.
- **Extra High:** reserve for difficult bugs, failed attempts or complex architecture requiring deeper analysis; not the default.
- Suggested next Codex tickets: E04 (complex rules/geometry), E03 (complex vision/permissions, after E04), J02 (small UI/state change), F15 (player-led contests and coordinated multiplayer tavern animations; High reasoning recommended), J04 (group movement/permissions), then E02 (complex spell lifecycle, after A08). Use the existing model guidance; Medium for small scoped tasks, High for cross-system gameplay, and Extra High only when justified.
- Keep model recommendations flexible as availability changes. Prefer Standard speed to conserve the usage allowance; do not initiate paid usage or change account settings.

### Product principles and boundaries

- Tablebound supports human-led tabletop D&D. The DM controls the world, story, encounters, loot and rulings; players control their roleplaying.
- Apply the licensed 2024 fifth-edition SRD where relevant. Preserve attribution; no unlicensed official adventures, artwork, monsters or other protected content. Label optional/house-rule effects. Give DMs overrides where appropriate.
- Preserve the Node.js, native JavaScript, custom WebGL and server-authoritative multiplayer design. Avoid unnecessary dependencies. Keep private DM data and hidden actors/objects off unauthorised clients; do not rely on hiding them in the UI.
- Existing saved campaigns must remain usable; new fields need safe defaults and migration tests. Respect split parties, separate scenes/floors, creature sizes, flight, vision and accessibility settings.
- No autonomous RPG systems. NPC routines, world triggers and ambient wildlife are explicitly configured/enabled by the DM; no default autonomous creature behaviours. The DM can pause, stop or override routines.
- No voice chat, first-person camera, automatic clock/calendar, automatic day/night cycle, hunger/survival system, fishing or resource gathering.
- Crafting/professions are purely visual/audio animations. No recipes, ingredients, item production, XP, stat changes or other mechanical effect. Backpacks are appearance choices only and independent of inventory.
- No interactive merchants, player trading/shared inventory, automated corpse looting, dialogue trees or automated language translation/obfuscation. Roleplaying remains manual. Tavern minigames are approved as optional recreational flavour, not progression/economy systems; no automatic rewards or wagers. After F15, player-versus-player tavern activities are entirely player-led and mutually consensual, with server-resolved opposed rolls or existing minigame rules and no DM adjudication or approval; the DM continues to control NPC participants.
- No random encounter or random loot generators. NPC generator is approved only as an editable DM preparation tool; nothing is spawned without approval.
- Deferred/out of scope: procedural town/dungeon generation, bastions/property, naval adventures and ship combat, community adventure library/marketplace, optional enemy combat AI. Small boats and basic transport are in scope, not naval warfare.
- Campaign time remains DM-controlled; use combat rounds, explicit DM decisions and existing duration controls where appropriate. No new global clock.

## 2. Execution queues (one ticket per PR)

These queues prioritise gameplay and functional tools before visual polish, minimise overlap and preserve real dependencies. A–D belong to ChatGPT; E–J belong to Codex. Dependencies are additional gates, not permission to implement another agent's ticket. The owner-approved Codex gameplay-first order takes precedence over historical paired rounds.

**ChatGPT order:** B04 → B05 → B06 → A01 → A03 → B01 → B03 → A02 → A04 → A05 → A06 → A08 → A07 → A09 → A10 → D01 → D02 → D03 → D04 → B02 → B07 → B08 → B09 → B10 → B11 → B12 → B13 → C01 → C09 → C02 → C03 → C04 → C05 → C06 → C07 → C08.

**Codex order:** G01 → G02 → G03 → E01 → F01 → F02 → F03 → F04 → E04 → E03 → J02 → F15 → J04 → E02 → E05 → E06 → E07 → J03 → I08 → I01 → I02 → I03 → I04 → I06 → I07 → I05 → J01 → J05 → J06 → J07 → J08 → H02 → H03 → H04 → H05 → H06 → J09 → F13 → F14 → F16 → F17 → F18 → F19 → F20 → E09 → E10 → E08 → F10 → H01 → F05 → F06 → F07 → F08 → F09 → F11 → F12 → G04 → G05 → G06 → G07.

**Active Codex priority tiers (unchecked tickets only; order within each tier is intentional):**

- **P1 — Core rules and table controls, plus owner-prioritised tavern contests and animations:** E04 → E03 → J02 → F15 → J04 → E02 → E05 → E06 → E07 → J03.
- **P2 — Interactive environments and DM encounter tools:** I08 → I01 → I02 → I03 → I04 → I06 → I07 → I05 → J01.
- **P3 — World building and functional transport:** J05 → J06 → J07 → J08 → H02 → H03 → H04 → H05 → H06 → J09.
- **P4 — Deferred specialist feedback, cosmetic and roleplay extras:** F13 → F14 → F16 → F17 → F18 → F19 → F20 → E09 → E10 → E08 → F10 → H01 → F05 → F06 → F07 → F08 → F09 → F11 → F12 → G04 → G05 → G06 → G07.

### Historical development rounds (reference only)

The table preserves the original approved pairings and historical round numbers for traceability. It no longer gates Codex execution or gives F13 precedence. The gameplay-first queue above governs Codex; actual dependencies, one active feature PR per agent and owner-only merges still apply. ChatGPT independent-mode instructions remain unchanged. A return to a synchronised round gate requires an explicitly approved new plan consistent with the current priorities.

| Round | ChatGPT | Codex |
| ---: | --- | --- |
| 1 | B04 — Request a roll | G01 — Positional audio |
| 2 | B05 — Secret dice rolls | G02 — Object sound emitters |
| 3 | B06 — Group checks | G03 — Audio occlusion |
| 4 | A01 — Short rests | E01 — Area spell targeting |
| 5 | A03 — Heroic Inspiration | F01 — Emote wheel |
| 6 | B01 — Encounter difficulty calculator | F02 — Sleeping animation |
| 7 | B03 — DM screen | F03 — Eating animation |
| 8 | A02 — Class abilities | F04 — Sheathe/draw weapons |
| 9 | A04 — Grappling and shoving | F05 — Cosmetic backpacks |
| 10 | — | F13 — Grapple and shove animations |
| 11 | A05 — Ready action | F06 — Magical weapon appearances |
| 12 | A06 — Additional reactions | F07 — Facial expressions |
| 13 | A08 — Condition duration tracker | F08 — Smithing animation |
| 14 | A07 — Legendary creatures | F09 — Alchemy animation |
| 15 | A09 — Level-up wizard | F10 — Cooking animation |
| 16 | A10 — Environmental damage | F11 — Workbench animation |
| 17 | D01 — Tavern dice games | F12 — Playable instruments |
| 18 | D02 — Tavern card games | G04 — Footsteps |
| 19 | D03 — Arm wrestling | G05 — Rain interactions |
| 20 | D04 — Drinking contests | G06 — Snow footprints |
| 21 | B02 — NPC generator | G07 — Ambient wildlife |
| 22 | B07 — Session checkpoints | E08 — Critical hit effects |
| 23 | B08 — Combat undo | E09 — Death animations |
| 24 | B09 — Scene duplication | E10 — Ghost spectator mode |
| 25 | B10 — Campaign import/export | E04 — Cover |
| 26 | B11 — Pause game | E03 — Stealth and hiding |
| 27 | B12 — Turn notifications | E02 — Persistent spell effects |
| 28 | B13 — Session recap | E05 — Summoning/companions |
| 29 | C01 — Keys and locks | E06 — Jumping |
| 30 | C09 — Advanced trigger logic | E07 — Swimming |
| 31 | C02 — Combination locks | J02 — Map ping |
| 32 | C03 — Item placement puzzles | J03 — Follow party leader |
| 33 | C04 — Switch sequence puzzles | J04 — Mass creature controls |
| 34 | C05 — Hidden compartments | J01 — DM-defined NPC routines |
| 35 | C06 — Illusory walls | I01 — Destructible objects |
| 36 | C07 — Magical mirrors | I02 — Moveable objects |
| 37 | C08 — Disguised mimics | I03 — Environmental attacks |
| 38 | — | I04 — Explosive barrels |
| 39 | — | I05 — Fire propagation |
| 40 | — | I06 — Rope interactions |
| 41 | — | I07 — Rotating mechanisms |
| 42 | — | I08 — Visual trigger editor |
| 43 | — | H01 — Camping |
| 44 | — | H02 — Mounts |
| 45 | — | H03 — Wagons |
| 46 | — | H04 — Carriages |
| 47 | — | H05 — Small boats |
| 48 | — | H06 — Group travel |
| 49 | — | J05 — Overworld map editor |
| 50 | — | J06 — Linked world locations |
| 51 | — | J07 — Location discovery |
| 52 | — | J08 — World map markers |
| 53 | — | J09 — Overworld travel |

To start, Paolo can tell Codex **"Implement the next steps in BACKLOG.md"**. Fetch latest main and select the earliest eligible unchecked ticket from the active gameplay-first queue; do not use historical round numbers to choose work. Report skipped dependencies and continue with the next eligible gameplay ticket under the independent-mode rules.

### Independent-mode batch record (provisional until owner merge)

- Batch 1 — `feature/chatgpt-independent-dm-tools`: B02, B09, B11, B12, B13 and D01–D04. Reordered these nine independent tickets to deliver cohesive preparation/session tools and consent-based recreation without touching the specialised animation or combat-reaction pipelines. No Codex prerequisites; A04 is merged. All implementation checkboxes remain provisional until the owner merges this batch. Static map groups duplicate; scrolling travel routes are explicitly unsupported. Turn notifications are visual-only and based on the visible order. Recap uses retained unrestricted history and shared journal entries. Tavern games are two-creature, free-roam, no-stakes activities; drinking is roleplay only.
- Animation follow-ups F14 and F15 are recorded for Codex. F14 remains deferred to P4 and addresses already-merged A02; F15 requires this batch merged and is now explicitly promoted to immediately after J02 by the owner. B02/B09/B11/B12/B13 are editing, preparation or UI tools and do not require character animations; the turn/pause indicators are included in this batch.
- At Paolo's explicit request, the same branch/PR #21 is extended with B07/B08, A08/A09/A10 and C01–C09 (14 additional tickets; 23 total in this PR). Prerequisites implemented in branch before dependent features. F16/F17 are new specialist visual follow-ups. All checkboxes remain provisional until owner merge and full integration testing.
- A07 implemented provisionally on PR #21 with DM-configured action costs, tracked legendary and lair timing windows, resistance budgets and manual effect/save adjudication. B10 portable transfer implemented provisionally with idle guard, bounded validation and embedded music, migrated view preflight, host backup and revision-bound DM confirmation. Browser sessions/checkpoints/history excluded. A05 Ready implemented provisionally: declared trigger, reaction and action expenditure, spell slot reservation/concentration, one attack and single-target spell resolution, DM-adjudicated area/other actions/movement. A06 provisionally implemented on this branch: Counterspell interrupts single-target/area/Ready declarations, Hellish Rebuke follows committed damage, Feather Fall intercepts the built-in falling hazard in combat. Automatic lowest available slot, no reaction-spell chains or multi-target fall timing; DM handles exceptions. Full integration/reload testing outstanding. Continue on this branch if PR #21 is open. F18–F20 queue specialist visuals. All ChatGPT-owned parents are provisionally implemented; integration/owner verification and Codex work remain.

## 3. ChatGPT-owned tickets (36)

### A — D&D mechanics (10)

- [x] **A01 — Short rests.** DM grants individual/group short rests; players select eligible Hit Dice (including multiclass dice), recover HP and appropriate short-rest resources/Pact Magic; validate availability and combat restrictions. No automatic time progression. Verify depleted dice/slots, HP cap and persistence.
- [x] **A02 — Class abilities.** Implement licensed class-feature resources and selectable actions, starting with Rage, Sneak Attack, Action Surge, Second Wind and Bardic Inspiration; apply eligibility, action/bonus-action costs, duration, scaling and rest recovery. Use data-driven support for other applicable SRD features; document any manual-only features and test each automated ability. Keep DM overrides. Depends on A01; coordinate with A08 for general durations.
  - [x] **A02.1 — Fighter resource framework.** Data-driven class-level counters, Second Wind and Action Surge, rest recovery, DM overrides and DM screen updates. Provisional until merged.
  - [x] **A02.2 — Rage.** Barbarian resource, activation/extension/end, qualifying Strength benefits, resistance, damage, duration, spell/concentration restrictions and rest recovery. Depends on A02.1.
  - [x] **A02.3 — Sneak Attack.** Rogue eligibility, finesse/ranged, advantage/adjacent ally, disadvantage exclusion, optional damage once per turn including reactions, scaling, criticals. Depends on A02.1.
  - [x] **A02.4 — Bardic Inspiration and remaining feature coverage.** Grant, expiry, use after failed eligible D20 Test before final resolution, scaling, recovery, visibility; evaluate other applicable licensed features for data-driven support and document manual-only features. Depends on A02.1. Combined A02.2–A02.4 in one owner-requested PR. Provisional until merged. Automated named features and related recovery; explicit manual limitations documented in README and DM screen. No global time progression.
- [x] **A03 — Heroic Inspiration.** DM award, eligible transfer and explicit spend to reroll an eligible die; prevent duplicate expenditure and enforce 2024 rules. Test persistence and human rest interaction.
  - [x] **A03.1 — Core awards and voluntary rolls.** Award, redirect excess awards, human long-rest interaction, one-die reroll of voluntary quick dice and sheet checks/saves, correct advantage/disadvantage and private results. Regression tests. Provisional until merged.
  - [x] **A03.2 — Requested rolls and non-combat recovery.** Integrate a persisted pre-finalisation choice into DM-requested rolls (including group checks and a privacy-safe blind-roll policy), short-rest Hit Dice, item healing and other non-combat automated checks. Do not publish a final group result or apply healing/check effects before the player decides or DM resolves. Reuse A03.1 replacement and award logic, validate all permissions and retries, and ensure reconnect/cancellation safety. Depends on A03.1.
    - [x] **A03.2.1 — Requested and short-rest roll reviews.** Persist one pre-finalisation review per character, retain blind result privacy, defer group resolution and Hit Die healing, allow the DM to keep/cancel for absent players. Provisional until merged.
    - [x] **A03.2.2 — Other non-combat automated checks and recovery.** Extend the review mechanism to item and fountain healing, search, unlocking, disarming and consequential non-combat trap rolls. Validate world context before resolution; avoid replaying movement, triggers or resource expenditures. Depends on A03.2.1. A03.2 and A03.3 implemented together in one owner-requested final A03 PR. Provisional until merged.
  - [x] **A03.3 — Automated combat rolls.** Integrate Inspiration decisions before applying attack rolls, damage, spell rolls/saves, initiative, death saves and other consequential combat dice. Preserve existing reaction/turn/area-targeting and visibility systems, avoid rerunning actions or duplicating damage/resources. DM can resolve/pass for absent players. Depends on A03.2. Final A03 PR combines A03.2.2 and A03.3 per Paolo's explicit instruction. Automated gameplay dice are opt-in per character (default off); persisted consequential reviews temporarily pause campaign gameplay until keep/reroll or DM cancellation. Only the final isolated draft is committed. A03 parent and its remaining checkboxes are provisional until owner merge.
- [x] **A04 — Grappling and shoving.** Implement 2024 unarmed strike options, correct saves/DC and size/reach limits, grapple condition, escape, release, push/prone and movement implications. Respect flight and creature footprints. DM override; test movement and resource use.
- [x] **A05 — Ready action.** Record action and player-defined trigger; DM/player resolves when the trigger occurs; enforce reaction expenditure and relevant spell/concentration handling. No autonomous natural-language trigger interpretation.
- [x] **A06 — Additional reactions.** Extend existing Shield/opportunity reaction pipeline for eligible licensed reactions including Counterspell, Hellish Rebuke and Feather Fall. Implement appropriate triggers, range, resources, pass/DM resolution and prevent repeated reactions; handle reloads and split parties.
- [x] **A07 — Legendary creatures.** DM-configured legendary actions/resistances and lair actions; support appropriate timing, resource budgets and resets. DM chooses when they occur; no AI.
- [x] **A08 — Condition duration tracker.** Track source, expiration by turn/round or explicit removal, including concentration linkage as applicable. DM can edit/remove effects; old manually applied conditions remain manual. Test rest, combat end and save/reload.
- [x] **A09 — Level-up wizard.** Guide players through HP, class/subclass, multiclass, spell/feat and resource choices; preview changes and require confirmation; preserve custom sheet values and DM overrides. Use licensed choices or user-authored manual entries. Coordinate with A02.
- [x] **A10 — Environmental damage.** DM-configurable hazards and manual fall/drowning/lava damage controls; validate saves, damage and relevant resistances. No automatic survival system; coordinate with Codex traversal and environmental triggers.

### B — DM tools (13)

- [x] **B01 — Encounter difficulty calculator.** Use 2024 encounter XP budgets for selected party levels and chosen enemy groups; clearly label estimates and manual adjustments. No random generation.
- [x] **B02 — NPC generator.** Generate editable suggested names, appearances, occupations, personalities and characteristics from original/licensed data; preview before DM saves/places anything. No automatic NPC placement or behaviour.
- [x] **B03 — DM screen.** Dedicated quick-reference panel for licensed rules, campaign notes, DCs, conditions and frequent controls; accessible during play without disclosing DM-only information.
- [x] **B04 — Request a roll.** DM selects player(s), ability/skill/save/custom dice, advantage/disadvantage and optional private DC; player receives actionable prompt, server resolves dice and reports result to intended recipients. Prevent duplicate submissions, handle reconnects and permit cancellation. Foundation for B05/B06.
- [x] **B05 — Secret dice rolls.** DM can roll privately and optionally reveal later; enforce server-side visibility across logs, event streams and reloads. Also support private requested rolls. Player-controlled public/private toggle for voluntary dice and sheet checks; private results visible only to the rolling account and DM, independent of DM-requested roll settings. Depends on B04.
- [x] **B06 — Group checks.** Request the same roll from selected party members, track individual results and optionally show group outcome under 2024 rules; DM can adjudicate. Depends on B04/B05.
- [x] **B07 — Session checkpoints.** Named snapshots with creation time, restore confirmation and safety backup; preserve campaign, actors, journal, scenes, relevant assets and permissions. DM only. Test restore/reload and avoid exposing secrets.
- [x] **B08 — Combat undo.** Undo recent combat action(s) with authoritative state restoration of HP, movement, slots, resources, conditions, initiative and related log/events; block unsafe undo across conflicting changes. DM only; depends on B07 or compatible transaction infrastructure.
- [x] **B09 — Scene duplication.** Clone scene terrain, objects and settings with fresh IDs; correctly remap internal links and handle external links/floors explicitly. Do not duplicate active player characters or combat by default.
- [x] **B10 — Campaign import/export.** Versioned portable export and validated import with asset handling, safe limits, migration, backup and DM confirmation; exclude active authentication tokens and secrets. Never overwrite live data without explicit confirmation. Coordinate with B07.
- [x] **B11 — Pause game.** DM pause/resume prevents player movement and interactions at server level while retaining appropriate DM controls and communication. Specify scope for split parties and restore cleanly on reconnect.
- [x] **B12 — Turn notifications.** Current/upcoming turn indicators and optional visual/audio notification; respect user volume/preferences and separate encounters. Avoid repeated notifications on refresh.
- [x] **B13 — Session recap.** Generate an editable, preferably deterministic draft from selected session history and journal entries; DM reviews before sharing. No external AI service required, no invention of events, no disclosure of private notes.

### C — Environment / trigger logic (9)

- [x] **C01 — Keys and locks.** DM associates keys with specific doors/chests; validate possession, locks and unlock permissions; retain existing lock-check interactions and DM overrides.
- [x] **C02 — Combination locks.** DM defines code/password; players enter it, success unlocks or triggers a configured effect. Never send the secret solution to players. Depends on C01.
- [x] **C03 — Item placement puzzles.** Configure required item and target; player chooses placement, DM controls whether item is consumed/returned and resulting trigger. No crafting economy. Depends on C09.
- [x] **C04 — Switch sequence puzzles.** Define ordered switches, reset behaviour, and success/failure actions; persist progress and test concurrent interactions. Depends on C09.
- [x] **C05 — Hidden compartments.** DM configures concealed compartment, discovery check and contents using existing loot/visibility systems. No random loot; prevent premature disclosure.
- [x] **C06 — Illusory walls.** DM marks a wall as illusory and specifies reveal behaviour, visibility and traversal. Server enforces discovery; coordinate rendering/vision as needed, but keep scope to the agreed wall interaction.
- [x] **C07 — Magical mirrors.** DM-authored clues and/or linked portal activation; use existing handout and scene-transfer permissions. Depends on C09.
- [x] **C08 — Disguised mimics.** DM chooses a licensed/original creature and disguised prop; on configured trigger reveal/replace prop with creature at valid position. DM defines combat initiation and loot. No autonomous attacks. Depends on C09.
- [x] **C09 — Advanced trigger logic.** Extend existing trigger schema with explicit events, conditions, ordered actions, safe delays, reset rules and state persistence; support DM-defined sequences. Validate target IDs, guard recursion/loops, enforce visibility, provide migration and tests. No arbitrary executable scripts or random outcomes. Provide a usable basic editor/schema and document interface for Codex I08.

### D — Recreational flavour (4)

- [x] **D01 — Tavern dice games.** Optional player-initiated recreational dice activity, server-resolved and visible to participants; no automatic rewards, wager transfers or character-stat changes.
- [x] **D02 — Tavern card games.** Optional simple shared card activity with fair server-side shuffle, private hands and participant permissions; no automatic rewards or wagers.
- [x] **D03 — Arm wrestling.** Optional consenting player/NPC contest, with DM choosing whether to use checks and declaring outcome if desired; no automatic injury, progression or reward.
- [x] **D04 — Drinking contests.** Extend existing ale interaction with optional consensual contest; reuse existing reduced-motion settings, no new progression, stat penalties or automatic rewards.

## 4. Codex-owned tickets (60)

### E — Combat and magical effects (10)

- [x] **E01 — Area spell targeting.** Add point-on-ground targeting and sphere/cone/line/cube preview on the 5-ft grid; show eligible affected creatures (including allies where relevant), range and legal placement, then confirm. Server calculates actual targets including size, altitude, barriers and spell-specific rules; no leaking unseen actors. Preserve creature-targeted spells, correct slots, damage and DM overrides. Test Fireball, directional spells and invalid placement.
- [ ] **E02 — Persistent spell effects.** Render and persist spell areas such as Web, Grease, Darkness, Fog Cloud, Wall of Fire and Spirit Guardians; integrate vision, movement, saves and damage only as appropriate for the licensed spell. Use source/duration/concentration and DM removal; moving effects follow the caster where required. Test split scenes, expiration, dispel/ending concentration and reconnect. Depends on E01 and A08.
- [x] **E03 — Stealth and hiding.** Integrate 2024 Hide action, applicable checks and individual detection into server vision; preserve DM ability to reveal/override and prevent hidden coordinates or identities leaking. Test different observers, light and cover, attack/reveal and reconnect. Depends on E04.
- [x] **E04 — Cover.** Calculate half, three-quarters and total cover from relevant geometry/creatures using existing line-of-sight, size and elevation systems; apply only to qualifying attacks/saves. Show applicable preview and DM override. Test doorway, obstacle, flight and creature footprints.
  - [x] **E04.1 — Attack cover.** Calculate geometry and intervening-creature cover for weapon and spell attack rolls, including Ready and opportunity attacks. Show the bonus in the roll and add a visibility-safe target preview and DM override.
  - [x] **E04.2 — Dexterity saves and area cover.** Apply cover to qualifying Dexterity saves against targeted and area effects without duplicating shield or other bonuses. Use the effect's point of origin and existing area spell and reaction rules. Show per-target cover where visible and test total cover, area exceptions and save review. Depends on E04.1. Tick E04 once this is merged.
- [ ] **E05 — Summoning/companions.** DM-approved assignment of familiars, companions and summoned creatures to player control; own movement/actions/permissions as applicable. Add dismissal and expiry, prevent acting as unauthorised actors, support multiple controlled creatures without breaking character selection.
- [ ] **E06 — Jumping.** Select jump destination, validate distance, path, height and movement budget under applicable rules; animate and synchronise landing. DM override and handle blocked landing safely.
- [ ] **E07 — Swimming.** Water traversal, swim animation and applicable swim movement costs; preserve ordinary obstacles and flying. No automatic drowning system; DM hazard controls from A10 where relevant.
- [ ] **E08 — Critical hit effects.** Optional short visual/sound feedback for server-confirmed criticals; do not delay combat resolution or alter damage. Respect reduced motion and audio settings.
- [ ] **E09 — Death animations.** Appropriate collapse/defeat poses; distinguish unconscious/downed PCs from dead actors, restore on healing/revival and preserve visibility/footprints. No automatic corpse looting.
- [ ] **E10 — Ghost spectator mode.** Optional DM-enabled spectator camera for dead characters only; restrict to DM-authorised visibility and scene, no movement/interaction or hidden data leak. Can disable immediately. Depends on E09.

### F — Character animations and customisation (20)

All interactions in this section are cosmetic except existing underlying actions. Reuse procedural models, miniature preview, avatar style, prop and motion systems. Sync visible animations to authorised observers; allow interruption; handle creature/model compatibility and reduced motion. Follow the mandatory combat animation and visual feedback requirement above.

- [x] **F01 — Emote wheel.** Player-selectable wave, bow, dance, kneel, laugh, point, cheer and salute; visible to others who can see the actor.
- [x] **F02 — Sleeping animation.** Lie down/get up on beds or bedrolls; no automatic rests, recovery or time skip.
- [x] **F03 — Eating animation.** Visibly eat at suitable props; no nutrition or hunger mechanic; preserve existing DM/item handling.
- [x] **F04 — Sheathe/draw weapons.** Visual weapon visibility toggle and animation; preserve actual equipment/stats and applicable existing action rules.
- [ ] **F05 — Cosmetic backpacks.** Optional backpack styles in miniature customisation and preview; saved independently of actual inventory, capacity or equipment.
- [ ] **F06 — Magical weapon appearances.** DM/player-configurable cosmetic glow, particles and elemental appearance; never change damage or grant enchantments.
- [ ] **F07 — Facial expressions.** Optional selectable happy/angry/scared/confused expressions for supported models; neutral/reset and safe fallback.
- [ ] **F08 — Smithing animation.** Use anvil/forge with hammering animation and optional sound; no materials, produced items, skill checks or bonuses.
- [ ] **F09 — Alchemy animation.** Visually use alchemy equipment; no recipes, ingredients or potions produced.
- [ ] **F10 — Cooking animation.** Visually stir/use a pot or cooking station; no food produced or mechanical effects.
- [ ] **F11 — Workbench animation.** Visually work at a bench; no crafting or item production.
- [ ] **F12 — Playable instruments.** Select lute/flute/drum or other supported instrument and perform animation with original/licensed sounds; stop on demand, positional sound where available; no automatic Bardic Inspiration or bonuses. Depends on G01.

- [ ] **F13 — Grapple and shove animations (deferred visual follow-up).** Depends on A04 merged on main. Reuse the existing server-authoritative unarmed manoeuvre outcomes, tracked grapple state and movement events. Provide distinct, coordinated character animations: grapple attempt (reach towards defender), successful grapple (sustained holding/restraint pose), failed attempt (defender resists or pushes away), dragging (both characters move together while held), shove (push and target stumble in the actual resolved direction/distance, including blocked shove feedback), knock prone (fall into the existing prone pose), successful escape (break free), failed escape (remain held), and voluntary release or automatic grapple cleanup (return to appropriate normal/condition pose). Make player-initiated and DM-controlled/NPC manoeuvres equally visible to authorised observers. Pending save/Inspiration choices must not appear as a committed success; cancelled actions must clear any anticipation. Derive persistent poses from the current authoritative grapple/condition state after reconnect, and play transient animations once per committed event, not on every view update. Handle different creature sizes/footprints, humanoid and non-humanoid models with safe fallback, sheathed equipment, collision, interrupted moves, blocked dragging, death/incapacitation, scene transfers, removal and simultaneous combat. Respect hidden actors, split scenes, reduced motion and performance. Do not add mechanical effects, change A04 eligibility, force movement, delay gameplay resolution, or reveal private roll details. Reuse licensed/original visual assets only. Update the DM screen and README with the visual behaviour and manual limitations. Add regression tests for state-to-animation mapping, event deduplication, cleanup, privacy and compatibility; browser acceptance with DM and two players covering all outcomes, reconnect, cancelled decisions and reduced motion. **Schedule: P4 deferred specialist feedback. A04 must be merged; F05 is not a technical prerequisite.**

- [ ] **F14 — Class ability visual feedback (deferred visual follow-up).** Depends on A02 merged. Add distinct original/licensed visual cues for Second Wind (healing), Action Surge, Rage activation/ongoing pose/end, Sneak Attack on qualifying committed hits, Bardic Inspiration grant/received die/spend and relevant recovery. Do not change class resource limits, actions, damage, rolls, or disclose private results. Persistent visual state follows authorised actor projection; transient effects deduplicated from committed events, never played as success for pending/cancelled decisions. Respect supported creature models, weapon visibility, conditions, scene boundaries, hidden actors, reduced motion and sound settings. DM screen guidance, regression and DM/two-player browser tests. Deferred P4; follow the active Codex queue.
- [ ] **F15 — Player-led tavern contests and activity animations (owner-prioritised, next after J02).** Depends on D01–D04 merged. **Mandatory gameplay revision before animation integration:** For two player-controlled characters, one player invites the other with the activity and its resolution rules clearly stated; the invited player accepts or declines. Acceptance constitutes mutual consent to start, including consent to the applicable opposed rolls. No DM approval, roll request, manual adjudication, outcome declaration or advance-round action is required or offered for PvP. Arm wrestling automatically resolves opposed server-rolled d20 Strength checks (ability modifiers); drinking contests resolve opposed server-rolled d20 Constitution checks (ability modifiers), with the higher total winning and equal totals drawing. Show both participants' committed rolls, modifiers, totals and outcome. Existing dice matches already use opposed 2d6 rolls over three rounds and card matches already use private card choice and rank comparison; retain those player-led rules without imposing an unrelated additional ability check. Both players may decline/cancel, and may mutually consent to a rematch via a fresh invitation; no forced play, automatic rerolls or stat/resource effects. Preserve existing ale eligibility, proximity, visibility, combat and interruption restrictions. The server validates ownership, consent, status/version and eligibility; reject stale/duplicate requests and attempts by third parties (including DM acting as adjudicator) to resolve PvP. Retain the DM's existing NPC control and ordinary session safety/cancellation controls, but no routine DM participation in PvP. Preserve old saves; handle existing pending DM-adjudicated PvP contests safely without resolving them without mutual consent. Update UI, README and DM screen to distinguish player-led PvP and DM-controlled NPC contests. Test every activity with two player sessions and no connected DM, including accept/decline, rolls/results, draw, rematch, cancellation, privacy, reconnect, duplicate requests and NPC regression. Record the new contract for the animation layer. All four activities must receive actual in-world character/prop animations, not just UI indicators: coordinated two-participant dice rolling (pick up, shake, roll, dice settle and outcome reaction), card games (deal, hold/select privately, play and simultaneous reveal, outcome reaction), arm wrestling (start, grip, sustained effort, win/loss/draw and release), and drinking contests (raise tankards, drink, cheer/outcome and return to idle). Drinking remains optional consensual roleplay with a recreational contested roll for PvP, but its animation support is mandatory for F15 completion. Use appropriate visible props and coordinated participant poses with safe fallbacks; do not require forced seating. Verify all four activities individually with DM and two players before marking complete. Reuse the persisted tavernGames projection (id, mapId, participants, status, version, round, playedIds, rounds, winner) and existing procedural motion; render only authorised, committed states and outcomes. Card faces must remain private until both plays resolve; never expose private hands to another player or DM, never animate an unaccepted invitation as an active game. Respect cancellation, movement, combat start, scene transfer, visibility, unsupported models and reduced motion; clean up on reconnect and avoid replaying transient events. No wagers, rewards, intoxication/stat changes, item consumption, forced seating or automatic NPC play. Add DM screen guidance and multiplayer/browser tests for each of the four activities, including private card choice, cancellation, reconnect and reduced motion. **Schedule: P1 owner exception, immediately after J02 is merged; before J04.**

- [ ] **F16 — Condition, hazard and advancement visual feedback (deferred visual follow-up).** Depends on A08/A09/A10 merged. Reuse authoritative actor conditions, HP and committed Chronicle outcomes. Readable condition start/ongoing/end cues, distinct environmental damage visuals when applicable and optional non-mechanical level-up feedback. No private/hidden source disclosure, pending-save success, automatic movement, damage or progression. Respect multiple sources, reduced motion, sound settings, split scenes, restore/reconnect and unsupported models. Add DM screen guidance and regression/multiplayer tests. Deferred P4; follow the active Codex queue.
- [ ] **F17 — Puzzle, mirror and mimic visual feedback (deferred visual follow-up).** Depends on C01–C09 merged. Use only permitted object state and committed outcomes: key/combination unlock, compartment reveal, item placement, switch operation, visible mechanism/delayed effects, illusion dissipating, mirror clue shimmer/portal reveal, and coordinated disguise-to-creature reveal at valid footprint. Do not expose hidden solutions, secret combinations, private clue text, concealed creature identity, sequence progress or queued effects. Improve basic mirror visuals with original/licensed assets. No automatic movement, attack, resource changes or additional triggers. Respect visibility, split scenes, reduced motion, restore/reconnect and deduplicate events. Add DM screen guidance and multiplayer regression tests. Deferred P4; follow the active Codex queue.

- [ ] **F18 — Legendary creature visual feedback (deferred visual follow-up).** Depends on A07 merged. Optional generic cues for committed legendary action, resistance and lair declarations, using authorised Chronicle events and current scene/actor visibility. Never suggest an unadjudicated attack hit, successful spell, damage or movement; do not expose private ability names, budgets or timing windows. Deduplicate events, respect reduced motion and unsupported models, and add DM screen guidance and two-player/DM regression checks. Deferred P4; follow the active Codex queue.

- [ ] **F19 — Ready action visual feedback (deferred visual follow-up).** Depends on A05 merged. Add optional visible anticipation/holding pose and release/cancel/expiry cues from authorised committed state/events, without exposing private trigger, spell slot or target choices. Existing attack/spell visuals remain authoritative. No implied area targeting or movement, no mechanics changes. Respect interruption, loss of concentration, visibility, split scenes, reduced motion, reconnect and model compatibility. DM screen, regression and two-player tests. Deferred P4; follow the active Codex queue.
- [ ] **F20 — Additional reaction visuals (deferred visual follow-up).** Depends on A06 merged. Add Counterspell interruption, Hellish Rebuke fire and Feather Fall effects only for committed authorised events, with no inferred target geometry or hidden caster reveal. Respect split maps, reconnect, reduced motion and reaction outcome; no mechanical changes. Deferred P4; follow the active Codex queue.

### G — Audio and environmental immersion (7)

- [x] **G01 — Positional audio.** Extend existing Web Audio scene audio with listener position/orientation and distance attenuation/panning for game sounds and music/ambience sources. Preserve existing non-positional layers and user sound controls. Test two players at different distances, scene switching and mute. No microphone, voice chat or voice capture.
- [x] **G02 — Object sound emitters.** DM can attach/enable a sound at a prop or location, choose volume/range and start/stop; support fireplaces, rivers, waterfalls, portals and bells using licensed/original sounds. Persist scene settings and do not expose hidden source metadata. Depends on G01.
- [x] **G03 — Audio occlusion.** Muffle positional sources through walls, closed doors and floors, with smooth transitions; respect map/floor boundaries and update when doors open. Depends on G01/G02.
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
- [x] **J02 — Map ping.** DM can ping a tile/location for all or selected players; visual highlight expires, works with split scenes and never reveals undiscovered hidden content without DM authorisation.
- [ ] **J03 — Follow party leader.** Player opts in to follow a chosen eligible party character, can cancel at any time; safe pathfinding, spacing, blocked-path handling, combat stop and no involuntary scene transfers.
- [ ] **J04 — Mass creature controls.** DM multi-selects creatures, moves/relocates groups with valid footprints and preserved formation where possible; report blocked members; do not bypass combat or permissions.
- [ ] **J05 — Overworld map editor.** DM creates editable regional map with towns, roads, forests, mountains, dungeons and original/imported authorised map art where supported. Persist positions and links. No procedural world generator.
- [ ] **J06 — Linked world locations.** Link a regional location to existing playable 3D scenes; allow DM-approved navigation and view location information. Depends on J05.
- [ ] **J07 — Location discovery.** DM hides/reveals world locations; player view contains only permitted locations/links. Depends on J05/J06.
- [ ] **J08 — World map markers.** DM and authorised players add annotations and quest/point-of-interest markers with appropriate privacy, optionally link journal entries. Depends on J05/J07.
- [ ] **J09 — Overworld travel.** Link routes between locations to existing scrolling travel system, DM controls start/stop and arrival; optional descriptive route distances only. No automatic journey clock, random encounters or mandatory travel mechanics. Depends on J06–J08; integrate H06 if available.

## 5. Shared verification and progress

Each PR must include:
- Ticket ID, round and scope, branch name, PR link, dependencies verified on main and overlap review with the other agent's current-round ticket.
- Automated test command(s), results, and limitations.
- Specific manual test steps with expected results; include DM/player separation, save/reload and existing functionality where relevant.
- Migration/compatibility notes, security/privacy checks and accessibility/performance considerations.
- Only the agent's completed checkbox in this file, provisional until owner merge; preserve all existing completed checkboxes when refreshing from main.

**Progress is measured from merged main only. During owner-approved independent development mode, actual prerequisites and owner merge gates apply instead of paired-round waiting.** There are 96 tracked tickets: 36 ChatGPT and 60 Codex. Ticket counts are not effort estimates. If a ticket is too broad for one safe PR, split it into numbered subtickets in a branch/PR (without implementing unrelated features); preserve parent scope and only tick the parent once all subtickets are merged.

The backlog is a development plan, not a live deployment, and no feature in it may be considered approved for merging until Paolo has personally tested it.
