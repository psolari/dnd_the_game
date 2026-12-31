import {
  challengeLabel, creatureDefaults, creatureStatBlockForActor, creatureTemplate, creatureTokenColor,
  CREATURE_CHALLENGES, CREATURE_NUMBERS, CREATURE_SIZES, CREATURE_TYPES,
  DAMAGE_TYPES, SPELL_SLOT_LEVELS, MAX_ATTACK_DAMAGE_PARTS, MAX_CREATURE_ATTACKS, newCreatureAttack, readCreatureStatBlock,
} from './creature-stat-block.mjs';
import { CREATURE_MODELS, CREATURE_SCALES, normalizeCreatureAppearance, resolveCreatureVisual } from './creature-appearance.mjs';
import { flightSpeed } from './flight.mjs';
import { createMiniaturePreview } from './miniature-preview.mjs';
import { catalogField, creatureCategory } from './catalog-picker.mjs';

const title = text => text.replace(/^[a-z]/, letter => letter.toUpperCase());
const creatureRole = kind => kind === 'enemy' ? 'Enemy' : 'NPC';
const splitLines = text => text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
const splitChoices = text => text.toLowerCase().split(/[,\n]/).map(item => item.trim()).filter(Boolean);
const colorFields = ['bodyColor', 'accentColor'];
const modelFamilies = [
  ['Humanoids', 'humanoid bandit guard caster pirate goblin kobold giant centaur'],
  ['Animals', 'canine feline bear hoofed ape bird bat winged-beast aquatic spider insect crustacean'],
  ['Dragons & reptiles', 'dragon wyvern dragon-turtle reptile dinosaur serpent'],
  ['Elementals & plants', 'air-elemental earth-elemental fire-elemental water-elemental plant fungus'],
  ['Undead & spirits', 'skeleton undead specter fiend angel'],
  ['Aberrations', 'cloaker echo-weaver orb tentacled'],
];
const modelLabels = new Map(modelFamilies.flatMap(([label, ids]) => ids.split(' ').map(id => [id, label])));
const changedFields = (previous, next) => Object.fromEntries(Object.entries(next).filter(([key, value]) =>
  JSON.stringify(previous[key]) !== JSON.stringify(value)));

