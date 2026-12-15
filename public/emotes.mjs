import { isAirborne } from './flight.mjs';

export const EMOTES = [
  { id: 'wave', label: 'Wave', icon: '👋', duration: 1850 },
  { id: 'bow', label: 'Bow', icon: '🙇', duration: 1750 },
  { id: 'dance', label: 'Dance', icon: '♫', duration: 2600, ground: true },
  { id: 'kneel', label: 'Kneel', icon: '🧎', duration: 2400, ground: true },
  { id: 'laugh', label: 'Laugh', icon: '😄', duration: 1850 },
  { id: 'point', label: 'Point', icon: '☞', duration: 1550 },
  { id: 'cheer', label: 'Cheer', icon: '🙌', duration: 1950 },
  { id: 'salute', label: 'Salute', icon: '🫡', duration: 1650 },
];

const byId = new Map(EMOTES.map(emote => [emote.id, emote]));
export const emoteById = id => byId.get(id);
export const EMOTE_COOLDOWN_MS = 450;

const unavailable = ['incapacitated', 'paralyzed', 'petrified', 'prone', 'stunned', 'unconscious'];

export function canEmote(actor, emote) {
  return Boolean(actor?.hp > 0 && !actor.lyingDown && !actor.conditions?.some(condition => unavailable.includes(condition))
    && (!emote?.ground || (!actor.seatedAt && !isAirborne(actor))));
}
