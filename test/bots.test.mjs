import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, personas } from '../dist/bots.js';
import { create, act, advance, legal, view } from '../dist/engine.js';
import { deck } from '../dist/cards.js';

function randomStream(seed) {
  return () => seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}
function deal(random) {
  const order = deck();
  for (let n = order.length; n > 1; n--) {
    const j = Math.floor(random() * n / 4294967296);
    [order[j], order[n - 1]] = [order[n - 1], order[j]];
  }
  return order;
}

test('replays use only the acting hand and public observations', () => {
  const g = create({stacks: [1000, 1000], dealer: 0, order: deal(randomStream(49))});
  act(g, {type: 'call'});
  act(g, {type: 'check'});
  advance(g);
  assert.equal(g.actor, 1);
  const known = view(g, 1);
  const original = structuredClone(known);
  const expected = decide(known, 144);
  assert.deepEqual(known, original);
  [g.players[0].cards[0], g.deck[2]] = [g.deck[2], g.players[0].cards[0]];
  g.deck.reverse();
  assert.deepEqual(decide(view(g, 1), 144), expected);
  Object.defineProperty(known.players[0], 'cards', {get: () => assert.fail('Read hidden cards')});
  Object.defineProperty(known, 'deck', {get: () => assert.fail('Read real deck')});
  assert.deepEqual(decide(known, 144), expected);
});

test('bots call with a guaranteed split, never fold aces preflop or check into a bet', () => {
  const g = create({stacks: [1000, 1000], dealer: 0, order:
    ['Ac','2d','Ah','7s','3d','Ts','Js','Qs','4d','Ks','5d','As']});
  act(g, {type: 'raise', to: 1000});
  for (let i = 0; i < 128; i++) assert.equal(decide(view(g,1), i).type, 'call');
  const h = create({stacks: [1000, 1000], dealer: 0, order:
    ['Ac','2d','Ah','7s','3d','Ts','Js','Qs','4d','Ks','5d','As']});
  act(h, {type: 'call'});
  act(h, {type: 'check'});
  for (let i = 0; i < 2; i++) {
    advance(h);
    act(h, {type: 'check'});
    act(h, {type: 'check'});
  }
  advance(h);
  act(h, {type: 'check'});
  act(h, {type: 'raise', to: 990});
  for (let i = 0; i < 10; i++) assert.equal(decide(view(h, 1), i).type, 'call');
});

test('styles produce distinct play under the same distribution of starting hands', () => {
  const samples = 500;
  const counts = personas.map((person, i) => {
    const random = randomStream(1223);
    const seat = i + 1;
    let entered = 0, raised = 0;
    for (let k = 0; k < samples; k++) {
      const g = create({stacks: Array(6).fill(1000), dealer: (seat + 3) % 6, order: deal(random)});
      assert.equal(g.actor, seat);
      const action = decide(view(g, seat), random());
      if (action.type !== 'fold') entered++;
      if (action.type === 'raise') raised++;
    }
    return { entered, raised };
  });
  const [patient, curious, bold, tricky, precise] = counts;
  assert(curious.entered > patient.entered * 1.35);
  assert(bold.raised > curious.raised * 1.5);
  assert(tricky.entered > precise.entered);
  assert(precise.raised / precise.entered > patient.raised / patient.entered);
});

test('all table sizes play through short and deep stacks using only legal actions', () => {
  const random = randomStream(97);
  let decisions = 0;
  for (let count = 2; count <= 6; count++) {
    for (let i = 0; i < 100; i++) {
      const stacks = Array.from({length: count}, () => 1 + (random() % (i % 3 ? 1000 : 37)));
      const g = create({stacks, dealer: i % count, order: deal(random)});
      let steps = 0;
      while (!g.result) {
        assert(++steps < 120, 'hand failed to finish');
        if (g.actor < 0) { advance(g); continue; }
        const action = decide(view(g, g.actor), random());
        if (legal(g).check) assert.notEqual(action.type, 'fold');
        act(g, action);
        decisions++;
      }
      assert.equal(g.players.reduce((sum,p) => sum + p.stack,0), stacks.reduce((sum,x) => sum+x,0));
    }
  }
  assert(decisions > 2500);
});
