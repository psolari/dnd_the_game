import { helpControl } from './context-help.mjs';
import { appendReviewControls } from './roll-review-controls.mjs';
// All healing and resource recovery happen on the server, after player confirmation.
export function createShortRestPanel(root, { run, confirmAction }) {
  root.innerHTML = '<div class="section-heading"><h2>Short rests</h2><span class="section-count" data-rest-count></span></div>'
    + '<details data-rest-grant hidden><summary>Grant a short rest</summary>'
    + '<p class="empty">Select characters that have finished resting in the story. No time advances automatically.</p>'
    + '<div data-rest-characters></div><button type="button" class="button compact" data-grant-rest>Grant selected</button>'
    + '<p class="empty" role="status" data-rest-feedback></p></details>'
    + '<div data-rest-cards class="short-rest-list" aria-live="polite"></div>';
  const find = selector => root.querySelector(selector);
  const grant = find('[data-rest-grant]');
  const recipients = find('[data-rest-characters]');
  const cards = find('[data-rest-cards]');
  const grantButton = find('[data-grant-rest]');
  const feedback = find('[data-rest-feedback]');
  let signature = null;
  let selectionSignature = null;
  let previousRole = null;
  let rows = [];
  let sending = false;
  const busy = new Set();

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function updateRecipients() {
    const eligible = rows.map(row => [row.actorId, row.name, row.blocked, row.rest?.status === 'pending']);
    const next = JSON.stringify(eligible);
    if (next === selectionSignature) return;
    selectionSignature = next;
    const selected = new Set([...recipients.querySelectorAll('input:checked')].map(input => input.value));
    recipients.replaceChildren();
    for (const [id, name, blocked, pending] of eligible) {
      const label = el('label', null, 'short-rest-checkbox');
      const input = el('input');
      input.type = 'checkbox';
      input.value = id;
      input.disabled = Boolean(blocked || pending);
      input.checked = !input.disabled && selected.has(id);
      label.append(input, document.createTextNode(name + (pending ? ' · Rest pending' : blocked ? ' · ' + blocked : '')));
      recipients.append(label);
    }
    if (!eligible.length) recipients.append(el('p', 'No active player characters.', 'empty'));
  }

  grantButton.addEventListener('click', async () => {
    if (sending) return;
    const actorIds = [...recipients.querySelectorAll('input:checked')].filter(input => !input.disabled).map(input => input.value);
    if (!actorIds.length) { feedback.textContent = 'Select at least one eligible character.'; return; }
    sending = true;
    grantButton.disabled = true;
    try {
      if (await run('grantShortRest', { actorIds })) {
        feedback.textContent = 'Short rest granted.';
        for (const input of recipients.querySelectorAll('input')) input.checked = false;
      }
    } finally {
      sending = false;
      grantButton.disabled = false;
    }
  });

  function controls(card, row, isDM) {
    const rest = row.rest;
    const pending = rest?.status === 'pending';
    const actionRow = el('div', null, 'short-rest-actions');
    function button(label, type, extra = {}, disabled = false, confirmation = false) {
      const node = el('button', label, 'button ghost compact');
      node.type = 'button';
      node.dataset.restId = rest.id;
      node.dataset.restDisabled = disabled ? 'true' : 'false';
      node.disabled = disabled || busy.has(rest.id);
      node.addEventListener('click', async () => {
        if (busy.has(rest.id) || disabled) return;
        busy.add(rest.id);
        const refreshButtons = () => {
          for (const candidate of cards.querySelectorAll('button')) {
            if (candidate.dataset.restId === rest.id) candidate.disabled = candidate.dataset.restDisabled === 'true' || busy.has(rest.id);
          }
        };
        refreshButtons();
        try {
          if (confirmation && !await confirmAction('Cancel this short rest?', 'Cancel rest', 'Already spent Hit Dice and healing are retained; any reserved die is lost without healing and no further resources recover.')) return;
          if (extra.decision === 'reroll' && !await confirmAction('Spend Heroic Inspiration?', 'Reroll die', 'The replacement die must be used, even if it is worse.')) return;
          await run(type, { actorId: row.actorId, restId: rest.id, expectedSpent: rest.spent, ...extra });
        } finally {
          busy.delete(rest.id);
          refreshButtons();
        }
      });
      actionRow.append(node);
    }
    if (pending) button('Cancel rest', isDM ? 'cancelShortRest' : 'endOwnShortRest', {}, false, true);
    if (pending && row.review) {
      appendReviewControls(card, row.review, isDM, (label, payload, disabled) =>
        button(label, 'decideShortRestDie', payload, Boolean(row.blocked || disabled)));
    } else if (pending && !isDM) {
      for (const pool of row.pools) {
        button('Spend d' + pool.sides, 'spendShortRestDie', { sides: pool.sides, ...(row.canReview ? { reviewInspiration: true } : {}) },
          Boolean(row.blocked || row.hp >= row.maxHp || !pool.remaining));
      }
      button('Finish short rest', 'finishShortRest', {}, Boolean(row.blocked));
    }
    if (actionRow.children.length) card.append(actionRow);
  }

  function renderRows(isDM) {
    const visible = isDM ? rows.filter(row => row.rest?.status === 'pending') : rows;
    const next = JSON.stringify([isDM, visible]);
    if (next === signature) return;
    signature = next;
    cards.replaceChildren();
    find('[data-rest-count]').textContent = isDM ? (visible.length ? visible.length + ' pending' : '') : '';
    if (isDM && !visible.length) cards.append(el('p', 'No pending short rests.', 'empty'));
    for (const row of visible) {
      const card = el('div', null, 'short-rest-card');
      const rest = row.rest;
      card.append(el('strong', isDM ? row.name : 'Hit Dice'));
      card.append(el('p', 'HP ' + row.hp + '/' + row.maxHp, 'empty'));
      card.append(el('p', row.pools.map(pool => 'd' + pool.sides + ': ' + pool.remaining + '/' + pool.max).join(' · ') || 'No Hit Dice', 'short-rest-pools'));
      if (rest?.status === 'pending') {
        card.append(el('p', 'Rest in progress · ' + rest.spent + ' dice spent · ' + rest.healed + ' HP recovered', 'empty'));
        if (row.blocked) card.append(el('p', row.blocked, 'empty'));
        if (row.pact) card.append(el('p', 'Pact Magic: ' + row.pact.current + '/' + row.pact.max + ' (refills on finish)', 'empty'));
        for (const resource of row.resources) card.append(el('p', resource.name + ': ' + resource.current + '/' + resource.max
          + ' (' + (resource.shortRestRecovery === 'one' ? 'recover one' : 'refill') + ' on finish)', 'empty'));
        if (!isDM) card.append(helpControl('spending Hit Dice', 'Spend dice one at a time if needed, then finish to recover eligible resources. You can finish without spending dice.'));
        controls(card, row, isDM);
      } else if (rest?.status === 'completed') {
        card.append(el('p', 'Short rest completed · ' + rest.healed + ' HP recovered', 'empty'));
      } else if (rest?.status === 'cancelled') {
        card.append(el('p', 'Short rest cancelled.', 'empty'));
      } else {
        card.append(helpControl('starting a short rest', 'Complete a short rest in the story, then start here.'));
      }
      if (!isDM && rest?.status !== 'pending') {
        const start = el('button', 'Start short rest', 'button compact');
        start.type = 'button'; start.disabled = Boolean(row.blocked);
        start.addEventListener('click', async () => {
          if (start.disabled) return;
          start.disabled = true;
          try {
            if (await confirmAction('Start a short rest?', 'Start rest', 'Only start after your character has rested in the story. No game time advances automatically.')) await run('startShortRest', { actorId: row.actorId });
          } finally { start.disabled = Boolean(row.blocked); }
        });
        if (row.blocked) card.append(el('p', row.blocked, 'empty'));
        card.append(start);
      }
      cards.append(card);
    }
  }

  return {
    update(view) {
      const role = view?.previewActorId ? null : view?.role ?? null;
      const isDM = role === 'dm';
      rows = role ? view.shortRests ?? [] : [];
      if (role !== previousRole) {
        previousRole = role;
        grant.open = false;
        feedback.textContent = '';
        recipients.replaceChildren();
        signature = selectionSignature = null;
      }
      root.hidden = role !== 'player' || !rows.length;
      grant.hidden = true;
      if (isDM) updateRecipients();
      renderRows(isDM);
    },
  };
}
