import {test} from 'node:test';
import assert from 'node:assert/strict';
import {create, act, legal, advance, view} from '../dist/engine.js';
import {deck} from '../dist/cards.js';

const sum = list => list.reduce((a,b) => a+b, 0);
const move = (g, type, to) => act(g, {type, to});
const match = g => move(g, legal(g).check ? 'check' : 'call');
const finish = g => {
  for (let count = 0; !g.result; count++) {
    assert.ok(count < 30);
    if (g.actor === -1) advance(g);
    else match(g);
  }
  return g.result;
};
const stacks = (n, v = 100) => Array(n).fill(v);
const order = 'Kh As Qd Ks Ah Qc 2h 3h 9s 5c 2d 7d 2s Jh'.split(' ');

test('Reject invalid table configurations and malformed training deals', () => {
  for (const opts of [{stacks: [1]}, {stacks: stacks(7)}, {stacks: [0,5]}, {stacks: [3.4,10]},
    {bb: 1}, {sb: 0}, {dealer: 4}, {order: ['As','As']}, {order: ['5z']}]) {
    assert.throws(() => create(opts), RangeError);
  }
  const g = create({stacks: stacks(3), order: ['Ac','Ad','Ah']});
  assert.deepEqual(g.players.map(p => p.cards[0]), ['Ah','Ac','Ad']);
  assert.deepEqual(new Set([...g.deck, ...g.players.flatMap(p => p.cards)]), new Set(deck()));
});

test('Every button location at 2–6 seats gets correct blinds, first action, big blind option and postflop order', () => {
  for (let n = 2; n <= 6; n++) for (let dealer = 0; dealer < n; dealer++) {
    const g = create({stacks: stacks(n), dealer, order: deck()});
    const sb = n === 2 ? dealer : (dealer + 1) % n, bb = (sb + 1) % n;
    assert.equal(g.sbSeat, sb);
    assert.equal(g.bbSeat, bb);
    assert.equal(g.players[sb].stack, 95);
    assert.equal(g.players[bb].stack, 90);
    assert.equal(g.pot, 15);
    for (let i = 1; i <= n; i++) {
      assert.equal(g.actor, (bb + i) % n);
      assert.equal(legal(g).check, i === n);
      assert.equal(legal(g).canRaise, true);
      assert.equal(legal(g).min, 20);
      match(g);
    }
    assert.equal(g.pot, 10 * n);
    for (const street of ['flop','turn','river']) {
      assert.equal(g.actor, -1);
      advance(g);
      assert.equal(g.street, street);
      for (let i = 1; i <= n; i++) {
        assert.equal(g.actor, (dealer + i) % n);
        assert.deepEqual(legal(g), {call:0, min:10, max:90, check:true, canRaise:true});
        match(g);
      }
    }
    advance(g);
    assert.equal(g.street, 'done');
    assert.equal(g.result.showdown, true);
    assert.equal(sum(g.players.map(p => p.stack)), 100 * n);
  }
});

test('Two passes from left of dealer, burn one before each street and restore unfinished hand exactly', () => {
  const g = create({stacks: stacks(3), order});
  assert.deepEqual(g.players.map(p => p.cards), [['Qd','Qc'], ['Kh','Ks'], ['As','Ah']]);
  match(g); match(g); match(g);
  advance(g);
  assert.deepEqual(g.board, ['3h','9s','5c']);
  const snapshot = JSON.parse(JSON.stringify(g));
  finish(g); finish(snapshot);
  assert.deepEqual(g, snapshot);
  assert.deepEqual(g.board, ['3h','9s','5c','7d','Jh']);
  assert.deepEqual(g.result.payouts, [0,0,30]);
});

test('Reject illegal actions atomically, distinguish additional cost from total raise and enforce full raise increments', () => {
  const g = create({stacks: stacks(3)});
  const saved = structuredClone(g);
  for (const invalid of [{type:'check'}, {type:'raise'}, {type:'raise', to:19},
    {type:'raise', to:20.9}, {type:'raise', to:101}, {type:'bet', to:20},
    {type:'raise', to:'30'}, {type:'fold', seat:1}, {type:'dance'}]) {
    assert.throws(() => act(g, invalid));
    assert.deepEqual(g, saved);
  }
  assert.throws(() => advance(g));
  move(g, 'raise', 35);
  assert.deepEqual(legal(g), {call:30, min:60, max:100, check:false, canRaise:true});
  move(g, 'raise', 65);
  assert.equal(g.history.at(-1).amount, 60);
  assert.equal(g.history.at(-1).to, 65);
  assert.equal(legal(g).min, 95);
  move(g, 'fold');
  match(g);
  assert.equal(g.pot, 140);
  assert.throws(() => match(g));
  advance(g);
  assert.equal(g.actor, 1);
  assert.throws(() => move(g, 'call'));
  move(g, 'bet', 15);
  assert.equal(g.history.at(-1).type, 'bet');
  assert.equal(legal(g).min, 30);
});

