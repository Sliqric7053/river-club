// One serializable hand. All amounts are whole chips. A bet/raise target
// includes chips already put in on this street. A call is always incremental.
import { deck, evaluate, compare } from './cards.js';

const active = p => !p.folded;
const canAct = p => active(p) && p.stack > 0;
const positive = x => Number.isSafeInteger(x) && x > 0;
const seats = g => g.players.map((_, i) => i);

function shuffle(order) {
  const all = deck();
  if (!Array.isArray(order) || new Set(order).size !== order.length ||
      order.some(card => !all.includes(card))) {
    throw new RangeError('The training deal contains a duplicate or unknown card.');
  }
  const rest = all.filter(card => !order.includes(card));
  // Fisher–Yates with rejection sampling, so every permutation is equiprobable.
  const bits = new Uint32Array(1);
  for (let n = rest.length; n > 1; n--) {
    const limit = 2 ** 32 - (2 ** 32 % n);
    do { crypto.getRandomValues(bits); } while (bits[0] >= limit);
    const k = bits[0] % n;
    [rest[n - 1], rest[k]] = [rest[k], rest[n - 1]];
  }
  return [...order, ...rest];
}

function record(g, seat, type, amount, label) {
  const p = g.players[seat];
  const allIn = !p.stack;
  p.last = allIn ? 'All in' : label;
  g.history.push({seat, street: g.street, type, amount, to: p.bet, allIn});
}

function pay(g, seat, amount) {
  const p = g.players[seat];
  p.stack -= amount;
  p.total += amount;
  p.bet += amount;
  g.pot += amount;
}

function post(g, seat, type) {
  const amount = Math.min(g[type], g.players[seat].stack);
  pay(g, seat, amount);
  record(g, seat, type, amount, type.toUpperCase() + ' ' + amount);
}

export function create({stacks = [1000, 1000, 1000, 1000], dealer = 0, order = [], sb = 5, bb = 10} = {}) {
  if (!Array.isArray(stacks) || stacks.length < 2 || stacks.length > 6 ||
      ![...stacks].every(positive) || stacks.reduce((a,b) => a+b, 0) > Number.MAX_SAFE_INTEGER / 2) {
    throw new RangeError('Seat two to six players, each with a positive whole number of chips.');
  }
  if (!Number.isInteger(dealer) || dealer < 0 || dealer >= stacks.length ||
      !positive(sb) || !positive(bb) || sb > bb || bb > Number.MAX_SAFE_INTEGER / 2) {
    throw new RangeError('Invalid button or blind amounts.');
  }
  const n = stacks.length;
  const sbSeat = n === 2 ? dealer : (dealer + 1) % n;
  const bbSeat = (sbSeat + 1) % n;
  const g = {
    dealer, sbSeat, bbSeat, sb, bb, deck: shuffle(order), board: [],
    street: 'preflop', history: [], actor: -1, pot: 0, current: bb, lastRaise: bb,
    result: null,
    players: stacks.map(stack => ({
      stack, cards: [], bet: 0, total: 0, folded: false, last: '', acted: false
    }))
  };
  for (let i = 1; i <= 2 * n; i++) {
    g.players[(dealer + i) % n].cards.push(g.deck.shift());
  }
  post(g, sbSeat, 'sb');
  post(g, bbSeat, 'bb');
  nextActor(g, bbSeat);
  return g;
}

function closeRound(g) {
  g.actor = -1;
  // Only a unique highest contribution can be uncalled. Folded players'
  // chips still count toward the amount that was matched.
  const [first, second] = seats(g).sort((a,b) => g.players[b].bet - g.players[a].bet);
  const p = g.players[first];
  const refund = p.bet - g.players[second].bet;
  if (refund > 0) {
    pay(g, first, -refund);
    record(g, first, 'refund', refund, 'Back ' + refund);
  }
  g.current = p.bet;
}

function nextActor(g, after) {
  const live = g.players.filter(active);
  if (live.length < 2) return closeRound(g);
  const able = live.filter(canAct);
  if (able.length < 2) {
    // One remaining stack may still owe chips, e.g. facing a short all-in.
    // Nobody may bet into an empty side pot.
    g.current = Math.max(...live.map(p => p.bet));
    if (!able.length || able[0].bet >= g.current) return closeRound(g);
  }
  for (let offset = 1; offset <= g.players.length; offset++) {
    const i = (after + offset) % g.players.length;
    const p = g.players[i];
    if (canAct(p) && (!p.acted || p.bet < g.current)) {
      g.actor = i;
      return;
    }
  }
  closeRound(g);
}

export function legal(g) {
  const p = g.players[g.actor];
  if (!p) return {call: 0, min: 0, max: 0, check: false, canRaise: false};
  const owed = g.current - p.bet;
  const max = p.bet + p.stack;
  const min = Math.min(max, g.current + g.lastRaise);
  // A short all-in does not reopen action. Several short all-ins can,
  // measured separately from the price each player last acted on.
  const reopened = !p.acted || owed >= g.lastRaise;
  const canRaise = reopened && max > g.current &&
    g.players.some((q,i) => i !== g.actor && canAct(q));
  return {call: Math.min(owed, p.stack), min, max, check: owed === 0, canRaise};
}

