import { helpControl } from './context-help.mjs';
import { appendReviewControls } from './roll-review-controls.mjs';

export function createShortRestPanel(root, { run, confirmAction }) {
  let signature;
  const busy = new Set();

  function element(tag, text, className) {
    const node = root.ownerDocument.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function refreshButtons(actorId) {
    for (const button of root.querySelectorAll('button[data-rest-actor]')) {
      if (button.dataset.restActor === actorId) {
        button.disabled = button.dataset.blocked === 'true' || busy.has(actorId);
      }
    }
  }

  function action(row, label, type, payload, blocked, confirmation) {
    const button = element('button', label, 'button ghost compact');
    button.type = 'button';
    button.dataset.restActor = row.actorId;
    button.dataset.blocked = String(Boolean(blocked));
    button.disabled = Boolean(blocked) || busy.has(row.actorId);
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      busy.add(row.actorId);
      refreshButtons(row.actorId);
      try {
        if (confirmation && !await confirmAction(...confirmation)) return;
        await run(type, { actorId: row.actorId, ...payload });
      } finally {
        busy.delete(row.actorId);
        refreshButtons(row.actorId);
      }
    });
    return button;
  }

  function pendingCard(row, blocked) {
    const { rest } = row;
    const card = element('div', '', 'short-rest-card');
    card.append(element('strong', 'Short rest in progress'),
      element('p', 'HP ' + row.hp + '/' + row.maxHp, 'empty'),
      element('p', row.pools.map(pool => 'd' + pool.sides + ': ' + pool.remaining + '/' + pool.max).join(' · ') || 'No Hit Dice', 'short-rest-pools'),
      element('p', rest.spent + ' dice spent · ' + rest.healed + ' HP recovered', 'empty'));
    if (row.pact) card.append(element('p', 'Pact Magic: ' + row.pact.current + '/' + row.pact.max + ' (refills on finish)', 'empty'));
    for (const resource of row.resources) card.append(element('p', resource.name + ': ' + resource.current + '/' + resource.max
      + ' (' + (resource.shortRestRecovery === 'one' ? 'recover one' : 'refill') + ' on finish)', 'empty'));
    const controls = element('div', '', 'short-rest-actions');
    const payload = { restId: rest.id, expectedSpent: rest.spent };
    if (row.review) {
      appendReviewControls(card, row.review, false, (label, decision, disabled) =>
        controls.append(action(row, label, 'decideShortRestDie', { ...payload, ...decision }, blocked || disabled,
          decision.decision === 'reroll' ? ['Spend Heroic Inspiration?', 'Reroll die', 'The replacement die must be used, even if it is worse.'] : null)));
    } else {
      card.append(helpControl('spending Hit Dice', 'Choose an available Hit Die to roll it. You can finish without spending any dice.'));
      for (const pool of row.pools) {
        controls.append(action(row, 'Spend d' + pool.sides, 'spendShortRestDie',
          { ...payload, sides: pool.sides, ...(row.canReview ? { reviewInspiration: true } : {}) },
          blocked || row.hp >= row.maxHp || !pool.remaining));
      }
      controls.append(action(row, 'Finish short rest', 'finishShortRest', payload, blocked));
    }
    controls.append(action(row, 'Cancel rest', 'endOwnShortRest', payload, false,
      ['Cancel this short rest?', 'Cancel rest', 'Already spent Hit Dice and healing are retained; any reserved die is lost without healing and no further resources recover.']));
    card.append(controls);
    return card;
  }

  return {
    update(view, onSheet) {
      const row = view?.role === 'player' && !view.spectator && view.shortRests?.find(entry => entry.actorId === view.characterId);
      const pending = row?.rest?.status === 'pending';
      root.hidden = !row || (!onSheet && !pending);
      const next = JSON.stringify([row, Boolean(onSheet), view?.gamePaused]);
      if (next === signature) return;
      signature = next;
      root.replaceChildren();
      if (root.hidden) return;
      const blocked = row.blocked || (view.gamePaused ? 'Gameplay is paused.' : '');
      if (onSheet) {
        const launchers = element('div', '', 'sheet-rest-actions');
        launchers.append(
          action(row, 'Short Rest', 'startShortRest', {}, pending || blocked,
            ['Start a short rest?', 'Start rest', 'Start after your character has rested in the story.']),
          action(row, 'Long Rest', 'rest', {}, blocked || row.review,
            ['Complete a long rest?', 'Long rest', pending
              ? 'This ends the short rest in progress. Only proceed when the table has agreed a long rest has elapsed.'
              : 'Restore your character’s rest resources. Only proceed when the table has agreed a long rest has elapsed.']),
        );
        root.append(launchers);
      }
      if (blocked) root.append(element('p', blocked, 'empty'));
      if (pending) root.append(pendingCard(row, blocked));
      else if (row.rest?.status === 'completed') {
        root.append(element('p', 'Short rest completed · ' + row.rest.healed + ' HP recovered', 'empty'));
      } else if (row.rest?.status === 'cancelled') {
        root.append(element('p', 'Short rest cancelled.', 'empty'));
      }
    },
  };
}
