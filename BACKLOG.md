# Tablebound — approved development backlog

This is the source of truth for the next development work, approved scope, ownership and acceptance criteria. It reflects Paolo's decisions of 14 December 2026. Baseline: main at a4841582d2ffe0c2b8428f71c46a55b9f822b694. All tickets start unchecked; verify the current code before implementing because the repository may have changed.

## Release phases and owner acceptance

**Phase 1 is the current release.** Phase 1 feature implementation is complete through J05–J09, E08–E10, F13–F14 and F16–F20. The active work is the numbered playtest follow-up queue in section 2. Complete its changes and guided tests before Phase 1 sign-off. J09 uses the existing scrolling travel system in Phase 1. Integration with H06 belongs with Phase 2 group travel.

**Phase 2 is locked.** All other unfinished implementation work belongs to Phase 2. Development on Phase 2 tasks may begin only after Paolo has completed testing and fine-tuning Phase 1 and explicitly confirms that Phase 2 can start. If Phase 1 work is blocked, continue with another eligible Phase 1 task or report the blocker.

**Beta acceptance.** Open UAT entries contain a mix of verification and implementation. Existing Phase 1 workflows may use the relevant UAT checks during Phase 1 testing, with fixes and fine-tuning for the agreed Phase 1 scope. Any UAT feature work that expands that scope stays in Phase 2 unless Paolo adds it to Phase 1. Review what is already merged before treating an unchecked UAT item as implementation work.

The active Phase 1 follow-up queue and its PR workflow take precedence over earlier priority tiers, independent batches, UAT scheduling notes and historical development rounds.

## Beta feedback round 1 — DM workspace and interaction redesign (2026-12-15)

User acceptance testing is paused after initial DM interface review. These are explicit beta-feedback requirements, not speculative additions. Use the release phase plan above to schedule this group. Complete the relevant browser and server verification before checking off a UAT item.

**PR #27 implementation handoff (15 December):** UAT01–08 functional/UI changes have been committed, including the same-session DM Screen pop-out and contextual preparation, rests, contests, Actions and Inspiration. UAT09 implements queued field-level autosave for ordinary scene, campaign, map, actor, companion, object and travel settings; atomic multi-field editors and other unaudited settings still need review. No animation implementation belongs in this PR: the owner explicitly reserved that work for Codex. The 3D rendering/animation files have been restored to the pre-PR versions. Keep the checks below open until the owner has reviewed and the browser/server test suite has passed.

- [ ] **UAT05-A — Codex only: tavern animations.** All tavern activities, both participants, success/failure/tie outcomes, synchronized transitions, stale events and reduced motion. Use the tavern animation implementation merged in PR #28 as the baseline for acceptance and any outstanding coverage.
- [ ] **UAT06-A — Codex only: unarmed manoeuvre animations.** Unarmed attacks, grappling, holding, release, escaping, shoving/pushing and prone transitions, including failed attempts, cleanup and synchronization. Preserve the existing combat rules and visual behavior until implemented.
  - The unarmed animation implementation merged in PR #30 and remains open for owner acceptance and any outstanding coverage.


- [ ] **UAT01 — Verify initial UI improvements.** Chronicle open on initial load and new session; Characters & Creatures label; actor list-to-detail navigation with Back, closed DM notes, group builder flat row styling; weather before vision; Campaign settings header modal; no standalone Travel tab. Verify DM/player sign-in, map selection, actor selection/piloting, focus, keyboard, note drafts, enemy group editing, and mobile layout. Ensure travel setup and live journey start/pause/resume/pace remain accessible; move route preparation to Map editor and runtime journey controls to the appropriate map/action UI (interim Scene journey controls). Update stale help/README terminology and references. 
- [ ] **UAT02 — Complete operational DM Screen.** Roll request and encounter calculator live in screen, not shortcut links, preserving the player-facing request response. Existing screen is now wider, draggable and resizable; add a genuine separate-window pop-out (not just opening a second ordinary DM session), same live authorized state, reconnection and safe close/role change, persisted position/size, keyboard and mobile accessibility. Group all remaining in-game tools into spacious functional tabs (rolls, combat/damage, campaign/checkpoints/undo/import/export, notes or other appropriate groups). Render existing session tools directly, not links that close screen and focus the sidebar. Remove reference-only Rules/DC/Conditions tabs, duplicate Journal/Sound/Start/end encounter/secret rolls links, and shortcuts for controls being relocated. Keep class automation, not the redundant shortcut. Implement pause/resume directly. Verify DM-only authorization and no private data in player preview or pop-out after logout. Existing first-pass tab layout is provisional.
- [ ] **UAT03 — Contextual preparation controls; eliminate DM Preparation sidebar.** Move NPC generator and legendary creature configuration to NPC/creature creation/editing, including existing saved creatures. Move duplicate scene to map management, keys/combinations and hidden discoveries into map object editor, puzzle logic and trigger preview/advance/reset into map editor with appropriate scene context. Preserve server authority, private puzzle solutions, legendary timing windows, and all existing functionality. Move checkpoint/undo and campaign import/export to functional DM Screen tabs. Remove session recap UI and associated obsolete code/actions (notes replace it). Remove generic manual condition duration UI and unnecessary duration automation; preserve concentration-linked effects, rules-mandated class/spell expirations and backward compatibility for existing saves. Rename environmental damage to Apply damage, support any damage type, amount/dice, target(s), optional saving throw/half damage and manual overrides; preserve resistance, immunity, concentration, death saves and visibility. Do not remove sidebar until replacement controls are accessible.
- [ ] **UAT04 — Self-service rests.** Player can start and complete own short rest without DM grant, use Hit Dice, resolve inspiration review, recover Pact Magic and class resources. Remove DM grant controls and route pending rest interactions into character sheet/rest UI. Player-only long rest button and ownership-checked server action landed provisionally; verify full recovery, long-rest confirmation, blocked in combat/death/travel/pending roll, cross-account denial, out-of-play and multi-client safety. No long rest controls for DM-controlled creatures. Decide compatibility of legacy DM API and tests; remove DM UI only. Do not grant resources accidentally.
- [ ] **UAT05 — Contextual tavern contests.** When at least two eligible characters/creatures are seated at the same table, show Offer a contest in contextual interaction popup. Choose activity and seated opponent, send offer; accept/decline and contested rolls (PvP requires no DM adjudication). A DM may initiate only while piloting an eligible seated creature, but may accept/decline a challenge addressed to any controlled NPC/creature even when not piloting. Remove tavern sidebar only when offers and responses remain discoverable. Validate server-side seating, ownership, eligibility, stale offers, duplicate challenges, scene changes, disconnect/reload and private visibility. Codex: animate ALL tavern activities, both participants, successes/failures and appropriate synchronized transitions; use existing J02 work where applicable.
- [ ] **UAT06 — Character sheet Actions tab and unarmed combat.** Move unarmed manoeuvres, class abilities, Ready and other character action controls to the Actions tab for player and DM-controlled actors; remove left rail controls only after replacement. Automatically use unarmed strike when no held weapon or weapon sheathed; no separate unarmed damage choice. Keep grapple/shove/escape, attack range, free hand, action/bonus/reaction costs, Extra Attack and conditions server-authoritative. Codex: implement and verify distinct synchronized unarmed strike, grapple, hold, release/escape, shove/push/prone and related animations, including failures and cleanup. Do not delete working class abilities; preserve their resource/action logic.
- [ ] **UAT07 — Heroic Inspiration ownership and indicator.** Player adds/removes own inspiration on character sheet; DM may edit that sheet, not use separate award panel. Remove DM award controls and move any essential reroll/redirect decision UI to contextual prompts. Preserve human origin, duplicate-inspiration transfer and roll-review behavior. Existing sheet indicator is a first pass; add always-visible own-character indicator near action bar/portrait (without leaking private state), update on changes, reload and consumption. Do not conflate Bardic Inspiration with Heroic Inspiration.
- [ ] **UAT08 — Minimal symmetric left rail.** Only party, initiative, dice, quick public/private/secret roll visibility and advantage/disadvantage selector (normal default), plus genuinely essential quick status. Same layout for both roles with appropriate permission differences. Move DM-only controls as above; player incoming roll requests, rests, offers and reviews must be contextual and discoverable, not silently hidden. Ensure advantage/disadvantage semantics for d20/checks/attacks/saves, non-d20 dice unaffected, server authority and no private leaks. Move notifications/preferences as appropriate.
- [ ] **UAT09 — Game-wide autosave.** All small edits/toggles (DM and player) automatically apply on selection or validated blur/debounced edit. Audit scene weather/vision/roofs, campaign name, actor fields/notes/conditions/companion assignment, map/prop/NPC/character settings, audio and other settings. Track pending changes internally and show errors with retry and rollback, serialise writes, guard against stale revisions and preserve focused drafts across incoming updates; avoid overwriting concurrent edits. Keep explicit commit/confirmation for deliberate creation, destructive actions, multi-field atomic changes, puzzles/triggers, rest, import/export, combat and dice; no accidental side effects. Character builder and entity creation should remain coherent drafts until valid. Add automated and two-browser tests.

## Beta feedback follow-ups — character creation (Test 3.01)

The character builder UI branch adds separate feat categories, a dedicated Traits and features stage, 75 core 2024 feat names, prerequisite metadata, and add/remove forms for custom inventory and spell records. The following are explicitly unfinished gameplay follow-ups, not claims that the listed mechanics are already supported. Keep them separate from UI acceptance. These UAT follow-ups are outside the original A–J ticket count and do not change the existing agent queue or override any dependencies. Implement in separate owner-reviewed branches after the builder changes are merged; confirm scope and ownership before starting substantial rules work.

