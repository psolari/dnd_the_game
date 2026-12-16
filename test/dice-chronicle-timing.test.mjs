import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Run the real tray module against a minimal canvas/DOM and deterministic clock.
// No visual rendering or real-time sleeps are required to verify settlement.
function fixture(reduced = false) {
  let now = 0, sequence = 0;
  const frames = new Map(), timers = new Map();
  const motion = { matches: reduced };
  const node = () => ({
    dataset: {}, hidden: false, textContent: '', children: [], handlers: new Map(), nodes: new Map(),
    querySelector(selector) {
      if (!this.nodes.has(selector)) this.nodes.set(selector, node());
      return this.nodes.get(selector);
    },
    replaceChildren(...children) { this.children = children; },
    prepend(child) { this.children.unshift(child); },
    addEventListener(type, listener) { this.handlers.set(type, listener); },
    getContext() { return {}; },
    getBoundingClientRect() { return { width: 0, height: 0 }; },
  });
  const element = node(), readout = node(), revealed = [], attacks = [];
  const source = readFileSync(new URL('../public/dice.mjs', import.meta.url), 'utf8')
    .replace('export function createDiceTray', 'function createDiceTray');
  const createDiceTray = runInNewContext(source + '\ncreateDiceTray;', {
    performance: { now: () => now }, matchMedia: () => motion,
    document: { createElement: node }, window: { devicePixelRatio: 1 },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame(fn) { const id = ++sequence; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, delay) { const id = ++sequence; timers.set(id, { fn, due: now + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    queueMicrotask(fn) { fn(); },
  });
  const tray = createDiceTray(element, { readout, onRollReveal: id => revealed.push(id), onAttackReveal: id => attacks.push(id) });
  function frameAt(time) {
    now = time;
    const batch = [...frames.values()]; frames.clear();
    for (const fn of batch) fn(now);
  }
  function advance(time) {
    while (true) {
      const next = [...timers.entries()].sort((a,b) => a[1].due-b[1].due)[0];
      if (!next || next[1].due > time) break;
      now = next[1].due; timers.delete(next[0]); next[1].fn();
    }
    now = time;
  }
  return { tray, revealed, attacks, element, readout, frameAt, advance, motion,
    dismiss: () => readout.querySelector('[data-dice-dismiss]').handlers.get('click')() };
}

const roll = id => ({ id, dice: { label: 'd20', total: 13, groups: [{ sides: 20, faces: [13] }] } });
const attack = id => ({ id, dice: {
  label: 'Sword', total: 5, groups: [{ label: 'Attack', sides: 20, faces: [15] }, { label: 'Damage', sides: 8, faces: [5] }],
  attack: { verdict: 'Hit', hit: true, checkTotal: 15, damage: 5 },
} });

test('historical rolls are visible immediately but fresh and queued rolls wait for settlement', () => {
  const {tray, revealed, frameAt, advance} = fixture();
  const history = roll('history'), first = roll('first'), second = roll('second');
  tray.observe([history]);
  assert.equal(tray.isPending('history'), false);
  tray.observe([history, first, second]);
  assert.equal(tray.isPending('first'), true);
  assert.equal(tray.isPending('second'), true);
  frameAt(0); frameAt(959);
  assert.deepEqual(revealed, []);
  tray.observe([history, first, second]);
  frameAt(960);
  assert.deepEqual(revealed, ['first']);
  assert.equal(tray.isPending('first'), false);
  assert.equal(tray.isPending('second'), true);
  advance(1580); frameAt(1580); frameAt(2540);
  assert.deepEqual(revealed, ['first','second']);
  assert.equal(tray.isPending('second'), false);
});

test('attack checks reveal combat separately from the final Chronicle result', () => {
  const {tray, revealed, attacks, frameAt, advance} = fixture();
  tray.observe([]); tray.observe([attack('hit')]);
  frameAt(0); frameAt(720);
  assert.deepEqual(attacks, ['hit']);
  assert.deepEqual(revealed, []);
  assert.equal(tray.isPending('hit'), true);
  advance(1820); frameAt(1820); frameAt(2429);
  assert.equal(tray.isPending('hit'), true);
  frameAt(2430);
  assert.deepEqual(revealed, ['hit']);
  assert.equal(tray.isPending('hit'), false);
});

test('dismiss, reduced motion, skipped queue entries and reset do not strand hidden rolls', () => {
  const {tray, revealed, attacks, dismiss} = fixture();
  tray.observe([]); tray.observe([attack('dismissed')]);
  dismiss();
  assert.deepEqual(attacks, ['dismissed']);
  assert.deepEqual(revealed, ['dismissed']);
  assert.equal(tray.isPending('dismissed'), false);
  tray.observe(['a','b','c','d','e'].map(roll));
  assert.equal(tray.isPending('a'), false);
  assert.equal(tray.isPending('b'), false);
  assert.equal(tray.isPending('c'), true);
  tray.reset();
  assert.equal(tray.isPending('c'), false);
  assert.equal(tray.isPending('d'), false);
  const reduced = fixture(true);
  reduced.tray.observe([]); reduced.tray.observe([roll('instant')]);
  assert.deepEqual(reduced.revealed, ['instant']);
  assert.equal(reduced.tray.isPending('instant'), false);
});
