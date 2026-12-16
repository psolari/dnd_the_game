import { mix } from './world-mesh.mjs';
import { CONTEST_ABILITIES } from './tavern-rules.mjs';

const DURATIONS = { dice: 2650, cards: 2500, 'arm-wrestling': 3300, drinking: 3450 };
const clamp = value => Math.max(0, Math.min(1, value));
export function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}
const envelope = (t, end) => ease(t / 310) * ease((end - t) / 400);
const elapsed = (stamp, now) => Number.isFinite(stamp) ? now - stamp : Infinity;

export function createTavernTimeline() {
  let scene, baseline, tracks = new Map();
  return {
    clear() {
      scene = baseline = undefined;
      tracks.clear();
    },
    update(games, mapId, now) {
      if (mapId !== scene) {
        tracks.clear();
        baseline = undefined;
        scene = mapId;
      }
      const current = new Map();
      for (const game of games ?? []) {
        if (game.mapId !== mapId || !game.motion || !['active', 'complete'].includes(game.status)) continue;
        const prior = tracks.get(game.id);
        const fresh = stamp => Number.isFinite(stamp) && baseline !== undefined && stamp >= baseline;
        const first = game.motion.startedAt;
        const results = new Map();
        let available = 0;
        for (const round of game.rounds ?? []) {
          const key = `${round.round}:${round.resolvedAt}`;
          const previous = prior?.results.get(key);
          const seen = prior?.game.rounds?.some(entry => entry.round === round.round && entry.resolvedAt === round.resolvedAt);
          if (previous === undefined && (seen || !fresh(round.resolvedAt))) continue;
          const begins = previous ?? Math.max(round.resolvedAt, available);
          results.set(key, begins);
          available = begins + DURATIONS[game.type];
        }
        current.set(game.id, {
          game, results,
          start: prior ? prior.start : fresh(first) ? first : undefined,
          plays: Object.fromEntries(Object.entries(game.motion.playedAt).filter(([id, stamp]) =>
            (prior?.game.round === game.round && prior?.plays[id] === stamp)
            || (prior?.game.motion.playedAt[id] !== stamp && fresh(stamp)))),
        });
      }
      tracks = current;
      baseline = now;
    },
    frame(now, reducedMotion) {
      const scenes = [];
      for (const { game, start, results, plays } of tracks.values()) {
        const duration = DURATIONS[game.type];
        const startAge = elapsed(start, now);
        let round = null, resultAge = Infinity, queued = false;
        for (const result of game.rounds ?? []) {
          const age = elapsed(results.get(`${result.round}:${result.resolvedAt}`), now);
          if (age < 0) queued = true;
          if (age >= 0 && age < duration) { round = result; resultAge = age; }
        }
        if (!round && !queued && game.status !== 'active') continue;
        const t = round ? resultAge : startAge;
        scenes.push({
          game, round, time: now, reducedMotion, resultAge, startAge, plays,
          active: Boolean(round) || queued || (!reducedMotion && (startAge < 1150 || Boolean(CONTEST_ABILITIES[game.type])
            || Object.values(plays).some(stamp => elapsed(stamp, now) < 650))),
          strength: round ? (reducedMotion ? 1 : envelope(t, duration)) : 1,
        });
      }
      return scenes;
    },
  };
}

function reaction(winner, actorId, amount) {
  if (winner === null) return { right:[.46, .93, -.29], left:[-.46, .93, -.29], headTilt:-.10 };
  if (winner === actorId) return { right:[.42, 1.38, -.14], left:[-.44, 1.27, -.11], rootLift:.082 * amount, headTilt:.14 };
  return { right:[.18, .79, -.25], left:[-.19, .79, -.25], bend:.22, headTilt:-.24 };
}

const blendHand = (a, b, t) => a.map((value, i) => mix(value, b[i], t));

