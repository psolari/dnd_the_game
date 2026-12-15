export const TAVERN_LABELS = {
  dice: 'Dice match', cards: 'Card match', 'arm-wrestling': 'Arm wrestling', drinking: 'Drinking contest',
};

export const CONTEST_ABILITIES = { 'arm-wrestling': 'str', drinking: 'con' };

export function tavernRules(type, playerLed) {
  if (type === 'dice') return 'Both participants roll 2d6 each round. High total wins the round. Best score after three rounds wins.';
  if (type === 'cards') return 'Choose one private card per round. Both cards are revealed together. High rank wins, with aces high. Best score after three rounds wins.';
  if (type === 'arm-wrestling') return playerLed
    ? 'Accepting starts one opposed d20 Strength check. The server adds each Strength modifier. High total wins and equal totals draw.'
    : 'The DM may resolve opposed Strength checks or declare the result of the contest.';
  return playerLed
    ? 'Both participants need ale or a tankard. Accepting starts one opposed d20 Constitution check. The server adds each Constitution modifier. High total wins and equal totals draw.'
    : 'Both participants need ale or a tankard. The DM declares the roleplay result.';
}
