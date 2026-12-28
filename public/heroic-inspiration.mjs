import { helpControl } from './context-help.mjs';
// Decisions are explicit, and the server validates ownership, eligibility and dice.
export function createInspirationPanel(root, { run, confirmAction }) {
  root.innerHTML = '<div class="section-heading"><h2>Heroic Inspiration</h2></div>'
    + '<details data-inspiration-dm hidden><summary>Award Inspiration</summary><div data-inspiration-awards class="inspiration-list"></div></details>'
    + '<div data-inspiration-player class="inspiration-list" aria-live="polite"></div>';
  const dm = root.querySelector('[data-inspiration-dm]');
  const awards = root.querySelector('[data-inspiration-awards]');
  const player = root.querySelector('[data-inspiration-player]');
  const busy = new Set();
  let signature = null, previousRole = null;
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function action(container, label, type, payload, key, confirmation, disabled = false) {
    const button = el('button', label, 'button ghost compact');
    button.type = 'button';
    button.dataset.inspirationKey = key;
    button.dataset.inspirationDisabled = disabled ? 'true' : 'false';
    button.disabled = disabled || busy.has(key);
    button.addEventListener('click', async () => {
      if (busy.has(key) || disabled) return;
      busy.add(key);
      function refresh() {
        for (const candidate of root.querySelectorAll('button')) {
          if (candidate.dataset.inspirationKey === key) candidate.disabled = candidate.dataset.inspirationDisabled === 'true' || busy.has(key);
        }
      }
      refresh();
      try {
        if (confirmation && !await confirmAction(...confirmation)) return;
        await run(type, payload);
      } finally { busy.delete(key); refresh(); }
    });
    container.append(button);
  }
  return { update(view) {
    const role = view?.previewActorId ? null : view?.role ?? null;
    const rows = role ? view.inspiration ?? [] : [];
    root.hidden = role !== 'player' || !rows.length;
    dm.hidden = true;
    if (role !== previousRole) { dm.open = false; previousRole = role; signature = null; }
    const next = JSON.stringify([role, rows, Boolean(view?.gameplayReview?.waiting)]);
    if (next === signature) return;
    signature = next;
    awards.replaceChildren(); player.replaceChildren();
    if (role === 'dm') {
      if (!rows.length) awards.append(el('p', 'No active player characters.', 'empty'));
      for (const row of rows) {
        const card = el('div', null, 'inspiration-card');
        card.append(el('strong', row.name));
        card.append(el('p', row.available ? 'Available · 1/1' : 'Not available · 0/1', 'empty'));
        if (row.extraAward) card.append(el('p', 'Additional award awaiting redirection.', 'empty'));
        action(card, row.available ? 'Give additional award' : 'Award Inspiration', 'awardInspiration', { actorId: row.actorId }, row.actorId,
          row.available ? ['Give an additional award?', 'Award', 'The player can redirect this new award to another character without Inspiration, or decline it.'] : null, row.extraAward);
        awards.append(card);
      }
      return;
    }
    const row = rows[0];
    if (!row) return;
    player.append(el('p', row.available ? 'Available · 1/1' : 'Not available · 0/1', 'inspiration-status'));
    action(player, row.reviewGameplayDice ? 'Automated dice review: On' : 'Automated dice review: Off', 'setGameplayReviewPreference',
      { enabled: !row.reviewGameplayDice }, row.actorId, null, Boolean(view?.gameplayReview?.waiting));
    player.append(helpControl('automated dice review', 'When enabled, gameplay dice pause for a decision while you have Inspiration. Off by default.'));
    if (row.awardId) {
      const card = el('div', null, 'inspiration-card');
      card.append(el('strong', 'Additional award'));
      card.append(el('p', 'You already received Inspiration. Redirect the new award to an eligible character, or decline it.', 'empty'));
      for (const target of row.recipients ?? []) {
        action(card, 'Give to ' + target.name, 'redirectInspiration', { actorId: row.actorId, awardId: row.awardId, targetId: target.actorId }, row.awardId);
      }
      action(card, 'Decline additional award', 'redirectInspiration', { actorId: row.actorId, awardId: row.awardId }, row.awardId);
      player.append(card);
    }
    if (row.roll) {
      const card = el('div', null, 'inspiration-card');
      card.append(el('strong', row.roll.label + ' · ' + row.roll.total));
      card.append(el('p', 'Reroll one die before continuing or keep the original. The replacement is mandatory, even if worse.', 'empty'));
      const choices = el('div', null, 'inspiration-choices');
      for (const choice of row.roll.choices) {
        action(choices, 'd' + choice.sides + ': ' + choice.face + ' · die ' + (choice.index + 1),
          'rerollInspiration', { actorId: row.actorId, rollId: row.roll.id, group: choice.group, index: choice.index }, row.roll.id,
          ['Spend Heroic Inspiration?', 'Reroll die', 'Only this die is rerolled, and the new face must be used.'], Boolean(row.awardId));
      }
      card.append(choices);
      action(card, 'Keep original roll', 'dismissInspirationRoll', { actorId: row.actorId, rollId: row.roll.id }, row.roll.id);
      player.append(card);
    } else if (row.available) player.append(helpControl('using Heroic Inspiration', 'Use after voluntary dice or sheet checks, review requested rolls and Hit Dice in their panels, or enable automated dice review for gameplay rolls.'));
  }};
}
