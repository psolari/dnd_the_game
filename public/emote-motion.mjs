import { emoteById } from './emotes.mjs';

const gestures = {
  wave: (t) => ({ right: [.48 + .12 * Math.sin(t * Math.PI * 7), 1.21, -.18], twist: .13, headTilt: -.08 }),
  bow: () => ({ right: [.19, .71, -.24], left: [-.21, .6, .19], bend: .76, crouch: .07, headTilt: -.12 }),
  dance: (t) => {
    const beat = Math.cos(t * Math.PI * 8);
    return { right: [.54, 1.00 + beat * .22, -.22], left: [-.54, 1.00 - beat * .22, -.22],
      twist: beat * .52, step: beat, rootLift: .085 * Math.abs(beat), headTilt: beat * .14 };
  },
  kneel: () => ({ right: [.20, .62, -.34], left: [-.22, .67, -.27], crouch: .27, bend: .25, kneel: 1, headTilt: -.23 }),
  laugh: (t) => {
    const chuckle = Math.sin(t * Math.PI * 13);
    return { right: [.08, .66 + chuckle * .045, -.21], left: [-.25, .71, -.18],
      bend: .12 + chuckle * .17, rootLift: .05 * Math.abs(chuckle), headTilt: .35 + chuckle * .13 };
  },
  point: () => ({ right: [.28, .91, -.73], twist: -.17, bend: .09, headTilt: -.09 }),
  cheer: (t) => {
    const pump = Math.sin(t * Math.PI * 5) ** 2;
    return { right: [.39, 1.24 + pump * .17, -.10], left: [-.39, 1.24 + pump * .17, -.10],
      rootLift: .18 * pump, headTilt: .14 };
  },
  salute: () => ({ right: [.16, 1.13, -.21], left: [-.32, .53, -.04], bend: -.08, headTilt: .08 }),
};

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function emotePose(id, elapsed, reducedMotion = false) {
  const emote = emoteById(id);
  if (!emote || !Number.isFinite(elapsed) || elapsed < 0 || elapsed >= emote.duration) return null;
  // Keep a representative gesture without cycling or bouncing in reduced motion.
  if (reducedMotion) return { ...gestures[id](.4), rootLift: 0, step: 0, strength: 1 };
  const strength = ease(elapsed / 245) * ease((emote.duration - elapsed) / 330);
  return { ...gestures[id](elapsed / emote.duration), strength };
}
