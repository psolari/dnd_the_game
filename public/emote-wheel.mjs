import { canEmote, emoteById, EMOTES } from './emotes.mjs';

export function createEmoteWheel(dialog, opener, run) {
  dialog.innerHTML = `<h2 id="emote-wheel-title" class="visually-hidden">Emote wheel</h2>
    <div class="emote-wheel">
      ${EMOTES.map(({ id, label, icon }, index) => {
        const angle = index * Math.PI / 4;
        const x = 50 + 35 * Math.sin(angle), y = 50 - 35 * Math.cos(angle);
        return `<button type="button" class="emote-choice" data-emote-id="${id}" style="--x:${x}%;--y:${y}%">
          <span aria-hidden="true">${icon}</span>${label}</button>`;
      }).join('')}
      <button type="button" class="emote-wheel-close" aria-label="Close emote wheel">Close</button>
    </div><p class="emote-feedback" role="status" data-form-feedback></p>`;
  const choices = [...dialog.querySelectorAll('[data-emote-id]')];
  let actor, busy = false;

  function syncChoices() {
    for (const button of choices) {
      const available = canEmote(actor, emoteById(button.dataset.emoteId));
      button.disabled = busy || !available;
      button.title = !available ? 'Stand on the ground to use this emote' : '';
    }
  }

  opener.addEventListener('click', () => {
    if (!canEmote(actor) || dialog.open) return;
    dialog.querySelector('[data-form-feedback]').textContent = '';
    dialog.showModal();
    choices.find(button => !button.disabled)?.focus();
  });

  dialog.addEventListener('keydown', event => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const available = choices.filter(button => !button.disabled);
    if (!available.length) return;
    event.preventDefault();
    const index = available.indexOf(event.target);
    const next = index < 0 ? 0 : (index + (event.key === 'ArrowRight' ? 1 : -1) + available.length) % available.length;
    available[next].focus();
  });

  dialog.addEventListener('click', async event => {
    if (event.target === dialog || event.target.closest('.emote-wheel-close')) return dialog.close();
    const button = event.target.closest('[data-emote-id]');
    if (!button || button.disabled || busy || !actor) return;
    const emoteId = button.dataset.emoteId;
    const actorId = actor.id;
    busy = true;
    syncChoices();
    try {
      if (await run('playEmote', { actorId, emoteId }, dialog) && dialog.open) dialog.close();
    } finally {
      busy = false;
      syncChoices();
      if (dialog.open && !button.disabled) button.focus();
    }
  });

  return {
    update(next) {
      if (dialog.open && (!canEmote(next) || next.id !== actor?.id || next.mapId !== actor?.mapId)) dialog.close();
      actor = next;
      opener.hidden = !actor;
      opener.disabled = !canEmote(actor);
      if (dialog.open || actor) syncChoices();
    },
  };
}