export function createCreatureEditor({ catalog, ui, onReady, onSave }) {
  const { action, escape, field, icon, option } = ui;
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog creature-editor-dialog';
  dialog.setAttribute('aria-labelledby', 'creature-editor-title');
  dialog.innerHTML = `<form class="creature-editor-form">
    <header class="dialog-heading">
      <h2 id="creature-editor-title">Create a creature</h2>
      <button type="button" class="icon-button" data-creature-editor="cancel" aria-label="Close creature editor">${icon('x')}</button>
    </header>
    <div class="creature-editor-body"></div>
    <footer class="creature-editor-footer">
      <p class="form-feedback" data-form-feedback role="status"></p>
      <div class="button-row">
        <button type="button" class="button ghost" data-creature-editor="cancel">Cancel</button>
        <button type="submit" class="button">Choose map tile</button>
      </div>
    </footer>
  </form>`;
  document.body.append(dialog);

  const form = dialog.querySelector('form');
  const body = dialog.querySelector('.creature-editor-body');
  const feedback = dialog.querySelector('.form-feedback');
  const heading = dialog.querySelector('#creature-editor-title');
  const submit = form.querySelector('button[type="submit"]');
  const fieldNamed = (name, root = form) => root.querySelector(`[name="${name}"]`);
  const appearanceDrawer = () => body.querySelector('.creature-appearance');
  let draft = null;
  let editingActor;
  let initialStats;
  let initialFields;
  let initialAppearance;
  let preview;
  let saving = false;
  let selectedTemplate;

  function numberInput(name, input, [min, max], required = true) {
    return `<input type="number" name="${name}" value="${escape(input ?? '')}" min="${min}" max="${max}" step="1"${required ? ' required' : ' placeholder="Auto"'}>`;
  }

  function numberField(label, name, input, bounds = CREATURE_NUMBERS[name], required = true) {
    return field(label, numberInput(name, input, bounds, required));
  }

  function damageRow(part) {
    return `<div class="creature-damage-part">
      ${field('Damage dice', `<input name="damageDice" maxlength="100" value="${escape(part.dice)}" placeholder="2d6 + 3" required>`)}
      ${field('Damage type', `<select name="damageType">${DAMAGE_TYPES.map(type => option(type, title(type), part.type)).join('')}</select>`)}
      <button type="button" class="button ghost compact" data-creature-editor="remove-damage" aria-label="Remove damage part">Remove</button>
    </div>`;
  }

  function attackRow(attack) {
    const ranged = attack.mode === 'ranged';
    return `<fieldset class="creature-attack"${attack.id ? ` data-attack-id="${escape(attack.id)}"` : ''}>
      <legend class="visually-hidden">Attack</legend>
      <div class="creature-attack-title">
        ${field('Attack name', `<input name="attackName" maxlength="60" value="${escape(attack.name)}" placeholder="Claw, shortbow, or another attack" required>`)}
        <button type="button" class="button danger compact" data-creature-editor="remove-attack">Remove attack</button>
      </div>
      <div class="creature-attack-grid">
        ${field('Mode', `<select name="attackMode">${option('melee', 'Melee', attack.mode)}${option('ranged', 'Ranged', attack.mode)}</select>`)}
        ${numberField('Hit bonus', 'attackBonus', attack.bonus, CREATURE_NUMBERS.modifier)}
        <label class="field"><span data-creature-range-label>${ranged ? 'Range (ft)' : 'Reach (ft)'}</span>${numberInput('attackRange', attack.range, CREATURE_NUMBERS.range)}</label>
        <label class="field" data-creature-long-range${ranged ? '' : ' hidden'}><span>Long range (ft)</span>
          <input type="number" name="attackLongRange" value="${escape(attack.longRange ?? '')}" min="${CREATURE_NUMBERS.range[0]}" max="${CREATURE_NUMBERS.range[1]}" placeholder="Optional"${ranged ? '' : ' disabled'}>
        </label>
      </div>
      <div class="creature-damage-list">${attack.damage.map(damageRow).join('')}</div>
      <button type="button" class="button ghost compact" data-creature-editor="add-damage">Add damage part</button>
    </fieldset>`;
  }

  function modifiers(label, heading, entries, scores, prefix) {
    return `<section aria-label="${label}">
      <h4>${heading}</h4>
      <div class="creature-fields creature-roll-grid">
        ${entries.map(({ id, name }) => numberField(name, `${prefix}-${id}`, scores[id], CREATURE_NUMBERS.modifier, false)).join('')}
      </div>
    </section>`;
  }

  function renderAppearance(appearance, open) {
    const choice = (label, key, items) => field(label, `<select name="${key}">${items.map(({ id, name }) => option(id, name, appearance[key])).join('')}</select>`);
    const color = (label, key) => `<div class="creature-color-field">
      ${field(label, `<input name="${key}" type="color" value="${escape(appearance[key] || '#000000')}"${appearance[key] ? ' data-custom-color' : ''}>`)}
      <button type="button" class="button ghost compact" data-creature-editor="default-color" data-color-field="${key}" aria-label="Use default ${label.toLowerCase()}"${appearance[key] ? '' : ' hidden'}>Use default</button>
    </div>`;
    const turn = (label, iconName, radians) => `<button type="button" class="icon-button" data-creature-editor="turn-preview" data-radians="${radians}" aria-label="${label}" title="${label}">${icon(iconName)}</button>`;
    return `<details class="creature-section creature-extra creature-appearance"${open ? ' open' : ''}>
      <summary>Miniature appearance</summary>
      <div class="creature-details-body creature-appearance-layout">
        <div class="creature-preview">
          <div class="creature-preview-surface"></div>
          <div class="creature-preview-rotation" role="group" aria-label="Miniature rotation">
            ${turn('Turn miniature left', 'rotate-left', -Math.PI / 4)}
            ${turn('Turn miniature right', 'rotate-right', Math.PI / 4)}
          </div>
        </div>
        <div class="creature-fields creature-appearance-fields">
          ${catalogField('Base model', 'model', CREATURE_MODELS.filter(model => model.id !== 'auto'), {
            value: appearance.model === 'auto' ? '' : appearance.model, blank: 'Automatic', category: model => modelLabels.get(model.id) ?? 'Other creatures',
          })}
          ${choice('Model scale', 'scale', CREATURE_SCALES)}
          ${color('Body color', 'bodyColor')}
          ${color('Accent color', 'accentColor')}
          <label class="field check-field"><input name="details" type="checkbox"${appearance.details ? ' checked' : ''}> Show model details</label>
        </div>
      </div>
    </details>`;
  }

  function renderSpellcasting(stats) {
    const spellGroups = [0, ...SPELL_SLOT_LEVELS].map(level => {
      const spells = (catalog.spells ?? []).filter(spell => spell.level === level)
        .sort((left, right) => left.name.localeCompare(right.name));
      if (!spells.length) return '';
      return `<details class="creature-spell-group"><summary>${level ? 'Level ' + level + ' spells' : 'Cantrips'}</summary>
        <div class="creature-spell-picks">${spells.map(spell => `<label class="field check-field">
          <input type="checkbox" name="creatureSpell" value="${escape(spell.id)}"${stats.spellIds.includes(spell.id) ? ' checked' : ''}>
          ${escape(spell.name)}
        </label>`).join('')}</div>
      </details>`;
    });
    return `<details class="creature-section creature-extra">
      <summary>Spellcasting (${stats.spellIds.length} configured)</summary>
      <div class="creature-details-body">
        <div class="creature-fields creature-basics">
          ${field('Spellcasting ability', `<select name="spellAbility">${catalog.abilities.map(({ id, name }) => option(id, name, stats.spellAbility)).join('')}</select>`)}
          ${numberField('Spell attack override', 'spellAttackOverride', stats.spellAttackOverride, CREATURE_NUMBERS.modifier, false)}
          ${numberField('Spell save DC override', 'spellSaveDcOverride', stats.spellSaveDcOverride, [0, 60], false)}
        </div>
        <fieldset class="creature-fields creature-basics"><legend>Spell slot maximums</legend>
          ${SPELL_SLOT_LEVELS.map(level => numberField('Level ' + level + ' slots', 'maxSlot-' + level, stats.maxSlots[level] ?? 0, [0, 30])).join('')}
        </fieldset>
        ${spellGroups.join('')}
      </div>
    </details>`;
  }

  function renderFields({ monsterId, name, kind, hidden, statBlock, creatureAppearance } = {}, showAppearance = false) {
    selectedTemplate = creatureTemplate(catalog, monsterId);
    const stats = statBlock ?? creatureDefaults(selectedTemplate);
    const abilities = catalog.abilities ?? [];
    const skills = catalog.skills ?? [];
    const defenseInput = (label, key, placeholder) => field(label,
      `<input name="${key}" value="${escape(stats[key].join(', '))}" maxlength="750" placeholder="${placeholder}">`);
    const linesInput = (label, key) => field(label, `<textarea name="${key}" rows="3" maxlength="2500">${escape(stats[key].join('\n'))}</textarea>`);
    body.innerHTML = `<div class="creature-fields creature-identity${editingActor ? ' creature-identity-edit' : ''}">
      ${editingActor ? '' : catalogField('Starting stat block', 'monsterId', catalog.monsters ?? [], {
        blank: 'From scratch', value: selectedTemplate?.id, category: creatureCategory,
      })}
      ${field('Name', `<input name="name" maxlength="48" value="${escape(name ?? selectedTemplate?.name ?? '')}"${editingActor ? ' autofocus' : ''} required>`)}
      ${field('Role', `<select name="kind">${option('npc', 'NPC', kind ?? 'npc')}${option('enemy', 'Enemy', kind)}</select>`)}
      <label class="field check-field"><input name="hidden" type="checkbox"${hidden ? ' checked' : ''}> Hidden from players</label>
    </div>
    ${renderAppearance(normalizeCreatureAppearance(creatureAppearance), showAppearance)}
    <section class="creature-section" aria-labelledby="creature-basics-heading">
      <h3 id="creature-basics-heading">Creature stats</h3>
      <div class="creature-fields creature-basics">
        ${field('Creature type', `<select name="creatureType">${CREATURE_TYPES.map(type => option(type, title(type), stats.creatureType)).join('')}</select>`)}
        ${field('Size', `<select name="size">${CREATURE_SIZES.map(size => option(size, size, stats.size)).join('')}</select>`)}
        ${numberField(editingActor ? 'Maximum HP' : 'Hit points', 'hp', stats.hp)}
        ${numberField('Armor class', 'ac', stats.ac)}
        ${numberField('Walking speed (ft)', 'speed', stats.speed)}
        ${numberField('Flying speed (ft)', 'flySpeed', stats.flySpeed)}
        ${numberField('Swimming speed (ft)', 'swimSpeed', stats.swimSpeed)}
        ${numberField('Attacks per action', 'attacksPerAction', stats.attacksPerAction)}
      </div>
    </section>
    <section class="creature-section" aria-labelledby="creature-abilities-heading">
      <h3 id="creature-abilities-heading">Ability scores</h3>
      <div class="creature-fields creature-abilities">
        ${abilities.map(({ id, name: abilityName }) => field(id.toUpperCase(), `<input type="number" name="ability-${id}"
          aria-label="${escape(abilityName)} score" value="${escape(stats.abilities[id])}" min="${CREATURE_NUMBERS.ability[0]}" max="${CREATURE_NUMBERS.ability[1]}" required>`)).join('')}
      </div>
    </section>
    <section class="creature-section" aria-labelledby="creature-attacks-heading">
      <div class="creature-section-heading">
        <h3 id="creature-attacks-heading">Attacks</h3>
        <button type="button" class="button ghost compact" data-creature-editor="add-attack">Add attack</button>
      </div>
      <p class="empty" data-creature-no-attacks>Uses its equipped weapon or an unarmed strike.</p>
      <div class="creature-attack-list">${stats.attacks.map(attackRow).join('')}</div>
    </section>
    ${renderSpellcasting(stats)}
    <details class="creature-section creature-extra">
      <summary>Roll modifiers</summary>
      <div class="creature-details-body">
        <div class="creature-fields creature-basics">
          ${numberField('Proficiency bonus', 'proficiency', stats.proficiency)}
          ${numberField('Initiative modifier', 'initiative', stats.initiative, CREATURE_NUMBERS.initiative, false)}
        </div>
        ${modifiers('Saving throw modifiers', 'Saving throws', abilities, stats.saveBonuses, 'save')}
        ${modifiers('Skill modifiers', 'Skills', skills, stats.skillBonuses, 'skill')}
      </div>
    </details>
    <details class="creature-section creature-extra">
      <summary>Defenses, senses, and traits</summary>
      <div class="creature-details-body">
        <div class="creature-fields creature-defenses">
          ${defenseInput('Damage resistances', 'resistances', 'Cold, fire')}
          ${defenseInput('Damage immunities', 'immunities', 'Poison')}
          ${defenseInput('Damage vulnerabilities', 'vulnerabilities', 'Radiant')}
          ${defenseInput('Condition immunities', 'conditionImmunities', 'Poisoned, prone')}
        </div>
        ${field('Senses', `<input name="senses" maxlength="250" value="${escape(stats.senses)}" placeholder="Darkvision 60 ft.">`)}
        ${linesInput('Traits (one per line)', 'traits')}
        ${linesInput('Special actions (one per line)', 'specialActions')}
        <div class="creature-fields creature-basics">
          ${field('Challenge rating', `<select name="challenge">${CREATURE_CHALLENGES.map(value => option(value, challengeLabel(value), stats.challenge)).join('')}</select>`)}
          ${numberField('XP reward', 'xpReward', stats.xpReward)}
          ${field('Hit Dice', `<input name="hitDice" maxlength="100" value="${escape(stats.hitDice)}" placeholder="3d8">`)}
        </div>
      </div>
    </details>`;
    updateAttackControls();
    appearanceDrawer().addEventListener('toggle', refreshAppearance);
    refreshAppearance();
  }

  function readAppearance() {
    return {
      model: fieldNamed('model').value || 'auto',
      bodyColor: fieldNamed('bodyColor').hasAttribute('data-custom-color') ? fieldNamed('bodyColor').value : '',
      accentColor: fieldNamed('accentColor').hasAttribute('data-custom-color') ? fieldNamed('accentColor').value : '',
      scale: fieldNamed('scale').value,
      details: fieldNamed('details').checked,
    };
  }

  function refreshAppearance() {
    const drawer = appearanceDrawer();
    if (!drawer?.open) return;
    const kind = fieldNamed('kind').value;
    const actor = {
      ...editingActor,
      kind,
      name: fieldNamed('name').value || selectedTemplate?.name || 'Creature',
      color: editingActor?.color ?? creatureTokenColor(kind),
      monsterId: selectedTemplate?.id ?? editingActor?.monsterId,
      attackId: editingActor?.attackId ?? selectedTemplate?.attacks[0]?.id,
      creatureType: fieldNamed('creatureType').value,
      size: fieldNamed('size').value,
      hp: 1,
      creatureAppearance: readAppearance(),
      creatureVisual: undefined,
    };
    const visual = resolveCreatureVisual(actor, selectedTemplate);
    for (const key of colorFields) {
      const input = fieldNamed(key);
      const custom = input.hasAttribute('data-custom-color');
      if (!custom) input.value = visual[key];
      drawer.querySelector(`[data-color-field="${key}"]`).hidden = !custom;
    }
    preview ??= createMiniaturePreview();
    const surface = drawer.querySelector('.creature-preview-surface');
    if (preview.canvas.parentElement !== surface) surface.append(preview.canvas);
    preview.update({ ...actor, creatureVisual: visual });
  }

  function updateAttackControls() {
    const attacks = [...body.querySelectorAll('.creature-attack')];
    body.querySelector('[data-creature-no-attacks]').hidden = attacks.length > 0;
    body.querySelector('[data-creature-editor="add-attack"]').disabled = attacks.length >= MAX_CREATURE_ATTACKS;
    for (const attack of attacks) {
      const parts = [...attack.querySelectorAll('[data-creature-editor="remove-damage"]')];
      attack.querySelector('[data-creature-editor="add-damage"]').disabled = parts.length >= MAX_ATTACK_DAMAGE_PARTS;
      for (const remove of parts) remove.hidden = parts.length === 1;
    }
  }

  function readAttacks() {
    return [...body.querySelectorAll('.creature-attack')].map(row => {
      const fieldValue = (name, root = row) => fieldNamed(name, root).value;
      return {
        id: row.dataset.attackId,
        name: fieldValue('attackName'), mode: fieldValue('attackMode'), bonus: Number(fieldValue('attackBonus')),
        range: Number(fieldValue('attackRange')), longRange: fieldValue('attackLongRange') ? Number(fieldValue('attackLongRange')) : null,
        damage: [...row.querySelectorAll('.creature-damage-part')].map(part => ({
          dice: fieldValue('damageDice', part), type: fieldValue('damageType', part),
        })),
      };
    });
  }

  function readFields(fields) {
    const bonuses = (entries, prefix) => Object.fromEntries(entries.flatMap(({ id }) => {
      const value = fields.get(`${prefix}-${id}`);
      return value ? [[id, Number(value)]] : [];
    }));
    return {
      ...Object.fromEntries(['hp', 'ac', 'speed', 'flySpeed', 'swimSpeed', 'proficiency', 'attacksPerAction', 'challenge', 'xpReward'].map(key => [key, Number(fields.get(key))])),
      ...Object.fromEntries(['creatureType', 'size', 'senses'].map(key => [key, fields.get(key)])),
      ...Object.fromEntries(['resistances', 'immunities', 'vulnerabilities', 'conditionImmunities'].map(key => [key, splitChoices(fields.get(key))])),
      spellAbility: fields.get('spellAbility'),
      spellIds: fields.getAll('creatureSpell'),
      maxSlots: Object.fromEntries(SPELL_SLOT_LEVELS.map(level => [level, Number(fields.get('maxSlot-' + level))])
        .filter(([, value]) => value !== 0)),
      spellAttackOverride: fields.get('spellAttackOverride') === '' ? null : Number(fields.get('spellAttackOverride')),
      spellSaveDcOverride: fields.get('spellSaveDcOverride') === '' ? null : Number(fields.get('spellSaveDcOverride')),
      initiative: fields.get('initiative') ? Number(fields.get('initiative')) : null,
      hitDice: fields.get('hitDice').trim(),
      abilities: Object.fromEntries(catalog.abilities.map(({ id }) => [id, Number(fields.get(`ability-${id}`))])),
      saveBonuses: bonuses(catalog.abilities, 'save'), skillBonuses: bonuses(catalog.skills, 'skill'),
      traits: splitLines(fields.get('traits')), specialActions: splitLines(fields.get('specialActions')),
      attacks: readAttacks(),
    };
  }

  form.addEventListener('change', event => {
    feedback.textContent = '';
    const input = event.target;
    if (input.name === 'monsterId') {
      const name = fieldNamed('name').value;
      renderFields({ monsterId: input.value, name: name === selectedTemplate?.name ? undefined : name || undefined,
        kind: fieldNamed('kind').value, hidden: fieldNamed('hidden').checked, creatureAppearance: readAppearance() }, appearanceDrawer().open);
      fieldNamed('monsterId').closest('catalog-picker').focus({ preventScroll: true });
      return;
    }
    if (input.name === 'attackMode') {
      const attack = input.closest('.creature-attack');
      const ranged = input.value === 'ranged';
      attack.querySelector('[data-creature-range-label]').textContent = ranged ? 'Range (ft)' : 'Reach (ft)';
      attack.querySelector('[data-creature-long-range]').hidden = !ranged;
      fieldNamed('attackLongRange', attack).disabled = !ranged;
    }
    if (colorFields.includes(input.name)) input.setAttribute('data-custom-color', '');
    if (['model', 'scale', 'details', 'kind', 'creatureType', 'size', 'name', ...colorFields].includes(input.name)) refreshAppearance();
  });

  form.addEventListener('input', event => {
    if (!colorFields.includes(event.target.name)) return;
    event.target.setAttribute('data-custom-color', '');
    refreshAppearance();
  });

  form.addEventListener('invalid', event => {
    const drawer = event.target.closest('details');
    if (drawer) drawer.open = true;
  }, true);

  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-creature-editor]');
    if (!button || button.disabled) return;
    const command = button.dataset.creatureEditor;
    if (command === 'cancel') return dialog.close();
    if (command === 'turn-preview') return preview?.turn(Number(button.dataset.radians));
    if (command === 'default-color') {
      const input = fieldNamed(button.dataset.colorField);
      input.removeAttribute('data-custom-color');
      refreshAppearance();
      input.focus();
      return;
    }
    const attack = button.closest('.creature-attack');
    const attackList = body.querySelector('.creature-attack-list');
    if (command === 'add-attack') {
      attackList.insertAdjacentHTML('beforeend', attackRow(newCreatureAttack()));
      fieldNamed('attackName', attackList.lastElementChild).focus();
    }
    if (command === 'remove-attack') {
      const next = attack.nextElementSibling ?? attack.previousElementSibling;
      attack.remove();
      updateAttackControls();
      (next ? fieldNamed('attackName', next) : body.querySelector('[data-creature-editor="add-attack"]')).focus();
      return;
    }
    if (command === 'add-damage') {
      const parts = attack.querySelector('.creature-damage-list');
      parts.insertAdjacentHTML('beforeend', damageRow({ dice: '', type: 'bludgeoning' }));
      fieldNamed('damageDice', parts.lastElementChild).focus();
    }
    if (command === 'remove-damage') {
      const part = button.closest('.creature-damage-part');
      fieldNamed('damageDice', part.nextElementSibling ?? part.previousElementSibling).focus();
      part.remove();
    }
    updateAttackControls();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(form);
    const name = fields.get('name').trim();
    if (!name) {
      feedback.textContent = 'Enter a creature name.';
      fieldNamed('name').focus();
      return;
    }
    try {
      const identity = { name, kind: fields.get('kind'), hidden: fields.has('hidden') };
      const input = readFields(fields);
      const creatureAppearance = readAppearance();
      if (editingActor) {
        const identityChanges = changedFields({ ...editingActor, hidden: Boolean(editingActor.hidden) }, identity);
        const appearanceChanges = changedFields(initialAppearance, creatureAppearance);
        const statChanges = changedFields(initialFields, input);
        if (statChanges.abilities) statChanges.abilities = changedFields(initialFields.abilities, input.abilities);
        if (!Object.keys(identityChanges).length && !Object.keys(appearanceChanges).length && !Object.keys(statChanges).length) {
          dialog.close();
          return;
        }
        if (Object.keys(statChanges).length) readCreatureStatBlock(statChanges, { template: selectedTemplate, catalog, previous: initialStats });
        const payload = { actorId: editingActor.id, ...identityChanges, statBlock: statChanges };
        if (Object.keys(appearanceChanges).length) payload.creatureAppearance = appearanceChanges;
        saving = true;
        if (await onSave(payload, form)) dialog.close();
        return;
      }
      const statBlock = readCreatureStatBlock(input, { template: selectedTemplate, catalog });
      draft = { ...identity, monsterId: selectedTemplate?.id, creatureAppearance, statBlock };
    } catch (error) {
      feedback.textContent = error.message;
      return;
    } finally { saving = false; }
    dialog.close();
    onReady();
  });

  return {
    show({ fresh = false, actor, section } = {}) {
      if (dialog.open || saving || actor?.kind === 'player') return;
      editingActor = actor;
      feedback.textContent = '';
      heading.textContent = actor ? `Edit ${actor.name}` : 'Create a creature';
      submit.textContent = actor ? 'Save changes' : 'Choose map tile';
      preview?.resetView();
      initialStats = actor ? creatureStatBlockForActor(actor, creatureTemplate(catalog, actor.monsterId)) : undefined;
      renderFields(actor ? { ...actor, statBlock: initialStats } : fresh ? undefined : draft ?? undefined, section === 'appearance');
      initialFields = actor ? readFields(new FormData(form)) : undefined;
      initialAppearance = actor ? readAppearance() : undefined;
      body.scrollTop = 0;
      dialog.showModal();
      if (section === 'appearance') fieldNamed('model').closest('catalog-picker').focus();
      else if (!actor) fieldNamed('monsterId').closest('catalog-picker').focus();
    },
    close() {
      if (dialog.open) dialog.close();
    },
    reset() {
      draft = null;
      if (dialog.open) dialog.close();
    },
    placement: () => draft && structuredClone(draft),
    snapshot: () => draft,
    renderPlacement() {
      if (!draft) return action('Create creature', 'creature-edit');
      const type = `${creatureRole(draft.kind)} · ${draft.statBlock.size} · ${title(draft.statBlock.creatureType)}${draft.hidden ? ' · Hidden' : ''}`;
      return `<div class="sheet-item creature-placement"><div><strong>${escape(draft.name)}</strong><small>${escape(type)}</small></div>
        ${action('Edit creature', 'creature-edit')}</div>`;
    },
  };
}