- [ ] **UAT10 — Feat mechanics and selection rules.** Audit every origin, general, fighting-style and epic-boon feat against the 2024 rules; preserve existing Alert initiative proficiency, Defense AC and Archery attack bonuses. Implement applicable feat effects (including ability-score increases, passive modifiers, resources, action/reaction triggers, checks, rests and combat effects), prerequisites, repeatability, feat choice budgets by class/species/background/level and level-up integration. Preserve house-rule overrides and legacy characters. Separate automated, partially automated and manual-only effects accurately in the builder and sheet; do not claim unavailable mechanics are automated. Use licensed SRD rules, original implementation and permitted reference metadata; avoid copying proprietary rules descriptions. Split into independently testable batches, starting with origin feats and fighting styles. Add rule, persistence, multiplayer and regression tests and update DM guidance.
- [ ] **UAT12 — Functional custom items, spells and rituals.** Per-item weight overrides and matching inventory quantity controls are implemented provisionally in PR #34. Remaining scope: structured, editable custom equipment with item properties, damage, armor and optional use/action configuration; integrate with equip/use, inventory transfers and supported effects. Preserve existing custom text records and weights; validate ownership, input bounds, persistence and multiplayer state. Do not infer mechanics from a name alone.
  - [x] **UAT12.1 — Codex HIGH PRIORITY: full custom spell and ritual builder and casting integration.** Owner request 16 December 2026. Replace name-only manual placeholders with editable spell definitions: name, level/school, casting time and action/reaction cost, range/distance, target type/count, area shape and dimensions, verbal/somatic/material components (including cost and consumption), ritual flag, duration, concentration, damage/healing dice and damage type, attack or save (ability, DC, success effect), conditions and other supported effects, scaling/upcasting, and selectable custom/existing animation. Integrate with known/prepared spell lists, actual cast controls, slots/Pact Magic, targeting previews, area and concentration lifecycle, reactions, visibility and server-authoritative resolution. Support safe manual adjudication for unsupported effects and custom descriptions; no executable player-defined code. Animation must be linked to committed authorised spell events, with synchronized feedback, reduced-motion fallback, and no hidden target leaks. Preserve old custom spell strings as manual records; make editing and migration safe. Add regression tests for valid and invalid definitions, creation/edit/reload, ownership, spell resource costs, target/range checks, effect resolution and two-client animation visibility. Update DM guidance. Split into independently testable implementation subtickets if necessary; keep parent unchecked until all supported workflows are reviewed. Prioritise this above remaining ordinary Codex work once PR #34 and actual prerequisites are merged; finish any already-in-progress incompatible work first. No unrelated animation work.
    - [x] **UAT12.1.1 — Custom single-target spells.** Character-scoped definitions for action and bonus-action casting, attacks, saving throws, direct damage, healing and DM adjudication. Include spellbook and preparation, slots and Pact Magic, upcasting, Ready and standard reactions, target checks, concentration tracking, synchronized built-in spell animations, legacy manual notes and archival validation.
    - [x] **UAT12.1.2 — Custom multi-target spells, areas and ongoing effects.** Add target counts, area shape and dimensions, placement previews, conditions and duration with concentration and area lifecycle. Verify per-target resolution and visibility using UAT12.1.1.
      - [x] **UAT12.1.2.1 — Custom instantaneous area saves.** Add map previews and saving-throw damage for custom spheres, ground squares, cones, cubes and lines. Resolve areas with cover, upcasting, concentration tracking, authorized per-target results and synchronized footprint feedback.
      - [x] **UAT12.1.2.2 — Individually selected targets.** Add declared target counts, selection previews and per-target attacks, saves, damage and healing across selected creatures. Verify eligibility, reactions and per-viewer results.
      - [x] **UAT12.1.2.3 — Ongoing custom effects.** Add timed conditions, persistent areas and effects on applicable saves or hits. Integrate duration, concentration, dispelling, cleanup and multiplayer visibility.
    - [x] **UAT12.1.3 — Custom rituals, reaction casting and component costs.** Add ritual casting, reaction triggers/costs, and required, costly and consumed materials. Verify timing, authorization and atomic resource use. Depends on UAT12.1.1.

- [x] **UAT13 — Codex HIGH PRIORITY: combat movement planning waypoints.** In combat, right-click a valid hovered tile to pin a movement waypoint; continue hovering to preview the route via the pinned tile, with cumulative cost in feet, remaining movement and invalid/unreachable segment feedback. Support multiple ordered waypoints, removal, clear/cancel and confirm-to-move. Reuse authoritative path validation: difficult terrain, diagonals, creature footprint, occupied tiles, doors, elevation, hazards, prone/crawling, movement budget and reaction interruptions. Planning must not move a creature, spend movement or trigger effects until execution. Respect authorization and visibility; clear stale plans on turn/scene/controller changes, revalidate on commit, avoid camera/context conflicts, provide keyboard/touch alternatives and test multiplayer behavior.
- [x] **UAT14 — Codex HIGH PRIORITY: toggleable movement-range outline.** Add an XCOM-inspired boundary of reachable combat tiles using the selected controlled creature's remaining movement and actual path costs, including obstacles, difficult terrain, diagonal rules, size and elevation. Offer a clearly labelled on/off control and distinguish any Dash preview from current movement budget. Update on movement, turn changes, conditions and map edits. Avoid revealing hidden obstacles/creatures or unavailable areas beyond the player's permitted knowledge; keep the overlay performant and accessible, and verify it against server movement validation. Coordinate shared path calculation with UAT13; both must be independently usable.

## 1. Instructions for both development agents

When Paolo says **"implement the next steps"**, read this backlog from the latest remote main. Codex owns E–J; ChatGPT owns A–D. Follow your own ordered queue below; never take the other agent's work unless Paolo explicitly reassigns it. For the active playtest follow-up queue, use the numbered case IDs and the Phase 1 branch, PR and guided-test workflow in section 2.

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
- For each added mechanic needing specialist visual work, add a distinct or explicitly grouped Codex follow-up with mechanical prerequisites, event/state contract, animation acceptance criteria, privacy, reduced-motion and multiplayer tests. Codex follows the current release phase queue and preserves actual dependencies. Keep both queues and counts consistent; never mark visual work complete merely because mechanics are complete.
- Continue this mode on subsequent owner instructions until Paolo requests the synchronised gate again. No unattended/background execution is implied. Each active implementation batch remains subject to owner testing and merge.

### Historical Codex gameplay-first priority (15–16 December 2026)

This records earlier owner decisions. Use the release phase plan and active queues for current scheduling.

**Owner priority addition (16 December 2026):** UAT13 and UAT14 are high-priority Codex combat usability tasks. Prioritise both ahead of ordinary remaining work, after current in-progress work and existing high-priority custom spell work where necessary; respect real dependencies. Do not delay these for cosmetic animation tasks.

**Owner priority override (16 December 2026):** UAT12.1 is a high-priority Codex gameplay task, including its necessary custom spell animation link. Once the character-builder PR and actual prerequisites are merged, take UAT12.1 before other ordinary remaining Codex work; do not interrupt an incompatible in-progress ticket or skip dependencies. This specific priority applies to the custom spell task, not the remaining custom equipment work.

Paolo has 49% of his weekly Codex allowance remaining with approximately 5.5 days until renewal and explicitly requests gameplay before cosmetic work. This priority policy persists until Paolo changes it; the owner-approved F15 exception below takes precedence; the budget figures are context, not a prediction or an automatic reset. It overrides the old F13 priority round, any requirement to complete F05 before F13, specialist-animation scheduling gates and historical paired-round ordering. The Codex queue and priority tiers in section 2 are the active execution order, including if the historical paired-round plan is later consulted. Existing ticket IDs, ownership, scopes and completion status are unchanged.

