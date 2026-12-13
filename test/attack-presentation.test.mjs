import assert from 'node:assert/strict';
import test from 'node:test';
import { createDiceTray } from '../public/dice.mjs';
import { createCombatTimeline } from '../public/world-combat.mjs';

test('quick attacks show every check in order and begin animating when the check is revealed', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 });
  t.mock.method(performance, 'now', () => Date.now());
  const elements = new Map();
  const node = () => ({ dataset: {}, prepend() {}, replaceChildren(...children) { this.children = children; } });
  const bySelector = selector => {
    if (!elements.has(selector)) elements.set(selector, node());
    return elements.get(selector);
  };
  let dismiss;
  bySelector('canvas').getContext = () => null;
  bySelector('[data-dice-dismiss]').addEventListener = (_, callback) => { dismiss = callback; };
  const browser = {
    document: { createElement: node }, matchMedia: () => ({ matches: true }),
    cancelAnimationFrame() {}, ResizeObserver: class { observe() {} },
  };
  Object.assign(globalThis, browser);
  t.after(() => { for (const name of Object.keys(browser)) delete globalThis[name]; });
  const trayElement = { dataset: {}, querySelector: bySelector };
  const timeline = createCombatTimeline();
  const poses = new Map();
  const revealed = [];
  const tray = createDiceTray(trayElement, {
    readout: { dataset: {}, querySelector: bySelector },
    onAttackReveal(id) { revealed.push(id); timeline.reveal(id); },
  });
  const entries = Array.from({ length: 6 }, (_, index) => {
    const id = `swing-${index}`;
    const hit = index === 0;
    const groups = [{ label: 'Attack', sides: 20, faces: [hit ? 18 : 3] }];
    if (hit) groups.push({ label: 'Damage', sides: 8, faces: [6] });
    return { id, dice: { label: id, groups, attack: { hit, checkTotal: hit ? 18 : 3, damage: hit ? 6 : 0 } } };
  });
  const events = entries.map(({ id }) => ({ id, actorId: 'hero', kind: 'attack', mapId: 'inn', waitForRoll: true }));
  const rendered = () => timeline.frame(Date.now(), poses).frames.map(({ event }) => event.id);
  const shownDice = () => bySelector('[data-dice-faces]').children.map(child => child.dataset.sides);
  timeline.update(events, 'inn', Date.now());
  tray.observe([]);
  t.mock.timers.tick(8_000);
  assert.deepEqual(rendered(), []);
  tray.observe(entries);
  assert.deepEqual(rendered(), ['swing-0']);
  assert.deepEqual(shownDice(), [20]);
  t.mock.timers.tick(850);
  assert.equal(trayElement.dataset.stage, 'damage');
  assert.deepEqual(shownDice(), [20, 8]);
  assert.deepEqual(rendered(), []);
  t.mock.timers.tick(620);
  assert.deepEqual(rendered(), ['swing-1']);
  assert.deepEqual(shownDice(), [20]);
  dismiss();
  assert.deepEqual(revealed, ['swing-0', 'swing-1', 'swing-2']);
  for (let index = 3; index < entries.length; index++) t.mock.timers.tick(620);
  assert.deepEqual(revealed, entries.map(entry => entry.id));
  t.mock.timers.tick(5_399);
  assert.equal(trayElement.hidden, false);
  t.mock.timers.tick(1);
  assert.equal(trayElement.hidden, true);
});
