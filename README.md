# Tablebound

Tablebound is a self-hosted tabletop RPG with a shared, playable 3D world. One Dungeon Master prepares encounters, runs the table, and plays its NPCs. The players create characters, explore in third person, and switch into initiative when the DM starts combat. It uses the 2024 version of fifth edition and the System Reference Document 5.2.1.

## Quick start

Install Node.js 24 LTS or use Node.js 22.9 or later. Players only need a current desktop browser. The server has no package dependencies, database, or account service. [Download Node.js](https://nodejs.org/en/download)

```sh
git clone https://github.com/psolari/dnd_the_game.git
cd dnd_the_game
npm start
```

Open <http://localhost:3000> on the host computer. At startup the terminal prints a **Dungeon Master access code** and a **Player invite code**. Give friends the player code and the address they can reach. Use the DM code yourself. On the first DM sign-in to a fresh save, name the campaign and choose whether to include Hollowwatch Crossing and The Lantern Vault. With **Start without maps**, use **Create first map** before players create characters. Existing saves open as usual.

For both roles on the same computer, use two browser profiles or a normal window and a private window. Join one as **Dungeon Master** and the other as **Adventurer**. In the player window, choose **Create character**. The builder suggests a class kit and spell list that you can customize before joining the map.

Look for the **ⓘ** icons beside controls. Hover or focus to read the explanation. Click, tap or press Enter to keep it open, then click elsewhere or press Escape to dismiss it.

The server only needs to run while the table is playing or the DM is preparing. Stop it with <kbd>Ctrl</kbd>+<kbd>C</kbd>.

To update an existing checkout, stop the server, run `git pull` from the game folder, and start it again with `npm start`. Use the same `SAVE_FILE` to resume the campaign.

## Hosting for friends

### On the same network

1. Start Tablebound on your computer. The default bind address, `0.0.0.0`, listens on your network interfaces.
2. Find the host computer's LAN IP address. On Windows run `ipconfig` in PowerShell and look for the active adapter's IPv4 address. On Linux run `ip -4 addr`. On macOS open **System Settings → Network**, select your connection, and open **Details → TCP/IP**.
3. Allow inbound TCP port `3000` for the private network in the host firewall if prompted. Give the players `http://HOST-LAN-IP:3000` with your actual address and the player invite code.

### Over a private VPN

1. Set up a mesh VPN such as Tailscale or ZeroTier and grant your players access to the host computer over that network.
2. Start Tablebound, then give players `http://HOST-VPN-IP:3000` with the host computer's VPN address and the player invite code.
3. If needed, limit the host firewall rule to the VPN interface. You can also set `HOST` to the host's VPN IP to listen only on that interface.

### Over the internet with port forwarding

Use a domain and an HTTPS reverse proxy on the same host, and set `HOST=127.0.0.1` in Tablebound's `.env`. Forward the router's TCP ports `80` and `443` to that host, point the domain at your public IP, and have the proxy forward to `127.0.0.1:3000`. A Caddy configuration for a domain you control can look like this.

```caddy
table.your-domain.example {
  reverse_proxy 127.0.0.1:3000
}
```

Replace the example hostname with your real domain. Players use the HTTPS URL. If you use a different proxy, configure it to stream `/api/events` without response buffering. A private VPN works when your ISP uses carrier-grade NAT or you cannot forward ports. The game itself uses plain HTTP locally, so put HTTPS or a private VPN in front of remote play.

### Configure and back up the host

Copy `.env.example` to `.env` and uncomment values as needed. On PowerShell use `Copy-Item .env.example .env`. On Linux or macOS use `cp .env.example .env`. Configuration is read when the server starts.

| Setting | Default | Purpose |
| --- | --- | --- |
| `HOST` | `0.0.0.0` | IP address the HTTP server listens on |
| `PORT` | `3000` | HTTP port |
| `DM_CODE` | Generated each launch | Code to enter the DM seat |
| `PLAYER_CODE` | Generated each launch | Shared code for player sign-in |
| `SAVE_FILE` | `data/campaign.json` | Path to the campaign file |

Set distinct, hard-to-guess access codes to reuse the same invites after restarting. Run the following once per code if you need random values.

```sh
node -e "console.log(require('node:crypto').randomBytes(18).toString('base64url'))"
```

Use one server process per save file. The server saves the campaign automatically when it changes. It keeps prepared maps, creature states, player accounts, character sheets, combat, and dice history. Keep a separate copy of the save file for backups. To restore one, stop the server, replace the configured save file with your backup, and start the server again. To run a second campaign, start a separate process with a different `PORT` and `SAVE_FILE`.

Uploaded music lives in a sibling folder named after the save file, with `.audio` appended. For the default save this is `data/campaign.json.audio/`. Back up and restore that folder together with the save file to keep uploaded music playable.

### Sign in and switch characters

To sign in as DM, choose **Dungeon Master** and enter the configured DM code. Each browser profile can stay signed in independently. Use **Sign out** in the Table session menu to end the session in that browser.

Enter your **Player name** and the shared **Player invite code**. A new player name offers to request an account. Confirm to send the request to the Dungeon Master, then retry sign-in once approved. Only an approved account opens character creation. Use the same name on another browser or device to return to your account and the last character you played. Capitalization and surrounding spaces are ignored. Anyone with the invite code and the account name can sign in to that account.

In **Player account → Your characters**, you can permanently delete a character from your own roster after confirming. Deleting the character you are playing also removes it from the board and any encounter. You can then choose another character or create one. Use a character you can discard when testing deletion.

Click your player name in the header to open **Your characters**. Use **Create character** to add another character, then choose **Play** beside the character you want on the map. Your account plays one character at a time. Finish the encounter and pause travel before switching active characters.

If a new or edited character sheet has an invalid field, the workbench returns you to that stage and focuses the field with an inline message. Correct it and save again. For a new character, submit from **Review**.

Existing player seats keep their characters and journal entries. If older seats used the same player name, the extra accounts get numbered names such as `Rowan (2)`. The DM can see each character’s player name in **Characters & Creatures**. Players signed in on their original browser can see the name in their account menu.

### Manage player accounts

Sign in as the Dungeon Master and click **Accounts** in the header to open `/admin`. The page lists player accounts and their characters. Enter a player name and choose **Add account** to create it before they join. They sign in with that name and the shared player invite code. New players can request an account at sign-in. The Accounts toolbar displays the number of pending requests. Approve or decline each request from the Accounts page. Existing accounts and DM-created accounts sign in as before.

**Remove** signs the player out on all devices, blocks sign-in under that name, and takes their current character out of play. Their saved characters and journal entries stay with the account. Use **Restore** to let them sign in again, then **Bring back here** in **Characters & Creatures** to return their character to the map. After removal, **Delete permanently** deletes the account and its saved characters after confirmation, retaining campaign journal history. The name can only be reused through a fresh approval or DM-created account. Existing backups are not erased. Pending requests persist in the local save, but are not included in portable campaign exports.

### Manage who is in play

For a player who is missing a session, open **Characters & Creatures**, select their character, and choose **Take out of play**. This removes their character from the map and initiative while preserving their sheet, HP, gear, and account. The same control works for characters left on the map by previously removed accounts.

When they return, open the scene you want them in. Under **Characters & Creatures → Out of play**, choose **Bring back here**. A character returning to their previous scene uses their old tile when it is available. If the scene has an encounter underway, the character rolls initiative and the current turn continues.

While piloting a creature as DM, board clicks leave your current sheet selection in place. Use **Characters & Creatures** to inspect a different actor while keeping control of the creature.

## Running a session

| DM workflow | What to do |
| --- | --- |
| Prepare a scene | Open **Map editor** to create and furnish maps, place buildings, or add floors. Use **Back to table** to return to session controls. You can prepare a map while the party plays elsewhere. |
| Stage a surprise | In **Characters & Creatures**, create a creature and mark it **Hidden from players**. Reveal it when the party discovers it. Add private encounter notes from the scene’s actor list. |
| Play an NPC | Select it and choose **Control creature** below the map or in its quick actions, then move and act from its third-person view. While piloting, chat speaks in that creature’s name. Choose **Stop controlling creature** to return to the overhead view. Drag to orbit the overhead map, use WASD to pan, and scroll to zoom. |
| Move the party | Choose **Bring party here** to regroup near a map’s spawn or **Split the party** to send selected characters. |
| Run a fight | Reveal the participants and start combat on the map you are viewing. Visible players and enemies on that map enter initiative by default. |
| Make a ruling | Use the dice roller and ability checks, adjust HP or conditions, hand out items, or award XP. Players complete long rests from their own sheet. |

**Try the starter adventure.** At Hollowwatch Crossing, Watchkeeper Iona wants help recovering a signal lantern from an old vault. Start with the visible Briar Scout and reveal the hidden hound or lookout as needed. Once the party is ready, activate **The Lantern Vault** and use its two hidden creatures and DM notes to run the next encounter.

### Create NPCs and enemies

During encounters, the DM automatically controls each eligible NPC or enemy when its turn starts on the viewed map. A manual change lasts for that turn. Automatic control is released on a player or player-assigned companion turn, or when the encounter ends.

Open **Characters & Creatures → Create creature**. Start from a bestiary creature or a blank stat block, then set the creature's role, type, size, ability scores, defenses, movement, traits, and attacks. An attack can have its own reach or range, attack animation, hit bonus, and multiple damage types. Add traits as text for the DM to adjudicate. Select **Choose map tile** and click a tile. When piloting, pick an attack from the action bar and click its target. Use **Place again** to reuse the prepared creature. The bestiary chooses a model, scale, and palette by default. The creature editor’s **Appearance** controls let you choose a different base model and adjust its colors, size, and details in a rotatable preview. To update a creature already on the map, select it in **Characters & Creatures** and choose **Edit creature sheet** to save its appearance, stats, abilities, and attacks.

The bestiary includes two new homebrew entries, Donkey and Echo Weaver. Search for “Mind Flayer” to find Echo Weaver, an original psychic aberration with its own stat block. The SRD Cloaker uses a separate winged miniature.

Hover over or select a creature category in **Starting stat block**, or search across the whole bestiary. The same pickers are available for enemy groups, model selection, equipment, and linked trigger targets. Find the editable Tablebound **Beholder** under **Aberrations**. It has a flying many-eyed model and three automated ray attacks.

While piloting, click a target to attack during free play or on the creature’s turn in an encounter. For creatures with a Fly Speed, use **Ascend 5 ft** and **Descend 5 ft** or <kbd>Page Up</kbd> and <kbd>Page Down</kbd>. Move horizontally at the chosen altitude with WASD in third person or by clicking a tile. Altitude counts toward range and movement, and obstacles and occupied landings can block flight. Use Shift-click on a tile to fly over a creature instead of targeting it. The DM resolves forced falls and falling damage at the table.

Bestiary creatures start at their listed size. Small and Medium creatures use one square, Large creatures use 2 × 2, Huge creatures use 3 × 3, and Gargantuan creatures use 4 × 4. Tiny creatures show a 2½-foot outline centered in a 5-foot tile. Click the top-left square when placing or relocating a creature. The full footprint must fit, and attack range is measured from the nearest occupied squares.

To change size during play, open **Characters & Creatures**, select any creature or player character, choose **Size**; the change applies automatically. Enlarge/Reduce handles creature targets automatically. Choose the effect, then target yourself or a visible creature within 30 feet. Unwilling targets roll a Constitution save. An enlarged footprint needs open space, and a creature whose reduction ends in a tight space moves to the nearest open tile if needed. The effect ends with concentration or after ten rounds (the DM can advance it during free roam). The DM adjudicates object targets. If the larger space is blocked, use **Relocate** first. Size changes update the model and occupied space. The DM can adjudicate any other spell effects at the table.

| Player workflow | What to do |
| --- | --- |
| Explore | Use **WASD**, the arrow keys, or click a walkable square to watch your character walk there along a valid route. Drag to orbit or use the on-screen camera controls, and scroll to zoom. Each square represents 5 feet. |
| Plan combat movement | Hover over a square to see the route, its cost, and how much movement would remain. The tooltip lists extra costs such as difficult terrain and climbing. Use **Movement** in the map toolbar to toggle previews in your browser. |
| Attack | Move into reach or range and click a creature. If the target is friendly or neutral, confirm the attack in the on-screen dialog. During an encounter, attack on your turn. A single d20 shows the hit result, then the attack plays, followed by any damage dice. Rapid attacks show each roll in order. Advantage and disadvantage use both server rolls and show the comparison when the check settles. |
| Cast | Choose a prepared spell or cantrip from the spell panel and choose a slot where applicable. Click a creature for targeted spells, or click a map tile and confirm an area spell. Fire Bolt hurls a flame, Magic Missile sends a volley, and effects such as healing, frost, and lightning have distinct visuals. Spells that need a DM ruling still show a casting effect. |
| Check and roll | Use your sheet for ability checks, skill checks, and saving throws. For a quick roll, set **Quantity** in the left **Dice** panel and click a die. A quantity of 2 and the d4 button roll 2d4 together. The board shows the roll's purpose and result for several seconds. The attack die stays visible while damage rolls. |
| Read and chat | Use a sign, noticeboard, or book to open its text. Reopen it later from **Journal**, or choose **Share with party**. Open **Chronicle** for table messages, or press **T** to start typing. |
| Manage gear | Open **Items** to equip or unequip weapons, shields, and armor, or use an item with a game action such as **Drink**, **Light**, or **Stabilize**. Worn armor and shields appear on the character model and update Armor Class through the character's gear rules. |
| Sheathe or draw a weapon | Use **Sheathe weapon** or **Draw weapon** below the map. Blades ride in a scabbard and bulkier weapons are carried on the back. The DM can use the same control while piloting a creature with a held weapon model. Attacks use an unarmed strike while the weapon is sheathed; draw it to use its attack profile again. |
| Finish a turn | Check the initiative display and movement remaining, then select **End Turn**. |
| Emote | Open **Emotes** in the action bar and choose a gesture. Use Tab or the left and right arrow keys to move through the wheel, Enter to choose, or Escape to close. Characters who can see you see the gesture and a short label. Emotes spend no actions. |
| Use an object | Click it or open **Nearby** in your sheet. **Approach** walks you within reach. Then choose the interaction or press **E**. A chest must be open before you can take individual items or everything. Choose **Stand up** or move away to leave a seat. |
| Sleep | Select a placed bed or bedroll and choose **Lie down** or press **E** while within reach. Choose **Get up** or move away when you’re ready. The DM can do this while piloting a creature. Sleeping is a visual pose. Use the rest controls separately for recovery. |

In the DM view, the **Toggle map coordinates** button beside the rotation controls shows one-based column and row numbers on stationary maps. Hover a visible tile or select a visible object to highlight its row and column. The browser remembers the DM’s setting.

### Create and edit a character

1. Open **Create character** and choose a name, species, lineage, background, and class. Set levels, add another class if you are multiclassing, and pick a subclass or enter one used at your table. A custom background lets you choose which abilities receive the background bonuses. The 16 Player’s Handbook (2024) backgrounds fill in suggested ability bonuses, skills, tool proficiencies, an origin feat, and a background equipment package or 50 gp. Change the suggestions in the relevant builder stages. Gear and coins appear in Equipment before saving. Subclass rules are table-adjudicated.
2. In **Appearance**, customize the species-specific miniature’s height, build, clothing, and facial features. Each appearance tile previews its effect before you choose it. Drag the full miniature or use the turn buttons to inspect it. Open **Customize miniature** on a saved sheet to revisit this screen.
3. In **Abilities**, choose standard array, 27-point buy, rolled, or manual scores. Manual scores accept whole numbers from 0 to 30. Background bonuses apply up to 30 in manual creation. Assign the background bonuses and set any campaign-specific starting HP, defenses, and combat values. For rolled scores, roll six groups of four d6, inspect the discarded lowest die in each group, then assign each total once using the ability dropdowns. Duplicate totals are separate rolls. Rerolling replaces the draft's set; background bonuses are applied afterward. The roll pool is a local character-creation aid. For starting HP, choose **Class average** or **Roll Hit Dice**. Level 1 always uses its maximum die, and later character levels use the die from the class taken. Review shows the selected result, including Constitution and Dwarf Toughness. Enter a maximum directly for house rules. New characters start without Heroic Inspiration.
4. In **Skills and proficiencies**, choose skills and Expertise (initially unchecked for new characters), saving throws, armor and weapon training, masteries, tools and languages. Class, species and background guidance helps you choose.
5. In **Traits and Class Features**, select fighting styles (shown only for eligible class levels), origin feats, general feats and epic boons from separate tables. The catalog lists the 75 core 2024 feat names and prerequisites, with automation status; non-SRD entries are reference metadata only. Select manual ability increases and other effects with the existing sheet controls. The page also holds class features, custom traits and resource counters.
6. In **Equipment**, load the suggested kit or start with an empty inventory. Search for items, set quantities, choose equipment to wear or wield, and edit coins or attunement. Add custom items by name, quantity and weight. They use the same quantity controls as catalog items. Edit each item's weight in pounds per unit; overrides are per character and count toward carrying capacity. Clear the weight to restore the catalog default (custom items default to zero). Custom equipment effects remain manual.
7. In **Magic**, choose known and prepared spells and cantrips. New characters start with no selected spells; **Suggested spells** is optional. Expand **Spell details** for the licensed SRD description, casting time, range, components and materials, duration, concentration, rituals, damage/effects and higher-level rules where available. The spellcasting statistics checkbox shows calculated ability, attack and save DC; turn it off to edit these values, or back on to remove overrides. Concentration is tracked during gameplay, not configured in the character editor. Review slot limits and change remaining uses or maximums as needed. Use **Custom spells** to define your own targeted spells and instantaneous areas. Older name-only entries appear under **Legacy manual spell notes**.
8. In **Journal**, record character biography and notes. Click **Review**, then **Create character** to enter the map.

Open **Edit sheet** at any time to update these choices, including XP, level, abilities, gear, spells, and conditions. **Adjust HP** opens the current, maximum, and temporary HP fields directly. Blank combat overrides use the calculated values. The Dungeon Master can also open a player’s sheet and make adjustments.

The **Spells** tab shows remaining slots for each level and Pact Magic. Casting a spell through the game spends the selected slot automatically. Use **Spend** or **Restore** when recording a table ruling manually. A player-completed long rest replenishes slots. The **Abilities** section of **Edit sheet** tracks exhaustion. Each level of exhaustion reduces d20 tests by 2 and Speed by 5 feet. Carrying capacity uses Strength and size, and the sheet displays the total weight of gear, custom items and coins, including character-specific weight overrides. A character carrying more than their capacity has Speed 0 until the load drops below or meets the limit.

### Build and cast a custom spell

1. Open **Spells → Manage custom spells → New custom spell**, or use the **Magic** stage during character creation.
2. Set the level, school, casting time, target, range and Verbal, Somatic or Material components. Choose a spell attack, saving throw, automatic damage, healing or DM adjudication. For an automated effect, pick the dice and any bonus. For a save, choose the ability, leave **Fixed save DC** blank to use your caster’s DC, and set what happens on success.
3. Select an animation or use **Automatic**. Choose **Apply spell** and **Save character sheet**. A new definition starts known and prepared. Change those choices under **Spellbook and preparation**. Reopen **Custom spells** to edit or remove it. The DM can edit the definition through the character’s sheet.
4. In **Spells**, choose **Cast**, pick a regular or Pact Magic slot if applicable, and select a creature on the map or confirm a self cast. A higher slot adds the configured extra dice per slot level. One-action spells can also be held with **Ready** in combat.

The game enforces targeting, cover, action and slot costs, rolls, concentration and supported reaction prompts. Use **DM adjudicates** for effects you resolve at the table. Description and material notes are plain text.

- **Rituals.** Enable **Can cast as a ritual** for a leveled action or bonus-action spell. In free roam, choose **Begin ritual** from the prepared list or **Other known spells**. Casting requires ten minutes of concentration. The DM can choose **Advance ritual time** in **DM Screen → Session** when time passes in the story. Choose **Finish ritual**, then select the targets as usual. The spell casts at its base level without a slot, including when it is unprepared. Losing concentration, entering combat, changing scenes or beginning active travel interrupts the ritual. Materials are consumed only when the cast is completed.
- **Reactions.** Choose **1 Reaction**, then **After taking damage from a creature** or **When you see another creature cast a spell**. Give the spell a trigger range for self-targeting or use the spell's range to target the triggering creature. During combat, the caster or DM can choose the spell from the prompt or pass. A reaction cast uses the caster's reaction and, for a leveled spell, an available slot. The usual reaction resets and one-slot-per-turn rule apply. Casts made from these custom prompts do not open nested reaction prompts. The DM can adjudicate other triggers and interruptions.
- **Materials.** Select **Material** and **Check materials in inventory**. Leave the name empty for a Component Pouch or a suitable class focus. A specific component uses its exact catalog or custom inventory name. A pouch or focus can replace one ordinary component. A component with a price or consumed on casting must be present in the required quantity. Enter a catalog item's value in GP or record a matching custom inventory item for a component the DM has valued. When **Consume on casting** is on, the game removes the items once on the accepted cast or when holding a spell with Ready. A successful Counterspell refunds the interrupted slot under the usual rules. The spent materials remain spent. Existing material notes stay available for DM adjudication.

To choose several creatures individually, set **Maximum targets** on a custom spell to 2–8. On the map, select creatures by clicking their miniatures or using the target list. The list shows range, applicable cover, and warnings for friendly or neutral targets. You can select fewer creatures than the maximum. Confirm to spend the slot or Pact Magic slot once and resolve the spell separately for each target. Existing Counterspell and Shield prompts apply. One-action spells can also be held with **Ready**, then aimed using **Select targets for held spell** once the trigger happens.

For an instantaneous area, set **Target** to **Map area**. Set the radius for a sphere, side length for a ground square or cube, length for a cone, or length and width for a line. A cone, cube or line extends from the caster. For a sphere, click its centre. For a ground square, click its northwest corner. Preview the footprint and visible creatures, then **Confirm cast**. All creatures reached by the area can be affected, including friendly creatures. The game rolls shared damage and resolves saves and cover per creature. The DM can pilot the caster and use **Override affected creatures** to adjudicate an exception. Releasing a readied area spell uses the existing DM-adjudicated Ready flow.


For an ongoing spell, choose an option under **Ongoing effect**:

- **Timed condition** applies a condition on a hit, on a failed save, or after automatic damage or healing. For a save that only applies a condition, set **Dice count** to zero. The duration counts down at the start of the caster’s turns in combat. Leaving the scene ends a tracked creature effect.
- **Persistent area** leaves its footprint on the ground for the configured number of rounds. It can add difficult terrain, require a saving throw against a condition, or do both. Creatures save when the area appears, on their first entry on a turn, and at the start of their turn inside it. A successful save or leaving the area clears the linked condition. The DM can adjudicate additional effects.

Concentration-linked effects end when concentration breaks or is replaced. In free roam the DM can advance each effect by one round or end it from **DM Screen → Session**. **Dispel Magic** can select a visible footprint or **Dispel tracked spells** on a chosen creature. It uses the original casting slot to determine whether an ability check is needed. When a condition also came from another source, its other application remains.
### Build an interactive map

1. Open **Map editor → Maps** and create or select a map. Furnished layouts work on maps at least 12 × 10 tiles. When it is ready, return to the table and use **Scene → Bring party here**.
2. In **Terrain**, choose a tile and brush size, then click or drag on the map. Use WASD to pan, Alt-drag to orbit while a brush is active, and the wheel to zoom. Brush strokes skip squares that would strand a creature, cover the party spawn, or bury a placed object.
3. In **Objects**, browse the library or search for a prop. Click its thumbnail, press **R** or **Rotate** to turn it, then click an open tile to place it. Floors, built objects, and small details have separate layers. For example, put a rug below a table and a candle on top. Props with a large footprint show which tiles they occupy before placement.
4. Use **Select** or the **On this map** list to inspect a placed object. You can move, rotate, copy, rename, hide, or remove it. The settings depend on the object. Add SRD equipment and gold to a chest, write a readable clue on a noticeboard, link a lever to a door, light, or trap, or link stairs and portals to another scene.
5. Set a door or chest to **Locked** and choose its check DC. For a concealed object, enable both **Hidden from players** and **Can be found by searching**. Players can search from **Nearby**. An armed trap can trigger when someone crosses its square. A closed door and substantial scenery affect pathfinding and may block line of sight.
6. In **Terrain**, set **Scene light** to daylight, dusk, or night. Lit campfires, lanterns, candles, torches, and braziers illuminate the area around them. Walls and large props cast shadows. Players can toggle interactive light sources where the scene permits.
7. Enclosed rooms get roofs automatically. Entering a building hides roofs in that player’s view. Leaving restores the campaign roof setting. Solid walls and closed opaque doors still block sight of other players, even with limited vision disabled. Openings can reveal party members and scenery when other sight limits allow it. Party members on the current map stay in the Party list when out of sight. In **Terrain → Roof**, paint **Cover** or **Open** for unusual layouts and courtyards, and use **Auto** to restore detection. The roof button in the DM’s camera controls previews the covered map in the DM’s own view.

A creature uses its first simple object interaction for free on its turn. Additional interactions use its action. Gold and taken items go into that character’s saved inventory. Object positions, door and container states, and remaining loot are saved with the campaign.

Use **Maps → Resize this map** to expand or crop the right and bottom edges of an existing map. Linked floors resize together. Pause a scrolling journey before resizing it. Cropping requires confirmation and checks that creatures, props, spawn, and map links stay inside the new bounds.

Use **Undo** and **Redo** above the editor tabs to replay recent terrain, object, building, and floor edits for the current map. Use <kbd>Ctrl</kbd> or <kbd>Cmd</kbd> + <kbd>Z</kbd> to undo and add <kbd>Shift</kbd> to redo. The editor preserves changes made during play and rejects a replay that would conflict with them. Restarting a journey clears the current window’s edit history.

To remove a map or floor, select it in **Map editor → Maps**, then choose **Delete this map**. Characters with sheets are kept and reassigned to a remaining map. Journal entries stay in the campaign and lose pins on the deleted map. Pause a moving journey or end the encounter on that map before deleting it. Delete linked upper floors and basements before deleting their ground-floor map.

### Set up vision and light

In **Scene → Player vision**, set the default light to **Bright light**, **Dim light**, or **Darkness**. Enable **Limit vision to the character’s sight** to make walls, closed doors, lighting, and character senses control what each player can see. Existing maps start with that limit disabled. Enable **Remember explored terrain** to keep a shaded copy of terrain a character has seen. The remembered view contains terrain and elevation. The game reveals creatures and interactions through live sight.

In **Player vision**, uncheck **Show roofs for all players** and choose **Apply player roofs** to hide roofs across the campaign. Turn it back on to restore the usual room cutaways. The DM has a separate roof button in the map toolbar.

Select a player in **Preview as player** on the map you are viewing to inspect their view with the same sight limits. Choose **Exit player preview** to return to the DM view. For a custom sense range, use the sheet’s **Senses** field and enter a value such as `Darkvision 120 ft`, `Blindsight 10 ft`, or `Truesight 60 ft`.

In **Items**, use **Light** to carry and light a torch or lantern with a tinderbox or nearby flame. From that row you can extinguish it, lower a hood, turn a bullseye lantern 45 degrees, refuel with oil, or set it down where applicable. A flask gives an oil lamp or lantern six hours of burn time. Its remaining time is shown and counts down while lit. Use **Mark oil used** to end the burn after a table time skip. Placed light sources can also be used from the map. The bullseye lantern’s map interaction and editor rotation use the same eight directions. The portable lights use their 2024 bright and dim ranges. Campfires and similar fixtures use scene defaults. The **Scene light** control in Terrain sets the presentation for unrestricted views.

### Build a dungeon with elevation

Start with **Map editor → Maps → Furnished dungeon** or a blank map. In **Terrain**, choose **Room** or **Cavern** and click two opposite corners. Use **Corridor** to connect areas with an L-shaped passage. The preview shows the floor and its side walls. Endpoints stay open, and existing doors, rooms, props and elevation features are protected. The brush lists normal, difficult, and special terrain separately. Paint individual tiles to add openings, rubble, shallow water, ice, grates, pits, and lava. Place doors, pressure plates, and traps from **Objects**. Inspect a trap to set its DC, discovery options, and armed state.

Use **Terrain → Elevation** to paint heights in 5-foot increments. Choose **Connect heights** and click two tiles at different heights on the same row or column. Hover to preview the route. The tool fills unpainted heights between the endpoints and preserves existing height marks. Every rise must suit the chosen stairs, ladder, or slope. Remove connection works on two adjacent tiles. These connectors affect pathfinding and combat movement. Stair treads blend from the approach tile’s color into the landing’s color, and matching stair runs share a continuous edge.

In **Map editor → Objects**, select the source and choose **Create linked trigger** or **Edit linked trigger**. A pressure plate can open a door as a character enters its tile. A lever can reveal a creature. Choose automatic, one-time, or manual reset behavior. A manual trigger has its own reset control in the object editor.

### Place buildings and stack floors

In **Map editor → Buildings**, choose among 11 furnished taverns, inns, shops, houses, and stables. Select a template, rotate it if needed, and choose **Place building**. Hover to preview its footprint and click the top-left tile on clear, level ground. The Wayfarer Inn, Merchant Townhouse, and Coach House Stable also create upper floors and link their stairs.

Use **Floors** to switch between aligned levels, or add a new floor above or below the one you are editing. A new floor begins with a walkable spawn tile surrounded by open air. Paint and furnish the rooms, then choose a stair destination and **Place linked stairs**. Click one tile with walkable ground on both floors. Each player who uses those stairs arrives on the corresponding tile and sees their own floor. Other players can keep exploring elsewhere. From outside, above-ground floors show stacked exterior walls and rooflines that follow their footprints.

To check that a stair pair works, place it away from the spawn on both floors. Have one player climb and return while a second stays on the ground floor. The first player should arrive at the corresponding stairs in each direction when the landing is free. To compare, place a separate **Stairs** object and pick a **Destination** and **Who travels** in its object settings. A manually linked passage without a paired landing uses the destination map’s spawn, or a nearby eligible tile if the spawn is occupied.

### Save map templates and enemy groups

Open **Map editor → Templates → Save an area**. Pick two opposite corners of a rectangle and save it by name. You can place a copy on another map and rotate it before clicking the top-left tile. Templates include the captured terrain, heights, and fully enclosed props. Links between copied objects are preserved.

Open **Groups → Build a group** at the table. Name a group, pick a creature from the bestiary, and add a quantity. For example, add five Bandits and save **Five Bandits**. You can mix creatures, adjust their formation, and mark individual members as hidden. Select **Place** beside the saved group and click a tile to add its members as separate creatures.

### Run a scrolling journey

Open **Map editor → Routes** and create a route from a forest road, mountain pass, desert track, underground passage, or a static map. For a custom blueprint, lay out a north–south route with a walkable path near the spawn, then select it as the source. During the journey, the board, grid, and party stay in place while terrain and roadside scenery flow through the grid.

Characters walk in place by default while the route is moving. Players can toggle **Walk during travel** in the action bar when riding in a wagon or on a mount. The DM can set the same option for each character in **Travel**. Everyone sees the character’s current setting, and it is saved with their sheet.

Use **Scene → Bring party here**, let players choose their formation, then choose **Travel → Start or resume travel**. Characters stay on their chosen tiles while the scenery moves. Change **Pace** in **Travel** while moving or paused. When you pause, any character whose tile became obstructed moves to an open square nearby.

While paused, edit the route in **Map editor**, drop in an enemy group, or start an encounter. Terrain and placed scenery edits repeat when you resume. NPCs and dropped equipment stay on a separate saved stop. End combat before resuming.

### Split the party

Choose a destination under **Scene → Scene to view**. Open **Split the party** and check the characters to send. Players follow their own characters and play in their own scenes. The DM can select a map from **Scene** or click a player in the grouped party list to switch views. Each map has its own exploration and initiative. Use **Bring party here** to regroup and set the arrival map for new characters.

To let players split themselves, select a linked stairway or portal in **Objects**, set its **Destination**, then choose **Who travels → Only the character who uses it**. Existing group passages bring the characters on the same map. Pause journeys and finish any encounter involving the characters before transferring them.

### Eat at the table

Select a placed **Food platter** within reach, then choose **Eat** or press **E**. You can also choose **Eat** on **Rations** under **Items**. Characters can eat while seated, and the DM can use the same controls while piloting a creature. Nearby characters with visibility see the animation. The platter becomes empty or one ration is used. Eating adds no hunger, nutrition, or recovery mechanic.

### Drink tavern ale

Use **Drink ale** on a placed tankard or a mug in your inventory. Anyone who can see your character will see them raise and sip from a tankard. For one real-time minute, the drinker’s camera rocks and drifts in and out of focus, and their movement staggers. During the first 30 seconds, text across the drinker’s interface blurs and shows scrambled letters. Reduced-motion mode uses a steady map tint, a static text effect, and a still drinking pose.

### Play an emote

The **Emotes** wheel offers Wave, Bow, Dance, Kneel, Laugh, Point, Cheer, and Salute. Dance and Kneel require the character to stand on the ground. The DM can use the wheel while piloting a creature. Moving ends an active gesture, and reduced-motion mode holds a still pose.

### Request a roll

As DM, open **Roll requests** below the dice panel, expand **Request a roll**, select one or more active player characters, and choose a skill check, ability check, saving throw, or custom dice expression. Set normal/advantage/disadvantage for d20 checks, and optionally enter a DC. Custom dice use normal rolls. A private DC (the default) and its success/failure result are visible only to the DM. Send the request; each selected player sees **Roll now** in their own Roll requests panel. The server uses the saved request and current character sheet to resolve it. Results appear in the DM and rolling player's roll request history and dice log; other players do not receive them. On the DM view, pending requests stay visible and completed/cancelled requests are grouped under the collapsible **Roll request history** section (closed by default). The DM can cancel any pending request. Pending requests and recent results survive a reload or reconnect; requests are tied to the selected character/account. If that character is out of play, the DM can cancel or wait until they return. This does not spend actions or advance combat.

### Secret dice rolls

The DM can enable **Secret rolls → DM-only dice and sheet checks** to roll from the dice panel or a character sheet without sending the roll to players. It stays off by default and resets when leaving the session or entering player preview. Expand **Secret roll history** and choose **Reveal to all players** to publish the original result, dice faces, label and any DC/outcome to everyone across scenes, without rerolling. Each roll can be revealed once. History follows the existing bounded chronicle (150 entries); older entries may expire. Existing saved private rolls are not automatically made revealable.

For a requested roll, choose **Result visibility → DM only (blind roll)** to let a player initiate the roll but hide its faces, total, modifier, outcome and dice presentation from all players until the DM chooses **Reveal to rolling player**. The reveal is limited to the original account and still respects the private DC setting. A public DC can be seen before rolling, but the outcome stays hidden until sharing. The default remains DM and rolling player only. Pending requests, blind results and reveal state survive save/reload; completed requests follow the existing 100-request history limit.

Players can also select **Private rolls (you and the DM)** in the Dice panel. This applies to voluntary quick dice, ability/skill checks and saving throws from the character sheet. Only the rolling account and full DM view receive the result, including the dice animation; the chronicle labels these rolls Private. Turn the switch off to resume normal public rolls. It defaults to public and resets when leaving the table. This setting does not change combat, death saves, or DM-requested roll visibility. Private player rolls cannot be published by the DM's secret-roll reveal action.

### Group checks

Select two or more characters in **Request a roll** to track their individual rolls as one batch. Pending groups stay in the main panel, including individual results already received, and move into the collapsible request history when everyone has rolled or the DM has cancelled the remaining requests.

For an ability or skill check with a DC, enable **Calculate group ability check** to use the half-or-more threshold (round up for odd-sized groups). The server waits until every member has rolled. Cancelling a member's roll prevents an automatic outcome; the DM can decide it manually. Saving throws and custom dice may also be requested as batches, but do not automatically use the group ability check rule. Group outcomes are advisory and do not change game state.

The DM can set success or failure, restore the automatic result, or share the collective outcome with the original participants. Results are private by default; sharing does not expose individual dice, other players' requests or private DCs. A blind result remains blind even if the group outcome is shared. If the DM revises an outcome, the new result is not shared until explicitly confirmed again. Active batches are kept intact; completed groups expire together under the existing bounded request history. Existing ungrouped requests remain unchanged.


### Creature spellcasting

As DM, open **Spellcasting** when creating a creature or editing its sheet. Choose catalog spells by level, set a casting ability and regular slot maximums, and enter optional attack or save DC overrides from the creature’s stat block. Blank overrides use its ability modifier and proficiency. New creatures start with full slots. Editing unrelated stats preserves spent slots, and you can adjust remaining slots from **Spells**.

Pilot the creature and open **Spells** below the map. Select a spell and use the normal map targeting controls. Available slots, cover, turns, actions and bonus actions use the existing casting rules. In combat use the reaction prompt for spells such as Shield and Counterspell. The existing slot picker also applies to creature casts. Individual at-will leveled spells and separate per-day uses can be adjudicated manually.

### Short rests

On your own **Sheet**, find **Short Rest** and **Long Rest** beneath **Adjust HP** and **Customize miniature**. After resting in the story, confirm **Short Rest**. Select an available Hit Die to roll that die, resolve any offered Inspiration decision, then **Finish short rest**. You can finish without spending dice. The rest controls stay available with your other pending prompts when you leave the main Sheet tab. Rest completion and cancellation appear in the Chronicle. The server applies the Constitution modifier, heals at least 1 HP up to maximum HP, and deducts the selected die from the correct multiclass pool. Cancelling keeps dice already spent and healing already received. Combat interrupts a pending short rest, and rests are unavailable during combat, moving travel, or at 0 HP. Pending short rests survive reload. **Long Rest** completes recovery after a separate confirmation.

Finishing restores Pact Magic slots but not ordinary spell slots. In the character workbench's Traits and Class Features → Resource counters section, choose Manual (default), Recover one per short rest, or Refill on short rest for each named resource. Configured resources refill on long rests. This supports features with differing recharge rules without guessing from their names. Class-specific actions, conditional recharge rules, Arcane Recovery choices and other class-feature automation remain manual until the relevant class abilities ticket. Long rests reset all spent Hit Dice. Older saves with only a total spent count are migrated in class order without refunding dice; the existing aggregate spent counter remains editable and reconciles the typed pools.

### Heroic Inspiration

Use the **Heroic inspiration** star beside the character name on the main Sheet to record the table’s decision. A filled star means the character has Inspiration.

The DM can open **Heroic Inspiration → Award Inspiration** to grant a character one use. Characters cannot hold more than one use. A new award for a character already holding Inspiration may be redirected to another active player character who lacks it, or declined. Human characters gain Inspiration on a long rest; an excess award uses the same redirection rules.

After a voluntary dice roll or character sheet check/save, a player with Inspiration can select one die in the Heroic Inspiration panel and confirm the reroll, or keep the original result. The replacement is compulsory, including when lower. Advantage and disadvantage retain their usual selection rule after replacing exactly one die. The chronicle records the corrected total, and a private roll stays private. The opportunity expires when the character takes another action (except chat or resolving an excess award), starts combat, switches characters or takes a long rest. Use the corrected result before the DM adjudicates the check. The original result is informational, not an automated gameplay effect.

Requested rolls now offer a pre-finalisation review when the player has Inspiration. **Roll now** opens the review; **Roll without review** commits the first result immediately. Keep the original or spend Inspiration to replace one die. Group checks remain pending until all reviews are finalised. For blind requests, die sizes and positions are shown without faces, totals or outcomes, so spending is an intentionally blind choice. The DM can keep the original on behalf of an absent player or cancel a request. A private DC stays private. Short-rest Hit Dice also offer a review when Inspiration is available: the die is reserved immediately, but healing applies only after the decision. Cancelling or interrupting the rest discards the pending result without returning the reserved Hit Die. Other players can continue while the reviewing player decides; the reviewing player must keep or reroll before further gameplay actions (chat and extra-award redirection remain available). Reviews survive reload/reconnect. The DM cannot spend a player's Inspiration.

**Automated gameplay dice.** In the Heroic Inspiration panel, turn **Automated dice review** on for your character. It is off by default for existing and new characters, and the preference persists in the campaign. When you have Inspiration, your attack checks, weapon/spell damage, spell saves, concentration and mastery saves, initiative, death saves, potion/fountain healing, searches, lock/disarm checks and movement-triggered saves offer a review before gameplay effects are applied. Keep the roll or select one eligible die to replace. Trap damage rolled by the environment is not your roll. NPC dice are never eligible for player Inspiration. If another individual requested or short-rest review is already pending, resolve that review before expecting a new automatic review. Spells and features still marked manual remain DM-adjudicated.

Gameplay actions involving a review are staged on an isolated campaign draft. Only the final uninterrupted result is committed. Recorded rolls (including non-player dice) are reused during reconstruction; damage, movement, resources, trigger effects and reactions are never applied twice to the live campaign. A multi-roll action may ask several players in sequence; keeping a die retains Inspiration for subsequent rolls. Existing Shield and opportunity reaction prompts still operate at their original resolution boundary. Once a final action commits, Inspiration expenditures are recorded privately to the rolling account and the DM.

**Important:** consequential gameplay reviews temporarily pause gameplay actions across the whole campaign, including other maps, to prevent concurrent changes to the action's context. Chat, reconnecting, extra-award redirection and DM vision preview remain available. The reviewing player sees only their own eligible dice; other players see a generic waiting message. The DM can keep an absent player's original roll or cancel the uncommitted action; cancellation discards any staged damage/healing, expenditure and movement, including staged Inspiration use. If gameplay context has changed (for example, a light expires), the server refuses to resolve stale dice; the DM can cancel and retry. Network revision changes caused by a pending decision or reconnect do not invalidate a previously confirmed area spell. Pending actions and decisions persist in the campaign save. No clock or automatic story time progression is introduced.

### Encounter difficulty calculator

The DM's left rail contains **Encounter difficulty calculator**. Choose one or more active characters in the viewed scene, import the scene party, or add level/quantity groups manually. Select individual living scene enemies (including hidden enemies in the DM view), import all living scene enemies, search the creature catalog, or add custom enemy groups. Imported characters and enemies are planning snapshots; editing their level, count or XP here does not change the character sheet or creature. Placed enemies use their current XP reward, including custom stat-block overrides and intentional zero XP. Catalog groups use their catalog XP; unknown XP requires manual entry.

The calculator sums the 2024 SRD 5.2.1 low, moderate and high budgets for each selected character level, then compares total creature XP (quantity × XP each) with the budget ceilings. Mixed-level parties sum individual budgets, rather than rounding an average level. It displays raw and adjusted XP, an estimated budget band, and remaining/excess XP relative to the selected target. A signed manual XP adjustment or per-creature XP edit is for planning only; there is no 2014 monster-count multiplier. Warnings flag unusually numerous enemies, a creature CR above the lowest party level, zero XP and unknown CR. Consider actual resources, terrain and special abilities before deciding difficulty.

The calculator is advisory and local to the DM's current browser session. Its draft is not a campaign save; it clears on sign-out, reload, or entry into player preview. Changing scenes updates the available import choices without replacing the draft. There is no random generation, spawning, encounter start, XP award or player-facing data. Use the existing DM controls to implement your chosen encounter.

### DM screen

Use **DM screen** in the top toolbar to open the operational workspace. Drag its header, resize it on desktop, or use **Pop out** to move the same live controls to a second browser window; **Dock** returns them to the main table. Tabs include roll requests, the encounter calculator, Apply damage, legendary actions, campaign management (checkpoints, undo, import/export), private notes and pause/resume. Confirmations and notices may appear in the main game window. Closing the parent session or switching to player preview closes the workspace.

The Chronicle starts open. **Campaign settings** opens from the header. **Characters & Creatures** opens the scene roster; select a creature and use Back to return. DM notes are collapsed by default. The NPC generator is in the creature roster; legendary configuration is in creature details. Duplicate scene belongs in map management; locks, discoveries and puzzles appear in object editing. Route preparation is in Map editor and live journey controls are in Scene.

Players can start and finish their own rests in Sheet, manage Heroic Inspiration there, and access class abilities, Ready, grapple/shove/escape under Actions. The left rail shows party, initiative and quick dice controls, including roll visibility and advantage/disadvantage. Eligible characters seated at the same table can use Offer a contest; both participants consent and play their turns. The DM can accept an NPC challenge without piloting it. Ordinary settings save when you change a selection or leave an edited field. If a save fails, the form shows an error and offers a retry. Creation, destructive operations and linked trigger/durability configurations still require confirmation or a separate save.

### Class abilities

The **Class abilities** panel displays level-based resource counters for automated class features. Fighter Second Wind uses a bonus action in combat, heals 1d10 plus Fighter (not total character) level up to maximum HP, and recovers one use per short rest or all on a long rest. Uses scale at Fighter levels 1, 4 and 10. Action Surge unlocks at Fighter level 2, recovers all uses on either rest, and increases to two uses at Fighter level 17. In combat, finish the normal action (including any remaining Extra Attack strikes), then activate Action Surge for one extra non-Magic action, once per turn. Outside combat the DM adjudicates Action Surge manually. Opted-in Heroic Inspiration reviews can pause Second Wind healing before commitment. DM can adjust remaining uses directly. Missing counters in older saves start full; maximums derive from class levels, not total level. Do not duplicate these counters in manual sheet resources.

**Barbarian Rage:** spend a use and bonus action (in combat). Uses at Barbarian levels 1/3/6/12/17 are 2/3/4/5/6; recover one on a short rest, all on a long rest. Gain Strength check/save advantage, resistance to bludgeoning/piercing/slashing and +2/+3/+4 damage on Strength-based weapon/unarmed hits at levels 1/9/16. No Heavy armor, concentration or spells. End voluntarily or extend with a bonus action or attacking an enemy. Duration is tracked by completed personal combat turns; normally ends after the next turn unless extended, maximum 100 turns. Persistent Rage from 15 needs no extension and permits one recovery of all Rage uses on the first combat turn after rolling initiative, per long rest. Free-roam duration and extensions caused by non-automated enemy saves are DM-adjudicated; end manually. Rests end Rage. Level 15+ Rage can survive incapacitation except unconsciousness. 

**Rogue Sneak Attack:** opt in per character using Class abilities. On the first qualifying hit in each combat turn (including reactions on another creature's turn), add ceil(Rogue level/2)d6 damage, doubled dice on a critical hit. A Finesse or Ranged weapon and advantage or a non-incapacitated enemy of the target within 5 ft are required, without disadvantage. Hidden adjacent creatures do not trigger automatic eligibility; DM adjudicates them. Toggle off to reserve the feature for another hit; free-roam and Cunning Strike remain manual. 

**Bardic Inspiration:** give another visible player character within 60 ft who can see or hear the Bard a die using a bonus action. Uses equal Charisma modifier (minimum one), die d6/d8/d10/d12 at Bard levels 1/5/10/15; no stacking. A failed automated D20 Test offers a separate persisted decision before final resolution, regardless of the Heroic Inspiration preference; after Heroic reroll where applicable. DM may keep or cancel but cannot spend another player's die. Public-DC requested rolls (including groups) defer finalisation; blind/private DCs and unknown DCs remain manual to avoid revealing failure. For manual tests the recipient explicitly confirms DM-adjudicated failure to roll the die and the DM applies the result; never replay an already committed automated effect. Unused die expires after 600 completed personal turns, at an hour of story time (DM expire control), or a rest; no global clock. Font of Inspiration (Bard 5) refills on short rests and can expend a regular spell slot to regain one use. Superior Inspiration (Bard 18) restores up to two uses on initiative. NPC recipients, Pact Magic slot conversion and exceptional sensory rulings remain manual.

**Other class feature coverage:** existing character sheet creation/progression handles class proficiency, spell slots/Pact Magic, equipment and existing attacks per action, weapon mastery and selected features. This implementation automates the five named A02 features and the above related recovery features. Barbarian Reckless Attack/Brutal Strike/Relentless Rage/Primal Knowledge, Fighter Tactical Mind/Tactical Shift/Indomitable, Rogue Cunning Action/Cunning Strike/Uncanny Dodge/Evasion/Reliable Talent, Bard Expertise/Jack of All Trades/Countercharm/Magical Secrets beyond existing sheet support, Cleric Channel Divinity/Divine Intervention, Druid Wild Shape/Wild Companion, Monk Focus/Flurry/Deflect Attacks, Paladin Lay on Hands/Channel Divinity, Ranger Hunter's Mark feature uses, Sorcerer Metamagic/Font of Magic, Warlock invocations and Wizard Arcane Recovery remain manual where not already supported by the existing engine. Subclass, feat and conditional feature effects not explicitly automated remain manual. Use existing sheet counters and DM controls without duplicating automated resources. See DM screen for guidance.

### Grappling and shoving

Open the character sheet's **Actions** tab, expand **Unarmed manoeuvres**, select a creature, and choose **Grapple**, **Shove 5 ft**, or **Knock prone**. The DM can select or pilot a creature to use the same controls. Attack normally with no weapon in hand to make an unarmed strike.

Grapple and shove replace one Attack-action strike, including Extra Attack. The target chooses a Strength or Dexterity saving throw against 8 + attacker Strength modifier + proficiency. The game waits for a player defender's private choice and any Heroic or Bardic Inspiration decisions. The DM can choose for an absent player or cancel the pending action. NPC defenders use their better save bonus.

Reach uses creature footprints and elevation. The target can be at most one size larger and must be susceptible to the condition. Grapple requires a free hand and allows one tracked target. If a weapon and shield are both equipped, unequip one before grappling. The DM adjudicates linked grapples and special anatomy. A tracked target has Speed 0 and disadvantage when attacking creatures other than the grappler. Escaping uses an action and Athletics or Acrobatics against the original DC. The grappler can release without spending an action, and the DM can clear the tracked grapple while preserving manual conditions.

Both figures act out committed grapples, escapes and shoves. A successful shove moves the defender on contact, and a blocked shove leaves the defender braced on the same tile. A knockdown settles into a lasting prone pose that lifts when the creature stands. Active holds and prone poses return on reconnect. Onlookers who can see the pair can see an escape succeed or fail. The escape dice remain private. Non-humanoid miniatures use their own body shape and gestures where possible. Enable your browser or operating system's reduced-motion setting for settled poses and outcome labels with fewer moving effects.

Moving on the ground while holding a creature drags it by the same tile offset, validating both footprints and terrain before moving. Each 5 ft step costs an additional 5 ft unless the target is Tiny or two or more size categories smaller. Forced movement does not provoke opportunity attacks for the dragged or shoved target. A blocked shove does not move the target; a blocked drag stops before overlap. Shove/prone/escape, release, removal, size/equipment changes, separation beyond reach or incapacitation can end a tracked grapple as appropriate. Aerial manoeuvres, carrying across changes in elevation, multi-grapples, grappling unconscious creatures at 0 HP, and exceptional weapon/monster features are DM-adjudicated; automatic altitude changes while holding a creature are blocked until release. Opportunity-attack grapple/shove variants and Monk alternative grapple DCs remain manual. The DM can adjust positions and conditions with existing controls. No new automatic time progression. 

### Independent DM preparation and session tools

Expand **DM preparation** in the left rail or use the DM screen shortcuts. The NPC generator makes editable original fictional names, occupations, appearances, personality and motivation suggestions with body/accent colours. Nothing is saved or placed automatically. Save a private journal note, or confirm placement of a Commoner at chosen open grid coordinates; notes and colours are included in the placement. These are suggestions, not NPC AI. The generated descriptive appearance is a note, not a procedural clothing editor.

**Map editor → Maps → Duplicate This Map** clones the viewed static floor group with fresh map/object IDs, remapped internal door/trigger/stair links and stopped/remapped emitters. External destinations are cleared rather than linked to the original. Actors, encounter state, journal, exploration and undo history are not copied. Active audio and fuel clocks do not duplicate. The original and current party scene stay unchanged; scrolling travel routes must be created separately. This copies the current object state and contents, so review loot/locks before using the copy.

**Pause game** is a persisted campaign-wide DM control. All player action submissions except chat, including movement/spell previews, are blocked at the server while paused. Players may reconnect; pending decisions can be resolved by the DM where the existing rules permit, and the DM can resume even during a pending decision. Existing DM controls still obey their own permissions/reaction rules. This is not a global time freeze: existing wall-clock effects, audio and scrolling travel continue unless independently stopped. The table shows a pause banner.

Players see current/upcoming visible initiative order in **Turn notifications**, with optional visual messages (local browser preference). No audio notification is added; hidden initiative positions are not exposed. Repeated views and initial reconnects do not repeat the notification.

Session recap builds an editable deterministic draft from selected retained unrestricted Chronicle events and shared journal entries. Private rolls, DM-only and audience-limited events, and area-result events are excluded. It is intentionally not a full archival transcript. Select entries, build/edit the draft, save privately in the journal and review before explicitly sharing via the existing journal controls. No external AI or automatic publication.

### Beta functional foundations (partial tickets)

These controls are limited to the implemented gameplay foundations; expanded controls and visual work remain in BACKLOG.md.

- **Group relocation** is under **Characters & Creatures**. Select 2–50 living, grounded creatures other than player characters. The first creature you check becomes the formation anchor. Choose **Pick destination on map** and click the anchor’s destination, or enter the horizontal and vertical tile offsets and choose **Preview offsets**. The board shows the group's starting footprints and each destination. The results list names blocked creatures. Confirm to relocate the whole formation, or choose **Move only creatures that fit** and review who would stay in place before confirming. A creature that stays behind can also block other destinations. This DM tool checks final footprints and works on static maps outside combat. Press **Esc** to cancel placement.
- **Companions:** select a non-player creature in Characters & Creatures and save a Companion owner on the same scene. The assigned player opens their own sheet → Party and companions and chooses an assigned visible creature and visible map coordinates (one-based). Movement uses ordinary free-roam pathing; combat actions, expiry/dismissal and board control are pending. The DM can clear the assignment.
- **Party approach:** under **Follow Companions** below **Dice**, choose another visible party member and Move near party member. This is an explicit one-off path to a free square within 5 ft, not continuous automatic following.
- **Trigger editor.** Under **Map editor → Objects**, open an object’s linked trigger. Add and reorder effects with the arrow buttons. Choose targets by name or use **Pick on map**. Set the event, optional condition, delay per effect, and reset. **Test draft** uses the current scene and the normal trigger rules on a disposable copy and reports which effects would be accepted or blocked, including delayed effects. Save applies the configuration to the object. Advance live delays from **Puzzle logic**.
- **Destructible objects.** In **Map editor → Objects**, select eligible scenery, a door, or a container. In **Destructibility**, enable attacks and set HP, AC, optional damage defenses, and an optional Strength check DC. Choose **Save object rules**. Players select the object and use **Attack object** with their current weapon or **Break with Strength** when available. At 0 HP, rubble stops blocking movement and sight. Container loot can be taken from the rubble, and a **When the object is destroyed** linked trigger can react to the break. Existing links retain the same target ID, and ordinary operating effects wait until the object is repaired. Restore HP in the same editor, after clearing the footprint if the repaired object would block it.
- **Push and drag.** Enable **Push and drag** on a furniture or storage object and set its weight if needed. To let players move an unconscious or dead creature, select it in **Characters & Creatures → Drag when downed** and save its body settings. A nearby character can select the object or body, then choose a highlighted map destination or a direction. Push shifts the object away. Drag pulls it toward you while you step back. Supported items move with furniture. Weight includes contents and equipment, and the actor’s Strength and size determine the load they can move. In encounters, the move costs an action and at least 5 ft of movement. Heavy loads and difficult terrain can cost more. A drag can pause for an opportunity attack. These moves require level ground on a static scene.
- **Environmental attacks.** In **Map editor → Objects**, place a **Hanging chandelier** or select eligible scenery. Open **Environmental attack**, enable it, and save the impact radius, damage dice, damage type, and optional saving throw. **Preview impact** highlights the affected squares and lists creatures and cover. **Release attack** applies the result once. Impact stays on the source’s ground level and walls and total cover can stop it. To let players set it off, add a linked trigger to a separate lever or pressure plate and choose **Release environmental attack** as the effect targeting the scenery. **Scene tools → Environmental attacks** provides live preview and rearm controls. Rearm the scenery before you reuse it, and reset the linked trigger as well if you chose a manual reset.

- **Explosive barrels.** Enable durability on a barrel, then choose **Environmental attack → Explosive barrel**. Set the blast area, damage, and any saving throw. Release it from the DM preview, from a linked trigger, or by reducing the barrel to zero HP if you enable **Also when broken**. The spent barrel leaves rubble and keeps its loot. Restore its HP and choose **Rearm attack** before reusing it.
- **Rope routes.** Place two **Rope anchors** and link them under **Rope route**. Use adjacent anchors at different heights for climbing or descending, or a straight same-level span for crossing. Both use a 30 ft maximum span or rise. Players stand on the anchor tile and choose **Traverse rope**. The DM can set an Athletics DC or waive the roll while piloting. A failed check leaves the character at the starting anchor. In combat, each foot of rope travel costs two feet of movement, with extra cost for difficult landings, and leaving an enemy’s reach can provoke a reaction. Ropes accommodate creatures up to Medium.
- **Rotating mechanisms.** Enable **Rotating mechanism** on a rotary dial, statue, or pillar and set the number of positions, the starting position, and the activation position. Players turn an enabled object left or right from its interaction panel. Use the linked trigger event **When the dial reaches its activation position**, or add the dial to a switch sequence alongside levers. The current position is visible, while the activation position stays private to the DM. **Reset dial** returns the object to its starting position.


### Tavern activities

Sit at a table with another visible character outside combat, then choose **Offer a contest** below the board. Select a partner and an activity. The invitation shows the rules before the other participant accepts or declines. The DM can offer a contest while piloting a seated creature and answer offers addressed to NPCs. Use **Invite to rematch** to send a new invitation. Participants or the DM can cancel open activities. Standing up, separating, entering combat, travelling, incapacitation, and loss of visibility can also end an activity.

- **Dice match** runs for three rounds. Each participant rolls 2d6 and both totals appear after both play. The dice settle on a shared tray before the miniatures react.
- **Card match** deals three private cards per participant from a shuffled deck. Choose a card each round, then watch both cards turn over together and compare ranks. Player hands stay private. The DM can see the hands of NPCs they control.
- **Arm wrestling** between players resolves one opposed d20 Strength check on acceptance. The miniatures turn toward each other, grip, strain, and release.
- **Drinking contest** requires ale or a nearby available tankard for both participants. Between players, acceptance rolls one opposed d20 Constitution check. The miniatures raise tankards, drink, and react. **Drink ale** is the separate action for normal ale consumption and drunkenness.

The server adds each player's relevant ability modifier to the die and shows both rolls and totals. Higher total wins and tied totals draw. When an NPC participates, each participant presses their roll button and the DM rolls for their creature. Tavern contests have no wagers, rewards, or character resource costs. Reduced motion uses steady poses and props. Reconnecting restores the activity for continued play. Old pending player-versus-player Strength or Constitution contests require a fresh invitation.

### Checkpoints and combat undo

DM preparation → Checkpoints / undo: up to four named 4 MiB snapshots, explicit restore confirmation and a safety snapshot. Browser authentication and revision are not restored; changed account roster, missing referenced music assets, active travel, pending reviews or reactions block restoration. Assets are referenced, not embedded; wall-clock timers are not rewound. Immediate combat undo supports the most recent directly committed eligible combat action, restoring pre-action gameplay state. Subsequent changes invalidate it; no multi-action stack or undo across pending reaction/review transactions. Keep external host backups.

### Condition durations, hazards and level advancement

DM preparation → Condition durations: track manual, completed source/target turns, round boundaries or target long-rest expiry; optional current concentration linkage. Prior manual conditions are preserved. Edit remaining duration or remove individual effects. Grapples use their own tracker. Environmental damage: select reusable or custom damage dice, type, optional saving throw and half/no damage on success; confirm each application. Normal damage defenses and concentration handling apply. Falling/lava examples and manual drowning/suffocation ruling are DM-adjudicated; no automatic terrain/survival damage.

Level up on the character sheet opens guided one-level advancement outside combat/travel/pending rests. Choose exactly one additional class level, fixed or DM-approved rolled HP, subclasses, spells, feats and resource choices; review and confirm. Existing custom values remain unless edited; concurrent changes invalidate the draft. Milestone eligibility and multiclass prerequisites are DM-adjudicated. Existing automatic XP awards remain unchanged.

### Locks, discoveries and puzzles

DM preparation → Keys and combinations configures unique keys or server-only case-sensitive combinations. Grant keys explicitly; they are not consumed. Copying locks renews key identity. Traditional lock checks are optional. Hidden discoveries conceals loot props (contents via existing editor) or configures stone/secret doors as illusory walls. Nearby Perception search reveals compartments or opens the wall, using existing door geometry.

Object editor linked triggers accept use, enter, leave, correct placement and solved sequence, optional local boolean conditions, up to eight ordered effects and 0–20 DM-step delays. Advance persisted delayed effects explicitly from Puzzle logic; no clock or recursive scripts. Conditions checked at activation. Pending source cannot duplicate; changed/deleted configuration invalidates queued work. Queue capped at 100. Configure item placement with required catalog item and consume/retain choice; wrong items are not consumed, equipped items must be unequipped first. In the trigger editor, switch sequences use two to eight distinct levers and optional immediate wrong-switch effects. **Test draft** tries the remaining correct switches. **Test wrong switch** checks the failure branch. Both tests isolate the selected mechanism, so other triggers linked to those levers stay outside the simulation. Use **Reset live puzzle** to clear saved progress. Solutions and queued effects remain private to the DM.

Magical mirrors use an original framed model, existing private handouts and linked triggers to reveal portals or operate mechanisms. Normal travel permissions apply. Configure disguised creatures on empty loot props using catalog creature IDs; replacement on use, linked reveal-mimic or DM instruction requires clear footprint. No automatic attack, encounter start or loot. DM manages those separately.

### Ping a location

As DM, choose **Ping map** below the board and click a tile to send an immediate ping to players on that scene and floor who can see the tile. Recipients get a marker and a coordinate callout for about six seconds. For specific recipients or a tile hidden by fog, choose **Enter coordinates** while Ping map is active. Select the recipients and check **Share the tile even if it is unseen** to deliberately share a location through fog. Unseen terrain, creatures, and objects stay concealed.

Pings are available in free roam and encounters, including while the game is paused. Pause a scrolling journey before placing a ping. A ping does not move anyone’s camera or spend any turn resources.

### Check cover

Open **Cover preview** below the map and choose a target. The preview checks the held attack, a selected attack spell, or a selected spell that targets a creature and calls for a Dexterity save. Area spell previews show cover next to each visible target. The server checks the full scene when resolving an action.

Half cover adds +2 and three-quarters cover adds +5 to AC or to a qualifying Dexterity save. Total cover blocks direct attacks and targeted Dexterity-save spells before they spend an action or a spell slot. Area effects measure cover from the effect's origin. Creatures behind total cover from that point stay outside the effect. Sacred Flame ignores half and three-quarters cover, while Hellish Rebuke uses cover from the reacting caster. Apply cover manually when the DM calls for a freeform saving throw.

In **Characters & Creatures**, set **Cover override** to apply a cover level to incoming attacks and qualifying spell effects from any direction, or choose **Automatic** to use scene geometry. **Override affected creatures** still lets the DM choose the recipients of an individual area spell.

### Hide and Search

Choose **Hide** below the map. You need heavy obscurement or three-quarters or total cover, and you must be outside enemies’ sight. The server rolls Dexterity (Stealth) against DC 15. On success the roll total becomes your Search DC, shown privately below the map. In an encounter, attempting Hide spends your action, even on a failed check. A successful Hide grants the Invisible condition’s attack and initiative benefits while the creature stays concealed.

Each observer uses their own sight and Passive Perception. Darkvision and dim light affect detection, and opening a door or lighting a torch can make a difference. **Search** rolls Wisdom (Perception) for creatures and discoveries within 10 feet and spends one action in an encounter. In a mixed-light search, the first die is used for clear sight and the lower die for low light. A friendly observer can notice a hiding creature for themselves. A hostile observer who finds it ends its Hide for everyone. Stealth still applies when the DM shows the whole board.

An attack roll or a spell with a Verbal component ends Hide. Choose **Reveal yourself** for deliberate noise or if the DM adjudicates another way you were found. The DM can use **Characters & Creatures → End hiding** or **Allow Hide attempt** to waive the usual position requirement, such as when preparing an ambush before enemies are placed. **Hidden from players** remains available for staging creatures before a reveal.

### Resolve combat reactions

An eligible character with Shield prepared and a spell slot gets a **Cast Shield** or **Pass** prompt when an attack hits them or they are targeted by Magic Missile. One melee opportunity attack is offered when a hostile creature leaves a character’s reach. Taking the Disengage action lets a creature leave without triggering that attack.

The prompt stays below the map until the eligible player chooses or the DM resolves it. The attack or step waits, including if the player reloads the page. The DM can pass for an absent player, and groups on other maps can keep playing. A character regains their reaction at the start of their next turn.

### Keep a campaign journal

Open **Journal** in the header to add notes, clues, handouts, locations, NPCs, or quests. A DM entry starts as a private draft. Select **Reveal to party** when the players discover it. Players can write shared entries or choose **Only you** for a private note. Only the author’s account can open that note, even in a different browser or while playing another character. Choose **Publish to party** to make it shared. Private player notes stay in the local campaign save and are omitted from DM portable exports. Players can pin their current tile. **Show on map** centers a pin on a scene the player is currently exploring.

Written objects you read are saved privately in your journal. Choose **Share with party** in the reading window or journal to publish a copy to the other players. The DM can edit shared journal entries, including player notes and published readings. The original author is retained. Editing a published reading updates its journal copy. The journal is saved with the campaign.

### Set the weather

Choose **Scene → Weather** and select **Clear**, **Rain**, **Thunderstorm**, **Snow**, or **Fog** and an intensity. **Apply weather** updates the selected map for everyone there, including during travel. Thunderstorms briefly light up the map. Your browser's reduced-motion preference disables the flashes.

### Mix scene ambience and music

As DM, click **Sound** in the header. Pick sounds from **Ambience**, such as tavern chatter, dungeon echoes, a hearth, woodland birds, or a river. Each **Play** adds a looping layer to the scene you are viewing. Use **Level** and **Stop** to adjust one layer while the others keep playing. Split parties hear the mix for their own scene.

In **Music**, choose a file and click **Upload music**. The library accepts MP3, Ogg, Opus, WAV, M4A, and FLAC files up to 64 MiB. Click **Play** beside an uploaded track to add it to the scene alongside ambience or other music. MP3 works across current desktop and mobile browsers.

To position a playing layer, expand **Scene-wide** under that layer in the scene mix, enter its column and row (both start at 1), and click **Set position**. Players hear it from their character's position, with stereo panning relative to the camera and volume dropping to silence at 60 feet. The DM hears it from the character they're piloting or from the center of the overhead view. With line of sight enabled, players receive positioned layers only while they can see the source tile. Use **Play scene-wide** to restore the original mix without restarting the track.

Use a **Bell** from a character's inventory to ring it at that character's position. It follows the listener's Ambience level and the scene's visibility settings.

Walls, closed doors, and solid floors in the sound's path make positional audio quieter and less bright. Door changes fade in smoothly while the track keeps playing. Each map and each separately played floor has its own mix. Scene-wide layers and weather play without muffling. Player vision still controls which sources a player can hear.

Rain plays rainfall automatically. Thunderstorms add occasional thunder cracks, and snow brings in wind. Weather intensity changes their level. The DM can switch **Weather audio** off for an individual scene.

Players click **Enable sound** once per browser tab, then can use **Overall**, **Ambience**, **Music**, and **Mute** to adjust their own mix. These preferences are saved in their browser.

### Add object and tile emitters

As DM, open **Sound → Object and tile emitters → Add emitter**. Choose a sound such as **Crackling hearth**, **Running stream**, **Waterfall**, **Portal hum**, or **Tolling bell**. Choose **Placed prop** to attach it to an object, or **Map tile** to enter a column and row starting at 1. Set its volume and audible range (10–240 feet), then **Save emitter** and **Start**. You can place several copies of the same sound, and each loops independently through the players' Ambience control.

An attached emitter follows the prop when it moves. Hidden props and **DM only** emitters stay private. With line of sight enabled, players hear only emitters they can see. **Stop** keeps the emitter's settings so you can start it again, while **Remove** deletes it. If the prop is removed, the emitter stays silent until you restore the prop or choose a new source. On scrolling maps, tile emitters stay anchored to the board and prop emitters are silent while the journey is moving.

### Plan combat movement

During an encounter, **right-click** a tile to pin the first waypoint. Right-click and drag still moves the camera. You can also open **Plan movement** below the map, then click or tap tiles or enter a column and row with the keyboard. Pin up to eight tiles, hover to preview a further leg, and review the cumulative cost and remaining movement. Remove waypoints individually, clear them all, or press **Esc** to cancel. Waypoints carry over when your turn starts. The game checks the route again against the current map and movement budget, then enables **Move along route** on your turn.

Turn on **Reachable range** below the map to outline the squares you can reach on the current turn. On your turn it uses your remaining movement. While you wait, it estimates the range using your current speed, before Dash or any movement you spend next turn. Taking the **Dash** action expands that budget immediately. The outline marks possible anchor squares for your miniature’s full footprint. A flying creature’s outline is at its current altitude.

### Companions, jumping and swimming

- **Follow a party member.** Open **Follow Companions** below **Dice**, select a visible character and choose **Follow party member**. Your character trails their free-roam movement on visible paths and aims to stay 5 ft behind the leader when there is room. Longer catch-up routes animate a little faster. The map shows follow status and a **Stop following** button, which is available during pause and dice review. Following resumes after reconnect on the leader’s next move. Loss of sight or a blocked route makes your character wait, while manual movement, a triggered trap, combat, or a scene change ends following. If you cancel during a trap’s dice review, that already-started move still resolves with the reviewed dice. Characters cross passages only through the ordinary scene controls.
- **Move an assigned companion.** In **Follow Companions**, select your assigned creature and enter the destination column and row. Use **Move companion** to send it along a visible path in free roam on a static map.
- **Companions and summons.** Under **Characters & Creatures**, the DM can assign a visible creature to a character on the same scene, or open **Summon companion** to place a timed bestiary creature beside its owner. The DM chooses the duration for the effect being adjudicated. Players select their assigned creatures on the board or under **Party → Companions**. **Return to character** restores their usual controls. Companions use their own initiative, movement, attacks, reactions, and other supported creature actions. Use **Follow owner** to have a companion trail along visible routes in free roam and accompany ordinary scene transfers and journeys when space allows. Following pauses during encounters. Dismissing an ordinary companion returns it to DM control. A timed summon disappears when dismissed or when its timer expires, after any pending reaction or roll review is settled.
- **Jump.** Select **Jump** below the map, choose long or high, then click a landing tile or enter its coordinates. A running jump uses the full distance after 10 feet of movement on foot. A standing jump covers half that distance. A running long jump covers the Strength score in feet, and a running high jump rises 3 feet plus the Strength modifier. Jumps consume movement and require a clear landing for the creature’s footprint. Clearing a low obstacle can call for Athletics, and a difficult landing can call for Acrobatics. The DM can override distance while retaining collision and movement checks. Larger drops use DM adjudication.
- **Swimming.** Move into a deep-water tile to swim. Every 5 feet normally costs 10 feet of movement. A creature with a Swim Speed uses that allowance at normal cost in deep water. Movement spent on land, in water, or in flight counts toward the same turn. Difficult terrain and obstacles still apply, bridges use land movement, and shallow water is wading terrain. The character sheet and creature editor support Swim Speed. Use DM damage tools for drowning or other water hazards you want to adjudicate.

Both controls use the visible map and account for diagonals, terrain, doors, climbing, crawling, occupied space and elevation. The server checks a route again when you confirm. Hidden obstacles can make an apparent route unavailable. Traps, opportunity attacks and other effects resolve during movement and can interrupt the route. Plans clear when you change scene or controlled creature, move from the starting square, or end your turn. The DM can use the same controls while piloting the active creature.

### Aim area spells

In **Spells**, choose **Cast** and select a slot if needed. For **Fireball**, **Shatter**, and **Acid Splash**, click the tile where you want the sphere centered. For **Burning Hands**, **Cone of Cold**, **Lightning Bolt**, and **Thunderwave**, click a tile beyond the caster to aim from their space. The preview shows range, placement, and visible creatures in the area, with friendly creatures marked in gold. Choose **Confirm cast** to roll and spend the slot. Click a different tile to adjust the preview, or press **Esc** to cancel.

The game checks tile centers on the 5-foot grid, including every occupied square of larger creatures and the altitude of flying creatures. Solid terrain, closed doors, and ceilings can block the effect. Unseen creatures can still be affected. The player preview and log show only results that character is allowed to see. For instant area spells, the DM can open the caster’s spell sheet and use **Override affected creatures** to edit the final list before confirming. **Thunderwave** pushes creatures that fail their save up to 10 feet, stopping at an obstruction.

### Persistent Grease

Prepare **Grease** from **Spells**, choose the northwest tile of its 10-foot square on a static map, then confirm the preview. The slick tiles remain visible on the board and count as difficult terrain. Grounded creatures roll Dexterity saves when the grease appears under them, when they enter it, and when they end a combat turn in it. A failed save applies Prone. Movement previews include the terrain cost. If a creature falls mid-route, its remaining movement uses the crawling cost.

Grease lasts one minute and uses no concentration. During combat it counts down ten rounds from the caster’s initiative. If the caster is out of the encounter, it counts down at round boundaries. In free roam, the DM can use **DM Screen → Session → Active spell areas** to advance an effect one round as story time passes or end it immediately. The DM can also end it during combat. Active areas survive reloads and reconnects.

### Web and Dispel Magic

Choose **Web** in **Spells**, select a floor, wall or ceiling layer or a suspended cube, and click the northwest tile of the footprint. For a cube, set its base height in 5-foot steps. The preview shows the reachable cells. Tablebound checks for supports on opposite faces of a suspended cube. An unsupported cube collapses at the start of the caster’s next turn.

Web is difficult terrain and lightly obscures sight-based detection. A creature saves against Web when it starts its turn inside or enters for the first time on a turn. On a failed Dexterity save, it can spend an action on **Escape Web · Athletics** in its character panel. Leaving the Web or ending the spell releases its restraint, while independent conditions stay in place. Fire spells can ignite Web. For other sources of fire, use **Ignite selected cell** under **DM Screen → Session → Active spell areas**. A burning cell deals 2d4 fire damage to a creature that starts its turn there and burns away after a round.

Web uses concentration for up to one hour. The caster can choose **End concentration** on their sheet, or the DM can end the area from the DM Screen. In free roam, advance effects as story time passes. To use **Dispel Magic**, click a visible cell of an ongoing spell area, choose the area, and confirm. The game uses the original casting slot to determine whether Dispel Magic ends it automatically or requires a spellcasting ability check. Dispel Magic can also remove tracked custom spell conditions on a creature. The DM adjudicates other creature and object effects, unusual Web supports, and readied area placement.

**Darkness and Fog Cloud.** In **Spells**, choose **Cast**, click a visible ground point, review the footprint, and confirm. Darkness fills a 15-foot-radius sphere and lasts up to ten minutes with concentration. It blocks ordinary light and darkvision. Truesight and Devil’s Sight can see through it within their range. Fog Cloud fills a 20-foot-radius sphere at level 1, adds 20 feet of radius per additional slot level, and lasts up to an hour with concentration. It blocks sight, including truesight. Blindsight works within its range in either area. Walls and roofs stop the effect where they provide total cover. Neither spell adds difficult terrain.

Players see the accessible edge and their own local obscuration. The spells still obscure players’ views when the scene’s ordinary line-of-sight toggle is off. Use directional movement when you can't see a destination. **Dispel Magic** can target an exposed edge. In **DM Screen → Session**, the DM can advance free-roam time a minute at a time, end Darkness, or use **Disperse fog** when a strong wind applies. Darkness attached to an object, unusual placement, and interactions with other light or wind spells are handled by the DM.

## Rules coverage

The bundled 2024 SRD catalog includes 12 classes, 9 species, 4 SRD backgrounds, 339 spells, 341 monsters, and weapons, armor, and other items. The game automates initiative, the movement and action budget, weapon attack rolls, critical hits, damage defenses, healing, common spell attacks and saves, bonus-action healing potions, concentration checks after damage, and death saves. It uses the sheet's Expertise, proficiencies, combat overrides, and exhaustion values. It also resolves the Graze, Sap, Slow, Topple, and Vex weapon masteries.

This release is a playable subset of the tabletop rules. Effects that need a DM ruling can be resolved with the dice roller and direct sheet or map changes. Class and subclass choices, feats, equipment interactions, environmental rules, reaction spells beyond Shield, Counterspell, Hellish Rebuke and the single-fall Feather Fall trigger, and many spell effects still require manual adjudication. The bestiary includes the full pinned 2024 SRD dataset and a separately labeled homebrew Beholder. Official books beyond the SRD may contain other creatures you can build using the custom creature editor.

## Verification

```sh
npm test
```

The tests cover pathfinding and height, per-player vision and exploration, light ranges, triggers, reusable presets, route generation, multiplayer permissions, combat, and campaign persistence. For a manual smoke test, use separate browser profiles for the DM and two players. Create a dark dungeon and compare the view of a human and an elf before lighting a torch. Try a ladder, start and pause a journey, and place a saved enemy group at the stop.

## Attribution

This work includes material taken from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC and available at [D&D Beyond's SRD page](https://www.dndbeyond.com/srd). The SRD 5.2.1 is licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/legalcode). The game represents that material as data and software and adapts it for a shared 3D table.

Some SRD data was derived from the 2024 dataset maintained by 5e Bits. [Pinned 5e Database source](https://github.com/5e-bits/5e-database/tree/a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f/src/2024/en) · [Upstream MIT license](src/srd-database-license.txt). The starter adventure, maps, interface, and 3D art were created for Tablebound.

The bundled ambience and thunder recordings are credited with their licenses. [Audio sources](public/audio/SOURCES.md)

### Legendary creatures (DM-adjudicated effects)
DM preparation → Legendary creatures configures named options and costs, action and resistance budgets, and one named lair action for non-player creatures outside combat. After another creature ends its turn, spend at most one legendary action per configured creature before the next gameplay command in that encounter; the window records the pre-refresh budget when the next turn belongs to the legendary creature. Actions refresh on its own turn. Lair actions are available at initiative count 20 (losing ties), once per creature in that round's window. Legendary Resistance is an explicit DM declaration following a failed save; it spends one use, restored on long rest, and does not reverse applied damage or conditions. Resolve named effects using existing DM controls and manual rulings. No AI or automatic attacks. Configurations and windows are private DM state; Chronicle feedback is scene/visibility scoped. Full integration and browser verification remain required.

### Portable campaign transfer
DM preparation → Campaign import / export downloads versioned JSON containing current game content, player-account ownership and embedded uploaded audio. Browser sessions, revision, checkpoint/undo records, map edit history and transient inspiration decisions are excluded. Game secrets (e.g. private notes and puzzle codes) remain in the archive: keep it private and import trusted exports only. End encounters, stop travel and resolve pending review/rest dice first. Limits: 8 MiB state, 32 MiB combined audio and 56 MiB request. Import validates structure, IDs, terrain, ownership, audio formats and migrated DM/player projections; requires current revision and explicit confirmation. It retains only the confirming DM session; players rejoin under existing names with the destination player code. Before publishing, a mode-0600 `SAVE_FILE.before-import-<uuid>.json` backup is created next to the live save. Old audio stays in the original `.audio` directory; differing collisions are rejected. For emergency rollback stop the server, copy the backup to the original SAVE_FILE and retain its `.audio` directory. Separate from B07 checkpoints; not an untrusted save-file sandbox. Full integration and browser tests required before merge.

### Ready action
The Ready panel appears for your controlled encounter creature. Declare one attack, a one-action spell, or a DM-adjudicated other action/movement with a perceptible trigger. The action is spent immediately. Holding a spell spends its slot (including Pact Magic) and replaces concentration; attacks roll only on release. Before the next turn, confirm the trigger, choose a target as appropriate and spend the reaction; cancel without refund. Expiry, scene transfer, incapacitation and concentration loss clear the held action. Single-target spells and one attack use existing combat resolution including Shield and dice reviews. Area spells and other actions/movement are recorded and DM-adjudicated, not automatically targeted/moved. Private trigger/slot details are visible only to the owner and DM; no autonomous trigger matching. DM screen includes guidance.

### Additional reactions
Counterspell pauses normal, area and readied spell declarations before resolution; eligible participants within 60 ft and sight may use a slot or pass in initiative order. The original caster makes a Constitution save against the reacting caster's DC; failure interrupts the spell and refunds its slot, not its action. Hellish Rebuke can be offered after committed attack/spell damage to an eligible surviving creature, with Dexterity save and fire damage. Feather Fall intercepts the built-in Falling (10 ft) environmental hazard in an encounter for one falling creature. Reaction slots are selected automatically (including Pact Magic); use/pass and DM resolution persist across reloads. Reaction-spell chains, multi-creature falls, travel, timed slow descent, custom falling hazards, and unusual triggers remain DM-adjudicated. The existing creature-removal cancellation rule applies. Full integration testing required.


### Overworld map

Open **Overworld** from the campaign header. The DM can place towns, forests, mountains, and dungeons using map clicks or coordinates, connect locations with roads, and upload their own regional artwork for the DM view. Attach an existing playable scene and enable **Share location with players** to let players view its description and request a visit. Approving a request moves that character to the linked scene using the normal scene-transfer rules and spawn placement.

Under **Discovery**, the DM can reveal a location to everyone or reveal it for a selected character. Hiding it for everyone clears individual discoveries too. Connected roads appear only to players who can see both ends.

Use **World map markers** for notes, quests, and points of interest. The DM can share markers or allow players to create private markers from **Map settings**. Linked journal entries keep their own visibility.

For **Overworld travel**, link both ends of a road to playable scenes, then assign an existing scrolling scene under **Overworld travel**. Select either end to set out with the characters currently at that location. The DM can pause, resume, arrive, or return to the origin. Run one overworld journey at a time. The optional route distance is descriptive.

### Critical hits, defeat, and ghost spectators

Server-confirmed critical hits display a short marker at impact. When sound is enabled, they also play a cue that follows your mute, overall, and ambience settings. Toggle the extra feedback in **Sound → Your audio → Critical hit effects**. With reduced motion enabled, the marker is static.

At 0 HP, a player character collapses with an **Unconscious** marker while they can still make death saves or recover. A confirmed death shows **Dead** and a distinct resting pose. Defeated NPCs and monsters keep their creature models. Healing or DM revival returns the character upright when applicable.

To let a dead player keep watching, open **Characters & Creatures**, select the dead character, and choose a conscious player character in **Ghost spectator**. Click **Save spectator access**. The spectator can orbit and zoom around that character in the authorised scene. The view uses the chosen character’s line of sight even if regular scene vision is disabled. Set access to **Off** to revoke it immediately. Revival, leaving the authorised scene, or losing the chosen viewpoint also ends access.


### Table visual effects

The board shows short cues for committed class actions, hazards, condition changes, advancement, puzzle mechanisms, legendary declarations, Ready and reaction spells. Sneak Attack feedback follows the weapon impact. Rage, Ready, grapple and prone poses reflect the current state after a reconnect. The supported grapple and shove animations use the actual defender, contact and resolved position.

Each viewer sees cues for the objects and creatures they are allowed to see. Mirror clues retain their private reading permissions, and puzzle effects do not show combinations or hidden sequence progress. An eligible mimic reveal animates from its visible disguise into the creature. Legendary declarations use generic cues while the DM adjudicates their effects. Ready uses a generic anticipation pose, and the release keeps the normal attack or spell visuals. Counterspell shows the interruption cue when the spell actually stops. Hellish Rebuke and the supported Feather Fall hazard have separate reaction cues.

Turn **Table visual effects** off or on in the Sound panel. Reduced motion uses steady cues and settles transitions immediately. Class, puzzle and reaction cues use visual feedback and follow the existing game rules and scene audio preferences.