export function tavernPose(scene, actorId) {
  const { game, round, resultAge: realAge, strength, reducedMotion: reduced } = scene;
  const age = reduced && round ? { dice:1930, cards:1520, 'arm-wrestling':2550, drinking:2180 }[game.type] : realAge;
  const outcome = round && (round.round === 3 && game.status === 'complete' ? game.winner : round.winner);
  const resultPose = amount => ({ ...reaction(outcome, actorId, reduced ? 0 : amount), strength });
  const playAge = elapsed(scene.plays[actorId], scene.time);
  const played = game.playedIds.includes(actorId);
  const ready = { right:[.22, .78, -.25], left:[-.23, .71, -.20], headTilt:-.10, strength };
  if (game.type === 'dice') {
    if (round && age > 1810) return { gesture:resultPose(ease((age-1810)/240)), label:'Dice result' };
    if (round && age > 850) {
      const toss = ease((age - 850) / 275);
      return { gesture:{ ...ready, bend:.14, right:blendHand([.23,.95,-.26],[.02,.68,-.64],toss) }, label:'Rolling dice' };
    }
    const pick = reduced ? 1 : round ? ease(age / 300) : played ? ease(playAge / 300) : .42;
    const shake = !reduced && (round || playAge < 650) ? Math.sin((round ? age : playAge) / 45) * .065 : 0;
    const hand = blendHand([.23,.65,-.35],[.21,.92+shake,-.26],pick);
    return { gesture:{ ...ready, right:hand, left:[-.14,.79,-.31], bend:(1-pick)*.13 }, handProp:round||played?'dice':null, label:'Gathering dice' };
  }
  if (game.type === 'cards') {
    if (round && age > 1700) return { gesture:resultPose(ease((age-1700)/250)), label:'Card result' };
    if (round) {
      const play = ease(age / 520);
      return { gesture:{ ...ready, right:blendHand([.24,.84,-.24],[.14,.75,-.63],play), bend:play*.15 }, label:'Revealing cards' };
    }
    const deal = !reduced ? Math.sin(Math.PI * clamp(scene.startAge / 1050)) : 0;
    const press = played ? reduced ? 1 : ease(playAge / 420) : 0;
    return { gesture:{ ...ready, right:[.21-.10*deal,.86-.09*press,-.26-.28*press-.15*deal],
      left:[-.16,.85,-.31], bend:.12*press }, handProp:played?'card':'hand', label:played?'Card ready':'Holding cards' };
  }
  if (game.type === 'arm-wrestling') {
    const elapsedStart = round ? age : scene.startAge;
    const settle = round ? ease((age - 1870) / 620) : 0;
    const grip = reduced ? (round ? 0 : 1) : ease(elapsedStart / 530) * (1 - ease((age - 2500) / 460) * Number(Boolean(round)));
    const shake = reduced ? 0 : Math.sin(scene.time / 91) * .047 * grip * (1-settle);
    if (round && age >= 2500) return { gesture:resultPose(settle), grip, settle, label:'Wrestling result' };
    return { gesture:{ ...ready, right:[.10,.81,-.58*grip],left:[-.28,.64,-.24],bend:.23*grip,twist:shake*2 },
      grip, shake, settle, label:'Arm wrestling' };
  }
  const sipAge = round ? age : scene.startAge;
  if (round && age >= 2350) return { gesture:resultPose(ease((age-2350)/430)), label:'Drinking result' };
  const sip = round && (reduced ? .28 : ease((sipAge-560)/600) * (1-ease((sipAge-1840)/480)));
  const raise = reduced ? 1 : ease(sipAge / 480);
  return { gesture:{ ...ready, right:[.29,.64+.22*raise,-.23-.19*raise], left:[-.27,.67,-.24] },
    drink:{ lift:sip||0, tilt:(sip||0)*1.45, filled:!round||age<1590, headTilt:(sip||0)*.24 },
    label:reduced&&round?'Drinking result':sip?'Drinking':'Raising tankard' };
}
