import { helpControl } from './context-help.mjs';
import { estimateEncounter, enemySnapshot } from './encounter-calculator.mjs';
import { challengeLabel } from './creature-stat-block.mjs';

const fmt = value => value.toLocaleString('en-GB');
const numberValue = value => value.trim() === '' ? NaN : Number(value);
const labels = { low: 'Low', moderate: 'Moderate', high: 'High', 'over-high': 'Above high budget', 'no-party': 'Select a party', 'no-enemies': 'Choose enemies' };

// A planning draft lives only in this browser's DM session. No game action,
// spawn, initiative, XP award, or campaign mutation is sent to the server.
export function createEncounterCalculator(root, { catalog }) {
  root.innerHTML = '<details data-encounter-details><summary>Encounter difficulty calculator</summary>'
    + '<p class="empty">2024 XP budgets · advisory only. Select a party and enemy groups; nothing is spawned or awarded.</p>'
    + '<div class="encounter-tools"><h3>Party</h3><p class="empty" data-scene></p>'
    + '<button class="button compact ghost" type="button" data-load-party>Use current scene party (replace)</button>'
    + '<div class="encounter-inline"><select aria-label="Scene character" data-character></select><button type="button" class="button compact ghost" data-add-character>Add</button></div>'
    + '<div data-party class="encounter-rows"></div><button type="button" class="button compact ghost" data-add-level>Add level group</button>'
    + '<h3>Enemies</h3><button type="button" class="button compact ghost" data-load-enemies>Use living scene enemies (replace)</button>'
    + '<div class="encounter-inline"><select aria-label="Scene enemy" data-enemy></select><button type="button" class="button compact ghost" data-add-enemy>Add</button></div>'
    + '<label class="field"><span>Search creature catalog</span><input type="search" data-search placeholder="Name or CR" autocomplete="off"></label>'
    + '<div class="encounter-inline"><select aria-label="Catalog creature" data-monster></select><button type="button" class="button compact ghost" data-add-monster>Add</button></div>'
    + '<div data-enemies class="encounter-rows"></div><button type="button" class="button compact ghost" data-add-custom>Add custom enemy group</button>'
    + '<label class="field"><span>Target difficulty</span><select data-target><option value="low">Low</option><option value="moderate" selected>Moderate</option><option value="high">High</option></select></label>'
    + '<label class="field"><span>Manual XP adjustment (+/−)</span><input data-adjustment type="number" step="1" value="0" min="-1000000000" max="1000000000"></label>'
    + '<p class="empty">Optional planning adjustment for resources, terrain or tactics; never changes XP rewards.</p>'
    + '<div data-estimate class="encounter-estimate" aria-live="polite"></div>'
    + '<button type="button" class="button compact ghost" data-clear>Clear planning draft</button></div></details>';
  const find = s => root.querySelector(s);
  const details = find('[data-encounter-details]');
  const partyRoot = find('[data-party]'), enemyRoot = find('[data-enemies]');
  const character = find('[data-character]'), enemy = find('[data-enemy]'), monster = find('[data-monster]');
  const search = find('[data-search]'), target = find('[data-target]'), adjustment = find('[data-adjustment]');
  const estimate = find('[data-estimate]');
  let party = [], enemies = [], sceneParty = [], sceneEnemies = [], bestiary = [];
  let sceneSignature = null, catalogSignature = null, director = false;
  let sceneName = '';
  const el = (tag, value, className) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  function options(select, rows, placeholder, label) {
    const previous = select.value;
    const first = el('option', placeholder); first.value = ''; select.replaceChildren(first);
    for (const row of rows) {
      const option = el('option', label(row));
      option.value = row.id;
      select.append(option);
    }
    select.value = rows.some(row => row.id === previous) ? previous : '';
    select.disabled = !rows.length;
  }
  function updateMonsterOptions() {
    const query = search.value.trim().toLowerCase();
    const rows = bestiary.filter(row => (row.name + ' CR ' + challengeLabel(row.challenge)).toLowerCase().includes(query));
    options(monster, rows, rows.length ? 'Choose a creature' : 'No matching creatures', row =>
      row.name + ' · CR ' + challengeLabel(row.challenge) + ' · ' + (row.xp == null ? 'XP unknown' : fmt(row.xp) + ' XP'));
    find('[data-add-monster]').disabled = !rows.length;
  }
  function summary() {
    estimate.replaceChildren();
    if (!director) return;
    let result;
    try {
      result = estimateEncounter({ party, enemies, target: target.value, adjustment: numberValue(adjustment.value) });
    } catch (error) {
      estimate.append(el('p', error.message, 'encounter-error'));
      return;
    }
    estimate.append(el('strong', labels[result.difficulty], 'encounter-rating'));
    estimate.append(el('p', fmt(result.characters) + ' characters · ' + fmt(result.creatures) + ' enemies', 'empty'));
    const budgets = el('div', null, 'encounter-budgets');
    for (const key of ['low', 'moderate', 'high']) {
      const cell = el('div', null, 'encounter-budget');
      cell.append(el('span', labels[key] + (key === target.value ? ' (target)' : '')), el('strong', fmt(result.budgets[key]) + ' XP'));
      budgets.append(cell);
    }
    estimate.append(budgets);
    estimate.append(el('p', 'Enemy XP: ' + fmt(result.rawXP) + ' · Adjusted: ' + fmt(result.adjustedXP), 'encounter-total'));
    if (result.remaining != null) estimate.append(el('p', fmt(Math.abs(result.remaining)) + ' XP ' + (result.remaining < 0 ? 'over' : 'remaining in') + ' target budget.', 'empty'));
    estimate.append(helpControl('difficulty budgets', 'Mixed levels use the sum of each character’s budget. Bands are Low, Moderate, High and above High. The calculation uses the 2024 rules.'));
    for (const warning of result.warnings) estimate.append(el('p', warning, 'encounter-warning'));
    estimate.append(helpControl('reading the estimate', 'Actual difficulty depends on resources, tactics, terrain and creature abilities. DM judgment takes priority.'));
  }
  function field(parent, title, value, type, onChange, min, max) {
    const label = el('label', null, 'field');
    label.append(el('span', title));
    const input = el('input');
    input.type = type;
    input.value = value == null ? '' : String(value);
    if (type === 'number') { input.min = String(min); input.max = String(max); input.step = '1'; }
    else input.maxLength = 100;
    input.addEventListener('input', () => {
      onChange(type === 'number' ? numberValue(input.value) : input.value);
      summary();
    });
    label.append(input); parent.append(label);
  }
  function renderRows() {
    partyRoot.replaceChildren(); enemyRoot.replaceChildren();
    function render(rows, container, isParty) {
      if (!rows.length) container.append(el('p', isParty ? 'No party selected.' : 'No enemies selected.', 'empty'));
      for (const row of rows) {
        const card = el('div', null, 'encounter-row');
        const title = el('div', null, 'encounter-row-heading');
        title.append(el('strong', row.name || (isParty ? 'Level group' : 'Custom enemy')));
        const remove = el('button', 'Remove', 'button compact ghost');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Remove ' + (row.name || 'group'));
        remove.addEventListener('click', () => { rows.splice(rows.indexOf(row), 1); renderRows(); summary(); });
        title.append(remove); card.append(title);
        if (!isParty && row.challenge != null) card.append(el('p', 'CR ' + challengeLabel(row.challenge) + (row.baseXP != null ? ' · Original ' + fmt(row.baseXP) + ' XP each' : ''), 'empty'));
        const fields = el('div', null, 'encounter-row-fields');
        if (row.custom) field(card, 'Name', row.name, 'text', value => { row.name = value; title.children[0].textContent = value || 'Custom enemy'; });
        if (isParty) field(fields, 'Level', row.level, 'number', value => { row.level = value; }, 1, 20);
        else field(fields, 'XP each (editable)', row.xp, 'number', value => { row.xp = value; }, 0, 1000000);
        field(fields, 'Quantity', row.count, 'number', value => { row.count = value; }, 1, isParty ? 128 : 1000);
        card.append(fields); container.append(card);
      }
    }
    render(party, partyRoot, true); render(enemies, enemyRoot, false);
  }
  function refresh() { renderRows(); summary(); }
  function addParty(row) {
    if (!row || party.some(item => item.sourceId === row.id)) return;
    party.push({ name: row.name, level: row.level, count: 1, sourceId: row.id });
  }
  function addEnemy(row) {
    if (!row || enemies.some(item => item.sourceId === row.id)) return;
    const info = enemySnapshot(row, bestiary.find(template => template.id === row.monsterId));
    enemies.push({ ...info, baseXP: info.xp, sourceId: row.id });
  }
  function clearDraft() {
    party = []; enemies = []; target.value = 'moderate'; adjustment.value = '0';
    search.value = ''; sceneSignature = catalogSignature = null;
    character.replaceChildren(); enemy.replaceChildren(); monster.replaceChildren();
    partyRoot.replaceChildren(); enemyRoot.replaceChildren(); estimate.replaceChildren();
    sceneParty = []; sceneEnemies = []; bestiary = []; sceneName = '';
    find('[data-scene]').textContent = '';
  }
  function clear() {
    clearDraft();
    director = false; details.open = false; root.hidden = true;
  }
  function resetPlanning() {
    party = []; enemies = []; target.value = 'moderate'; adjustment.value = '0';
    refresh();
  }
  const click = (selector, callback) => find(selector).addEventListener('click', () => { if (director) callback(); });
  click('[data-load-party]', () => { party = []; sceneParty.forEach(addParty); refresh(); });
  click('[data-add-character]', () => { addParty(sceneParty.find(row => row.id === character.value)); refresh(); });
  click('[data-add-level]', () => { party.push({ name: 'Level group', level: 1, count: 1 }); refresh(); });
  click('[data-load-enemies]', () => { enemies = []; sceneEnemies.forEach(addEnemy); refresh(); });
  click('[data-add-enemy]', () => { addEnemy(sceneEnemies.find(row => row.id === enemy.value)); refresh(); });
  click('[data-add-monster]', () => {
    const row = bestiary.find(item => item.id === monster.value);
    if (!row) return;
    const existing = enemies.find(item => item.catalogId === row.id && item.xp === row.xp && item.count < 1000);
    if (existing) existing.count += 1;
    else {
      const info = enemySnapshot(row, row);
      enemies.push({ ...info, baseXP: info.xp, catalogId: row.id });
    }
    refresh();
  });
  click('[data-add-custom]', () => { enemies.push({ name: 'Custom enemy', xp: null, count: 1, challenge: null, custom: true }); refresh(); });
  click('[data-clear]', resetPlanning);
  search.addEventListener('input', () => { if (director) updateMonsterOptions(); });
  target.addEventListener('change', summary);
  adjustment.addEventListener('input', summary);
  clear();
  return {
    reset: clear,
    update(view, map) {
      if (view?.role !== 'dm' || view.previewActorId) { clear(); return; }
      const first = !director;
      director = true; root.hidden = false;
      const nextCatalog = (catalog.monsters ?? []).map(({ id, name, challenge, xp }) => ({ id, name, challenge, xp }));
      const key = JSON.stringify(nextCatalog);
      if (key !== catalogSignature) {
        catalogSignature = key;
        bestiary = nextCatalog.sort((a, b) => a.name.localeCompare(b.name));
        updateMonsterOptions();
      }
      const actors = (view.actors ?? []).filter(actor => actor.mapId === map?.id);
      const nextParty = actors.filter(actor => actor.kind === 'player' && !actor.deathSaves?.dead)
        .map(({ id, name, level }) => ({ id, name, level }));
      const nextEnemies = actors.filter(actor => actor.kind === 'enemy' && actor.hp > 0)
        .map(({ id, name, hidden, challenge, xp, xpReward, monsterId }) => ({ id, name, hidden, challenge, xp, xpReward, monsterId }));
      sceneName = map?.name ?? 'No scene';
      const next = JSON.stringify([map?.id, sceneName, nextParty, nextEnemies]);
      if (next !== sceneSignature) {
        sceneSignature = next; sceneParty = nextParty; sceneEnemies = nextEnemies;
        find('[data-scene]').textContent = sceneName + ' · imports are snapshots; existing draft is unchanged when the scene changes.';
        options(character, sceneParty, 'Choose a character', row => row.name + ' · level ' + row.level);
        options(enemy, sceneEnemies, 'Choose an enemy', row => row.name + (row.hidden ? ' (hidden)' : ''));
        find('[data-load-party]').disabled = find('[data-add-character]').disabled = !sceneParty.length;
        find('[data-load-enemies]').disabled = find('[data-add-enemy]').disabled = !sceneEnemies.length;
      }
      if (first) refresh();
    },
  };
}
