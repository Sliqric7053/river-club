import { compare, deck, evaluate } from './cards.js';
import { legal } from './engine.js';

// The three numbers model willingness to enter, press a hand and bluff.
// They are preferences, not quoted poker probabilities.
export const personas = [
  { name: 'Maya', style: 'Patient', bio: 'Waits for good cards. Pay attention when she raises.', enter: .46, press: .34, bluff: .055 },
  { name: 'Theo', style: 'Curious', bio: 'Likes to see the next card. Hard to chase out with a bluff.', enter: .31, press: .23, bluff: .045 },
  { name: 'Jules', style: 'Bold', bio: 'Plays many hands and bets often, even with a draw.', enter: .37, press: .83, bluff: .25 },
  { name: 'Nico', style: 'Tricky', bio: 'May check with a big hand or bet when everyone looks weak.', enter: .405, press: .52, bluff: .32 },
  { name: 'Ivy', style: 'Precise', bio: 'Chooses strong starting cards and presses an advantage in late position.', enter: .50, press: .74, bluff: .14 }
];

function randomSource(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6D2B79F5) >>> 0;
    let x = Math.imul(n ^ (n >>> 15), 1 | n);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const value = card => '23456789TJQKA'.indexOf(card[0]) + 2;
const aggression = action => action.type === 'bet' || action.type === 'raise';

function startingScore(a, b) {
  const high = Math.max(value(a), value(b)), low = Math.min(value(a), value(b));
  if (high === low) return .52 + .038 * (high - 2);
  const connected = high - low <= 3 ? (4 - high + low) * .024 : 0;
  return .05 + .028 * (high - 2) + .022 * (low - 2) + connected +
    (a[1] === b[1] ? .075 : 0) + (high === 14 ? .09 : 0) + (low >= 10 ? .065 : 0);
}

// Bias speculative opponent hands towards cards consistent with their public
// actions. Even an aggressive opponent can still have nothing.
function rangeFor(g, seat) {
  const actions = g.history.filter(a => a.seat === seat);
  const pre = actions.filter(a => a.street === 'preflop');
  const late = actions.filter(a => a.street !== 'preflop');
  const floor = pre.some(aggression) ? .56 : pre.some(a => a.type === 'call') ? .35 : 0;
  const pressure = late.reduce((n, a) => n + ({ bet: 1, raise: 2, call: .5 }[a.type] || 0), 0);
  const high = Math.max(...g.board.map(value));
  const texture = evaluate(g.board);
  return (a, b) => {
    let weight = startingScore(a, b) >= floor ? 1 : .22;
    if (pressure) {
      const made = evaluate([a, b, ...g.board]);
      const floor = Math.min(texture.rank + 1, 3);
      const topPair = made.rank === floor && made.values.includes(high) &&
        (value(a) === high || value(b) === high);
      const overpair = a[0] === b[0] && value(a) > high;
      if (made.rank < floor) weight *= .38 ** pressure;
      else if (made.rank === floor && !topPair && !overpair) weight *= .63 ** pressure;
    }
    return weight;
  };
}

// A small sample is enough for fallible practice opponents. These estimates
// never appear as exact odds. Draw from a NEW pack minus *only* what this
// seat knows. Never use the real deck, muck, burn cards or other hole cards.
function sample(g, cards, seats, random) {
  const known = [...g.board, ...cards];
  const pool = deck().filter(card => !known.includes(card));
  const weights = seats.map(seat => rangeFor(g, seat));
  let cursor = 0;
  function draw() {
    const j = cursor + Math.floor(random() * (pool.length - cursor));
    const card = pool[j];
    pool[j] = pool[cursor];
    pool[cursor++] = card;
    return card;
  }
  let share = 0, splits = 0;
  const trials = 64;
  for (let t = 0; t < trials; t++) {
    cursor = 0;
    const hands = weights.map(weight => {
      for (let i = 0; ; i++) {
        const a = draw(), b = draw();
        if (i === 4 || random() < weight(a, b)) return [a, b];
        cursor -= 2;
      }
    });
    const board = [...g.board];
    while (board.length < 5) board.push(draw());
    const own = evaluate([...board, ...cards]);
    let winners = 1;
    for (const hand of hands) {
      const diff = compare(own, evaluate([...board, ...hand]));
      if (diff < 0) { winners = 0; break; }
      if (!diff) winners++;
    }
    if (winners) share += 1 / winners;
    if (winners > 1) splits++;
  }
  return { equity: share / trials, ties: splits / trials };
}

