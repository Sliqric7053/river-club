import test from 'node:test';
import assert from 'node:assert/strict';
import {deck, evaluate, compare, improvements} from '../dist/cards.js';

const cards = str => str.split(' ');
const hand = str => evaluate(cards(str));

test('The deck is fresh and unique and evaluation rejects impossible inputs', () => {
  const d = deck();
  assert.equal(new Set(d).size, 52);
  d.pop();
  assert.equal(deck().length, 52);
  assert.throws(() => hand('Ac Ac'), /Duplicate/);
  assert.throws(() => hand('Tz 2s'), /Unknown/);
  assert.throws(() => hand('Ac'), /two to seven/);
  assert.throws(() => hand('Ac Th 4c 5d 6h 7d 8h 9c'), /two to seven/);
  assert.throws(() => improvements(cards('As 2s 3s 4s')), /flop or turn/);
});

test('Two-card preflop holdings work without inventing kickers', () => {
  assert.deepEqual(hand('Qd Qc'), {
    rank: 1, values: [12], name: 'One pair', best: ['Qd','Qc'], detail: 'Pair of queens'
  });
  assert.deepEqual(hand('6d As').values, [14,6]);
  assert.equal(hand('6d As').detail, 'Ace high');
});

test('Every hand category and its tie breakers, including three pairs, double trips, wheel and royal', () => {
  const cases = [
    ['As Jd 2d 3d 5c 8c 7c', 0, [14,11,8,7,5]],
    ['As Jd 2d 3d 5c 8c Ac', 1, [14,11,8,5]],
    ['9s 9h Qs Qc 3c 3s Kd', 2, [12,9,13]],
    ['9s 9h Qs Qc 3c 3s 2d', 2, [12,9,3]],
    ['8s 8h 8d Ad 4c 9c 2h', 3, [8,14,9]],
    ['As 2s 3s 4h 5d 5s 9d', 4, [5]],
    ['As 2s 3s 4h 5d 6s 7d', 4, [7]],
    ['As 4s 2s 3s Js 7s 5h', 5, [14,11,7,4,3]],
    ['Ah As Kd Kh Kc 8d 8h', 6, [13,14]],
    ['9h 9s 9d Ah Ac Ad 2s', 6, [14,9]],
    ['2h 2s 2c 2d Ac Ad As', 7, [2,14]],
    ['As 2s 3s 4s 5s 6d 7d', 8, [5]],
    ['As Ks Qs Js Ts 9s 8s', 8, [14]]
  ];
  let last;
  for (const [input, rank, values] of cases) {
    const current = hand(input);
    assert.deepEqual([current.rank, current.values], [rank, values], input);
    assert.equal(compare(evaluate(current.best),current), 0);
    assert.equal(new Set(current.best).size, 5);
    if (last && last.rank < current.rank) assert.ok(compare(current,last) > 0);
    last = current;
  }
  assert.equal(last.name, 'Royal flush');
  assert.deepEqual(hand('As 2s 3s 4s 5s 6d 7d').best, cards('5s 4s 3s 2s As'));
  assert.ok(compare(hand('As 2s 3s 4s 5s'), hand('2d 3d 4d 5d 6d')) < 0);
});

test('Every relevant kicker can decide a hand, suits and non-playing sixth/seventh cards cannot', () => {
  for (const [left, right] of [
    ['As Ks Qh 8d 7c', 'Ah Kh Qh 8h 6d'],
    ['As Ks Qh 8d 8c', 'Ah Kh Jh 8h 8d'],
    ['As Ad Qh Qd 7c', 'Ah Ac Qh Qs 6d'],
    ['As Ad Ah Kd 7c', 'Ad Ac Ah Ks 6d'],
    ['As Ks Js 8s 7s', 'Ah Kh Jh 8h 6h'],
    ['As Ac Ad 6s 6c', 'Ad Ac Ah 5c 5d'],
    ['As Ac Ad Ah 7s', 'As Ac Ad Ah 6c']
  ]) {
    assert.ok(compare(hand(left), hand(right)) > 0);
    assert.ok(compare(hand(right), hand(left)) < 0);
  }
  assert.equal(compare(hand('As 2s 3s 4s 5s'),hand('Ah 2h 3h 4h 5h')),0);
  assert.equal(compare(hand('As Ac Qs Qc Js 9d 3c'),hand('As Ac Qs Qc Js 8d 7c')),0);
});