- Owner priority override (15 December 2026): finish the in-progress J02 (Map ping) and obtain owner test/merge approval, then implement F15 (player-led tavern contests and all tavern activity animations) as the very next Codex ticket, ahead of J04 and all other remaining work. F15 is explicitly promoted out of P4 for the beta one-shot; D01–D04 must be merged first. Owner scope change: Codex also owns the narrowly scoped D01–D04 player-versus-player gameplay revision within F15, so consent, opposed roll resolution and animations ship together in one PR; this explicitly overrides the usual A–D ownership split for this follow-up only. Do not interrupt J02 or skip F15 for other gameplay work once eligible. After F15 is tested and merged, resume the existing gameplay-first order. No other P4 ticket is promoted.
- Work on the earliest eligible unchecked Codex ticket in the active queue. Core rules, tactical options, functional player/DM tools, environmental mechanics and campaign travel/world tools come first. Necessary visual information, readable state indicators, previews, accessibility and synchronisation that make a mechanic usable are still part of its implementation; do not omit these or its tests. Additional polish, custom poses, particles, cosmetic models and audio-only enhancements belong in deferred visual tickets.
- Treat actual mechanical dependencies as hard gates: check the latest merged main and existing PRs. If a prerequisite is pending owner testing/merge (including PR #21), report it and continue with the next genuinely independent eligible gameplay ticket rather than falling back to cosmetics. Revisit skipped higher-priority tickets as soon as their prerequisites merge. No implementation may assume a provisional checkbox is merged. One active feature PR per agent and owner-only approval/merge remain required.
- Defer all P4 work until P1–P3 are complete or Paolo explicitly requests it. If all remaining higher-priority work is blocked, report the blockers and stop rather than spending the constrained allowance on polish. F13–F20 remain required specialist follow-ups, not deleted; their mechanical dependencies still apply. The previous F13/F05 scheduling link was only a priority rule, not a technical dependency. E09 remains a prerequisite for E10, and F10 remains a prerequisite for H01; both pairs are deferred together.
- Prefer well-scoped implementation batches only where they reduce duplicated effort without increasing merge risk. For a large ticket, split into independently testable numbered subtickets and deliver the playable core first, keeping the parent unchecked until all acceptance criteria are met. Use existing architecture and test coverage; retain mandatory DM screen updates. Do not start broad cosmetic refactors, optional asset generation or unrelated enhancements.

### Owner-approved beta functional handoff (15 December 2026)

Paolo authorises ChatGPT to take over independent functional foundations of J04, E05, J03, I08, I01 and I02 in one PR while Codex credits are unavailable. F15 is explicitly excluded because Codex has in-progress work; its scope, priority and ownership are unchanged. Do not modify its branch or tavern implementation. This is a narrow exception to E–J ownership; this foundation did not close the six parent tickets, which stayed Codex-owned for completion. Their remaining scope is recorded inline below. Branch: `feature/chatgpt-beta-functional-batch`. Preserve all checkboxes and actual prerequisites; do not count partial foundations as completed tickets. If F15 or another implementation merges first, refresh this branch safely, retaining both agents' changes in shared game/app/DM-screen files.

Regression tests are in `test/beta-functional-batch.test.mjs`. The execution environment could not clone the repository or run npm test/browser acceptance; the owner must run the full test suite and verify the partial features before merging. Codex should verify these foundations against merged code and complete remaining requirements rather than reimplementing them. The active Codex queue (F15 first) remains unchanged.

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

## 2. Execution queues

Use the active release phase to select work. A–D belong to ChatGPT and E–J belong to Codex. Preserve actual dependencies and existing ticket ownership.

**Completed ChatGPT queue (reference):** B04 → B05 → B06 → A01 → A03 → B01 → B03 → A02 → A04 → A05 → A06 → A08 → A07 → A09 → A10 → D01 → D02 → D03 → D04 → B02 → B07 → B08 → B09 → B10 → B11 → B12 → B13 → C01 → C09 → C02 → C03 → C04 → C05 → C06 → C07 → C08.

### Phase 1 — Completed feature implementation

**Historical Codex order:** J05 → J06 → J07 → J08 → J09 → F13 → F14 → F16 → F17 → F18 → F19 → F20 → E08 → E09 → E10.

The feature implementation queue above is complete. The follow-up queue below governs acceptance and fine-tuning.

### Phase 1 — Playtest follow-up queue

Use this queue for the annotated Phase 1 playtest. General notes come first, followed by the playtest case order. A suffix splits changes under the same parent ticket. Group all lettered subtasks of that ticket in one PR and give each its own verification steps. **Implement the next task** selects the first unchecked entry. **Implement task 22.03** selects that ticket and any unchecked subtasks under it. Respect dependencies and report a blocker before moving past it. Keep the previous A–J and UAT ticket IDs for reference. Phase 2 stays locked until Paolo signs off after Phase 1 retesting and fine-tuning.

**Change** entries get a feature branch from current remote main and a PR to main. Put the task ID, scope, exact checkout and start instructions, campaign setup, DM/player roles, reproduction steps, expected results and automated/manual test results in the PR. Include any prior behaviour to retest and any limitations or checks still pending. Use the default port and the owner’s existing save for manual acceptance unless the ticket needs isolated data or a separate server. Update the same PR on feedback. Paolo tests before merging.

**Audit** entries have independent scope and report the cases reviewed, results and focused corrective tickets. Give any added verification or documentation its own branch and PR.

**Guided test** entries begin with the current behaviour, a disposable fixture and exact steps Paolo can follow from both relevant seats. Record pass, fail, or blocked, including any untested branches. Use a test-only PR if the walkthrough or test fixture needs a repository change. Otherwise walk through the case together before marking it complete. A discovered defect becomes a scoped follow-up PR with its own acceptance steps. Do not treat a successful build or a blank playtest result as owner acceptance.

A recorded pass with an empty Notes field counts as tested. Recheck it in the relevant PR if a later change affects it. The untested end-of-document visuals are owner acceptance of the implementation already on main.

When reporting newly opened Phase 1 PRs, list the next three tasks after the work already in review.

#### General notes

- [x] **00.01 — Change · Contextual help tooltips.** Move explanatory copy across player and DM screens into nearby information icons. Hover or focus shows the help. Activating the icon pins it until dismissal by clicking away or pressing Escape. Check keyboard and touch access. Keep validation, actual status, permission warnings and required confirmations visible.
- [x] **00.02 — Change · Remove autosave filler.** Remove repeated autosave reminders and routine saving/saved messages throughout the app. Verify edits persist silently and failed saves still show feedback and Retry.
- [x] **00.03 — Change · Show character creation and editing errors at the field.** On invalid submission, navigate to the affected stage, highlight and focus the exact input and display the error beside it. Test an invalid early and late stage, correction and resubmission in both creation and edit mode.
- [x] **00.04 — Change · Delete a player-owned character.** Let players remove characters they created from their own roster with confirmation. Cover inactive and active characters, access checks, cancellation and safe cleanup of board/encounter references.
- [x] **00.05 — Change · Bring rest controls together.** Place Short Rest and Long Rest side by side under Adjust HP and Customise Miniatures on the main sheet. Make the Short Rest entry as simple as Long Rest, with required Hit Die selection and review in context. Check both kinds of rest from their new entry points.
- [X] **00.06 — Change · Move and rename Follow Companions.** Move Party and Companions to the player left rail below Dice and label it Follow Companions. Check current party-follow and assigned-companion workflows from the new location.
- [x] **00.07 — Change · Move manual Heroic Inspiration tracking.** Place a clickable Heroic Inspiration star beside the character name, with filled and outlined states and a tooltip. Keep completed and cancelled short-rest messages in the Chronicle. See 03.01a and 14.04 for removing automatic behaviour.
- [x] **00.08 — Change · Style Duplicate This Map.** Replace the standalone Map Tools heading/control when it contains only Duplicate Scene with Duplicate This Map, matching Rename, Resize and Delete in size and styling. Verify scene duplication still works.
- [x] **00.09 — Change · Keep the controlled creature's sheet selected.** While the DM controls a creature, its sheet stays selected through board clicks. An explicit selection from Characters & Creatures can choose a different sheet. Verify the DM can interact with the board without losing the intended sheet.
- [x] **00.10 — Change · Align Actions controls.** Size the Unarmed Manoeuvres and Class Abilities dropdowns in the Actions tab consistently with the other controls, using the original Party and Companions width as the reference. Check DM and player layouts at desktop and narrow widths.
- [x] **00.11 — Change · DM map coordinate guides.** Show square numbers along one horizontal and one vertical map edge in the DM view only. Add a coordinates toggle beside the camera rotation controls. Subtly highlight the row and column for the hovered tile or selected object's square. Verify the guides track the correct tile while orbiting, panning and zooming.
- [x] **00.12 — Change · Auto-control the active NPC or enemy.** When an encounter turn changes to a DM-controlled NPC or enemy, automatically switch control to that creature. Preserve the DM's ability to switch manually. Check turn changes, manual override, non-DM turns and split scenes.
- [x] **00.13 — Change · Spellcasting for DM-controlled creatures.** Let the DM configure appropriate creature spells and cast while controlling a creature. Exercise targeting, available spell resources, reactions and the right action costs in free roam and encounters. Coordinate the spell picker with 18.01.

#### 01 Hosting and first connection

- [x] **01.01 — Change · First DM setup and optional starter scenes.** On the first DM sign-in, ask for the campaign name and whether to include the starter crossing and vault. Choosing a blank campaign leaves the DM with no scenes until they create one. Test both choices and reconnecting to a named campaign.
- [x] **01.04 — Change · Simplify DM sign-in.** Use the configured DM code for normal sign-in across browser profiles. Remove the separate recovery-key workflow from the current self-hosted experience. Verify legitimate simultaneous DM sessions, refresh, sign-out and rejected bad codes.
- [x] **01.05 — Change · Make creature control discoverable.** Rename Pilot Actor and Stop Piloting to Control Creature and Stop Controlling Creature. Add the selected-creature action to the under-board DM bar beside Ping Map, and make it prominent near the top of the selected creature's quick actions. Check state and theme in both views.

#### 02 Accounts and characters in play

- [x] **02.05a — Change · Player-only journal entries.** Let players create notes visible only to their own account, including when the DM opens the journal. Check two player accounts, DM view, reconnect and explicit publication if offered.
- [x] **02.05b — Change · DM editing of shared journal entries.** Let the DM edit any public entry, including a player's shared note. Verify other players see updates and private notes remain protected. Depends on 02.05a.
- [x] **02.06 — Guided test · Permanent account deletion.** With a disposable account and a shared journal entry, walk through temporary removal, cancelled permanent deletion, confirmed deletion and reuse of the old name. Verify the saved roster is removed and shared journal history is preserved.

#### 03 Character creation

- [x] **03.01a — Change · Start without Heroic Inspiration.** New characters start without Heroic Inspiration. Test creation and reconnect, including after a manual grant.
- [x] **03.01b — Change · Same-stage derived values.** Recalculate displayed values immediately when inputs change on the same stage. Reproduce STR 15 with a +2 bonus, then change to +1 and verify the displayed total changes from 17 to 16 without leaving the stage.
- [x] **03.01c — Change · Starting HP choices.** Offer class-average and visibly rolled starting HP using the 2024 class Hit Dice rules, including first-level HP and the Constitution modifier. Show the dice in the builder, as with ability scores, and keep the chosen result stable through review and creation. Reuse the approach in 04.04a.
- [x] **03.01d — Change · Align saving throw inputs.** Make proficiency controls and modifier overrides distinct and consistently aligned. The playtest screenshot shows repeated two-column checkbox/override pairs with wrapped headers causing the Constitution and Intelligence rows to drop. Verify all six saves at desktop and narrow widths.
- [x] **03.01e — Change · Rename Traits and Class Features.** Rename the character builder stage and matching navigation labels, then verify accessibility and creation from that stage.
- [x] **03.01f — Change · Expand backgrounds.** Include all sixteen Player’s Handbook (2024) backgrounds and Custom Background. Verify editable ability, proficiency, origin feat and equipment defaults, including tool choices and the 50 gp alternative.
- [x] **03.01g — Audit · Subclass catalog and advancement.** Check supported classes and subclasses against permitted 2024 sources for missing choices, unlock levels and feature entries in creation, sheets and level-up. Use Evoker 5 to 6 as a concrete fixture, and record actionable discrepancies separately.
- [x] **03.01h — Audit · Subclass mechanics coverage.** Check subclass feature triggers, modifiers, uses, costs, recovery and level scaling. Distinguish working automation, partial support and manual effects, then queue corrections as scoped PRs.
- [x] **03.01i — Audit · Character creation HP.** Check first-level Hit Die maximum, later fixed averages and rolls, Constitution modifiers, subclasses and multiclass Hit Dice. Test draft review, repeats and persistence as a separate audit after 03.01c.
- [x] **03.02 — Change · Simplify Magic layout.** Remove the redundant nested borders around spell rows and details. Keep spell choice, expansion, readability and useful grouping.
- [x] **03.03 — Change · Widen manual ability scores.** Allow every manual ability score from 0 to 30 inclusive for house rules. Verify valid extremes, invalid values, derived modifiers, save and reload.

#### 04 Sheets and advancement

- [x] **04.01 — Change · Make conditions perceptible.** Show a clear active-condition indication. Deafened silences in-game audio for that player's browser. Blinded blacks out the game viewport while the HUD remains usable. Check application, removal, reconnect, multiple conditions and two independent player views.
- [x] **04.02 — Change · Animate drinking from a waterskin.** Add a Drink action for waterskins that plays a drinking animation only. Verify it changes no stats, conditions, resources or inventory and that authorised observers see the animation. Recheck armour and equipment behaviour from the original case.
- [x] **04.03 — Change · Make HP and exhaustion editable on the sheet.** Show exhaustion near HP on the main sheet and make both values directly editable there. Verify persistence, ownership, bounds and immediately updated condition/load indicators and effects.
- [x] **04.04a — Change · Level-up HP and completion.** Offer a class-average or visible HP roll at level-up, consistent with 03.01c. Make save/completion discoverable and validation actionable. Walk Paolo through levelling an existing character and verify the chosen level and HP persist. Consider the suggested Beta label if known gaps remain.
- [x] **04.04b — Change · Evoker advancement.** Verify that a level 5 Evoker advancing to level 6 receives Sculpt Spells on the sheet and that its supported behaviour is correctly represented. Keep the broader catalog and mechanics audits separate.
- [x] **04.04c — Audit · Advancement HP.** Review the level-up HP calculation separately from creation. Test the selected class’s Hit Die, average and rolled paths, applicable Constitution changes, feature interactions and persisted totals after reopening the sheet.

#### 05 Map creation and editing

- [x] **05.01a — Change · Show party spawn in the map editor.** Display a glowing spawn square that follows spawn edits and remains clear when placed on different terrain and floors.
- [x] **05.01b — Change · Refine furnished maps.** Review each furnished layout for detail and usability. Correct misplaced or sideways doors, chairs facing away from tables and other conspicuous prop orientations. Test spawning, pathing, roofs and interactions in the revised templates.
- [x] **05.02 — Change · Blend shallow-water tiles.** Remove heavy seams between adjoining shallow-water tiles, retaining a readable pool edge and distinction from deep water and land.
- [x] **05.04 — Change · Preview and confirm map crops.** Remove the standing permission checkbox. Highlight tiles to be removed when shrinking and require an inline confirmation beneath Resize Map. Test cancellation, safe crop, invalid content boundaries and map expansion.

#### 06 Buildings, floors and dungeon terrain

- [x] **06.01a — Change · Local roof cutaway indoors.** Hide all roofs for the player currently inside a building. Restore the configured outdoor view on exit. Verify a second player outside and DM roof settings remain independent.
- [x] **06.01b — Change · Fix players vanishing at buildings.** Reproduce player visibility with both players outside, one inside and the other outside, and in separate buildings. Fix roof-related disappearance where the observers are allowed to see each other. Verify normal fog and line-of-sight behaviour.
- [x] **06.02 — Guided test · Paired stair destinations.** Walk the DM through creating corresponding upstairs/downstairs landings. Verify each direction spawns at the paired stair, a second player stays put, and an unpaired passage's ordinary spawn behaviour is understandable. File a fix if the pair cannot be configured or fails.
- [x] **06.03a — Change · Corridor wall generation.** Enclose new corridor sides as intended while keeping room joins and door openings passable. Test L-shaped corridors and protected pre-existing features.
- [x] **06.03b — Change · Group terrain by movement.** Distinguish normal terrain from difficult terrain in the brush tool using the game's actual movement rules.
- [x] **06.04a — Change · Blend stairs with terrain.** Match stairs to the surrounding surfaces where feasible. Check grass and stone stairs, their edges and adjacent connectors.
- [x] **06.04b — Change · Connect multiple height tiles in one operation.** Let the DM pick non-adjacent endpoints, such as 20 ft and 0 ft, to fill eligible connector segments along a direct path. Preview intervening tiles and reject invalid or obstructed paths safely. Check undo and both travel directions.
- [x] **06.05 — Change · Rename Prefabs to Templates.** Apply consistent user-facing terminology in the map editor and relevant help, preserving saved templates, placement and internal links.

#### 07 Creatures and formations

- [ ] **07.01a — Change · Redesign the Cloaker miniature.** Make the Cloaker recognisable in the game's visual style. Check appearance preview, tabletop scale and comparison with other creatures.
- [ ] **07.01b — Change · Add requested bestiary entries.** Add Donkey and Mind Flayer entries using material available under the project's licensing rules or clearly labelled original equivalents where required. Verify search, category, spawn, size and editable stat block.
- [x] **07.03a — Change · Enlarge/Reduce hostile targeting.** Correct the ally-only restriction so valid hostile creatures can be targeted with the applicable rules. Verify friendly and hostile targets, confirmation, saves, size and footprint.
- [x] **07.03b — Audit · Spell targeting.** Review all added spells against permitted rules and explicit table overrides. Check self, ally, hostile, creature, object and area eligibility, range, sight, cover, and target counts. Keep this audit separate from the Enlarge/Reduce fix in 07.03a. Reproductions and follow-ups are in the [spell audit](docs/spell-audit.md#0703b--targeting).
- [x] **07.03c — Audit · Spell casting and costs.** Check casting time, action/bonus/reaction and ritual eligibility, components, spell slots, Pact Magic, scaling and interruption. Record each discrepancy with a reproducible fixture for a separate PR.
- [x] **07.03d — Audit · Spell resolution and lifecycle.** Check attacks and saves, damage, healing and conditions, duration and concentration, dismissal and cleanup, plus multiplayer visibility and reconnection. Record supported rules, documented manual effects and explicit house rules separately.
- [ ] **07.05 — Change · Align NPC Generator width.** Match the NPC Generator panel to adjacent sections and verify that its inputs and actions remain usable on narrower windows.

#### 08 Free roam and companions

- [ ] **08.02 — Change · Smooth party following.** Reduce lag and oversized spacing when a player follows a leader walking or using a multi-tile destination. Verify blocked paths, intentional stopping distance, reconnect and encounter interruption.
- [ ] **08.03 — Change · Let companions keep up over a whole route.** Fix companions moving only 5 ft in response to a long click-to-move route. Watch from both player seats and verify catch-up, obstacles, follow ownership and scene transfers.

#### 09 Vision, lighting and roofs

- [ ] **09.02 — Change · Turn bullseye lanterns 45 degrees.** Apply 45-degree increments to the light and visual cone under the supported held/placed controls. Test adjacent directions and persistence.
- [ ] **09.05 — Change · DM-controlled concealment.** Remove automatic Hide/Search and the Nearby tab. Preserve manual DM hide/reveal for players, creatures and objects, plus ordinary on-board interactions, scene visibility and safe handling of existing saves. Verify manual discoveries around the puzzle workflow in 10.04.

#### 10 Objects, loot and traps

- [ ] **10.03 — Change · Centralise locks and linked map logic.** Start a dedicated Map Editor workspace with a short, clear name for map logic. Let the DM create and reopen a named setup, configure locks and link relevant props in one place. Verify key, case-sensitive combination and optional force/lockpicking paths with DM/player permissions. This is the entry point for 10.04 and 11.00.
- [ ] **10.04 — Change · Centralise traps and discoveries.** Extend the workspace to configure, link, arm and disarm traps and manage discoveries using DM-controlled concealment. Exercise trap crossing, checks and manual revelation with observers on different sides of visibility. Depends on 09.05 and 10.03.

#### 11 Puzzles, triggers and secrets

- [ ] **11.00 — Change · Complete the named map-logic workflow.** Finish the central workspace for named puzzles, locks, traps and linked objects. Create or edit the scenario's conditional events, ordered actions, delays, resets, switches/dials, offerings, mirrors and disguises from one place. Preserve existing configurations, private solutions and dry-run isolation. The old object UI must no longer be required to stitch one setup together. Depends on 10.03 and 10.04.
- [ ] **11.01 — Guided test · Linked effects.** Set up a pressure plate that opens a door and a lever that reveals a guard or toggles a light. Verify scoped results, one-time and manual resets. Run after 11.00.
- [ ] **11.02 — Guided test · Trigger drafts and delays.** Set up two ordered effects with a local condition and a two-step delay. Compare dry run, one live step, reload and final step. Verify no duplicate or premature effect. Run after 11.00.
- [ ] **11.03 — Guided test · Offerings and switch sequences.** Configure one consumed offering and three switches. Try a wrong item, equipped item, wrong order, reset and correct order. Verify inventory and solution privacy. Run after 11.00.
- [ ] **11.04 — Guided test · Rotary dial.** Configure a dial with four positions and activation at 3, then test both directions, activation, linked switch participation and reset. Verify the activation position stays private. Run after 11.00.
- [ ] **11.05 — Guided test · Mirror and mimic.** Configure a private mirror clue and portal reveal. Test a disguised creature with blocked and clear footprints. Check player visibility and the explicit reveal outcome. Run after 11.00.

#### 12 Destructible scenery, rope and hazards

- [ ] **12.01a — Change · Destructibility autosave.** Move Destructibility to the bottom of object editing, autosave valid rule edits and remove Save Object Rules. Verify edits, rejection and rollback, including after refresh.
- [ ] **12.01b — Change · Contextual lockpicking DC.** Show Lock picking DC for locked objects only and keep it distinct from trap, destruction and other check DCs. Verify when unlocking and re-locking a door or container.
- [ ] **12.02a — Change · Move the pusher.** When pushing succeeds, advance the character with the object. Check both movement footprints, collisions, action economy and blocked push/drag.
- [ ] **12.02b — Change · Keep push and drag active.** Let the player repeat directions from the open interaction until choosing Stop Pushing or Stop Dragging. Preview the movement direction with a hover/focus arrow. Test repeating a direction, releasing and obstruction.
- [ ] **12.02c — Change · Ask nearby players for moving help.** Offer Request Help for a too-heavy object, notifying other player characters on the same map. On acceptance, path the helper to a valid supporting position. Preserve accepted help across consecutive moves. Verify denial, no acceptance, blocked paths or missing positions, and cleanup when support ends. Depends on 12.02a and 12.02b.
- [ ] **12.03 — Guided test · Linked chandelier.** After 11.00, walk through a configured chandelier, coverage preview, linked lever release, affected targets and rearm. Include cover, different height and repeated activation.
- [ ] **12.04 — Guided test · Linked explosive barrel.** After 11.00, test damage from breaking an armed barrel, then repair, rearm and release a second blast by a linked trigger. Verify rubble, retained loot, cover and one blast per activation.
- [ ] **12.06a — Guided test · Saved damage templates.** Walk through creating, locating, reusing and deleting a damage template using the existing DM controls. Confirm where it was stored after reload, and open a discoverability fix if the current flow cannot be found or completed.
- [ ] **12.06b — Change · Match DM Screen styling.** Add purposeful borders and grouped panels consistent with the rest of the app. Exercise Apply Damage, template controls and pop-out/dock layouts.

#### 13 Tavern play, ambience and weather

- [ ] **13.02 — Change · Put tavern activities in a compact pop-up.** Move dice and cards controls away from the Chronicle area to an object-interaction-style pop-up. Make results clearer and keep them visible long enough to read. Verify both participants, results, card privacy and reconnect.
- [ ] **13.03 — Guided test · Extend tavern pop-up acceptance.** With the shared UI from 13.02, test arm wrestling and drinking for player versus player and DM-controlled opponents, including decline, rematch, result visibility and expired invites.

#### 14 Dice requests and Inspiration

- [ ] **14.04 — Change · Keep Heroic Inspiration manual.** Remove automatic awards, automatic gameplay roll-review prompts for Heroic Inspiration and built-in Heroic Inspiration rerolls. Preserve the sheet control for manually recording it and ordinary roll controls for manual adjudication. Keep Bardic Inspiration and other independent decision flows separate.
- [ ] **14.05 — Guided test · Rolls after Heroic Inspiration becomes manual.** Revisit the prior review/cancellation scenario after 14.04. Verify manual tracking and normal dice controls, and check that independent Bardic Inspiration and other pending decisions still resolve safely.

#### 16 Movement in an encounter

- [ ] **16.01 — Change · Board-based movement waypoints.** Remove typed coordinate entry from movement planning. Verify map selection, off-turn planning, path costs and a supported keyboard/touch route for board selection.
- [ ] **16.04a — Change · Plan long jump and run-up in one move.** Select the landing on the board and let the game choose a legal contiguous run-up when needed, starting from the actual character position. Preview and charge the complete path and retain interruption and obstacle checks. Remove the typed coordinate fields for both jump types.
- [ ] **16.04b — Guided test · High jump.** Walk through finding High Jump, selecting an elevated destination, movement cost and a blocked landing. Verify it against the post-16.04a controls and file any genuine discoverability or rules gap.
- [ ] **16.05 — Change · Redesign swimming animation.** Make swimming visibly distinct from walking, including entry, strokes and exit. Verify in both player views with ordinary swim and a Swim Speed, plus reduced motion and unaffected movement costs.

#### 17 Manoeuvres, recovery and class rules

- [ ] **17.01 — Change · Highlight the selected manoeuvre target.** Show the selected grapple opponent clearly on the initiating player's board. Check changing or clearing the target, visibility, confirmation and NPC control.
- [ ] **17.02a — Guided test · Shove and drag highlighting.** Verify the target highlight from 17.01 with shove, knock prone and applicable grapple/drag states. Check that it clears on cancellation and target changes.
- [ ] **17.02b — Change · Require standing before voluntary movement.** Apply the requested table rule that a prone character cannot voluntarily move before standing. Keep forced shove/drag separate. Check standing cost, route previews and previously planned routes when prone is applied.

#### 18 Spells and slots

- [ ] **18.01 — Change · Ask which slot to spend.** Show an explicit spell-slot choice for each slot-bearing cast, preselecting the lowest eligible available slot. Require confirmation even when only a higher slot remains and make upcast changes clear. Cover regular/Pact Magic slots, cancellation, no slots, cantrips and DM-controlled casting.
- [ ] **18.03 — Change · Require ending concentration before another concentration cast.** Apply the requested table rule to block a new concentration cast until the current one is ended. Verify rejected attempts leave the existing effect and resources intact, and a deliberate end allows the next cast.

- [ ] **18.04 — Change · Fix beneficial spell eligibility.** Allow Cure Wounds and Healing Word on eligible hostile creatures. Check touch, sight and living targets against the Phase 1 spell audit.
- [ ] **18.05 — Change · Target objects with eligible spells.** Route Fire Bolt, Eldritch Blast, Starry Wisp and the eligible object options of Identify and Enlarge/Reduce to their appropriate object workflows. Check carried or worn limits and cover.
- [ ] **18.06 — Change · Use each spell’s perception requirements.** Test audible targets for Vicious Mockery, sight-only spells, total cover, and range boundaries.
- [ ] **18.07 — Change · Assign spell strikes independently.** Allow Magic Missile darts and Eldritch Blast beams to split between targets, check scaling, and review Bless and other multi-recipient spells separately.
- [ ] **18.08 — Change · Enforce spell triggers.** Verify normal action and reaction timing and enforce conditional casting such as Divine Smite after a qualifying hit.
- [ ] **18.09 — Change · Support built-in rituals and longer casting.** Verify duration, an initial target where applicable, interruption, ritual eligibility, and slot costs on Identify and Detect Magic.
- [ ] **18.10 — Change · Enforce built-in spell components.** Check eligible hands, speech and material substitutes. Regulate priced and consumed components such as Revivify’s diamonds.

#### 19 Persistent magic and visibility

- [ ] **19.01 — Change · DM Current Conditions tab.** Provide a scene-wide list of characters, current conditions and concentration effects. Let the DM apply conditions and end concentration in context. Verify status stays synced with the sheet, and ending concentration clears only dependent effects.
- [ ] **19.03 — Change · Allow object-bound Darkness.** Support the spell on an eligible movable object as well as the existing ground placement. Follow its authoritative position, preserving the spell's rules, per-viewer visibility, concentration and cleanup. Test moving and covering the object.
- [ ] **19.04a — Change · Redesign Wall of Fire.** Improve the look and readability of both wall shapes and damaging-side cues. Check area boundaries, visibility and reduced motion using the current spell geometry and costs.
- [ ] **19.04b — Change · Verify Spirit Guardians movement.** Halve the speed of affected creatures in the area as requested. Verify entry, exit, caster movement, visible previews, and protection for designated creatures.
- [ ] **19.04c — Change · Move Spirit Guardians turn damage to turn start.** Use the requested start-of-turn timing in place of the current end-of-turn check. Test other eligible triggers, saved areas and protection, with no duplicate damage for the same turn.

- [ ] **19.05 — Change · Resolve missing instant spell riders.** Apply and test the affected attack/save consequences identified in the Phase 1 audit, including Ray of Frost, Shocking Grasp, Chill Touch, Blight, Ray of Sickness and Harm.
- [ ] **19.06 — Change · Track remaining spell effects and their visibility.** Exercise target-specific durations, dismissal, concentration and reconnect. Test tracked conditions and the public and private Chronicle paths with two seats.

#### 21 Ready, reactions and legendary rules

- [ ] **21.05 — Guided test · Test legendary actions.** Walk through configuring a legendary creature, action costs, action/Resistance budgets and a lair action. Set up initiative to verify legal and illegal windows, budget spend and refresh, a failed save followed by Resistance and initiative-count-20 lair timing. Demonstrate which outcomes the DM adjudicates.

#### 22 Defeat, revival and ghost spectators

- [ ] **22.01a — Change · Keep death saves private.** Only the rolling player and DM receive death save faces, totals, counters and narration. Compare two player views, DM, reconnect and Chronicle for both ordinary results and confirmed death.
- [ ] **22.01b — Change · Keep death hidden from peers until confirmed.** The affected player and the DM see the actual death immediately. Other players see Unconscious until a qualifying attempt to heal or stabilise the dead character confirms the death and updates the party-facing label. A failed attempt on a living downed character must never announce death. Check all seats, reconnect and revival.
- [ ] **22.02 — Change · Apply unconscious combat rules.** Verify advantage on attacks against unconscious targets, automatic Strength and Dexterity save failures, and automatic criticals on hits from within 5 ft. Cover both a 0-HP downed character and the explicit condition, plus attackers beyond 5 ft and unchanged damage rolls on misses.
- [ ] **22.03a — Change · Preserve the dead player's default view.** Keep the player's ordinary scene view available after death, with existing fog and hidden-content permissions. Recheck revocation and revival against the original 22.04 and 22.05 cases.
- [ ] **22.03b — Change · Allow player-selected spectating under DM campaign control.** Put a spectating enable/disable setting in DM campaign settings. When enabled, let the dead player choose a character to watch. Verify allowed viewpoints and loss of access on disable or revival.
- [ ] **22.03c — Change · Free-roaming spectator mode.** Let a dead player use a spectator visible only to that player and the DM. Allow free movement through walls, doors and objects with the approved visibility restrictions. The mode is read-only and cannot open doors, loot, attack, cast, trigger traps or otherwise affect play. Verify revocation and revival end spectator access.

#### 24 Scrolling journeys

- [ ] **24.01 — Change · Clarify travel map creation.** Rename Route Blueprint to Base Map and Repeat an Existing Map to Custom Map. Show Source Map only when Custom Map is selected. Verify both built-in and custom map creation and preservation of the campaign's chosen formation.

#### 25 Regional map and linked journeys

Paolo marked this entire section untested and requested a walkthrough. Use one reusable disposable regional map fixture and run these in order.

- [ ] **25.01 — Guided test · Build a region.** Walk through creating the regional map, adding and linking three named locations and their roads, and verifying the DM and player views and artwork permissions.
- [ ] **25.02 — Guided test · Discovery audiences.** Publish one location, reveal another only to A, then revoke while A has a pending visit request. Verify A/B map and road visibility, request invalidation and the DM's player preview.
- [ ] **25.03 — Guided test · Visit requests.** Request a linked visit, decline it, request again and approve. Verify only that player transfers to a valid arrival, and test a stale or encounter-blocked request.
- [ ] **25.04 — Guided test · Markers and journal permissions.** Add shared and private map markers, link one to a journal entry and enable one player's private annotation. Compare editing and reading permissions across both players and the DM. Include the journal changes from 02.05.
- [ ] **25.05 — Guided test · Road journey lifecycle.** Connect two static scenes to a scrolling route, start with only one player at the origin, pause, resume and arrive. Repeat in reverse and return to origin. Verify the descriptive distance, party membership and single-journey control.

#### 27 Grapple and class visuals

- [ ] **F13.01 — Guided test · Grapple attempts and outcomes.** Watch accepted and resisted grapples, failed and successful escapes and release for humanoid and non-humanoid participants. Check held pose and private checks from another seat.
- [ ] **F13.02 — Guided test · Shoves and paired movement.** Compare open and blocked shoves, a knockdown and valid and blocked dragging with differing sizes and weapon states. Check actual positions and synced recovery.
- [ ] **F13.03 — Guided test · Manoeuvre cleanup and replay.** Cancel a pending choice, reconnect during a hold, and remove or incapacitate a partner. Compare visibility, reduced motion and absence of replayed events.
- [ ] **F14.01 — Guided test · Fighter and Barbarian cues.** Compare Second Wind, Action Surge and Rage start/sustain/end, including reconnect and another player's visibility.
- [ ] **F14.02 — Guided test · Rogue and Bard cues.** Compare a qualifying Sneak Attack, miss and ineligible hit. Observe Bardic Inspiration grant, use and recovery with private reviews, scene isolation and reduced motion.

#### 28 Condition, puzzle and scenery visuals

- [ ] **F16.01 — Guided test · Condition lifecycle.** Apply a condition with two sources, expire one, remove the other, and compare manual conditions, concentration loss and restore. Check visible start/end timing and replay.
- [ ] **F16.02 — Guided test · Hazard and advancement cues.** Compare hazard outcomes, confirmed versus cancelled level-up, unseen locations and reduced motion. Check that cues match actual outcomes.
- [ ] **F17.01 — Guided test · Locks, placements and mechanisms.** In the updated workspace, verify distinct cues for unlocking, compartments, offerings, switches and delayed outcomes without disclosing solutions.
- [ ] **F17.02 — Guided test · Illusions, mirrors and mimics.** Verify committed visual outcomes, blocked reveals, private clues and restored state after reconnect.
- [ ] **F17.03 — Guided test · Puzzle observer boundaries.** Compare two viewers with different sight or maps, then reconnect and use reduced motion. Verify no extra puzzle activation or unauthorised feedback.

#### 29 Legendary, Ready and reaction visuals

- [ ] **F18.01 — Guided test · Legendary declaration cues.** Reuse 21.05 to compare committed legendary, Resistance and lair declarations, invalid timing and another player without sight. Verify cues avoid leaking private ability details.
- [ ] **F18.02 — Guided test · Legendary replay.** Reconnect after a declaration, then repeat on a different model and with reduced motion. Check fallback and replay behaviour.
- [ ] **F19.01 — Guided test · Ready lifecycle cues.** Ready, release, cancel and expire attacks, spells and DM-adjudicated actions. Check concentration loss, visibility and private trigger details.
- [ ] **F19.02 — Guided test · Ready observer limits.** Reconnect during anticipation, separate observers by sight and scene, and release with reduced motion. Verify persistent pose and one authorised release cue.
- [ ] **F20.01 — Guided test · Counterspell interruption visuals.** Compare successful interruption, surviving cast, pass and blocked sight. Check the cue against committed resolution and permitted visibility.
- [ ] **F20.02 — Guided test · Hellish Rebuke and Feather Fall visuals.** Trigger the supported reactions, then pass, reload and compare another map and reduced motion. Check distinct cues and no replay or hidden information.

#### 30 Final Phase 1 follow-up

- [ ] **30.01 — Reminder · Reorder the control centre bar.** Review the order of the controls, especially during encounters. When this task comes up, ask Paolo for the exact layout and ordering before implementing it.
- [ ] **30.02 — Change · Animate potion drinking.** Play a drinking animation with a potion bottle when a character drinks a potion. Verify the drinker and nearby players who can see the character see the animation, and that effects, inventory consumption and encounter action costs still resolve as before.
- [ ] **30.03 — Change · Allow vertical Chronicle expansion.** Let users expand and shrink the Chronicle vertically while keeping its width fixed. Verify longer entries are easier to read and the Chronicle remains usable on smaller screens.
- [ ] **30.04 — Change · Complete class and subclass features.** Fully finish building out and automating all class features, including all subclass features. Cover character creation, character sheets and level-up across the 2024 classes and subclasses, plus the gameplay effects, choices, action timing, resource costs and recovery of their features. Use SC01–SC04 as the implementation breakdown and test each class and subclass through progression and play.

Subclass follow-ups from the [03.01 audits](docs/character-builder-audit.md) are part of Phase 1 task **30.04**. SC01–SC04 provide the implementation breakdown for that task.

- [ ] **SC01 — Subclass feature catalog and progression display.** Add licensed subclass feature names and class-level milestones to creation, character sheets, and advancement. Start with the twelve SRD subclasses, then verify every 2024 subclass covered by 30.04, building on the Evoker fix in 04.04b.
- [ ] **SC02 — Subclass actions, reactions and resources.** Implement the audited martial and resource-driven subclass features in class-specific PRs. Verify action timing, targets, use limits and recovery.
- [ ] **SC03 — Subclass spell choices and casting effects.** Implement the audited subclass spell lists and casting changes in class-specific PRs. Cover preparation, costs, roll outcomes, recipient targeting and reactions.
- [ ] **SC04 — Subclass passive statistics and movement.** Add audited passive AC, HP, speed, movement and defense effects in class-specific PRs. Include Tough and Draconic Resilience HP calculations, multiclass progression and explicit sheet overrides.

### Phase 2 — Deferred until owner sign-off

**Codex order after the Phase 2 gate opens:** J01 → I05 → H02 → H03 → H04 → H05 → H06 → F10 → H01 → F05 → F06 → F07 → F08 → F09 → F11 → F12 → G04 → G05 → G06 → G07.

Any unfinished feature work under UAT stays in Phase 2 unless Paolo explicitly adds it to Phase 1. Use existing UAT verification criteria when testing the Phase 1 workflows they cover.

### Historical development rounds (reference only)

The table preserves the original approved pairings and historical round numbers for traceability. It no longer gates Codex execution or gives F13 precedence. The release phase queues above govern Codex; actual dependencies, one active feature PR per agent and owner-only merges still apply. ChatGPT independent-mode instructions remain unchanged. A return to a synchronised round gate requires an explicitly approved new plan consistent with the current priorities.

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

To start, Paolo can tell Codex **"Implement the next steps in BACKLOG.md"**. Fetch latest main and select the earliest eligible unchecked ticket from the active release phase. Report any dependency blockers and move to another eligible task in that phase when available. Phase 2 requires Paolo’s sign-off after Phase 1 testing and fine-tuning.

### Independent-mode batch record (provisional until owner merge)

- Batch 1 — `feature/chatgpt-independent-dm-tools`: B02, B09, B11, B12, B13 and D01–D04. Reordered these nine independent tickets to deliver cohesive preparation/session tools and consent-based recreation without touching the specialised animation or combat-reaction pipelines. No Codex prerequisites; A04 is merged. All implementation checkboxes remain provisional until the owner merges this batch. Static map groups duplicate; scrolling travel routes are explicitly unsupported. Turn notifications are visual-only and based on the visible order. Recap uses retained unrestricted history and shared journal entries. Tavern games are two-creature, free-roam, no-stakes activities; drinking is roleplay only.
- Animation follow-ups F14 and F15 are recorded for Codex. F14 addressed already-merged A02 and has since moved into Phase 1; F15 requires this batch merged and is now explicitly promoted to immediately after J02 by the owner. B02/B09/B11/B12/B13 are editing, preparation or UI tools and do not require character animations; the turn/pause indicators are included in this batch.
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
- [x] **E02 — Persistent spell effects.** Render and persist spell areas such as Web, Grease, Darkness, Fog Cloud, Wall of Fire and Spirit Guardians; integrate vision, movement, saves and damage only as appropriate for the licensed spell. Use source/duration/concentration and DM removal; moving effects follow the caster where required. Test split scenes, expiration, dispel/ending concentration and reconnect. Depends on E01 and A08.
  - [x] **E02.1 — Persistent ground areas and Grease.** Place, render and restore an authoritative surface area with scoped visibility. Integrate difficult terrain, entry and turn-end saves, expiry, and DM controls. Verify casting and cleanup with two players and the DM.
  - [x] **E02.2 — Web and concentration-linked lifetimes.** Build on E02.1 for Web’s spell-specific placement, terrain, saves, restraint and escape. Add cleanup for ended concentration and dispelled areas. Respect manually applied conditions.
  - [x] **E02.3 — Darkness and Fog Cloud.** Build on E02.2 to integrate their distinct visibility and sense rules, area sizes and visual presentation without sharing unseen geometry.
  - [x] **E02.4 — Wall of Fire and Spirit Guardians.** Build on the shared area and concentration lifecycle. Add spell-specific placement, moving emanations, eligible targets, timing, saves and damage.
- [x] **E03 — Stealth and hiding.** Integrate 2024 Hide action, applicable checks and individual detection into server vision; preserve DM ability to reveal/override and prevent hidden coordinates or identities leaking. Test different observers, light and cover, attack/reveal and reconnect. Depends on E04.
- [x] **E04 — Cover.** Calculate half, three-quarters and total cover from relevant geometry/creatures using existing line-of-sight, size and elevation systems; apply only to qualifying attacks/saves. Show applicable preview and DM override. Test doorway, obstacle, flight and creature footprints.
  - [x] **E04.1 — Attack cover.** Calculate geometry and intervening-creature cover for weapon and spell attack rolls, including Ready and opportunity attacks. Show the bonus in the roll and add a visibility-safe target preview and DM override.
  - [x] **E04.2 — Dexterity saves and area cover.** Apply cover to qualifying Dexterity saves against targeted and area effects without duplicating shield or other bonuses. Use the effect's point of origin and existing area spell and reaction rules. Show per-target cover where visible and test total cover, area exceptions and save review. Depends on E04.1. Tick E04 once this is merged.
- [x] **E05 — Summoning/companions.** DM-approved assignment of familiars, companions and summoned creatures to player control; own movement/actions/permissions as applicable. Add dismissal and expiry, prevent acting as unauthorised actors, support multiple controlled creatures without breaking character selection. ChatGPT foundation: DM assignment/revocation of visible non-player creatures to a same-scene PC; owner-only visible companion IDs and explicit free-roam ground movement using existing pathing, without changing character/account selection. **Codex remaining:** board selection, actions/turns/initiative, dismiss and expiry, ownership lifecycle cleanup, follow/travel where appropriate, companion visual feedback and full multiplayer/visibility regression.
- [x] **E06 — Jumping.** Select jump destination, validate distance, path, height and movement budget under applicable rules; animate and synchronise landing. DM override and handle blocked landing safely.
- [x] **E07 — Swimming.** Water traversal, swim animation and applicable swim movement costs; preserve ordinary obstacles and flying. No automatic drowning system; DM hazard controls from A10 where relevant.
- [x] **E08 — Critical hit effects.** **Phase 1 · High priority.** Optional short visual/sound feedback for server-confirmed criticals; do not delay combat resolution or alter damage. Respect reduced motion and audio settings.
- [x] **E09 — Death animations.** **Phase 1 · High priority.** Appropriate collapse/defeat poses; distinguish unconscious/downed PCs from dead actors, restore on healing/revival and preserve visibility/footprints. No automatic corpse looting.
- [x] **E10 — Ghost spectator mode.** **Phase 1 · High priority.** Optional DM-enabled spectator camera for dead characters only; restrict to DM-authorised visibility and scene, no movement/interaction or hidden data leak. Can disable immediately. Depends on E09.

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

- [x] **F13 — Grapple and shove animations.** **Phase 1 · High priority.** Depends on A04 merged on main. Reuse the existing server-authoritative unarmed manoeuvre outcomes, tracked grapple state and movement events. Provide distinct, coordinated character animations: grapple attempt (reach towards defender), successful grapple (sustained holding/restraint pose), failed attempt (defender resists or pushes away), dragging (both characters move together while held), shove (push and target stumble in the actual resolved direction/distance, including blocked shove feedback), knock prone (fall into the existing prone pose), successful escape (break free), failed escape (remain held), and voluntary release or automatic grapple cleanup (return to appropriate normal/condition pose). Make player-initiated and DM-controlled/NPC manoeuvres equally visible to authorised observers. Pending save/Inspiration choices must not appear as a committed success; cancelled actions must clear any anticipation. Derive persistent poses from the current authoritative grapple/condition state after reconnect, and play transient animations once per committed event, not on every view update. Handle different creature sizes/footprints, humanoid and non-humanoid models with safe fallback, sheathed equipment, collision, interrupted moves, blocked dragging, death/incapacitation, scene transfers, removal and simultaneous combat. Respect hidden actors, split scenes, reduced motion and performance. Do not add mechanical effects, change A04 eligibility, force movement, delay gameplay resolution, or reveal private roll details. Reuse licensed/original visual assets only. Update the DM screen and README with the visual behaviour and manual limitations. Add regression tests for state-to-animation mapping, event deduplication, cleanup, privacy and compatibility; browser acceptance with DM and two players covering all outcomes, reconnect, cancelled decisions and reduced motion.

- [x] **F14 — Class ability visual feedback.** **Phase 1 · High priority.** Depends on A02 merged. Add distinct original/licensed visual cues for Second Wind (healing), Action Surge, Rage activation/ongoing pose/end, Sneak Attack on qualifying committed hits, Bardic Inspiration grant/received die/spend and relevant recovery. Do not change class resource limits, actions, damage, rolls, or disclose private results. Persistent visual state follows authorised actor projection; transient effects deduplicated from committed events, never played as success for pending/cancelled decisions. Respect supported creature models, weapon visibility, conditions, scene boundaries, hidden actors, reduced motion and sound settings. DM screen guidance, regression and DM/two-player browser tests.
- [x] **F15 — Player-led tavern contests and activity animations (owner-prioritised, next after J02).** Depends on D01–D04 merged. **Mandatory gameplay revision before animation integration:** For two player-controlled characters, one player invites the other with the activity and its resolution rules clearly stated; the invited player accepts or declines. Acceptance constitutes mutual consent to start, including consent to the applicable opposed rolls. No DM approval, roll request, manual adjudication, outcome declaration or advance-round action is required or offered for PvP. Arm wrestling automatically resolves opposed server-rolled d20 Strength checks (ability modifiers); drinking contests resolve opposed server-rolled d20 Constitution checks (ability modifiers), with the higher total winning and equal totals drawing. Show both participants' committed rolls, modifiers, totals and outcome. Existing dice matches already use opposed 2d6 rolls over three rounds and card matches already use private card choice and rank comparison; retain those player-led rules without imposing an unrelated additional ability check. Both players may decline/cancel, and may mutually consent to a rematch via a fresh invitation; no forced play, automatic rerolls or stat/resource effects. Preserve existing ale eligibility, proximity, visibility, combat and interruption restrictions. The server validates ownership, consent, status/version and eligibility; reject stale/duplicate requests and attempts by third parties (including DM acting as adjudicator) to resolve PvP. Retain the DM's existing NPC control and ordinary session safety/cancellation controls, but no routine DM participation in PvP. Preserve old saves; handle existing pending DM-adjudicated PvP contests safely without resolving them without mutual consent. Update UI, README and DM screen to distinguish player-led PvP and DM-controlled NPC contests. Test every activity with two player sessions and no connected DM, including accept/decline, rolls/results, draw, rematch, cancellation, privacy, reconnect, duplicate requests and NPC regression. Record the new contract for the animation layer. All four activities must receive actual in-world character/prop animations, not just UI indicators: coordinated two-participant dice rolling (pick up, shake, roll, dice settle and outcome reaction), card games (deal, hold/select privately, play and simultaneous reveal, outcome reaction), arm wrestling (start, grip, sustained effort, win/loss/draw and release), and drinking contests (raise tankards, drink, cheer/outcome and return to idle). Drinking remains optional consensual roleplay with a recreational contested roll for PvP, but its animation support is mandatory for F15 completion. Use appropriate visible props and coordinated participant poses with safe fallbacks; do not require forced seating. Verify all four activities individually with DM and two players before marking complete. Reuse the persisted tavernGames projection (id, mapId, participants, status, version, round, playedIds, rounds, winner) and existing procedural motion; render only authorised, committed states and outcomes. Card faces must remain private until both plays resolve; never expose private hands to another player or DM, never animate an unaccepted invitation as an active game. Respect cancellation, movement, combat start, scene transfer, visibility, unsupported models and reduced motion; clean up on reconnect and avoid replaying transient events. No wagers, rewards, intoxication/stat changes, item consumption, forced seating or automatic NPC play. Add DM screen guidance and multiplayer/browser tests for each of the four activities, including private card choice, cancellation, reconnect and reduced motion. **Schedule: P1 owner exception, immediately after J02 is merged; before J04.**

- [x] **F16 — Condition, hazard and advancement visual feedback.** **Phase 1 · High priority.** Depends on A08/A09/A10 merged. Reuse authoritative actor conditions, HP and committed Chronicle outcomes. Readable condition start/ongoing/end cues, distinct environmental damage visuals when applicable and optional non-mechanical level-up feedback. No private/hidden source disclosure, pending-save success, automatic movement, damage or progression. Respect multiple sources, reduced motion, sound settings, split scenes, restore/reconnect and unsupported models. Add DM screen guidance and regression/multiplayer tests.
- [x] **F17 — Puzzle, mirror and mimic visual feedback.** **Phase 1 · High priority.** Depends on C01–C09 merged. Use only permitted object state and committed outcomes: key/combination unlock, compartment reveal, item placement, switch operation, visible mechanism/delayed effects, illusion dissipating, mirror clue shimmer/portal reveal, and coordinated disguise-to-creature reveal at valid footprint. Do not expose hidden solutions, secret combinations, private clue text, concealed creature identity, sequence progress or queued effects. Improve basic mirror visuals with original/licensed assets. No automatic movement, attack, resource changes or additional triggers. Respect visibility, split scenes, reduced motion, restore/reconnect and deduplicate events. Add DM screen guidance and multiplayer regression tests.

- [x] **F18 — Legendary creature visual feedback.** **Phase 1 · High priority.** Depends on A07 merged. Optional generic cues for committed legendary action, resistance and lair declarations, using authorised Chronicle events and current scene/actor visibility. Never suggest an unadjudicated attack hit, successful spell, damage or movement; do not expose private ability names, budgets or timing windows. Deduplicate events, respect reduced motion and unsupported models, and add DM screen guidance and two-player/DM regression checks.

- [x] **F19 — Ready action visual feedback.** **Phase 1 · High priority.** Depends on A05 merged. Add optional visible anticipation/holding pose and release/cancel/expiry cues from authorised committed state/events, without exposing private trigger, spell slot or target choices. Existing attack/spell visuals remain authoritative. No implied area targeting or movement, no mechanics changes. Respect interruption, loss of concentration, visibility, split scenes, reduced motion, reconnect and model compatibility. DM screen, regression and two-player tests.
- [x] **F20 — Additional reaction visuals.** **Phase 1 · High priority.** Depends on A06 merged. Add Counterspell interruption, Hellish Rebuke fire and Feather Fall effects only for committed authorised events, with no inferred target geometry or hidden caster reveal. Respect split maps, reconnect, reduced motion and reaction outcome; no mechanical changes.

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

- [x] **I01 — Destructible objects.** DM opts in per object and configures HP, AC, damage defenses and an optional Strength check. Players can attack eligible scenery, doors and containers. Damaged models, rubble and repair effects update across seats. Destruction clears collision and sight blocking, preserves object IDs and links, opens access to container loot, and can fire a linked destruction trigger. Repair checks occupancy and the settings are validated on import.
- [x] **I02 — Moveable objects.** DM opts in eligible scenery and downed bodies with configurable weights. Players push and drag one square using map targeting, with synchronized movement, carried objects on top, footprint and terrain checks, Strength and size limits, and encounter action and movement costs. Dragging respects opportunity reactions and movement triggers. Links and positions persist.
- [x] **I03 — Environmental attacks.** Configure a falling chandelier or scenery impact with a radius, damage and optional saving throw. The DM can highlight the impact tiles and review affected creatures before release, or wire an object trigger to release it. The same area calculation governs preview and resolution, including terrain and cover. Impacts animate, respect saving-throw review, and stay spent until the DM rearms them.
- [x] **I04 — Explosive barrels.** DM-configured barrels preview and resolve a bounded in-game blast with damage and optional saves. Release by DM action, linked trigger or optional destruction trigger. Spent barrels become lootable rubble and require repair and rearming to reuse.
- [ ] **I05 — Fire propagation.** DM-opt-in controlled spreading fire with bounded configured spread and visual effects; default disabled; DM stop/extinguish/override. No uncontrolled simulation or automatic campaign time. Depends on C09/I01.
- [x] **I06 — Rope interactions.** Paired anchors support climbs, descents and straight crossings. Enforce landing and movement validation, opportunity reactions, optional Athletics checks and DM waivers. Animate visible ropes and traversal.
- [x] **I07 — Rotating mechanisms.** Configurable dials and statues show and animate their position, activate linked effects or ordered switch puzzles, and reset through DM and linked controls. Activation positions stay private.
- [x] **I08 — Visual trigger editor.** The object editor now has an ordered event, condition, switch sequence, effect and reset workflow with map target picking, effect and switch reordering, immediate wrong-switch effects, and cumulative DM-step delays. The DM can dry-run a draft against a disposable copy using the C09 rules engine. Tests and solutions remain private.

### J — DM tools and world building (9)

- [ ] **J01 — DM-defined NPC routines.** **Phase 2.** DM chooses route/waypoints, activity, repeat/stop and pace; default off, explicit activation, pause and manual piloting override. Respect collision, floors and active combat; no autonomous AI, schedules or default behaviour.
- [x] **J02 — Map ping.** DM can ping a tile/location for all or selected players; visual highlight expires, works with split scenes and never reveals undiscovered hidden content without DM authorisation.
- [x] **J03 — Follow party leader.** Players can opt in from their sheet to follow a visible party member and cancel from the map. The setting survives reconnects. Followers use visible free-roam paths with spacing and ordinary movement costs, wait when blocked or unable to see the leader, and stop at traps, combat, manual movement, or scene changes. Movement-triggered rolls use the regular review flow. Following never initiates a scene transfer.
- [x] **J04 — Mass creature controls.** DM multi-selects creatures, moves/relocates groups with valid footprints and preserved formation where possible; report blocked members; do not bypass combat or permissions. ChatGPT foundation: DM multi-select and atomic formation-preserving tile-offset relocation for 2–50 grounded living non-player creatures on static scenes outside combat; names blocked destinations and changes none on failure. **Codex completion:** map-click and tile-offset formation previews, named outcomes and opt-in partial relocation that accounts for creatures staying in place. Verified in browser with DM and two players, including mixed footprints and scene permissions. Broader selection, flight and combat require explicit rules.
- [x] **J05 — Overworld map editor.** **Phase 1 · High priority.** DM creates editable regional map with towns, roads, forests, mountains, dungeons and original/imported authorised map art where supported. Persist positions and links. No procedural world generator.
- [x] **J06 — Linked world locations.** **Phase 1 · High priority.** Link a regional location to existing playable 3D scenes; allow DM-approved navigation and view location information. Depends on J05.
- [x] **J07 — Location discovery.** **Phase 1 · High priority.** Reveal locations to everyone or individual characters. Hidden locations, roads and route metadata stay out of unauthorised player views, and revoking discovery clears pending visits.
- [x] **J08 — World map markers.** **Phase 1 · High priority.** Place notes, quests and points of interest. DMs can share markers or enable private player annotations. Journal links follow journal visibility.
- [x] **J09 — Overworld travel.** **Phase 1 · High priority.** Bind a regional road to a scrolling scene and optionally describe its distance. The DM starts travel from either linked location, pauses or resumes the trip, and chooses when travelers arrive or return to the origin.

## 5. Shared verification and progress

Each PR must include:
- Ticket ID, round and scope, branch name, PR link, dependencies verified on main and overlap review with the other agent's current-round ticket.
- Automated test command(s), results, and limitations.
- Specific manual test steps with expected results; include DM/player separation, save/reload and existing functionality where relevant.
- Migration/compatibility notes, security/privacy checks and accessibility/performance considerations.
- Only the agent's completed checkbox in this file, provisional until owner merge; preserve all existing completed checkboxes when refreshing from main.

**Progress is measured from merged main only. During owner-approved independent development mode, actual prerequisites and owner merge gates apply instead of paired-round waiting.** The original A–J backlog contains 96 feature tickets, 36 ChatGPT and 60 Codex. Playtest follow-ups have their own case-based IDs in section 2. Ticket counts are not effort estimates. If a ticket is too broad for one safe PR, split it into numbered subtickets in a branch/PR (without implementing unrelated features); preserve parent scope and only tick the parent once all subtickets are merged.

The backlog is a development plan, not a live deployment, and no feature in it may be considered approved for merging until Paolo has personally tested it.
