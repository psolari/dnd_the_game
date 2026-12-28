import { helpIcon } from './context-help.mjs';
import { isPuzzleSwitch } from './prop-mechanics.mjs';
import { propType } from './prop-catalog.mjs';
import { configureTrigger, TRIGGER_CONDITION_FIELDS, triggerActionsFor } from './trigger-schema.mjs';

const events = [
  ['', 'Off'], ['use', 'When used'], ['enter', 'When a creature enters'], ['leave', 'When a creature leaves'],
  ['place', 'When the correct item is placed'], ['sequence', 'When a switch sequence is solved'], ['destroy', 'When the object is destroyed'], ['rotate', 'When the dial reaches its activation position'],
];
const resets = [['auto', 'Repeat automatically'], ['manual', 'DM resets after firing'], ['once', 'Fire once']];
const statuses = {
  disabled: 'This trigger is off.',
  fired: 'This trigger has already fired.',
  destroyed: 'The source is destroyed.',
  disarmed: 'The source trap is disarmed.',
  pending: 'This trigger has delayed effects waiting on the live scene.',
  'condition-failed': 'The condition does not pass.',
  'queue-full': 'The live queue has no space for a delayed trigger.',
  'needs-sequence': 'Choose and save an ordered switch sequence.',
  'sequence-completed': 'This switch sequence is already solved. Reset it before testing another attempt.',
  'wrong-switch': 'The wrong switch resets progress.',
  activated: 'The trigger activates.',
  'no-effect': 'The trigger activates no effects in this setup.',
};
const emptyEffect = () => ({ targetId: '', action: '', delay: 0 });
const label = id => ({ ignite: 'Light', 'release-hazard': 'Release environmental attack', 'reveal-mimic': 'Reveal disguised creature' })[id]
  ?? (id ? id[0].toUpperCase() + id.slice(1) : '');