test('Last surviving hand receives matched money only and no opponents are exposed', () => {
  const g = create({stacks: stacks(3)});
  move(g, 'raise', 100);
  move(g, 'fold');
  move(g, 'fold');
  assert.equal(g.actor, -1);
  assert.deepEqual(g.history.at(-1), {seat:0, street:'preflop', type:'refund', amount:90, to:10, allIn:false});
  advance(g);
  assert.equal(g.result.showdown, false);
  assert.deepEqual(g.result.evaluations, [null,null,null]);
  assert.equal(g.pot, 25);
  assert.deepEqual(g.result.payouts, [25,0,0]);
  assert.deepEqual(g.players.map(p => p.stack), [115,95,90]);
  assert.equal(g.board.length, 0);
  assert.throws(() => advance(g));
});

test('Small blind walks, short big blinds and action when only one player can act', () => {
  const g = create({stacks: [100,7]});
  assert.equal(g.current, 7);
  assert.deepEqual(legal(g), {call:2, check:false, canRaise:false, min:17, max:100});
  assert.throws(() => move(g,'raise',100));
  match(g);
  assert.equal(g.pot, 14);
  for (const street of ['flop','turn','river','done']) {
    assert.equal(g.actor,-1);
    advance(g);
    assert.equal(g.street,street);
  }
  const partial = create({stacks: [100,100,6]});
  assert.equal(legal(partial).call, 10);
  assert.equal(legal(partial).min, 20);
  match(partial); match(partial);
  assert.equal(partial.pot, 26);
  assert.deepEqual(finish(partial).pots.map(p => p.amount), [18,8]);
  const tiny = create({stacks:[100,2]});
  assert.equal(tiny.actor, -1);
  assert.equal(tiny.pot, 4);
  assert.equal(tiny.players[0].stack, 98);
  const walk = create({stacks:[100,100]});
  move(walk, 'fold');
  advance(walk);
  assert.deepEqual(walk.players.map(p => p.stack), [95,105]);
});

test('A short all-in does not reopen betting to a prior caller, but leaves unacted players free to raise', () => {
  const g = create({stacks:[100,36,100,100]});
  move(g,'raise',30);
  match(g);
  assert.equal(legal(g).min, 36);
  move(g,'raise',36);
  assert.equal(g.actor,2);
  assert.equal(legal(g).canRaise,true);
  assert.equal(legal(g).min,56);
  match(g);
  for (const seat of [3,0]) {
    assert.equal(g.actor,seat);
    assert.equal(legal(g).call,6);
    assert.equal(legal(g).canRaise,false);
    assert.throws(() => move(g,'raise',56));
    match(g);
  }
  assert.equal(g.actor,-1);
});

test('Cumulative short raises reopen betting only for seats facing at least one full increment', () => {
  const g = create({stacks:[100,50,100,100,40]});
  move(g,'raise',30); // seat 3, last full raise 20
  move(g,'raise',40); // seat 4
  match(g);           // seat 0
  move(g,'raise',50); // seat 1
  match(g);           // seat 2
  assert.equal(g.actor,3);
  assert.equal(legal(g).canRaise,true);
  assert.equal(legal(g).min,70);
  match(g);
  assert.equal(g.actor,0);
  assert.equal(legal(g).canRaise,false);
  assert.equal(legal(g).call,10);
});

test('A subminimum all-in opening bet may be called, or raised by a full big blind by a new actor', () => {
  const g = create({stacks:[100,100,14]});
  match(g); match(g); match(g); advance(g);
  move(g,'check');
  move(g,'bet',4);
  assert.equal(legal(g).min,14);
  assert.throws(() => move(g,'raise',10));
  match(g);
  assert.equal(legal(g).canRaise,false);
  match(g);
  assert.equal(g.actor,-1);
});

test('Unequal all-ins return the excess and award the main and side pots to different hands', () => {
  const g = create({stacks:[100,50,20], order});
  move(g,'raise',100);
  assert.equal(legal(g).call,45);
  match(g);
  assert.equal(legal(g).call,10);
  match(g);
  assert.equal(g.players[0].stack,50);
  assert.equal(g.pot,120);
  const {pots,payouts} = finish(g);
  assert.deepEqual(pots, [
    {amount:60, eligible:[0,1,2], winners:[2]},
    {amount:60, eligible:[0,1], winners:[1]}
  ]);
  assert.deepEqual(payouts,[0,60,60]);
});

