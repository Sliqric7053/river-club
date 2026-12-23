// Cards are immutable two-character codes. Only the cards passed to a function
// here are known. Opponents' hands, burn cards and the deck order stay private.
const ranks = '23456789TJQKA';
const suits = 'shdc';
const catalog = new Map();
for (const [suit, symbol] of [...suits].entries()) {
  for (const [i, face] of [...ranks].entries()) {
    catalog.set(face + symbol, { value: i + 2, suit });
  }
}
export function deck() {
  return Array.from(catalog.keys());
}

const categories = [
  'High card', 'One pair', 'Two pair', 'Three of a kind',
  'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'
];
const words = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const plurals = words.map(word => word === 'six' ? 'sixes' : word + 's');
const upper = str => str[0].toUpperCase() + str.slice(1);

function describe(rank, [a, b, c]) {
  switch (rank) {
    case 0: return upper(words[a]) + ' high';
    case 1: return 'Pair of ' + plurals[a];
    case 2: return upper(plurals[a]) + ' and ' + plurals[b] + (c ? ', ' + words[c] + ' kicker' : '');
    case 3: return 'Three ' + plurals[a];
    case 4: return upper(words[a]) + '-high straight';
    case 5: return upper(words[a]) + '-high flush';
    case 6: return upper(plurals[a]) + ' full of ' + plurals[b];
    case 7: return 'Four ' + plurals[a] + (b ? ', ' + words[b] + ' kicker' : '');
    case 8: return a === 14 ? 'Royal flush' : upper(words[a]) + '-high straight flush';
  }
}

// The low ace is only a temporary bit, never an actual card or kicker.
function straightHigh(mask) {
  if (mask & (1 << 14)) mask |= 1 << 1;
  const runs = mask & (mask << 1) & (mask << 2) & (mask << 3) & (mask << 4);
  return runs ? 31 - Math.clz32(runs) : 0;
}

function top(mask, limit) {
  const values = [];
  while (mask && values.length < limit) {
    const v = 31 - Math.clz32(mask);
    values.push(v);
    mask ^= 1 << v;
  }
  return values;
}

// Classify the whole holding at once. The result has two distinct lists:
// values are the tie breakers, while picks are the ranks to highlight.
function classify(counts, mask, flushMask) {
  if (flushMask) {
    const high = straightHigh(flushMask);
    // With at most seven cards, a flush cannot coexist with quads or a full house.
    if (high) return { rank: 8, values: [high], picks: run(high) };
    const values = top(flushMask, 5);
    return { rank: 5, values, picks: values };
  }
  let trips = 0, pair = 0, second = 0;
  for (let v = 14; v >= 2; v--) {
    if (counts[v] === 4) {
      const kicker = top(mask ^ (1 << v), 1);
      return { rank: 7, values: [v, ...kicker], picks: [v, v, v, v, ...kicker] };
    }
    if (counts[v] === 3 && !trips) trips = v;
    else if (counts[v] >= 2) {
      if (!pair) pair = v;
      else if (!second) second = v;
    }
  }
  if (trips && pair) {
    return { rank: 6, values: [trips, pair], picks: [trips, trips, trips, pair, pair] };
  }
  const high = straightHigh(mask);
  if (high) return { rank: 4, values: [high], picks: run(high) };
  if (trips) {
    const kickers = top(mask ^ (1 << trips), 2);
    return { rank: 3, values: [trips, ...kickers], picks: [trips, trips, trips, ...kickers] };
  }
  if (second) {
    const kicker = top(mask ^ (1 << pair) ^ (1 << second), 1);
    return { rank: 2, values: [pair, second, ...kicker], picks: [pair, pair, second, second, ...kicker] };
  }
  if (pair) {
    const kickers = top(mask ^ (1 << pair), 3);
    return { rank: 1, values: [pair, ...kickers], picks: [pair, pair, ...kickers] };
  }
  const values = top(mask, 5);
  return { rank: 0, values, picks: values };
}

function run(high) {
  return [high, high - 1, high - 2, high - 3, high === 5 ? 14 : high - 4];
}

export function evaluate(cards) {
  if (!Array.isArray(cards) || cards.length < 2 || cards.length > 7) {
    throw new RangeError('Expected two to seven cards.');
  }
  const suited = [0, 0, 0, 0];
  const sizes = [0, 0, 0, 0];
  const counts = Array(15).fill(0);
  let mask = 0, flush = -1;
  for (const card of cards) {
    const meta = catalog.get(card);
    if (!meta) throw new RangeError('Unknown card ' + card);
    const { value, suit } = meta;
    const bit = 1 << value;
    if (suited[suit] & bit) throw new RangeError('Duplicate card ' + card);
    suited[suit] |= bit;
    mask |= bit;
    counts[value]++;
    if (++sizes[suit] === 5) flush = suit;
  }
  const { rank, values, picks } = classify(counts, mask, suited[flush]);
  const best = [];
  let used = 0;
  for (const wanted of picks) {
    for (let i = 0; i < cards.length; i++) {
      if (used & (1 << i)) continue;
      const meta = catalog.get(cards[i]);
      if (meta.value === wanted && (flush < 0 || meta.suit === flush)) {
        used |= 1 << i;
        best.push(cards[i]);
        break;
      }
    }
  }
  const name = rank === 8 && values[0] === 14 ? 'Royal flush' : categories[rank];
  return { rank, values, best, name, detail: describe(rank, values) };
}

// Positive means the first hand wins. Suits are never tie breakers.
export function compare(a, b) {
  if (a.rank !== b.rank) return a.rank - b.rank;
  const n = Math.max(a.values.length, b.values.length);
  for (let i = 0; i < n; i++) {
    const diff = (a.values[i] ?? 0) - (b.values[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

// A higher category (not just a higher kicker) by the next card or by the
// river. Count *all* two-card completions, including runner-runner draws.
// The board can improve for everyone. Neither number is the chance of winning.
export function improvements(cards) {
  if (cards.length !== 5 && cards.length !== 6) throw new RangeError('Expected the flop or turn.');
  const current = evaluate(cards).rank;
  const unseen = deck().filter(card => !cards.includes(card));
  const groups = new Map(), outs = [];
  let successful = 0;
  for (let i = 0; i < unseen.length; i++) {
    const card = unseen[i];
    const { rank, name } = evaluate([...cards, card]);
    if (rank > current) {
      outs.push(card);
      if (!groups.has(name)) groups.set(name, { name, cards: [] });
      groups.get(name).cards.push(card);
    }
    if (cards.length === 5) {
      // Adding the seventh card cannot undo a category improvement.
      if (rank > current) successful += unseen.length - i - 1;
      else for (let j = i + 1; j < unseen.length; j++) {
        if (evaluate([...cards, card, unseen[j]]).rank > current) successful++;
      }
    }
  }
  const next = outs.length / unseen.length;
  const byRiver = cards.length === 5 ? successful / (unseen.length * (unseen.length - 1) / 2) : next;
  return { outs, next, byRiver, groups: [...groups.values()] };
}