export function createTriggerEditor(dialog, prompt, { getContext, activatePick, run, simulate, notice, escape }) {
  let edit;
  let picking;

  function context() {
    const current = getContext();
    const source = current?.map.objects?.find(object => object.id === edit?.objectId);
    return current?.map.id === edit?.mapId && source ? { ...current, source } : null;
  }

  function close() {
    picking = null;
    edit = null;
    prompt.hidden = true;
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
  }

  function open(map, source) {
    edit = {
      mapId: map.id, objectId: source.id, event: source.trigger?.event ?? '', reset: source.trigger?.reset ?? 'auto',
      effects: structuredClone(source.trigger?.effects ?? [emptyEffect()]),
      condition: structuredClone(source.trigger?.condition ?? { targetId: '', field: 'open', value: true }),
      order: [...(source.switchPuzzle?.order ?? ['', ''])],
      failures: structuredClone(source.switchPuzzle?.failureEffects ?? []),
      result: '',
    };
    render();
    dialog.showModal();
  }

  function options(values, selected) {
    return values.map(([id, name]) => `<option value="${escape(id)}"${id === selected ? ' selected' : ''}>${escape(name)}</option>`).join('');
  }

  function field(name, control) {
    return `<label class="field"><span>${name}</span>${control}</label>`;
  }

  function command(text, id, attrs = '') {
    return `<button type="button" class="button ghost compact" data-trigger-command="${id}" ${attrs}>${text}</button>`;
  }

  function roster(key) {
    const current = context();
    if (!current) return [];
    const { map, source, actors } = current;
    const objects = map.objects ?? [];
    if (key === 'condition') return objects;
    if (key === 'order') return objects.filter(isPuzzleSwitch);
    return [...objects, ...actors.filter(actor => actor.kind !== 'player' && actor.mapId === map.id)]
      .filter(target => target.id !== source.id);
  }

  function targetField(key, index, selected) {
    const groups = new Map();
    for (const target of roster(key)) {
      const category = propType(target.type)?.category ?? 'Creatures';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push([target.id, `${target.name} · ${target.x + 1}, ${target.y + 1}`]);
    }
    const picker = `<select data-trigger-field="target" data-group="${key}" data-index="${index}">
      ${options([['', 'Choose target']], selected)}
      ${[...groups].map(([group, entries]) => `<optgroup label="${escape(group)}">${options(entries, selected)}</optgroup>`).join('')}</select>`;
    return `<div class="trigger-target-picker">${field(key === 'order' ? 'Lever or dial' : key === 'condition' ? 'Object to check' : 'Target', picker)}
      ${command('Pick on map', 'pick', `data-group="${key}" data-index="${index}" ${groups.size ? '' : 'disabled'}`)}</div>`;
  }

  function rowControls(key, index, count) {
    const attrs = `data-group="${key}" data-index="${index}"`;
    const row = ({ order: 'switch ', effects: 'effect ', failures: 'wrong-switch effect ' })[key] + (index + 1);
    return `<div class="trigger-row-controls">
      ${command('↑', 'up', `${attrs} aria-label="Move ${row} up" ${index === 0 ? 'disabled' : ''}`)}
      ${command('↓', 'down', `${attrs} aria-label="Move ${row} down" ${index === count - 1 ? 'disabled' : ''}`)}
      ${command('Remove', 'remove', `${attrs} aria-label="Remove ${row}"`)}</div>`;
  }

  function effectsList(key) {
    const list = edit[key];
    const targets = roster(key);
    let elapsed = 0;
    return `<ol class="trigger-flow-rows">${list.map((effect, index) => {
      elapsed += effect.delay ?? 0;
      const applicable = triggerActionsFor(targets.find(target => target.id === effect.targetId));
      const heading = key === 'effects'
        ? `Effect ${index + 1} · <span data-trigger-time>${elapsed ? 'DM step ' + elapsed : 'Immediate'}</span>`
        : `Wrong-switch effect ${index + 1}`;
      return `<li class="trigger-flow-card"><div class="trigger-flow-head"><strong>${heading}</strong>${rowControls(key, index, list.length)}</div>
        ${targetField(key, index, effect.targetId)}
        <div class="form-grid">${field('Action', `<select data-trigger-field="action" data-group="${key}" data-index="${index}" ${applicable.length ? '' : 'disabled'}>
          ${options([['', 'Choose action'], ...applicable.map(id => [id, label(id)])], effect.action)}</select>`)}
        ${key === 'effects' ? field('Wait after previous effect (DM steps)', `<input type="number" min="0" max="20" step="1" data-trigger-field="delay" data-index="${index}" value="${effect.delay ?? 0}">`) : ''}</div>
      </li>`;
    }).join('')}</ol>
    ${command(key === 'effects' ? 'Add effect' : 'Add wrong-switch effect', 'add', `data-group="${key}" ${list.length >= 8 ? 'disabled' : ''}`)}`;
  }

  function render() {
    const current = context();
    if (!current) { close(); return; }
    const { source } = current;
    const sequence = edit.event === 'sequence';
    const scroll = dialog.querySelector('.trigger-editor-body')?.scrollTop ?? 0;
    dialog.innerHTML = `
      <div class="dialog-heading"><div><h2 id="trigger-editor-title">Trigger editor</h2><small>${escape(source.name)}</small></div>
        ${command('Close', 'close')}</div>
      <div class="trigger-editor-body form-stack">
        <section class="trigger-flow-section">
          <h3>Event</h3>
          ${field('When it fires', `<select data-trigger-field="event">${options(events.filter(([id]) => id !== 'rotate' || source.mechanism), edit.event)}</select>`)}
          ${edit.event === 'destroy' ? helpIcon('triggering destruction', 'Enable durability on the source to let it fire when reduced to 0 HP.') : ''}
          ${edit.event === 'place' ? helpIcon('placement triggers', 'Set the required item in the object’s Puzzle logic. The test assumes the correct item was placed.') : ''}
        </section>
        ${sequence ? `<section class="trigger-flow-section">
          <h3>Switch sequence</h3>
          ${helpIcon('switch order', 'Choose 2–8 distinct levers or dials in the order they must be operated.')}
          ${source.switchPuzzle ? `<p class="empty">Live sequence · ${source.switchPuzzle.completed ? 'Solved'
            : (source.switchPuzzle.progress ?? 0) + ' of ' + source.switchPuzzle.order.length + ' correct switches'}</p>` : ''}
          <ol class="trigger-flow-rows">${edit.order.map((id, index) => `<li class="trigger-flow-card">
            <div class="trigger-flow-head"><strong>Switch ${index + 1}</strong>${rowControls('order', index, edit.order.length)}</div>
            ${targetField('order', index, id)}</li>`).join('')}</ol>
          ${command('Add switch', 'add', `data-group="order" ${edit.order.length >= 8 ? 'disabled' : ''}`)}
          <h4>Wrong-switch effects</h4>${effectsList('failures')}
        </section>` : ''}
        ${edit.event ? `<section class="trigger-flow-section">
          <h3>Condition <small>Optional</small></h3>
          ${targetField('condition', 0, edit.condition.targetId)}
          ${edit.condition.targetId ? `<div class="form-grid">
            ${field('Property', `<select data-trigger-field="condition-field">${options(TRIGGER_CONDITION_FIELDS.map(id => [id, label(id)]), edit.condition.field)}</select>`)}
            ${field('Required value', `<select data-trigger-field="condition-value">${options([['true', 'True'], ['false', 'False']], String(edit.condition.value))}</select>`)}</div>` : ''}
        </section>
        <section class="trigger-flow-section"><h3>Effects in order</h3>${effectsList('effects')}</section>
        <section class="trigger-flow-section"><h3>Reset</h3>
          ${field('After it fires', `<select data-trigger-field="reset">${options(resets, edit.reset)}</select>`)}
          ${source.switchPuzzle || source.placementPuzzle ? command('Reset live puzzle', 'reset-puzzle')
            : source.trigger?.reset === 'manual' && source.triggerFired ? command('Reset live trigger', 'reset-trigger') : ''}
        </section>` : ''}
        <div class="trigger-test-result" role="status" ${edit.result ? '' : 'hidden'}>${escape(edit.result)}</div>
      </div>
      <footer class="trigger-editor-actions"><p role="alert" data-form-feedback></p>${command('Test draft', 'test')}${sequence ? command('Test wrong switch', 'test-wrong') : ''}
        <button type="button" class="button primary compact" data-trigger-command="save">Save trigger</button>
      </footer>`;
    dialog.querySelector('.trigger-editor-body').scrollTop = scroll;
  }

  function setResult(message) {
    edit.result = message;
    const output = dialog.querySelector('.trigger-test-result');
    if (!output) return;
    output.textContent = message;
    output.hidden = !message;
    if (message) output.scrollIntoView({ block: 'nearest' });
  }

  function setTarget(key, index, id) {
    if (key === 'condition') edit.condition.targetId = id;
    else if (key === 'order') edit.order[index] = id;
    else {
      const effect = edit[key][index];
      effect.targetId = id;
      const choices = triggerActionsFor(roster(key).find(target => target.id === id));
      if (!choices.includes(effect.action)) effect.action = choices[0] ?? '';
    }
    edit.result = '';
  }

  function payload({ map, source, actors }) {
    const condition = edit.condition.targetId ? edit.condition : undefined;
    const trigger = configureTrigger(map, source, edit.event ? {
      event: edit.event, reset: edit.reset, condition, effects: edit.effects,
    } : null, actors);
    const data = { mapId: map.id, objectId: source.id, trigger };
    if (trigger?.event === 'sequence') {
      const levers = roster('order');
      if (edit.order.length < 2 || new Set(edit.order).size !== edit.order.length
        || edit.order.some(id => !levers.some(lever => lever.id === id))) throw new Error('Choose 2–8 distinct levers or dials.');
      const failureEffects = edit.failures.length ? configureTrigger(map, source, {
        event: 'use', reset: 'auto', effects: edit.failures,
      }, actors).effects : [];
      data.sequence = { order: edit.order, failureEffects };
    }
    return data;
  }

  function describe(result, { map, actors }) {
    const names = new Map([...(map.objects ?? []), ...actors].map(target => [target.id, target.name]));
    return [statuses[result.status], ...result.switches.map(({ id, status }) =>
      `${names.get(id) ?? 'Switch'} · ${({ progress: 'correct', success: 'completed sequence', failure: 'wrong switch' })[status]}`),
    ...result.steps.map(({ step, targetId, action, accepted }) =>
      `${step ? 'DM step ' + step : 'Immediate'} · ${label(action)} ${names.get(targetId) ?? 'target'} · ${accepted ? 'Accepted' : 'Blocked or unavailable'}`),
    ].join('\n');
  }

  function endPick(id) {
    if (!picking || !context()) return false;
    const { key, index } = picking;
    if (id && !roster(key).some(target => target.id === id)) {
      notice(key === 'order' ? 'Pick a lever or dial on this floor.' : 'Choose an eligible object or creature on this floor.', true);
      return true;
    }
    if (id) setTarget(key, index, id);
    picking = null;
    prompt.hidden = true;
    render();
    dialog.showModal();
    dialog.querySelector(`[data-trigger-field="target"][data-group="${key}"][data-index="${index}"]`)?.focus();
    return true;
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('change', event => {
    const input = event.target;
    const { triggerField, group } = input.dataset;
    const index = Number(input.dataset.index);
    if (!edit || !triggerField) return;
    setResult('');
    if (triggerField === 'target') {
      setTarget(group, index, input.value);
      render();
      dialog.querySelector(`[data-trigger-field="target"][data-group="${group}"][data-index="${index}"]`)?.focus();
    } else if (triggerField === 'event') {
      edit.event = input.value;
      render();
      dialog.querySelector('[data-trigger-field="event"]')?.focus();
    } else if (triggerField === 'reset') edit.reset = input.value;
    else if (triggerField === 'condition-field') edit.condition.field = input.value;
    else if (triggerField === 'condition-value') edit.condition.value = input.value === 'true';
    else if (triggerField === 'action') edit[group][index].action = input.value;
    else if (triggerField === 'delay') {
      edit.effects[index].delay = input.value === '' ? 0 : Number(input.value);
      let elapsed = 0;
      [...dialog.querySelectorAll('[data-trigger-time]')].forEach((output, step) => {
        elapsed += edit.effects[step].delay ?? 0;
        output.textContent = elapsed ? 'DM step ' + elapsed : 'Immediate';
      });
    }
  });

  dialog.addEventListener('click', async event => {
    const button = event.target.closest('[data-trigger-command]');
    if (!button || !edit) return;
    const { triggerCommand: cmd, group } = button.dataset;
    const index = Number(button.dataset.index);
    if (cmd === 'close') return close();
    const current = context();
    if (!current || edit.busy) return;
    if (cmd === 'pick') {
      picking = { key: group, index };
      dialog.close();
      prompt.querySelector('strong').textContent = group === 'order' ? 'Choose a switch' : 'Choose a trigger target';
      prompt.hidden = false;
      activatePick();
      return;
    }
    if (group) {
      const list = edit[group];
      if (cmd === 'add') list.push(group === 'order' ? '' : emptyEffect());
      if (cmd === 'remove') list.splice(index, 1);
      if (cmd === 'up' || cmd === 'down') {
        const destination = index + (cmd === 'up' ? -1 : 1);
        [list[index], list[destination]] = [list[destination], list[index]];
      }
      edit.result = '';
      render();
      const focusIndex = cmd === 'add' ? list.length - 1
        : Math.min(list.length - 1, index + (({ up: -1, down: 1 })[cmd] ?? 0));
      const nextFocus = dialog.querySelector(`[data-trigger-field="target"][data-group="${group}"][data-index="${focusIndex}"]`)
        ?? dialog.querySelector(`[data-trigger-command="add"][data-group="${group}"]`);
      nextFocus?.focus();
      return;
    }
    const active = edit;
    active.busy = true;
    dialog.querySelector('.trigger-editor-body').inert = true;
    button.disabled = true;
    try {
      if (cmd === 'reset-puzzle' || cmd === 'reset-trigger') {
        const action = cmd === 'reset-puzzle' ? 'resetPuzzle' : 'resetObjectTrigger';
        if (await run(action, { mapId: active.mapId, objectId: active.objectId }, dialog) && edit === active) {
          edit.result = 'The live mechanism has been reset.';
          render();
        }
      } else if (cmd === 'save') {
        if (await run('updateObject', payload(current), dialog) && edit === active) close();
      } else {
        const result = await simulate({ ...payload(current), wrongSwitch: cmd === 'test-wrong' });
        if (edit === active) setResult(describe(result, current));
      }
    } catch (error) {
      if (edit === active) setResult(error.message);
    } finally {
      active.busy = false;
      button.disabled = false;
      const body = dialog.querySelector('.trigger-editor-body');
      if (edit === active && body) body.inert = false;
    }
  });

  prompt.querySelector('button').addEventListener('click', () => endPick());
  return { open, update() { if (edit && !context()) close(); }, endPick, get picking() { return Boolean(picking); } };
}