export function renderCreatureDetails(actor, { escape }) {
  const signed = value => value < 0 ? `−${Math.abs(value)}` : `+${value}`;
  const flying = flightSpeed(actor);
  const stats = [
    ['Creature type', actor.creatureType && title(actor.creatureType)], ['Size', actor.size],
    ['Challenge', actor.challenge == null ? '' : challengeLabel(actor.challenge)], ['Hit Dice', actor.hitDice],
    ['Senses', actor.senses], ['Flying speed', flying ? `${flying} ft` : ''], ['Swimming speed', actor.swimSpeed ? `${actor.swimSpeed} ft` : ''],
    ['Initiative', actor.sheetOverrides?.initiative == null ? '' : signed(actor.sheetOverrides.initiative)],
    ['Attacks per action', actor.attacksPerAction], ['Resistances', actor.resistances], ['Damage immunities', actor.immunities],
    ['Vulnerabilities', actor.vulnerabilities], ['Condition immunities', actor.conditionImmunities],
  ];
  const rows = stats.filter(([, value]) => Array.isArray(value) ? value.length : value).map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(Array.isArray(value) ? value.join(', ') : value)}</dd></div>`).join('');
  return `${rows ? `<dl class="sheet-facts">${rows}</dl>` : ''}
    ${actor.attacks?.length ? `<section class="sheet-section"><h3>Attacks</h3>${actor.attacks.map(attack => {
      const range = attack.longRange ? `${attack.range}/${attack.longRange}` : attack.range;
      const damage = attack.damage.map(part => `${part.dice} ${part.type}`).join(' + ');
      return `<div class="sheet-item"><div><strong>${escape(attack.name)}</strong><small>${escape(`${signed(attack.bonus)} to hit · ${range} ft · ${title(attack.mode)}`)}<br>${escape(damage)}</small></div></div>`;
    }).join('')}</section>` : ''}`;
}