test('Four nested pots respect eligibility and allow different winners at every tier', () => {
  const g = create({stacks:[100,100,75,60,35], dealer:2,
    order:'Kh Ah Th Jh Qh Ks As Ts Js Qs 2h 3h 9s 5c 2d 7d 2s 2c'.split(' ')});
  move(g,'raise',100);
  const {pots,payouts} = finish(g);
  assert.deepEqual(pots.map(p => p.amount), [175,100,45,50]);
  assert.deepEqual(pots.map(p => p.winners), [[4],[3],[2],[1]]);
  assert.deepEqual(payouts,[0,50,45,100,175]);
});

test('Split pots retain folded chips, ignore folded cards and allocate a lone odd chip left of the button', () => {
  const g = create({stacks:stacks(3), order:'2c 3c 4c 5c 6c 7c 2d Ts Js Qs 3d Ks 4d As'.split(' ')});
  match(g);
  move(g,'fold');
  const {pots,payouts,evaluations} = finish(g);
  assert.equal(evaluations[1],null);
  assert.deepEqual(pots,[{amount:25,eligible:[0,2],winners:[2,0]}]);
  assert.deepEqual(payouts,[12,0,13]);
});

test('Player views contain neither hidden values nor live references, and remain legal inputs', () => {
  const g = create({stacks:stacks(3), order});
  g.secret = g.deck;
  g.players[1].secret = g.players[1].cards;
  g.history[0].secret = g.deck;
  const visible = view(g,0);
  assert.deepEqual(legal(g),legal(visible));
  for (const code of [...g.deck, ...g.players[1].cards, ...g.players[2].cards]) {
    assert.ok(!JSON.stringify(visible).includes('"' + code + '"'));
  }
  visible.players[0].cards.pop();
  visible.board.push('As');
  visible.history[0].to = 9999;
  assert.deepEqual(g.players[0].cards,['Qd','Qc']);
  assert.equal(g.board.length,0);
  assert.equal(g.history[0].to,5);
  assert.throws(() => view(g,-1));
  finish(g);
  assert.equal(view(g,0).result.evaluations, undefined);
});

test('10,000 reproducible hands with variable stacks conserve chips at every step, settle, and never award a folded seat', () => {
  let seed = 412367;
  const int = n => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) % n);
  const cards = deck();
  for (let hand = 0; hand < 10000; hand++) {
    const n = int(5) + 2;
    const stacks = Array.from({length:n}, () => int(140)+1);
    const total = sum(stacks);
    for (let j = cards.length - 1; j > 0; j--) {
      const k = int(j+1);
      [cards[j],cards[k]] = [cards[k],cards[j]];
    }
    const g = create({stacks, dealer:int(n), order:cards});
    for (let count = 0; !g.result; count++) {
      assert.ok(count < 100);
      assert.equal(sum(g.players.map(p => p.stack)) + g.pot, total);
      assert.equal(sum(g.players.map(p => p.total)), g.pot);
      assert.ok(g.players.every(p => p.stack >= 0 && p.total >= p.bet && p.bet >= 0));
      if (g.actor === -1) { advance(g); continue; }
      const {canRaise,min,max,check,call} = legal(g);
      const p = g.players[g.actor];
      assert.ok(!p.folded && p.stack > 0);
      assert.equal(call, Math.min(g.current - p.bet, p.stack));
      assert.ok(check ? !call : call > 0);
      const style = int(10);
      if (style < 2) move(g,'fold');
      else if (canRaise && style < 6) {
        assert.ok(min > g.current && min <= max);
        move(g,'raise', style === 2 ? max : style === 3 ? min : min+int(max-min+1));
      } else match(g);
    }
    assert.equal(sum(g.players.map(p => p.stack)),total);
    assert.equal(sum(g.result.payouts),g.pot);
    for (const p of g.result.pots) {
      assert.ok(p.amount > 0);
      assert.ok(p.winners.length > 0);
      assert.ok(p.winners.every(i => p.eligible.includes(i)));
      assert.ok(p.eligible.every(i => !g.players[i].folded));
    }
    for (const [seat,player] of g.players.entries()) {
      assert.equal(player.stack, stacks[seat]-player.total+g.result.payouts[seat]);
    }
  }
});