// Caller supplies an independently chosen seed plus an engine.view() for
// the active seat. Identical public state and seed give identical actions.
export function decide(g, seed) {
  const { actor, history, players, bb, current, street, dealer } = g;
  const me = players[actor];
  const rivals = players.map((_, i) => i).filter(i => i !== actor && !players[i].folded);
  const profile = personas[actor - 1] ?? personas[0];
  const random = randomSource(seed ^ Math.imul(actor, 0x85ebca6b) ^ Math.imul(history.length, 0x9e3779b9));
  const { call, min, max, canRaise, check } = legal(g);
  const passive = { type: check ? 'check' : 'call' };
  const fold = { type: check ? 'check' : 'fold' };
  const raises = history.filter(a => a.street === street && aggression(a)).length;
  const live = rivals.filter(i => players[i].stack > 0);
  const distance = i => (dealer - i + players.length) % players.length;
  const last = live.every(i => distance(i) > distance(actor));
  const headsUp = rivals.length === 1;
  const pot = players.reduce((sum, p) => sum + Math.min(p.total, me.total + me.stack), 0);
  const price = call / (pot + call);
  const cap = Math.min(max, Math.max(min, ...live.map(i => players[i].stack + players[i].bet)));
  const raise = target => {
    const amount = Math.max(min, Math.min(cap, Math.round(target)));
    return { type: 'raise', to: amount >= cap * .78 ? cap : amount };
  };
  const noise = () => (random() + random() - 1) * .125;
  const { press, enter, bluff } = profile;
  if (street === 'preflop') {
    const score = startingScore(...me.cards);
    const cost = Math.max(0, Math.log2(Math.max(1, current / bb)));
    const discount = (last ? .035 : 0) + (headsUp ? .166 / (1 + raises) : 0) + (price < .20 ? .05 : 0);
    const cutoff = Math.min(.89, enter + cost * .069 + raises * .039 - discount);
    const willingness = score + noise();
    const steal = !raises && last && random() < bluff * .5;
    if (!check && !steal && score < .94 && price > .075 && willingness < cutoff) return fold;
    const value = score > .78 ? .61 + .47 * press : score > .57 ? .15 + .72 * press : press * .32;
    const reraising = score >= .90 ? .64 + .40 * press : score >= .79 ? press * .50 : .06 * press;
    if (canRaise && (cost < 3 || score > .78) &&
        (steal || random() < (raises ? reraising / (score > .94 ? 1 : raises) : value))) {
      const callers = players.filter(p => p.bet === current).length - 1;
      const multiple = raises > 1 ? 2.15 : random() < .5 ? 2.5 : 3;
      return raise(current * (multiple + Math.max(0, callers) * .5));
    }
    return passive;
  }

  const { equity, ties } = sample(g, me.cards, rivals, random);
  const confidence = equity + noise();
  const priorLead = history.filter(aggression).at(-1)?.seat === actor;
  const pressure = bluff * (last ? 1.24 : .70) * (priorLead ? 1.35 : 1) / rivals.length;
  const hasFoldEquity = live.length === rivals.length && cap > current + pot * .23;
  const bluffing = hasFoldEquity && random() < pressure * (raises ? .11 : 1);
  if (check) {
    const value = confidence > .63 ? .57 + .48 * press : confidence > .43 ? .16 + .58 * press : 0;
    const trap = profile.name === 'Nico' && equity > .80 && street !== 'river' && random() < .45;
    if (canRaise && !trap && ties < .75 && (bluffing || random() < value)) {
      return raise(pot * (.29 + .22 * press + .23 * random()));
    }
    return passive;
  }
  const margin = (enter - .38) * .65 + (last ? 0 : .025) + .02 * (raises - 1);
  const strong = confidence >= Math.min(.96, .76 + .085 * (raises - 1));
  if (canRaise && ties < .75 && ((strong && random() < .2 + .75 * press) || (bluffing && raises === 1))) {
    return raise(current + (pot + call) * (.35 + random() * .37));
  }
  if (ties > .85 && equity >= price) return passive;
  return confidence >= Math.max(.035, price + margin) ? passive : fold;
}