test('Q-Q-8-8 lesson: ace kicker, then superior two pair, then a shared full house', () => {
  const contest = river => ['As 3c','Kh Jd'].map(h => hand('Qh Qc 8d 8s ' + river + ' ' + h));
  let [you,them] = contest('2c');
  assert.equal(you.detail, 'Queens and eights, ace kicker');
  assert.ok(compare(you,them) > 0);
  [you,them] = contest('Ad');
  assert.deepEqual(you.values,[14,12,8]);
  assert.deepEqual(them.values,[12,8,14]);
  assert.ok(compare(you,them) > 0);
  [you,them] = contest('Qd');
  assert.equal(compare(you,them),0);
  assert.deepEqual(you.best,them.best);
});

test('Exact category odds at flop and turn, including only a runner-runner improvement', () => {
  const royal = improvements(cards('As Ks Qs Js 9s'));
  assert.deepEqual(royal.outs,['Ts']);
  assert.deepEqual(royal.groups,[{name: 'Royal flush', cards: ['Ts']}]);
  assert.equal(royal.next,1/47);
  assert.equal(royal.byRiver,46/1081);
  const turn = improvements(cards('As Ks Qs Js 9s 2c'));
  assert.equal(turn.next,1/46);
  assert.equal(turn.byRiver,turn.next);
  const quads = improvements(cards('As Ah Ad Ac Kh'));
  assert.deepEqual(quads,{outs:[],groups:[],next:0,byRiver:0});
  // A-K-Q-7-2 all spades: J and T are the only pair making a straight flush.
  const runner = improvements(cards('As Ks Qs 7s 2s'));
  assert.equal(runner.next,0);
  assert.equal(runner.byRiver,1/1081);
  const high = improvements(cards('2s 5d 8h Jc As'));
  assert.equal(high.next,15/47);
  assert.equal(high.outs.length,15);
  assert.equal(new Set(high.groups.flatMap(g => g.cards)).size,15);
  // To remain high card, take two of 8 unpaired ranks, excluding 3-4 (wheel).
  assert.equal(high.byRiver,(1081 - (28 - 1) * 16)/1081);
});

test('Exhaustive five-card census: 2,598,960 distinct deals and 7,462 tie classes', () => {
  const d = deck(), totals = Array(9).fill(0);
  const classes = new Set();
  let royals = 0;
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let e = c + 1; e < 51; e++)
          for (let f = e + 1; f < 52; f++) {
            const h = evaluate([d[a],d[b],d[c],d[e],d[f]]);
            totals[h.rank]++;
            if (h.name === 'Royal flush') royals++;
            let key = h.rank;
            for (let i=0; i<5; i++) key = key * 16 + (h.values[i] ?? 0);
            classes.add(key);
          }
  assert.deepEqual(totals,[1302540,1098240,123552,54912,10200,5108,3744,624,40]);
  assert.equal(royals,4);
  assert.equal(classes.size,7462);
});

test('Direct seven-card evaluation agrees with best of 21 subsets for 15,000 random deals', () => {
  let seed = 134177;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2**32;
  const d = deck();
  for (let trial = 0; trial < 15000; trial++) {
    for (let i = 0; i < 7; i++) {
      const j = i + Math.floor(rand() * (52 - i));
      [d[i],d[j]]=[d[j],d[i]];
    }
    const holding = d.slice(0,7);
    const direct = evaluate(holding);
    let best;
    for (let i = 0; i < 6; i++)
      for (let j = i+1; j < 7; j++) {
        const h = evaluate(holding.filter((_,k) => k !== i && k !== j));
        if (!best || compare(h,best)>0) best = h;
      }
    assert.equal(compare(direct,best),0,holding.join(' '));
    assert.equal(compare(evaluate(direct.best),best),0,holding.join(' '));
  }
});

// Run the slower full census with FULL_CENSUS=1 node --test test/cards.test.mjs.
if (process.env.FULL_CENSUS === '1') {
  test('All 133,784,560 seven-card deals match the category distribution', () => {
    const count = Array(9).fill(0), d = deck();
    let royals = 0;
    for (let a = 0; a < 46; a++)
      for (let b = a + 1; b < 47; b++)
        for (let c = b + 1; c < 48; c++)
          for (let e = c + 1; e < 49; e++)
            for (let f = e + 1; f < 50; f++)
              for (let g = f + 1; g < 51; g++)
                for (let h = g + 1; h < 52; h++) {
                  const result = evaluate([d[a], d[b], d[c], d[e], d[f], d[g], d[h]]);
                  count[result.rank]++;
                  if (result.name === 'Royal flush') royals++;
                }
    assert.deepEqual(count,[23294460,58627800,31433400,6461620,6180020,4047644,3473184,224848,41584]);
    assert.equal(royals,4324);
  });
}
