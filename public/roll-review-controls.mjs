// The server projects only eligible dice; a blind request never contains faces or total.
export function appendReviewControls(card, review, isDM, button) {
  if (review.bardic) {
    const line = document.createElement('p'); line.className = 'empty';
    const sides = typeof review.bardic === 'number' ? review.bardic : review.sides;
    line.textContent = 'Failed D20 Test · Add Bardic Inspiration d' + sides + '?'; card.append(line);
    button(isDM ? 'Keep original for player' : 'Keep original', { decision: 'keep', reviewId: review.id }, false);
    if (!isDM) button('Spend Bardic Inspiration (d' + sides + ')', { decision: 'bardic', reviewId: review.id }, !review.canBardic);
    return;
  }
  const line = document.createElement('p');
  line.className = 'empty';
  const total = review.total ?? (isDM ? review.roll?.total : undefined);
  line.textContent = isDM ? 'Awaiting Inspiration decision' + (total == null ? '' : ' · Rolled ' + total)
    : review.blind ? 'Blind roll. You can keep it or reroll one die without seeing its face.'
    : 'Rolled ' + total + '. Keep the result or spend Heroic Inspiration to replace one die.';
  card.append(line);
  button(isDM ? 'Keep original for player' : 'Keep original', { decision: 'keep', reviewId: review.id }, false);
  if (isDM) return;
  for (const die of review.choices ?? []) {
    const label = 'Reroll d' + die.sides + ' · group ' + (die.group + 1) + ', die ' + (die.index + 1)
      + (die.face == null ? '' : ' (' + die.face + ')');
    button(label, { decision: 'reroll', reviewId: review.id, group: die.group, index: die.index }, !review.canSpend);
  }
  if (!review.canSpend) {
    const hint = document.createElement('p');
    hint.className = 'empty';
    hint.textContent = 'Inspiration is unavailable or an extra award must be resolved first. You can still keep the roll.';
    card.append(hint);
  }
}
