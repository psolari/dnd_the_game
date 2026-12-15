import { COVER_BONUSES, COVER_LABELS } from './cover.mjs';

export function createCoverPreview(panel, request) {
  const picker = panel.querySelector('select');
  const readout = panel.querySelector('output');
  let scope, signature, optionsKey, controller;

  async function refresh() {
    controller?.abort();
    readout.textContent = '';
    if (!scope || !panel.open || !picker.value) return;
    const input = new URLSearchParams({ actorId: scope.actorId, targetId: picker.value });
    if (scope.attackId) input.set('attackId', scope.attackId);
    if (scope.spellId) input.set('spellId', scope.spellId);
    const pending = new AbortController();
    controller = pending;
    readout.textContent = 'Checking cover…';
    try {
      const result = await request(`/api/attack-cover?${input}`, { signal: pending.signal });
      if (pending.signal.aborted) return;
      const bonus = COVER_BONUSES[result.cover];
      const effect = result.dexterity ? 'Spell' : 'Attack';
      const defense = result.dexterity ? 'DEX save' : 'AC';
      readout.textContent = result.range ? `Out of range · ${result.range} ft`
        : COVER_LABELS[result.cover] + (result.cover === 'total' ? ` · ${effect} blocked`
          : result.ignored ? ' · This spell ignores the bonus' : bonus ? ` · +${bonus} ${defense}` : '');
    } catch (error) {
      if (!pending.signal.aborted) readout.textContent = error.message;
    }
  }

  panel.addEventListener('toggle', refresh);
  picker.addEventListener('change', refresh);
  return {
    update(next) {
      panel.hidden = !next;
      if (!next || (scope && scope.actorId !== next.actorId)) panel.open = false;
      scope = next;
      const key = JSON.stringify(next);
      if (key === signature) return;
      signature = key;

      const choices = JSON.stringify(next?.targets);
      if (choices !== optionsKey) {
        optionsKey = choices;
        const previous = picker.value;
        picker.replaceChildren(new Option('Choose a target', ''), ...(next?.targets ?? []).map(({ name, id }) => new Option(name, id)));
        if (next?.targets.some(target => target.id === previous)) picker.value = previous;
      }
      refresh();
    },
  };
}