export function act(g, action) {
  if (g.actor < 0 || !action || (action.seat != null && action.seat !== g.actor)) {
    throw new Error('Wait for your turn.');
  }
  const seat = g.actor;
  const p = g.players[seat];
  const {call, min, max, canRaise, check} = legal(g);
  const {type, to} = action;
  switch (type) {
    case 'fold':
      p.folded = true;
      record(g, seat, type, 0, 'Fold');
      break;
    case 'check':
      if (!check) throw new Error('You must match the bet to stay in.');
      record(g, seat, type, 0, 'Check');
      break;
    case 'call':
      if (!call) throw new Error('There is nothing to call.');
      pay(g, seat, call);
      record(g, seat, type, call, 'Call ' + call);
      break;
    case 'bet':
    case 'raise': {
      if (!canRaise || (type === 'bet' && g.current > 0)) throw new Error('Betting is not open.');
      if (!positive(to) || to < min || to > max) throw new RangeError('Invalid bet size.');
      const amount = to - p.bet;
      const opening = !g.current;
      pay(g, seat, amount);
      g.lastRaise = Math.max(g.lastRaise, to - g.current);
      g.current = to;
      record(g, seat, opening ? 'bet' : 'raise', amount, (opening ? 'Bet ' : 'Raise ') + to);
      break;
    }
    default: throw new Error('Unknown action.');
  }
  p.acted = true;
  nextActor(g, seat);
  return g;
}

// A pot depends only on public contributions and folds. The mentor can
// explain eligibility without constructing cards or choosing winners.
export function potSlices(players) {
  const live = players.map((_,i) => i).filter(i => active(players[i]));
  const pots = [];
  // Only live stacks define pot boundaries. Folded contributions add dead
  // money without creating extra pots (and extra odd-chip awards).
  const caps = [...new Set(live.map(i => players[i].total))].sort((a,b) => a - b);
  let lower = 0;
  for (const cap of caps) {
    const amount = players.reduce((sum,p) =>
      sum + Math.max(0, Math.min(cap, p.total) - lower), 0);
    const eligible = live.filter(i => players[i].total >= cap);
    lower = cap;
    pots.push({amount, eligible});
  }
  return pots;
}

function settle(g) {
  const {players, dealer} = g;
  const live = seats(g).filter(i => active(players[i]));
  const showdown = live.length > 1;
  const evaluations = players.map(p => showdown && active(p) ?
    evaluate([...p.cards, ...g.board]) : null);
  const payouts = players.map(() => 0);
  const pots = [];
  for (const {amount, eligible} of potSlices(players)) {
    let winners = [eligible[0]];
    for (const i of eligible.slice(1)) {
      const cmp = compare(evaluations[i], evaluations[winners[0]]);
      if (cmp > 0) winners = [i];
      else if (cmp === 0) winners.push(i);
    }
    const distance = i => (i - dealer - 1 + players.length) % players.length;
    winners.sort((a,b) => distance(a) - distance(b));
    const share = Math.floor(amount / winners.length);
    winners.forEach((seat,index) => {
      payouts[seat] += share + Number(index < amount % winners.length);
    });
    pots.push({amount, eligible, winners});
  }
  players.forEach((p,i) => {
    p.stack += payouts[i];
    p.bet = 0;
  });
  g.current = 0;
  g.result = {pots, payouts, showdown, evaluations};
  g.street = 'done';
}

// Expose one transition at a time even when all remaining players are all in.
export function advance(g) {
  if (g.actor !== -1 || g.result) throw new Error('No street to deal.');
  if (g.players.filter(active).length === 1 || g.street === 'river') {
    settle(g);
    return g;
  }
  g.street = {preflop: 'flop', flop: 'turn', turn: 'river'}[g.street];
  g.deck.shift(); // burn
  g.board.push(...g.deck.splice(0, g.street === 'flop' ? 3 : 1));
  g.lastRaise = g.bb;
  g.current = 0;
  for (const p of g.players) {
    p.bet = 0;
    p.acted = false;
    if (canAct(p)) p.last = '';
  }
  nextActor(g, g.dealer);
  return g;
}

// The only decision input for an opponent or coach. Whitelist all fields
// rather than passing a reference to a richer game snapshot.
export function view(g, seat) {
  if (!Number.isInteger(seat) || !g.players[seat]) throw new RangeError('Unknown seat.');
  const {dealer, sbSeat, bbSeat, sb, bb, street, actor, pot, current, lastRaise} = g;
  return {
    dealer, sbSeat, bbSeat, sb, bb, street, actor, pot, current, lastRaise,
    board: [...g.board],
    players: g.players.map(({stack, bet, total, folded, last, acted}, i) =>
      ({stack, cards: i === seat ? [...g.players[i].cards] : [], bet, total, folded, last, acted})),
    history: g.history.map(({seat, street, type, amount, to, allIn}) =>
      ({seat, street, type, amount, to, allIn})),
    result: g.result ? {
      showdown: g.result.showdown, payouts: [...g.result.payouts],
      pots: g.result.pots.map(({amount, eligible, winners}) =>
        ({amount, eligible: [...eligible], winners: [...winners]}))
    } : null
  };
}
