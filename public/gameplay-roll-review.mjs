// Persistent, non-modal controls so a player can resolve the dice while still
// seeing the board and can resolve an extra Inspiration award in the side rail.
export function createGameplayReviewPanel(root, { run, confirmAction }) {
  let signature = null;
  const busy = new Set();
  const el = (tag, value, className) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  return { update(view) {
    const review = view?.previewActorId ? null : view?.gameplayReview;
    root.hidden = !review?.waiting;
    const next = JSON.stringify(review ?? null);
    if (signature === next) return;
    signature = next;
    root.replaceChildren();
    if (!review?.waiting) return;
    root.append(el('strong', review.saveChoice ? 'Unarmed manoeuvre · Saving throw' : review.bardic ? 'Bardic Inspiration · Failed D20 Test' : 'Inspiration · Roll decision'));
    if (!review.id) {
      root.append(el('p', 'Waiting for a player to finish a dice decision. The DM can keep the roll or cancel the action.', 'empty'));
      return;
    }
    root.append(el('p', (review.actorName ? review.actorName + ' · ' : '') + review.label + (review.saveChoice ? '' : ' · ' + review.total)));
    root.append(el('p', 'Gameplay is paused until the decision is complete. Only the final result is applied.', 'empty'));
    const choices = el('div', null, 'inspiration-choices');
    const payload = { transactionId: review.id, decisionId: review.decisionId };
    function button(label, type, extra, confirmation = null, disabled = false) {
      const node = el('button', label, 'button ghost compact');
      node.type = 'button';
      node.dataset.decisionId = review.decisionId;
      node.dataset.disabled = String(disabled);
      node.disabled = disabled || busy.has(review.decisionId);
      const refresh = () => {
        for (const item of root.querySelectorAll('button')) {
          if (item.dataset.decisionId === review.decisionId) item.disabled = item.dataset.disabled === 'true' || busy.has(review.decisionId);
        }
      };
      node.addEventListener('click', async () => {
        if (disabled || busy.has(review.decisionId)) return;
        busy.add(review.decisionId); refresh();
        try {
          if (confirmation && !await confirmAction(...confirmation)) return;
          await run(type, { ...payload, ...extra });
        } finally { busy.delete(review.decisionId); refresh(); }
      });
      choices.append(node);
    }
    if (review.saveChoice) {
      button('Strength save','decideGameplayRoll',{decision:'str'});
      button('Dexterity save','decideGameplayRoll',{decision:'dex'});
      if(review.director)button('Cancel action','cancelGameplayRoll',{},['Cancel manoeuvre?','Cancel action','No attack will be spent.']);
      root.append(choices);return;
    }
    button(review.director ? 'Keep original for player' : 'Keep original', 'decideGameplayRoll', { decision: 'keep' });
    if (review.director) {
      button('Cancel action', 'cancelGameplayRoll', {},
        ['Cancel pending action?', 'Cancel action', 'The uncommitted action, its rolls and any uncommitted Inspiration expenditure will be discarded.']);
    } else {
      if (review.bardic) button('Spend Bardic Inspiration (d' + review.bardic + ')', 'decideGameplayRoll', { decision: 'bardic' }, ['Spend Bardic Inspiration?', 'Roll die', 'Add this die to the failed D20 Test.'], !review.canBardic);
      for (const die of review.choices) {
        button('Reroll d' + die.sides + ': ' + die.face + ' · die ' + (die.index + 1),
          'decideGameplayRoll', { decision: 'reroll', group: die.group, index: die.index },
          ['Spend Heroic Inspiration?', 'Reroll die', 'The new face replaces the original, even if worse.'], !review.canSpend);
      }
      if (!review.bardic && !review.canSpend) root.append(el('p', 'You can keep this roll, or resolve any extra Inspiration award in the side panel first.', 'empty'));
    }
    root.append(choices);
  }};
}
